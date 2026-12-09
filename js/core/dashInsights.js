// js/core/dashInsights.js
// Hai khối phân tích cho trang Tổng quan:
//  1) Doanh thu thuê ước tính theo tuần (số lượng đang ở dự án × đơn giá thuê hiệu lực từng ngày,
//     cùng cách tính như billing.js / fn_lookup_rate: giá riêng dự án > giá mặc định khách hàng).
//  2) Cảnh báo thiếu hàng: tồn kho hiện tại cộng/trừ theo Kế hoạch (nhập = lấy ra khỏi kho, trả = về kho).
import { supabase } from './config.js';
import { fmtNum, esc } from './utils.js';

const dayN = (s) => Math.floor(Date.parse(s + 'T00:00:00Z') / 86400000);
const nToStr = (n) => new Date(n * 86400000).toISOString().slice(0, 10);
const ddmm = (n) => { const s = nToStr(n); return `${s.slice(8, 10)}/${s.slice(5, 7)}`; };
const trieu = (v) => Math.round(v / 1e6).toLocaleString('vi-VN');

export const REVENUE_ROLES = ['admin', 'ke_toan', 'bgd'];
const WEEKS = 12;

// ---------------------------------------------------------------- Doanh thu theo tuần
export async function loadRevenue(today) {
  const [{ data: arr }, { data: dep }, { data: projects }, { data: pRates }, { data: oRates }] = await Promise.all([
    supabase.from('transfer_notes').select('to_location_id, ngay_ky, transfer_note_items(category_id, sl_xuat, sl_thuc_nhan)')
      .eq('to_location_type', 'du_an').eq('status', 'chinh_thuc'),
    supabase.from('transfer_notes').select('from_location_id, ngay_ky, transfer_note_items(category_id, sl_xuat, sl_thuc_nhan)')
      .eq('from_location_type', 'du_an').eq('status', 'chinh_thuc'),
    supabase.from('projects').select('id, partner_id'),
    supabase.from('partner_rates').select('partner_id, category_id, daily_rate, effective_from'),
    supabase.from('project_rate_overrides').select('project_id, category_id, daily_rate, effective_from'),
  ]);

  const todayN = dayN(today);
  const dow = (new Date(todayN * 86400000).getUTCDay() + 6) % 7; // thứ Hai = 0
  const mondayThis = todayN - dow;
  const startN = mondayThis - 7 * (WEEKS - 1);
  const endN = mondayThis + 6;

  const partnerOf = {};
  (projects ?? []).forEach(p => { partnerOf[p.id] = p.partner_id; });

  const rateLists = {};
  const addRate = (key, r) => (rateLists[key] ??= []).push({ n: dayN(r.effective_from), v: Number(r.daily_rate) });
  (pRates ?? []).forEach(r => addRate('p|' + r.partner_id + '|' + r.category_id, r));
  (oRates ?? []).forEach(r => addRate('o|' + r.project_id + '|' + r.category_id, r));
  Object.values(rateLists).forEach(l => l.sort((a, b) => a.n - b.n));
  const latest = (list, n) => { let v = null; for (const r of list ?? []) { if (r.n <= n) v = r.v; else break; } return v; };
  const rateAt = (proj, cat, n) => latest(rateLists['o|' + proj + '|' + cat], n) ?? latest(rateLists['p|' + partnerOf[proj] + '|' + cat], n) ?? 0;

  const events = {};
  const push = (proj, it, n, sign) => {
    const q = Number(it.sl_thuc_nhan ?? it.sl_xuat);
    if (!q) return;
    (events[proj + '|' + it.category_id] ??= []).push({ n, d: sign * q });
  };
  (arr ?? []).forEach(nt => nt.transfer_note_items.forEach(it => push(nt.to_location_id, it, dayN(nt.ngay_ky), +1)));
  (dep ?? []).forEach(nt => nt.transfer_note_items.forEach(it => push(nt.from_location_id, it, dayN(nt.ngay_ky), -1)));

  const weekly = Array(WEEKS).fill(0);
  let perDayToday = 0, missingRate = 0;
  for (const [key, evts] of Object.entries(events)) {
    const [proj, cat] = key.split('|');
    evts.sort((a, b) => a.n - b.n);
    let i = 0, qty = 0;
    for (let n = startN; n <= endN; n++) {
      const upTo = Math.min(n, todayN); // ngày tương lai trong tuần này: giữ số lượng hiện tại
      while (i < evts.length && evts[i].n <= upTo) { qty += evts[i].d; i++; }
      if (qty <= 0) continue;
      const rate = rateAt(proj, cat, n);
      if (n === todayN && rate === 0) missingRate++;
      const amount = qty * rate;
      weekly[Math.floor((n - startN) / 7)] += amount;
      if (n === todayN) perDayToday += amount;
    }
  }
  const weeks = weekly.map((v, w) => ({ start: startN + w * 7, value: v }));
  return { weeks, perDayToday, missingRate, thisWeek: weeks[WEEKS - 1].value,
    avg4: weeks.slice(WEEKS - 5, WEEKS - 1).reduce((s, w) => s + w.value, 0) / 4 };
}

export function revenueHtml(r) {
  const W = 360, H = 170, padL = 6, padR = 6, padT = 22, padB = 24;
  const max = Math.max(...r.weeks.map(w => w.value), 1);
  const bw = (W - padL - padR) / r.weeks.length;
  const bars = r.weeks.map((w, i) => {
    const h = Math.max((w.value / max) * (H - padT - padB), w.value > 0 ? 2 : 0);
    const x = padL + i * bw + bw * 0.16, y = H - padB - h, ww = bw * 0.68;
    const cur = i === r.weeks.length - 1;
    const label = (i % 2 === (r.weeks.length - 1) % 2) ? `<text x="${x + ww / 2}" y="${H - 8}" text-anchor="middle" font-size="9" fill="var(--ink-soft)">${ddmm(w.start)}</text>` : '';
    return `<rect x="${x}" y="${y}" width="${ww}" height="${h}" rx="2" fill="${cur ? 'var(--red)' : 'var(--navy)'}" opacity="${cur ? 1 : .82}"/>
      <text x="${x + ww / 2}" y="${y - 4}" text-anchor="middle" font-size="9" font-weight="${cur ? 700 : 400}" fill="var(--ink)">${trieu(w.value)}</text>${label}`;
  }).join('');
  return `
    <div class="panel" style="margin-bottom:22px;">
      <div class="panel-head"><h3>Doanh thu thuê theo tuần <span style="font-weight:400; color:var(--ink-soft); font-size:.82rem;">(triệu đồng, chưa VAT)</span></h3></div>
      <div class="panel-body">
        <div style="display:flex; gap:22px; flex-wrap:wrap; margin-bottom:10px;">
          <div><div class="lbl" style="font-size:.78rem; color:var(--ink-soft);">Mỗi ngày (hôm nay)</div><div style="font-weight:700; font-size:1.15rem;">${fmtNum(r.perDayToday)} đ</div></div>
          <div><div class="lbl" style="font-size:.78rem; color:var(--ink-soft);">Tuần này</div><div style="font-weight:700; font-size:1.15rem; color:var(--red);">${fmtNum(r.thisWeek)} đ</div></div>
          <div><div class="lbl" style="font-size:.78rem; color:var(--ink-soft);">TB 4 tuần trước</div><div style="font-weight:700; font-size:1.15rem;">${fmtNum(r.avg4)} đ</div></div>
        </div>
        <svg viewBox="0 0 ${W} ${H}" style="width:100%; max-width:520px; display:block;" role="img" aria-label="Doanh thu thuê theo tuần">${bars}</svg>
        ${r.missingRate ? `<div style="margin-top:8px; font-size:.82rem; color:var(--red-dark);">⚠ ${r.missingRate} dòng đang ở dự án chưa có đơn giá thuê nên chưa được tính.</div>` : ''}
      </div>
    </div>`;
}

// ---------------------------------------------------------------- Cảnh báo thiếu hàng
export async function loadShortage(today, categories, khoQtyOf, horizonDays = 90) {
  const todayN = dayN(today), endStr = nToStr(todayN + horizonDays);
  const [{ data: fc }, { data: projects }] = await Promise.all([
    supabase.from('equipment_forecasts').select('project_id, category_id, plan_type, expected_date, qty')
      .gte('expected_date', today).lte('expected_date', endStr),
    supabase.from('projects').select('id, name'),
  ]);
  const projName = {}; (projects ?? []).forEach(p => { projName[p.id] = p.name; });
  const byCat = {};
  (fc ?? []).forEach(f => (byCat[f.category_id] ??= []).push(f));

  const out = [];
  for (const c of categories) {
    const list = byCat[c.id]; if (!list) continue;
    list.sort((a, b) => a.expected_date.localeCompare(b.expected_date));
    const kho = khoQtyOf(c.id);
    let run = kho, min = kho, firstDate = null, cause = null;
    for (const f of list) {
      run += f.plan_type === 'tra' ? Number(f.qty) : -Number(f.qty);
      if (run < 0 && !firstDate) { firstDate = f.expected_date; cause = f; }
      if (run < min) min = run;
    }
    if (min < 0) out.push({ c, kho, firstDate, short: -min, causeProj: projName[cause.project_id] ?? '', causeQty: Number(cause.qty) });
  }
  out.sort((a, b) => a.firstDate.localeCompare(b.firstDate) || b.short - a.short);
  return { rows: out, horizonDays };
}

export function shortageHtml(s) {
  const fmtD = (d) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
  const rows = s.rows.slice(0, 10).map(r => `<tr>
    <td><b>${esc(r.c.name)}</b> <span style="color:var(--ink-soft); font-size:.82rem;">(${esc(r.c.unit)})</span>
      <div style="font-size:.78rem; color:var(--ink-soft);">${r.causeProj ? `${esc(r.causeProj)} lấy ${fmtNum(r.causeQty)}` : ''}</div></td>
    <td class="num hide-sm">${fmtNum(r.kho)}</td>
    <td class="num">${fmtD(r.firstDate)}</td>
    <td class="num" style="color:var(--red-dark); font-weight:700;">−${fmtNum(r.short)}</td>
  </tr>`).join('');
  return `
    <div class="panel" style="margin-bottom:22px;">
      <div class="panel-head"><h3>Cảnh báo thiếu hàng theo kế hoạch <span style="font-weight:400; color:var(--ink-soft); font-size:.82rem;">(${s.horizonDays} ngày tới)</span></h3>
        <a href="#/kehoach" style="font-size:.85rem;">Mở Kế hoạch →</a></div>
      <div class="panel-body" style="padding:0">
        <table>
          <thead><tr><th>Chủng loại</th><th class="num hide-sm">Tồn kho</th><th class="num">Thiếu từ</th><th class="num">Thiếu tối đa</th></tr></thead>
          <tbody>${rows || '<tr><td colspan="4" class="empty-state">Không có chủng loại nào thiếu theo kế hoạch ✓</td></tr>'}</tbody>
        </table>
        ${s.rows.length > 10 ? `<div style="padding:10px 16px; font-size:.82rem; color:var(--ink-soft);">Còn ${s.rows.length - 10} chủng loại khác — xem đủ ở Kế hoạch.</div>` : ''}
      </div>
    </div>`;
}

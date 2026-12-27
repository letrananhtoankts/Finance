// js/core/dashInsights.js
// Hai khối phân tích cho trang Tổng quan:
//  1) Doanh thu thuê ước tính theo tuần (số lượng đang ở dự án × đơn giá thuê hiệu lực từng ngày,
//     cùng cách tính như billing.js / fn_lookup_rate: giá riêng dự án > giá mặc định khách hàng).
//  2) Cảnh báo thiếu hàng: tồn kho hiện tại cộng/trừ theo Kế hoạch (nhập = lấy ra khỏi kho, trả = về kho).
import { loadHaoHutDeductions } from './stockFlow.js';
import { supabase } from './config.js';
import { fetchAll } from './fetchAll.js';
import { fmtNum, esc } from './utils.js';
import { enhanceSelect } from './searchSelect.js';

const dayN = (s) => Math.floor(Date.parse(s + 'T00:00:00Z') / 86400000);
const nToStr = (n) => new Date(n * 86400000).toISOString().slice(0, 10);
const ddmm = (n) => { const s = nToStr(n); return `${s.slice(8, 10)}/${s.slice(5, 7)}`; };
const trieu = (v) => Math.round(v / 1e6).toLocaleString('vi-VN');

export const REVENUE_ROLES = ['admin', 'ke_toan', 'bgd'];
const WEEKS = 12;

// ---------------------------------------------------------------- Doanh thu theo tuần
export async function loadRevenue(today) {
  const [{ data: arr }, { data: dep0 }, { data: projects }, { data: pRates }, { data: oRates }, hhDed] = await Promise.all([
    fetchAll(() => supabase.from('transfer_notes').select('to_location_id, ngay_ky, transfer_note_items(category_id, sl_xuat, sl_thuc_nhan)')
      .eq('to_location_type', 'du_an').eq('status', 'chinh_thuc')),
    fetchAll(() => supabase.from('transfer_notes').select('from_location_id, ngay_ky, transfer_note_items(category_id, sl_xuat, sl_thuc_nhan)')
      .eq('from_location_type', 'du_an').eq('status', 'chinh_thuc')),
    fetchAll(() => supabase.from('projects').select('id, name, partner_id, partners(*)')),
    fetchAll(() => supabase.from('partner_rates').select('partner_id, category_id, daily_rate, effective_from')),
    fetchAll(() => supabase.from('project_rate_overrides').select('project_id, category_id, daily_rate, effective_from')),
    loadHaoHutDeductions(),   // hao hụt khách đã đồng ý: trừ số lượng từ ngày hiệu lực
  ]);
  const dep = [...(dep0 ?? []), ...hhDed];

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

  // Cách tính bill của từng khách: tính / không tính tiền ngày cấp & ngày trả (mặc định: có cấp, không trả)
  const partnerOpt = {};
  (projects ?? []).forEach(p => { partnerOpt[p.id] = { cap: p.partners?.tinh_ngay_cap ?? true, tra: p.partners?.tinh_ngay_tra ?? false }; });
  const events = {};
  const push = (proj, it, n, sign, noShift = false) => {
    const q = Number(it.sl_thuc_nhan ?? it.sl_xuat);
    if (!q) return;
    const o = partnerOpt[proj] ?? { cap: true, tra: false };
    const shift = noShift ? 0 : sign > 0 ? (o.cap ? 0 : 1) : (o.tra ? 1 : 0);
    (events[proj + '|' + it.category_id] ??= []).push({ n: n + shift, d: sign * q });
  };
  (arr ?? []).forEach(nt => nt.transfer_note_items.forEach(it => push(nt.to_location_id, it, dayN(nt.ngay_ky), +1)));
  (dep ?? []).forEach(nt => nt.transfer_note_items.forEach(it => push(nt.from_location_id, it, dayN(nt.ngay_ky), -1, !!nt.noShift)));

  const byProj = {};
  for (const [key, evts] of Object.entries(events)) {
    const [proj, cat] = key.split('|');
    const acc = (byProj[proj] ??= { weeks: Array(WEEKS).fill(0), day: 0, missing: 0 });
    evts.sort((a, b) => a.n - b.n);
    let i = 0, qty = 0;
    for (let n = startN; n <= endN; n++) {
      const upTo = Math.min(n, todayN); // ngày tương lai trong tuần này: giữ số lượng hiện tại
      while (i < evts.length && evts[i].n <= upTo) { qty += evts[i].d; i++; }
      if (qty <= 0) continue;
      const rate = rateAt(proj, cat, n);
      if (n === todayN && rate === 0) acc.missing++;
      const amount = qty * rate;
      acc.weeks[Math.floor((n - startN) / 7)] += amount;
      if (n === todayN) acc.day += amount;
    }
  }
  const projList = (projects ?? []).filter(p => byProj[p.id] && (byProj[p.id].weeks.some(v => v > 0) || byProj[p.id].missing))
    .map(p => ({ id: p.id, name: p.name, partnerId: p.partner_id, partnerName: p.partners?.name ?? '' }))
    .sort((a, b) => a.name.localeCompare(b.name, 'vi'));
  const partnerMap = {};
  projList.forEach(p => { if (p.partnerId) partnerMap[p.partnerId] = p.partnerName; });
  const partnerList = Object.entries(partnerMap).map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name, 'vi'));
  return { starts: Array.from({ length: WEEKS }, (_, w) => startN + w * 7), byProj, projList, partnerList };
}

// Dựng khối doanh thu vào el; lọc theo khách hàng / dự án bằng ô gõ để tìm.
export function mountRevenue(el, r) {
  el.innerHTML = `
    <div class="panel-head" style="flex-wrap:wrap; gap:8px;">
      <h3>Doanh thu thuê theo tuần <span style="font-weight:400; color:var(--ink-soft); font-size:.82rem;">(triệu đồng, chưa VAT)</span></h3>
      <select id="revFilter">
        <option value="">Tất cả khách hàng &amp; dự án</option>
        <optgroup label="Khách hàng">${r.partnerList.map(p => `<option value="pt:${esc(p.id)}">${esc(p.name)}</option>`).join('')}</optgroup>
        <optgroup label="Dự án">${r.projList.map(p => `<option value="pj:${esc(p.id)}">${esc(p.name)}</option>`).join('')}</optgroup>
      </select>
    </div>
    <div class="panel-body" id="revBody"></div>`;
  const sel = el.querySelector('#revFilter');
  enhanceSelect(sel, { placeholder: 'Lọc theo khách hàng hoặc dự án — gõ để tìm…' });

  function draw() {
    const f = sel.value;
    const ids = r.projList.filter(p => !f || (f.startsWith('pt:') ? p.partnerId === f.slice(3) : p.id === f.slice(3))).map(p => p.id);
    const weeks = Array(WEEKS).fill(0); let day = 0, missing = 0;
    ids.forEach(id => { const a = r.byProj[id]; a.weeks.forEach((v, i) => { weeks[i] += v; }); day += a.day; missing += a.missing; });
    const cum = []; weeks.reduce((s, v, i) => (cum[i] = s + v), 0);
    const thisWeek = weeks[WEEKS - 1], avg4 = weeks.slice(WEEKS - 5, WEEKS - 1).reduce((s, v) => s + v, 0) / 4;

    const W = 360, H = 200, padL = 30, padR = 34, padT = 26, padB = 24;
    const nice = (v, ticks = 4) => { // làm tròn trần "đẹp" để các vạch chia đều nhau
      if (v <= 0) return ticks;
      const raw = v / ticks, mag = Math.pow(10, Math.floor(Math.log10(raw)));
      const step = [1, 2, 2.5, 5, 10].map(m => m * mag).find(st => st >= raw);
      return step * ticks;
    };
    const TICKS = 4;
    const maxL = nice(Math.max(...weeks, 1) / 1e6, TICKS) * 1e6;   // trục trái: doanh thu tuần
    const maxR = nice(cum[WEEKS - 1] / 1e9, TICKS) * 1e9;          // trục phải: lũy kế (tỷ)
    const bw = (W - padL - padR) / WEEKS, base = H - padB, plotH = H - padT - padB;
    const grid = Array.from({ length: TICKS + 1 }, (_, k) => {
      const y = base - (k / TICKS) * plotH;
      return `<line x1="${padL}" x2="${W - padR}" y1="${y}" y2="${y}" stroke="var(--line)" stroke-width="0.5"/>
        <text x="${padL - 4}" y="${y + 3}" text-anchor="end" font-size="8" fill="var(--ink-soft)">${trieu(maxL * k / TICKS)}</text>
        <text x="${W - padR + 4}" y="${y + 3}" text-anchor="start" font-size="8" fill="var(--green)">${(maxR * k / TICKS / 1e9).toLocaleString('vi-VN', { maximumFractionDigits: 1 })}</text>`;
    }).join('');
    const axisTitles = `<text x="2" y="10" text-anchor="start" font-size="8" fill="var(--ink-soft)">triệu/tuần</text>
      <text x="${W - 2}" y="10" text-anchor="end" font-size="8" fill="var(--green)">lũy kế (tỷ)</text>`;
    const bars = weeks.map((v, i) => {
      const h = Math.max((v / maxL) * plotH, v > 0 ? 2 : 0);
      const x = padL + i * bw + bw * 0.14, y = base - h, ww = bw * 0.72, cur = i === WEEKS - 1;
      const lab = (i % 2 === (WEEKS - 1) % 2) ? `<text x="${x + ww / 2}" y="${H - 8}" text-anchor="middle" font-size="9" fill="var(--ink-soft)">${ddmm(r.starts[i])}</text>` : '';
      return `<rect x="${x}" y="${y}" width="${ww}" height="${h}" rx="2" fill="${cur ? 'var(--red)' : 'var(--navy)'}" opacity="${cur ? 1 : .55}"><title>Tuần ${ddmm(r.starts[i])}: ${trieu(v)} triệu</title></rect><text x="${x + ww / 2}" y="${y - 3}" text-anchor="middle" font-size="7.5" font-weight="${cur ? 700 : 400}" fill="var(--ink)">${trieu(v)}</text>${lab}`;
    }).join('');
    const pts = cum.map((v, i) => [padL + i * bw + bw / 2, base - (v / maxR) * plotH]);
    const line = `<polyline points="${pts.map(p => p.join(',')).join(' ')}" fill="none" stroke="var(--green)" stroke-width="2" stroke-linejoin="round"/>` +
      pts.map((p, i) => `<circle cx="${p[0]}" cy="${p[1]}" r="2.2" fill="var(--green)"><title>Lũy kế đến tuần ${ddmm(r.starts[i])}: ${trieu(cum[i])} triệu</title></circle>`).join('');

    el.querySelector('#revBody').innerHTML = `
      <div style="display:flex; gap:20px; flex-wrap:wrap; margin-bottom:10px;">
        ${[['Mỗi ngày (hôm nay)', day, ''], ['Tuần này', thisWeek, 'color:var(--red);'], ['TB 4 tuần trước', avg4, ''], ['Lũy kế 12 tuần', cum[WEEKS - 1], 'color:var(--green);']]
          .map(([l, v, st]) => `<div><div style="font-size:.78rem; color:var(--ink-soft);">${l}</div><div style="font-weight:700; font-size:1.1rem; ${st}">${fmtNum(v)} đ</div></div>`).join('')}
      </div>
      <div style="display:flex; gap:14px; font-size:.78rem; color:var(--ink-soft); margin-bottom:4px;">
        <span><span style="display:inline-block; width:10px; height:10px; background:var(--navy); opacity:.55; border-radius:2px; margin-right:4px;"></span>Doanh thu từng tuần (trục trái)</span>
        <span><span style="display:inline-block; width:14px; height:3px; background:var(--green); margin-right:4px; vertical-align:middle;"></span>Lũy kế (trục phải)</span>
      </div>
      <svg viewBox="0 0 ${W} ${H}" style="width:100%; max-width:560px; display:block;" role="img" aria-label="Doanh thu thuê theo tuần và lũy kế">${grid}${axisTitles}${bars}${line}</svg>
      ${missing ? `<div style="margin-top:8px; font-size:.82rem; color:var(--red-dark);">⚠ ${missing} dòng đang ở dự án chưa có đơn giá thuê nên chưa được tính.</div>` : ''}`;
  }
  sel.addEventListener('change', draw);
  draw();
}

// ---------------------------------------------------------------- Cảnh báo thiếu hàng
export async function loadShortage(today, categories, khoQtyOf, horizonDays = 90) {
  const todayN = dayN(today), endStr = nToStr(todayN + horizonDays);
  const [{ data: fc }, { data: projects }] = await Promise.all([
    supabase.from('equipment_forecasts').select('project_id, category_id, plan_type, expected_date, qty')
      .gte('expected_date', today).lte('expected_date', endStr),
    fetchAll(() => supabase.from('projects').select('id, name')),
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

// ---------------------------------------------------------------- Phân bổ tải trọng (tấn) theo dự án
// Mỗi nhóm hàng (A Ringlock, B Nêm, C Giáo H) → biểu đồ tròn: dự án nào đang giữ nhiều tấn nhất.
export const TON_GROUPS = ['A', 'B', 'C'];
const PALETTE = ['#c8102e', '#1f3a5f', '#e08a00', '#2e8b57', '#7a4fa3', '#2a9bb5'];
const OTHER_COLOR = '#b8bcc4';
const TOP_N = 6;

export async function loadTonnage(today, categories, khoQtyOf) {
  const [{ data: arr }, { data: dep0 }, { data: projects }, { data: groups }, hhDed] = await Promise.all([
    fetchAll(() => supabase.from('transfer_notes').select('to_location_id, transfer_note_items(category_id, sl_xuat, sl_thuc_nhan)')
      .eq('to_location_type', 'du_an').eq('status', 'chinh_thuc').lte('ngay_ky', today)),
    fetchAll(() => supabase.from('transfer_notes').select('from_location_id, transfer_note_items(category_id, sl_xuat, sl_thuc_nhan)')
      .eq('from_location_type', 'du_an').eq('status', 'chinh_thuc').lte('ngay_ky', today)),
    fetchAll(() => supabase.from('projects').select('id, name')),
    supabase.from('groups').select('id, name'),
    loadHaoHutDeductions(null, today),
  ]);
  const dep = [...(dep0 ?? []), ...hhDed];
  const projName = {}; (projects ?? []).forEach(p => { projName[p.id] = p.name; });
  const catById = {}; categories.forEach(c => { catById[c.id] = c; });
  const tons = {}; // group -> project -> tấn
  const add = (proj, it, sign) => {
    const c = catById[it.category_id]; if (!c || !TON_GROUPS.includes(c.group_id)) return;
    const t = sign * Number(it.sl_thuc_nhan ?? it.sl_xuat) * Number(c.weight_kg ?? 0) / 1000;
    const g = (tons[c.group_id] ??= {}); g[proj] = (g[proj] ?? 0) + t;
  };
  (arr ?? []).forEach(n => n.transfer_note_items.forEach(it => add(n.to_location_id, it, +1)));
  (dep ?? []).forEach(n => n.transfer_note_items.forEach(it => add(n.from_location_id, it, -1)));

  return TON_GROUPS.map(gid => {
    const rows = Object.entries(tons[gid] ?? {}).filter(([, t]) => t > 0.0005)
      .map(([pid, t]) => ({ name: projName[pid] ?? '(dự án đã xóa)', tons: t })).sort((a, b) => b.tons - a.tons);
    const total = rows.reduce((s, r) => s + r.tons, 0);
    const top = rows.slice(0, TOP_N), rest = rows.slice(TOP_N);
    const slices = top.map((r, i) => ({ ...r, color: PALETTE[i] }));
    if (rest.length) slices.push({ name: `Khác (${rest.length} dự án)`, tons: rest.reduce((s, r) => s + r.tons, 0), color: OTHER_COLOR });
    const kho = categories.filter(c => c.group_id === gid).reduce((s, c) => s + khoQtyOf(c.id) * Number(c.weight_kg ?? 0) / 1000, 0);
    return { id: gid, name: (groups ?? []).find(g => g.id === gid)?.name ?? gid, total, kho, slices };
  });
}

const fmtTon = (t) => t.toLocaleString('vi-VN', { maximumFractionDigits: t >= 100 ? 0 : 1 });

export function tonnageHtml(list) {
  const card = (g) => {
    let acc = 0;
    const arcs = g.slices.map(s => {
      const pct = g.total > 0 ? (s.tons / g.total) * 100 : 0;
      const el = `<circle cx="21" cy="21" r="15.9155" fill="none" stroke="${s.color}" stroke-width="6" stroke-dasharray="${pct} ${100 - pct}" stroke-dashoffset="${25 - acc}"><title>${esc(s.name)}: ${fmtTon(s.tons)} tấn</title></circle>`;
      acc += pct; return el;
    }).join('');
    const legend = g.slices.map(s => `<div style="display:flex; align-items:center; gap:8px; padding:3px 0; font-size:.84rem;">
        <span style="width:10px; height:10px; border-radius:2px; background:${s.color}; flex-shrink:0;"></span>
        <span style="flex:1; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${esc(s.name)}</span>
        <b style="font-variant-numeric:tabular-nums;">${fmtTon(s.tons)} T</b>
        <span style="width:42px; text-align:right; color:var(--ink-soft); font-variant-numeric:tabular-nums;">${Math.round(g.total ? s.tons / g.total * 100 : 0)}%</span>
      </div>`).join('');
    return `<div class="panel" style="margin-bottom:0;">
      <div class="panel-head"><h3>Nhóm ${esc(g.id)} — ${esc(g.name)}</h3></div>
      <div class="panel-body">
        ${g.total > 0 ? `
        <div style="display:flex; align-items:center; justify-content:center; gap:16px; flex-wrap:wrap;">
          <svg viewBox="0 0 42 42" style="width:140px; height:140px; flex-shrink:0;" role="img" aria-label="Phân bổ tấn nhóm ${esc(g.id)} theo dự án">
            <circle cx="21" cy="21" r="15.9155" fill="none" stroke="var(--gray-tint)" stroke-width="6"/>${arcs}
            <text x="21" y="21" text-anchor="middle" font-size="5.2" font-weight="700" fill="var(--ink)">${fmtTon(g.total)}</text>
            <text x="21" y="26.5" text-anchor="middle" font-size="3" fill="var(--ink-soft)">tấn ở dự án</text>
          </svg>
          <div style="flex:1 1 200px; min-width:0;">${legend}</div>
        </div>
        <div style="margin-top:10px; font-size:.82rem; color:var(--ink-soft);">Còn tại kho: <b style="color:var(--ink);">${fmtTon(g.kho)} tấn</b></div>`
        : '<div class="empty-state">Chưa có hàng nhóm này ở dự án</div>'}
      </div></div>`;
  };
  return `<div style="display:grid; grid-template-columns:repeat(auto-fit,minmax(340px,1fr)); gap:14px; margin-bottom:22px;">${list.map(card).join('')}</div>`;
}

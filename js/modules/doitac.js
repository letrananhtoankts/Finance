// js/modules/doitac.js
// Khách hàng & dự án.
//   #/doitac                      -> "Cần xử lý" + danh sách khách hàng (tìm theo khách hàng / dự án / Sale)
//   #/doitac?c=<id>&tab=duan|hoso|bill|gia|chung  -> CẤP KHÁCH HÀNG: Dự án | Hồ sơ (cả các dự án) | Bill (cả các dự án) | Bảng giá | Thông tin chung
//   Bấm 1 dự án -> sang CẤP DỰ ÁN (#/duan?p=<id>): Đơn hàng | Giao nhận | Bill | Hao hụt | Hồ sơ | Giá — chỉ nội dung của dự án đó.
// Bảng giá = 1 bảng: cột Giá mặc định + cột các dự án có giá riêng; bấm ô để sửa (Admin/Kế toán).
import { mountDocs } from '../core/documents.js';
import { supabase } from '../core/config.js';
import { fmtDate, fmtVND, todayStr, esc, normPartnerName, normProjectName, autoNormalize } from '../core/utils.js';
import { openModal, closeModal } from '../core/modal.js';
import { norm, tokenMatches } from '../core/searchSelect.js';
import { getOverview, mountTodo, chip, sev } from './duan.js';

const EDIT_PRICE_ROLES = ['admin', 'ke_toan', 'sale'];   // sửa giá & thông tin khách/dự án (khớp policy DB trong sql/2026-12-15_gia-sale.sql; Sale chỉ trong phạm vi khách/dự án được gắn)

function params() {
  const sp = new URLSearchParams(window.location.hash.split('?')[1] ?? '');
  return { c: sp.get('c'), tab: sp.get('tab') || 'duan', show: sp.get('show') };
}
const goto = (c, tab, show) => { window.location.hash = '#/doitac' + (c ? `?c=${c}&tab=${tab || 'duan'}${show ? '&show=' + show : ''}` : ''); };

const cutoffText = (d) => (d >= 29 ? 'cuối tháng' : 'ngày ' + d);

export async function render(container, profile, isStale = () => false) {
  const { c: partnerId, tab: tabKey, show: showProject } = params();
  const isAdmin = profile.role === 'admin';
  const canEditPrice = EDIT_PRICE_ROLES.includes(profile.role);
  const canEditInfo = EDIT_PRICE_ROLES.includes(profile.role);

  let categories = [], projects = [], partners = [], ovInfo = null;

  async function loadAll() {
    const { data: p, error } = await supabase.from('partners').select('*').order('name');
    if (isStale()) return;
    if (error) { container.innerHTML = `<div class="error-box">${esc(error.message)}</div>`; return; }
    const [{ data: proj }, { data: cats }] = await Promise.all([
      supabase.from('projects').select('*').order('name'),
      supabase.from('categories').select('*').order('sort_order', { ascending: true, nullsFirst: false }).order('name'),
    ]);
    if (isStale()) return;
    partners = p ?? []; projects = proj ?? []; categories = cats ?? [];
    if (partnerId) await renderPartnerPage(tabKey); else await renderList();
  }

  async function reloadPartnerPage(tab) {
    const { data: proj } = await supabase.from('projects').select('*').order('name');
    projects = proj ?? [];
    await renderPartnerPage(tab);
  }

  // ================= DANH SÁCH KHÁCH HÀNG =================
  async function renderList() {
    container.innerHTML = `
      <div class="page-head">
        <div><h1>Khách hàng &amp; dự án</h1><div class="sub">Chọn khách hàng để xem dự án, hồ sơ, bill, bảng giá — rồi chọn dự án để làm đơn hàng, giao nhận, bill, hao hụt</div></div>
        <button class="btn" id="btnNewPartner">+ Tạo khách hàng mới</button>
      </div>
      <div id="todo"></div>
      <div class="toolbar"><input type="text" id="pSearch" placeholder="Gõ tên khách hàng, dự án, MST hoặc tên Sale để tìm…" style="max-width:420px;width:100%;"></div>
      <div id="partnerList" class="loading">Đang tải...</div>`;
    container.querySelector('#btnNewPartner').addEventListener('click', openNewPartnerModal);

    // Admin: đếm Sale phụ trách mỗi khách hàng (theo khách hàng + theo từng dự án)
    let saleNames = {};
    if (isAdmin) {
      const [{ data: spa }, { data: spra }, { data: sp }] = await Promise.all([
        supabase.from('sale_partner_assignments').select('user_id, partner_id'),
        supabase.from('sale_project_assignments').select('user_id, project_id'),
        supabase.from('profiles').select('id, full_name').eq('role', 'sale'),
      ]);
      const nm = Object.fromEntries((sp ?? []).map(u => [u.id, u.full_name ?? '']));
      if (isStale()) return;
      const sets = {};
      (spa ?? []).forEach(a => { (sets[a.partner_id] ??= new Set()).add(a.user_id); });
      (spra ?? []).forEach(a => { const pr = projects.find(x => x.id === a.project_id); if (pr) (sets[pr.partner_id] ??= new Set()).add(a.user_id); });
      Object.keys(sets).forEach(k => { saleNames[k] = [...sets[k]].map(id => nm[id]).filter(Boolean).sort((a, b) => a.localeCompare(b, 'vi')); });
    }

    // "Cần xử lý" + trạng thái từng dự án (đơn hàng / phiếu chờ / hao hụt chờ KH)
    let ov = null;
    try { ov = await getOverview(true); } catch (e) { /* bỏ qua: danh sách vẫn dùng được */ }
    if (isStale()) return;
    if (ov) mountTodo(container.querySelector('#todo'), ov.todo);
    const stat = (partnerId) => {
      const o = { lv: 'none', cho: 0, hh: 0, hhLate: 0 };
      projects.filter(pr => pr.partner_id === partnerId).forEach(pr => {
        const i = ov?.info.get(pr.id); if (!i) return;
        o.cho += i.cho; o.hh += i.hh; o.hhLate += i.hhLate;
        if ((sev[i.lv] ?? 9) < (sev[o.lv] ?? 9) || (o.lv === 'none' && i.lv !== 'none')) o.lv = i.lv;
      });
      return o;
    };
    const stats = Object.fromEntries(partners.map(p => [p.id, stat(p.id)]));
    const ordered = [...partners].sort((a, b) => (sev[stats[a.id].lv] ?? 9) - (sev[stats[b.id].lv] ?? 9) || stats[b.id].cho - stats[a.id].cho || a.name.localeCompare(b.name, 'vi'));

    const draw = (text) => {
      const tokens = norm(text).split(/\s+/).filter(Boolean);
      const shown = ordered.filter(p => {
        const pj = projects.filter(pr => pr.partner_id === p.id).map(pr => pr.name + ' ' + (pr.code ?? '')).join(' ');
        const tn = norm(p.name + ' ' + (p.mst ?? '') + ' ' + (saleNames[p.id] ?? []).join(' ') + ' ' + pj); return tokens.every(t => tokenMatches(t, tn)); });
      const rows = shown.map(p => {
        const nProj = projects.filter(pr => pr.partner_id === p.id).length;
        const st = stats[p.id];
        const hit = tokens.length ? projects.filter(pr => pr.partner_id === p.id && tokens.every(t => tokenMatches(t, norm(pr.name + ' ' + (pr.code ?? ''))))).slice(0, 2) : [];
        return `<tr data-open-partner="${p.id}" style="cursor:pointer;">
          <td><b class="cell-link">${esc(p.name)}</b>${hit.length ? `<div style="font-size:.74rem;color:var(--ink-soft);">Dự án: ${hit.map(h => esc(h.name)).join(', ')}</div>` : ''}</td>
          <td class="num hide-sm">${nProj}</td>
          <td>${nProj ? chip(st.lv) : '—'}</td>
          <td class="num">${st.cho ? `<b style="color:#B7791F;">${st.cho}</b>` : '—'}</td>
          <td class="num hide-sm">${st.hh ? `${st.hh}${st.hhLate ? ` <span style="color:#C0392B;">(${st.hhLate} quá hạn)</span>` : ''}` : '—'}</td>
          <td class="hide-sm">${esc(p.mst ?? '—')}</td>
          ${isAdmin ? `<td class="hide-sm" style="font-size:.84rem;">${(saleNames[p.id] ?? []).map(esc).join(', ') || '<span style="color:var(--ink-soft);">—</span>'}</td>` : ''}
          <td class="hide-sm">${cutoffText(p.billing_cutoff_day)}</td></tr>`;
      }).join('');
      container.querySelector('#partnerList').innerHTML = `
        <div class="panel"><div class="panel-body" style="padding:0"><table>
          <thead><tr><th>Khách hàng</th><th class="num hide-sm">Dự án</th><th>Đơn hàng</th><th class="num">Phiếu chờ</th><th class="num hide-sm">Hao hụt chờ KH</th><th class="hide-sm">MST</th>${isAdmin ? '<th class="hide-sm">Sale phụ trách</th>' : ''}<th class="hide-sm">Chốt bill</th></tr></thead>
          <tbody>${rows || `<tr><td colspan="${isAdmin ? 8 : 7}" class="empty-state">${partners.length ? 'Không có khách hàng nào khớp' : 'Chưa có khách hàng nào — bấm "Tạo khách hàng mới" ở trên.'}</td></tr>`}</tbody>
        </table></div></div>`;
      container.querySelector('#partnerList').className = '';
      container.querySelectorAll('[data-open-partner]').forEach(tr => tr.addEventListener('click', () => goto(tr.dataset.openPartner, 'duan')));
    };
    draw('');
    container.querySelector('#pSearch').addEventListener('input', (e) => draw(e.target.value));
  }

  // ================= TRANG 1 KHÁCH HÀNG =================
  async function renderPartnerPage(tab) {
    const partner = partners.find(p => p.id === partnerId);
    if (!partner) {
      container.innerHTML = `<div class="error-box">Không tìm thấy khách hàng (hoặc bạn không được gán khách hàng này). <a href="#/doitac">← Về danh sách</a></div>`;
      return;
    }
    const projs = projects.filter(pr => pr.partner_id === partner.id);
    const tabs = [['duan', `Dự án (${projs.length})`], ['hoso', 'Hồ sơ'], ['bill', 'Bill'], ['gia', 'Bảng giá'], ['chung', 'Thông tin chung']];
    const active = tabs.some(t => t[0] === tab) ? tab : 'duan';
    container.innerHTML = `
      <div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:4px;">
        <a href="#/doitac" class="btn secondary small" style="text-decoration:none;">← Khách hàng</a>
        <h1 style="margin:0;font-size:1.3rem;">${esc(partner.name)}</h1>
      </div>
      <div style="color:var(--ink-soft);font-size:.86rem;margin:6px 0 12px 2px;">
        ${[partner.mst ? 'MST ' + esc(partner.mst) : '', partner.hop_dong_so ? 'HĐ ' + esc(partner.hop_dong_so) + (partner.hop_dong_ngay ? ' (' + fmtDate(partner.hop_dong_ngay) + ')' : '') : '', 'Chốt bill ' + cutoffText(partner.billing_cutoff_day), partner.address ? esc(partner.address) : ''].filter(Boolean).join(' · ')}
      </div>
      <div class="ws-tabs">${tabs.map(t => `<a href="#/doitac?c=${partner.id}&tab=${t[0]}" class="${t[0] === active ? 'active' : ''}">${t[1]}</a>`).join('')}</div>
      <div id="pgBody"><div class="loading">Đang tải...</div></div>`;
    const body = container.querySelector('#pgBody');

    if (active === 'chung') { drawInfo(body, partner); return; }
    if (active === 'hoso') { await drawAllDocs(body, partner, projs); return; }
    if (active === 'bill') { await drawBills(body, partner, projs); return; }

    // Giá + Sale cần dữ liệu giá / phân công
    const salesPromise = isAdmin
      ? Promise.all([
          supabase.from('profiles').select('id, full_name, email').eq('role', 'sale').eq('is_active', true).order('full_name'),
          projs.length ? supabase.from('sale_project_assignments').select('user_id, project_id').in('project_id', projs.map(p => p.id)) : { data: [] },
          supabase.from('sale_partner_assignments').select('user_id').eq('partner_id', partner.id),
        ]).then(([a, b, c]) => ({ sales: a.data ?? [], assigns: b.data ?? [], partnerSales: (c.data ?? []).map(x => x.user_id) }))
      : Promise.resolve({ sales: [], assigns: [], partnerSales: [] });
    const [rates, sale] = await Promise.all([loadRateData(partner, projs), salesPromise]);
    if (isStale()) return;
    if (active !== 'gia') { try { ovInfo = (await getOverview()).info; } catch (e) { ovInfo = null; } if (isStale()) return; }
    if (active === 'gia') drawPrices(body, partner, projs, rates); else drawProjects(body, partner, projs, rates, sale);
  }

  // ---- Tab Hồ sơ của KHÁCH HÀNG: hợp đồng nguyên tắc + hồ sơ của TẤT CẢ dự án ----
  async function drawAllDocs(body, partner, projs) {
    body.innerHTML = `<div id="dcNt"></div>
      <h3 style="margin:18px 0 6px;">Hồ sơ theo dự án <span style="font-weight:400;color:var(--ink-soft);font-size:.85rem;">(${projs.length} dự án — bấm để mở)</span></h3>
      <div id="dcPj">${projs.length ? '<div class="loading">Đang tải...</div>' : '<div class="empty-state">Khách hàng chưa có dự án nào.</div>'}</div>`;
    mountDocs(body.querySelector('#dcNt'), { title: 'Hợp đồng nguyên tắc' + (partner.hop_dong_so ? ' — số ' + partner.hop_dong_so : ''), loai: 'hop_dong_nguyen_tac', scope: { partner_id: partner.id }, profile, hint: 'Chưa có hợp đồng nguyên tắc nào được tải lên cho khách hàng này.' });
    if (!projs.length) return;
    const ids = projs.map(p => p.id);
    const [{ data: docs }, { data: orders }] = await Promise.all([
      supabase.from('documents').select('project_id').in('project_id', ids),
      supabase.from('project_orders').select('id, project_id, order_no, ngay_dat').in('project_id', ids).order('order_no'),
    ]);
    if (isStale()) return;
    const cnt = {}; (docs ?? []).forEach(d => { cnt[d.project_id] = (cnt[d.project_id] ?? 0) + 1; });
    const host = body.querySelector('#dcPj');
    host.innerHTML = projs.map(pr => `<details data-pj="${pr.id}" style="border:1px solid var(--line);border-radius:8px;background:var(--panel);margin-bottom:8px;padding:10px 14px;">
        <summary style="cursor:pointer;"><b>${esc(pr.name)}</b> <span style="color:var(--ink-soft);font-size:.82rem;">· ${cnt[pr.id] ? cnt[pr.id] + ' file' : 'chưa có file'}</span></summary>
        <div class="pj-docs" style="margin-top:10px;"></div></details>`).join('');
    host.querySelectorAll('details').forEach(d => d.addEventListener('toggle', async () => {
      if (!d.open || d.dataset.done) return; d.dataset.done = '1';
      const pr = projs.find(x => x.id === d.dataset.pj);
      const box = d.querySelector('.pj-docs');
      box.innerHTML = '<div data-hd></div>' + (orders ?? []).filter(o => o.project_id === pr.id).map(o => `<div data-ord="${o.id}"></div>`).join('');
      await mountDocs(box.querySelector('[data-hd]'), { title: `Hợp đồng dự án${pr.hop_dong_so ? ' — số ' + pr.hop_dong_so : ''}`, loai: 'hop_dong_du_an', scope: { project_id: pr.id }, profile, hint: 'Chưa có hợp đồng dự án.' });
      for (const o of (orders ?? []).filter(x => x.project_id === pr.id)) {
        await mountDocs(box.querySelector(`[data-ord="${o.id}"]`), { title: `Đơn số ${o.order_no}${o.ngay_dat ? ' · ' + fmtDate(o.ngay_dat) : ''}`, loai: 'don_hang', scope: { project_id: pr.id, order_id: o.id }, profile, hint: 'Chưa có scan đơn hàng.' });
      }
    }));
  }

  // ---- Tab Bill của KHÁCH HÀNG: bill của tất cả dự án ----
  async function drawBills(body, partner, projs) {
    if (!projs.length) { body.innerHTML = '<div class="empty-state">Khách hàng chưa có dự án nào.</div>'; return; }
    const { data, error } = await supabase.from('billing_statements')
      .select('id, project_id, tong_phat_sinh, vat_amount, total, status, cong_no_status, paid_at, created_at, billing_periods(period_start, period_end)')
      .in('project_id', projs.map(p => p.id)).order('created_at', { ascending: false });
    if (isStale()) return;
    if (error) { body.innerHTML = `<div class="error-box">${esc(error.message)}</div>`; return; }
    const nameOf = (id) => projs.find(p => p.id === id)?.name ?? '—';
    const rows = (data ?? []).map(b => {
      const per = b.billing_periods;
      const st = b.status === 'cho_ky' ? 'Chờ ký' : b.status !== 'closed' ? 'Nháp' : b.cong_no_status === 'da_thu' ? 'Đã thu' : b.cong_no_status === 'qua_han' ? '<span style="color:var(--red-dark);font-weight:600;">Quá hạn</span>' : 'Chờ thu';
      return `<tr style="cursor:pointer;" data-go="${b.project_id}">
        <td><a href="#/duan?p=${b.project_id}&tab=bangke" class="cell-link"><b>${esc(nameOf(b.project_id))}</b></a><div style="font-size:.74rem;color:var(--ink-soft);">${per ? fmtDate(per.period_start) + ' → ' + fmtDate(per.period_end) : fmtDate(b.created_at)}</div></td>
        <td class="num"><b>${fmtVND(b.total)}</b></td><td>${st}</td>
        <td class="num hide-sm">${fmtVND(b.tong_phat_sinh)}</td><td class="num hide-sm">${fmtVND(b.vat_amount)}</td></tr>`;
    }).join('');
    const sum = (data ?? []).filter(b => b.status === 'closed').reduce((t, b) => t + Number(b.total || 0), 0);
    body.innerHTML = `
      <div style="margin-bottom:10px;font-size:.9rem;">${(data ?? []).length} bill · tổng đã chốt: <b>${fmtVND(sum)}</b></div>
      <div class="panel"><div class="panel-body" style="padding:0"><table>
        <thead><tr><th>Dự án · Kỳ</th><th class="num">Tổng cộng</th><th>Trạng thái</th><th class="num hide-sm">Phát sinh</th><th class="num hide-sm">VAT</th></tr></thead>
        <tbody>${rows || '<tr><td colspan="5" class="empty-state">Chưa có bill nào của khách hàng này. Tạo bill trong từng dự án (tab Bill).</td></tr>'}</tbody></table></div></div>`;
    body.querySelectorAll('tr[data-go]').forEach(tr => tr.addEventListener('click', (e) => { if (!e.target.closest('a')) window.location.hash = `#/duan?p=${tr.dataset.go}&tab=bangke`; }));
  }

  // ---- Tab Dự án ----
  function drawProjects(body, partner, projs, { ovrMap }, { sales, assigns, partnerSales }) {
    const nameOf = (id) => { const u = sales.find(x => x.id === id); return u ? (u.full_name || u.email) : '?'; };
    const draw = (text) => {
      const tokens = norm(text).split(/\s+/).filter(Boolean);
      const shown = projs.filter(p => { const tn = norm(p.name + ' ' + (p.code ?? '')); return tokens.every(t => tokenMatches(t, tn)); })
        .sort((a, b) => (sev[ovInfo?.get(a.id)?.lv] ?? 9) - (sev[ovInfo?.get(b.id)?.lv] ?? 9) || a.name.localeCompare(b.name, 'vi'));
      body.querySelector('#pjBody').innerHTML = shown.map(pr => {
        const own = assigns.filter(a => a.project_id === pr.id).map(a => nameOf(a.user_id));
        const nOvr = Object.keys(ovrMap[pr.id] ?? {}).length;
        const oi = ovInfo?.get(pr.id) ?? { lv: 'none', cho: 0, hh: 0, hhLate: 0 };
        return `<tr>
          <td style="min-width:190px;"><a href="#/duan?p=${pr.id}" class="cell-link"><b>${esc(pr.name)}</b></a> ${canEditInfo ? `<a href="#" data-edit-pj="${pr.id}" style="font-size:.78rem;">sửa</a>` : ''}<div style="font-size:.74rem;color:var(--ink-soft);">${esc([pr.code, pr.vi_tri].filter(Boolean).join(' · '))}</div></td>
          <td>${chip(oi.lv)}</td>
          <td class="num">${oi.cho ? `<b style="color:#B7791F;">${oi.cho}</b>` : '—'}</td>
          <td class="num hide-sm">${oi.hh ? `${oi.hh}${oi.hhLate ? ` <span style="color:#C0392B;">(${oi.hhLate} quá hạn)</span>` : ''}` : '—'}</td>
          <td class="hide-sm">${pr.hop_dong_so ? esc(pr.hop_dong_so) : '<span style="color:var(--ink-soft);">—</span>'}${pr.cong_no_ngay != null ? `<div style="font-size:.74rem;color:var(--ink-soft);">Công nợ ${pr.cong_no_ngay} ngày</div>` : ''}</td>
          <td class="hide-sm">${isAdmin ? `${own.length ? esc(own.join(', ')) : '<span style="color:var(--ink-soft);">—</span>'} <a href="#" data-edit-sale="${pr.id}" style="font-size:.8rem;">đổi</a>` : '<span style="color:var(--ink-soft);">—</span>'}</td>
          <td class="hide-sm" style="white-space:nowrap;">${nOvr ? `<b style="color:var(--red-dark);">${nOvr} giá riêng</b>` : '<span style="color:var(--ink-soft);">Theo giá mặc định</span>'}</td>
</tr>`;
      }).join('') || '<tr><td colspan="7" class="empty-state">Không có dự án nào khớp</td></tr>';
      body.querySelectorAll('[data-edit-pj]').forEach(a => a.addEventListener('click', (e) => { e.preventDefault(); openProjectModal(partner, projs.find(p => p.id === a.dataset.editPj)); }));
      body.querySelectorAll('[data-edit-sale]').forEach(a => a.addEventListener('click', (e) => { e.preventDefault(); openSaleModal(partner, projs.find(p => p.id === a.dataset.editSale), { sales, assigns }); }));
    };
    body.innerHTML = `
      <div style="display:flex;justify-content:space-between;gap:8px;margin-bottom:10px;flex-wrap:wrap;">
        <input type="text" id="pjSearch" placeholder="Tìm dự án…" style="max-width:320px;width:100%;">
        <button class="btn" id="btnNewProject">+ Tạo dự án mới</button></div>
      ${isAdmin && partnerSales.length ? `<div class="muted" style="font-size:.84rem;margin-bottom:8px;">Sale phụ trách cả khách hàng (khai ở mục Người dùng): <b>${esc(partnerSales.map(nameOf).join(', '))}</b></div>` : ''}
      <div class="panel"><div class="panel-body" style="padding:0"><table>
        <thead><tr><th>Dự án</th><th>Đơn hàng</th><th class="num">Phiếu chờ</th><th class="num hide-sm">Hao hụt chờ KH</th><th class="hide-sm">Hợp đồng · Công nợ</th><th class="hide-sm">Sale phụ trách riêng</th><th class="hide-sm">Giá</th></tr></thead>
        <tbody id="pjBody"></tbody></table></div></div>`;
    draw('');
    body.querySelector('#pjSearch').addEventListener('input', (e) => draw(e.target.value));
    body.querySelector('#btnNewProject').addEventListener('click', () => openNewProjectModal(partner));
  }

  function openSaleModal(partner, pr, { sales, assigns }) {
    const mine = assigns.filter(a => a.project_id === pr.id).map(a => a.user_id);
    const dialog = openModal({
      title: `Sale phụ trách — ${esc(pr.name)}`,
      bodyHtml: `<div style="font-size:.8rem;color:var(--ink-soft);margin-bottom:8px;">Gán riêng cho dự án khó cần theo sát. Sale phụ trách cả khách hàng "${esc(partner.name)}" (khai ở mục Người dùng) đã tự thấy mọi dự án của khách này.</div>
        ${sales.map(u => `<label style="display:flex;gap:8px;align-items:center;margin:4px 0;"><input type="checkbox" value="${u.id}" ${mine.includes(u.id) ? 'checked' : ''}> ${esc(u.full_name || u.email)}</label>`).join('') || '<div class="empty-state">Chưa có tài khoản Sale nào.</div>'}`,
      footerHtml: `<button class="btn secondary" id="sCancel">Hủy</button><button class="btn" id="sSave">Lưu</button>`,
    });
    dialog.querySelector('#sCancel').addEventListener('click', closeModal);
    dialog.querySelector('#sSave').addEventListener('click', async () => {
      const picked = [...dialog.querySelectorAll('input:checked')].map(i => i.value);
      const del = await supabase.from('sale_project_assignments').delete().eq('project_id', pr.id);
      let err = del.error;
      if (!err && picked.length) err = (await supabase.from('sale_project_assignments').insert(picked.map(user_id => ({ user_id, project_id: pr.id })))).error;
      if (err) { alert('Lỗi lưu: ' + err.message); return; }
      closeModal();
      await renderPartnerPage('duan');
    });
  }

  // ---- Tab Bảng giá: ma trận Chủng loại × (Giá mặc định | dự án có giá riêng) ----
  function drawPrices(body, partner, projs, rates) {
    const { baseMap, ovrMap } = rates;
    const catsSorted = [...categories].sort((a, b) =>
      (a.group_id ?? '').localeCompare(b.group_id ?? '') || (a.sort_order ?? 9999) - (b.sort_order ?? 9999) || a.name.localeCompare(b.name));
    // Cột dự án hiện: dự án có giá riêng + dự án được chọn từ "Xem giá →"
    const shown = new Set(projs.filter(p => Object.keys(ovrMap[p.id] ?? {}).length).map(p => p.id));
    if (showProject && projs.some(p => p.id === showProject)) shown.add(showProject);
    let filter = '';

    const money = (v) => fmtVND(v);
    function draw() {
      const cols = projs.filter(p => shown.has(p.id));
      const tokens = norm(filter).split(/\s+/).filter(Boolean);
      let last = null, rows = '';
      catsSorted.forEach(c => {
        const tn = norm(c.name);
        if (!tokens.every(t => tokenMatches(t, tn))) return;
        if (c.group_id !== last) { last = c.group_id; rows += `<tr><td colspan="${3 + cols.length}" style="background:var(--gray-tint);font-weight:600;font-size:.76rem;color:var(--ink-soft);">NHÓM ${esc(c.group_id ?? '')}</td></tr>`; }
        const base = baseMap[c.id];
        const edit = canEditPrice ? ' data-editable="1"' : '';
        rows += `<tr><td>${esc(c.name)}</td><td>${esc(c.unit)}</td>
          <td class="num price-cell" data-kind="base" data-cat="${c.id}" data-val="${base ?? ''}"><b>${base != null ? money(base) : '<span style="color:var(--ink-soft);font-weight:400;">— chưa có —</span>'}</b></td>
          ${cols.map(p => { const o = ovrMap[p.id]?.[c.id];
            return o != null
              ? `<td class="num price-cell"${edit} data-kind="ovr" data-proj="${p.id}" data-cat="${c.id}" data-val="${o}" style="color:var(--red-dark);font-weight:700;background:#FDF1F0;">${money(o)}</td>`
              : `<td class="num price-cell"${edit} data-kind="ovr" data-proj="${p.id}" data-cat="${c.id}" data-val="" style="color:var(--ink);font-weight:400;">${base != null ? money(base) : '<span style="color:#B5BAC2;">—</span>'}</td>`; }).join('')}</tr>`;
      });
      const addable = projs.filter(p => !shown.has(p.id));
      body.querySelector('#pgTable').innerHTML = `
        <thead><tr><th style="min-width:200px;">Chủng loại</th><th>ĐVT</th>
          <th class="num">Giá mặc định</th>
          ${cols.map(p => `<th class="num">${esc(p.name)} <a href="#" data-hide="${p.id}" title="Ẩn cột" style="font-weight:400;">✕</a></th>`).join('')}</tr></thead>
        <tbody>${rows || `<tr><td colspan="${3 + cols.length}" class="empty-state">Không có chủng loại nào khớp</td></tr>`}</tbody>`;
      const sel = body.querySelector('#pgAdd');
      sel.innerHTML = `<option value="">+ Thêm cột dự án…</option>` + addable.map(p => `<option value="${p.id}">${esc(p.name)}</option>`).join('');
      sel.style.display = addable.length ? '' : 'none';
      body.querySelectorAll('[data-hide]').forEach(a => a.addEventListener('click', (e) => { e.preventDefault(); shown.delete(a.dataset.hide); draw(); }));
    }

    body.innerHTML = `
      <div class="toolbar" style="gap:10px;flex-wrap:wrap;">
        <input type="text" id="pgFilter" placeholder="Lọc chủng loại: vd 1m, nêm…" style="max-width:300px;width:100%;">
        <select id="pgAdd" style="max-width:260px;"></select>
        <button class="btn secondary small" id="pgHist" style="margin-left:auto;">Lịch sử giá</button>
        ${canEditPrice ? '<button class="btn secondary small" id="pgBulk">Nhập hàng loạt giá mặc định</button>' : ''}
      </div>
      <div class="panel"><div class="panel-body" style="padding:0;overflow-x:auto;"><table id="pgTable"></table></div></div>`;
    draw();
    body.querySelector('#pgFilter').addEventListener('input', (e) => { filter = e.target.value; draw(); });
    body.querySelector('#pgAdd').addEventListener('change', (e) => { if (e.target.value) { shown.add(e.target.value); draw(); } });
    body.querySelector('#pgBulk')?.addEventListener('click', () => openRateModal(partner));
    body.querySelector('#pgHist').addEventListener('click', () => openHistoryModal(partner, projs));

    // Sửa trực tiếp trong ô (Admin / Kế toán)
    body.querySelector('#pgTable').addEventListener('click', (e) => {
      const td = e.target.closest('td.price-cell[data-editable]');
      if (!td || td.querySelector('input')) return;
      const { kind, cat, proj, val } = td.dataset;
      const input = document.createElement('input');
      input.type = 'number'; input.min = '0'; input.value = val; input.style.width = '120px'; input.style.textAlign = 'right';
      td.innerHTML = ''; td.appendChild(input); input.focus(); input.select();
      let done = false;
      const finish = async (save) => {
        if (done) return; done = true;
        const v = input.value === '' ? null : parseFloat(input.value);
        const old = val === '' ? null : parseFloat(val);
        if (!save || v === old || (v !== null && !(v > 0)) || (v === null && kind === 'base')) { draw(); return; }
        input.disabled = true;
        const err = await savePrice(partner, kind, cat, proj, v, ovrMap, baseMap);
        if (err) alert('Lỗi lưu giá: ' + err.message + (/row-level security|policy/i.test(err.message) ? '\n(Chỉ Admin/Kế toán được sửa giá — cần chạy file SQL gia-admin-ke-toan.)' : ''));
        draw();
      };
      input.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') finish(true); else if (ev.key === 'Escape') finish(false); });
      input.addEventListener('blur', () => finish(true));
    });
  }

  // Lưu 1 ô giá. v=null ở cột dự án = xóa giá riêng (quay về giá mặc định).
  async function savePrice(partner, kind, cat, proj, v, ovrMap, baseMap) {
    const today = todayStr();
    if (kind === 'base') {
      const { error } = await supabase.from('partner_rates').upsert(
        [{ partner_id: partner.id, category_id: cat, daily_rate: v, effective_from: today, reason: 'Sửa trực tiếp trong bảng giá' }],
        { onConflict: 'partner_id,category_id,effective_from' });
      if (!error) baseMap[cat] = v;
      return error;
    }
    if (v === null) {
      const { error } = await supabase.from('project_rate_overrides').delete().eq('project_id', proj).eq('category_id', cat).lte('effective_from', today);
      if (!error && ovrMap[proj]) delete ovrMap[proj][cat];
      return error;
    }
    const { error } = await supabase.from('project_rate_overrides').upsert(
      [{ project_id: proj, category_id: cat, daily_rate: v, effective_from: today, reason: 'Sửa trực tiếp trong bảng giá', approved_by: profile.id }],
      { onConflict: 'project_id,category_id,effective_from' });
    if (!error) (ovrMap[proj] ??= {})[cat] = v;
    return error;
  }

  // ---- Tab Thông tin chung ----
  function drawInfo(body, partner) {
    const ro = canEditInfo ? '' : 'disabled';
    body.innerHTML = `
      <div class="panel"><div class="panel-body" style="max-width:720px;">
        <div class="field"><label>Tên công ty</label><input type="text" id="iName" value="${esc(partner.name)}" ${ro}></div>
        <div class="field"><label>Địa chỉ</label><input type="text" id="iAddr" value="${esc(partner.address ?? '')}" ${ro}></div>
        <div class="field-row">
          <div class="field"><label>Mã số thuế</label><input type="text" id="iMst" value="${esc(partner.mst ?? '')}" ${ro}></div>
          <div class="field"><label>Kỳ chốt bill (ngày trong tháng; 31 = cuối tháng)</label><input type="number" id="iCut" min="1" max="31" value="${partner.billing_cutoff_day ?? 15}" ${ro}></div>
        </div>
        <div class="field-row">
          <div class="field"><label>Số hợp đồng nguyên tắc <span style="font-weight:400;color:var(--ink-soft);">(nếu có)</span></label><input type="text" id="iHd" value="${esc(partner.hop_dong_so ?? '')}" ${ro}></div>
          <div class="field"><label>Ngày ký hợp đồng</label><input type="date" id="iNgay" value="${partner.hop_dong_ngay ?? ''}" ${ro}></div>
        </div>
        <div class="field-row">
          <div class="field"><label>Cách tính bill (chuẩn cho mọi dự án của khách) — tính tiền thuê <b>ngày cấp</b> (ngày giao hàng)?</label>
            <select id="iNgayCap" ${ro}><option value="1"${partner.tinh_ngay_cap ?? true ? ' selected' : ''}>Có tính</option><option value="0"${partner.tinh_ngay_cap ?? true ? '' : ' selected'}>Không tính</option></select></div>
          <div class="field"><label>Cách tính bill (chuẩn cho mọi dự án của khách) — tính tiền thuê <b>ngày trả</b> (ngày trả hàng)?</label>
            <select id="iNgayTra" ${ro}><option value="1"${partner.tinh_ngay_tra ?? true ? ' selected' : ''}>Có tính</option><option value="0"${partner.tinh_ngay_tra ?? true ? '' : ' selected'}>Không tính</option></select></div>
        </div>
        ${canEditInfo ? '<button class="btn" id="iSave">Lưu thay đổi</button> <span id="iMsg" style="font-size:.84rem;margin-left:8px;"></span>' : '<div class="muted" style="font-size:.84rem;">Chỉ Admin/Kế toán/Sale sửa được thông tin khách hàng.</div>'}
      </div></div>`;
    if (!canEditInfo) return;
    autoNormalize(body.querySelector('#iName'), normPartnerName);
    body.querySelector('#iSave').addEventListener('click', async () => {
      const name = normPartnerName(body.querySelector('#iName').value);
      if (!name) { alert('Nhập tên công ty.'); return; }
      const patch = {
        name, address: body.querySelector('#iAddr').value || null, mst: body.querySelector('#iMst').value || null,
        billing_cutoff_day: Math.min(31, Math.max(1, parseInt(body.querySelector('#iCut').value) || 15)),
        hop_dong_so: body.querySelector('#iHd').value || null, hop_dong_ngay: body.querySelector('#iNgay').value || null,
      };
      // Cách tính bill: chỉ gửi khi đổi (để file SQL chưa chạy thì các trường khác vẫn lưu được)
      const cap = body.querySelector('#iNgayCap').value === '1', tra = body.querySelector('#iNgayTra').value === '1';
      if (cap !== (partner.tinh_ngay_cap ?? true)) patch.tinh_ngay_cap = cap;
      if (tra !== (partner.tinh_ngay_tra ?? true)) patch.tinh_ngay_tra = tra;
      const { error } = await supabase.from('partners').update(patch).eq('id', partner.id);
      const msg = body.querySelector('#iMsg');
      if (error) { msg.style.color = 'var(--red-dark)'; msg.textContent = 'Lỗi: ' + (/tinh_ngay|schema cache/i.test(error.message) ? 'cần chạy file SQL "2026-12-26_cach-tinh-bill.sql" trước.' : error.message); return; }
      Object.assign(partner, patch);
      msg.style.color = 'var(--green)'; msg.textContent = 'Đã lưu ✓';
    });
  }

  // Lấy toàn bộ giá của 1 đối tác trong 2 lần hỏi (giá khung + giá riêng mọi dự án)
  async function loadRateData(partner, projs) {
    const today = todayStr();
    const ids = projs.map(p => p.id);
    const [{ data: base }, { data: ovr }] = await Promise.all([
      supabase.from('partner_rates').select('category_id, daily_rate, effective_from')
        .eq('partner_id', partner.id).lte('effective_from', today).order('effective_from', { ascending: false }),
      ids.length
        ? supabase.from('project_rate_overrides').select('project_id, category_id, daily_rate, effective_from')
            .in('project_id', ids).lte('effective_from', today).order('effective_from', { ascending: false })
        : Promise.resolve({ data: [] }),
    ]);
    const baseMap = {}, ovrMap = {};
    (base ?? []).forEach(r => { if (!(r.category_id in baseMap)) baseMap[r.category_id] = r.daily_rate; });
    (ovr ?? []).forEach(r => {
      ovrMap[r.project_id] ??= {};
      if (!(r.category_id in ovrMap[r.project_id])) ovrMap[r.project_id][r.category_id] = r.daily_rate;
    });
    return { baseMap, ovrMap };
  }

  // Tạo mới (pr = null) hoặc sửa thông tin dự án.
  function openProjectModal(partner, pr = null) {
    const v = (x) => esc(x ?? '');
    // Cách tính bill 2 cấp: chuẩn ở khách hàng; dự án để trống (null) = theo khách
    const partCap = partner.tinh_ngay_cap ?? true, partTra = partner.tinh_ngay_tra ?? true;
    const effCap = pr?.tinh_ngay_cap ?? partCap, effTra = pr?.tinh_ngay_tra ?? partTra;
    const bodyHtml = `
      <div class="field"><label>Tên dự án</label><input type="text" id="jName" placeholder="VD: Dự Án Diamond Sky" value="${v(pr?.name)}"></div>
      <div class="field-row">
        <div class="field"><label>Mã dự án</label><input type="text" id="jCode" placeholder="VD: VEGA" value="${v(pr?.code)}"></div>
        <div class="field"><label>Số hợp đồng dự án <span style="font-weight:400;color:var(--ink-soft);">(nếu có)</span></label><input type="text" id="jHd" value="${v(pr?.hop_dong_so)}"></div>
      </div>
      <div class="field"><label>Vị trí dự án</label><input type="text" id="jViTri" placeholder="VD: Phường 6, Quận 3, TP.HCM" value="${v(pr?.vi_tri)}"></div>
      <div class="field"><label>Công nợ (số ngày thanh toán)</label><input type="number" id="jCongNo" min="0" placeholder="VD: 30" value="${pr?.cong_no_ngay ?? ''}"></div>
      <div class="field-row">
        <div class="field"><label>Tính tiền thuê <b>ngày cấp</b>?</label>
          <select id="jNgayCap"><option value="1"${effCap ? ' selected' : ''}>Có tính</option><option value="0"${effCap ? '' : ' selected'}>Không tính</option></select></div>
        <div class="field"><label>Tính tiền thuê <b>ngày trả</b>?</label>
          <select id="jNgayTra"><option value="1"${effTra ? ' selected' : ''}>Có tính</option><option value="0"${effTra ? '' : ' selected'}>Không tính</option></select></div>
      </div>
      <div class="muted" style="font-size:.84rem;">Cách tính bill đang <b>${pr?.tinh_ngay_cap == null && pr?.tinh_ngay_tra == null ? 'theo khách hàng' : 'riêng của dự án'}</b>. Để giống chuẩn của khách thì cứ giữ nguyên; chọn khác chuẩn thì dự án này tính riêng.</div>
    `;
    const footerHtml = `<button class="btn secondary" id="jCancel">Hủy</button><button class="btn" id="jSubmit">${pr ? 'Lưu' : 'Tạo dự án'}</button>`;
    const dialog = openModal({ title: pr ? `Sửa dự án — ${esc(pr.name)}` : `Tạo dự án mới — ${esc(partner.name)}`, bodyHtml, footerHtml });

    dialog.querySelector('#jCancel').addEventListener('click', closeModal);
    autoNormalize(dialog.querySelector('#jName'), normProjectName);
    dialog.querySelector('#jSubmit').addEventListener('click', async () => {
      const name = normProjectName(dialog.querySelector('#jName').value);
      const code = dialog.querySelector('#jCode').value.trim();
      if (!name || !code) { alert('Nhập đủ tên dự án và mã dự án.'); return; }
      const hd = dialog.querySelector('#jHd').value.trim(), viTri = dialog.querySelector('#jViTri').value.trim();
      const cn = dialog.querySelector('#jCongNo').value;
      const extra = { vi_tri: viTri || null, hop_dong_so: hd || null, cong_no_ngay: cn === '' ? null : parseInt(cn) };
      // Cách tính bill: giống chuẩn của khách thì lưu trống (tự theo khách, kể cả khi khách đổi sau này); khác chuẩn thì lưu riêng cho dự án
      const cap = dialog.querySelector('#jNgayCap').value === '1', tra = dialog.querySelector('#jNgayTra').value === '1';
      const billOpt = { tinh_ngay_cap: cap === partCap ? null : cap, tinh_ngay_tra: tra === partTra ? null : tra };
      // Chỉ gửi khi có thay đổi / có giá trị riêng (để chưa chạy SQL thì các trường khác vẫn lưu được)
      const billChanged = pr ? (billOpt.tinh_ngay_cap !== (pr.tinh_ngay_cap ?? null) || billOpt.tinh_ngay_tra !== (pr.tinh_ngay_tra ?? null))
                             : (billOpt.tinh_ngay_cap !== null || billOpt.tinh_ngay_tra !== null);
      if (billChanged) Object.assign(extra, billOpt);
      // Chưa chạy SQL thêm cột thì chỉ gửi các trường mới khi có nhập (tránh lỗi khi để trống)
      const send = pr
        ? { name, code, ...extra }
        : { partner_id: partner.id, name, code, status: 'active', ...Object.fromEntries(Object.entries(extra).filter(([k, x]) => x !== null)) };
      const { error } = pr ? await supabase.from('projects').update(send).eq('id', pr.id) : await supabase.from('projects').insert(send);
      if (error) { alert((pr ? 'Lỗi lưu dự án: ' : 'Lỗi tạo dự án: ') + error.message + (/column|schema cache/i.test(error.message) ? '\n(Cần chạy file SQL cách tính bill 2 cấp / thông tin dự án trước.)' : '')); return; }

      const { data: proj } = await supabase.from('projects').select('*').order('name');
      projects = proj ?? [];
      closeModal();
      await reloadPartnerPage('duan');
    });
  }
  const openNewProjectModal = (partner) => openProjectModal(partner, null);

  async function openHistoryModal(partner, projs) {
    const { data, error } = await supabase.from('rate_history').select('*').eq('partner_id', partner.id)
      .order('changed_at', { ascending: false }).limit(500);
    const catName = (id) => categories.find(c => c.id === id)?.name ?? '—';
    const pjName = (id) => projs.find(p => p.id === id)?.name ?? '—';
    const act = { insert: 'Thêm', update: 'Sửa', delete: 'Xóa' };
    // Mỗi lần bấm Lưu = 1 đợt (cùng thời điểm, người sửa, phạm vi) -> gom thành 1 dòng
    const batches = new Map();
    for (const h of data ?? []) {
      const k = `${h.changed_at}|${h.changed_by}|${h.scope}|${h.project_id ?? ''}`;
      if (!batches.has(k)) batches.set(k, { h, items: [] });
      batches.get(k).items.push(h);
    }
    const timeStr = (iso) => `${fmtDate(iso.slice(0, 10))} ${new Date(iso).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}`;
    const rows = [...batches.values()].map(({ h, items }) => {
      const inner = items.map(i => `<tr>
          <td>${esc(catName(i.category_id))}</td>
          <td class="num" style="white-space:nowrap;">${i.old_rate != null ? fmtVND(i.old_rate) : '—'} → ${i.new_rate != null ? '<b>' + fmtVND(i.new_rate) + '</b>' : 'xóa'}</td></tr>`).join('');
      const eff = items.find(i => i.effective_from)?.effective_from;
      return `<details style="border-bottom:1px solid var(--line,#e5e7eb);padding:.55rem 0;">
        <summary style="cursor:pointer;">
          <b>${h.scope === 'project' ? 'Giá riêng: ' + esc(pjName(h.project_id)) : 'Báo giá mặc định'}</b> · ${items.length} chủng loại
          <div style="font-size:.78rem;color:var(--ink-soft);">${timeStr(h.changed_at)} · ${esc(h.changed_by_name ?? '—')}${eff ? ' · áp dụng từ ' + fmtDate(eff) : ''}</div>
        </summary>
        <div style="overflow-x:auto;margin-top:.4rem;"><table><thead><tr><th>Chủng loại</th><th class="num">Giá cũ → mới</th></tr></thead><tbody>${inner}</tbody></table></div>
      </details>`;
    }).join('');
    const bodyHtml = error
      ? `<div class="error-box">Chưa xem được lịch sử: ${esc(error.message)}<br>(Cần chạy file SQL lich-su-gia.)</div>`
      : (rows || '<div class="empty-state">Chưa có thay đổi giá nào được ghi lại.</div>');
    openModal({ title: `Lịch sử giá — ${esc(partner.name)}`, bodyHtml, footerHtml: '<button class="btn secondary" id="hClose">Đóng</button>', wide: true,
      onMount: (dlg) => dlg.querySelector('#hClose').addEventListener('click', closeModal) });
  }

  async function openRateModal(partner, project = null) {
    const isProjectRate = !!project;
    const projsOfPartner = projects.filter(pr => pr.partner_id === partner.id);
    // Giá nền hiện hành: giá khung của đối tác, nếu là dự án thì đè thêm giá riêng đã có
    const { baseMap, ovrMap } = await loadRateData(partner, projsOfPartner);
    const current = {};
    categories.forEach(c => {
      const o = isProjectRate ? ovrMap[project.id]?.[c.id] : undefined;
      current[c.id] = o ?? baseMap[c.id] ?? null;
    });
    const catsSorted = [...categories].sort((a, b) =>
      (a.group_id ?? '').localeCompare(b.group_id ?? '') || (a.sort_order ?? 9999) - (b.sort_order ?? 9999) || a.name.localeCompare(b.name));

    const bodyHtml = `
      <div class="info-box">${isProjectRate
        ? `Các ô đã điền sẵn <b>giá khung mặc định</b> của <b>${esc(partner.name)}</b> làm nền. Chỉ <b>sửa ô nào cần giá riêng</b> cho dự án <b>${esc(project.name)}</b>; ô để nguyên sẽ tiếp tục dùng giá khung.`
        : `Các ô đã điền sẵn giá mặc định hiện hành. Chỉ sửa ô nào cần đổi giá; ô để nguyên sẽ giữ nguyên. Áp dụng cho toàn bộ dự án của <b>${esc(partner.name)}</b>, trừ dự án có giá riêng.`}</div>
      <div class="field-row">
        <div class="field"><label>Ngày hiệu lực</label><input type="date" id="rDate" value="${todayStr()}"></div>
        ${isProjectRate ? `<div class="field"><label>Lý do đổi giá riêng</label><input type="text" id="rReason" placeholder="VD: Thương lượng riêng theo hợp đồng dự án"></div>` : ''}
      </div>
      <div style="max-height:320px; overflow-y:auto; border:1px solid var(--line); border-radius:6px;">
        <table>
          <thead><tr><th>Chủng loại</th><th>ĐVT</th><th class="num" style="width:140px;">Đơn giá/ngày</th></tr></thead>
          <tbody>${catsSorted.map(c => `<tr><td>${esc(c.name)}</td><td>${esc(c.unit)}</td>
            <td><input type="number" data-rate-cat="${c.id}" data-orig="${current[c.id] ?? ''}" value="${current[c.id] ?? ''}" placeholder="—" style="width:120px;"></td></tr>`).join('')}</tbody>
        </table>
      </div>
      <div id="rChanged" style="font-size:.78rem; color:var(--ink-soft); margin-top:8px;">Chưa thay đổi ô nào.</div>
    `;
    const footerHtml = `<button class="btn secondary" id="rCancel">Hủy</button><button class="btn" id="rSubmit">Lưu báo giá</button>`;
    const dialog = openModal({ title: isProjectRate ? `Đặt giá riêng — ${esc(project.name)}` : `Tạo báo giá mặc định — ${esc(partner.name)}`, bodyHtml, footerHtml, wide: true });

    const isChanged = (inp) => {
      const v = parseFloat(inp.value);
      const o = inp.dataset.orig === '' ? NaN : parseFloat(inp.dataset.orig);
      return !isNaN(v) && v > 0 && v !== o;
    };
    dialog.querySelectorAll('[data-rate-cat]').forEach(inp => inp.addEventListener('input', () => {
      const changed = dialog.querySelectorAll('[data-rate-cat]');
      let n = 0;
      changed.forEach(i => { const c = isChanged(i); i.style.borderColor = c ? 'var(--red)' : ''; i.style.fontWeight = c ? '600' : ''; if (c) n++; });
      dialog.querySelector('#rChanged').innerHTML = n ? `Đã thay đổi <b style="color:var(--red-dark);">${n}</b> chủng loại (ô viền đỏ).` : 'Chưa thay đổi ô nào.';
    }));

    dialog.querySelector('#rCancel').addEventListener('click', closeModal);
    dialog.querySelector('#rSubmit').addEventListener('click', async () => {
      const effective_from = dialog.querySelector('#rDate').value;
      const reason = isProjectRate ? (dialog.querySelector('#rReason').value.trim() || 'Đơn giá riêng thiết lập qua giao diện') : 'Báo giá thiết lập qua giao diện';
      const rows = [];
      dialog.querySelectorAll('[data-rate-cat]').forEach(inp => {
        if (!isChanged(inp)) return; // ô giữ nguyên -> không lưu, tiếp tục dùng giá nền
        const val = parseFloat(inp.value);
        rows.push(isProjectRate
          ? { project_id: project.id, category_id: inp.dataset.rateCat, daily_rate: val, effective_from, reason, approved_by: profile.id }
          : { partner_id: partner.id, category_id: inp.dataset.rateCat, daily_rate: val, effective_from, reason });
      });
      if (rows.length === 0) { alert('Chưa có ô nào thay đổi so với giá nền.'); return; }

      const { error } = isProjectRate
        ? await supabase.from('project_rate_overrides').upsert(rows, { onConflict: 'project_id,category_id,effective_from' })
        : await supabase.from('partner_rates').upsert(rows, { onConflict: 'partner_id,category_id,effective_from' });
      if (error) { alert('Lỗi lưu báo giá: ' + error.message); return; }
      closeModal();
      alert(`Đã lưu ${rows.length} dòng đơn giá thay đổi.`);
      await reloadPartnerPage('gia');
    });
  }

  function openNewPartnerModal() {
    const bodyHtml = `
      <div class="field"><label>Tên công ty</label><input type="text" id="pName" placeholder="CÔNG TY ..."></div>
      <div class="field"><label>Địa chỉ</label><input type="text" id="pAddress"></div>
      <div class="field-row">
        <div class="field"><label>Mã số thuế</label><input type="text" id="pMst"></div>
        <div class="field"><label>Kỳ chốt bill (ngày trong tháng; 31 = cuối tháng)</label><input type="number" id="pCutoff" value="15" min="1" max="31"></div>
      </div>
      <div class="field-row">
        <div class="field"><label>Số hợp đồng nguyên tắc <span style="font-weight:400;color:var(--ink-soft);">(nếu có; để trống nếu mỗi công trình một hợp đồng)</span></label><input type="text" id="pHopDong"></div>
        <div class="field"><label>Ngày ký hợp đồng</label><input type="date" id="pNgayKy"></div>
      </div>
    `;
    const footerHtml = `<button class="btn secondary" id="pCancel">Hủy</button><button class="btn" id="pSubmit">Tạo đối tác</button>`;
    const dialog = openModal({ title: 'Tạo đối tác mới', bodyHtml, footerHtml });

    dialog.querySelector('#pCancel').addEventListener('click', closeModal);
    autoNormalize(dialog.querySelector('#pName'), normPartnerName);
    dialog.querySelector('#pSubmit').addEventListener('click', async () => {
      const name = normPartnerName(dialog.querySelector('#pName').value);
      if (!name) { alert('Nhập tên công ty.'); return; }
      const { error } = await supabase.from('partners').insert({
        name,
        address: dialog.querySelector('#pAddress').value || null,
        mst: dialog.querySelector('#pMst').value || null,
        billing_cutoff_day: Math.min(31, Math.max(1, parseInt(dialog.querySelector('#pCutoff').value) || 15)),
        hop_dong_so: dialog.querySelector('#pHopDong').value || null,
        hop_dong_ngay: dialog.querySelector('#pNgayKy').value || null,
      });
      if (error) { alert('Lỗi tạo đối tác: ' + error.message); return; }
      closeModal();
      await loadAll();
    });
  }


  await loadAll();
}

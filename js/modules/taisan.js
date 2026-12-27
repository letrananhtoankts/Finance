// js/modules/taisan.js
// Nguyen tac cot loi: TONG SO HUU = TAI KHO + DANG TAI DU AN, luon dung theo
// cong thuc nay. "Tai kho" lay tu asset_units. "Dang tai du an" tinh tu chinh
// cac phieu giao nhan da CHINH THUC (den tru di, giong het cach billing.js tinh)
// - khong dung trang thai tai_du_an trong asset_units.
// (Tinh nang "can bao tri" tam thoi bo - chua co man hinh nao de danh dau.)
import { supabase } from '../core/config.js';
import { fmtNum, fmtVND, todayStr, esc } from '../core/utils.js';
import { openModal, closeModal } from '../core/modal.js';
import { enhanceSelect } from '../core/searchSelect.js';
import { loadStockNotes, applyFlows } from '../core/stockFlow.js';
import { openPhieuModal, openLichSuModal, KHO_ROLES } from './khoPhieu.js';

export async function render(container, profile, isStale = () => false) {
  container.innerHTML = `
    <div class="page-head">
      <div><h1>Tài sản</h1><div class="sub">Tổng tài sản sở hữu = tại kho + đang tại dự án</div></div>
      <div class="kho-actions" style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
        <span id="btnAddAsset" style="display:inline-flex;gap:8px;flex-wrap:wrap;">
          <button class="btn secondary small" id="btnNhap">+ Nhập mới</button>
          <button class="btn small" id="btnQuyDoi">✂ Quy đổi</button>
          <button class="btn secondary small" id="btnDieuChinh">± Điều chỉnh</button>
        </span>
        <a class="btn secondary small" href="#/khotam" style="text-decoration:none;">Kho tạm</a>
        <button class="btn secondary small" id="btnLichSu">Lịch sử</button>
      </div>
    </div>
    <div class="toolbar ts-tools">
      <label style="display:flex;gap:6px;align-items:center;font-size:.85rem;white-space:nowrap;">Tồn đến hết ngày <input type="date" id="tsDate" style="width:auto;"></label>
      <input type="search" id="tsSearch" placeholder="Tìm chủng loại hoặc nhóm (vd: xà gồ, chống nêm...)" style="flex:1 1 220px; min-width:180px;">
      <select id="tsSort">
        <option value="group">Theo nhóm A–E</option>
        <option value="total">Tổng SL nhiều → ít</option>
        <option value="kho">Tại kho nhiều → ít</option>
        <option value="duan">Tại dự án nhiều → ít</option>
        <option value="value">Giá trị cao → thấp</option>
      </select>
    </div>
    <div id="view-group" class="loading">Đang tải...</div>
  `;

  const today = todayStr();

  const [{ data: groups }, { data: categories }, { data: partners }, { data: projects }, { data: summaryRows }, { data: flowNotes }, { data: adjLines }, { data: whRows }] = await Promise.all([
    supabase.from('groups').select('*').order('id'),
    supabase.from('categories').select('*').order('group_id').order('sort_order'),
    supabase.from('partners').select('*').order('name'),
    supabase.from('projects').select('*').eq('status', 'active').order('name'),
    supabase.from('asset_summary').select('*'),
    loadStockNotes(today).then(data => ({ data })),
    supabase.from('stock_adjustment_lines').select('category_id, delta, stock_adjustments(ngay, warehouse_id)'),
    supabase.from('warehouses').select('*').order('name'),
  ]);
  if (isStale()) return;

  const groupList = groups ?? [], catList = categories ?? [], partnerList = partners ?? [], projList = projects ?? [];
  const summary = summaryRows ?? [];

  // Tồn tại cuối ngày asOf = tồn đầu (asset_units) + phiếu Nhập mới/Quy đổi/Điều chỉnh + mọi phiếu giao nhận (tạm + chính thức) đến hết ngày đó.
  let deployed = {}, khoDelta = {}, soPhieuTam = 0;
  function addQty(categoryId, projectId, delta) {
    if (!deployed[categoryId]) deployed[categoryId] = {};
    deployed[categoryId][projectId] = (deployed[categoryId][projectId] ?? 0) + delta;
  }
  function compute(asOf) {
    const dep = {}, kd = {};
    const addK = (cat, wh, d) => { (kd[cat] ??= {})[wh ?? ''] = (kd[cat][wh ?? ''] ?? 0) + d; };
    const { tam } = applyFlows((flowNotes ?? []).filter(n => n.ngay_ky <= asOf), {
      onProj: (cat, pid, d) => { ((dep[cat] ??= {})[pid] = (dep[cat][pid] ?? 0) + d); },
      onKho: addK,
    });
    (adjLines ?? []).forEach(l => { const a = l.stock_adjustments; if (a && a.ngay <= asOf) addK(l.category_id, a.warehouse_id, Number(l.delta)); });
    return { dep, kd, tam };
  }
  const nowCalc = compute(today);       // số hôm nay — dùng cho ô "Tồn hiện tại" khi lập phiếu kho
  const applyCalc = (c) => { deployed = c.dep; khoDelta = c.kd; soPhieuTam = c.tam; };
  applyCalc(nowCalc);
  const subEl = container.querySelector('.page-head .sub');
  const setSub = (asOf) => {
    if (!subEl) return;
    subEl.textContent = 'Tổng tài sản sở hữu = tại kho + đang tại dự án'
      + (asOf !== today ? ` · số liệu cuối ngày ${asOf.split('-').reverse().join('/')}` : '')
      + (soPhieuTam ? ` · đã tính cả ${soPhieuTam} phiếu giao nhận tạm` : '');
  };
  setSub(today);
  const khoAdj = (categoryId, warehouseId = null) => Object.entries(khoDelta[categoryId] ?? {})
    .filter(([wh]) => warehouseId == null || wh === warehouseId).reduce((x, [, d]) => x + d, 0);

  function projectRowsFor(categoryId) {
    const map = deployed[categoryId] ?? {};
    return Object.entries(map).filter(([, qty]) => qty > 0).map(([projectId, qty]) => ({ projectId, qty }));
  }
  function totalDeployed(categoryId) {
    return projectRowsFor(categoryId).reduce((s, r) => s + r.qty, 0);
  }
  const khoQty = (categoryId) => summary.filter(r => r.category_id === categoryId && r.status === 'kho').reduce((s, r) => s + r.qty, 0) + khoAdj(categoryId);
  const totalOwned = (categoryId) => khoQty(categoryId) + totalDeployed(categoryId);

  const expandedGroups = new Set(groupList.map(g => g.id)); // mặc định sổ hết ra sẵn
  const projName = (id) => projList.find(p => p.id === id)?.name ?? '(dự án đã xóa)';
  const norm = (t) => String(t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();
  const state = { q: '', sort: 'group' };

  const SORTS = {
    total: { label: 'Tổng SL nhiều → ít', key: c => totalOwned(c.id) },
    kho: { label: 'Tại kho nhiều → ít', key: c => khoQty(c.id) },
    duan: { label: 'Tại dự án nhiều → ít', key: c => totalDeployed(c.id) },
    value: { label: 'Giá trị cao → thấp', key: c => totalOwned(c.id) * (c.ref_value ?? 0) },
  };

  function whereText(categoryId) {
    const rows = projectRowsFor(categoryId).sort((a, b) => b.qty - a.qty);
    if (!rows.length) return '<span style="color:var(--ink-soft);">chỉ ở kho</span>';
    const top = rows.slice(0, 3).map(r => `${esc(projName(r.projectId))} <b>${fmtNum(r.qty)}</b>`).join(' · ');
    return top + (rows.length > 3 ? ` <span style="color:var(--ink-soft);">· +${rows.length - 3} dự án</span>` : '');
  }

  function catRow(c, indent, showWhere) {
    const qty = totalOwned(c.id);
    return `<tr data-open-cat="${c.id}" style="cursor:pointer;">
      <td class="hide-sm"></td>
      <td style="${indent ? 'padding-left:28px;' : ''}">${esc(c.name)} <span style="color:var(--ink-soft); font-size:.82rem;">(${esc(c.unit)})</span>${showWhere ? `<div style="font-size:.78rem; color:var(--ink-soft); margin-top:2px;">Nhóm ${esc(c.group_id)} · ${whereText(c.id)}</div>` : ''}</td>
      <td class="num">${fmtNum(khoQty(c.id))}</td>
      <td class="num">${fmtNum(totalDeployed(c.id))}</td>
      <td class="num"><b>${fmtNum(qty)}</b></td>
      <td class="num hide-sm">${fmtVND(c.ref_value)}</td>
      <td class="num hide-sm">${fmtVND(qty * (c.ref_value ?? 0))}</td>
    </tr>`;
  }

  function renderGroupTable() {
    const q = norm(state.q.trim());
    const flat = q || state.sort !== 'group';
    let rowsHtml = '';

    if (flat) {
      let list = catList.filter(c => !q || norm(c.name).includes(q) || norm('nhom ' + c.group_id).includes(q) || norm(groupList.find(g => g.id === c.group_id)?.name).includes(q));
      if (state.sort !== 'group') list = list.sort((a, b) => SORTS[state.sort].key(b) - SORTS[state.sort].key(a));
      else list = list.sort((a, b) => totalOwned(b.id) - totalOwned(a.id));
      list = list.filter(c => totalOwned(c.id) > 0 || q);
      rowsHtml = list.map(c => catRow(c, false, true)).join('') || '<tr><td colspan="7" class="empty-state">Không tìm thấy chủng loại nào</td></tr>';
    } else {
      groupList.forEach(g => {
        const catsInGroup = catList.filter(c => c.group_id === g.id).sort((a, b) => a.sort_order - b.sort_order);
        const groupTotalQty = catsInGroup.reduce((s, c) => s + totalOwned(c.id), 0);
        const groupTotalValue = catsInGroup.reduce((s, c) => s + totalOwned(c.id) * (c.ref_value ?? 0), 0);
        const isOpen = expandedGroups.has(g.id);
        rowsHtml += `<tr data-toggle-group="${g.id}" style="background:#F0F2F5; font-weight:700;">
          <td class="hide-sm" style="white-space:nowrap;"><span style="color:var(--ink-soft);">${isOpen ? '▾' : '▸'}</span>&nbsp;Nhóm ${g.id}</td>
          <td>${esc(g.name)} <span style="color:var(--ink-soft); font-weight:400;">· ${catsInGroup.length} loại</span>
            <a href="#" data-group-where="${g.id}" style="font-weight:600; font-size:.82rem; margin-left:6px;">Phân bổ</a></td>
          <td class="num">${fmtNum(catsInGroup.reduce((s, c) => s + khoQty(c.id), 0))}</td>
          <td class="num">${fmtNum(catsInGroup.reduce((s, c) => s + totalDeployed(c.id), 0))}</td>
          <td class="num">${groupTotalQty ? fmtNum(groupTotalQty) : ''}</td>
          <td class="hide-sm"></td>
          <td class="num hide-sm">${fmtVND(groupTotalValue)}</td>
        </tr>`;
        if (isOpen) {
          catsInGroup.forEach(c => { rowsHtml += catRow(c, true, false); });
          if (catsInGroup.length === 0) rowsHtml += `<tr><td></td><td colspan="6" class="empty-state">Chưa có chủng loại nào trong nhóm này</td></tr>`;
        }
      });
    }

    container.querySelector('#view-group').innerHTML = `
      <div class="panel"><div class="panel-body" style="padding:0">
        <table>
          <thead><tr><th class="hide-sm" style="width:96px;">Nhóm</th><th>Tên</th><th class="num">Tại kho</th><th class="num">Tại dự án</th><th class="num">Tổng</th><th class="num hide-sm">Đơn giá</th><th class="num hide-sm">Thành tiền</th></tr></thead>
          <tbody>${rowsHtml || '<tr><td colspan="7" class="empty-state">Chưa có nhóm hàng nào</td></tr>'}</tbody>
        </table>
      </div></div>`;

    container.querySelectorAll('[data-toggle-group]').forEach(tr => {
      tr.addEventListener('click', () => {
        const id = tr.dataset.toggleGroup;
        if (expandedGroups.has(id)) expandedGroups.delete(id); else expandedGroups.add(id);
        renderGroupTable();
      });
    });
    container.querySelectorAll('[data-group-where]').forEach(a => {
      a.addEventListener('click', e => { e.preventDefault(); e.stopPropagation(); openGroupWhereModal(groupList.find(g => g.id === a.dataset.groupWhere)); });
    });
    container.querySelectorAll('[data-open-cat]').forEach(tr => {
      tr.addEventListener('click', () => openCategoryDetailModal(catList.find(c => c.id === tr.dataset.openCat)));
    });
  }

  // Nhóm đang nằm ở đâu: gộp theo dự án, xếp theo GIÁ TRỊ (các chủng loại khác đơn vị nên không cộng số lượng)
  function openGroupWhereModal(g) {
    const cats = catList.filter(c => c.group_id === g.id);
    const byProj = {};
    cats.forEach(c => projectRowsFor(c.id).forEach(r => {
      (byProj[r.projectId] ??= { value: 0, items: [] });
      byProj[r.projectId].value += r.qty * (c.ref_value ?? 0);
      byProj[r.projectId].items.push({ c, qty: r.qty });
    }));
    const khoValue = cats.reduce((s, c) => s + khoQty(c.id) * (c.ref_value ?? 0), 0);
    const rows = Object.entries(byProj).sort((a, b) => b[1].value - a[1].value).map(([pid, v], i) => {
      const detail = v.items.sort((a, b) => b.qty - a.qty).map(it => `${esc(it.c.name)} <b>${fmtNum(it.qty)}</b>`).join(' · ');
      const partnerName = partnerList.find(pt => pt.id === projList.find(p => p.id === pid)?.partner_id)?.name ?? '';
      return `<tr><td class="hide-sm">${i + 1}</td><td>${esc(projName(pid))}<div style="font-size:.78rem; color:var(--ink-soft);">${esc(partnerName)}</div></td><td class="hide-sm" style="font-size:.82rem;">${detail}</td><td class="num">${fmtVND(v.value)}</td></tr>`;
    }).join('');
    const khoItems = cats.filter(c => khoQty(c.id) > 0).sort((a, b) => khoQty(b.id) - khoQty(a.id)).map(c => `${esc(c.name)} <b>${fmtNum(khoQty(c.id))}</b>`).join(' · ');
    const bodyHtml = `
      <table>
        <thead><tr><th class="hide-sm" style="width:40px;">STT</th><th>Nơi chứa</th><th class="hide-sm">Chi tiết chủng loại</th><th class="num">Giá trị</th></tr></thead>
        <tbody>
          <tr style="background:#F0F2F5;"><td class="hide-sm"></td><td><b>Tại kho</b></td><td class="hide-sm" style="font-size:.82rem;">${khoItems || '—'}</td><td class="num"><b>${fmtVND(khoValue)}</b></td></tr>
          ${rows || '<tr><td colspan="4" class="empty-state">Chưa có chủng loại nào của nhóm này ở dự án</td></tr>'}
        </tbody>
      </table>`;
    openModal({ title: `Nhóm ${esc(g.id)} — ${esc(g.name)}: đang nằm ở đâu`, bodyHtml, footerHtml: '', wide: true });
  }

  function openCategoryDetailModal(category) {
    const kho = khoQty(category.id);
    const atProjects = projectRowsFor(category.id).sort((a, b) => b.qty - a.qty);

    const projectRows = atProjects.map((r, i) => {
      const proj = projList.find(p => p.id === r.projectId);
      const partnerName = partnerList.find(pt => pt.id === proj?.partner_id)?.name ?? '';
      return `<tr>
        <td class="hide-sm">${i + 1}</td>
        <td>${esc(proj?.name ?? '(dự án đã xóa)')}</td>
        <td class="hide-sm" style="color:var(--ink-soft); font-size:.82rem;">${esc(partnerName)}</td>
        <td class="num">${fmtNum(r.qty)}</td>
        <td class="num hide-sm">${fmtVND(r.qty * (category.ref_value ?? 0))}</td>
      </tr>`;
    }).join('');

    const bodyHtml = `
      <table>
        <thead><tr><th class="hide-sm" style="width:40px;">STT</th><th>Nơi chứa</th><th class="hide-sm">Khách hàng</th><th class="num">Số lượng (${esc(category.unit)})</th><th class="num hide-sm">Giá trị</th></tr></thead>
        <tbody>
          <tr style="background:#F0F2F5; font-weight:700;"><td class="hide-sm"></td><td>Tại kho</td><td class="hide-sm"></td><td class="num">${fmtNum(kho)}</td><td class="num hide-sm">${fmtVND(kho * (category.ref_value ?? 0))}</td></tr>
          ${projectRows || '<tr><td colspan="5" class="empty-state">Không có ở dự án nào — toàn bộ đang tại kho</td></tr>'}
        </tbody>
      </table>
    `;
    openModal({ title: category.name, bodyHtml, footerHtml: '', wide: true });
  }

  const warehouses = whRows ?? [];
  const stockOf = (categoryId, warehouseId) => summary.filter(r => r.category_id === categoryId && r.status === 'kho' && r.warehouse_id === warehouseId).reduce((x, r) => x + r.qty, 0)
    + Object.entries(nowCalc.kd[categoryId] ?? {}).filter(([wh]) => wh === warehouseId).reduce((x, [, d]) => x + d, 0);
  const phieuCtx = { profile, categories: catList, warehouses, stockOf, onDone: () => render(container, profile, isStale) };
  container.querySelector('#btnNhap').addEventListener('click', () => openPhieuModal('nhap_moi', phieuCtx));
  container.querySelector('#btnQuyDoi').addEventListener('click', () => openPhieuModal('quy_doi', phieuCtx));
  container.querySelector('#btnDieuChinh').addEventListener('click', () => openPhieuModal('dieu_chinh', phieuCtx));
  container.querySelector('#btnLichSu').addEventListener('click', () => openLichSuModal(catList, warehouses));
  if (!KHO_ROLES.includes(profile.role)) container.querySelector('#btnAddAsset').style.display = 'none';


  const dateEl = container.querySelector('#tsDate');
  dateEl.value = today; dateEl.max = today;
  dateEl.addEventListener('change', () => {
    const d = dateEl.value && dateEl.value <= today ? dateEl.value : today;
    dateEl.value = d;
    applyCalc(d === today ? nowCalc : compute(d)); setSub(d); renderGroupTable();
  });
  container.querySelector('#tsSearch').addEventListener('input', e => { state.q = e.target.value; renderGroupTable(); });
  container.querySelector('#tsSort').addEventListener('change', e => { state.sort = e.target.value; renderGroupTable(); });
  renderGroupTable();
}

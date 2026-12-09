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
        <button class="btn secondary small" id="btnLichSu">Lịch sử</button>
      </div>
    </div>
    <div id="view-group" class="loading">Đang tải...</div>
  `;

  const today = todayStr();

  const [{ data: groups }, { data: categories }, { data: partners }, { data: projects }, { data: summaryRows }, { data: arrivals }, { data: departures }, { data: whRows }] = await Promise.all([
    supabase.from('groups').select('*').order('id'),
    supabase.from('categories').select('*').order('group_id').order('sort_order'),
    supabase.from('partners').select('*').order('name'),
    supabase.from('projects').select('*').eq('status', 'active').order('name'),
    supabase.from('asset_summary_live').select('*'),
    supabase.from('transfer_notes')
      .select('to_location_id, transfer_note_items(category_id, sl_xuat, sl_thuc_nhan)')
      .eq('to_location_type', 'du_an').eq('status', 'chinh_thuc').lte('ngay_ky', today),
    supabase.from('transfer_notes')
      .select('from_location_id, transfer_note_items(category_id, sl_xuat, sl_thuc_nhan)')
      .eq('from_location_type', 'du_an').eq('status', 'chinh_thuc').lte('ngay_ky', today),
    supabase.from('warehouses').select('*').order('name'),
  ]);
  if (isStale()) return;

  const groupList = groups ?? [], catList = categories ?? [], partnerList = partners ?? [], projList = projects ?? [];
  const summary = summaryRows ?? [];

  const deployed = {};
  function addQty(categoryId, projectId, delta) {
    if (!deployed[categoryId]) deployed[categoryId] = {};
    deployed[categoryId][projectId] = (deployed[categoryId][projectId] ?? 0) + delta;
  }
  (arrivals ?? []).forEach(n => n.transfer_note_items.forEach(it => {
    addQty(it.category_id, n.to_location_id, Number(it.sl_thuc_nhan ?? it.sl_xuat));
  }));
  (departures ?? []).forEach(n => n.transfer_note_items.forEach(it => {
    addQty(it.category_id, n.from_location_id, -Number(it.sl_thuc_nhan ?? it.sl_xuat));
  }));

  function projectRowsFor(categoryId) {
    const map = deployed[categoryId] ?? {};
    return Object.entries(map).filter(([, qty]) => qty > 0).map(([projectId, qty]) => ({ projectId, qty }));
  }
  function totalDeployed(categoryId) {
    return projectRowsFor(categoryId).reduce((s, r) => s + r.qty, 0);
  }
  const khoQty = (categoryId) => summary.filter(r => r.category_id === categoryId && r.status === 'kho').reduce((s, r) => s + r.qty, 0);
  const totalOwned = (categoryId) => khoQty(categoryId) + totalDeployed(categoryId);

  const expandedGroups = new Set(groupList.map(g => g.id)); // mặc định sổ hết ra sẵn — không nhiều nhóm nên không cần thu gọn

  function renderGroupTable() {
    let rowsHtml = '';
    groupList.forEach(g => {
      const catsInGroup = catList.filter(c => c.group_id === g.id).sort((a, b) => a.sort_order - b.sort_order);
      const groupTotalQty = catsInGroup.reduce((s, c) => s + totalOwned(c.id), 0);
      const groupTotalValue = catsInGroup.reduce((s, c) => s + totalOwned(c.id) * (c.ref_value ?? 0), 0);
      const isOpen = expandedGroups.has(g.id);

      rowsHtml += `<tr data-toggle-group="${g.id}" style="background:#F0F2F5; font-weight:700;">
        <td style="white-space:nowrap;"><span style="color:var(--ink-soft);">${isOpen ? '▾' : '▸'}</span>&nbsp;Nhóm ${g.id}</td>
        <td>${esc(g.name)} <span style="color:var(--ink-soft); font-weight:400;">· ${catsInGroup.length} chủng loại</span></td>
        <td class="num">${groupTotalQty ? fmtNum(groupTotalQty) : ''}</td>
        <td></td>
        <td class="num">${fmtVND(groupTotalValue)}</td>
      </tr>`;

      if (isOpen) {
        catsInGroup.forEach(c => {
          const qty = totalOwned(c.id);
          const value = qty * (c.ref_value ?? 0);
          rowsHtml += `<tr data-open-cat="${c.id}" style="cursor:pointer;">
            <td></td>
            <td style="padding-left:28px;">${esc(c.name)} <span style="color:var(--ink-soft); font-size:.82rem;">(${esc(c.unit)})</span></td>
            <td class="num">${fmtNum(qty)}</td>
            <td class="num">${fmtVND(c.ref_value)}</td>
            <td class="num">${fmtVND(value)}</td>
          </tr>`;
        });
        if (catsInGroup.length === 0) {
          rowsHtml += `<tr><td></td><td colspan="4" class="empty-state">Chưa có chủng loại nào trong nhóm này</td></tr>`;
        }
      }
    });

    container.querySelector('#view-group').innerHTML = `
      <div class="panel"><div class="panel-body" style="padding:0">
        <table>
          <thead><tr><th style="width:96px;">Nhóm</th><th>Tên</th><th class="num">Tổng SL sở hữu</th><th class="num">Đơn giá</th><th class="num">Thành tiền</th></tr></thead>
          <tbody>${rowsHtml || '<tr><td colspan="5" class="empty-state">Chưa có nhóm hàng nào</td></tr>'}</tbody>
        </table>
      </div></div>`;

    container.querySelectorAll('[data-toggle-group]').forEach(tr => {
      tr.addEventListener('click', () => {
        const id = tr.dataset.toggleGroup;
        if (expandedGroups.has(id)) expandedGroups.delete(id); else expandedGroups.add(id);
        renderGroupTable();
      });
    });
    container.querySelectorAll('[data-open-cat]').forEach(tr => {
      tr.addEventListener('click', () => openCategoryDetailModal(catList.find(c => c.id === tr.dataset.openCat)));
    });
  }

  function openCategoryDetailModal(category) {
    const kho = khoQty(category.id);
    const atProjects = projectRowsFor(category.id).sort((a, b) => b.qty - a.qty);
    const atProjectsTotal = atProjects.reduce((s, r) => s + r.qty, 0);
    const owned = kho + atProjectsTotal;
    const totalValue = owned * (category.ref_value ?? 0);

    const projectRows = atProjects.map((r, i) => {
      const proj = projList.find(p => p.id === r.projectId);
      const partnerName = partnerList.find(pt => pt.id === proj?.partner_id)?.name ?? '';
      return `<tr>
        <td>${i + 1}</td>
        <td>${esc(proj?.name ?? '(dự án đã xóa)')}</td>
        <td style="color:var(--ink-soft); font-size:.82rem;">${esc(partnerName)}</td>
        <td class="num">${fmtNum(r.qty)}</td>
        <td class="num">${fmtVND(r.qty * (category.ref_value ?? 0))}</td>
      </tr>`;
    }).join('');

    const bodyHtml = `
      <div style="font-size:.85rem; color:var(--ink-soft); margin-bottom:14px; line-height:1.8;">
        Đơn giá TS: <b>${fmtVND(category.ref_value)}</b>/${esc(category.unit)} &nbsp;·&nbsp;
        <b style="color:var(--ink);">Tổng tài sản sở hữu: ${fmtNum(owned)} ${esc(category.unit)}</b> (giá trị <b>${fmtVND(totalValue)}</b>)<br>
        = Tại kho: <b>${fmtNum(kho)}</b> &nbsp;+&nbsp;
        Đang tại dự án: <b>${fmtNum(atProjectsTotal)}</b> (${atProjects.length} dự án)
      </div>
      <b>Đang nằm tại các dự án:</b>
      <table style="margin-top:6px;">
        <thead><tr><th style="width:40px;">STT</th><th>Dự án</th><th>Khách hàng</th><th class="num">Số lượng</th><th class="num">Giá trị</th></tr></thead>
        <tbody>${projectRows || '<tr><td colspan="5" class="empty-state">Hiện không có ở dự án nào — toàn bộ đang tại kho</td></tr>'}</tbody>
      </table>
    `;
    openModal({ title: category.name, bodyHtml, footerHtml: '', wide: true });
  }

  const warehouses = whRows ?? [];
  const stockOf = (categoryId, warehouseId) => summary.filter(r => r.category_id === categoryId && r.status === 'kho' && r.warehouse_id === warehouseId).reduce((x, r) => x + r.qty, 0);
  const phieuCtx = { profile, categories: catList, warehouses, stockOf, onDone: () => render(container, profile, isStale) };
  container.querySelector('#btnNhap').addEventListener('click', () => openPhieuModal('nhap_moi', phieuCtx));
  container.querySelector('#btnQuyDoi').addEventListener('click', () => openPhieuModal('quy_doi', phieuCtx));
  container.querySelector('#btnDieuChinh').addEventListener('click', () => openPhieuModal('dieu_chinh', phieuCtx));
  container.querySelector('#btnLichSu').addEventListener('click', () => openLichSuModal(catList, warehouses));
  if (!KHO_ROLES.includes(profile.role)) container.querySelector('#btnAddAsset').style.display = 'none';


  renderGroupTable();
}

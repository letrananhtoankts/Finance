// js/modules/danhmuc.js
// Admin: khai báo dữ liệu đầu vào dùng chung: tên thiết bị (theo nhóm A-E), nhà cung cấp,
// loại xe, và đơn vị vận chuyển. Điều phối: chỉ THÊM thiết bị mới + thêm/sửa nhà cung cấp.

import { supabase } from '../core/config.js';
import { requireRole } from '../core/auth.js';
import { openModal, closeModal } from '../core/modal.js';
import { fmtVND, esc } from '../core/utils.js';

export async function render(container, profile, isStale = () => false) {
  if (!['admin', 'dieu_phoi'].includes(profile.role)) {
    container.innerHTML = `<div class="error-box">Chỉ Admin hoặc Điều phối mới truy cập được mục này.</div>`;
    return;
  }
  const isAdmin = profile.role === 'admin';

  container.innerHTML = `
    <div class="page-head">
      <div><h1>Danh mục</h1><div class="sub">Thiết bị, nhà cung cấp và loại xe dùng chung cho phiếu giao nhận / phiếu kho</div></div>
    </div>

    <div class="panel" style="margin-bottom:18px;">
      <div class="panel-head"><h3>Nhóm hàng &amp; thiết bị</h3></div>
      <div class="panel-body" style="padding:0"><table id="groupTable"><tbody><tr><td class="loading">Đang tải...</td></tr></tbody></table></div>
    </div>

    <div class="panel" style="margin-bottom:18px;">
      <div class="panel-head"><h3>Nhà cung cấp (nơi xuất khi nhập mới)</h3><button class="btn small" id="btnNewSupplier">+ Thêm nhà cung cấp</button></div>
      <div class="panel-body" style="padding:0"><table id="supplierTable"><tbody><tr><td class="loading">Đang tải...</td></tr></tbody></table></div>
    </div>

    <div class="panel" style="margin-bottom:18px;" data-admin-only>
      <div class="panel-head"><h3>Loại xe vận chuyển</h3><button class="btn small" id="btnNewVehicle">+ Thêm loại xe</button></div>
      <div class="panel-body" style="padding:0"><table id="vehicleTable"><tbody><tr><td class="loading">Đang tải...</td></tr></tbody></table></div>
    </div>

    <div class="panel" style="margin-bottom:18px;" data-admin-only>
      <div class="panel-head"><h3>Đơn vị vận chuyển (nhà xe thuê ngoài — tùy chọn)</h3><button class="btn small" id="btnNewCarrier">+ Thêm đơn vị vận chuyển</button></div>
      <div class="panel-body" style="padding:0"><table id="carrierTable"><tbody><tr><td class="loading">Đang tải...</td></tr></tbody></table></div>
    </div>

    <div class="panel" data-admin-only>
      <div class="panel-head"><h3>Xe của công ty</h3><button class="btn small" id="btnNewCompanyVehicle">+ Thêm xe</button></div>
      <div class="panel-body" style="padding:0"><table id="companyVehicleTable"><tbody><tr><td class="loading">Đang tải...</td></tr></tbody></table></div>
    </div>
  `;

  if (!isAdmin) container.querySelectorAll('[data-admin-only]').forEach(p => p.remove());
  const { data: groups } = await supabase.from('groups').select('*').order('id');
  if (isStale()) return;
  const groupList = groups ?? [];

  let categories = [];
  let vehicleTypesList = [];

  // ================= NHÓM HÀNG (list chính) =================
  async function loadCategories() {
    const { data, error } = await supabase.from('categories').select('*').order('group_id').order('sort_order');
    if (isStale()) return;
    if (error) { container.querySelector('#groupTable').innerHTML = `<tr><td class="error-box">${error.message}</td></tr>`; return; }
    categories = data ?? [];
    renderGroupTable();
  }

  function renderGroupTable() {
    const rows = groupList.map(g => {
      const count = categories.filter(c => c.group_id === g.id).length;
      return `<tr data-open-group="${g.id}" style="cursor:pointer;">
        <td><b class="cell-link">${g.id}</b></td>
        <td>${esc(g.name)}</td>
        <td class="num">${count}</td>
      </tr>`;
    }).join('');

    container.querySelector('#groupTable').innerHTML = `
      <thead><tr><th style="width:60px;">Nhóm</th><th>Tên nhóm</th><th class="num">Số thiết bị</th></tr></thead>
      <tbody>${rows || '<tr><td colspan="3" class="empty-state">Chưa có nhóm hàng nào</td></tr>'}</tbody>`;

    container.querySelectorAll('[data-open-group]').forEach(tr => {
      tr.addEventListener('click', () => openGroupDetailModal(groupList.find(g => g.id === tr.dataset.openGroup)));
    });
  }

  // ================= MODAL CHI TIẾT 1 NHÓM =================
  function openGroupDetailModal(group) {
    const bodyHtml = `
      <div style="display:flex; justify-content:flex-end; margin-bottom:10px;">
        <button class="btn small" id="gAddCat">+ Thêm thiết bị vào nhóm ${group.id}</button>
      </div>
      <table id="catInGroupTable"></table>
    `;
    const dialog = openModal({ title: `${esc(group.id)} — ${esc(group.name)}`, bodyHtml, footerHtml: '', wide: true });

    function renderItems() {
      const items = categories.filter(c => c.group_id === group.id).sort((a, b) => a.sort_order - b.sort_order);
      const rows = items.map(c => `<tr>
        <td class="ma-tb">${esc(c.code || '—')}</td><td>${esc(c.name)}</td><td>${esc(c.unit)}</td>
        <td class="num">${fmtVND(c.ref_value)}</td>
        <td class="num">${c.weight_kg != null ? Number(c.weight_kg).toLocaleString('vi-VN') : '—'}</td>
        <td>${esc(c.coating || '—')}</td>
        <td>${c.is_convertible ? '<span class="badge chinh">Có</span>' : '—'}</td>
        <td>${isAdmin ? `<button class="btn secondary small" data-edit-cat="${c.id}">Sửa</button>` : ''}</td>
      </tr>`).join('');

      dialog.querySelector('#catInGroupTable').innerHTML = `
        <thead><tr><th>Mã TB</th><th>Tên thiết bị &amp; quy cách</th><th>ĐVT</th><th class="num">Trị giá TS</th><th class="num">TL (kg)</th><th>Lớp mạ</th><th>Quy đổi</th><th></th></tr></thead>
        <tbody>${rows || '<tr><td colspan="8" class="empty-state">Chưa có thiết bị nào trong nhóm này</td></tr>'}</tbody>`;

      dialog.querySelectorAll('[data-edit-cat]').forEach(btn =>
        btn.addEventListener('click', () => openCatModal(categories.find(c => c.id === btn.dataset.editCat), group, renderItems)));
    }
    renderItems();

    dialog.querySelector('#gAddCat').addEventListener('click', () => openCatModal(null, group, renderItems));
  }

  // ================= THÊM/SỬA 1 THIẾT BỊ =================
  // defaultGroup: nhóm được chọn sẵn khi thêm mới từ trong modal chi tiết nhóm
  // onSaved: callback vẽ lại danh sách trong modal chi tiết đang mở (nếu có)
  function openCatModal(existing, defaultGroup, onSaved) {
    const isNew = !existing;
    const bodyHtml = `
      <div class="field"><label>Nhóm hàng</label>
        <select id="cGroup">${groupList.map(g => `<option value="${g.id}" ${(existing?.group_id ?? defaultGroup?.id) === g.id ? 'selected' : ''}>${esc(g.id)} — ${esc(g.name)}</option>`).join('')}</select>
      </div>
      <div class="field"><label>Mã TB</label><input type="text" id="cMa" value="${esc(existing?.code ?? '')}" placeholder="VD: RL1.5, H3, I2.5"></div>
      <div class="field"><label>Tên thiết bị &amp; quy cách</label><input type="text" id="cName" value="${existing?.name ?? ''}" placeholder="VD: Chống Nêm D48.3x2.0, L=1500 CĐ"></div>
      <div class="field-row">
        <div class="field"><label>Đơn vị tính</label><input type="text" id="cUnit" value="${existing?.unit ?? ''}" placeholder="Cây / Cái / Thanh..."></div>
        <div class="field"><label>Trị giá thiết bị (đơn giá đền bù tham chiếu)</label><input type="number" id="cRefValue" value="${existing?.ref_value ?? ''}"></div>
      </div>
      <div class="field-row">
        <div class="field"><label>Trọng lượng (kg, ±5%)</label><input type="number" step="0.1" id="cWeight" value="${existing?.weight_kg ?? ''}"></div>
        <div class="field"><label>Lớp mạ / hoàn thiện</label><input type="text" id="cCoating" value="${existing?.coating ?? ''}" placeholder="Kẽm nóng / Kẽm lạnh / Sơn dầu..."></div>
      </div>
      <div class="field"><label><input type="checkbox" id="cConvertible" ${existing?.is_convertible ? 'checked' : ''} style="width:auto; margin-right:6px;">Cho phép quy đổi quy cách khi trả (xà gồ/thép hộp)</label></div>
    `;
    const footerHtml = `<button class="btn secondary" id="cCancel">Hủy</button><button class="btn" id="cSubmit">${isNew ? 'Thêm thiết bị' : 'Lưu thay đổi'}</button>`;
    const dialog = openModal({ title: isNew ? 'Thêm thiết bị mới' : `Sửa — ${esc(existing.name)}`, bodyHtml, footerHtml });

    dialog.querySelector('#cCancel').addEventListener('click', closeModal);
    dialog.querySelector('#cSubmit').addEventListener('click', async () => {
      const payload = {
        group_id: dialog.querySelector('#cGroup').value,
        name: dialog.querySelector('#cName').value.trim(),
        unit: dialog.querySelector('#cUnit').value.trim(),
        ref_value: parseFloat(dialog.querySelector('#cRefValue').value) || 0,
        weight_kg: parseFloat(dialog.querySelector('#cWeight').value) || null,
        coating: dialog.querySelector('#cCoating').value.trim() || null,
        is_convertible: dialog.querySelector('#cConvertible').checked,
      };
      payload.code = dialog.querySelector('#cMa').value.trim();
      if (!payload.code) { alert('Nhập Mã TB.'); return; }
      if (!payload.name || !payload.unit) { alert('Nhập đủ tên thiết bị và đơn vị tính.'); return; }

      const { error } = isNew
        ? await supabase.from('categories').insert(payload)
        : await supabase.from('categories').update(payload).eq('id', existing.id);
      if (error) { alert('Lỗi lưu: ' + error.message); return; }

      closeModal();
      await loadCategories();
      if (onSaved) onSaved();
    });
  }

  // ================= NHÀ CUNG CẤP =================
  async function loadSuppliers() {
    const { data, error } = await supabase.from('suppliers').select('*').order('name');
    if (isStale()) return;
    const table = container.querySelector('#supplierTable');
    if (error) { table.innerHTML = `<tr><td class="error-box">${esc(error.message)}${/relation|does not exist|schema cache/i.test(error.message) ? ' — cần chạy file SQL 2026-12-22_nha-cung-cap-nhap-moi.' : ''}</td></tr>`; return; }
    const list = data ?? [];
    const rows = list.map(s => `<tr><td><b>${esc(s.name)}</b></td><td>${esc(s.phone || '—')}</td><td class="hide-sm">${esc(s.ghi_chu || '')}</td>
      <td><button class="btn secondary small" data-edit-sup="${s.id}">Sửa</button></td></tr>`).join('');
    table.innerHTML = `<thead><tr><th>Tên nhà cung cấp</th><th>Điện thoại</th><th class="hide-sm">Ghi chú</th><th></th></tr></thead>
      <tbody>${rows || '<tr><td colspan="4" class="empty-state">Chưa có nhà cung cấp nào</td></tr>'}</tbody>`;
    table.querySelectorAll('[data-edit-sup]').forEach(b => b.addEventListener('click', () => openSupplierModal(list.find(x => x.id === b.dataset.editSup))));
  }

  function openSupplierModal(existing) {
    const bodyHtml = `
      <div class="field"><label>Tên nhà cung cấp</label><input type="text" id="sName" value="${esc(existing?.name ?? '')}" placeholder="VD: Công ty TNHH Thép ABC"></div>
      <div class="field-row">
        <div class="field"><label>Điện thoại</label><input type="text" id="sPhone" value="${esc(existing?.phone ?? '')}"></div>
        <div class="field"><label>Ghi chú</label><input type="text" id="sNote" value="${esc(existing?.ghi_chu ?? '')}" placeholder="Không bắt buộc"></div>
      </div>`;
    const dialog = openModal({ title: existing ? `Sửa — ${esc(existing.name)}` : 'Thêm nhà cung cấp', bodyHtml,
      footerHtml: `<button class="btn secondary" id="sCancel">Hủy</button><button class="btn" id="sSubmit">${existing ? 'Lưu thay đổi' : 'Thêm nhà cung cấp'}</button>` });
    dialog.querySelector('#sCancel').addEventListener('click', closeModal);
    dialog.querySelector('#sSubmit').addEventListener('click', async () => {
      const payload = { name: dialog.querySelector('#sName').value.trim(), phone: dialog.querySelector('#sPhone').value.trim() || null, ghi_chu: dialog.querySelector('#sNote').value.trim() || null };
      if (!payload.name) { alert('Nhập tên nhà cung cấp.'); return; }
      const { error } = existing ? await supabase.from('suppliers').update(payload).eq('id', existing.id) : await supabase.from('suppliers').insert(payload);
      if (error) { alert(/suppliers_name_uq|duplicate/i.test(error.message) ? 'Nhà cung cấp này đã có trong danh sách.' : 'Lỗi lưu: ' + error.message); return; }
      closeModal();
      loadSuppliers();
    });
  }
  container.querySelector('#btnNewSupplier').addEventListener('click', () => openSupplierModal(null));

  // ================= LOẠI XE =================
  async function loadVehicleTypes() {
    const { data, error } = await supabase.from('vehicle_types').select('*').order('name');
    if (isStale()) return;
    const table = container.querySelector('#vehicleTable');
    if (error) { table.innerHTML = `<tr><td class="error-box">${error.message}</td></tr>`; return; }
    vehicleTypesList = data ?? [];

    const rows = (data ?? []).map(v => `<tr><td>${esc(v.name)}</td>
      <td><button class="btn secondary small" data-del-vehicle="${v.id}">Xóa</button></td></tr>`).join('');
    table.innerHTML = `<thead><tr><th>Loại xe</th><th></th></tr></thead>
      <tbody>${rows || '<tr><td colspan="2" class="empty-state">Chưa có loại xe nào</td></tr>'}</tbody>`;

    table.querySelectorAll('[data-del-vehicle]').forEach(btn =>
      btn.addEventListener('click', async () => {
        if (!confirm('Xóa loại xe này?')) return;
        await supabase.from('vehicle_types').delete().eq('id', btn.dataset.delVehicle);
        loadVehicleTypes();
      }));
  }

  function openVehicleModal() {
    const bodyHtml = `<div class="field"><label>Tên loại xe</label><input type="text" id="vName" placeholder="VD: Xe thùng 9m"></div>`;
    const footerHtml = `<button class="btn secondary" id="vCancel">Hủy</button><button class="btn" id="vSubmit">Thêm</button>`;
    const dialog = openModal({ title: 'Thêm loại xe', bodyHtml, footerHtml });

    dialog.querySelector('#vCancel').addEventListener('click', closeModal);
    dialog.querySelector('#vSubmit').addEventListener('click', async () => {
      const name = dialog.querySelector('#vName').value.trim();
      if (!name) { alert('Nhập tên loại xe.'); return; }
      const { error } = await supabase.from('vehicle_types').insert({ name });
      if (error) { alert('Lỗi lưu: ' + error.message); return; }
      closeModal();
      loadVehicleTypes();
    });
  }

  // ================= ĐƠN VỊ VẬN CHUYỂN =================
  async function loadCarriers() {
    const { data, error } = await supabase.from('transport_carriers').select('*').order('name');
    if (isStale()) return;
    const table = container.querySelector('#carrierTable');
    if (error) { table.innerHTML = `<tr><td class="error-box">${error.message}</td></tr>`; return; }

    const rows = (data ?? []).map(c => `<tr><td>${esc(c.name)}</td>
      <td><button class="btn secondary small" data-del-carrier="${c.id}">Xóa</button></td></tr>`).join('');
    table.innerHTML = `<thead><tr><th>Đơn vị vận chuyển</th><th></th></tr></thead>
      <tbody>${rows || '<tr><td colspan="2" class="empty-state">Chưa có đơn vị vận chuyển nào</td></tr>'}</tbody>`;

    table.querySelectorAll('[data-del-carrier]').forEach(btn =>
      btn.addEventListener('click', async () => {
        if (!confirm('Xóa đơn vị vận chuyển này?')) return;
        await supabase.from('transport_carriers').delete().eq('id', btn.dataset.delCarrier);
        loadCarriers();
      }));
  }

  function openCarrierModal() {
    const bodyHtml = `<div class="field"><label>Tên đơn vị vận chuyển</label><input type="text" id="crName" placeholder="VD: Tân Thịnh"></div>`;
    const footerHtml = `<button class="btn secondary" id="crCancel">Hủy</button><button class="btn" id="crSubmit">Thêm</button>`;
    const dialog = openModal({ title: 'Thêm đơn vị vận chuyển', bodyHtml, footerHtml });

    dialog.querySelector('#crCancel').addEventListener('click', closeModal);
    dialog.querySelector('#crSubmit').addEventListener('click', async () => {
      const name = dialog.querySelector('#crName').value.trim();
      if (!name) { alert('Nhập tên đơn vị vận chuyển.'); return; }
      const { error } = await supabase.from('transport_carriers').insert({ name });
      if (error) { alert('Lỗi lưu: ' + error.message); return; }
      closeModal();
      loadCarriers();
    });
  }

  // ================= XE CỦA CÔNG TY =================
  async function loadCompanyVehicles() {
    const { data, error } = await supabase.from('company_vehicles').select('*, vehicle_types(name)').order('bien_so');
    if (isStale()) return;
    const table = container.querySelector('#companyVehicleTable');
    if (error) { table.innerHTML = `<tr><td class="error-box">${error.message}</td></tr>`; return; }

    const rows = (data ?? []).map(v => `<tr>
      <td><b>${esc(v.bien_so)}</b></td><td>${esc(v.vehicle_types?.name ?? '—')}</td><td>${esc(v.ghi_chu ?? '—')}</td>
      <td><button class="btn secondary small" data-del-companyvehicle="${v.id}">Xóa</button></td></tr>`).join('');
    table.innerHTML = `<thead><tr><th>Biển số</th><th>Loại xe</th><th>Ghi chú</th><th></th></tr></thead>
      <tbody>${rows || '<tr><td colspan="4" class="empty-state">Chưa có xe nào — bấm "+ Thêm xe"</td></tr>'}</tbody>`;

    table.querySelectorAll('[data-del-companyvehicle]').forEach(btn =>
      btn.addEventListener('click', async () => {
        if (!confirm('Xóa xe này khỏi danh sách?')) return;
        await supabase.from('company_vehicles').delete().eq('id', btn.dataset.delCompanyvehicle);
        loadCompanyVehicles();
      }));
  }

  function openCompanyVehicleModal() {
    const bodyHtml = `
      <div class="field"><label>Biển số</label><input type="text" id="cvBienSo" placeholder="VD: 50H-123.45"></div>
      <div class="field"><label>Loại xe</label><select id="cvLoaiXe"><option value="">— Chọn —</option>${vehicleTypesList.map(v => `<option value="${v.id}">${esc(v.name)}</option>`).join('')}</select></div>
      <div class="field"><label>Ghi chú</label><input type="text" id="cvGhiChu" placeholder="Không bắt buộc"></div>
    `;
    const footerHtml = `<button class="btn secondary" id="cvCancel">Hủy</button><button class="btn" id="cvSubmit">Thêm xe</button>`;
    const dialog = openModal({ title: 'Thêm xe Trường Thịnh', bodyHtml, footerHtml });

    dialog.querySelector('#cvCancel').addEventListener('click', closeModal);
    dialog.querySelector('#cvSubmit').addEventListener('click', async () => {
      const bien_so = dialog.querySelector('#cvBienSo').value.trim();
      const loai_xe_id = dialog.querySelector('#cvLoaiXe').value || null;
      const ghi_chu = dialog.querySelector('#cvGhiChu').value || null;
      if (!bien_so) { alert('Nhập biển số xe.'); return; }
      const { error } = await supabase.from('company_vehicles').insert({ bien_so, loai_xe_id, ghi_chu });
      if (error) { alert('Lỗi lưu: ' + error.message); return; }
      closeModal();
      loadCompanyVehicles();
    });
  }

  if (isAdmin) {
    container.querySelector('#btnNewVehicle').addEventListener('click', openVehicleModal);
    container.querySelector('#btnNewCarrier').addEventListener('click', openCarrierModal);
    container.querySelector('#btnNewCompanyVehicle').addEventListener('click', () => openCompanyVehicleModal());
  }

  await Promise.all([loadCategories(), loadSuppliers(), ...(isAdmin ? [loadVehicleTypes(), loadCarriers(), loadCompanyVehicles()] : [])]);
}

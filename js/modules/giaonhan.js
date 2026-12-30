// js/modules/giaonhan.js
import { supabase } from '../core/config.js';
import { fetchAll } from '../core/fetchAll.js';
import { todayStr, daysBetween, fmtDate, esc } from '../core/utils.js';
import { renderApprovalCard, bindApprovalConfirm, bindExtraItemEvents } from '../core/approvalUI.js';
import { enhanceSelect } from '../core/searchSelect.js';
import { renderAttachmentRow, bindAttachmentEvents, uploadAttachment } from '../core/attachments.js';
import { openModal, closeModal } from '../core/modal.js';
import { roleLabel } from '../core/auth.js';

export async function render(container, profile, isStale = () => false, opts = {}) {
  container.innerHTML = `
    <div class="page-head">
      <div><h1>Giao nhận</h1><div class="sub">Theo dõi theo từng phiếu, xác nhận trong 3 ngày — quá hạn sẽ báo đỏ cho mọi người</div></div>
      <button class="btn" id="btnNewPhieu">+ Tạo phiếu giao nhận mới</button>
    </div>
    <div id="gnOverdue"></div>
    <div id="gnDeleted"></div>
    <div id="gnDpNotice"></div>
    <div id="gnNav"></div>
    <div class="note-box">Xác nhận thực nhận: mặc định bằng đúng số hàng xuất, sửa dòng nào bị lệch. Nhận thêm chủng loại không có trong phiếu gốc thì khai báo ở "Dòng phát sinh khi nhận".</div>
    <div id="phieuList" class="loading">Đang tải...</div>
  `;

  const [{ data: c }, { data: p }, { data: w }, { data: vt }, { data: tc }, { data: cv }, { data: pt }] = await Promise.all([
    supabase.from('categories').select('*').order('group_id').order('sort_order'),
    supabase.from('projects').select('*').eq('status', 'active').order('name'),
    supabase.from('warehouses').select('*').order('name'),
    supabase.from('vehicle_types').select('*').order('name'),
    supabase.from('transport_carriers').select('*').order('name'),
    supabase.from('company_vehicles').select('*, vehicle_types(name)').order('bien_so'),
    supabase.from('partners').select('id, name'),
  ]);
  if (isStale()) return;
  const categories = c ?? [], projects = p ?? [], warehouses = w ?? [], vehicleTypes = vt ?? [], carriers = tc ?? [], companyVehicles = cv ?? [];
  const partnerNameOf = (partnerId) => (pt ?? []).find(x => x.id === partnerId)?.name ?? '';
  // Khách hàng của 1 địa điểm: dự án -> tên khách; kho -> Trường Thịnh
  const customerOf = (type, id) => type === 'kho' ? 'Trường Thịnh' : (partnerNameOf(projects.find(x => x.id === id)?.partner_id) || '(chưa gắn khách hàng)');

  let currentProject = opts.projectId ?? null;   // null = màn danh sách dự án; có giá trị = đang xem phiếu của 1 dự án
  let sortDesc = true;         // true = mới nhất ở trên

  const catName = (id) => categories.find(c => c.id === id)?.name ?? '(?)';
  const catMa = (id) => categories.find(c => c.id === id)?.code ?? '';
  const catUnit = (id) => categories.find(c => c.id === id)?.unit ?? '';

  function locationOptions() {
    return `
      <option value="">— Chọn nơi xuất/nhập —</option>
      <optgroup label="Kho">${warehouses.map(w => `<option value="kho:${w.id}">${esc(w.name)} — Trường Thịnh</option>`).join('')}</optgroup>
      <optgroup label="Dự án (Tên dự án — Khách hàng)">${projects.map(p => `<option value="du_an:${p.id}">${esc(p.name)} — ${esc(partnerNameOf(p.partner_id) || 'chưa gắn khách')}</option>`).join('')}</optgroup>
    `;
  }
  function locationName(type, id) {
    if (type === 'kho') return warehouses.find(w => w.id === id)?.name ?? '(?)';
    if (type === 'du_an') return projects.find(p => p.id === id)?.name ?? '(?)';
    return '(?)';
  }
  function resolveFrom(note) {
    if (note.from_location_type) return locationName(note.from_location_type, note.from_location_id);
    if (note.from_warehouse_id) return warehouses.find(w => w.id === note.from_warehouse_id)?.name ?? '(?)';
    return '(?)';
  }
  function resolveTo(note) {
    if (note.to_location_type) return locationName(note.to_location_type, note.to_location_id);
    if (note.project_id) return projects.find(p => p.id === note.project_id)?.name ?? '(?)';
    return '(?)';
  }

  // Mọi vai trò: hộp cảnh báo phiếu nhập tạm quá 3 ngày chưa xác nhận (biến mất khi phiếu được xác nhận; RLS tự giới hạn Sale theo dự án phụ trách)
  async function loadOverdueBox() {
    const box = container.querySelector('#gnOverdue');
    if (!box) return;
    const lim = new Date(Date.now() + 7 * 3600e3 - 3 * 86400e3).toISOString().slice(0, 10);
    const { data } = await supabase.from('transfer_notes').select('*').eq('status', 'tam').lt('ngay_ky', lim).order('ngay_ky', { ascending: true }).limit(100);
    if (isStale()) return;
    const rows = data ?? [];
    if (!rows.length) { box.innerHTML = ''; return; }
    box.innerHTML = `<div class="panel" style="margin-bottom:14px; border-left:4px solid var(--red);">
      <div class="panel-head"><h3>⏰ ${rows.length} phiếu nhập tạm đã quá 3 ngày chưa xác nhận</h3></div>
      <div class="panel-body" style="padding:0"><table><thead><tr><th>Số phiếu</th><th>Từ → Đến</th><th>Ngày ký</th><th class="num">Trễ</th></tr></thead>
      <tbody>${rows.map(r => `<tr><td><a href="#/giaonhan?note=${r.id}"><b>${esc(r.code)}</b></a></td><td>${esc(resolveFrom(r))} → ${esc(resolveTo(r))}</td><td>${fmtDate(r.ngay_ky)}</td><td class="num" style="color:var(--red-dark);font-weight:600;">${daysBetween(r.ngay_ky, new Date()) - 3} ngày</td></tr>`).join('')}</tbody></table></div>
    </div>`;
  }
  loadOverdueBox();

  // Kho/Admin: hộp "Phiếu đã bị xóa" khi Sale xóa phiếu, cho tới khi bấm "Đã nắm"
  async function loadDeletedBox() {
    const box = container.querySelector('#gnDeleted');
    if (!box || !['admin', 'kho'].includes(profile.role)) return;
    const { data } = await supabase.from('transfer_note_deleted_log').select('*').eq('kho_da_nam', false).order('deleted_at', { ascending: false }).limit(50);
    if (isStale()) return;
    const rows = data ?? [];
    if (!rows.length) { box.innerHTML = ''; return; }
    const fmtAt = (t) => new Date(t).toLocaleString('vi-VN', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
    const sum = (r) => (r.items ?? []).map(i => `${esc(catName(i.category_id))}: ${Number(i.sl_thuc_nhan ?? i.sl_xuat)}`).join(' · ');
    box.innerHTML = `<div class="panel" style="margin-bottom:14px; border-left:4px solid var(--red);">
      <div class="panel-head"><h3>⚠ ${rows.length} phiếu giao nhận đã bị xóa</h3><button class="btn small" id="gnNam">Đã nắm tất cả</button></div>
      <div class="panel-body" style="padding:0"><table><thead><tr><th>Số phiếu</th><th>Dự án</th><th>Người xóa</th><th>Lúc</th><th class="hide-sm">Nội dung phiếu đã xóa</th></tr></thead>
      <tbody>${rows.map(r => `<tr><td><b>${esc(r.code)}</b></td><td>${esc(r.du_an_name ?? '—')}</td><td>${esc(r.deleted_by_name ?? '—')}${r.deleted_by_role ? ` <span style="color:var(--muted)">(${esc(roleLabel(r.deleted_by_role))})</span>` : ''}</td><td>${fmtAt(r.deleted_at)}</td><td class="hide-sm">${sum(r)}</td></tr>`).join('')}</tbody></table></div></div>`;
    box.querySelector('#gnNam').addEventListener('click', async (e) => {
      e.currentTarget.disabled = true;
      const { error } = await supabase.rpc('kho_da_nam_phieu_xoa', { p_ids: rows.map(r => r.id) });
      if (error) { alert(`Lỗi: ${error.message}`); e.currentTarget.disabled = false; return; }
      loadDeletedBox();
      window.dispatchEvent(new Event('tt-refresh-badge'));
    });
  }
  loadDeletedBox();

  // Sale: hộp "Điều phối đã thay đổi phiếu của dự án bạn phụ trách", cho tới khi bấm "Đã xem"
  async function loadDpNotice() {
    const box = container.querySelector('#gnDpNotice');
    if (!box || !['sale', 'kho', 'dieu_phoi'].includes(profile.role)) return;
    const { data } = await supabase.from('thong_bao_dieu_phoi').select('*').eq('user_id', profile.id).eq('da_xem', false).order('created_at', { ascending: false }).limit(50);
    if (isStale()) return;
    const rows = data ?? [];
    if (!rows.length) { box.innerHTML = ''; return; }
    const fmtAt = (t) => new Date(t).toLocaleString('vi-VN', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
    const HD = { tao: 'Tạo phiếu', sua: 'Sửa phiếu', xac_nhan: 'Xác nhận nhận hàng', xoa: 'Xóa phiếu', sale_sua: 'Sale sửa phiếu ĐÃ xác nhận' };
    box.innerHTML = `<div class="panel" style="margin-bottom:14px; border-left:4px solid var(--red);">
      <div class="panel-head"><h3>${profile.role === 'sale' ? `🔔 Điều phối đã thay đổi ${rows.length} phiếu thuộc dự án của bạn` : `🔔 Sale đã sửa ${rows.length} phiếu đã xác nhận — tồn kho có thể đã thay đổi`}</h3><button class="btn small" id="gnDpXem">Đã xem tất cả</button></div>
      <div class="panel-body" style="padding:0"><table><thead><tr><th>Dự án</th><th>Phiếu</th><th>Thay đổi</th><th>Người làm</th><th>Lúc</th></tr></thead>
      <tbody>${rows.map(r => `<tr><td>${esc(r.du_an_name ?? '—')}</td><td style="white-space:nowrap">${r.hanh_dong === 'xoa' ? `<b>${esc(r.note_code)}</b>` : `<a href="#/giaonhan?note=${r.note_id}"><b>${esc(r.note_code)}</b></a>`}</td><td>${HD[r.hanh_dong] ?? esc(r.hanh_dong)}${r.tom_tat ? `<div style="color:var(--muted); font-size:.8rem;">${esc(r.tom_tat)}</div>` : ''}</td><td>${esc(r.actor_name ?? '—')}</td><td>${fmtAt(r.created_at)}</td></tr>`).join('')}</tbody></table></div></div>`;
    box.querySelector('#gnDpXem').addEventListener('click', async (e) => {
      e.currentTarget.disabled = true;
      const { error } = await supabase.rpc('sale_da_xem_thong_bao', { p_ids: rows.map(r => r.id) });
      if (error) { alert(`Lỗi: ${error.message}`); e.currentTarget.disabled = false; return; }
      loadDpNotice();
      window.dispatchEvent(new Event('tt-refresh-badge'));
    });
  }
  loadDpNotice();

  container.querySelector('#btnNewPhieu').addEventListener('click', () => openNewPhieuModal());
  const EDIT_ROLES = ['admin', 'kho', 'dieu_phoi'];
  // Sale sửa được mọi phiếu của dự án mình (kể cả đã xác nhận)
  const canEditNote = (note) => EDIT_ROLES.includes(profile.role) || profile.role === 'sale';   // Sale sửa cả phiếu đã xác nhận (bắt buộc ghi lý do, tự báo Kho + Điều phối)

  // ================= TẠO PHIẾU MỚI =================
  async function openNewPhieuModal(edit = null) {
    const isEdit = !!edit;
    const isCT = isEdit && edit.status === 'chinh_thuc';
    const bodyHtml = `
      <div class="field-row">
        <div class="field"><label>Số phiếu (theo đúng số ghi trên giấy tại hiện trường)</label><input type="text" id="mCode" placeholder="VD: 0006302"><div id="mCodeNote" style="display:none; margin-top:4px; font-size:.82em; color:var(--red-dark);"></div></div>
        <div class="field"><label>Ngày ký phiếu</label><input type="date" id="mDate" value="${todayStr()}"></div>
      </div>
      <div class="field-row">
        <div class="field"><label>Nơi xuất</label><select id="mFrom">${locationOptions()}</select><div class="gn-khach" id="mFromKhach"></div></div>
        <div class="field"><label>Nơi nhập</label><select id="mTo">${locationOptions()}</select><div class="gn-khach" id="mToKhach"></div></div>
      </div>
      <div class="muted" style="margin:-4px 0 12px;font-size:13px;">Mỗi đầu có thể là Kho hoặc Dự án (VD: dự án trả hàng → xuất: Dự án, nhập: Kho).</div>
      <div class="field">
        <label>Dòng hàng</label>
        <table style="margin-top:6px;">
          <thead><tr><th style="width:40px;">STT</th><th style="width:96px;">Mã TB</th><th>Tên hàng &amp; quy cách</th><th style="width:90px;">ĐVT</th><th class="num" style="width:130px;">SL hàng xuất</th>${isCT ? '<th class="num" style="width:130px;">SL thực nhận</th>' : ''}<th style="width:50px;"></th></tr></thead>
          <tbody id="mItemRows"></tbody>
        </table>
        <button class="btn secondary small" id="mAddRow" type="button" style="margin-top:8px;">+ Thêm dòng</button>
      </div>

      <details class="fold"><summary style="cursor:pointer;font-weight:600;margin:6px 0 12px;">Thông tin vận chuyển (không bắt buộc)</summary>
      <div class="field-row">
        <div class="field"><label>Người giao (bên xuất)</label><input type="text" id="mNguoiGiao" placeholder="Tên người giao"></div>
        <div class="field"><label>Quản lý duyệt (bên xuất)</label><input type="text" id="mQuanLy" placeholder="Tên quản lý"></div>
      </div>
      <div class="field"><label>Xe vận chuyển</label>
        <select id="mVanChuyenType">
          <option value="congty">Xe Trường Thịnh</option>
          <option value="ngoai">Xe thuê ngoài (tự đánh số xe)</option>
        </select>
      </div>
      <div class="field-row" style="grid-template-columns:1fr 1fr;">
        <div class="field"><label>Số xe</label>
          <select id="mCompanyVehicle"><option value="">— Chọn xe —</option>${companyVehicles.map(v => `<option value="${v.id}">${esc(v.bien_so)}</option>`).join('')}</select>
          <input type="text" id="mBienSo" list="mBienSoList" placeholder="VD: 50E-123.45" style="display:none;"><datalist id="mBienSoList"></datalist>
        </div>
        <div class="field"><label>Loại xe / tải trọng</label><select id="mLoaiXe"><option value="">— Chọn —</option>${vehicleTypes.map(v => `<option value="${v.id}">${esc(v.name)}</option>`).join('')}<option value="khac">Khác (khai báo riêng)</option></select></div>
      </div>
      <div class="field" id="mLoaiKhacWrap" style="display:none;"><label>Loại xe khác — ghi rõ</label><input type="text" id="mLoaiKhac" placeholder="VD: Xe cẩu 25T"></div>
      <div class="field" id="mNhaXeWrap" style="display:none;"><label>Đơn vị vận chuyển (nếu có)</label><select id="mNhaXe"><option value="">— Không chọn —</option>${carriers.map(c => `<option value="${c.id}">${esc(c.name)}</option>`).join('')}</select></div>
      <div class="field"><label>Phí vận chuyển (chỉ tính khi Nơi nhập là dự án — nơi nhận hàng sẽ trả phí này)</label><input type="number" id="mTransportFee" placeholder="VD: 5000000"></div>

      </details>

      ${isEdit && isCT && profile.role === 'sale' ? `<div class="warn-box" style="background:#fff4e5;border:1px solid #f0b36b;border-radius:8px;padding:10px 12px;font-size:.88rem;margin-bottom:10px;">⚠ Phiếu này <b>đã xác nhận</b>. Sửa số lượng sẽ làm <b>thay đổi tồn kho</b>; Kho và Điều phối sẽ nhận thông báo kèm số lượng bạn đã đổi.</div>` : ''}
      ${isEdit ? `<div id="mAttach" class="field"></div>
      <div class="field"><label>Lý do sửa${isCT ? ` <span style="color:var(--red-dark)">(bắt buộc — phiếu đã xác nhận, ${profile.role === 'sale' ? 'Kho và Điều phối sẽ nhận thông báo' : 'Sale phụ trách sẽ nhận thông báo'})</span>` : ' (không bắt buộc)'}</label><input type="text" id="mLyDo" placeholder="VD: nhập nhầm số lượng, sai ngày ký, thiếu biển số xe…"></div>` : `<div class="field">
        <label>File đính kèm (phiếu ký scan, ảnh giao nhận)</label>
        <input type="file" id="mFiles" multiple accept=".pdf,image/*">
      </div>`}
      <div class="field"><label>Ghi chú (không bắt buộc — ghi nhớ trao đổi với khách, Sale sửa lại được bất cứ lúc nào)</label><input type="text" id="mGhiChu" maxlength="500" placeholder="VD: Khách hẹn trả thêm 200 cây tuần sau"></div>
    `;

    const footerHtml = `
      <button class="btn secondary" id="mCancel">Hủy</button>
      <button class="btn" id="mSubmit">${isEdit ? 'Lưu thay đổi' : 'Kho ghi nhận tạm'}</button>
    `;

    const dialog = openModal({ title: isEdit ? `Sửa phiếu ${edit.code}` : 'Tạo phiếu giao nhận mới', bodyHtml, footerHtml, wide: 'xl' });
    if (isEdit) {
      // điền sẵn dữ liệu hiện tại
      const addOpt = (sel, type, id) => {   // địa điểm không còn trong danh sách (VD dự án đã đóng) vẫn phải chọn được
        const v = `${type}:${id}`;
        if (!dialog.querySelector(sel).querySelector(`option[value="${v}"]`)) dialog.querySelector(sel).insertAdjacentHTML('beforeend', `<option value="${v}">${esc(locationName(type, id))}</option>`);
        dialog.querySelector(sel).value = v;
      };
      dialog.querySelector('#mCode').value = edit.code;
      dialog.querySelector('#mDate').value = edit.ngay_ky ?? '';
      addOpt('#mFrom', edit.from_location_type, edit.from_location_id);
      addOpt('#mTo', edit.to_location_type, edit.to_location_id);
      dialog.querySelector('#mNguoiGiao').value = edit.nguoi_giao ?? '';
      dialog.querySelector('#mQuanLy').value = edit.quan_ly_xuat ?? '';
      dialog.querySelector('#mGhiChu').value = edit.ghi_chu ?? '';
      dialog.querySelector('#mTransportFee').value = edit.transport_fee ?? '';
      const vt = dialog.querySelector('#mVanChuyenType');
      vt.value = edit.company_vehicle_id || !(edit.nha_xe_id || edit.bien_so) ? 'congty' : 'ngoai';
      dialog.querySelector('#mCompanyVehicle').value = edit.company_vehicle_id ?? '';
      dialog.querySelector('#mBienSo').value = edit.company_vehicle_id ? '' : (edit.bien_so ?? '');
      dialog.querySelector('#mNhaXe').value = edit.nha_xe_id ?? '';
      dialog.querySelector('#mLoaiXe').value = edit.loai_xe_khac ? 'khac' : (edit.loai_xe_id ?? '');
      dialog.querySelector('#mLoaiKhac').value = edit.loai_xe_khac ?? '';
      dialog.querySelector('details.fold').open = true;
      // file đính kèm: thêm / xóa tức thì
      const loadAtt = () => renderAttachmentRow(edit.id, { canDelete: true }).then(html => {
        const el = dialog.querySelector('#mAttach');
        if (el) { el.innerHTML = html; bindAttachmentEvents(el, profile.id, loadAtt, { canDelete: true }); }
      });
      loadAtt();
    } else if (currentProject) dialog.querySelector('#mTo').value = 'du_an:' + currentProject;
    enhanceSelect(dialog.querySelector('#mFrom'), { placeholder: 'Gõ tên kho, dự án hoặc khách hàng…' });
    enhanceSelect(dialog.querySelector('#mTo'), { placeholder: 'Gõ tên kho, dự án hoặc khách hàng…' });
    // Ô "Khách hàng" dưới mỗi nơi xuất/nhập: dự án trùng tên nhưng khác công ty thì nhìn ra ngay
    const showKhach = (selId, outId) => {
      const [t, id] = dialog.querySelector(selId).value.split(':');
      const out = dialog.querySelector(outId);
      out.innerHTML = id ? `Khách hàng: <b>${esc(customerOf(t, id))}</b>` : '';
    };
    for (const [sel, out] of [['#mFrom', '#mFromKhach'], ['#mTo', '#mToKhach']]) {
      dialog.querySelector(sel).addEventListener('change', () => showKhach(sel, out));
      showKhach(sel, out);
    }

    function addRow(pref = null) {
      const tbody = dialog.querySelector('#mItemRows');
      const row = document.createElement('tr');
      if (pref?.id) row.dataset.itemId = pref.id;
      row.dataset.tra = (Number(pref?.qty_tra_lai) || 0) + (Number(pref?.qty_thanh_ly) || 0);   // hư hỏng + không phải của TT: lưu kèm trong sl_thuc_nhan, ô SL thực nhận chỉ hiện hàng đúng chất lượng của TT
      const cat0 = categories.find(c => c.id === pref?.category_id) ?? categories[0];
      const unit0 = cat0?.unit ?? '', ma0 = cat0?.code ?? '';
      row.innerHTML = `
        <td class="stt"></td>
        <td class="row-ma ma-tb">${ma0 || '—'}</td>
        <td><select class="row-cat">${categories.map(c => `<option value="${c.id}" data-unit="${c.unit}" data-ma="${esc(c.code ?? '')}" data-tag="${esc(c.code ?? '')}"${c.id === pref?.category_id ? ' selected' : ''}>${c.name}</option>`).join('')}</select></td>
        <td class="row-unit">${unit0}</td>
        <td><input type="number" class="row-qty" value="${pref?.sl_xuat ?? 100}" min="1"></td>
        ${isCT ? `<td><input type="number" class="row-tn" value="${(pref?.sl_thuc_nhan ?? pref?.sl_xuat ?? 100) - (Number(pref?.qty_tra_lai) || 0) - (Number(pref?.qty_thanh_ly) || 0)}" min="0"></td>` : ''}
        <td><button class="btn secondary small row-remove" type="button" style="padding:2px 8px;">Xóa</button></td>
      `;
      tbody.appendChild(row);

      row.querySelector('.row-cat').addEventListener('change', (e) => {
        row.querySelector('.row-unit').textContent = e.target.selectedOptions[0].dataset.unit;
        row.querySelector('.row-ma').textContent = e.target.selectedOptions[0].dataset.ma || '—';
      });
      enhanceSelect(row.querySelector('.row-cat'), { placeholder: 'Gõ mã hoặc tên để lọc: "RL1.0", "ringlock 1m", "nêm 1m"…' });
      row.querySelector('.row-remove').addEventListener('click', () => { row.remove(); renumberRows(); });
      renumberRows();
    }

    function renumberRows() {
      dialog.querySelectorAll('#mItemRows tr').forEach((row, idx) => {
        row.querySelector('.stt').textContent = idx + 1;
      });
    }

    dialog.querySelector('#mAddRow').addEventListener('click', () => addRow());
    if (isEdit) (edit.transfer_note_items ?? []).forEach(it => addRow(it)); else addRow();

    dialog.querySelector('#mVanChuyenType').addEventListener('change', (e) => {
      const isCongTy = e.target.value === 'congty';
      dialog.querySelector('#mCompanyVehicle').style.display = isCongTy ? '' : 'none';
      dialog.querySelector('#mBienSo').style.display = isCongTy ? 'none' : '';
      dialog.querySelector('#mNhaXeWrap').style.display = isCongTy ? 'none' : 'block';
    });
    dialog.querySelector('#mLoaiXe').addEventListener('change', (e) => {
      dialog.querySelector('#mLoaiKhacWrap').style.display = e.target.value === 'khac' ? 'block' : 'none';
    });

    dialog.querySelector('#mNhaXe').addEventListener('change', async (e) => {
      const carrierId = e.target.value;
      const listEl = dialog.querySelector('#mBienSoList');
      listEl.innerHTML = '';
      if (!carrierId) return;
      const { data } = await supabase.from('transfer_notes').select('bien_so').eq('nha_xe_id', carrierId).not('bien_so', 'is', null);
      const uniquePlates = [...new Set((data ?? []).map(r => r.bien_so))];
      listEl.innerHTML = uniquePlates.map(plate => `<option value="${plate}"></option>`).join('');
    });

    if (isEdit) {   // áp dụng ẩn/hiện ô xe theo dữ liệu đã điền
      dialog.querySelector('#mVanChuyenType').dispatchEvent(new Event('change'));
      dialog.querySelector('#mLoaiXe').dispatchEvent(new Event('change'));
    }
    {
      const codeEl = dialog.querySelector('#mCode'), noteEl = dialog.querySelector('#mCodeNote');
      let tmr;
      const curKhach = () => {
        const [ft, fid] = dialog.querySelector('#mFrom').value.split(':'), [tt, tid] = dialog.querySelector('#mTo').value.split(':');
        return ft === 'du_an' && fid ? customerOf('du_an', fid) : tt === 'du_an' && tid ? customerOf('du_an', tid) : 'Trường Thịnh';
      };
      const check = async () => {
        const v = codeEl.value.trim();
        if (!v) { noteEl.style.display = 'none'; return; }
        const khach = curKhach();
        const { final, others } = await codeInfo(v, edit?.id ?? null, khach);
        if (codeEl.value.trim() !== v) return;
        const lines = [];
        if (final !== v) lines.push(`<span style="color:var(--red-dark)">Số PGN này đã có trong khách hàng ${esc(khach)} (trùng) nên hệ thống tự thêm số đuôi: lưu thành <b>${esc(final)}</b>.</span>`);
        if (others.length) lines.push(`<span style="color:var(--muted)">Số phiếu này cũng tồn tại ở: ${others.map(o => `khách hàng ${esc(o.khach)}, dự án ${esc(o.duAn)}`).join('; ')} — khác khách hàng nên vẫn dùng được.</span>`);
        noteEl.style.display = lines.length ? '' : 'none';
        noteEl.innerHTML = lines.join('<br>');
      };
      codeEl.addEventListener('input', () => { clearTimeout(tmr); tmr = setTimeout(check, 350); });
      ['#mFrom', '#mTo'].forEach(sel => dialog.querySelector(sel).addEventListener('change', () => { clearTimeout(tmr); tmr = setTimeout(check, 100); }));
      if (isEdit) setTimeout(check, 0);
    }
    dialog.querySelector('#mCancel').addEventListener('click', closeModal);

    let submitting = false;   // chống bấm đúp / 2 lần gửi cùng lúc (nhật ký từng ghi 2 lần sửa cách nhau 0,4 giây)
    dialog.querySelector('#mSubmit').addEventListener('click', async () => {
      if (submitting) return;
      submitting = true;
      try { await doSubmit(); } finally { submitting = false; }
    });
    async function doSubmit() {
      const rows = Array.from(dialog.querySelectorAll('#mItemRows tr')).map(row => ({
        id: row.dataset.itemId || null,
        category_id: row.querySelector('.row-cat').value,
        sl_xuat: parseFloat(row.querySelector('.row-qty').value) || 0,
        sl_thuc_nhan: row.querySelector('.row-tn') ? ((parseFloat(row.querySelector('.row-tn').value) || 0) + (Number(row.dataset.tra) || 0)) : null,
      }));
      const bad = rows.findIndex(r => !(r.sl_xuat > 0));
      if (bad >= 0) { alert(`Dòng ${bad + 1} chưa có số lượng (phải lớn hơn 0). Nhập số lượng, hoặc bấm "Xóa" nếu không dùng dòng này.`); return; }
      if (rows.length === 0) { alert('Thêm ít nhất 1 dòng hàng có số lượng hợp lệ.'); return; }

      const [fromType, fromId] = dialog.querySelector('#mFrom').value.split(':');
      const [toType, toId] = dialog.querySelector('#mTo').value.split(':');
      if (!fromId || !toId) { alert('Chọn Nơi xuất và Nơi nhập.'); return; }
      if (fromType === toType && fromId === toId) { alert('Nơi xuất và Nơi nhập không được trùng nhau.'); return; }

      let direction = 'dieu_chuyen_kho';
      if (fromType === 'kho' && toType === 'du_an') direction = 'xuat_du_an';
      else if (fromType === 'du_an' && toType === 'kho') direction = 'nhap_kho';

      const project_id = fromType === 'du_an' ? fromId : (toType === 'du_an' ? toId : null);

      const typedCode = dialog.querySelector('#mCode').value.trim();
      if (!typedCode) { alert('Nhập số phiếu theo đúng giấy tại hiện trường.'); return; }
      const tried = new Set();
      const khachNow = (fromType === 'du_an' && fromId) ? customerOf('du_an', fromId) : (toType === 'du_an' && toId) ? customerOf('du_an', toId) : 'Trường Thịnh';
      let code = await nextFreeCode(typedCode, edit?.id ?? null, undefined, khachNow);
      const files = isEdit ? [] : Array.from(dialog.querySelector('#mFiles').files);

      const ngay_ky = dialog.querySelector('#mDate').value;
      const nguoi_giao = dialog.querySelector('#mNguoiGiao').value || null;
      const quan_ly_xuat = dialog.querySelector('#mQuanLy').value || null;
      const ghi_chu = dialog.querySelector('#mGhiChu').value.trim();
      const transport_fee = parseFloat(dialog.querySelector('#mTransportFee').value) || null;

      // Xe công ty (tự vận chuyển) hoặc nhà xe ngoài — 2 lựa chọn loại trừ nhau
      const isCongTy = dialog.querySelector('#mVanChuyenType').value === 'congty';
      let nha_xe_id = null, bien_so = null, loai_xe_id = null, company_vehicle_id = null, loai_xe_khac = null;
      // Loại xe / tải trọng: chung cho cả xe Trường Thịnh và xe thuê ngoài
      const lx = dialog.querySelector('#mLoaiXe').value;
      if (lx === 'khac') {
        loai_xe_khac = dialog.querySelector('#mLoaiKhac').value.trim() || null;
        if (!loai_xe_khac) { alert('Nhập loại xe khác (ghi rõ).'); return; }
      } else loai_xe_id = lx || null;
      if (isCongTy) {
        company_vehicle_id = dialog.querySelector('#mCompanyVehicle').value || null;
        bien_so = companyVehicles.find(v => v.id === company_vehicle_id)?.bien_so ?? null;
      } else {
        nha_xe_id = dialog.querySelector('#mNhaXe').value || null;
        bien_so = dialog.querySelector('#mBienSo').value.trim() || null;
      }
      if (loai_xe_id && !bien_so || loai_xe_khac && !bien_so) { alert('Nhập / chọn số xe.'); return; }

      const submitBtn = dialog.querySelector('#mSubmit');

      if (isEdit) {
        const ly_do = dialog.querySelector('#mLyDo').value.trim();
        let headOld, headNew;
        {
          const nz = (v) => (v === undefined || v === null || v === '') ? null : String(v);
          const sigItems = (arr) => JSON.stringify(arr.sort((a, b) => String(a[0]).localeCompare(String(b[0]))));
          const itemsOld = sigItems((edit.transfer_note_items ?? []).map(i => [i.id, i.category_id, Number(i.sl_xuat), isCT ? Number(i.sl_thuc_nhan ?? i.sl_xuat) : null]));
          const itemsNew = sigItems(rows.map(r => [r.id, r.category_id, r.sl_xuat, isCT ? r.sl_thuc_nhan : null]));
          headOld = [edit.code, edit.ngay_ky, edit.from_location_type, edit.from_location_id, edit.to_location_type, edit.to_location_id, edit.nguoi_giao, edit.quan_ly_xuat, edit.nha_xe_id, edit.bien_so, edit.loai_xe_id, edit.loai_xe_khac, edit.company_vehicle_id, edit.transport_fee == null ? null : Number(edit.transport_fee)].map(nz);
          headNew = [code, ngay_ky, fromType, fromId, toType, toId, nguoi_giao, quan_ly_xuat, nha_xe_id, bien_so, loai_xe_id, loai_xe_khac, company_vehicle_id, transport_fee == null ? null : Number(transport_fee)].map(nz);
          if (itemsOld === itemsNew && JSON.stringify(headOld) === JSON.stringify(headNew)) {
            if (ghi_chu !== (edit.ghi_chu ?? '')) {   // chỉ đổi ghi chú: lưu riêng, không cần lý do, không báo ai
              const { error: ge } = await supabase.rpc('ghi_chu_phieu', { p_id: edit.id, p_text: ghi_chu });
              if (ge) { alert('Không lưu được ghi chú: ' + (/does not exist|schema cache/i.test(ge.message) ? 'cần chạy file SQL "2026-12-26_phieu-ghi-chu.sql".' : ge.message)); return; }
              closeModal(); loadPhieu(); return;
            }
            alert('Chưa có thay đổi nào so với phiếu hiện tại nên chưa lưu.\nMuốn thêm hàng: bấm "+ Thêm dòng", chọn chủng loại, nhập số lượng rồi bấm Lưu.');
            return;
          }
        }
        {
          // Liệt kê thay đổi để người sửa tự kiểm tra trước khi lưu (thiếu dòng mới / chọn nhầm chủng loại là thấy ngay)
          const ma = (id) => categories.find(c => c.id === id)?.code ?? catName(id);
          const fmt = (n) => Number(n).toLocaleString('vi-VN');
          const oldItems = edit.transfer_note_items ?? [];
          const lines = [];
          rows.forEach(r => {
            const o = r.id ? oldItems.find(i => i.id === r.id) : null;
            if (!o) { lines.push(`➕ Thêm dòng: ${ma(r.category_id)} × ${fmt(r.sl_xuat)}`); return; }
            const parts = [];
            if (o.category_id !== r.category_id) parts.push(`đổi chủng loại ${ma(o.category_id)} → ${ma(r.category_id)}`);
            if (Number(o.sl_xuat) !== r.sl_xuat) parts.push(`SL xuất ${fmt(o.sl_xuat)} → ${fmt(r.sl_xuat)}`);
            if (isCT && Number(o.sl_thuc_nhan ?? o.sl_xuat) !== r.sl_thuc_nhan) parts.push(`SL nhận ${fmt(o.sl_thuc_nhan ?? o.sl_xuat)} → ${fmt(r.sl_thuc_nhan)}`);
            if (parts.length) lines.push(`✏ ${ma(r.category_id)}: ${parts.join(', ')}`);
          });
          oldItems.filter(o => !rows.some(r => r.id === o.id)).forEach(o => lines.push(`➖ Xóa dòng: ${ma(o.category_id)} × ${fmt(o.sl_xuat)}`));
          if (JSON.stringify(headOld) !== JSON.stringify(headNew)) lines.push('✏ Có đổi thông tin phiếu (số phiếu / ngày / nơi xuất-nhập / vận chuyển)');
          if (!confirm(`Bạn sắp lưu các thay đổi sau cho phiếu ${edit.code}:\n\n${lines.join('\n')}\n\nĐúng ý chưa? Bấm OK để lưu, Hủy để quay lại sửa tiếp.`)) return;
        }
        if (isCT && ly_do.length < 3) { alert('Phiếu đã xác nhận: nhập lý do sửa.'); return; }
        submitBtn.disabled = true; submitBtn.textContent = 'Đang lưu...';
        let e1;
        for (let attempt = 0; attempt < 5; attempt++) {
          ({ error: e1 } = await supabase.rpc('sua_phieu_giao_nhan', {
            p_id: edit.id,
            p_note: { code, ngay_ky, from_location_type: fromType, from_location_id: fromId, to_location_type: toType, to_location_id: toId,
              nguoi_giao, quan_ly_xuat, nha_xe_id, bien_so, loai_xe_id, loai_xe_khac, company_vehicle_id, transport_fee },
            p_items: rows,
            p_ly_do: ly_do,
          }));
          if (!e1 || !isCodeDup(e1)) break;
          tried.add(code); code = await nextFreeCode(typedCode, edit.id, tried, khachNow);   // số trùng với phiếu mà người dùng không thấy được
        }
        if (e1) { alert('Không sửa được: ' + e1.message); submitBtn.disabled = false; submitBtn.textContent = 'Lưu thay đổi'; return; }
        if (ghi_chu !== (edit.ghi_chu ?? '')) {
          const { error: ge } = await supabase.rpc('ghi_chu_phieu', { p_id: edit.id, p_text: ghi_chu });
          if (ge) alert('Phiếu đã lưu nhưng chưa lưu được ghi chú: ' + (/does not exist|schema cache/i.test(ge.message) ? 'cần chạy file SQL "2026-12-26_phieu-ghi-chu.sql".' : ge.message));
        }
        closeModal();
        loadPhieu();
        return;
      }

      submitBtn.disabled = true; submitBtn.textContent = 'Đang tạo...';

      let note, error;
      for (let attempt = 0; attempt < 5; attempt++) {
        ({ data: note, error } = await supabase.from('transfer_notes').insert({
          code, direction, ngay_ky,
          from_location_type: fromType, from_location_id: fromId,
          to_location_type: toType, to_location_id: toId,
          project_id,
          nguoi_giao, quan_ly_xuat, nha_xe_id, bien_so, loai_xe_id, loai_xe_khac, company_vehicle_id, transport_fee, status: 'tam', created_by: profile.id,
        }).select().single());
        if (!error || !isCodeDup(error)) break;
        tried.add(code); code = await nextFreeCode(typedCode, null, tried, khachNow);   // số trùng với phiếu mà người dùng không thấy được
      }
      if (error) { alert('Lỗi tạo phiếu: ' + error.message); submitBtn.disabled = false; submitBtn.textContent = 'Kho ghi nhận tạm'; return; }

      const items = rows.map(r => ({ transfer_note_id: note.id, category_id: r.category_id, sl_xuat: r.sl_xuat }));
      const { error: itemsError } = await supabase.from('transfer_note_items').insert(items);
      if (itemsError) { alert('Lỗi thêm dòng hàng: ' + itemsError.message); submitBtn.disabled = false; submitBtn.textContent = 'Kho ghi nhận tạm'; return; }

      if (ghi_chu) {
        const { error: ge } = await supabase.rpc('ghi_chu_phieu', { p_id: note.id, p_text: ghi_chu });
        if (ge) alert('Phiếu đã tạo nhưng chưa lưu được ghi chú: ' + (/does not exist|schema cache/i.test(ge.message) ? 'cần chạy file SQL "2026-12-26_phieu-ghi-chu.sql".' : ge.message));
      }

      for (const file of files) {
        try { await uploadAttachment(note.id, file, profile.id); }
        catch (err) { alert('Tạo phiếu thành công nhưng lỗi tải file đính kèm: ' + err.message); }
      }

      closeModal();
      loadPhieu();
      loadDeletedBox();
    }
  }

  // ================= MODAL XỬ LÝ CHÊNH LỆCH (thiếu ở chủng loại quy đổi được) =================
  function resolveDeficitsModal(deficits, surplusPool) {
    return new Promise((resolve) => {
      const bodyHtml = `
        <div class="error-box">Phát hiện ${deficits.length} chủng loại có thể quy đổi đang THIẾU so với số xuất — xử lý quy đổi trước khi xác nhận (hoặc bỏ qua để coi là thiếu thật).</div>
        ${deficits.map((d, idx) => `
          <div style="border:1px solid var(--line); padding:12px; border-radius:6px; margin-bottom:10px;">
            <b>${esc(d.category.name)}</b> — thiếu ${d.deficitQty} ${esc(d.category.unit)}
            <div class="field-row" style="margin-top:8px;">
              <div class="field"><label>Quy đổi từ dòng dư nào?</label>
                <select data-deficit-source="${idx}">
                  <option value="">— Không quy đổi, coi là thiếu thật —</option>
                  ${surplusPool.map((s, sIdx) => `<option value="${sIdx}">${esc(s.category.name)} (dư ${s.qty} ${esc(s.category.unit)})</option>`).join('')}
                </select>
              </div>
              <div class="field"><label>Mét dài quy đổi (nếu có)</label><input type="number" step="0.01" data-deficit-md="${idx}" placeholder="VD 40"></div>
            </div>
          </div>
        `).join('')}
      `;
      const footerHtml = `<button class="btn secondary" id="rdCancel">Hủy, không xác nhận phiếu</button><button class="btn" id="rdSubmit">Xác nhận xử lý</button>`;
      const dialog = openModal({ title: 'Xử lý chênh lệch quy cách', bodyHtml, footerHtml, wide: true });

      dialog.querySelector('#rdCancel').addEventListener('click', () => { closeModal(); resolve(null); });
      dialog.querySelector('#rdSubmit').addEventListener('click', () => {
        const conversions = [];
        const usedSurplusIdx = new Set();
        let unresolvedCount = 0;

        deficits.forEach((d, idx) => {
          const sourceSel = dialog.querySelector(`[data-deficit-source="${idx}"]`);
          const mdInput = dialog.querySelector(`[data-deficit-md="${idx}"]`);
          if (sourceSel.value === '') { unresolvedCount++; return; }
          const sIdx = parseInt(sourceSel.value);
          conversions.push({ deficit: d, surplus: surplusPool[sIdx], qtyMd: parseFloat(mdInput.value) || 0 });
          usedSurplusIdx.add(sIdx);
        });

        if (unresolvedCount > 0) {
          const ok = confirm(`Còn ${unresolvedCount} chủng loại chưa quy đổi — sẽ ghi nhận là THIẾU THẬT, không tự tạo hao hụt (Kho/Sale xử lý riêng sau). Vẫn tiếp tục xác nhận phiếu?`);
          if (!ok) return;
        }

        const remainingSurplus = surplusPool.filter((s, i) => !usedSurplusIdx.has(i));
        closeModal();
        resolve({ conversions, remainingSurplus });
      });
    });
  }

  // Số phiếu là duy nhất TRONG 1 KHÁCH HÀNG (khác khách hàng được trùng số). Trùng trong cùng khách hàng (VD trả từ 2 dự án dùng chung 1 PGN) → tự thêm đuôi -02, -03…
  const noteKhach = (n) => n.from_location_type === 'du_an' ? customerOf('du_an', n.from_location_id)
    : n.to_location_type === 'du_an' ? customerOf('du_an', n.to_location_id)
    : n.project_id ? customerOf('du_an', n.project_id) : 'Trường Thịnh';
  const noteDuAn = (n) => n.from_location_type === 'du_an' ? locationName('du_an', n.from_location_id)
    : n.to_location_type === 'du_an' ? locationName('du_an', n.to_location_id) : (n.project_id ? locationName('du_an', n.project_id) : 'Kho');
  async function codeInfo(base, selfId, khach, avoid = new Set()) {
    const { data } = await supabase.from('transfer_notes').select('id, code, project_id, from_location_type, from_location_id, to_location_type, to_location_id').like('code', `${base}%`);
    const rows = (data ?? []).filter(r => r.id !== selfId);
    const used = new Set([...rows.filter(r => noteKhach(r) === khach).map(r => r.code), ...avoid]);
    const others = rows.filter(r => r.code === base && noteKhach(r) !== khach).map(r => ({ khach: noteKhach(r), duAn: noteDuAn(r) }));
    let final = base;
    if (used.has(base)) {
      final = `${base}-${Date.now() % 1000}`;
      for (let n = 2; n < 100; n++) { const c = `${base}-${String(n).padStart(2, '0')}`; if (!used.has(c)) { final = c; break; } }
    }
    return { final, others };
  }
  const nextFreeCode = async (base, selfId, avoid, khach) => (await codeInfo(base, selfId, khach, avoid)).final;
  const isCodeDup = (e) => String(e?.message ?? '').includes('transfer_notes_code');

  async function nextAssetSeq(categoryId) {
    const { count } = await supabase.from('asset_units').select('id', { count: 'exact', head: true }).eq('category_id', categoryId);
    return (count ?? 0) + 1;
  }

  // ================= XỬ LÝ XÁC NHẬN (dùng chung cho modal chi tiết) =================
  async function handleConfirm(note, updates, extraItems) {
    // Phiếu chính thức phải có ảnh / file phiếu đính kèm (bằng chứng giao nhận)
    const { count: nFiles, error: fErr } = await supabase.from('transfer_note_attachments')
      .select('id', { count: 'exact', head: true }).eq('transfer_note_id', note.id);
    if (!fErr && !nFiles) {
      alert('Chưa đính kèm ảnh / file phiếu. Hãy bấm "Thêm ảnh" (chụp hoặc chọn file phiếu giao nhận) rồi xác nhận lại.');
      return false;
    }
    const deficits = updates.filter(u => {
      const cat = categories.find(cc => cc.id === u.category_id);
      return cat?.is_convertible && u.sl_thuc_nhan < u.sl_xuat;
    }).map(u => ({ ...u, category: categories.find(cc => cc.id === u.category_id), deficitQty: u.sl_xuat - u.sl_thuc_nhan }));

    const overshoot = updates.filter(u => u.sl_thuc_nhan > u.sl_xuat).map(u => ({
      category: categories.find(cc => cc.id === u.category_id), qty: u.sl_thuc_nhan - u.sl_xuat,
    }));
    const extraSurplus = extraItems.map(e => ({ category: categories.find(cc => cc.id === e.category_id), qty: e.qty }));
    let surplusPool = [...overshoot, ...extraSurplus];

    let conversions = [];
    if (deficits.length > 0) {
      const resolved = await resolveDeficitsModal(deficits, surplusPool);
      if (resolved === null) return false;
      conversions = resolved.conversions;
      surplusPool = resolved.remainingSurplus;
    }

    for (const u of updates) {
      await supabase.from('transfer_note_items').update({
        sl_thuc_nhan: u.sl_thuc_nhan,
        qty_thanh_ly: u.thanh_ly ?? 0,
        qty_tra_lai: u.tra_lai ?? 0,
        tinh_trang: u.tinh_trang ?? 'Cũ',
      }).eq('id', u.itemId);
    }

    for (const conv of conversions) {
      await supabase.from('asset_conversions').insert({
        transfer_note_item_id: conv.deficit.itemId,
        category_id_from: conv.surplus.category.id,
        category_id_to: conv.deficit.category.id,
        qty_md: conv.qtyMd,
        performed_by: profile.id,
      });
    }

    for (const s of surplusPool) {
      if (!s.category || s.qty <= 0) continue;
      const status = note.to_location_type === 'kho' ? 'kho' : note.to_location_type === 'du_an' ? 'tai_du_an' : 'kho';
      const warehouse_id = note.to_location_type === 'kho' ? note.to_location_id : null;
      const project_id = note.to_location_type === 'du_an' ? note.to_location_id : null;
      const seqStart = await nextAssetSeq(s.category.id);
      const rows = [];
      for (let i = 0; i < s.qty; i++) {
        rows.push({
          asset_code: `${s.category.code}-${String(seqStart + i).padStart(5, '0')}`,
          category_id: s.category.id, status, warehouse_id, project_id,
          source: 'phat_hien_du',
          source_note: `Trả dư khi xác nhận phiếu ${note.code} ngày ${todayStr()}`,
          created_by: profile.id,
        });
      }
      await supabase.from('asset_units').insert(rows);
    }

    await supabase.from('transfer_notes').update({
      status: 'chinh_thuc', confirmed_by: profile.id, confirmed_at: new Date().toISOString(),
    }).eq('id', note.id);

    return true;
  }

  // ================= KÝ NHẬN: chọn "Chưa ký" / "Đã ký nhận" (Admin, Kho, Kế toán) =================
  const KY_ROLES = ['admin', 'kho', 'ke_toan', 'dieu_phoi'];
  const canKy = () => KY_ROLES.includes(profile.role);
  function kyNhanHtml(note) {
    const fmtAt = note.ky_nhan_at ? new Date(note.ky_nhan_at).toLocaleString('vi-VN', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '';
    const who = note.da_ky_nhan ? [note.nguoi_nhan, note.ky_nhan_by_name ? `ghi nhận: ${note.ky_nhan_by_name}` : '', fmtAt].filter(Boolean).join(' · ') : '';
    if (!canKy()) {
      return `Người nhận: <b class="gn-ky-${note.da_ky_nhan ? 'yes' : 'no'}">${note.da_ky_nhan ? '✔ Đã ký nhận' : '— chưa ký —'}</b>${who ? ` <span>(${esc(who)})</span>` : ''}`;
    }
    return `Người nhận:
      <select id="gnKySel" class="gn-ky-sel"><option value="0"${note.da_ky_nhan ? '' : ' selected'}>— Chưa ký —</option><option value="1"${note.da_ky_nhan ? ' selected' : ''}>✔ Đã ký nhận</option></select>
      <input id="gnKyTen" class="gn-ky-ten" type="text" placeholder="Tên người nhận (nếu có)" value="${esc(note.nguoi_nhan ?? '')}" style="${note.da_ky_nhan ? '' : 'display:none;'}">
      <span id="gnKyMsg" class="gn-ky-msg">${who ? esc(who) : ''}</span>`;
  }
  function bindKyNhan(dialog, note) {
    const sel = dialog.querySelector('#gnKySel'), ten = dialog.querySelector('#gnKyTen'), msg = dialog.querySelector('#gnKyMsg');
    if (!sel) return;
    async function save() {
      const signed = sel.value === '1';
      const updates = signed
        ? { da_ky_nhan: true, nguoi_nhan: ten.value.trim() || null, ky_nhan_at: new Date().toISOString(), ky_nhan_by_name: profile.full_name ?? profile.email ?? null }
        : { da_ky_nhan: false, nguoi_nhan: null, ky_nhan_at: null, ky_nhan_by_name: null };
      ten.style.display = signed ? '' : 'none';
      msg.textContent = 'Đang lưu...';
      const { error } = await supabase.from('transfer_notes').update(updates).eq('id', note.id);
      if (error) {
        msg.innerHTML = `<span style="color:var(--red-dark);">Lỗi: ${esc(error.message)}</span>`;
        sel.value = note.da_ky_nhan ? '1' : '0'; ten.style.display = note.da_ky_nhan ? '' : 'none';
        return;
      }
      Object.assign(note, updates);
      msg.textContent = '✓ Đã lưu';
      setTimeout(() => { msg.textContent = ''; }, 1800);
    }
    sel.addEventListener('change', save);
    ten.addEventListener('change', save);
  }

  // ================= GHI CHÚ PHIẾU: Sale (và Kho / Kế toán / Điều phối / Admin) ghi nhớ trao đổi với khách; sửa được cả phiếu đã xác nhận =================
  const GHICHU_ROLES = ['admin', 'kho', 'ke_toan', 'sale', 'dieu_phoi'];
  function ghiChuHtml(note) {
    const meta = note.ghi_chu ? [note.ghi_chu_by, note.ghi_chu_at ? new Date(note.ghi_chu_at).toLocaleString('vi-VN', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : ''].filter(Boolean).join(' · ') : '';
    const body = GHICHU_ROLES.includes(profile.role)
      ? `<input id="gnGhiChu" type="text" maxlength="500" value="${esc(note.ghi_chu ?? '')}" placeholder="Ghi chú — VD: khách hẹn trả thêm 200 cây tuần sau" style="flex:1;min-width:0;">`
      : `<span>${note.ghi_chu ? esc(note.ghi_chu) : '—'}</span>`;
    return `<div class="gn-ghichu" style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:12px;padding:10px 12px;border:1px solid var(--line);border-radius:8px;background:#fffdf3;">
      <b>📝 Ghi chú</b>${body}<span id="gnGhiChuMsg" style="font-size:.78rem;color:var(--ink-soft);">${esc(meta)}</span></div>`;
  }
  function bindGhiChu(dialog, note) {
    const inp = dialog.querySelector('#gnGhiChu'), msg = dialog.querySelector('#gnGhiChuMsg');
    if (!inp) return;
    inp.addEventListener('change', async () => {
      const text = inp.value.trim();
      if (text === (note.ghi_chu ?? '')) return;
      msg.textContent = 'Đang lưu...';
      const { error } = await supabase.rpc('ghi_chu_phieu', { p_id: note.id, p_text: text });
      if (error) {
        msg.innerHTML = `<span style="color:var(--red-dark);">Lỗi: ${esc(/does not exist|schema cache/i.test(error.message) ? 'cần chạy file SQL "2026-12-26_phieu-ghi-chu.sql"' : error.message)}</span>`;
        inp.value = note.ghi_chu ?? '';
        return;
      }
      note.ghi_chu = text || null; note.ghi_chu_by = text ? (profile.full_name ?? profile.email ?? null) : null; note.ghi_chu_at = text ? new Date().toISOString() : null;
      msg.textContent = '✓ Đã lưu';
      setTimeout(() => { msg.textContent = note.ghi_chu ? [note.ghi_chu_by, 'vừa xong'].filter(Boolean).join(' · ') : ''; }, 1500);
    });
  }

  // ================= MODAL CHI TIẾT 1 PHIẾU =================
  function openDetailModal(note) {
    const categoryOptionsForExtra = categories.map(c => ({ id: c.id, name: c.name, unit: c.unit, ma: c.code ?? '' }));

    const cardHtml = renderApprovalCard({
      id: note.id, code: note.code, ngay_ky: note.ngay_ky, status: note.status, late_flag: note.late_flag,
      meta: `${esc(resolveFrom(note))} → ${esc(resolveTo(note))}`,
      items: note.transfer_note_items.map(it => ({
        id: it.id, ma: catMa(it.category_id), label: catName(it.category_id), unit: catUnit(it.category_id),
        sl_xuat: it.sl_xuat, sl_thuc_nhan: it.sl_thuc_nhan, tinh_trang: it.tinh_trang,
        qty_thanh_ly: it.qty_thanh_ly, qty_tra_lai: it.qty_tra_lai,
      })),
      categoryOptions: note.status === 'tam' ? categoryOptionsForExtra : null,
      signInfo: `<span>Người giao: <b>${esc(note.nguoi_giao ?? '—')}</b> · QL duyệt: <b>${esc(note.quan_ly_xuat ?? '—')}</b></span>
                 <span class="gn-ky" id="gnKy">${kyNhanHtml(note)}</span>
                 <span>Vận chuyển: <b>${note.company_vehicle_id ? '🚚 Xe Trường Thịnh' : esc(carriers.find(c => c.id === note.nha_xe_id)?.name ?? note.nha_xe ?? 'Xe thuê ngoài')}</b> · Số xe <b>${esc(note.bien_so ?? '—')}</b> · ${esc(note.loai_xe_khac ?? vehicleTypes.find(v => v.id === note.loai_xe_id)?.name ?? '—')}${note.transport_fee ? ` · Phí: <b>${Number(note.transport_fee).toLocaleString('vi-VN')} đ</b>` : ''}</span>`,
    });

    const canDel = ['admin', 'kho', 'sale', 'dieu_phoi'].includes(profile.role);
    const footerHtml = `<button class="btn secondary" id="dCopyLink">🔗 Copy link chia sẻ</button>`
      + (canEditNote(note) ? `<button class="btn secondary" id="dEdit" style="margin-left:auto;">✏ Sửa phiếu</button>` : '')
      + (canDel ? `<button class="btn secondary" id="dDelete" style="color:var(--red-dark);${canEditNote(note) ? '' : ' margin-left:auto;'}">🗑 Xóa phiếu</button>` : '');
    const dialog = openModal({ title: `Phiếu ${note.code}`, bodyHtml: cardHtml + ghiChuHtml(note), footerHtml, wide: 'xl' });

    dialog.querySelector('#dEdit')?.addEventListener('click', async (e) => {
      const btn = e.currentTarget;
      btn.disabled = true;
      const { data: khoa, error: ke } = await supabase.rpc('phieu_khoa_ly_do', { p_id: note.id });
      btn.disabled = false;
      if (ke) { alert(`Lỗi: ${ke.message}`); return; }
      if (khoa) { alert(khoa); return; }
      closeModal();
      openNewPhieuModal(note);
    });

    dialog.querySelector('#dDelete')?.addEventListener('click', async (e) => {
      const btn = e.currentTarget;
      if (!confirm(`Xóa phiếu ${note.code}?\nSố liệu tồn / tiền thuê của dự án sẽ tính lại như chưa có phiếu này. Không hoàn tác được.${profile.role === 'sale' ? '\nKho sẽ nhận thông báo về việc xóa này.' : profile.role === 'dieu_phoi' ? '\nKho và Sale phụ trách dự án sẽ nhận thông báo về việc xóa này.' : ''}`)) return;
      btn.disabled = true; btn.textContent = 'Đang xóa...';
      const { data, error } = await supabase.rpc('xoa_phieu_giao_nhan', { p_id: note.id });
      if (error) {
        btn.disabled = false; btn.textContent = '🗑 Xóa phiếu';
        alert(`Không xóa được: ${error.message}`);
        return;
      }
      const { deleteFromWorker } = await import('../core/attachments.js');
      (data?.r2_keys ?? []).forEach(k => deleteFromWorker(k));
      closeModal();
      loadPhieu();
    });

    dialog.querySelector('#dCopyLink').addEventListener('click', async () => {
      const url = `${window.location.origin}${window.location.pathname}#/giaonhan?note=${note.id}`;
      try {
        await navigator.clipboard.writeText(url);
        const btn = dialog.querySelector('#dCopyLink');
        const oldText = btn.textContent;
        btn.textContent = '✓ Đã copy';
        setTimeout(() => { btn.textContent = oldText; }, 1500);
      } catch {
        prompt('Copy link này gửi qua Zalo/chat:', url);
      }
    });

    bindKyNhan(dialog, note);
    bindGhiChu(dialog, note);

    renderAttachmentRow(note.id, { canDelete: ['admin', 'kho', 'dieu_phoi', 'sale'].includes(profile.role) }).then(html => {
      const el = dialog.querySelector(`#attach-${note.id}`);
      if (el) { el.innerHTML = html; bindAttachmentEvents(dialog, profile.id, () => openDetailModal(note)); }
    });

    if (note.status === 'tam') {
      const extraState = bindExtraItemEvents(dialog, [{ id: note.id }]);
      dialog.querySelectorAll('[data-extra-cat]').forEach(sel => enhanceSelect(sel, { placeholder: 'Gõ mã hoặc tên thiết bị phát sinh…' }));
      bindApprovalConfirm(dialog, [{ id: note.id, items: note.transfer_note_items }], extraState, async (noteId, updates, extraItems) => {
        const ok = await handleConfirm(note, updates, extraItems);
        if (ok) { closeModal(); loadPhieu(); }
        return ok;
      });
    }
  }

  // ================= DANH SÁCH PHIẾU: bấm Giao nhận -> các dự án -> bấm 1 dự án -> phiếu =================
  // Trong 1 dự án: phiếu NHẬP VÀO dự án nằm trên, phiếu XUẤT RA khỏi dự án nằm dưới,
  // mỗi phần xếp theo thời gian. Phiếu điều chuyển giữa 2 dự án hiện ở CẢ HAI dự án.
  const stripVi = (t) => String(t ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd');
  const isInto = (n, pid) => (n.to_location_type === 'du_an' && n.to_location_id === pid) || (!n.to_location_type && n.project_id === pid && n.direction === 'xuat_du_an');
  const isOutOf = (n, pid) => (n.from_location_type === 'du_an' && n.from_location_id === pid) || (!n.from_location_type && n.project_id === pid && n.direction === 'nhap_kho');

  // Phiếu tạm quá 3 ngày: KHÔNG tự xác nhận — chỉ cảnh báo cho mọi người (hộp đỏ đầu trang, huy hiệu menu, nhãn trên phiếu)
  const isOverdue = (note) => note.status === 'tam' && daysBetween(note.ngay_ky, new Date()) > 3;

  function openNoteFromLink(notes) {
    const match = window.location.hash.match(/[?&]note=([^&]+)/);
    if (!match) return;
    const targetNote = notes.find(n => n.id === match[1]);
    if (targetNote) openDetailModal(targetNote);
  }

  async function loadPhieu() {
    if (currentProject) return loadProjectView();
    return loadProjectList();
  }

  // ---- Màn 1: danh sách dự án (Sale chỉ thấy dự án mình phụ trách nhờ phân quyền) ----
  async function loadProjectList() {
    const nav = container.querySelector('#gnNav');
    const list = container.querySelector('#phieuList');
    nav.innerHTML = '';
    container.querySelector('.note-box')?.style.setProperty('display', 'none');
    list.innerHTML = '<div class="loading">Đang tải...</div>';

    // Link chia sẻ ?note=: mở thẳng dự án chứa phiếu đó
    const linkNote = window.location.hash.match(/[?&]note=([^&]+)/);
    if (linkNote) {
      const { data: n } = await supabase.from('transfer_notes').select('*').eq('id', linkNote[1]).maybeSingle();
      if (isStale()) return;
      const pid = n && (n.to_location_type === 'du_an' ? n.to_location_id : n.from_location_type === 'du_an' ? n.from_location_id : n.project_id);
      if (pid && projects.some(pj => pj.id === pid)) { currentProject = pid; return loadProjectView(); }
    }

    const { data: notes, error } = await fetchAll(() => supabase.from('transfer_notes')
      .select('id, status, ngay_ky, direction, project_id, from_location_type, from_location_id, to_location_type, to_location_id')
      .order('ngay_ky', { ascending: false }));
    if (isStale()) return;
    if (error) { list.innerHTML = `<div class="error-box">${esc(error.message)}</div>`; return; }

    const stats = {};
    projects.forEach(pj => { stats[pj.id] = { cho: 0, nhap: 0, xuat: 0, last: null }; });
    (notes ?? []).forEach(n => projects.forEach(pj => {
      const into = isInto(n, pj.id), out = isOutOf(n, pj.id);
      if (!into && !out) return;
      const st = stats[pj.id];
      if (into) st.nhap++;
      if (out) st.xuat++;
      if (n.status === 'tam') st.cho++;
      if (!st.last || n.ngay_ky > st.last) st.last = n.ngay_ky;
    }));

    const draw = (text) => {
      const tokens = stripVi(text).split(/\s+/).filter(Boolean);
      const rows = projects
        .filter(pj => tokens.every(t => stripVi(pj.name + ' ' + (pj.code ?? '')).includes(t)))
        .sort((a, b) => (stats[b.id].cho - stats[a.id].cho) || a.name.localeCompare(b.name, 'vi'))
        .map(pj => {
          const st = stats[pj.id];
          return `<tr data-open-project="${pj.id}" style="cursor:pointer;">
            <td><b class="cell-link">${esc(pj.name)}</b><div class="gn-khach" style="margin:0">${esc(partnerNameOf(pj.partner_id))}</div></td>
            <td class="num hide-sm">${st.nhap}</td><td class="num hide-sm">${st.xuat}</td>
            <td>${st.cho ? `<span class="badge tam">${st.cho} chờ xác nhận</span>` : '<span style="color:var(--ink-soft);">—</span>'}</td>
            <td class="hide-sm">${st.last ? fmtDate(st.last) : '—'}</td></tr>`;
        }).join('');
      container.querySelector('#gnProjBody').innerHTML = rows || '<tr><td colspan="5" class="empty-state">Không có dự án nào khớp</td></tr>';
      container.querySelectorAll('[data-open-project]').forEach(tr => tr.addEventListener('click', () => {
        currentProject = tr.dataset.openProject;
        window.location.hash = '#/giaonhan'; // bỏ ?note= (nếu có)
        loadPhieu();
      }));
    };

    list.innerHTML = `
      <div class="toolbar"><input type="text" id="gnProjSearch" placeholder="Gõ số hoặc tên dự án để tìm…" style="max-width:420px; width:100%;"></div>
      <div class="panel"><div class="panel-body" style="padding:0">
        <table>
          <thead><tr><th>Dự án</th><th class="num hide-sm">Phiếu nhập vào</th><th class="num hide-sm">Phiếu xuất ra</th><th>Chờ xác nhận</th><th class="hide-sm">Phiếu gần nhất</th></tr></thead>
          <tbody id="gnProjBody"></tbody>
        </table>
      </div></div>`;
    draw('');
    container.querySelector('#gnProjSearch').addEventListener('input', (e) => draw(e.target.value));
  }

  // ---- Màn 2: phiếu của 1 dự án — NHẬP VÀO ở trên, XUẤT RA ở dưới ----
  async function loadProjectView() {
    const pid = currentProject;
    const proj = projects.find(pj => pj.id === pid);
    const nav = container.querySelector('#gnNav');
    const list = container.querySelector('#phieuList');
    container.querySelector('.note-box')?.style.removeProperty('display');
    nav.innerHTML = `<div style="display:flex; align-items:center; gap:12px; flex-wrap:wrap; margin-bottom:12px;">
        ${opts.projectId ? '' : `<button class="btn secondary small" id="gnBack">← Tất cả dự án</button>
        <h2 style="margin:0;">${esc(proj?.name ?? '(?)')}</h2>`}
        <button class="btn secondary small" id="gnSort" style="margin-left:auto;">${sortDesc ? 'Mới nhất ở trên' : 'Cũ nhất ở trên'} ⇅</button>
      </div>`;
    nav.querySelector('#gnBack')?.addEventListener('click', () => { currentProject = null; window.location.hash = '#/giaonhan'; loadPhieu(); });
    nav.querySelector('#gnSort').addEventListener('click', () => { sortDesc = !sortDesc; loadPhieu(); });
    list.innerHTML = '<div class="loading">Đang tải...</div>';

    const { data: notes, error } = await fetchAll(() => supabase.from('transfer_notes')
      .select('*, transfer_note_items(*)')
      .or(`and(from_location_type.eq.du_an,from_location_id.eq.${pid}),and(to_location_type.eq.du_an,to_location_id.eq.${pid}),project_id.eq.${pid}`)
      .order('ngay_ky', { ascending: false }).order('created_at', { ascending: false }));
    if (isStale()) return;
    if (error) { list.innerHTML = `<div class="error-box">${esc(error.message)}</div>`; return; }

    const byTime = (a, b) => {
      const k = (n) => `${n.ngay_ky}|${n.created_at ?? ''}`;
      return sortDesc ? k(b).localeCompare(k(a)) : k(a).localeCompare(k(b));
    };
    const into = notes.filter(n => isInto(n, pid)).sort(byTime);
    const out = notes.filter(n => isOutOf(n, pid) && !isInto(n, pid)).sort(byTime);

    const rowHtml = (note, side) => {
      const badge = isOverdue(note) ? `<span class="badge tre">Quá hạn xác nhận ${daysBetween(note.ngay_ky, new Date()) - 3} ngày</span>`
        : note.status === 'tam' ? '<span class="badge tam">Chờ xác nhận</span>'
        : note.late_flag ? '<span class="badge tre">Xác nhận trễ</span>'
        : '<span class="badge chinh">Chính thức</span>';
      const tongXuat = note.transfer_note_items.reduce((s, it) => s + Number(it.sl_xuat), 0);
      const tongThucNhan = note.status === 'tam' ? '-' : note.transfer_note_items.reduce((s, it) => s + Number(it.sl_thuc_nhan ?? 0) - (Number(it.qty_tra_lai) || 0) - (Number(it.qty_thanh_ly) || 0), 0);
      const other = side === 'in' ? `Từ: ${resolveFrom(note)}` : `Đến: ${resolveTo(note)}`;
      return `<tr data-open-note="${note.id}" style="cursor:pointer;">
        <td><b class="cell-link">${esc(note.code)}</b>${note.ghi_chu ? `<div style="font-size:.74rem;color:var(--ink-soft);max-width:220px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;" title="${esc(note.ghi_chu)}">📝 ${esc(note.ghi_chu)}</div>` : ''}</td>
        <td>${esc(other)}</td><td>${fmtDate(note.ngay_ky)}</td>
        <td class="num">${tongXuat}</td><td class="num">${tongThucNhan}</td><td>${badge}</td></tr>`;
    };
    const section = (title, color, arr, side) => `
      <div class="panel" style="margin-bottom:18px;">
        <div class="panel-head" style="border-left:4px solid ${color};"><h3>${title} <span style="color:var(--ink-soft); font-weight:400;">(${arr.length} phiếu)</span></h3></div>
        <div class="panel-body" style="padding:0"><table>
          <thead><tr><th>Số phiếu</th><th>${side === 'in' ? 'Nơi xuất' : 'Nơi nhận'}</th><th>Ngày ký</th><th class="num">SL xuất</th><th class="num">SL thực nhận</th><th>Trạng thái</th></tr></thead>
          <tbody>${arr.map(n => rowHtml(n, side)).join('') || '<tr><td colspan="6" class="empty-state">Chưa có phiếu</td></tr>'}</tbody>
        </table></div></div>`;

    list.innerHTML = section('NHẬP VÀO dự án (dự án nhận hàng)', 'var(--green)', into, 'in')
      + section('XUẤT RA khỏi dự án (trả hàng / chuyển đi)', 'var(--red)', out, 'out');

    container.querySelectorAll('[data-open-note]').forEach(tr => {
      tr.addEventListener('click', () => openDetailModal(notes.find(n => n.id === tr.dataset.openNote)));
    });
    openNoteFromLink(notes);
  }

  await loadPhieu();
}

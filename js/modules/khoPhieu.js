// js/modules/khoPhieu.js
// Phiếu kho: Nhập mới / Quy đổi / Điều chỉnh — nhiều chủng loại một lần, người lập tự nhập số cộng (+) hoặc trừ (−).
// Mỗi phiếu lưu 1 dòng đầu + các dòng chi tiết, có tên người lập và thời điểm lập (xem trong "Lịch sử").
import { supabase } from '../core/config.js';
import { fmtNum, fmtDate, todayStr, esc } from '../core/utils.js';
import { openModal, closeModal } from '../core/modal.js';
import { enhanceSelect } from '../core/searchSelect.js';

export const KHO_ROLES = ['admin', 'kho', 'ke_toan', 'dieu_phoi'];
const LOAI = {
  nhap_moi: { label: 'Nhập mới', hint: 'Mua thêm / nhận về kho. Chỉ nhập số dương.' },
  quy_doi: { label: 'Quy đổi', hint: 'VD cắt xà gồ 6m thành 3m: dòng Xà gồ 6m nhập −500, dòng Xà gồ 3m nhập +1000. Anh/chị tự cộng trừ.' },
  dieu_chinh: { label: 'Điều chỉnh', hint: 'Cộng (+) hoặc trừ (−) để số sổ khớp thực tế (kiểm kê thừa/thiếu, hỏng, mất, thanh lý…).' },
};
const LY_DO = ['Kiểm kê thừa', 'Kiểm kê thiếu', 'Hư hỏng', 'Mất mát', 'Thanh lý', 'Khác'];
const sgn = (n) => (n > 0 ? '+' : n < 0 ? '−' : '') + fmtNum(Math.abs(n));

// ctx: { profile, categories, warehouses, stockOf(categoryId, warehouseId) -> số tồn kho hiện tại, onDone() }
// Bố cục giống phiếu giao nhận: Số phiếu · Ngày · Nơi xuất (nhà cung cấp, Điều phối/Admin chọn hoặc thêm mới) · Kho nhận · Người giao · bảng Mã TB / Tên hàng / ĐVT.
export async function openPhieuModal(loai, ctx) {
  const { categories, warehouses, stockOf, profile, onDone } = ctx;
  const cfg = LOAI[loai];
  const isIn = loai === 'nhap_moi';
  let suppliers = [];
  if (isIn) {
    const { data } = await supabase.from('suppliers').select('id, name').order('name');
    suppliers = data ?? [];
  }
  const canAddSupplier = ['admin', 'dieu_phoi'].includes(profile.role);
  const catOpts = categories.map(c => `<option value="${c.id}" data-unit="${esc(c.unit ?? '')}" data-ma="${esc(c.code ?? '')}" data-tag="${esc(c.code ?? '')}">${esc(c.name)}</option>`).join('');
  const supOpts = (sel) => `<option value="">— Chọn nhà cung cấp / nơi xuất —</option>${suppliers.map(x => `<option value="${x.id}"${x.id === sel ? ' selected' : ''}>${esc(x.name)}</option>`).join('')}`;
  const rowHtml = () => `<tr>
    <td class="row-ma ma-tb">—</td>
    <td><select class="ln-cat"><option value="">— chọn chủng loại —</option>${catOpts}</select></td>
    <td class="ln-unit" style="white-space:nowrap;color:var(--ink-soft);">—</td>
    <td class="num ln-now" style="white-space:nowrap;color:var(--ink-soft);">—</td>
    <td><input type="number" class="ln-delta" step="1" placeholder="${isIn ? '+ số lượng' : '+ / − số lượng'}" style="width:130px;"></td>
    <td class="num ln-after" style="white-space:nowrap;">—</td>
    <td><button type="button" class="btn secondary small ln-del">Xóa</button></td></tr>`;
  const bodyHtml = `
    <div style="font-size:.84rem;color:var(--ink-soft);margin-bottom:10px;">${esc(cfg.hint)}</div>
    <div class="field-row">
      ${isIn ? `<div class="field"><label>Số phiếu / chứng từ</label><input type="text" id="pSoCT" placeholder="Số phiếu giao hàng, hóa đơn… (không bắt buộc)"></div>` : ''}
      <div class="field"><label>Ngày</label><input type="date" id="pNgay" value="${todayStr()}"></div>
    </div>
    ${isIn ? `<div class="field-row">
      <div class="field"><label>Nơi xuất (nhà cung cấp)</label>
        <div style="display:flex;gap:8px;align-items:center;"><div style="flex:1;min-width:0;"><select id="pNCC">${supOpts('')}</select></div>
        ${canAddSupplier ? '<button type="button" class="btn secondary small" id="pNewNCC" style="white-space:nowrap;">+ Thêm NCC</button>' : ''}</div></div>
      <div class="field"><label>Nơi nhập (kho)</label><select id="pKho">${warehouses.map(w => `<option value="${w.id}">${esc(w.name)}</option>`).join('')}</select></div>
    </div>
    <div class="field-row">
      <div class="field"><label>Người giao</label><input type="text" id="pNguoiGiao" placeholder="Tên người giao hàng (không bắt buộc)"></div>
      <div class="field"><label>Ghi chú</label><input type="text" id="pGhiChu"></div>
    </div>` : `<div class="field-row">
      <div class="field"><label>Kho</label><select id="pKho">${warehouses.map(w => `<option value="${w.id}">${esc(w.name)}</option>`).join('')}</select></div>
      ${loai === 'dieu_chinh' ? `<div class="field"><label>Lý do</label><select id="pLyDo">${LY_DO.map(x => `<option>${x}</option>`).join('')}</select></div>` : ''}
    </div>
    <div class="field"><label>Ghi chú</label><input type="text" id="pGhiChu" placeholder="${loai === 'quy_doi' ? 'VD: Cắt theo yêu cầu dự án Landmark Quy Nhơn' : ''}"></div>`}
    <table class="approval-table"><thead><tr><th>Mã TB</th><th>Tên hàng</th><th>ĐVT</th><th class="num">Tồn hiện tại</th><th>${isIn ? 'SL nhập' : 'Tăng (+) / Giảm (−)'}</th><th class="num">Sau phiếu</th><th></th></tr></thead>
      <tbody id="pLines">${rowHtml()}${rowHtml()}</tbody></table>
    <button type="button" class="btn secondary small" id="pAdd" style="margin-top:8px;">+ Thêm dòng</button>
    <div style="font-size:.82rem;color:var(--ink-soft);margin-top:10px;">Người lập: <b>${esc(profile.full_name || profile.email || '')}</b> — được ghi lại cùng thời điểm lập.</div>
    <div id="pErr" class="error-box" style="display:none;margin-top:8px;"></div>`;
  const footerHtml = `<button class="btn secondary" id="pCancel">Hủy</button><button class="btn" id="pSave">Lập phiếu ${cfg.label.toLowerCase()}</button>`;
  const dialog = openModal({ title: cfg.label, bodyHtml, footerHtml, wide: 'xl' });
  const tbody = dialog.querySelector('#pLines');
  if (isIn) enhanceSelect(dialog.querySelector('#pNCC'), { placeholder: 'Gõ tên nhà cung cấp…' });

  const recalcRow = (tr) => {
    const sel = tr.querySelector('.ln-cat'), cat = sel.value, wh = dialog.querySelector('#pKho').value;
    const opt = sel.selectedOptions[0];
    tr.querySelector('.row-ma').textContent = (cat && opt?.dataset.ma) || '—';
    tr.querySelector('.ln-unit').textContent = (cat && opt?.dataset.unit) || '—';
    const d = parseFloat(tr.querySelector('.ln-delta').value) || 0;
    const now = cat ? stockOf(cat, wh) : null;
    tr.querySelector('.ln-now').textContent = now == null ? '—' : fmtNum(now);
    const after = tr.querySelector('.ln-after');
    if (now == null) { after.textContent = '—'; after.style.color = ''; return; }
    after.textContent = fmtNum(now + d);
    after.style.color = now + d < 0 ? 'var(--red)' : '';
    after.style.fontWeight = d ? '700' : '';
  };
  const bindRow = (tr) => {
    enhanceSelect(tr.querySelector('.ln-cat'), { placeholder: 'Gõ mã hoặc tên để lọc: "RL1.0", "xà gồ 3m"…' });
    tr.querySelector('.ln-cat').addEventListener('change', () => recalcRow(tr));
    tr.querySelector('.ln-delta').addEventListener('input', () => recalcRow(tr));
    tr.querySelector('.ln-del').addEventListener('click', () => { if (tbody.children.length > 1) tr.remove(); });
  };
  [...tbody.children].forEach(bindRow);
  dialog.querySelector('#pAdd').addEventListener('click', () => {
    tbody.insertAdjacentHTML('beforeend', rowHtml()); bindRow(tbody.lastElementChild);
  });
  dialog.querySelector('#pKho').addEventListener('change', () => [...tbody.children].forEach(recalcRow));
  dialog.querySelector('#pCancel').addEventListener('click', closeModal);

  // Thêm nhanh nhà cung cấp ngay trong phiếu
  dialog.querySelector('#pNewNCC')?.addEventListener('click', async () => {
    const name = (prompt('Tên nhà cung cấp mới:') || '').trim();
    if (!name) return;
    const { data, error } = await supabase.from('suppliers').insert({ name }).select('id, name').single();
    const err = dialog.querySelector('#pErr');
    if (error) {
      err.textContent = /suppliers_name_uq|duplicate/i.test(error.message) ? 'Nhà cung cấp này đã có trong danh sách — chọn trong ô Nơi xuất.' : 'Không thêm được nhà cung cấp: ' + error.message;
      err.style.display = 'block'; return;
    }
    err.style.display = 'none';
    suppliers.push(data);
    const sel = dialog.querySelector('#pNCC');
    sel.insertAdjacentHTML('beforeend', `<option value="${data.id}">${esc(data.name)}</option>`);
    sel.value = data.id;
    sel.dispatchEvent(new Event('change'));
  });

  dialog.querySelector('#pSave').addEventListener('click', async () => {
    const err = dialog.querySelector('#pErr'); err.style.display = 'none';
    const lines = [...tbody.children].map(tr => ({ category_id: tr.querySelector('.ln-cat').value, delta: parseFloat(tr.querySelector('.ln-delta').value) || 0 }))
      .filter(l => l.category_id || l.delta);
    const fail = (m) => { err.textContent = m; err.style.display = 'block'; };
    const supplier = isIn ? (dialog.querySelector('#pNCC').value || null) : null;
    if (isIn && !supplier) return fail('Chọn nơi xuất (nhà cung cấp). Chưa có trong danh sách thì bấm "+ Thêm NCC".');
    if (!lines.length) return fail('Chưa có dòng nào.');
    if (lines.some(l => !l.category_id || l.delta === 0)) return fail('Mỗi dòng cần chọn chủng loại và nhập số lượng khác 0.');
    if (isIn && lines.some(l => l.delta < 0)) return fail('Nhập mới chỉ được số dương.');
    if (new Set(lines.map(l => l.category_id)).size !== lines.length) return fail('Một chủng loại chỉ nên xuất hiện 1 dòng trong phiếu.');
    const btn = dialog.querySelector('#pSave'); btn.disabled = true; btn.textContent = 'Đang lưu…';
    const base = {
      p_loai: loai, p_ngay: dialog.querySelector('#pNgay').value || todayStr(), p_warehouse: dialog.querySelector('#pKho').value,
      p_ly_do: dialog.querySelector('#pLyDo')?.value ?? null, p_ghi_chu: dialog.querySelector('#pGhiChu').value.trim() || null, p_lines: lines,
    };
    let error;
    if (isIn) {
      const soCT = dialog.querySelector('#pSoCT').value.trim() || null, giao = dialog.querySelector('#pNguoiGiao').value.trim() || null;
      ({ error } = await supabase.rpc('stock_adjust', { ...base, p_supplier: supplier, p_so_chung_tu: soCT, p_nguoi_giao: giao }));
      if (error && /Could not find the function|schema cache/i.test(error.message)) {
        // Chưa chạy SQL mới: vẫn lưu được, ghi nơi xuất vào ghi chú
        const ten = suppliers.find(x => x.id === supplier)?.name ?? '';
        const note = [`Nơi xuất: ${ten}`, soCT && `Số phiếu: ${soCT}`, giao && `Người giao: ${giao}`, base.p_ghi_chu].filter(Boolean).join(' · ');
        ({ error } = await supabase.rpc('stock_adjust', { ...base, p_ghi_chu: note }));
      }
    } else {
      ({ error } = await supabase.rpc('stock_adjust', base));
    }
    if (error) {
      btn.disabled = false; btn.textContent = `Lập phiếu ${cfg.label.toLowerCase()}`;
      return fail('Lỗi: ' + error.message + (/stock_adjust|function|does not exist/i.test(error.message) ? ' (Cần chạy file SQL so-bien-dong-kho trước.)' : ''));
    }
    closeModal();
    await onDone?.();
  });
}

// Lịch sử các phiếu: ai lập, lúc nào, thay đổi gì.
export async function openLichSuModal(categories, warehouses) {
  const dialog = openModal({ title: 'Lịch sử phiếu kho', bodyHtml: '<div class="loading">Đang tải…</div>', footerHtml: '', wide: true });
  const q = (cols) => supabase.from('stock_adjustments').select(cols).order('created_at', { ascending: false }).limit(200);
  const base = 'id, loai, ngay, warehouse_id, ly_do, ghi_chu, created_by_name, created_at, stock_adjustment_lines(category_id, delta)';
  let { data, error } = await q(base + ', so_chung_tu, nguoi_giao, supplier:suppliers(name)');
  if (error) ({ data, error } = await q(base)); // chưa chạy SQL nhà cung cấp
  const body = dialog.querySelector('.modal-body') ?? dialog;
  if (error) { body.innerHTML = `<div class="error-box">${esc(error.message)}${/relation|does not exist/i.test(error.message) ? ' — cần chạy file SQL so-bien-dong-kho.' : ''}</div>`; return; }
  const cat = (id) => categories.find(c => c.id === id)?.name ?? '?';
  const wh = (id) => warehouses.find(w => w.id === id)?.name ?? '';
  const when = (t) => new Date(t).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric' });
  const rows = (data ?? []).map(a => `<tr>
    <td style="white-space:nowrap;">${fmtDate(a.ngay)}</td>
    <td><b>${LOAI[a.loai]?.label ?? a.loai}</b>${a.ly_do ? `<div style="font-size:.76rem;color:var(--ink-soft);">${esc(a.ly_do)}</div>` : ''}${a.supplier?.name ? `<div style="font-size:.76rem;color:var(--ink-soft);">Từ: ${esc(a.supplier.name)}${a.so_chung_tu ? ` · ${esc(a.so_chung_tu)}` : ''}${a.nguoi_giao ? ` · giao: ${esc(a.nguoi_giao)}` : ''}</div>` : ''}</td>
    <td>${(a.stock_adjustment_lines ?? []).map(l => `<div>${esc(cat(l.category_id))}: <b style="color:${l.delta < 0 ? 'var(--red)' : '#1E8449'};">${sgn(Number(l.delta))}</b></div>`).join('')}${a.ghi_chu ? `<div style="font-size:.78rem;color:var(--ink-soft);">${esc(a.ghi_chu)}</div>` : ''}</td>
    <td class="hide-sm">${esc(wh(a.warehouse_id))}</td>
    <td><b>${esc(a.created_by_name ?? '?')}</b><div style="font-size:.74rem;color:var(--ink-soft);">${when(a.created_at)}</div></td></tr>`).join('');
  body.innerHTML = `<table><thead><tr><th>Ngày</th><th>Loại</th><th>Chi tiết</th><th class="hide-sm">Kho</th><th>Người lập</th></tr></thead>
    <tbody>${rows || '<tr><td colspan="5" class="empty-state">Chưa có phiếu nào</td></tr>'}</tbody></table>`;
}

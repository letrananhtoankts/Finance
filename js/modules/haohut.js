// js/modules/haohut.js
import { supabase } from '../core/config.js';
import { fmtVND, fmtDate, esc } from '../core/utils.js';
import { enhanceSelect } from '../core/searchSelect.js';
import { openModal, closeModal } from '../core/modal.js';

export async function render(container, profile, isStale = () => false, opts = {}) {
  container.innerHTML = `
    <div class="page-head">
      <div><h1>Hao hụt</h1><div class="sub">Bill theo đợt, độc lập với bill thuê định kỳ — Sale tự quyết % thương lượng</div></div>
      <button class="btn" id="btnNew">+ Lập đợt hao hụt mới</button>
    </div>
    <div class="panel" id="newForm" style="display:none; margin-bottom:18px;">
      <div class="panel-body">
        <div class="form-row">
          <div><label>Dự án</label><select id="fProject"></select></div>
          <div><label>% còn lại mặc định (điền sẵn cho các dòng — sửa riêng từng dòng được)</label><input type="number" id="fPct" value="80" min="0" max="100"></div>
          <div><label>Ghi chú</label><input type="text" id="fNote" placeholder="VD: Hư hỏng một phần, thương lượng theo thực tế"></div>
        </div>
        <label>Chủng loại hư hỏng</label>
        <div style="overflow-x:auto;"><table id="fTable" style="margin:6px 0 8px;min-width:760px;">
          <thead><tr><th style="width:34px;">STT</th><th>Chủng loại</th><th style="width:60px;">ĐVT</th><th class="num" style="width:90px;">Số lượng</th><th class="num" style="width:120px;">Giá trị hao hụt (đ/ĐVT)</th><th class="num" style="width:80px;">% còn lại</th><th class="num" style="width:130px;">Thành tiền</th><th style="width:56px;"></th></tr></thead>
          <tbody id="fRows"></tbody>
          <tfoot id="fTotals"></tfoot>
        </table></div>
        <button class="btn secondary small" id="fAddRow" type="button">+ Thêm chủng loại</button>
        <div style="margin-top:14px;"><button class="btn" id="fSubmit">Lập đợt</button></div>
      </div>
    </div>
    <div id="list" class="loading">Đang tải...</div>
  `;

  // Hỏi song song thay vì nối tiếp — giảm thời gian tải ban đầu
  const [{ data: c }, { data: p }] = await Promise.all([
    supabase.from('categories').select('*').order('group_id').order('sort_order'),
    supabase.from('projects').select('*').eq('status', 'active').order('name'),
  ]);
  if (isStale()) return;
  const categories = c ?? [], projects = p ?? [];

  container.querySelector('#fProject').innerHTML = projects.map(p => `<option value="${p.id}">${esc(p.name)}</option>`).join('');
  if (opts.projectId) container.querySelector('#fProject').value = opts.projectId;
  if (opts.projectId) container.querySelector('#fProject').closest('div').style.display = 'none';
  else enhanceSelect(container.querySelector('#fProject'), { placeholder: 'Gõ số hoặc tên dự án…' });

  const catName = (id) => categories.find(c => c.id === id)?.name ?? '(?)';
  const catUnit = (id) => categories.find(c => c.id === id)?.unit ?? '';
  const projName = (id) => projects.find(p => p.id === id)?.name ?? '(?)';
  const statusLabel = (s) => s === 'dong_y' ? 'Đồng ý' : s === 'tranh_chap' ? 'Tranh chấp' : 'Chờ phản hồi';
  const statusBadgeClass = (s) => s === 'dong_y' ? 'chinh' : s === 'tranh_chap' ? 'tre' : 'tam';

  let statements = [];
  let linesBy = {};
  let legacyMode = false;
  const linesOf = (h) => linesBy[h.id]?.length ? linesBy[h.id] : (h.category_id ? [{ category_id: h.category_id, qty: h.qty, ref_price: h.ref_price, negotiated_pct: h.negotiated_pct, amount: h.amount }] : []);
  const catSummary = (h) => { const ls = linesOf(h); return ls.length <= 1 ? (ls[0] ? catName(ls[0].category_id) : '—') : `${ls.length} chủng loại`; };

  async function loadList() {
    let q = supabase.from('hao_hut_statements').select('*').order('created_at', { ascending: false });
    if (opts.projectId) q = q.eq('project_id', opts.projectId);
    const { data, error } = await q;
    if (isStale()) return;
    const list = container.querySelector('#list');
    if (error) { list.innerHTML = `<div class="error-box">${error.message}</div>`; return; }
    statements = data ?? [];
    const lr = await supabase.from('hao_hut_lines').select('*');
    linesBy = {};
    (lr.data ?? []).forEach(l => { (linesBy[l.statement_id] ??= []).push(l); });
    legacyMode = !!lr.error;   // chưa chạy file SQL hao hụt nhiều dòng

    const rows = statements.map(h => `<tr data-open-hh="${h.id}" style="cursor:pointer;">
      <td><b class="cell-link">${esc(projName(h.project_id))}</b></td>
      <td>Đợt ${h.dot_number}</td>
      <td>${esc(catSummary(h))}</td>
      <td class="num">${fmtVND(h.total)}</td>
      <td><span class="badge ${statusBadgeClass(h.customer_response_status)}">${statusLabel(h.customer_response_status)}</span></td>
      <td>${h.cong_no_status.replace('_', ' ')}</td>
    </tr>`).join('');

    list.innerHTML = `
      <div class="panel"><div class="panel-body" style="padding:0">
        <table>
          <thead><tr><th>Dự án</th><th>Đợt</th><th>Chủng loại</th><th class="num">Tổng tiền</th><th>Phản hồi KH</th><th>Công nợ</th></tr></thead>
          <tbody>${rows || '<tr><td colspan="6" class="empty-state">Chưa có đợt hao hụt nào</td></tr>'}</tbody>
        </table>
      </div></div>`;

    list.querySelectorAll('[data-open-hh]').forEach(tr => {
      tr.addEventListener('click', () => openDetailModal(statements.find(s => s.id === tr.dataset.openHh)));
    });
  }

  const CAN_EDIT = ['admin', 'kho', 'ke_toan'].includes(profile.role);
  const effDate = (h) => h.ngay_hieu_luc || String(h.created_at).slice(0, 10);
  const todayStr = () => new Date().toISOString().slice(0, 10);

  function openDetailModal(h) {
    const ls = linesOf(h);
    const daDuyet = h.customer_response_status === 'dong_y';
    const bodyHtml = `
      <table>
        <thead><tr><th>Chủng loại</th><th class="num">SL</th><th class="num">Giá trị hao hụt</th><th class="num">% còn lại</th><th class="num">Thành tiền</th></tr></thead>
        <tbody>${ls.map(l => `<tr><td>${esc(catName(l.category_id))}</td><td class="num">${l.qty} ${esc(catUnit(l.category_id))}</td><td class="num">${fmtVND(l.ref_price)}</td><td class="num">${l.negotiated_pct}%</td><td class="num">${fmtVND(l.amount)}</td></tr>`).join('')}</tbody>
        <tfoot>
          <tr><td colspan="4">Cộng tiền hàng</td><td class="num">${fmtVND(h.amount)}</td></tr>
          <tr><td colspan="4">VAT (${h.vat_rate}%) trên tổng</td><td class="num">${fmtVND(h.vat_amount)}</td></tr>
          <tr style="font-weight:600;"><td colspan="4">Tổng thanh toán</td><td class="num">${fmtVND(h.total)}</td></tr>
        </tfoot>
      </table>
      ${h.note ? `<div class="note-box">Ghi chú: ${esc(h.note)}</div>` : ''}
      <div style="font-size:.82rem; color:var(--ink-soft); margin-top:12px; line-height:1.8;">
        Hạn phản hồi: ${fmtDate(h.response_deadline)}<br>
        Phản hồi khách hàng: <span class="badge ${statusBadgeClass(h.customer_response_status)}">${statusLabel(h.customer_response_status)}</span><br>
        ${daDuyet ? `Đã trừ số lượng của dự án từ: <b>${fmtDate(effDate(h))}</b> (không tính tiền thuê phần hàng này từ ngày đó)<br>` : ''}
        Công nợ: ${h.cong_no_status.replace('_', ' ')}
      </div>
    `;
    const locked = h.cong_no_status !== 'chua_thu' || !!h.paid_at;
    // Sale: chỉ sửa phiếu + đánh dấu Tranh chấp khi khách chưa đồng ý; duyệt trừ số lượng / hoàn lại là việc của Kho, Kế toán, Admin
    const saleFix = profile.role === 'sale' && h.customer_response_status !== 'dong_y';
    const footerHtml = saleFix ? `
      ${h.customer_response_status === 'cho_phan_hoi' ? '<button class="btn secondary" id="hhDispute">Tranh chấp</button>' : ''}
      ${locked ? '' : '<button class="btn secondary" id="hhEdit">Sửa phiếu</button>'}` : CAN_EDIT ? `
      ${h.customer_response_status !== 'dong_y' ? '<button class="btn" id="hhApprove">✔ Khách đồng ý — trừ số lượng</button>' : ''}
      ${h.customer_response_status === 'cho_phan_hoi' ? '<button class="btn secondary" id="hhDispute">Tranh chấp</button>' : ''}
      ${h.customer_response_status !== 'cho_phan_hoi' ? '<button class="btn secondary" id="hhReset">Hoàn về chờ phản hồi</button>' : ''}
      ${locked ? '' : '<button class="btn secondary" id="hhEdit">Sửa phiếu</button>'}` : '';
    openModal({
      title: `${esc(projName(h.project_id))} — Đợt ${h.dot_number}`, bodyHtml, footerHtml,
      onMount: (root) => {
        const q = (id) => root.querySelector(id);
        q('#hhEdit')?.addEventListener('click', () => openEditModal(h));
        q('#hhApprove')?.addEventListener('click', () => openApproveModal(h));
        q('#hhDispute')?.addEventListener('click', () => setResponse(h, 'tranh_chap', null));
        q('#hhReset')?.addEventListener('click', () => {
          if (!confirm(daDuyet ? 'Hoàn về "Chờ phản hồi"? Số lượng đã trừ của dự án sẽ được cộng lại.' : 'Hoàn về "Chờ phản hồi"?')) return;
          setResponse(h, 'cho_phan_hoi', null);
        });
      },
    });
  }

  async function setResponse(h, status, ngay) {
    const { error } = await supabase.rpc('phan_hoi_hao_hut', { p_id: h.id, p_status: status, p_ngay: ngay });
    if (error) { alert('Lỗi cập nhật: ' + (/function .* does not exist|schema cache/i.test(error.message) ? 'cần chạy file SQL "2026-12-26_hao-hut-sua-duyet.sql" trước.' : error.message)); return; }
    closeModal(); await loadList();
  }

  // Khách đồng ý = duyệt: trừ số lượng dự án từ ngày hiệu lực (như phiếu dự án trả về, không tính tiền thuê)
  function openApproveModal(h) {
    const ls = linesOf(h);
    const bodyHtml = `
      <p style="margin:0 0 10px;">Khách đồng ý đợt này → <b>trừ số lượng đang thuê của dự án</b> như một phiếu dự án trả về Trường Thịnh (không cộng vào kho, không có phí vận chuyển). Từ ngày dưới đây dự án không bị tính tiền thuê phần hàng này.</p>
      <table><thead><tr><th>Chủng loại</th><th class="num">Trừ SL</th></tr></thead>
        <tbody>${ls.map(l => `<tr><td>${esc(catName(l.category_id))}</td><td class="num">${l.qty} ${esc(catUnit(l.category_id))}</td></tr>`).join('')}</tbody></table>
      <div class="form-row" style="margin-top:12px;"><div><label>Trừ số lượng từ ngày</label><input type="date" id="hhNgay" value="${h.ngay_hieu_luc || todayStr()}"></div></div>`;
    openModal({
      title: `Duyệt hao hụt — ${esc(projName(h.project_id))} Đợt ${h.dot_number}`, bodyHtml,
      footerHtml: '<button class="btn secondary" id="hhBack">Quay lại</button><button class="btn" id="hhOk">Xác nhận đồng ý</button>',
      onMount: (root) => {
        root.querySelector('#hhBack').addEventListener('click', () => openDetailModal(h));
        root.querySelector('#hhOk').addEventListener('click', async (ev) => {
          const ngay = root.querySelector('#hhNgay').value;
          if (!ngay) { alert('Chọn ngày bắt đầu trừ số lượng.'); return; }
          ev.target.disabled = true;
          await setResponse(h, 'dong_y', ngay);
          ev.target.disabled = false;
        });
      },
    });
  }

  // Sửa phiếu hao hụt đã lập (số lượng, giá, % còn lại, chủng loại, ghi chú, ngày trừ) — số tiền và số lượng trừ tự cập nhật
  function openEditModal(h) {
    const ls = linesOf(h);
    const bodyHtml = `
      <div class="form-row">
        <div><label>Trừ số lượng từ ngày (khi khách đồng ý)</label><input type="date" id="eNgay" value="${effDate(h)}"></div>
        <div><label>Ghi chú</label><input type="text" id="eNote" value="${esc(h.note || '')}"></div>
      </div>
      <div style="overflow-x:auto;"><table id="eTable" style="margin:6px 0 8px;min-width:760px;">
        <thead><tr><th style="width:34px;">STT</th><th>Chủng loại</th><th style="width:60px;">ĐVT</th><th class="num" style="width:90px;">Số lượng</th><th class="num" style="width:120px;">Giá trị hao hụt (đ)</th><th class="num" style="width:90px;">% còn lại</th><th class="num" style="width:120px;">Thành tiền</th><th style="width:60px;"></th></tr></thead>
        <tbody id="eRows"></tbody><tfoot id="eTotals"></tfoot>
      </table></div>
      <button class="btn secondary small" id="eAdd" type="button">+ Thêm chủng loại</button>
      ${h.customer_response_status === 'dong_y' ? '<div class="note-box" style="margin-top:10px;">Phiếu đã được khách đồng ý — sửa số lượng ở đây thì số lượng đã trừ của dự án cũng đổi theo.</div>' : ''}`;
    openModal({
      title: `Sửa hao hụt — ${esc(projName(h.project_id))} Đợt ${h.dot_number}`, bodyHtml, wide: 'xl',
      footerHtml: '<button class="btn secondary" id="eCancel">Hủy</button><button class="btn" id="eSave">Lưu thay đổi</button>',
      onMount: (root) => {
        const rowsEl = root.querySelector('#eRows');
        const rows = () => Array.from(rowsEl.querySelectorAll('tr'));
        const recalcE = () => {
          let amount = 0;
          rows().forEach(tr => {
            const cat = categories.find(c => c.id === tr.querySelector('.f-cat').value);
            const money = (parseFloat(tr.querySelector('.f-qty').value) || 0) * (parseFloat(tr.querySelector('.f-price').value) || 0) * ((parseFloat(tr.querySelector('.f-pct').value) || 0) / 100);
            tr.querySelector('.f-unit').textContent = cat?.unit ?? '';
            tr.querySelector('.f-money').textContent = fmtVND(money);
            amount += money;
          });
          const vat = amount * (Number(h.vat_rate) || 10) / 100;
          root.querySelector('#eTotals').innerHTML = `
            <tr><td colspan="6" style="text-align:right;">Cộng tiền hàng</td><td class="num">${fmtVND(amount)}</td><td></td></tr>
            <tr><td colspan="6" style="text-align:right;">VAT ${h.vat_rate}% (trên tổng)</td><td class="num">${fmtVND(vat)}</td><td></td></tr>
            <tr style="font-weight:700;"><td colspan="6" style="text-align:right;">Tổng thanh toán</td><td class="num">${fmtVND(amount + vat)}</td><td></td></tr>`;
        };
        const addE = (l) => {
          const tr = document.createElement('tr');
          tr.innerHTML = `<td class="f-stt"></td>
            <td class="f-cat-td"><select class="f-cat">${categories.map(c => `<option value="${c.id}">${esc(c.name)}</option>`).join('')}</select></td>
            <td class="f-unit"></td>
            <td data-l="Số lượng"><input type="number" class="f-qty" min="1"></td>
            <td data-l="Giá trị hao hụt (đ)"><input type="number" class="f-price" min="0" step="1000" style="text-align:right;"></td>
            <td data-l="% còn lại"><input type="number" class="f-pct" min="0" max="100" style="text-align:right;"></td>
            <td class="num f-money" data-l="Thành tiền"></td>
            <td class="f-del-td"><button class="btn secondary small f-del" type="button">Xóa</button></td>`;
          rowsEl.appendChild(tr);
          tr.querySelector('.f-cat').value = l?.category_id ?? categories[0]?.id;
          enhanceSelect(tr.querySelector('.f-cat'), { placeholder: 'Gõ để lọc: vd "ringlock 1m"…' });
          tr.querySelector('.f-qty').value = l?.qty ?? 1;
          tr.querySelector('.f-price').value = l?.ref_price ?? (categories.find(c => c.id === tr.querySelector('.f-cat').value)?.ref_value ?? 0);
          tr.querySelector('.f-pct').value = l?.negotiated_pct ?? 80;
          tr.querySelectorAll('input').forEach(i => i.addEventListener('input', recalcE));
          tr.querySelector('.f-cat').addEventListener('change', recalcE);
          tr.querySelector('.f-del').addEventListener('click', () => { if (rows().length > 1) { tr.remove(); renumberE(); recalcE(); } });
          renumberE(); recalcE();
        };
        const renumberE = () => rows().forEach((tr, i) => { tr.querySelector('.f-stt').textContent = i + 1; });
        ls.forEach(addE);
        root.querySelector('#eAdd').addEventListener('click', () => addE(null));
        root.querySelector('#eCancel').addEventListener('click', () => openDetailModal(h));
        root.querySelector('#eSave').addEventListener('click', async (ev) => {
          const lines = rows().map(tr => ({
            category_id: tr.querySelector('.f-cat').value,
            qty: parseFloat(tr.querySelector('.f-qty').value) || 0,
            ref_price: parseFloat(tr.querySelector('.f-price').value) || 0,
            negotiated_pct: parseFloat(tr.querySelector('.f-pct').value),
          })).filter(l => l.qty > 0);
          if (!lines.length) { alert('Cần ít nhất 1 chủng loại có số lượng.'); return; }
          const bad = lines.find(l => !(l.ref_price > 0) || !(l.negotiated_pct >= 0 && l.negotiated_pct <= 100));
          if (bad) { alert(`${catName(bad.category_id)}: nhập giá trị hao hụt lớn hơn 0 và % còn lại từ 0 đến 100.`); return; }
          if (new Set(lines.map(l => l.category_id)).size !== lines.length) { alert('Có chủng loại bị chọn trùng — gộp số lượng vào 1 dòng.'); return; }
          const ngay = root.querySelector('#eNgay').value || null;
          ev.target.disabled = true;
          const { error } = await supabase.rpc('sua_hao_hut', { p_id: h.id, p_lines: lines, p_note: root.querySelector('#eNote').value || null, p_ngay: ngay });
          ev.target.disabled = false;
          if (error) { alert('Lỗi lưu: ' + (/function .* does not exist|schema cache/i.test(error.message) ? 'cần chạy file SQL "2026-12-26_hao-hut-sua-duyet.sql" trước.' : error.message)); return; }
          closeModal(); await loadList();
        });
      },
    });
  }

  // ---- Form lập đợt: nhiều chủng loại, VAT tính trên tổng ----
  const VAT_RATE = 10;
  const fRows = () => Array.from(container.querySelectorAll('#fRows tr'));
  function recalc() {
    let amount = 0;
    fRows().forEach(tr => {
      const cat = categories.find(c => c.id === tr.querySelector('.f-cat').value);
      const qty = parseFloat(tr.querySelector('.f-qty').value) || 0;
      const price = parseFloat(tr.querySelector('.f-price').value) || 0;
      const pct = parseFloat(tr.querySelector('.f-pct').value) || 0;
      const money = qty * price * (pct / 100);
      tr.querySelector('.f-unit').textContent = cat?.unit ?? '';
      tr.querySelector('.f-money').textContent = fmtVND(money);
      amount += money;
    });
    const vat = amount * VAT_RATE / 100;
    container.querySelector('#fTotals').innerHTML = `
      <tr><td colspan="6" style="text-align:right;">Cộng tiền hàng</td><td class="num">${fmtVND(amount)}</td><td></td></tr>
      <tr><td colspan="6" style="text-align:right;">VAT ${VAT_RATE}% (trên tổng)</td><td class="num">${fmtVND(vat)}</td><td></td></tr>
      <tr style="font-weight:700;"><td colspan="6" style="text-align:right;">Tổng thanh toán</td><td class="num">${fmtVND(amount + vat)}</td><td></td></tr>`;
    return { amount, vat };
  }
  function addFormRow() {
    const tr = document.createElement('tr');
    tr.innerHTML = `<td class="f-stt"></td>
      <td class="f-cat-td"><select class="f-cat">${categories.map(c => `<option value="${c.id}">${esc(c.name)}</option>`).join('')}</select></td>
      <td class="f-unit"></td>
      <td data-l="Số lượng"><input type="number" class="f-qty" value="1" min="1"></td>
      <td data-l="Giá trị hao hụt (đ)"><input type="number" class="f-price" min="0" step="1000" style="text-align:right;"></td>
      <td data-l="% còn lại"><input type="number" class="f-pct" min="0" max="100" style="text-align:right;"></td>
      <td class="num f-money" data-l="Thành tiền"></td>
      <td class="f-del-td"><button class="btn secondary small f-del" type="button">Xóa</button></td>`;
    container.querySelector('#fRows').appendChild(tr);
    enhanceSelect(tr.querySelector('.f-cat'), { placeholder: 'Gõ để lọc: vd "ringlock 1m"…' });
    const priceOf = () => categories.find(c => c.id === tr.querySelector('.f-cat').value)?.ref_value ?? 0;
    tr.querySelector('.f-price').value = priceOf();                                   // gợi ý từ danh mục, sửa tay được (mỗi dự án một giá)
    tr.querySelector('.f-pct').value = container.querySelector('#fPct').value;        // % mặc định, sửa riêng từng dòng được
    tr.querySelector('.f-cat').addEventListener('change', () => { tr.querySelector('.f-price').value = priceOf(); recalc(); });
    tr.querySelector('.f-pct').addEventListener('input', () => { tr.querySelector('.f-pct').dataset.edited = '1'; recalc(); });
    tr.querySelector('.f-qty').addEventListener('input', recalc);
    tr.querySelector('.f-price').addEventListener('input', recalc);
    tr.querySelector('.f-del').addEventListener('click', () => { if (fRows().length > 1) { tr.remove(); renumber(); recalc(); } });
    renumber(); recalc();
  }
  const renumber = () => fRows().forEach((tr, i) => { tr.querySelector('.f-stt').textContent = i + 1; });
  container.querySelector('#fAddRow').addEventListener('click', addFormRow);
  container.querySelector('#fPct').addEventListener('input', () => {          // đổi % mặc định → cập nhật các dòng chưa sửa riêng
    fRows().forEach(tr => { const i = tr.querySelector('.f-pct'); if (!i.dataset.edited) i.value = container.querySelector('#fPct').value; });
    recalc();
  });
  addFormRow();

  container.querySelector('#btnNew').addEventListener('click', () => {
    const f = container.querySelector('#newForm');
    f.style.display = f.style.display === 'none' ? 'block' : 'none';
  });

  container.querySelector('#fSubmit').addEventListener('click', async () => {
    if (legacyMode) { alert('Cần chạy file SQL "2026-12-08_dieu-phoi-va-hao-hut-nhieu-dong.sql" trên Supabase trước.'); return; }
    const project_id = container.querySelector('#fProject').value;
    const note = container.querySelector('#fNote').value || null;
    const { amount, vat } = recalc();
    const lines = fRows().map(tr => {
      const category_id = tr.querySelector('.f-cat').value;
      const qty = parseFloat(tr.querySelector('.f-qty').value) || 0;
      const ref_price = parseFloat(tr.querySelector('.f-price').value) || 0;
      const negotiated_pct = parseFloat(tr.querySelector('.f-pct').value);
      return { category_id, qty, ref_price, negotiated_pct, amount: qty * ref_price * ((negotiated_pct || 0) / 100) };
    }).filter(l => l.qty > 0);
    const bad = lines.find(l => !(l.ref_price > 0) || !(l.negotiated_pct >= 0 && l.negotiated_pct <= 100));
    if (bad) { alert(`${catName(bad.category_id)}: nhập giá trị hao hụt lớn hơn 0 và % còn lại từ 0 đến 100.`); return; }
    if (!project_id) { alert('Chọn dự án.'); return; }
    if (lines.length === 0) { alert('Thêm ít nhất 1 chủng loại có số lượng.'); return; }
    if (new Set(lines.map(l => l.category_id)).size !== lines.length) { alert('Có chủng loại bị chọn trùng — gộp số lượng vào 1 dòng.'); return; }

    const { count } = await supabase.from('hao_hut_statements')
      .select('id', { count: 'exact', head: true }).eq('project_id', project_id);
    const deadline = new Date(); deadline.setDate(deadline.getDate() + 5);

    const { data: st, error } = await supabase.from('hao_hut_statements').insert({
      project_id, dot_number: (count ?? 0) + 1, amount,
      vat_rate: VAT_RATE, vat_amount: vat, total: amount + vat, note,
      response_deadline: deadline.toISOString().slice(0, 10),
      created_by: profile.id,
    }).select('id').single();
    if (error) { alert('Lỗi lập đợt hao hụt: ' + error.message); return; }
    const { error: le } = await supabase.from('hao_hut_lines').insert(lines.map(l => ({ ...l, statement_id: st.id })));
    if (le) { alert('Đợt đã tạo nhưng lỗi thêm dòng chủng loại: ' + le.message); }

    container.querySelector('#newForm').style.display = 'none';
    container.querySelector('#fRows').innerHTML = ''; addFormRow();
    loadList();
  });

  await loadList();
}

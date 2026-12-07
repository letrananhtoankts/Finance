// js/modules/haohut.js
import { supabase } from '../core/config.js';
import { fmtVND, fmtDate, esc } from '../core/utils.js';
import { enhanceSelect } from '../core/searchSelect.js';
import { openModal, closeModal } from '../core/modal.js';

export async function render(container, profile, isStale = () => false, opts = {}) {
  container.innerHTML = `
    <div class="page-head">
      <div><h1>Hao hụt</h1><div class="sub">Bảng kê theo đợt, độc lập với bảng kê thuê định kỳ — Sale tự quyết % thương lượng</div></div>
      <button class="btn" id="btnNew">+ Lập đợt hao hụt mới</button>
    </div>
    <div class="panel" id="newForm" style="display:none; margin-bottom:18px;">
      <div class="panel-body">
        <div class="form-row">
          <div><label>Dự án</label><select id="fProject"></select></div>
          <div><label>% thương lượng (trên đơn giá tham chiếu, áp cho cả đợt)</label><input type="number" id="fPct" value="80" min="0" max="100"></div>
          <div><label>Ghi chú</label><input type="text" id="fNote" placeholder="VD: Hư hỏng một phần, thương lượng theo thực tế"></div>
        </div>
        <label>Chủng loại hư hỏng</label>
        <table style="margin:6px 0 8px;">
          <thead><tr><th style="width:40px;">STT</th><th>Chủng loại</th><th style="width:70px;">ĐVT</th><th class="num" style="width:120px;">Số lượng</th><th class="num" style="width:150px;">Thành tiền</th><th style="width:60px;"></th></tr></thead>
          <tbody id="fRows"></tbody>
          <tfoot id="fTotals"></tfoot>
        </table>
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

  container.querySelector('#fProject').innerHTML = projects.map(p => `<option value="${p.id}">${p.name}</option>`).join('');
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

  function openDetailModal(h) {
    const ls = linesOf(h);
    const bodyHtml = `
      <table>
        <thead><tr><th>Chủng loại</th><th class="num">SL</th><th class="num">Đơn giá TC</th><th class="num">% TL</th><th class="num">Thành tiền</th></tr></thead>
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
        Công nợ: ${h.cong_no_status.replace('_', ' ')}
      </div>
    `;
    openModal({ title: `${projName(h.project_id)} — Đợt ${h.dot_number}`, bodyHtml, footerHtml: '' });
  }

  // ---- Form lập đợt: nhiều chủng loại, VAT tính trên tổng ----
  const VAT_RATE = 10;
  const fRows = () => Array.from(container.querySelectorAll('#fRows tr'));
  function recalc() {
    const pct = parseFloat(container.querySelector('#fPct').value) || 0;
    let amount = 0;
    fRows().forEach(tr => {
      const cat = categories.find(c => c.id === tr.querySelector('.f-cat').value);
      const qty = parseFloat(tr.querySelector('.f-qty').value) || 0;
      const money = qty * (cat?.ref_value ?? 0) * (pct / 100);
      tr.querySelector('.f-unit').textContent = cat?.unit ?? '';
      tr.querySelector('.f-money').textContent = fmtVND(money);
      amount += money;
    });
    const vat = amount * VAT_RATE / 100;
    container.querySelector('#fTotals').innerHTML = `
      <tr><td colspan="4" style="text-align:right;">Cộng tiền hàng</td><td class="num">${fmtVND(amount)}</td><td></td></tr>
      <tr><td colspan="4" style="text-align:right;">VAT ${VAT_RATE}% (trên tổng)</td><td class="num">${fmtVND(vat)}</td><td></td></tr>
      <tr style="font-weight:700;"><td colspan="4" style="text-align:right;">Tổng thanh toán</td><td class="num">${fmtVND(amount + vat)}</td><td></td></tr>`;
    return { pct, amount, vat };
  }
  function addFormRow() {
    const tr = document.createElement('tr');
    tr.innerHTML = `<td class="f-stt"></td>
      <td><select class="f-cat">${categories.map(c => `<option value="${c.id}">${esc(c.name)}</option>`).join('')}</select></td>
      <td class="f-unit"></td>
      <td><input type="number" class="f-qty" value="1" min="1"></td>
      <td class="num f-money"></td>
      <td><button class="btn secondary small f-del" type="button">Xóa</button></td>`;
    container.querySelector('#fRows').appendChild(tr);
    enhanceSelect(tr.querySelector('.f-cat'), { placeholder: 'Gõ để lọc: vd "ringlock 1m"…' });
    tr.querySelector('.f-cat').addEventListener('change', recalc);
    tr.querySelector('.f-qty').addEventListener('input', recalc);
    tr.querySelector('.f-del').addEventListener('click', () => { if (fRows().length > 1) { tr.remove(); renumber(); recalc(); } });
    renumber(); recalc();
  }
  const renumber = () => fRows().forEach((tr, i) => { tr.querySelector('.f-stt').textContent = i + 1; });
  container.querySelector('#fAddRow').addEventListener('click', addFormRow);
  container.querySelector('#fPct').addEventListener('input', recalc);
  addFormRow();

  container.querySelector('#btnNew').addEventListener('click', () => {
    const f = container.querySelector('#newForm');
    f.style.display = f.style.display === 'none' ? 'block' : 'none';
  });

  container.querySelector('#fSubmit').addEventListener('click', async () => {
    if (legacyMode) { alert('Cần chạy file SQL "2026-12-08_dieu-phoi-va-hao-hut-nhieu-dong.sql" trên Supabase trước.'); return; }
    const project_id = container.querySelector('#fProject').value;
    const note = container.querySelector('#fNote').value || null;
    const { pct, amount, vat } = recalc();
    const lines = fRows().map(tr => {
      const category_id = tr.querySelector('.f-cat').value;
      const qty = parseFloat(tr.querySelector('.f-qty').value) || 0;
      const ref_price = categories.find(c => c.id === category_id)?.ref_value ?? 0;
      return { category_id, qty, ref_price, negotiated_pct: pct, amount: qty * ref_price * (pct / 100) };
    }).filter(l => l.qty > 0);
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

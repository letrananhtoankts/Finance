// js/modules/hanggui.js — Tab "Hàng gửi" của MỘT dự án.
// Hàng gửi = hàng dự án trả về kho nhưng KHÔNG nhập kho sử dụng: hàng hư hỏng (chờ thanh lý) và
// hàng không phải của Trường Thịnh (chờ trả chủ). "Đã gửi" lấy từ phiếu chính thức dự án → kho;
// mỗi lần thanh lý / trả chủ ghi 1 dòng xử lý kèm ảnh/PDF (lưu R2 như phiếu giao nhận).
import { supabase } from '../core/config.js';
import { esc, fmtDate, todayStr } from '../core/utils.js';
import { openModal, closeModal } from '../core/modal.js';
import { putToWorker, viewAttachment } from '../core/attachments.js';

export const LOAI = {
  hu_hong: { title: 'Hàng hư hỏng', act: 'Thanh lý', done: 'Đã thanh lý', col: 'qty_thanh_ly' },
  ngoai: { title: 'Không phải của Trường Thịnh', act: 'Trả chủ', done: 'Đã trả chủ', col: 'qty_tra_lai' },
};
const fmtQty = (n) => Number(n).toLocaleString('vi-VN');

// Trả về { rows: [{project_id, category_id, loai, gui, xl, con}], events, cats, projects }
// projectId = null → tất cả dự án (cho màn Kho tạm của kho).
export async function loadHangGui(projectId) {
  let qn = supabase.from('transfer_notes')
    .select('from_location_id, transfer_note_items(category_id, qty_thanh_ly, qty_tra_lai)')
    .eq('from_location_type', 'du_an').eq('to_location_type', 'kho').eq('status', 'chinh_thuc');
  let qe = supabase.from('hang_gui_xu_ly').select('*, hang_gui_files(id, ten, r2_key)').order('ngay', { ascending: false }).order('created_at', { ascending: false });
  if (projectId) { qn = qn.eq('from_location_id', projectId); qe = qe.eq('project_id', projectId); }
  const [{ data: notes, error: e1 }, { data: events, error: e2 }, { data: cats }, { data: projects }] = await Promise.all([
    qn, qe,
    supabase.from('categories').select('id, name, unit, group_id, sort_order'),
    supabase.from('projects').select('id, name'),
  ]);
  if (e1 || e2) throw (e1 || e2);
  const map = new Map();
  const get = (p, c, l) => {
    const k = `${p}|${c}|${l}`;
    if (!map.has(k)) map.set(k, { project_id: p, category_id: c, loai: l, gui: 0, xl: 0, con: 0 });
    return map.get(k);
  };
  (notes ?? []).forEach(n => (n.transfer_note_items ?? []).forEach(it => {
    Object.keys(LOAI).forEach(l => { const q = Number(it[LOAI[l].col]) || 0; if (q) get(n.from_location_id, it.category_id, l).gui += q; });
  }));
  (events ?? []).forEach(e => { get(e.project_id, e.category_id, e.loai).xl += Number(e.so_luong); });
  const rows = [...map.values()].map(r => ({ ...r, con: r.gui - r.xl }));
  return { rows, events: events ?? [], cats: cats ?? [], projects: projects ?? [] };
}

export async function render(container, profile, isStale = () => false, opts = {}) {
  const pid = opts.projectId;
  container.innerHTML = '<div class="loading">Đang tải...</div>';
  let data;
  try { data = await loadHangGui(pid); }
  catch (err) {
    container.innerHTML = `<div class="error-box">Lỗi tải hàng gửi: ${esc(err.message)}${/hang_gui_xu_ly/.test(err.message) ? ' — chạy SQL 2026-12-17_hang-gui.sql trước.' : ''}</div>`;
    return;
  }
  if (isStale()) return;
  const canAct = ['admin', 'sale'].includes(profile.role);
  const catOf = new Map(data.cats.map(c => [c.id, c]));
  const rerender = () => render(container, profile, isStale, opts);

  const tot = (l) => data.rows.filter(r => r.loai === l).reduce((s, r) => ({ gui: s.gui + r.gui, xl: s.xl + r.xl, con: s.con + r.con }), { gui: 0, xl: 0, con: 0 });
  const block = (l) => {
    const L = LOAI[l], t = tot(l);
    const rs = data.rows.filter(r => r.loai === l && (r.gui || r.xl))
      .sort((a, b) => (catOf.get(a.category_id)?.name ?? '').localeCompare(catOf.get(b.category_id)?.name ?? '', 'vi'));
    return `<div class="panel" style="margin-bottom:12px;">
      <div class="panel-head"><h3 style="margin:0;font-size:.95rem;">${L.title}</h3>
        <span style="font-size:.82rem;color:var(--ink-soft);">Còn ${fmtQty(t.con)} · Đã gửi ${fmtQty(t.gui)} · ${L.done} ${fmtQty(t.xl)}</span></div>
      <div class="panel-body" style="padding:0;"><table>
        <thead><tr><th>Chủng loại</th><th class="num">Đã gửi</th><th class="num">${L.done}</th><th class="num">Còn</th>${canAct ? '<th></th>' : ''}</tr></thead>
        <tbody>${rs.map(r => `<tr><td>${esc(catOf.get(r.category_id)?.name ?? '?')}</td>
          <td class="num">${fmtQty(r.gui)}</td><td class="num">${fmtQty(r.xl)}</td>
          <td class="num"><b style="${r.con < 0 ? 'color:var(--red-dark);' : ''}">${fmtQty(r.con)}</b></td>
          ${canAct ? `<td>${r.con > 0 ? `<button class="btn secondary small" data-act="${l}|${r.category_id}">${L.act}</button>` : ''}</td>` : ''}</tr>`).join('')
          || `<tr><td colspan="${canAct ? 5 : 4}" class="empty-state">Chưa có hàng gửi</td></tr>`}</tbody></table></div></div>`;
  };

  const hist = data.events.map(e => `<tr>
      <td>${fmtDate(e.ngay)}</td><td>${LOAI[e.loai].act}</td><td>${esc(catOf.get(e.category_id)?.name ?? '?')}</td>
      <td class="num">${fmtQty(e.so_luong)}</td><td class="hide-sm">${esc(e.ghi_chu ?? '')}</td>
      <td>${(e.hang_gui_files ?? []).map(f => `<a href="#" data-view="${esc(f.r2_key)}" title="${esc(f.ten)}">📎</a>`).join(' ')}</td>
      ${canAct ? `<td><button class="btn secondary small" data-del="${e.id}">Xóa</button></td>` : ''}</tr>`).join('');

  container.innerHTML = `
    ${block('hu_hong')}${block('ngoai')}
    <div class="panel"><div class="panel-head"><h3 style="margin:0;font-size:.95rem;">Lịch sử xử lý</h3></div>
      <div class="panel-body" style="padding:0;"><table>
        <thead><tr><th>Ngày</th><th>Việc</th><th>Chủng loại</th><th class="num">SL</th><th class="hide-sm">Ghi chú</th><th>Ảnh</th>${canAct ? '<th></th>' : ''}</tr></thead>
        <tbody>${hist || `<tr><td colspan="${canAct ? 7 : 6}" class="empty-state">Chưa xử lý lần nào</td></tr>`}</tbody></table></div></div>`;

  container.querySelectorAll('[data-view]').forEach(a => a.addEventListener('click', ev => { ev.preventDefault(); viewAttachment(a.dataset.view); }));
  container.querySelectorAll('[data-del]').forEach(b => b.addEventListener('click', async () => {
    if (!confirm('Xóa lần xử lý này? Số lượng sẽ trả về "Còn".')) return;
    const ev = data.events.find(x => x.id === b.dataset.del);
    const { error } = await supabase.from('hang_gui_xu_ly').delete().eq('id', b.dataset.del);
    if (error) { alert('Lỗi: ' + error.message); return; }
    (ev?.hang_gui_files ?? []).forEach(f => import('../core/attachments.js').then(m => m.deleteFromWorker(f.r2_key)));
    rerender();
  }));
  container.querySelectorAll('[data-act]').forEach(b => b.addEventListener('click', () => {
    const [l, cat] = b.dataset.act.split('|');
    const row = data.rows.find(r => r.loai === l && r.category_id === cat);
    openXuLy({ l, row, cat: catOf.get(cat), pid, profile, onDone: rerender });
  }));
}

function openXuLy({ l, row, cat, pid, profile, onDone }) {
  const L = LOAI[l];
  openModal({
    title: `${L.act} — ${esc(cat?.name ?? '')}`,
    bodyHtml: `
      <div style="margin-bottom:12px;"><label style="display:block;font-size:.84rem;font-weight:500;color:var(--ink-soft);margin-bottom:4px;">Số lượng (còn ${fmtQty(row.con)} ${esc(cat?.unit ?? '')})</label><input type="number" id="hgQty" style="width:100%;" min="0" max="${row.con}" value="${row.con}"></div>
      <div style="margin-bottom:12px;"><label style="display:block;font-size:.84rem;font-weight:500;color:var(--ink-soft);margin-bottom:4px;">Ngày ${L.act.toLowerCase()}</label><input type="date" id="hgNgay" style="width:100%;" value="${todayStr()}"></div>
      <div style="margin-bottom:12px;"><label style="display:block;font-size:.84rem;font-weight:500;color:var(--ink-soft);margin-bottom:4px;">Ghi chú</label><input type="text" id="hgNote" style="width:100%;" placeholder="${l === 'ngoai' ? 'Trả cho ai, biên bản...' : 'Đơn vị thu mua phế liệu, biên bản...'}"></div>
      <div style="margin-bottom:12px;"><label style="display:block;font-size:.84rem;font-weight:500;color:var(--ink-soft);margin-bottom:4px;">Ảnh / PDF đính kèm</label><input type="file" id="hgFiles" style="width:100%;" multiple accept="image/*,application/pdf"></div>
      <div id="hgErr" class="error-box" style="display:none;"></div>`,
    footerHtml: `<button class="btn secondary" id="hgCancel">Hủy</button><button class="btn" id="hgSave">Lưu ${L.act.toLowerCase()}</button>`,
    onMount: (dlg) => {
      dlg.querySelector('#hgCancel').addEventListener('click', closeModal);
      dlg.querySelector('#hgSave').addEventListener('click', async (ev) => {
        const err = (m) => { const e = dlg.querySelector('#hgErr'); e.textContent = m; e.style.display = 'block'; };
        const qty = parseFloat(dlg.querySelector('#hgQty').value) || 0;
        if (qty <= 0 || qty > row.con) return err(`Số lượng phải từ 1 đến ${row.con}.`);
        const btn = ev.currentTarget; btn.disabled = true; btn.textContent = 'Đang lưu...';
        try {
          const { data: x, error } = await supabase.from('hang_gui_xu_ly').insert({
            project_id: pid, category_id: row.category_id, loai: l, so_luong: qty,
            ngay: dlg.querySelector('#hgNgay').value || todayStr(), ghi_chu: dlg.querySelector('#hgNote').value.trim() || null,
            created_by: profile.id, created_by_name: profile.full_name ?? profile.email ?? null,
          }).select('id').single();
          if (error) throw error;
          for (const f of Array.from(dlg.querySelector('#hgFiles').files)) {
            const key = `hang-gui/${x.id}/${Date.now()}-${f.name.replace(/[^\w.\-]/g, '_')}`;
            await putToWorker(key, f);
            const { error: fe } = await supabase.from('hang_gui_files').insert({ xu_ly_id: x.id, ten: f.name, r2_key: key, mime: f.type, size_bytes: f.size, uploaded_by: profile.id });
            if (fe) throw fe;
          }
          closeModal(); onDone();
        } catch (e) { btn.disabled = false; btn.textContent = `Lưu ${L.act.toLowerCase()}`; err('Lỗi: ' + e.message); }
      });
    },
  });
}

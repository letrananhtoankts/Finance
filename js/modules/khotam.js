// js/modules/khotam.js — Kho tạm (hàng gửi) của TẤT CẢ dự án, nằm trong màn Kho.
// Hiện số còn theo dự án + chủng loại (cộng dồn mọi phiếu trả về); Kho / Điều phối / Sale / Admin xuất trả ngay tại đây
// (Thanh lý, Trả lại dự án cho hàng hư hỏng; Trả chủ cho hàng không phải của TT) — cùng chức năng với tab "Hàng gửi" của dự án.
import { esc, fmtDate } from '../core/utils.js';
import { loadHangGui, LOAI, ACT_LABEL, actOf, CAN_ACT, openXuLy } from './hanggui.js';

const fmtQty = (n) => Number(n).toLocaleString('vi-VN');
const TAG = { hu_hong: ['Hư hỏng', 'var(--red-dark)'], ngoai: ['Không phải của TT', 'var(--amber-dark, #9a6700)'] };

export async function render(container, profile, isStale = () => false) {
  container.innerHTML = '<div class="loading">Đang tải...</div>';
  let d;
  try { d = await loadHangGui(null); }
  catch (err) { container.innerHTML = `<div class="error-box">Lỗi tải kho tạm: ${esc(err.message)}${/hang_gui_xu_ly/.test(err.message) ? ' — chạy SQL 2026-12-17_hang-gui.sql trước.' : ''}</div>`; return; }
  if (isStale()) return;
  const cat = new Map(d.cats.map(c => [c.id, c])), pj = new Map(d.projects.map(p => [p.id, p]));
  const canAct = CAN_ACT.includes(profile.role);
  const sum = (rows, l) => rows.filter(r => r.loai === l).reduce((s, r) => s + r.con, 0);
  const pname = (id) => pj.get(id)?.name ?? '?';
  const rerender = () => render(container, profile, isStale);

  const live = d.rows.filter(r => r.con > 0)
    .sort((a, b) => pname(a.project_id).localeCompare(pname(b.project_id), 'vi') || (cat.get(a.category_id)?.name ?? '').localeCompare(cat.get(b.category_id)?.name ?? '', 'vi'));
  const projs = [...new Set(live.map(r => r.project_id))].sort((a, b) => pname(a).localeCompare(pname(b), 'vi'));

  // tổng hợp theo chủng loại
  const byCat = new Map();
  d.rows.forEach(r => { if (!byCat.has(r.category_id)) byCat.set(r.category_id, { hu_hong: 0, ngoai: 0 }); byCat.get(r.category_id)[r.loai] += r.con; });
  const catRows = [...byCat.entries()].filter(([, v]) => v.hu_hong || v.ngoai)
    .sort((a, b) => (cat.get(a[0])?.name ?? '').localeCompare(cat.get(b[0])?.name ?? '', 'vi'));

  const recent = d.events.slice(0, 30);

  container.innerHTML = `
    <div class="page-head"><div><h1>Kho tạm (hàng gửi)</h1><div class="sub">Hàng dự án trả về nhưng chưa xử lý — xuất trả trực tiếp tại đây</div></div>
      <a class="btn secondary small" href="#/taisan" style="text-decoration:none;">← Tài sản</a></div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:12px;">
      <div class="panel" style="padding:12px;"><div style="font-size:.78rem;color:var(--ink-soft);">Hàng hư hỏng (chờ thanh lý / trả lại dự án)</div><div style="font-size:1.4rem;font-weight:700;">${fmtQty(sum(d.rows, 'hu_hong'))}</div></div>
      <div class="panel" style="padding:12px;"><div style="font-size:.78rem;color:var(--ink-soft);">Không phải của TT (chờ trả chủ)</div><div style="font-size:1.4rem;font-weight:700;">${fmtQty(sum(d.rows, 'ngoai'))}</div></div>
    </div>

    <div class="panel" style="margin-bottom:12px;">
      <div class="panel-head" style="flex-wrap:wrap;gap:8px;"><h3 style="margin:0;font-size:.95rem;">Tồn kho tạm theo dự án</h3>
        <span style="display:flex;gap:6px;flex-wrap:wrap;">
          <select id="ktProj" style="width:auto;max-width:220px;"><option value="">Tất cả dự án</option>${projs.map(id => `<option value="${id}">${esc(pname(id))}</option>`).join('')}</select>
          <select id="ktLoai" style="width:auto;"><option value="">Cả 2 loại</option><option value="hu_hong">Hàng hư hỏng</option><option value="ngoai">Không phải của TT</option></select>
        </span></div>
      <div class="panel-body" style="padding:0;"><table>
        <thead><tr><th>Dự án</th><th>Chủng loại</th><th class="num">Còn</th>${canAct ? '<th></th>' : ''}</tr></thead>
        <tbody id="ktBody"></tbody>
        <tfoot id="ktFoot"></tfoot>
      </table></div></div>

    <div class="panel" style="margin-bottom:12px;">
      <div class="panel-head"><h3 style="margin:0;font-size:.95rem;">Tổng hợp theo chủng loại</h3></div>
      <div class="panel-body" style="padding:0;"><table>
        <thead><tr><th>Chủng loại</th><th class="num">Hư hỏng</th><th class="num">Không phải của TT</th></tr></thead>
        <tbody>${catRows.map(([k, v]) => `<tr><td>${esc(cat.get(k)?.name ?? '?')}</td><td class="num">${fmtQty(v.hu_hong)}</td><td class="num">${fmtQty(v.ngoai)}</td></tr>`).join('')
          || '<tr><td colspan="3" class="empty-state">Kho tạm đang trống</td></tr>'}</tbody>
      </table></div></div>

    <div class="panel">
      <div class="panel-head"><h3 style="margin:0;font-size:.95rem;">Lịch sử xuất trả gần đây</h3></div>
      <div class="panel-body" style="padding:0;"><table>
        <thead><tr><th>Ngày</th><th>Dự án</th><th>Việc</th><th>Chủng loại</th><th class="num">SL</th><th class="hide-sm">Người ghi</th></tr></thead>
        <tbody>${recent.map(e => `<tr><td>${fmtDate(e.ngay)}</td><td>${esc(pname(e.project_id))}</td><td>${ACT_LABEL[actOf(e)]}</td><td>${esc(cat.get(e.category_id)?.name ?? '?')}</td><td class="num">${fmtQty(e.so_luong)}</td><td class="hide-sm">${esc(e.created_by_name ?? '')}</td></tr>`).join('')
          || '<tr><td colspan="6" class="empty-state">Chưa xuất trả lần nào</td></tr>'}</tbody>
      </table></div></div>`;

  function paintRows() {
    const fp = container.querySelector('#ktProj').value, fl = container.querySelector('#ktLoai').value;
    const rs = live.filter(r => (!fp || r.project_id === fp) && (!fl || r.loai === fl));
    container.querySelector('#ktBody').innerHTML = rs.map((r, i) => {
      const L = LOAI[r.loai], [tag, col] = TAG[r.loai], c = cat.get(r.category_id);
      return `<tr><td>${esc(pname(r.project_id))}</td>
        <td>${esc(c?.name ?? '?')}<div style="font-size:.74rem;color:${col};">${tag}</div></td>
        <td class="num"><b>${fmtQty(r.con)}</b></td>
        ${canAct ? `<td style="white-space:nowrap;text-align:right;">${L.acts.map(a => `<button class="btn secondary small" data-i="${i}" data-hd="${a.k}">${a.label}</button>`).join(' ')}</td>` : ''}</tr>`;
    }).join('') || `<tr><td colspan="${canAct ? 4 : 3}" class="empty-state">Kho tạm đang trống</td></tr>`;
    container.querySelector('#ktFoot').innerHTML = `<tr><td colspan="2"><b>Tổng đang hiển thị</b></td><td class="num"><b>${fmtQty(rs.reduce((s, r) => s + r.con, 0))}</b></td>${canAct ? '<td></td>' : ''}</tr>`;
    container.querySelectorAll('#ktBody [data-hd]').forEach(b => b.addEventListener('click', () => {
      const r = rs[+b.dataset.i];
      openXuLy({ l: r.loai, hd: b.dataset.hd, row: r, cat: cat.get(r.category_id), pid: r.project_id, profile, onDone: rerender });
    }));
  }
  container.querySelector('#ktProj').addEventListener('change', paintRows);
  container.querySelector('#ktLoai').addEventListener('change', paintRows);
  paintRows();
}

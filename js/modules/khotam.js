// js/modules/khotam.js — Kho tạm (hàng gửi): CHỈ XEM, để kho theo dõi / đối chiếu tổng.
// Việc thanh lý / trả chủ do Sale ghi trong tab "Hàng gửi" của từng dự án.
import { esc } from '../core/utils.js';
import { loadHangGui, LOAI } from './hanggui.js';

const fmtQty = (n) => Number(n).toLocaleString('vi-VN');

export async function render(container, profile, isStale = () => false) {
  container.innerHTML = '<div class="loading">Đang tải...</div>';
  let d;
  try { d = await loadHangGui(null); }
  catch (err) { container.innerHTML = `<div class="error-box">Lỗi tải kho tạm: ${esc(err.message)}${/hang_gui_xu_ly/.test(err.message) ? ' — chạy SQL 2026-12-17_hang-gui.sql trước.' : ''}</div>`; return; }
  if (isStale()) return;
  const cat = new Map(d.cats.map(c => [c.id, c])), pj = new Map(d.projects.map(p => [p.id, p]));
  const sum = (rows, l) => rows.filter(r => r.loai === l).reduce((s, r) => s + r.con, 0);
  const group = (key) => {
    const m = new Map();
    d.rows.forEach(r => {
      const k = r[key]; if (!m.has(k)) m.set(k, { hu_hong: 0, ngoai: 0 });
      m.get(k)[r.loai] += r.con;
    });
    return [...m.entries()].filter(([, v]) => v.hu_hong || v.ngoai);
  };
  const table = (title, entries, nameOf) => `<div class="panel" style="margin-bottom:12px;">
    <div class="panel-head"><h3 style="margin:0;font-size:.95rem;">${title}</h3></div>
    <div class="panel-body" style="padding:0;"><table>
      <thead><tr><th>${title.includes('dự án') ? 'Dự án' : 'Chủng loại'}</th><th class="num">${LOAI.hu_hong.title}</th><th class="num">Không phải của TT</th></tr></thead>
      <tbody>${entries.sort((a, b) => nameOf(a[0]).localeCompare(nameOf(b[0]), 'vi')).map(([k, v]) => `<tr><td>${esc(nameOf(k))}</td><td class="num">${fmtQty(v.hu_hong)}</td><td class="num">${fmtQty(v.ngoai)}</td></tr>`).join('')
        || '<tr><td colspan="3" class="empty-state">Kho tạm đang trống</td></tr>'}</tbody>
      <tfoot><tr><td><b>Tổng</b></td><td class="num"><b>${fmtQty(sum(d.rows, 'hu_hong'))}</b></td><td class="num"><b>${fmtQty(sum(d.rows, 'ngoai'))}</b></td></tr></tfoot>
    </table></div></div>`;
  container.innerHTML = `
    <div class="page-head"><div><h1>Kho tạm (hàng gửi)</h1><div class="sub">Hàng dự án trả về nhưng chưa xử lý — chỉ xem</div></div>
      <a class="btn secondary small" href="#/taisan" style="text-decoration:none;">← Tài sản</a></div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:12px;">
      <div class="panel" style="padding:12px;"><div style="font-size:.78rem;color:var(--ink-soft);">Hàng hư hỏng chờ thanh lý</div><div style="font-size:1.4rem;font-weight:700;">${fmtQty(sum(d.rows, 'hu_hong'))}</div></div>
      <div class="panel" style="padding:12px;"><div style="font-size:.78rem;color:var(--ink-soft);">Không phải của TT chờ trả chủ</div><div style="font-size:1.4rem;font-weight:700;">${fmtQty(sum(d.rows, 'ngoai'))}</div></div>
    </div>
    ${table('Tổng hợp theo dự án', group('project_id'), k => pj.get(k)?.name ?? '?')}
    ${table('Tổng hợp theo chủng loại', group('category_id'), k => cat.get(k)?.name ?? '?')}`;
}

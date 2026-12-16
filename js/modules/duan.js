// js/modules/duan.js
// "Dự án của tôi": 1 nơi duy nhất để làm việc theo dự án.
//   #/duan                 -> "Cần xử lý" + danh sách dự án (Sale chỉ thấy dự án mình phụ trách nhờ RLS)
//   #/duan?p=<id>&tab=...  -> trang 1 dự án với các tab Đơn hàng | Giao nhận | Bill | Hao hụt.
// Chọn dự án MỘT lần; các tab dùng lại module cũ (truyền opts.projectId) nên không phải chọn lại.
import { supabase } from '../core/config.js';
import { esc, fmtDate } from '../core/utils.js';
import { projectLevels } from './donhang.js';

const TABS = [
  { key: 'donhang', label: 'Đơn hàng' },
  { key: 'giaonhan', label: 'Giao nhận' },
  { key: 'bangke', label: 'Bill', roles: ['admin', 'ke_toan', 'sale', 'bgd', 'dieu_phoi', 'kho'] },
  { key: 'haohut', label: 'Hao hụt' },
  { key: 'hoso', label: 'Hồ sơ' },
  { key: 'giaduan', label: 'Giá' },
];

const LV = {
  red: ['Vượt đơn', '#C0392B', '#FBEAE8'],
  orange: ['Sắp hết đơn', '#D35400', '#FDEBD9'],
  amber: ['Gần hết đơn', '#B7791F', '#FBF1D6'],
  noorder: ['Chưa lập đơn', '#6C3483', '#F1E7F6'],
  green: ['An toàn', '#1E8449', '#E4F3E9'],
  none: ['Chưa cấp hàng', '#6B7280', '#F2F3F4'],
};
const chip = (lv, text) => `<span style="display:inline-block;white-space:nowrap;padding:2px 9px;border-radius:10px;font-size:.74rem;font-weight:600;color:${LV[lv][1]};background:${LV[lv][2]};">${text ?? LV[lv][0]}</span>`;
const strip = (t) => String(t ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd');

function params() {
  const q = window.location.hash.split('?')[1] ?? '';
  const sp = new URLSearchParams(q);
  return { p: sp.get('p'), tab: sp.get('tab') || 'donhang' };
}
const goto = (p, tab) => { window.location.hash = '#/duan' + (p ? `?p=${p}${tab ? '&tab=' + tab : ''}` : ''); };

const sev = { red: 0, orange: 1, amber: 2, noorder: 3 };
let cache = { t: 0, val: null };

// Tính toàn bộ số liệu "Cần xử lý" (có nhớ tạm 60 giây để menu/tab không phải tính lại mỗi lần chuyển trang).
let inflight = null;
export async function getOverview(force = false) {
  // force = muốn số liệu mới, nhưng kết quả vừa tính trong 10 giây thì dùng lại (tránh tính trùng khi menu + trang cùng gọi).
  const maxAge = force ? 10000 : 60000;
  if (cache.val && Date.now() - cache.t < maxAge) return cache.val;
  if (!inflight) inflight = computeOverview().finally(() => { inflight = null; });
  return inflight;
}
async function computeOverview() {
  const [{ data: c }, { data: p }] = await Promise.all([
    supabase.from('categories').select('*'),
    supabase.from('projects').select('*, partners(name)').eq('status', 'active').order('name'),
  ]);
  const categories = c ?? [], projects = p ?? [];
  if (projects.length === 0) return (cache = { t: Date.now(), val: { projects, byId: new Map(), info: new Map(), todo: [] } }).val;
  const today = new Date().toISOString().slice(0, 10);
  const [lv, notesR, hhR] = await Promise.all([
    projectLevels(projects, categories),
    supabase.from('transfer_notes').select('id, ngay_ky, project_id, to_location_type, to_location_id, from_location_type, from_location_id').eq('status', 'tam').limit(2000),
    supabase.from('hao_hut_statements').select('project_id, response_deadline').eq('customer_response_status', 'cho_phan_hoi'),
  ]);

  const byId = new Map(projects.map(x => [x.id, x]));
  const info = new Map(projects.map(x => [x.id, { lv: 'none', cho: 0, oldest: null, hh: 0, hhLate: 0 }]));
  (lv.rows ?? []).forEach(r => { const i = info.get(r.pj.id); if (i) i.lv = r.lv; });
  (notesR.data ?? []).forEach(n => {
    const pids = [n.to_location_type === 'du_an' ? n.to_location_id : null, n.from_location_type === 'du_an' ? n.from_location_id : null, n.project_id].filter(Boolean);
    const target = pids.find(id => info.has(id));
    if (!target) return;
    const i = info.get(target); i.cho++;
    if (!i.oldest || n.ngay_ky < i.oldest) i.oldest = n.ngay_ky;
  });
  (hhR.data ?? []).forEach(h => {
    const i = info.get(h.project_id); if (!i) return;
    i.hh++; if (h.response_deadline && h.response_deadline < today) i.hhLate++;
  });

  // ---- Cần xử lý ----
  const todo = [];
  const noOrder = [];
  info.forEach((i, id) => {
    const name = byId.get(id).name;
    if (i.lv === 'red') todo.push({ s: 0, c: LV.red, text: `<b>${esc(name)}</b>: cấp vượt đơn hàng — cần đặt đơn bổ sung`, id, tab: 'donhang' });
    else if (i.lv === 'orange' || i.lv === 'amber') todo.push({ s: sev[i.lv] + 1, c: LV[i.lv], text: `<b>${esc(name)}</b>: ${LV[i.lv][0].toLowerCase()} — chuẩn bị đơn tiếp theo`, id, tab: 'donhang' });
    else if (i.lv === 'noorder') noOrder.push({ id, name });
    if (i.cho > 0) todo.push({ s: 2.5, c: LV.amber, text: `<b>${esc(name)}</b>: ${i.cho} phiếu chờ xác nhận (cũ nhất ${fmtDate(i.oldest)})`, id, tab: 'giaonhan' });
    if (i.hhLate > 0) todo.push({ s: 1.5, c: LV.red, text: `<b>${esc(name)}</b>: ${i.hhLate} đợt hao hụt quá hạn khách phản hồi`, id, tab: 'haohut' });
  });
  if (noOrder.length) {
    const names = noOrder.slice(0, 2).map(x => `<b>${esc(x.name)}</b>`).join(', ');
    todo.push({ s: 4, c: LV.noorder, id: noOrder[0].id, tab: 'donhang',
      text: noOrder.length === 1 ? `${names}: đã nhận hàng nhưng chưa lập đơn hàng`
        : `${noOrder.length} dự án đã nhận hàng nhưng chưa lập đơn hàng (${names}${noOrder.length > 2 ? '…' : ''}) — xem cột “Đơn hàng” bên dưới` });
  }
  todo.sort((a, b) => a.s - b.s);
  return (cache = { t: Date.now(), val: { projects, byId, info, todo } }).val;
}

export async function render(container, profile, isStale = () => false) {
  const { p: pid, tab } = params();
  if (pid) {
    const { data: pr } = await supabase.from('projects').select('*, partners(name)').eq('id', pid).limit(1);
    if (isStale()) return;
    return renderProject(container, profile, isStale, pr?.[0], tab);
  }

  container.innerHTML = `
    <div class="page-head"><div><h1>${profile.role === 'sale' ? 'Dự án của tôi' : 'Dự án'}</h1>
      <div class="sub">Chọn một dự án để làm việc: đơn hàng, giao nhận, bill, hao hụt</div></div></div>
    <div id="todo"></div>
    <div id="plist" class="loading">Đang tải...</div>`;

  const ov = await getOverview(true);
  if (isStale()) return;
  const { projects } = ov;
  if (projects.length === 0) {
    container.querySelector('#plist').className = '';
    container.querySelector('#plist').innerHTML = `<div class="note-box"><b>Bạn chưa được gán dự án hoặc khách hàng nào.</b> Liên hệ quản lý (Admin) để được gán, hoặc tự tạo dự án mới ở mục “Khách hàng &amp; dự án”.</div>`;
    return;
  }
  const { byId, info, todo } = ov;
  const todoEl = container.querySelector('#todo');
  if (todo.length) {
    todoEl.innerHTML = `
      <div class="panel todo-panel" style="margin-bottom:12px;">
        <div class="todo-bar" id="todoBar" role="button" tabindex="0">
          <span><b>Cần xử lý</b> <span class="todo-count">${todo.length}</span></span>
          <span class="todo-hint" id="todoHint">Bấm để xem ▾</span>
        </div>
        <div class="panel-body" id="todoList" style="padding:0;display:none;">
          ${todo.slice(0, 12).map(t => `<div data-go="${t.id}" data-tab="${t.tab}" style="cursor:pointer;display:flex;gap:10px;align-items:center;padding:7px 16px;border-top:1px solid var(--line);box-shadow:inset 4px 0 0 ${t.c[1]};">
            <span style="font-size:.88rem;">${t.text}</span></div>`).join('')}
          ${todo.length > 12 ? `<div style="padding:6px 16px;font-size:.82rem;color:var(--ink-soft);border-top:1px solid var(--line);">… và ${todo.length - 12} việc khác — xem trong từng dự án</div>` : ''}
        </div></div>`;
    const bar = todoEl.querySelector('#todoBar'), list = todoEl.querySelector('#todoList'), hint = todoEl.querySelector('#todoHint');
    const toggle = () => { const open = list.style.display === 'none'; list.style.display = open ? '' : 'none'; hint.textContent = open ? 'Thu gọn ▴' : 'Bấm để xem ▾'; };
    bar.addEventListener('click', toggle);
    bar.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(); } });
  } else {
    todoEl.innerHTML = `<div class="note-box" style="border-left-color:#1E8449;background:#E4F3E9;padding:6px 12px;margin-bottom:12px;">Không có việc nào cần xử lý gấp.</div>`;
  }

  // ---- Danh sách dự án ----
  const rows = [...info].map(([id, i]) => ({ pj: byId.get(id), ...i }))
    .sort((a, b) => (sev[a.lv] ?? 9) - (sev[b.lv] ?? 9) || (b.cho - a.cho) || a.pj.name.localeCompare(b.pj.name, 'vi'));
  const draw = (text) => {
    const tokens = strip(text).split(/\s+/).filter(Boolean);
    const shown = rows.filter(r => tokens.every(t => strip(r.pj.name + ' ' + (r.pj.code ?? '') + ' ' + (r.pj.partners?.name ?? '')).includes(t)));
    container.querySelector('#pbody').innerHTML = shown.map(r => `<tr data-go="${r.pj.id}" style="cursor:pointer;">
      <td style="box-shadow:inset 4px 0 0 ${r.lv === 'none' ? '#D5D9DF' : LV[r.lv][1]};"><b class="cell-link">${esc(r.pj.name)}</b></td>
      <td class="hide-sm cell-clip" title="${esc(r.pj.partners?.name ?? '')}">${esc(r.pj.partners?.name ?? '—')}</td>
      <td>${chip(r.lv)}</td>
      <td class="num">${r.cho ? `<b style="color:#B7791F;">${r.cho}</b>` : '—'}</td>
      <td class="num hide-sm">${r.hh ? `${r.hh}${r.hhLate ? ` <span style="color:#C0392B;">(${r.hhLate} quá hạn)</span>` : ''}` : '—'}</td></tr>`).join('')
      || '<tr><td colspan="5" class="empty-state">Không có dự án nào khớp</td></tr>';
    bindGo();
  };
  const bindGo = () => container.querySelectorAll('[data-go]').forEach(el => { el.onclick = () => goto(el.dataset.go, el.dataset.tab); });
  const pl = container.querySelector('#plist');
  pl.className = '';
  pl.innerHTML = `
    <div class="toolbar"><input type="text" id="psearch" placeholder="Gõ tên dự án hoặc khách hàng để tìm…" style="max-width:420px;width:100%;"></div>
    <div class="panel"><div class="panel-body" style="padding:0"><table>
      <thead><tr><th>Dự án</th><th class="hide-sm">Khách hàng</th><th>Đơn hàng</th><th class="num">Phiếu chờ</th><th class="num hide-sm">Hao hụt chờ KH</th></tr></thead>
      <tbody id="pbody"></tbody></table></div></div>`;
  draw('');
  container.querySelector('#psearch').addEventListener('input', (e) => draw(e.target.value));
  bindGo();
}

async function renderProject(container, profile, isStale, pj, tab) {
  if (!pj) {
    container.innerHTML = `<div class="error-box">Không tìm thấy dự án (hoặc bạn không được gán dự án này). <a href="#/duan">← Về danh sách</a></div>`;
    return;
  }
  const tabs = TABS.filter(t => !t.roles || t.roles.includes(profile.role));
  const active = tabs.some(t => t.key === tab) ? tab : 'donhang';
  container.innerHTML = `
    <div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:4px;">
      <a href="#/duan" class="btn secondary small" style="text-decoration:none;">← Dự án</a>
      ${pj.partner_id ? `<a href="#/doitac?c=${pj.partner_id}&tab=duan" class="btn secondary small" style="text-decoration:none;">Khách hàng: ${esc(pj.partners?.name ?? '')}</a>` : ''}
      <h1 style="margin:0;font-size:1.3rem;">${esc(pj.name)}</h1>
    </div>
    <div style="color:var(--ink-soft);font-size:.86rem;margin:0 0 12px 2px;">${[pj.vi_tri ? esc(pj.vi_tri) : '', pj.hop_dong_so ? 'HĐ ' + esc(pj.hop_dong_so) : '', pj.cong_no_ngay != null ? 'Công nợ ' + pj.cong_no_ngay + ' ngày' : ''].filter(Boolean).join(' · ')}</div>
    <div class="ws-tabs">${tabs.map(t => `<a href="#/duan?p=${pj.id}&tab=${t.key}" data-tab="${t.key}" class="${t.key === active ? 'active' : ''}">${t.label}<span class="tab-badge"></span></a>`).join('')}</div>
    <div id="wsBody" class="embedded"><div class="loading">Đang tải...</div></div>`;
  getOverview().then(ov => {
    if (isStale()) return;
    const i = ov.info.get(pj.id); if (!i) return;
    const counts = { donhang: ['red', 'orange', 'amber', 'noorder'].includes(i.lv) ? 1 : '', giaonhan: i.cho || '', haohut: i.hhLate || i.hh || '' };
    container.querySelectorAll('.ws-tabs a').forEach(a => {
      const v = counts[a.dataset.tab]; const b = a.querySelector('.tab-badge');
      if (b && v) { b.textContent = v; b.classList.add('on'); }
    });
  }).catch(() => {});
  const mod = await import(`./${active}.js`);
  if (isStale()) return;
  await mod.render(container.querySelector('#wsBody'), profile, isStale, { projectId: pj.id });
}

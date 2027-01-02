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
  { key: 'tonkho', label: 'Tồn kho' },
  { key: 'giaonhan', label: 'Giao nhận' },
  { key: 'hanggui', label: 'Hàng gửi' },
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
export const chip = (lv, text) => `<span style="display:inline-block;white-space:nowrap;padding:2px 9px;border-radius:10px;font-size:.74rem;font-weight:600;color:${LV[lv][1]};background:${LV[lv][2]};">${text ?? LV[lv][0]}</span>`;
const strip = (t) => String(t ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd');

function params() {
  const q = window.location.hash.split('?')[1] ?? '';
  const sp = new URLSearchParams(q);
  return { p: sp.get('p'), tab: sp.get('tab') || 'donhang' };
}
const goto = (p, tab) => { window.location.hash = '#/duan' + (p ? `?p=${p}${tab ? '&tab=' + tab : ''}` : ''); };

export const sev = { red: 0, orange: 1, amber: 2, noorder: 3 };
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
  const [lv, notesR, hhR, billR] = await Promise.all([
    projectLevels(projects, categories),
    supabase.from('transfer_notes').select('id, ngay_ky, project_id, to_location_type, to_location_id, from_location_type, from_location_id').eq('status', 'tam').limit(2000),
    supabase.from('hao_hut_statements').select('project_id, response_deadline').eq('customer_response_status', 'cho_phan_hoi'),
    supabase.from('billing_statements').select('project_id, status, created_at, issued_at, billing_periods(period_start, period_end)').neq('status', 'closed'),
  ]);

  const byId = new Map(projects.map(x => [x.id, x]));
  const info = new Map(projects.map(x => [x.id, { lv: 'none', cho: 0, oldest: null, hh: 0, hhLate: 0, bill: 0, billMax: 0, billRed: 0 }]));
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

  // Bill chưa chốt (nháp / chờ khách ký): nhắc sau 3 ngày, đỏ sau 5 ngày
  (billR.data ?? []).forEach(b => {
    const i = info.get(b.project_id); if (!i) return;
    const days = Math.floor((Date.now() - new Date(b.issued_at ?? b.created_at).getTime()) / 86400000);
    if (days >= 3) { i.bill++; i.billMax = Math.max(i.billMax, days); if (days >= 5) i.billRed++; i.billPer = b.billing_periods; i.billStatus = b.status; }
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
    if (i.bill > 0) todo.push({ s: i.billRed ? 1.2 : 2.2, c: i.billRed ? LV.red : LV.amber, id, tab: 'bangke',
      text: `<b>${esc(name)}</b>: bill ${i.billPer ? fmtDate(i.billPer.period_start) + ' → ' + fmtDate(i.billPer.period_end) : ''} ${i.billStatus === 'cho_ky' ? 'đã xuất, chưa có khách ký' : 'còn nháp, chưa chốt'} sau ${i.billMax} ngày — cần ký bill để chốt` });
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

export function mountTodo(todoEl, todo) {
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
    todoEl.querySelectorAll('[data-go]').forEach(el => { el.onclick = () => goto(el.dataset.go, el.dataset.tab); });
  } else {
    todoEl.innerHTML = `<div class="note-box" style="border-left-color:#1E8449;background:#E4F3E9;padding:6px 12px;margin-bottom:12px;">Không có việc nào cần xử lý gấp.</div>`;
  }
}

export async function render(container, profile, isStale = () => false) {
  const { p: pid, tab } = params();
  if (!pid) { window.location.hash = '#/doitac'; return; }   // danh sách dự án đã gộp vào "Khách hàng & dự án"
  const { data: pr } = await supabase.from('projects').select('*, partners(name)').eq('id', pid).limit(1);
  if (isStale()) return;
  return renderProject(container, profile, isStale, pr?.[0], tab);
}

async function renderProject(container, profile, isStale, pj, tab) {
  if (!pj) {
    container.innerHTML = `<div class="error-box">Không tìm thấy dự án (hoặc bạn không được gán dự án này). <a href="#/doitac">← Về danh sách</a></div>`;
    return;
  }
  const tabs = TABS.filter(t => !t.roles || t.roles.includes(profile.role));
  const active = tabs.some(t => t.key === tab) ? tab : 'donhang';
  container.innerHTML = `
    <div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:4px;">
      <a href="${pj.partner_id ? `#/doitac?c=${pj.partner_id}&tab=duan` : '#/doitac'}" class="btn secondary small" style="text-decoration:none;">← ${pj.partner_id ? esc(pj.partners?.name ?? 'Khách hàng') : 'Khách hàng'}</a>
      <h1 style="margin:0;font-size:1.3rem;">${esc(pj.name)}</h1>
    </div>
    <div style="color:var(--ink-soft);font-size:.86rem;margin:0 0 12px 2px;">${[pj.vi_tri ? esc(pj.vi_tri) : '', pj.hop_dong_so ? 'HĐ ' + esc(pj.hop_dong_so) : '', pj.cong_no_ngay != null ? 'Công nợ ' + pj.cong_no_ngay + ' ngày' : ''].filter(Boolean).join(' · ')}</div>
    <div class="ws-tabs">${tabs.map(t => `<a href="#/duan?p=${pj.id}&tab=${t.key}" data-tab="${t.key}" class="${t.key === active ? 'active' : ''}">${t.label}<span class="tab-badge"></span></a>`).join('')}</div>
    <div id="wsBody" class="embedded"><div class="loading">Đang tải...</div></div>`;
  getOverview().then(ov => {
    if (isStale()) return;
    const i = ov.info.get(pj.id); if (!i) return;
    const counts = { donhang: ['red', 'orange', 'amber', 'noorder'].includes(i.lv) ? 1 : '', giaonhan: i.cho || '', haohut: i.hhLate || i.hh || '', bangke: i.bill || '' };
    container.querySelectorAll('.ws-tabs a').forEach(a => {
      const v = counts[a.dataset.tab]; const b = a.querySelector('.tab-badge');
      if (b && v) { b.textContent = v; b.classList.add('on'); }
    });
  }).catch(() => {});
  const mod = await import(`./${active}.js`);
  if (isStale()) return;
  await mod.render(container.querySelector('#wsBody'), profile, isStale, { projectId: pj.id });
}

// js/core/shell.js
// Topbar + sidebar (nhóm mục) + hash routing. main.js chỉ cần gọi initShell(profile).
// Mỗi module trong js/modules/ export 1 hàm render(container, profile, isStale) duy nhất.
// Trên di động: sidebar ẩn sau nút 3 gạch (☰), cộng thêm 1 thanh 4 tab quan trọng
// nhất cố định ở đáy màn hình để bấm nhanh — giống app VELA Hồ Sơ TC.

import { initFitScroll } from './fitscroll.js';
import { esc } from './utils.js';
import { initDateInputs } from './dateInput.js';
import { roleLabel, signOut, changeOwnPassword, MIN_PASSWORD_LENGTH } from './auth.js';
import { openModal, closeModal } from './modal.js';
import { supabase } from './config.js';

// Biểu tượng nét mảnh, mỗi mục một hình riêng để nhận ra ngay (SVG, đổi màu theo chữ).
const ICON = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const ICONS = {
  dashboard: ICON('<rect x="3" y="3" width="7" height="9" rx="1"/><rect x="14" y="3" width="7" height="5" rx="1"/><rect x="14" y="12" width="7" height="9" rx="1"/><rect x="3" y="16" width="7" height="5" rx="1"/>'),
  taisan: ICON('<path d="M21 8l-9-5-9 5v8l9 5 9-5z"/><path d="M3 8l9 5 9-5M12 13v8"/>'),
  duan: ICON('<path d="M3 21h18M5 21V8l7-5 7 5v13"/><path d="M9 21v-6h6v6M9 11h.5M14.5 11h.5"/>'),
  doitac: ICON('<rect x="4" y="3" width="16" height="18" rx="1"/><path d="M9 8h2M13 8h2M9 12h2M13 12h2M10 21v-4h4v4"/>'),
  donhang: ICON('<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4h6v3H9zM9 12h6M9 16h4"/>'),
  giaonhan: ICON('<path d="M2 6h12v10H2zM14 9h4l3 3v4h-7"/><circle cx="7" cy="18" r="2"/><circle cx="17" cy="18" r="2"/>'),
  bangke: ICON('<path d="M6 3h9l4 4v14H6z"/><path d="M14 3v5h5M9 13h7M9 17h7"/>'),
  haohut: ICON('<path d="M12 3l10 18H2z"/><path d="M12 10v5M12 18v.5"/>'),
  kehoach: ICON('<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>'),
  danhmuc: ICON('<path d="M8 6h13M8 12h13M8 18h13M3 6h.5M3 12h.5M3 18h.5"/>'),
  huongdan: ICON('<path d="M4 5a2 2 0 012-2h13v16H6a2 2 0 00-2 2z"/><path d="M4 19V5M9 8h6M9 12h6"/>'),
  users: ICON('<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-3.5 3-6 6.5-6s6.5 2.5 6.5 6M16 4.5a3.5 3.5 0 010 7M18 14.5c2.2.6 3.5 2.6 3.5 5.5"/>'),
};

// Nhóm menu theo luồng làm việc: Dự án (khách hàng → đơn hàng → giao nhận → bill → hao hụt → kế hoạch),
// rồi Kho (tài sản), rồi Quản trị.
const ROUTE_GROUPS = [
  {
    label: 'Tổng quan',
    routes: [{ key: '', module: 'dashboard', label: 'Tổng quan', icon: ICONS.dashboard, quick: true, hideForRoles: ['sale'] }],
  },
  {
    label: 'Dự án',
    routes: [
      { key: 'doitac', module: 'doitac', label: 'Khách hàng & dự án', icon: ICONS.doitac, quick: true },
      { key: 'duan', module: 'duan', label: 'Dự án', icon: ICONS.duan, noNav: true }, // trang 1 dự án, vào từ Khách hàng & dự án
      { key: 'donhang', module: 'donhang', label: 'Đơn hàng', icon: ICONS.donhang, hideForRoles: ['sale'], noNav: true }, // chỉ vào qua tab Đơn hàng trong từng dự án
      { key: 'giaonhan', module: 'giaonhan', label: 'Giao nhận', icon: ICONS.giaonhan, quick: true },
      { key: 'bangke', module: 'bangke', label: 'Bill', icon: ICONS.bangke, noNav: true }, // chỉ vào qua tab Bill trong từng dự án
      { key: 'haohut', module: 'haohut', label: 'Hao hụt', icon: ICONS.haohut },
      { key: 'kehoach', module: 'kehoach', label: 'Kế hoạch', icon: ICONS.kehoach },
    ],
  },
  {
    label: 'Kho',
    routes: [{ key: 'taisan', module: 'taisan', label: 'Tài sản', icon: ICONS.taisan, quick: true },
      { key: 'khotam', module: 'khotam', label: 'Kho tạm', icon: ICONS.taisan, noNav: true }],
  },
  {
    label: 'Hỗ trợ',
    routes: [{ key: 'huongdan', module: 'huongdan', label: 'Hướng dẫn', icon: ICONS.huongdan }],
  },
  {
    label: 'Quản trị',
    routes: [
      { key: 'danhmuc', module: 'danhmuc', label: 'Danh mục', icon: ICONS.danhmuc, onlyRoles: ['admin', 'dieu_phoi'] },
      { key: 'users', module: 'users', label: 'Người dùng', icon: ICONS.users, onlyRoles: ['admin'] },
    ],
  },
];

let currentRole = null;

// Route nào bị ẩn với vai trò hiện tại (VD Sale không thấy Tổng quan).
function isHidden(r) {
  return !!(r.hideForRoles && r.hideForRoles.includes(currentRole)) || !!(r.onlyRoles && !r.onlyRoles.includes(currentRole));
}

function allRoutes() {
  return ROUTE_GROUPS.flatMap(g => g.routes).filter(r => !isHidden(r))
    .map(r => (r.labelSale && currentRole === 'sale') ? { ...r, label: r.labelSale } : r);
}

// Trang mở đầu của từng vai trò: Sale vào thẳng Giao nhận, các vai trò khác vào Tổng quan.
function homeKey() {
  return currentRole === 'sale' ? 'doitac' : '';
}

// Bỏ phần tham số sau dấu "?" (nếu có, VD "giaonhan?note=xxx") trước khi so khớp route —
// để link chia sẻ kèm tham số vẫn nhận đúng trang, không bị coi là route lạ.
function currentRouteKey() {
  const hash = window.location.hash.replace(/^#\/?/, '').split('?')[0];
  return allRoutes().some(r => r.key === hash) ? hash : homeKey();
}

function closeSidebar() {
  document.getElementById('sidebar')?.classList.remove('open');
  document.getElementById('sidebarBackdrop')?.classList.remove('open');
}

function renderTopbar(profile) {
  document.getElementById('topbar').innerHTML = `
    <button id="btnMobileMenu" class="mobile-menu-btn" aria-label="Menu">☰</button>
    <div class="brand"><span class="dot"></span><span class="name">TRƯỜNG THỊNH</span></div>
    <div class="user">
      <span>${esc(profile.full_name)}</span>
      <span class="role-chip">${roleLabel(profile.role)}</span>
      <button id="btnChangePw">Đổi mật khẩu</button>
      <button id="btnSignOut">Đăng xuất</button>
    </div>
  `;
  document.getElementById('btnSignOut').addEventListener('click', signOut);
  document.getElementById('btnChangePw').addEventListener('click', openChangePasswordModal);
  document.getElementById('btnMobileMenu').addEventListener('click', () => {
    document.getElementById('sidebar')?.classList.add('open');
    document.getElementById('sidebarBackdrop')?.classList.add('open');
  });
}

function openChangePasswordModal() {
  openModal({
    title: 'Đổi mật khẩu',
    bodyHtml: `
      <div class="field"><label>Mật khẩu hiện tại</label><input type="password" id="pwCurrent" autocomplete="current-password"></div>
      <div class="field"><label>Mật khẩu mới (tối thiểu ${MIN_PASSWORD_LENGTH} ký tự)</label><input type="password" id="pwNew" autocomplete="new-password"></div>
      <div class="field"><label>Nhập lại mật khẩu mới</label><input type="password" id="pwNew2" autocomplete="new-password"></div>
      <div id="pwMsg"></div>
    `,
    footerHtml: `<button class="btn secondary" id="pwCancel">Hủy</button><button class="btn" id="pwSave">Đổi mật khẩu</button>`,
    onMount: (dlg) => {
      const msg = dlg.querySelector('#pwMsg');
      const saveBtn = dlg.querySelector('#pwSave');
      dlg.querySelector('#pwCancel').addEventListener('click', closeModal);
      saveBtn.addEventListener('click', async () => {
        const cur = dlg.querySelector('#pwCurrent').value;
        const n1 = dlg.querySelector('#pwNew').value;
        const n2 = dlg.querySelector('#pwNew2').value;
        if (!cur || !n1) { msg.innerHTML = '<div class="error-box">Vui lòng nhập đầy đủ các ô.</div>'; return; }
        if (n1 !== n2) { msg.innerHTML = '<div class="error-box">Hai ô mật khẩu mới không khớp.</div>'; return; }
        saveBtn.disabled = true;
        msg.innerHTML = '';
        try {
          await changeOwnPassword(cur, n1);
          try { await supabase.rpc('clear_must_change_pw'); } catch (e) { /* bỏ qua */ }
          msg.innerHTML = '<div class="info-box">Đã đổi mật khẩu thành công.</div>';
          saveBtn.style.display = 'none';
          dlg.querySelector('#pwCancel').textContent = 'Đóng';
        } catch (err) {
          msg.innerHTML = `<div class="error-box">${err.message}</div>`;
          saveBtn.disabled = false;
        }
      });
    },
  });
}

function renderSidebar(profile, activeKey) {
  const groupsHtml = ROUTE_GROUPS
    .map(g => ({ ...g, routes: g.routes.filter(r => !isHidden(r) && !r.noNav) }))
    .filter(g => g.routes.length > 0)
    .map(g => `
      <div class="group-label">${g.label}</div>
      <nav class="nav">
        ${g.routes.map(r => `<a href="#/${r.key}" data-route="${r.key}" class="${r.key === activeKey ? 'active' : ''}">
          <span class="ico">${r.icon}</span>${r.label}
        </a>`).join('')}
      </nav>
    `).join('');

  document.getElementById('sidebar').innerHTML = groupsHtml;
  document.querySelectorAll('#sidebar .nav a').forEach(a => a.addEventListener('click', closeSidebar));
}

// Thanh 4 tab quan trọng nhất, cố định ở đáy màn hình — chỉ hiện trên di động (CSS lo phần ẩn/hiện).
function renderBottomNav(activeKey) {
  let bar = document.getElementById('bottomNav');
  if (!bar) {
    bar = document.createElement('div');
    bar.id = 'bottomNav';
    document.body.appendChild(bar);
  }
  const quickRoutes = allRoutes().filter(r => r.quick);
  bar.innerHTML = quickRoutes.map(r => `<a href="#/${r.key}" data-route="${r.key}" class="${r.key === activeKey ? 'active' : ''}">
    <span class="ico">${r.icon}</span><span>${r.label}</span>
  </a>`).join('');
}

function ensureSidebarBackdrop() {
  if (document.getElementById('sidebarBackdrop')) return;
  const backdrop = document.createElement('div');
  backdrop.id = 'sidebarBackdrop';
  backdrop.addEventListener('click', closeSidebar);
  document.body.appendChild(backdrop);
}

let renderToken = 0;

async function loadRoute(profile) {
  const myToken = ++renderToken;
  const isStale = () => myToken !== renderToken;

  const key = currentRouteKey();
  const route = allRoutes().find(r => r.key === key);
  const content = document.getElementById('content');
  content.innerHTML = '<div class="loading">Đang tải...</div>';

  document.querySelectorAll('.nav a').forEach(a => a.classList.toggle('active', a.dataset.route === (key === 'duan' ? 'doitac' : key)));
  document.querySelectorAll('#bottomNav a').forEach(a => a.classList.toggle('active', a.dataset.route === (key === 'duan' ? 'doitac' : key)));
  closeSidebar();

  try {
    const mod = await import(`../modules/${route.module}.js`);
    if (isStale()) return;
    await mod.render(content, profile, isStale);
  } catch (err) {
    if (isStale()) return;
    console.error(err);
    content.innerHTML = `<div class="error-box">Lỗi tải trang "${route.label}": ${err.message}</div>`;
  }
}

export function initShell(profile) {
  initDateInputs();
  currentRole = profile.role;
  document.body.dataset.role = profile.role;   // CSS ẩn nút ghi cho vai chỉ xem (Điều phối)
  ensureSidebarBackdrop();
  initFitScroll();
  renderTopbar(profile);
  renderSidebar(profile, currentRouteKey());
  renderBottomNav(currentRouteKey());
  // Nhớ trang đang xem: mở lại app / đăng nhập lại / link không có phần #... thì quay đúng trang cũ
  // (F5 thì trình duyệt tự giữ nguyên địa chỉ, mọi trang đều có địa chỉ riêng dạng #/duan?p=…&tab=…).
  try {
    const saved = localStorage.getItem('tt_last_hash');
    if (!window.location.hash.replace('#', '').replace('/', '') && saved && saved.startsWith('#/')) window.location.hash = saved;
  } catch (e) { /* trình duyệt chặn lưu trữ: bỏ qua */ }
  const rememberHash = () => { try { if (window.location.hash.startsWith('#/')) localStorage.setItem('tt_last_hash', window.location.hash); } catch (e) { /* bỏ qua */ } };
  window.addEventListener('hashchange', rememberHash);
  // Link cũ trỏ vào trang đã ẩn (VD #/ với Sale) -> đưa về trang mở đầu.
  const rawHash = window.location.hash.replace(/^#\/?/, '').split('?')[0];
  if (rawHash !== currentRouteKey() && !(rawHash === '' && currentRouteKey() === '')) {
    window.location.hash = '#/' + currentRouteKey();
  }
  window.addEventListener('hashchange', () => {
    loadRoute(profile);
    renderBottomNav(currentRouteKey());
    refreshBadge();
  });
  loadRoute(profile);
  if (profile.must_change_pw) openChangePasswordModal();   // vừa được admin đặt lại mật khẩu tạm
  rememberHash();
  refreshBadge();
}

// Số việc "Cần xử lý" hiện trên mục Dự án (thanh bên + thanh dưới điện thoại). Lỗi thì bỏ qua, không ảnh hưởng trang.
async function refreshDelBadge() {
  try {
    if (!allRoutes().some(r => r.key === 'giaonhan')) return;
    // Kho/Admin: phiếu bị xóa chưa nắm. Sale: phiếu Điều phối đã đổi chưa xem. (RLS tự giới hạn theo người dùng)
    const lim = new Date(Date.now() + 7 * 3600e3 - 3 * 86400e3).toISOString().slice(0, 10);
    const [a, b, c] = await Promise.all([
      supabase.from('transfer_note_deleted_log').select('id', { count: 'exact', head: true }).eq('kho_da_nam', false),
      supabase.from('thong_bao_dieu_phoi').select('id', { count: 'exact', head: true }).eq('da_xem', false),
      supabase.from('transfer_notes').select('id', { count: 'exact', head: true }).eq('status', 'tam').lt('ngay_ky', lim),   // phiếu tạm quá 3 ngày (mọi vai trò)
    ]);
    const count = (a.count ?? 0) + (b.count ?? 0) + (c.count ?? 0);
    document.querySelectorAll('[data-route="giaonhan"]').forEach(el => {
      let badge = el.querySelector('.nav-badge');
      if (!count) { badge?.remove(); return; }
      if (!badge) { badge = document.createElement('span'); badge.className = 'nav-badge'; (el.querySelector('.ico') ?? el).appendChild(badge); }
      badge.textContent = count > 99 ? '99+' : count;
    });
  } catch (e) { /* bỏ qua */ }
}
window.addEventListener('tt-refresh-badge', () => refreshDelBadge());

async function refreshBadge() {
  refreshDelBadge();
  try {
    if (!allRoutes().some(r => r.key === 'doitac')) return;
    const { getOverview } = await import('../modules/duan.js');
    const { todo } = await getOverview();
    document.querySelectorAll('[data-route="doitac"]').forEach(a => {
      let b = a.querySelector('.nav-badge');
      if (!todo.length) { b?.remove(); return; }
      if (!b) { b = document.createElement('span'); b.className = 'nav-badge'; (a.querySelector('.ico') ?? a).appendChild(b); }
      b.textContent = todo.length > 99 ? '99+' : todo.length;
    });
  } catch (e) { /* bỏ qua */ }
}

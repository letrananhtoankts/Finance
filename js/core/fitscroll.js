// Bảng dài (> ROW_MIN dòng) tự gói vào khung cao vừa một màn hình, cuộn bên trong, tiêu đề dính trên.
// Chạy trên toàn bộ trang trong #content, kể cả bảng được vẽ lại sau khi bấm lọc/tìm kiếm.
const ROW_MIN = 10;
let timer = null;

function rowCount(t) {
  return t.querySelectorAll(':scope > tbody > tr').length;
}

function wrapperFor(table) {
  const p = table.parentElement;
  if (p.classList.contains('fit-scroll')) return p;
  const onlyChild = p.children.length === 1 && !p.classList.contains('panel');
  if (onlyChild) { p.classList.add('fit-scroll'); return p; }
  const w = document.createElement('div');
  w.className = 'fit-scroll';
  p.insertBefore(w, table);
  w.appendChild(table);
  return w;
}

function size(w) {
  const phone = window.innerWidth <= 768;
  const top = w.getBoundingClientRect().top + window.scrollY;
  const room = window.innerHeight - top - (phone ? 64 : 20);
  w.style.maxHeight = Math.max(phone ? 220 : 320, room) + 'px';
}

function scan(root) {
  root.querySelectorAll('table').forEach(t => {
    if (t.closest('.modal-dialog, .no-fit')) return;
    if (t.parentElement?.classList.contains('fit-scroll')) { size(t.parentElement); return; }
    if (rowCount(t) <= (window.innerWidth <= 700 ? 5 : ROW_MIN)) return;
    size(wrapperFor(t));
  });
}

export function initFitScroll() {
  const content = document.getElementById('content');
  if (!content) return;
  const run = () => { timer = null; scan(content); };
  const schedule = () => { if (!timer) timer = setTimeout(run, 80); };
  new MutationObserver(schedule).observe(content, { childList: true, subtree: true });
  window.addEventListener('resize', schedule);
  schedule();
}

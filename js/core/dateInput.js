// Ô ngày luôn hiện dd/mm/yyyy, không phụ thuộc ngôn ngữ trình duyệt.
// Giữ nguyên <input type="date"> làm "ô thật" (ẩn): .value vẫn là yyyy-mm-dd nên mọi code cũ chạy y như cũ.
// Người dùng thấy ô chữ dd/mm/yyyy (tự thêm dấu /) + nút 📅 mở lịch.

const nativeDesc = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');

const toDmy = (iso) => (/^\d{4}-\d{2}-\d{2}$/.test(iso) ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : '');
function toIso(dmy) {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(dmy);
  if (!m) return null;
  const [, d, mo, y] = m;
  const dt = new Date(Number(y), Number(mo) - 1, Number(d));
  if (dt.getFullYear() !== Number(y) || dt.getMonth() !== Number(mo) - 1 || dt.getDate() !== Number(d)) return null;
  return `${y}-${mo}-${d}`;
}

function upgrade(el) {
  if (el.dataset.dmy) return;
  el.dataset.dmy = '1';

  const wrap = document.createElement('span');
  wrap.className = 'dmy-wrap';
  if (el.getAttribute('style')) wrap.setAttribute('style', el.getAttribute('style'));
  const txt = document.createElement('input');
  txt.type = 'text';
  txt.inputMode = 'numeric';
  txt.placeholder = 'dd/mm/yyyy';
  txt.maxLength = 10;
  txt.autocomplete = 'off';
  txt.className = el.className;
  txt.disabled = el.disabled;
  txt.readOnly = el.readOnly;
  txt.required = el.required;
  const btn = document.createElement('button');
  btn.type = 'button'; btn.className = 'dmy-pick'; btn.tabIndex = -1; btn.textContent = '📅'; btn.title = 'Chọn từ lịch';
  btn.disabled = el.disabled || el.readOnly;

  el.parentNode.insertBefore(wrap, el);
  wrap.append(txt, btn, el);
  el.removeAttribute('style');
  el.classList.add('dmy-real');
  el.tabIndex = -1;

  const setNative = (v) => nativeDesc.set.call(el, v);
  const show = () => { txt.value = toDmy(nativeDesc.get.call(el)); txt.classList.remove('dmy-bad'); };

  // code khác gán el.value = 'yyyy-mm-dd' -> cập nhật ô chữ
  Object.defineProperty(el, 'value', {
    get() { return nativeDesc.get.call(el); },
    set(v) { setNative(v); show(); },
    configurable: true,
  });

  const fire = () => { el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); };

  txt.addEventListener('input', () => {
    const digits = txt.value.replace(/\D/g, '').slice(0, 8);
    let f = digits;
    if (digits.length > 4) f = `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
    else if (digits.length > 2) f = `${digits.slice(0, 2)}/${digits.slice(2)}`;
    txt.value = f;
    const iso = toIso(f);
    const old = nativeDesc.get.call(el);
    if (iso) { txt.classList.remove('dmy-bad'); if (iso !== old) { setNative(iso); fire(); } }
    else { if (old) { setNative(''); fire(); } txt.classList.toggle('dmy-bad', f.length === 10); }
  });
  txt.addEventListener('blur', () => { if (txt.value && !toIso(txt.value)) txt.classList.add('dmy-bad'); });
  btn.addEventListener('click', () => { try { el.showPicker(); } catch { el.focus(); el.click(); } });
  el.addEventListener('change', (e) => { if (e.isTrusted) show(); });   // chọn từ lịch
  show();
}

function scan(root) {
  if (root.nodeType !== 1) return;
  if (root.matches?.('input[type="date"]')) upgrade(root);
  root.querySelectorAll?.('input[type="date"]').forEach(upgrade);
}

export function initDateInputs() {
  scan(document.body);
  new MutationObserver((muts) => muts.forEach(m => m.addedNodes.forEach(scan))).observe(document.body, { childList: true, subtree: true });
}

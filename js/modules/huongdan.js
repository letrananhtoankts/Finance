// js/modules/huongdan.js — Tab "Hướng dẫn": cách làm việc theo từng vị trí, quy trình, câu hỏi thường, bảng quyền.
// Nội dung nằm ở js/core/huongdanContent.js. Không đọc database.
import { esc } from '../core/utils.js';
import { ROLE_TABS, GUIDES, FAQ, MATRIX_COLS, MATRIX } from '../core/huongdanContent.js';

const strip = (t) => String(t ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd');
const plain = (h) => String(h ?? '').replace(/<[^>]+>/g, '');

const STYLE = `
<style>
.hd-wrap{max-width:980px;}
.hd-search{width:100%;font-size:1rem;padding:11px 14px;border-radius:8px;}
.hd-tabs{display:flex;gap:6px;flex-wrap:wrap;margin:14px 0 16px;}
.hd-tab{border:1px solid #CBD0D7;background:#fff;color:var(--ink);padding:7px 14px;border-radius:18px;font-size:.88rem;font-weight:600;}
.hd-tab.on{background:var(--red);border-color:var(--red);color:#fff;}
.hd-tab .me{font-size:.68rem;font-weight:600;margin-left:5px;opacity:.85;}
.hd-card{background:#fff;border:1px solid var(--line);border-radius:10px;margin-bottom:10px;overflow:hidden;}
.hd-card>summary{list-style:none;cursor:pointer;padding:13px 16px;display:flex;gap:12px;align-items:flex-start;}
.hd-card>summary::-webkit-details-marker{display:none;}
.hd-card>summary .no{flex:0 0 26px;height:26px;border-radius:50%;background:var(--red-tint);color:var(--red-dark);font-weight:700;font-size:.82rem;display:flex;align-items:center;justify-content:center;margin-top:1px;}
.hd-card>summary .tt{flex:1;min-width:0;}
.hd-card>summary .tt b{display:block;font-size:1rem;}
.hd-card>summary .tt span{display:block;color:var(--ink-soft);font-size:.86rem;margin-top:2px;}
.hd-card>summary::after{content:'▾';color:var(--ink-soft);margin-left:auto;transition:transform .15s;}
.hd-card[open]>summary::after{transform:rotate(180deg);}
.hd-card[open]>summary{border-bottom:1px solid var(--line);background:#FAFAFB;}
.hd-body{padding:12px 16px 16px;}
.hd-steps{margin:0;padding:0;list-style:none;counter-reset:s;}
.hd-steps li{counter-increment:s;position:relative;padding:7px 0 7px 34px;}
.hd-steps li::before{content:counter(s);position:absolute;left:0;top:7px;width:23px;height:23px;border-radius:50%;background:var(--navy);color:#fff;font-size:.78rem;font-weight:700;display:flex;align-items:center;justify-content:center;}
.hd-fig{margin:8px 0 6px;display:flex;flex-direction:column;gap:8px;}
.hd-fig img{width:100%;max-width:760px;border:1px solid var(--line);border-radius:8px;cursor:zoom-in;display:block;background:#fff;}
.hd-zoom{position:fixed;inset:0;background:rgba(15,20,28,.88);z-index:100000;display:flex;align-items:center;justify-content:center;padding:14px;cursor:zoom-out;}
.hd-zoom img{max-width:100%;max-height:100%;border-radius:8px;background:#fff;}
.hd-tip,.hd-warn{margin:10px 0 0;padding:9px 13px;border-radius:0 6px 6px 0;font-size:.9rem;}
.hd-tip{background:#EEF3FB;border-left:3px solid #3B6FC4;color:#1F4A8C;}
.hd-warn{background:var(--amber-tint);border-left:3px solid var(--amber);color:#5A4200;}
.hd-go{margin-top:12px;}
.hd-q{font-weight:600;}
.hd-grp{font-size:.78rem;font-weight:700;color:var(--ink-soft);text-transform:uppercase;letter-spacing:.04em;margin:18px 0 8px;}
.hd-mx{width:100%;border-collapse:collapse;font-size:.88rem;}
.hd-mx th,.hd-mx td{border-bottom:1px solid var(--line);padding:7px 9px;text-align:center;}
.hd-mx th:first-child,.hd-mx td:first-child{text-align:left;}
.hd-mx thead th{background:#F7F8FA;font-weight:700;position:sticky;top:0;}
.hd-empty{color:var(--ink-soft);padding:24px;text-align:center;}
mark.hd{background:#FFE9A8;padding:0 1px;border-radius:2px;}
@media (max-width:700px){.hd-mx th,.hd-mx td{padding:6px 5px;font-size:.78rem;}.hd-tab{padding:6px 11px;font-size:.82rem;}}
</style>`;

function params() {
  const sp = new URLSearchParams(window.location.hash.split('?')[1] ?? '');
  return { t: sp.get('t'), g: sp.get('g') };
}

export async function render(container, profile) {
  const mine = ROLE_TABS.some(t => t.key === profile.role) ? profile.role : 'batdau';
  const p = params();
  let tab = ROLE_TABS.some(t => t.key === p.t) ? p.t : mine;
  let q = '';

  container.innerHTML = `${STYLE}
    <div class="hd-wrap">
      <div class="page-head"><div><h1>Hướng dẫn sử dụng</h1>
        <div class="sub">Cách làm việc theo từng vị trí, các quy trình chính và câu hỏi thường gặp</div></div></div>
      <input type="search" id="hdQ" class="hd-search" placeholder="Gõ từ khóa: bill, hao hụt, phiếu tạm, ký nhận, giá…" autocomplete="off">
      <div class="hd-tabs" id="hdTabs"></div>
      <div id="hdBody"></div>
    </div>`;

  const tabsEl = container.querySelector('#hdTabs');
  const bodyEl = container.querySelector('#hdBody');

  const hi = (html) => {
    if (!q) return html;
    const words = strip(q).split(/\s+/).filter(w => w.length > 1);
    if (!words.length) return html;
    // Tô vàng từ khóa trong phần chữ (không đụng thẻ HTML).
    return html.replace(/(<[^>]+>)|([^<]+)/g, (m, tag, txt) => {
      if (tag) return tag;
      const s = strip(txt);
      const marks = [];
      words.forEach(w => { let i = -1; while ((i = s.indexOf(w, i + 1)) !== -1) { if (i === 0 || !/[a-z0-9]/.test(s[i - 1])) marks.push([i, i + w.length]); } });
      if (!marks.length) return txt;
      marks.sort((a, b) => a[0] - b[0]);
      const merged = [];
      marks.forEach(mk => { const l = merged[merged.length - 1]; if (l && mk[0] <= l[1]) l[1] = Math.max(l[1], mk[1]); else merged.push([...mk]); });
      let out = '', pos = 0;
      merged.forEach(([a, b]) => { out += txt.slice(pos, a) + '<mark class="hd">' + txt.slice(a, b) + '</mark>'; pos = b; });
      return out + txt.slice(pos);
    });
  };

  const guideCard = (g, idx, open) => `
    <details class="hd-card" id="g-${g.id}"${open ? ' open' : ''}>
      <summary><span class="no">${idx}</span><span class="tt"><b>${hi(g.title)}</b><span>${hi(g.sum ?? '')}</span></span></summary>
      <div class="hd-body">
        <ol class="hd-steps">${g.steps.map((s, i) => `<li>${hi(s)}${(g.img?.[i + 1] ?? []).length ? `<div class="hd-fig">${g.img[i + 1].map(f => `<img src="img/guide/${f}.jpg" loading="lazy" alt="Hình minh họa bước ${i + 1}" data-zoom="img/guide/${f}.jpg">`).join('')}</div>` : ''}</li>`).join('')}</ol>
        ${(g.tips ?? []).map(t => `<div class="hd-tip">💡 ${hi(t)}</div>`).join('')}
        ${(g.warn ?? []).map(t => `<div class="hd-warn">⚠ ${hi(t)}</div>`).join('')}
        ${g.go ? `<div class="hd-go"><a class="btn small secondary" href="${g.go.href}" style="text-decoration:none;display:inline-block;">${esc(g.go.label)} →</a></div>` : ''}
      </div>
    </details>`;

  const matches = (text) => {
    const words = strip(q).split(/\s+/).filter(Boolean);
    const s = strip(text);
    return words.every(w => { let i = -1; while ((i = s.indexOf(w, i + 1)) !== -1) { if (i === 0 || !/[a-z0-9]/.test(s[i - 1])) return true; } return false; });
  };

  function faqHtml(list) {
    if (!list.length) return '';
    const groups = [...new Set(list.map(f => f.g))];
    return groups.map(gr => `<div class="hd-grp">${esc(gr)}</div>` + list.filter(f => f.g === gr).map(f => `
      <details class="hd-card"${q ? ' open' : ''}>
        <summary><span class="no">?</span><span class="tt"><b class="hd-q">${hi(f.q)}</b></span></summary>
        <div class="hd-body">${hi(f.a)}</div>
      </details>`).join('')).join('');
  }

  function matrixHtml() {
    return `<div class="note-box" style="margin-top:0">✔ làm được · 👁 chỉ xem · — không làm / không thấy. Bảng mô tả phân công theo quy trình làm việc; quyền chi tiết do hệ thống kiểm soát.</div>
      <div class="panel"><div class="panel-body" style="padding:0">
      <table class="hd-mx"><thead><tr><th>Việc</th>${MATRIX_COLS.map(c => `<th>${c}</th>`).join('')}</tr></thead>
      <tbody>${MATRIX.map(([label, cells]) => `<tr><td>${esc(label)}</td>${cells.map(c => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>
      </div></div>`;
  }

  function draw() {
    tabsEl.innerHTML = ROLE_TABS.map(t => `<button class="hd-tab${!q && t.key === tab ? ' on' : ''}" data-t="${t.key}">${t.label}${t.key === mine ? '<span class="me">· của bạn</span>' : ''}</button>`).join('');
    tabsEl.querySelectorAll('[data-t]').forEach(b => b.addEventListener('click', () => {
      tab = b.dataset.t; q = ''; container.querySelector('#hdQ').value = ''; draw();
      history.replaceState(null, '', '#/huongdan?t=' + tab);
      window.scrollTo({ top: 0 });
    }));

    if (q) {
      // Tìm xuyên mọi vị trí.
      const hits = [];
      ROLE_TABS.forEach(t => (GUIDES[t.key] ?? []).forEach(g => {
        const text = [g.title, g.sum, ...g.steps, ...(g.tips ?? []), ...(g.warn ?? [])].map(plain).join(' ');
        if (matches(text)) hits.push({ t, g });
      }));
      const fq = FAQ.filter(f => matches(plain(f.q + ' ' + f.a)));
      bodyEl.innerHTML = (hits.length || fq.length)
        ? `${hits.length ? '<div class="hd-grp" style="margin-top:0">Hướng dẫn</div>' + hits.map(({ t, g }, i) => `<div style="font-size:.74rem;color:var(--ink-soft);margin:0 0 3px 4px;">${t.label}</div>` + guideCard(g, i + 1, hits.length <= 3)).join('') : ''}
           ${fq.length ? faqHtml(fq) : ''}`
        : `<div class="hd-empty">Không có mục nào khớp “${esc(q)}”. Thử từ khóa ngắn hơn, hoặc hỏi Admin.</div>`;
      return;
    }

    if (tab === 'faq') { bodyEl.innerHTML = faqHtml(FAQ); return; }
    if (tab === 'quyen') { bodyEl.innerHTML = matrixHtml(); return; }
    const list = GUIDES[tab] ?? [];
    const intro = tab === 'batdau'
      ? '<div class="info-box">Mới dùng app? Đọc 4 bài này trước. Sau đó bấm tab đúng vị trí của bạn ở trên.</div>'
      : tab === 'sale'
        ? '<div class="info-box">Bài đầu tiên tóm tắt cả ngày làm việc. Các bài sau chi tiết từng việc, theo đúng thứ tự công việc thực tế.</div>'
        : '';
    bodyEl.innerHTML = intro + list.map((g, i) => guideCard(g, i + 1, p.g === g.id)).join('');
    if (p.g) { const el = bodyEl.querySelector('#g-' + CSS.escape(p.g)); el?.scrollIntoView({ block: 'start' }); }
  }

  container.addEventListener('click', (e) => {
    const im = e.target.closest?.('img[data-zoom]');
    if (!im) return;
    const z = document.createElement('div');
    z.className = 'hd-zoom';
    z.innerHTML = `<img src="${im.dataset.zoom}" alt="">`;
    z.addEventListener('click', () => z.remove());
    document.body.appendChild(z);
  });
  container.querySelector('#hdQ').addEventListener('input', (e) => { q = e.target.value.trim(); draw(); });
  draw();
}

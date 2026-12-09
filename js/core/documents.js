// js/core/documents.js
// Khối "Hồ sơ scan" dùng chung: danh sách file + tải lên + xem + xóa.
// Dùng cho: hợp đồng nguyên tắc (theo khách hàng), hợp đồng dự án, scan đơn hàng.
// File nằm trên R2 (cùng Worker với ảnh phiếu giao nhận), danh mục nằm ở bảng `documents`.
import { supabase } from './config.js';
import { fmtDate, esc } from './utils.js';
import { putToWorker, deleteFromWorker, viewAttachment } from './attachments.js';

export const DOC_UPLOAD_ROLES = ['admin', 'ke_toan', 'sale'];
const MAX_MB = 30;

const fmtSize = (b) => !b ? '' : b >= 1048576 ? (b / 1048576).toFixed(1).replace('.', ',') + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB';
const icon = (mime, name) => /pdf/i.test(mime ?? '') || /\.pdf$/i.test(name) ? '📄' : /^image\//.test(mime ?? '') ? '🖼' : '📎';

// scope: { partner_id } | { project_id } | { project_id, order_id }
export async function mountDocs(el, { title, loai, scope, profile, hint = '' }) {
  const canUpload = DOC_UPLOAD_ROLES.includes(profile.role);
  const scopeId = scope.order_id ?? scope.project_id ?? scope.partner_id;

  async function draw() {
    let q = supabase.from('documents').select('*').eq('loai', loai).order('uploaded_at', { ascending: false });
    if (scope.order_id) q = q.eq('order_id', scope.order_id);
    else if (scope.project_id) q = q.eq('project_id', scope.project_id).is('order_id', null);
    else q = q.eq('partner_id', scope.partner_id).is('project_id', null);
    const { data, error } = await q;
    const rows = error ? [] : (data ?? []);
    const missing = error && /documents/.test(error.message);

    el.innerHTML = `
      <div class="panel" style="margin-bottom:14px;"><div class="panel-head"><h3 style="font-size:.98rem;">${esc(title)} <span style="font-weight:400; color:var(--ink-soft); font-size:.82rem;">(${rows.length})</span></h3>
        ${canUpload ? `<label class="btn small secondary" style="cursor:pointer;">+ Tải file lên<input type="file" class="doc-input" multiple accept=".pdf,image/*" style="display:none;"></label>` : ''}</div>
        <div class="panel-body" style="padding:0;">
          ${missing ? '<div class="error-box" style="margin:12px;">Chưa có bảng lưu hồ sơ — cần chạy file SQL 2026-12-11_luu-tru-ho-so.sql.</div>'
            : rows.length ? `<table><tbody>${rows.map(r => {
              const canDel = ['admin', 'ke_toan'].includes(profile.role) || (profile.role === 'sale' && r.uploaded_by === profile.id);
              return `<tr>
                <td style="width:32px; font-size:1.2rem;">${icon(r.mime, r.ten)}</td>
                <td><a href="#" class="cell-link" data-view="${esc(r.r2_key)}"><b>${esc(r.ten)}</b></a>
                  <div style="font-size:.76rem; color:var(--ink-soft);">${[fmtSize(r.size_bytes), fmtDate(r.uploaded_at), r.uploaded_by_name ? esc(r.uploaded_by_name) : ''].filter(Boolean).join(' · ')}</div></td>
                <td class="num" style="white-space:nowrap;">${canDel ? `<button class="btn secondary small" data-del="${r.id}">Xóa</button>` : ''}</td>
              </tr>`; }).join('')}</tbody></table>`
            : `<div class="empty-state" style="padding:16px;">${hint || 'Chưa có file nào.'}</div>`}
          <div class="doc-msg" style="padding:0 16px 10px; font-size:.82rem;"></div>
        </div></div>`;

    el.querySelectorAll('[data-view]').forEach(a => a.addEventListener('click', e => { e.preventDefault(); viewAttachment(a.dataset.view); }));
    el.querySelectorAll('[data-del]').forEach(b => b.addEventListener('click', async () => {
      const r = rows.find(x => x.id === b.dataset.del);
      if (!confirm(`Xóa file "${r.ten}"?`)) return;
      const { error: e } = await supabase.from('documents').delete().eq('id', r.id);
      if (e) { alert('Lỗi xóa: ' + e.message); return; }
      deleteFromWorker(r.r2_key);
      draw();
    }));
    el.querySelector('.doc-input')?.addEventListener('change', async (ev) => {
      const msg = el.querySelector('.doc-msg');
      const files = Array.from(ev.target.files);
      let ok = 0;
      for (const f of files) {
        if (f.size > MAX_MB * 1048576) { msg.style.color = 'var(--red-dark)'; msg.textContent = `"${f.name}" quá ${MAX_MB} MB — bỏ qua.`; continue; }
        msg.style.color = 'var(--ink-soft)'; msg.textContent = `Đang tải ${f.name}...`;
        try {
          const safe = f.name.replace(/[^\w.\-]/g, '_');
          const key = `documents/${loai}/${scopeId}/${Date.now()}-${crypto.randomUUID().slice(0, 8)}-${safe}`;
          await putToWorker(key, f);
          const { error: e } = await supabase.from('documents').insert({
            loai, partner_id: scope.partner_id ?? null, project_id: scope.project_id ?? null, order_id: scope.order_id ?? null,
            ten: f.name, r2_key: key, mime: f.type || null, size_bytes: f.size,
            uploaded_by: profile.id, uploaded_by_name: profile.full_name ?? profile.email ?? null,
          });
          if (e) throw e;
          ok++;
        } catch (err) { msg.style.color = 'var(--red-dark)'; msg.textContent = 'Lỗi tải ' + f.name + ': ' + err.message; return; }
      }
      if (ok) draw();
    });
  }
  await draw();
}

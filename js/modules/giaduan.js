// js/modules/giaduan.js — Tab "Giá" của MỘT dự án: giá đang áp dụng cho dự án này.
// Giá riêng của dự án (nếu có) đè lên giá mặc định (HĐNT) của khách hàng. Chỉ xem; sửa giá ở trang khách hàng.
import { supabase } from '../core/config.js';
import { esc, fmtVND, fmtDate, todayStr } from '../core/utils.js';

export async function render(container, profile, isStale = () => false, opts = {}) {
  const pid = opts.projectId;
  container.innerHTML = '<div class="loading">Đang tải...</div>';
  const { data: pj } = await supabase.from('projects').select('id, name, partner_id').eq('id', pid).maybeSingle();
  if (isStale()) return;
  if (!pj) { container.innerHTML = '<div class="error-box">Không tìm thấy dự án.</div>'; return; }
  const today = todayStr();
  const [{ data: cats }, { data: base }, { data: ovr }] = await Promise.all([
    supabase.from('categories').select('id, name, unit, group_id, sort_order').order('sort_order', { ascending: true, nullsFirst: false }).order('name'),
    supabase.from('partner_rates').select('category_id, daily_rate, effective_from').eq('partner_id', pj.partner_id).lte('effective_from', today).order('effective_from', { ascending: false }),
    supabase.from('project_rate_overrides').select('category_id, daily_rate, effective_from').eq('project_id', pid).lte('effective_from', today).order('effective_from', { ascending: false }),
  ]);
  if (isStale()) return;
  const baseMap = {}, ovrMap = {};
  (base ?? []).forEach(r => { if (!(r.category_id in baseMap)) baseMap[r.category_id] = r; });
  (ovr ?? []).forEach(r => { if (!(r.category_id in ovrMap)) ovrMap[r.category_id] = r; });
  const sorted = [...(cats ?? [])].sort((a, b) => (a.group_id ?? '').localeCompare(b.group_id ?? '') || (a.sort_order ?? 9999) - (b.sort_order ?? 9999) || a.name.localeCompare(b.name, 'vi'));
  const nOvr = Object.keys(ovrMap).length;
  const noPrice = (txt) => `<span style="color:var(--ink-soft);font-weight:400;">${txt}</span>`;
  let last = null, rows = '';
  sorted.forEach(c => {
    if (c.group_id !== last) { last = c.group_id; rows += `<tr><td colspan="4" style="background:var(--gray-tint);font-weight:600;font-size:.76rem;color:var(--ink-soft);">NHÓM ${esc(c.group_id ?? '')}</td></tr>`; }
    const b = baseMap[c.id], o = ovrMap[c.id];
    const applied = o ?? b;
    rows += `<tr><td>${esc(c.name)} <span style="color:var(--ink-soft);font-size:.8rem;">(${esc(c.unit)})</span></td>
      <td class="num hide-sm">${b ? fmtVND(b.daily_rate) : noPrice('—')}</td>
      <td class="num hide-sm">${o ? `<b style="color:var(--red-dark);">${fmtVND(o.daily_rate)}</b>` : noPrice('—')}</td>
      <td class="num" style="${o ? 'background:#FDF1F0;' : ''}"><b${o ? ' style="color:var(--red-dark);"' : ''}>${applied ? fmtVND(applied.daily_rate) : noPrice('chưa có giá')}</b></td></tr>`;
  });
  container.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:10px;">
      <div style="font-size:.9rem;">${nOvr ? `<b style="color:var(--red-dark);">${nOvr} chủng loại có giá riêng</b> cho dự án này, còn lại theo giá mặc định của khách hàng.` : 'Dự án này dùng hoàn toàn giá mặc định của khách hàng.'}</div>
      <a class="btn secondary small" style="text-decoration:none;" href="#/doitac?c=${pj.partner_id}&tab=gia&show=${pj.id}">Sửa giá (trang khách hàng) →</a>
    </div>
    <div class="panel"><div class="panel-body" style="padding:0;"><table>
      <thead><tr><th>Chủng loại</th><th class="num hide-sm">Giá mặc định</th><th class="num hide-sm">Giá riêng dự án</th><th class="num">Giá áp dụng / ngày</th></tr></thead>
      <tbody>${rows}</tbody></table></div></div>`;
}

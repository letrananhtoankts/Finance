// js/modules/hoso.js — Tab "Hồ sơ" của dự án: hợp đồng dự án, hợp đồng nguyên tắc của khách (xem), scan từng đơn hàng.
import { supabase } from '../core/config.js';
import { esc, fmtDate } from '../core/utils.js';
import { mountDocs } from '../core/documents.js';

export async function render(container, profile, isStale = () => false, opts = {}) {
  const pid = opts.projectId;
  container.innerHTML = '<div class="loading">Đang tải...</div>';
  const [{ data: pj }, { data: orders }] = await Promise.all([
    supabase.from('projects').select('id, name, partner_id, hop_dong_so, partners(name, hop_dong_so, hop_dong_ngay)').eq('id', pid).maybeSingle(),
    supabase.from('project_orders').select('id, order_no, ngay_dat, status').eq('project_id', pid).order('order_no'),
  ]);
  if (isStale()) return;
  if (!pj) { container.innerHTML = '<div class="error-box">Không tìm thấy dự án.</div>'; return; }

  const pnr = pj.partners ?? {};
  container.innerHTML = `
    <div id="hsHd"></div>
    <div id="hsNt"></div>
    <h3 style="margin:18px 0 10px;">Scan đơn hàng</h3>
    ${(orders ?? []).length ? (orders ?? []).map(o => `<div data-ord="${o.id}"></div>`).join('') : '<div class="empty-state">Dự án chưa có đơn hàng nào.</div>'}`;

  await mountDocs(container.querySelector('#hsHd'), {
    title: `Hợp đồng dự án${pj.hop_dong_so ? ' — số ' + pj.hop_dong_so : ''}`, loai: 'hop_dong_du_an', scope: { project_id: pid }, profile,
    hint: 'Chưa có hợp đồng dự án (nếu dự án có ký hợp đồng riêng thì tải bản scan lên đây).',
  });
  await mountDocs(container.querySelector('#hsNt'), {
    title: `Hợp đồng nguyên tắc — ${pnr.name ?? 'khách hàng'}${pnr.hop_dong_so ? ' (số ' + pnr.hop_dong_so + ')' : ''}`, loai: 'hop_dong_nguyen_tac', scope: { partner_id: pj.partner_id }, profile,
    hint: 'Khách hàng này chưa có hợp đồng nguyên tắc được tải lên.',
  });
  for (const o of orders ?? []) {
    await mountDocs(container.querySelector(`[data-ord="${o.id}"]`), {
      title: `Đơn số ${o.order_no}${o.ngay_dat ? ' · ' + fmtDate(o.ngay_dat) : ''}`, loai: 'don_hang', scope: { project_id: pid, order_id: o.id }, profile,
      hint: 'Chưa có scan đơn hàng.',
    });
  }
}

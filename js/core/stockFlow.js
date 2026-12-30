// js/core/stockFlow.js — Quy tắc tính tồn từ phiếu giao nhận (dùng chung Tài sản / Tổng quan / Kế hoạch / Tồn kho dự án).
// - Phiếu TẠM: tính ngay theo số kho ghi (SL xuất). Phiếu CHÍNH THỨC: tính theo số thực nhận đã xác nhận (thay cho số tạm).
// - Kho→Dự án: kho trừ, dự án cộng. Dự án→Kho: dự án trừ, kho cộng CHỈ phần hàng tốt của Trường Thịnh
//   (hàng hư hỏng và hàng không phải của TT nằm ở Kho tạm, không cộng vào tồn kho).
// - Phiếu tồn đầu TONDAU-… chỉ ghi tồn dự án, KHÔNG trừ kho (tồn kho đầu đã nhập bằng phiếu điều chỉnh).
// - Hàng hư hỏng được "Trả lại dự án" từ kho tạm: dự án cộng lại (nguồn 'kho_tam', không đụng tồn kho).
// - Hao hụt đã được khách ĐỒNG Ý: dự án trừ số lượng từ ngày hiệu lực (như phiếu dự án trả về, không cộng kho, không phí vận chuyển).
// Tiền thuê / billing vẫn chỉ tính phiếu chính thức (không dùng file này).
import { supabase } from './config.js';
import { fetchAll } from './fetchAll.js';
import { memo } from './cache.js';

const SEL = 'code, status, ngay_ky, from_location_type, from_location_id, to_location_type, to_location_id, transfer_note_items(category_id, sl_xuat, sl_thuc_nhan, qty_tra_lai, qty_thanh_ly)';

// Hàng hư hỏng ở kho tạm được "Trả lại dự án" → cộng lại cho dự án như một phiếu kho tạm → dự án (không đụng tồn kho, không tính bill).
export function loadHangGuiReturns(projectId = null, today = null) {
  return memo(`hgr:${projectId}:${today}`, () => loadHangGuiReturnsRaw(projectId, today));
}
async function loadHangGuiReturnsRaw(projectId, today) {
  const { data, error } = await fetchAll(() => {
    let q = supabase.from('hang_gui_xu_ly').select('project_id, category_id, so_luong, ngay').eq('hanh_dong', 'tra_du_an');
    if (projectId) q = q.eq('project_id', projectId);
    if (today) q = q.lte('ngay', today);
    return q;
  });
  if (error) return [];   // chưa chạy SQL 2026-12-26 → bỏ qua
  return (data ?? []).map(e => ({
    code: 'HANGGUI', status: 'chinh_thuc', ngay_ky: e.ngay,
    from_location_type: 'kho_tam', from_location_id: null, to_location_type: 'du_an', to_location_id: e.project_id,
    transfer_note_items: [{ category_id: e.category_id, sl_xuat: e.so_luong, sl_thuc_nhan: e.so_luong, qty_tra_lai: 0, qty_thanh_ly: 0 }],
  }));
}

// Hao hụt đã duyệt (khách đồng ý) → phiếu ảo dự án → "hao_hut": trừ tồn dự án từ ngày hiệu lực, không cộng kho, không tính bill vận chuyển.
// Đợt gắn với phiếu giao nhận (transfer_note_id) đã được trừ trong chính phiếu đó nên bỏ qua.
export function loadHaoHutDeductions(projectId = null, today = null) {
  return memo(`hhd:${projectId}:${today}`, () => loadHaoHutDeductionsRaw(projectId, today));
}
async function loadHaoHutDeductionsRaw(projectId, today) {
  const { data, error } = await fetchAll(() => {
    let q = supabase.from('hao_hut_statements')
      .select('project_id, dot_number, ngay_hieu_luc, created_at, category_id, qty, hao_hut_lines(category_id, qty)')
      .eq('customer_response_status', 'dong_y').is('transfer_note_id', null);
    if (projectId) q = q.eq('project_id', projectId);
    return q;
  });
  if (error) return [];   // chưa chạy SQL 2026-12-26_hao-hut-sua-duyet → bỏ qua
  return (data ?? []).map(st => {
    const ngay = st.ngay_hieu_luc ?? String(st.created_at).slice(0, 10);
    const ls = st.hao_hut_lines?.length ? st.hao_hut_lines : (st.category_id ? [{ category_id: st.category_id, qty: st.qty }] : []);
    return {
      code: `HAOHUT-${st.dot_number}`, noShift: true, status: 'chinh_thuc', ngay_ky: ngay,
      from_location_type: 'du_an', from_location_id: st.project_id, to_location_type: 'hao_hut', to_location_id: null,
      transfer_note_items: ls.filter(l => Number(l.qty) !== 0).map(l => ({ category_id: l.category_id, sl_xuat: Number(l.qty), sl_thuc_nhan: Number(l.qty), qty_tra_lai: 0, qty_thanh_ly: 0 })),
    };
  }).filter(n => n.transfer_note_items.length && (!today || n.ngay_ky <= today));
}

// Toàn bộ phiếu (tạm + chính thức) kèm dòng hàng — tải 1 lần, dùng chung cho Tổng quan / Tài sản / Kế hoạch / Doanh thu / Tấn.
export function loadAllNotes() {
  return memo('notes:all', async () => {
    const { data, error } = await fetchAll(() => supabase.from('transfer_notes').select(SEL).in('status', ['tam', 'chinh_thuc']));
    if (error) throw error;
    return data ?? [];
  });
}

export async function loadStockNotes(today) {
  const [all, extra, hh] = await Promise.all([
    loadAllNotes(),
    loadHangGuiReturns(null, today),
    loadHaoHutDeductions(null, today),
  ]);
  return [...all.filter(n => n.ngay_ky && n.ngay_ky <= today), ...extra, ...hh];
}

// Duyệt các phiếu, gọi onKho(cat, khoId, delta) / onProj(cat, projectId, delta)
export function applyFlows(notes, { onKho = () => {}, onProj = () => {}, projectOnly = null } = {}) {
  let tam = 0;
  (notes ?? []).forEach(n => {
    const isTam = n.status === 'tam', opening = /^TONDAU/i.test(n.code ?? '');
    if (isTam) tam += 1;
    (n.transfer_note_items ?? []).forEach(it => {
      const total = Number(isTam ? it.sl_xuat : (it.sl_thuc_nhan ?? it.sl_xuat)) || 0;
      const tra = isTam ? 0 : Number(it.qty_tra_lai) || 0, hu = isTam ? 0 : Number(it.qty_thanh_ly) || 0;
      if (!total) return;
      if (n.from_location_type === 'kho' && !opening) onKho(it.category_id, n.from_location_id, -total);
      if (n.from_location_type === 'du_an') onProj(it.category_id, n.from_location_id, -(total - tra), n);
      if (n.to_location_type === 'du_an') onProj(it.category_id, n.to_location_id, total, n);
      if (n.to_location_type === 'kho') onKho(it.category_id, n.to_location_id, total - tra - hu);
    });
  });
  return { tam };
}

-- XÓA TOÀN BỘ DỮ LIỆU GIAO DỊCH để nhập mới từ mốc tồn kho 15/12/2026.
-- GIỮ NGUYÊN danh mục & cấu hình: categories, groups, warehouses, partners, partner_rates,
--   projects, project_rate_overrides, project_orders(+lines), project_equipment_needs,
--   equipment_forecasts, profiles, sale_*_assignments, company_info, company_vehicles,
--   vehicle_types, transport_carriers, documents.
-- XÓA: phiếu giao nhận (+dòng, file đính kèm), toàn bộ đơn vị tài sản (asset_units),
--   lịch sử trạng thái, quy đổi, điều chỉnh kho, hao hụt, bảng kê/kỳ tính tiền,
--   hàng dư, chuyến vận chuyển, cờ bảo trì.
-- KHÔNG THỂ HOÀN TÁC. Nên tạo backup Supabase trước khi chạy.
-- File thật trên R2 (scan phiếu) không bị xóa, chỉ mất liên kết.

begin;

-- Số dòng trước khi xóa
select 'TRUOC' as buoc,
  (select count(*) from transfer_notes) as phieu,
  (select count(*) from asset_units) as don_vi_tai_san,
  (select count(*) from hao_hut_statements) as hao_hut,
  (select count(*) from billing_statements) as bang_ke;

truncate table
  public.transfer_note_attachments,
  public.transfer_note_items,
  public.transfer_notes,
  public.asset_status_history,
  public.asset_conversions,
  public.asset_units,
  public.maintenance_flags,
  public.stock_adjustment_lines,
  public.stock_adjustments,
  public.hao_hut_lines,
  public.hao_hut_statements,
  public.billing_adjustments,
  public.billing_statement_lines,
  public.billing_statements,
  public.billing_periods,
  public.surplus_records,
  public.transport_trip_items,
  public.transport_trips;

refresh materialized view public.asset_summary;

-- Kiểm tra sau khi xóa: tất cả phải = 0
select 'SAU' as buoc,
  (select count(*) from transfer_notes) as phieu,
  (select count(*) from asset_units) as don_vi_tai_san,
  (select count(*) from hao_hut_statements) as hao_hut,
  (select count(*) from billing_statements) as bang_ke,
  (select count(*) from asset_summary_live) as dong_ton_kho;

commit;

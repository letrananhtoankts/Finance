-- XÓA TRẮNG DỮ LIỆU để nhập/khai báo lại từ mốc tồn kho 15/12/2026.
-- XÓA: khách hàng, dự án, bảng giá (chung + riêng dự án), đơn hàng, nhu cầu & kế hoạch,
--   phiếu giao nhận (+dòng, đính kèm), toàn bộ đơn vị tài sản, hao hụt, bảng kê/kỳ tính tiền,
--   điều chỉnh kho, hàng dư, vận chuyển, hồ sơ scan (documents), phân công sale.
-- GIỮ: categories, groups, warehouses, profiles (tài khoản & vai trò), company_info,
--   company_vehicles, vehicle_types, transport_carriers.
-- KHÔNG THỂ HOÀN TÁC -> tạo backup Supabase trước khi chạy.
-- File thật trên R2 không bị xóa, chỉ mất liên kết.

begin;

select 'TRUOC' as buoc,
  (select count(*) from partners) as khach_hang,
  (select count(*) from projects) as du_an,
  (select count(*) from transfer_notes) as phieu,
  (select count(*) from asset_units) as don_vi_tai_san;

-- Tài khoản khách/sale đang gắn với khách hàng -> gỡ liên kết (profiles_guard tắt tạm)
alter table public.profiles disable trigger profiles_guard;
update public.profiles set assigned_partner_id = null where assigned_partner_id is not null;
alter table public.profiles enable trigger profiles_guard;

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
  public.transport_trips,
  public.documents,
  public.project_order_lines,
  public.project_orders,
  public.project_equipment_needs,
  public.equipment_forecasts,
  public.project_rate_overrides,
  public.partner_rates,
  public.sale_project_assignments,
  public.sale_partner_assignments,
  public.projects;

delete from public.partners;

refresh materialized view public.asset_summary;

select 'SAU' as buoc,
  (select count(*) from partners) as khach_hang,
  (select count(*) from projects) as du_an,
  (select count(*) from transfer_notes) as phieu,
  (select count(*) from asset_units) as don_vi_tai_san,
  (select count(*) from asset_summary_live) as dong_ton_kho,
  (select count(*) from categories) as chung_loai_con_lai,
  (select count(*) from warehouses) as kho_con_lai,
  (select count(*) from profiles) as tai_khoan_con_lai;

commit;

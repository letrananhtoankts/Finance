-- Bỏ "Kho nhỏ luân chuyển": gộp toàn bộ dữ liệu sang "Kho Trường Thịnh-BD" rồi xoá kho nhỏ.
-- Chạy 1 lần trong Supabase SQL Editor. Toàn bộ nằm trong 1 transaction.
begin;

do $$
declare
  nho uuid := '6e625abc-4625-479e-a9e2-8c6578a02c17';  -- Kho nhỏ luân chuyển
  chinh uuid := '031292a7-e60e-44cd-a17e-35ea5a049442'; -- Kho Trường Thịnh-BD
begin
  if not exists (select 1 from warehouses where id = nho) then
    raise notice 'Kho nhỏ đã được xoá trước đó, bỏ qua.';
    return;
  end if;

  update asset_units set warehouse_id = chinh where warehouse_id = nho;
  update transfer_notes set from_location_id = chinh where from_location_type = 'kho' and from_location_id = nho;
  update transfer_notes set to_location_id   = chinh where to_location_type   = 'kho' and to_location_id   = nho;
  update transfer_notes set from_warehouse_id = chinh where from_warehouse_id = nho;
  update transfer_notes set to_warehouse_id   = chinh where to_warehouse_id   = nho;
  update maintenance_flags set warehouse_id = chinh where warehouse_id = nho;
  update stock_adjustments set warehouse_id = chinh where warehouse_id = nho;

  delete from warehouses where id = nho;
end $$;

commit;

refresh materialized view asset_summary;

-- Kiểm tra: phải còn đúng 1 kho, ~1.208.385 đơn vị
select w.name, (select count(*) from asset_units u where u.warehouse_id = w.id) units from warehouses w;

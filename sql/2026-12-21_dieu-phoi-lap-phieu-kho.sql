-- Cho Điều phối lập phiếu kho (Nhập mới / Quy đổi / Điều chỉnh). Chạy lại nhiều lần an toàn.
create or replace function public.stock_adjust(p_loai text, p_ngay date, p_warehouse uuid, p_ly_do text, p_ghi_chu text, p_lines jsonb)
returns uuid language plpgsql security definer set search_path = public as $f$
declare v_id uuid; v_name text; v_n int;
begin
  if (select role::text from profiles where id = auth.uid()) not in ('admin','kho','ke_toan','dieu_phoi') then
    raise exception 'Chỉ Admin, Kho, Kế toán, Điều phối được lập phiếu kho';
  end if;
  if p_loai not in ('nhap_moi','quy_doi','dieu_chinh') then raise exception 'Loại phiếu không hợp lệ'; end if;
  if p_lines is null or jsonb_typeof(p_lines) <> 'array' or jsonb_array_length(p_lines) = 0 then raise exception 'Chưa có dòng nào'; end if;
  select count(*) into v_n from jsonb_to_recordset(p_lines) as x(category_id uuid, delta numeric) where x.category_id is null or x.delta is null or x.delta = 0;
  if v_n > 0 then raise exception 'Có dòng thiếu chủng loại hoặc số lượng bằng 0'; end if;
  if p_loai = 'nhap_moi' and exists (select 1 from jsonb_to_recordset(p_lines) as x(category_id uuid, delta numeric) where x.delta < 0) then
    raise exception 'Nhập mới chỉ được số dương';
  end if;
  select coalesce(full_name, email) into v_name from profiles where id = auth.uid();
  insert into stock_adjustments (loai, ngay, warehouse_id, ly_do, ghi_chu, created_by, created_by_name)
    values (p_loai, coalesce(p_ngay, current_date), p_warehouse, nullif(p_ly_do,''), nullif(p_ghi_chu,''), auth.uid(), v_name)
    returning id into v_id;
  insert into stock_adjustment_lines (adjustment_id, category_id, delta)
    select v_id, x.category_id, x.delta from jsonb_to_recordset(p_lines) as x(category_id uuid, delta numeric);
  return v_id;
end $f$;
revoke all on function public.stock_adjust(text, date, uuid, text, text, jsonb) from public, anon;
grant execute on function public.stock_adjust(text, date, uuid, text, text, jsonb) to authenticated;

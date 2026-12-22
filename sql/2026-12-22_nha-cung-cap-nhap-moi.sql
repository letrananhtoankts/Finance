-- Nhà cung cấp (nơi xuất) cho phiếu Nhập mới + quyền Điều phối thêm thiết bị / NCC. Chạy lại nhiều lần an toàn.

-- 1) Bảng nhà cung cấp
create table if not exists public.suppliers (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  phone text,
  ghi_chu text,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now()
);
create unique index if not exists suppliers_name_uq on public.suppliers (lower(btrim(name)));
alter table public.suppliers enable row level security;
drop policy if exists suppliers_select on public.suppliers;
drop policy if exists suppliers_insert on public.suppliers;
drop policy if exists suppliers_update on public.suppliers;
drop policy if exists suppliers_delete on public.suppliers;
create policy suppliers_select on public.suppliers for select to authenticated using ((select auth.uid()) is not null);
create policy suppliers_insert on public.suppliers for insert to authenticated with check ((select public.my_role()) in ('admin','dieu_phoi'));
create policy suppliers_update on public.suppliers for update to authenticated using ((select public.my_role()) in ('admin','dieu_phoi')) with check ((select public.my_role()) in ('admin','dieu_phoi'));
create policy suppliers_delete on public.suppliers for delete to authenticated using ((select public.is_admin()));

-- 2) Phiếu kho: thêm nơi xuất (NCC), số phiếu/chứng từ, người giao
alter table public.stock_adjustments
  add column if not exists supplier_id uuid references public.suppliers(id),
  add column if not exists so_chung_tu text,
  add column if not exists nguoi_giao text;

create or replace function public.stock_adjust(p_loai text, p_ngay date, p_warehouse uuid, p_ly_do text, p_ghi_chu text, p_lines jsonb,
                                               p_supplier uuid, p_so_chung_tu text, p_nguoi_giao text)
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
  if p_supplier is not null and not exists (select 1 from suppliers where id = p_supplier) then raise exception 'Nhà cung cấp không tồn tại'; end if;
  select coalesce(full_name, email) into v_name from profiles where id = auth.uid();
  insert into stock_adjustments (loai, ngay, warehouse_id, ly_do, ghi_chu, created_by, created_by_name, supplier_id, so_chung_tu, nguoi_giao)
    values (p_loai, coalesce(p_ngay, current_date), p_warehouse, nullif(p_ly_do,''), nullif(p_ghi_chu,''), auth.uid(), v_name,
            p_supplier, nullif(btrim(p_so_chung_tu),''), nullif(btrim(p_nguoi_giao),''))
    returning id into v_id;
  insert into stock_adjustment_lines (adjustment_id, category_id, delta)
    select v_id, x.category_id, x.delta from jsonb_to_recordset(p_lines) as x(category_id uuid, delta numeric);
  return v_id;
end $f$;
revoke all on function public.stock_adjust(text, date, uuid, text, text, jsonb, uuid, text, text) from public, anon;
grant execute on function public.stock_adjust(text, date, uuid, text, text, jsonb, uuid, text, text) to authenticated;

-- 3) Điều phối được THÊM thiết bị mới vào danh mục (không sửa/xóa thiết bị cũ)
drop policy if exists no_write_dieu_phoi_ins on public.categories;
drop policy if exists categories_insert_dieu_phoi on public.categories;
create policy categories_insert_dieu_phoi on public.categories for insert to authenticated with check ((select public.my_role()) = 'dieu_phoi');

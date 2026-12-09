-- 2026-12-10: Sổ biến động kho — Nhập mới / Quy đổi / Điều chỉnh, nhiều chủng loại một lần, ghi rõ người lập.
-- Chạy trong Supabase SQL Editor. An toàn khi chạy lại. Không đụng 1,2 triệu dòng tài sản hiện có.
-- Tồn kho mới = số hiện có (asset_summary) + cộng dồn các dòng biến động (view asset_summary_live).

create table if not exists public.stock_adjustments (
  id uuid primary key default gen_random_uuid(),
  loai text not null check (loai in ('nhap_moi','quy_doi','dieu_chinh')),
  ngay date not null default current_date,
  warehouse_id uuid not null references public.warehouses(id),
  ly_do text,
  ghi_chu text,
  created_by uuid not null,
  created_by_name text,
  created_at timestamptz not null default now()
);
create table if not exists public.stock_adjustment_lines (
  id uuid primary key default gen_random_uuid(),
  adjustment_id uuid not null references public.stock_adjustments(id) on delete cascade,
  category_id uuid not null references public.categories(id),
  delta numeric not null check (delta <> 0)
);
create index if not exists stock_adj_lines_adj_idx on public.stock_adjustment_lines(adjustment_id);
create index if not exists stock_adj_lines_cat_idx on public.stock_adjustment_lines(category_id);
create index if not exists stock_adj_created_idx on public.stock_adjustments(created_at desc);

-- Chỉ ĐỌC trực tiếp; ghi qua hàm bên dưới (không ai sửa/xóa được dòng đã lập -> có dấu vết đầy đủ).
alter table public.stock_adjustments enable row level security;
alter table public.stock_adjustment_lines enable row level security;
drop policy if exists stock_adj_select on public.stock_adjustments;
drop policy if exists stock_adj_lines_select on public.stock_adjustment_lines;
create policy stock_adj_select on public.stock_adjustments for select to authenticated using ((select auth.uid()) is not null);
create policy stock_adj_lines_select on public.stock_adjustment_lines for select to authenticated using ((select auth.uid()) is not null);

-- Lập 1 phiếu (nhiều dòng) trong 1 giao dịch. Chỉ Admin / Kho / Kế toán.
create or replace function public.stock_adjust(p_loai text, p_ngay date, p_warehouse uuid, p_ly_do text, p_ghi_chu text, p_lines jsonb)
returns uuid language plpgsql security definer set search_path = public as $f$
declare v_id uuid; v_name text; v_n int;
begin
  if (select role::text from profiles where id = auth.uid()) not in ('admin','kho','ke_toan') then
    raise exception 'Chỉ Admin, Kho, Kế toán được lập phiếu kho';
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

-- Tồn hiện tại = số hiện có + biến động (chỉ cộng vào trạng thái "kho").
create or replace view public.asset_summary_live as
select category_id, status, warehouse_id, project_id, sum(qty)::integer as qty
from (
  select category_id, status, warehouse_id, project_id, qty from public.asset_summary
  union all
  select l.category_id, 'kho'::public.asset_status, a.warehouse_id, null::uuid, sum(l.delta)::integer
  from public.stock_adjustment_lines l join public.stock_adjustments a on a.id = l.adjustment_id
  group by l.category_id, a.warehouse_id
) t
group by category_id, status, warehouse_id, project_id;
grant select on public.asset_summary_live to authenticated;

-- Kiểm tra:  select * from public.asset_summary_live limit 5;

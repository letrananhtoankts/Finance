-- 2026-12-08: Sửa giá trực tiếp trong bảng giá — chỉ Admin và Kế toán được ghi giá.
-- Chạy trong Supabase SQL Editor. An toàn khi chạy lại. Không xóa dữ liệu.
-- Trước đây chỉ có INSERT/SELECT (không sửa/xóa được cùng ngày). Giờ thêm UPDATE/DELETE,
-- đồng thời siết INSERT: chỉ admin / ke_toan (Sale, Kho... chỉ xem giá).

-- ===== Giá mặc định theo khách hàng =====
do $$
declare p record;
begin
  for p in select policyname, cmd from pg_policies where schemaname='public' and tablename='partner_rates' and cmd in ('INSERT','UPDATE','DELETE') and permissive='PERMISSIVE' loop
    execute format('drop policy if exists %I on public.partner_rates', p.policyname);
  end loop;
end $$;
create policy partner_rates_ins_gia on public.partner_rates for insert to authenticated
  with check (public.my_role() in ('admin','ke_toan') and public.partner_visible(partner_id));
create policy partner_rates_upd_gia on public.partner_rates for update to authenticated
  using (public.my_role() in ('admin','ke_toan') and public.partner_visible(partner_id))
  with check (public.my_role() in ('admin','ke_toan') and public.partner_visible(partner_id));
create policy partner_rates_del_gia on public.partner_rates for delete to authenticated
  using (public.my_role() in ('admin','ke_toan') and public.partner_visible(partner_id));

-- ===== Giá riêng theo dự án =====
do $$
declare p record;
begin
  for p in select policyname from pg_policies where schemaname='public' and tablename='project_rate_overrides' and cmd in ('INSERT','UPDATE','DELETE') and permissive='PERMISSIVE' loop
    execute format('drop policy if exists %I on public.project_rate_overrides', p.policyname);
  end loop;
end $$;
create policy pro_ins_gia on public.project_rate_overrides for insert to authenticated
  with check (public.my_role() in ('admin','ke_toan') and public.project_visible(project_id));
create policy pro_upd_gia on public.project_rate_overrides for update to authenticated
  using (public.my_role() in ('admin','ke_toan') and public.project_visible(project_id))
  with check (public.my_role() in ('admin','ke_toan') and public.project_visible(project_id));
create policy pro_del_gia on public.project_rate_overrides for delete to authenticated
  using (public.my_role() in ('admin','ke_toan') and public.project_visible(project_id));

-- Kiểm tra:
--   select tablename, policyname, cmd from pg_policies where tablename in ('partner_rates','project_rate_overrides') order by 1,3;

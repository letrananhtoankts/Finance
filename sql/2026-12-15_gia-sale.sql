-- 2026-12-15: Sale được nhập giá mặc định (theo khách hàng) và giá riêng (theo dự án)
-- trong phạm vi khách hàng / dự án mình được gắn. Admin, Kế toán: toàn quyền như cũ.
-- Bản chạy trên hệ thống thật đã có sẵn các policy *_sale này; file này để đồng bộ lại
-- nếu từng chạy 2026-12-08_gia-admin-ke-toan.sql (file đó đã bỏ quyền của Sale). An toàn khi chạy lại.

do $$
declare p record;
begin
  for p in select policyname from pg_policies where schemaname='public' and tablename='partner_rates' and cmd in ('INSERT','UPDATE','DELETE') and permissive='PERMISSIVE' loop
    execute format('drop policy if exists %I on public.partner_rates', p.policyname);
  end loop;
  for p in select policyname from pg_policies where schemaname='public' and tablename='project_rate_overrides' and cmd in ('INSERT','UPDATE','DELETE') and permissive='PERMISSIVE' loop
    execute format('drop policy if exists %I on public.project_rate_overrides', p.policyname);
  end loop;
end $$;

create policy partner_rates_ins on public.partner_rates for insert to authenticated
  with check ((select public.my_role()) in ('admin','ke_toan','sale') and public.partner_visible(partner_id));
create policy partner_rates_upd on public.partner_rates for update to authenticated
  using ((select public.my_role()) in ('admin','ke_toan','sale') and public.partner_visible(partner_id))
  with check ((select public.my_role()) in ('admin','ke_toan','sale') and public.partner_visible(partner_id));
create policy partner_rates_del on public.partner_rates for delete to authenticated
  using ((select public.my_role()) in ('admin','ke_toan','sale') and public.partner_visible(partner_id));

create policy pro_ins on public.project_rate_overrides for insert to authenticated
  with check ((select public.my_role()) in ('admin','ke_toan','sale') and public.project_visible(project_id));
create policy pro_upd on public.project_rate_overrides for update to authenticated
  using ((select public.my_role()) in ('admin','ke_toan','sale') and public.project_visible(project_id))
  with check ((select public.my_role()) in ('admin','ke_toan','sale') and public.project_visible(project_id));
create policy pro_del on public.project_rate_overrides for delete to authenticated
  using ((select public.my_role()) in ('admin','ke_toan','sale') and public.project_visible(project_id));

select tablename, policyname, cmd from pg_policies
 where schemaname='public' and tablename in ('partner_rates','project_rate_overrides') and permissive='PERMISSIVE' order by 1,3;

-- 2026-12-08: BGD chỉ xem (không ghi được). Chạy trong Supabase SQL Editor; an toàn khi chạy lại.
-- Cùng cách với vai Điều phối: policy "restrictive" được AND với policy hiện có.
-- Muốn hoàn tác: chạy cuối file (đoạn "HOÀN TÁC").
do $$
declare t text;
begin
  for t in select tablename from pg_tables where schemaname = 'public' and tablename <> 'profiles' loop
    execute format('drop policy if exists no_write_bgd_ins on public.%I', t);
    execute format('drop policy if exists no_write_bgd_upd on public.%I', t);
    execute format('drop policy if exists no_write_bgd_del on public.%I', t);
    execute format('create policy no_write_bgd_ins on public.%I as restrictive for insert to authenticated with check (public.my_role() is distinct from ''bgd'')', t);
    execute format('create policy no_write_bgd_upd on public.%I as restrictive for update to authenticated using (public.my_role() is distinct from ''bgd'') with check (public.my_role() is distinct from ''bgd'')', t);
    execute format('create policy no_write_bgd_del on public.%I as restrictive for delete to authenticated using (public.my_role() is distinct from ''bgd'')', t);
  end loop;
end $$;

-- HOÀN TÁC (bỏ comment để chạy):
-- do $$ declare t text; begin
--   for t in select tablename from pg_tables where schemaname='public' and tablename <> 'profiles' loop
--     execute format('drop policy if exists no_write_bgd_ins on public.%I', t);
--     execute format('drop policy if exists no_write_bgd_upd on public.%I', t);
--     execute format('drop policy if exists no_write_bgd_del on public.%I', t);
--   end loop; end $$;

-- 2026-12-27 — Siết bảo mật + thêm chỉ mục (không đổi dữ liệu, không đổi cách app chạy)
-- Chạy 1 lần trong Supabase SQL Editor. Chạy lại nhiều lần cũng an toàn.
--
-- Việc làm:
--  1. Thu hồi toàn bộ quyền bảng / hàm của vai trò "anon" (người chưa đăng nhập). App chỉ cần
--     anon để gọi đăng nhập (Auth), không đọc bảng nào.
--  2. Hàm trigger: không ai gọi trực tiếp được nữa (trigger vẫn chạy bình thường).
--  3. Bỏ quyền TRUNCATE / TRIGGER / REFERENCES của người đăng nhập (RLS không chặn được TRUNCATE).
--  4. View asset_summary_live chạy theo quyền người xem (security_invoker). Mọi người đăng nhập
--     đều đọc được bảng điều chỉnh kho nên số liệu không đổi.
--  5. Cố định search_path cho 2 hàm còn thiếu.
--  6. Thêm chỉ mục cho các khóa ngoại chưa có, bỏ 1 chỉ mục trùng.
--
-- Hoàn tác (nếu cần): grant select on all tables in schema public to anon; (chỉ khi thật sự cần).

begin;

-- 1. anon: thu hồi hết trên bảng, view, hàm ----------------------------------------------------
revoke all on all tables    in schema public from anon;
revoke all on all sequences in schema public from anon;
revoke all on all functions in schema public from anon, public;

alter default privileges for role postgres in schema public revoke all on tables    from anon;
alter default privileges for role postgres in schema public revoke all on sequences from anon;
alter default privileges for role postgres in schema public revoke all on functions from anon, public;

-- 2. Hàm trigger: không cho gọi trực tiếp; hàm thường: chỉ người đăng nhập + service_role -------
do $$
declare r record;
begin
  for r in
    select p.oid::regprocedure as sig, p.prorettype = 'trigger'::regtype as is_trigger
    from pg_proc p where p.pronamespace = 'public'::regnamespace and p.prokind = 'f'
  loop
    if r.is_trigger then
      execute format('revoke all on function %s from authenticated', r.sig);
    else
      execute format('grant execute on function %s to authenticated, service_role', r.sig);
    end if;
  end loop;
end $$;

-- 3. Quyền thừa của người đăng nhập --------------------------------------------------------------
revoke truncate, references, trigger on all tables in schema public from authenticated;

-- 4. View chạy theo quyền người xem ---------------------------------------------------------------
alter view public.asset_summary_live set (security_invoker = true);
-- Materialized view không có RLS: chỉ cho đọc, không ghi
revoke insert, update, delete on public.asset_summary from authenticated;

-- 5. search_path ---------------------------------------------------------------------------------
alter function public.fn_lookup_rate(uuid, uuid, date) set search_path = public;
alter function public.my_assigned_partner_id()         set search_path = public;

-- 6. Chỉ mục ---------------------------------------------------------------------------------------
drop index if exists public.transfer_notes_project_idx;   -- trùng với idx_transfer_notes_project

do $$
declare r record;
begin
  for r in
    select c.conrelid::regclass::text as tbl, a.attname as col
    from pg_constraint c
    join pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
    where c.contype = 'f' and array_length(c.conkey, 1) = 1 and c.connamespace = 'public'::regnamespace
      and not exists (select 1 from pg_index i where i.indrelid = c.conrelid and i.indkey[0] = c.conkey[1])
  loop
    execute format('create index if not exists %I on public.%I (%I)', left('idx_' || r.tbl || '_' || r.col, 63), r.tbl, r.col);
  end loop;
end $$;

commit;

-- Kiểm tra sau khi chạy (mong đợi: 0 / 0 / 0 / true) ----------------------------------------------
select
  (select count(*) from information_schema.role_table_grants where table_schema = 'public' and grantee = 'anon')           as anon_table_grants,
  (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace and has_function_privilege('anon', p.oid, 'execute')) as anon_functions,
  (select count(*) from pg_constraint c where c.contype = 'f' and array_length(c.conkey,1) = 1 and c.connamespace = 'public'::regnamespace
     and not exists (select 1 from pg_index i where i.indrelid = c.conrelid and i.indkey[0] = c.conkey[1]))               as fk_chua_co_chi_muc,
  (select reloptions @> array['security_invoker=true'] from pg_class where oid = 'public.asset_summary_live'::regclass)    as view_invoker;

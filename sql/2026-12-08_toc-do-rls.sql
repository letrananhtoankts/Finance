-- 2026-12-08: Tăng tốc truy vấn — quy tắc phân quyền (RLS) không còn chạy lại cho từng dòng.
-- Nguyên nhân chậm: mỗi dòng phiếu phải gọi note_visible -> project_visible -> my_role (mỗi lần 1 truy vấn bảng profiles).
-- Đo thực tế (Admin, đọc 1.311 dòng chi tiết phiếu): 662 ms -> 34 ms.
-- Không đổi quyền của ai: logic giữ nguyên, chỉ tính vai trò 1 lần và bọc auth.uid()/my_role() trong (select ...).
-- An toàn chạy lại nhiều lần. Không đụng dữ liệu.

create or replace function public.my_role() returns text language sql stable security definer set search_path to 'public' as
$f$ select role::text from profiles where id = (select auth.uid()); $f$;

create or replace function public.is_admin() returns boolean language sql stable security definer set search_path to 'public' as
$f$ select exists (select 1 from profiles where id = (select auth.uid()) and role = 'admin'); $f$;

create or replace function public.project_visible(pid uuid) returns boolean language sql stable security definer set search_path to 'public' as
$f$
  select case
    when (select role::text from profiles where id = (select auth.uid())) is distinct from 'sale' then true
    when pid is null then true
    else exists (select 1 from projects pr where pr.id = pid and (
      exists (select 1 from sale_partner_assignments a where a.user_id = (select auth.uid()) and a.partner_id = pr.partner_id)
      or exists (select 1 from sale_project_assignments b where b.user_id = (select auth.uid()) and b.project_id = pr.id)))
  end
$f$;

create or replace function public.partner_visible(p_partner_id uuid) returns boolean language sql stable security definer set search_path to 'public' as
$f$
  select case
    when (select role::text from profiles where id = (select auth.uid())) is distinct from 'sale' then true
    when p_partner_id is null then true
    else exists (select 1 from sale_partner_assignments a where a.user_id = (select auth.uid()) and a.partner_id = p_partner_id)
      or exists (select 1 from sale_project_assignments b join projects pr on pr.id = b.project_id where b.user_id = (select auth.uid()) and pr.partner_id = p_partner_id)
  end
$f$;

create or replace function public.partner_assigned(p uuid) returns boolean language sql stable security definer set search_path to 'public' as
$f$
  select case
    when (select role::text from profiles where id = (select auth.uid())) is distinct from 'sale' then true
    when p is null then true
    else exists (select 1 from sale_partner_assignments a where a.user_id = (select auth.uid()) and a.partner_id = p)
  end
$f$;

create or replace function public.note_visible(pid uuid, ftype text, fid uuid, ttype text, tid uuid) returns boolean language sql stable security definer set search_path to 'public' as
$f$
  select case
    when (select role::text from profiles where id = (select auth.uid())) is distinct from 'sale' then true
    else (project_visible(pid)
      or (ftype = 'du_an' and fid is not null and project_visible(fid))
      or (ttype = 'du_an' and tid is not null and project_visible(tid)))
  end
$f$;

-- Bọc auth.uid() / my_role() / is_admin() trong (select ...) ở mọi policy để Postgres chỉ tính 1 lần/câu truy vấn.
do $$
declare p record; q text; w text;
begin
  for p in select schemaname, tablename, policyname, qual, with_check from pg_policies where schemaname = 'public' loop
    q := p.qual; w := p.with_check;
    if q is not null then
      q := regexp_replace(q, '(?<!select )auth\.uid\(\)', '(select auth.uid())', 'g');
      q := regexp_replace(q, '(?<!select )(public\.)?my_role\(\)', '(select public.my_role())', 'g');
      q := regexp_replace(q, '(?<!select )(public\.)?is_admin\(\)', '(select public.is_admin())', 'g');
    end if;
    if w is not null then
      w := regexp_replace(w, '(?<!select )auth\.uid\(\)', '(select auth.uid())', 'g');
      w := regexp_replace(w, '(?<!select )(public\.)?my_role\(\)', '(select public.my_role())', 'g');
      w := regexp_replace(w, '(?<!select )(public\.)?is_admin\(\)', '(select public.is_admin())', 'g');
    end if;
    if q is distinct from p.qual or w is distinct from p.with_check then
      execute format('alter policy %I on %I.%I %s %s', p.policyname, p.schemaname, p.tablename,
        case when q is not null then 'using (' || q || ')' else '' end,
        case when w is not null then 'with check (' || w || ')' else '' end);
    end if;
  end loop;
end $$;

-- Chỉ mục cho cột hay lọc/nối (bảng đã lớn dần theo phiếu)
create index if not exists transfer_notes_status_idx on public.transfer_notes (status, ngay_ky);
create index if not exists transfer_notes_to_idx on public.transfer_notes (to_location_type, to_location_id);
create index if not exists transfer_notes_from_idx on public.transfer_notes (from_location_type, from_location_id);
create index if not exists transfer_notes_project_idx on public.transfer_notes (project_id);
create index if not exists transfer_note_items_note_idx on public.transfer_note_items (transfer_note_id);
create index if not exists transfer_note_items_cat_idx on public.transfer_note_items (category_id);

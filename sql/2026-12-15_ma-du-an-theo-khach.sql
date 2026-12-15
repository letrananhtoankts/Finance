-- Mã dự án: không trùng trong cùng một khách hàng (khác khách hàng được dùng lại cùng mã).
-- Trước đây: UNIQUE(code) toàn hệ thống.
begin;

alter table public.projects drop constraint if exists projects_code_key;

create unique index if not exists projects_partner_code_uniq
  on public.projects (partner_id, lower(btrim(code)));

commit;

-- Kiểm tra: phải thấy projects_partner_code_uniq, không còn projects_code_key
select indexname, indexdef from pg_indexes where schemaname='public' and tablename='projects';

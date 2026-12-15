-- 2026-12-15: Lịch sử thay đổi giá (giá mặc định theo khách hàng + giá riêng theo dự án).
-- Mỗi lần thêm / sửa / xóa một dòng giá, hệ thống tự ghi 1 dòng vào rate_history (trigger),
-- kể cả khi sửa bằng SQL. Bảng chỉ xem, không ai sửa/xóa được từ giao diện.
-- An toàn khi chạy lại. Không xóa dữ liệu.

create table if not exists public.rate_history (
  id bigint generated always as identity primary key,
  changed_at timestamptz not null default now(),
  changed_by uuid,
  changed_by_name text,
  scope text not null check (scope in ('partner','project')),
  partner_id uuid,
  project_id uuid,
  category_id uuid,
  action text not null check (action in ('insert','update','delete')),
  old_rate numeric,
  new_rate numeric,
  effective_from date,
  reason text
);
create index if not exists rate_history_partner_idx on public.rate_history (partner_id, changed_at desc);
create index if not exists rate_history_project_idx on public.rate_history (project_id, changed_at desc);

alter table public.rate_history enable row level security;
drop policy if exists rate_history_select on public.rate_history;
create policy rate_history_select on public.rate_history for select to authenticated
  using ((select auth.uid()) is not null and
         case when scope = 'project' then public.project_visible(project_id) else public.partner_visible(partner_id) end);
-- Không tạo policy insert/update/delete -> chỉ trigger (security definer) ghi được.

create or replace function public.fn_log_rate() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  r record; v_scope text; v_partner uuid; v_project uuid; v_name text; v_action text;
  v_old numeric; v_new numeric;
begin
  if tg_op = 'DELETE' then r := old; v_action := 'delete'; v_old := old.daily_rate; v_new := null;
  elsif tg_op = 'UPDATE' then
    if new.daily_rate is not distinct from old.daily_rate and new.effective_from is not distinct from old.effective_from then return new; end if;
    r := new; v_action := 'update'; v_old := old.daily_rate; v_new := new.daily_rate;
  else r := new; v_action := 'insert'; v_old := null; v_new := new.daily_rate; end if;

  if tg_table_name = 'partner_rates' then
    v_scope := 'partner'; v_partner := r.partner_id; v_project := null;
  else
    v_scope := 'project'; v_project := r.project_id;
    select partner_id into v_partner from projects where id = r.project_id;
  end if;

  select coalesce(full_name, email) into v_name from profiles where id = auth.uid();
  insert into rate_history (changed_by, changed_by_name, scope, partner_id, project_id, category_id, action, old_rate, new_rate, effective_from, reason)
  values (auth.uid(), v_name, v_scope, v_partner, v_project, r.category_id, v_action, v_old, v_new, r.effective_from, r.reason);
  if tg_op = 'DELETE' then return old; end if;
  return new;
end $$;

drop trigger if exists trg_log_rate_partner on public.partner_rates;
create trigger trg_log_rate_partner after insert or update or delete on public.partner_rates
  for each row execute function public.fn_log_rate();
drop trigger if exists trg_log_rate_project on public.project_rate_overrides;
create trigger trg_log_rate_project after insert or update or delete on public.project_rate_overrides
  for each row execute function public.fn_log_rate();

-- Kiểm tra: phải thấy 2 trigger
select tgname, tgrelid::regclass from pg_trigger where tgname in ('trg_log_rate_partner','trg_log_rate_project');

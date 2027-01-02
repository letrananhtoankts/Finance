-- Bill: quy trình Nháp → Đã xuất, chờ khách ký → Chốt (kèm file bill đã ký) + Lũy kế + chặn kỳ chồng lấn.
-- Chạy 1 lần trong Supabase SQL Editor (chạy lại không sao).

-- 1) Trạng thái mới "cho_ky" + ngày xuất cho khách + lũy kế
alter table public.billing_statements drop constraint if exists billing_statements_status_check;
alter table public.billing_statements add constraint billing_statements_status_check check (status in ('draft', 'cho_ky', 'closed'));
alter table public.billing_statements add column if not exists issued_at timestamptz;              -- lúc đánh dấu "đã xuất cho khách, chờ ký"
alter table public.billing_statements add column if not exists luy_ke_truoc numeric not null default 0;  -- lũy kế (chưa VAT) đến hết kỳ trước
alter table public.billing_statements add column if not exists luy_ke_sau numeric not null default 0;    -- = luy_ke_truoc + tong_phat_sinh

-- Mỗi dự án chỉ 1 bản chưa chốt và 1 bản đã chốt cho mỗi kỳ
create unique index if not exists billing_statements_open_uq on public.billing_statements (project_id, billing_period_id) where status <> 'closed';
create unique index if not exists billing_statements_closed_uq on public.billing_statements (project_id, billing_period_id) where status = 'closed';

-- 2) File bill đã ký (ảnh / PDF) — bắt buộc có ít nhất 1 file mới chốt được
create table if not exists public.billing_statement_files (
  id uuid primary key default gen_random_uuid(),
  statement_id uuid not null references public.billing_statements(id) on delete cascade,
  ten text not null,
  r2_key text not null,
  mime text,
  size_bytes bigint,
  uploaded_by uuid references public.profiles(id),
  uploaded_by_name text,
  uploaded_at timestamptz not null default now()
);
create index if not exists billing_statement_files_stmt_idx on public.billing_statement_files(statement_id);
alter table public.billing_statement_files enable row level security;
drop policy if exists bsf_select on public.billing_statement_files;
create policy bsf_select on public.billing_statement_files for select to authenticated using (
  exists (select 1 from public.billing_statements bs where bs.id = statement_id and public.project_visible(bs.project_id)));
drop policy if exists bsf_insert on public.billing_statement_files;
create policy bsf_insert on public.billing_statement_files for insert to authenticated with check (
  (select my_role()) in ('admin', 'ke_toan', 'sale') and uploaded_by = (select auth.uid())
  and exists (select 1 from public.billing_statements bs where bs.id = statement_id and bs.status <> 'closed' and public.project_visible(bs.project_id)));
drop policy if exists bsf_delete on public.billing_statement_files;
create policy bsf_delete on public.billing_statement_files for delete to authenticated using (
  ((select my_role()) in ('admin', 'ke_toan') or ((select my_role()) = 'sale' and uploaded_by = (select auth.uid())))
  and exists (select 1 from public.billing_statements bs where bs.id = statement_id and bs.status <> 'closed'));
revoke all on public.billing_statement_files from anon;

-- 3) Cho phép xóa dòng chi tiết của bill CHƯA chốt (để "Tính lại" ghi đè bản nháp)
drop policy if exists billing_statement_lines_delete_open on public.billing_statement_lines;
create policy billing_statement_lines_delete_open on public.billing_statement_lines for delete to authenticated using (
  exists (select 1 from public.billing_statements bs where bs.id = statement_id and bs.status <> 'closed' and public.project_visible(bs.project_id)));

-- 4) Quy tắc ở database: lũy kế nối tiếp kỳ đã chốt trước, không chồng kỳ đã chốt, chốt phải có file ký
create or replace function public.trg_billing_statements_rules() returns trigger
language plpgsql security definer set search_path = public as $$
declare ps date; pe date; prev_sau numeric;
begin
  select period_start, period_end into ps, pe from public.billing_periods where id = new.billing_period_id;

  if tg_op = 'UPDATE' and old.status = 'closed' then
    if new.status is distinct from old.status or new.tong_phat_sinh is distinct from old.tong_phat_sinh
       or new.billing_period_id is distinct from old.billing_period_id or new.project_id is distinct from old.project_id then
      raise exception 'Bill đã chốt, không sửa được';
    end if;
    return new;   -- chỉ cho đổi các cột phụ (vd công nợ)
  end if;

  -- Không chồng lên kỳ đã chốt của cùng dự án
  if exists (select 1 from public.billing_statements s join public.billing_periods p on p.id = s.billing_period_id
              where s.project_id = new.project_id and s.status = 'closed' and s.id <> new.id
                and p.period_start <= pe and p.period_end >= ps) then
    raise exception 'Kỳ bill % → % chồng lên kỳ đã chốt của dự án', ps, pe;
  end if;

  -- Lũy kế trước: thừa hưởng từ bill đã chốt liền trước; chưa có bill chốt nào thì giữ số nhập tay
  select s.luy_ke_sau into prev_sau from public.billing_statements s join public.billing_periods p on p.id = s.billing_period_id
   where s.project_id = new.project_id and s.status = 'closed' and p.period_end < ps order by p.period_end desc limit 1;
  if found then new.luy_ke_truoc := prev_sau; end if;
  new.luy_ke_sau := coalesce(new.luy_ke_truoc, 0) + coalesce(new.tong_phat_sinh, 0);

  if new.status = 'cho_ky' and (tg_op = 'INSERT' or old.status <> 'cho_ky') then new.issued_at := now(); end if;
  if new.status = 'draft' then new.issued_at := null; end if;

  if new.status = 'closed' then
    if not exists (select 1 from public.billing_statement_files f where f.statement_id = new.id) then
      raise exception 'Cần đính kèm file bill đã ký xác nhận trước khi chốt';
    end if;
    new.closed_at := coalesce(new.closed_at, now());
  end if;
  return new;
end $$;
revoke all on function public.trg_billing_statements_rules() from public, anon, authenticated;
drop trigger if exists billing_statements_rules on public.billing_statements;
create trigger billing_statements_rules before insert or update on public.billing_statements
  for each row execute function public.trg_billing_statements_rules();

select count(*) as so_bill from public.billing_statements;

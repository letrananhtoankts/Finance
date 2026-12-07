-- 2026-12-08: (1) Vai trò Điều phối (chỉ xem)  (2) Hao hụt nhiều chủng loại, VAT tính trên tổng
-- Chạy trong Supabase SQL Editor. An toàn khi chạy lại nhiều lần. Không xóa dữ liệu nào.

-- ============ 1. VAI TRÒ ĐIỀU PHỐI ============
alter type public.app_role add value if not exists 'dieu_phoi';

-- ============ 2. HAO HỤT: dòng chi tiết theo chủng loại ============
create table if not exists public.hao_hut_lines (
  id uuid primary key default gen_random_uuid(),
  statement_id uuid not null references public.hao_hut_statements(id) on delete cascade,
  category_id uuid not null references public.categories(id),
  qty numeric not null check (qty > 0),
  ref_price numeric not null default 0,
  negotiated_pct numeric not null default 100,
  amount numeric not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists hao_hut_lines_statement_idx on public.hao_hut_lines(statement_id);

-- Đợt cũ lưu 1 chủng loại ngay trên bảng đợt -> chuyển thành 1 dòng chi tiết (chỉ khi chưa có dòng)
insert into public.hao_hut_lines (statement_id, category_id, qty, ref_price, negotiated_pct, amount)
select s.id, s.category_id, s.qty, coalesce(s.ref_price, 0), coalesce(s.negotiated_pct, 100), coalesce(s.amount, 0)
from public.hao_hut_statements s
where s.category_id is not null and s.qty > 0
  and not exists (select 1 from public.hao_hut_lines l where l.statement_id = s.id);

-- Bảng đợt không còn bắt buộc 1 chủng loại (đợt mới nhiều chủng loại)
alter table public.hao_hut_statements alter column category_id drop not null;
alter table public.hao_hut_statements alter column qty drop not null;
alter table public.hao_hut_statements alter column ref_price drop not null;
alter table public.hao_hut_statements alter column negotiated_pct drop not null;

alter table public.hao_hut_lines enable row level security;
drop policy if exists hao_hut_lines_select_scoped on public.hao_hut_lines;
drop policy if exists hao_hut_lines_insert_scoped on public.hao_hut_lines;
drop policy if exists hao_hut_lines_update_scoped on public.hao_hut_lines;
drop policy if exists hao_hut_lines_delete_scoped on public.hao_hut_lines;
create policy hao_hut_lines_select_scoped on public.hao_hut_lines for select to authenticated
  using (exists (select 1 from public.hao_hut_statements s where s.id = statement_id and public.project_visible(s.project_id)));
create policy hao_hut_lines_insert_scoped on public.hao_hut_lines for insert to authenticated
  with check (exists (select 1 from public.hao_hut_statements s where s.id = statement_id and public.project_visible(s.project_id)));
create policy hao_hut_lines_update_scoped on public.hao_hut_lines for update to authenticated
  using (exists (select 1 from public.hao_hut_statements s where s.id = statement_id and public.project_visible(s.project_id)))
  with check (exists (select 1 from public.hao_hut_statements s where s.id = statement_id and public.project_visible(s.project_id)));
create policy hao_hut_lines_delete_scoped on public.hao_hut_lines for delete to authenticated
  using (exists (select 1 from public.hao_hut_statements s where s.id = statement_id and public.project_visible(s.project_id)));

-- ============ 3. ĐIỀU PHỐI CHỈ XEM: chặn mọi thao tác ghi ============
-- Policy "restrictive" được AND với các policy hiện có, nên không phải sửa từng bảng.
-- Điều phối vẫn đọc được theo quy tắc hiện tại (project_visible cho vai không phải Sale = thấy tất cả).
do $$
declare t text;
begin
  for t in select tablename from pg_tables where schemaname = 'public' and tablename <> 'profiles' loop
    execute format('drop policy if exists no_write_dieu_phoi_ins on public.%I', t);
    execute format('drop policy if exists no_write_dieu_phoi_upd on public.%I', t);
    execute format('drop policy if exists no_write_dieu_phoi_del on public.%I', t);
    execute format('create policy no_write_dieu_phoi_ins on public.%I as restrictive for insert to authenticated with check (public.my_role() is distinct from ''dieu_phoi'')', t);
    execute format('create policy no_write_dieu_phoi_upd on public.%I as restrictive for update to authenticated using (public.my_role() is distinct from ''dieu_phoi'') with check (public.my_role() is distinct from ''dieu_phoi'')', t);
    execute format('create policy no_write_dieu_phoi_del on public.%I as restrictive for delete to authenticated using (public.my_role() is distinct from ''dieu_phoi'')', t);
  end loop;
end $$;

-- Kiểm tra sau khi chạy:
--   select count(*) from public.hao_hut_lines;                      -- = số đợt cũ (11)
--   select count(*) from pg_policies where policyname like 'no_write_dieu_phoi%';  -- = 3 x số bảng

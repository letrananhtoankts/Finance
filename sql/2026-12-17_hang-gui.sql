-- Hàng gửi (kho tạm): hàng HƯ HỎNG và hàng KHÔNG PHẢI CỦA TRƯỜNG THỊNH mà dự án trả về kho.
-- "Đã gửi" lấy từ phiếu chính thức dự án → kho (cột qty_thanh_ly = hư hỏng, qty_tra_lai = không phải của TT).
-- Bảng này chỉ ghi các lần XỬ LÝ: thanh lý (hàng hư hỏng) / trả chủ (hàng không phải của TT), kèm ảnh/PDF.
-- Chạy 1 lần trong Supabase SQL Editor.
create table if not exists hang_gui_xu_ly (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects(id) on delete cascade,
  category_id uuid not null references categories(id),
  loai text not null check (loai in ('hu_hong', 'ngoai')),   -- hu_hong = thanh lý, ngoai = trả chủ
  so_luong numeric not null check (so_luong > 0),
  ngay date not null default current_date,
  ghi_chu text,
  created_by uuid references profiles(id) default auth.uid(),
  created_by_name text,
  created_at timestamptz not null default now()
);
create index if not exists hang_gui_xu_ly_project_idx on hang_gui_xu_ly(project_id);

create table if not exists hang_gui_files (
  id uuid primary key default gen_random_uuid(),
  xu_ly_id uuid not null references hang_gui_xu_ly(id) on delete cascade,
  ten text not null,
  r2_key text not null,
  mime text,
  size_bytes bigint,
  uploaded_by uuid references profiles(id) default auth.uid(),
  uploaded_at timestamptz not null default now()
);
create index if not exists hang_gui_files_xl_idx on hang_gui_files(xu_ly_id);

alter table hang_gui_xu_ly enable row level security;
alter table hang_gui_files enable row level security;

-- Xem: ai thấy được dự án thì thấy (Kho, BGĐ... xem để đối chiếu).
drop policy if exists hang_gui_xu_ly_select on hang_gui_xu_ly;
create policy hang_gui_xu_ly_select on hang_gui_xu_ly for select to authenticated using (project_visible(project_id));
-- Ghi: Admin và Sale (trong dự án được gán).
drop policy if exists hang_gui_xu_ly_insert on hang_gui_xu_ly;
create policy hang_gui_xu_ly_insert on hang_gui_xu_ly for insert to authenticated
  with check ((select my_role()) in ('admin', 'sale') and project_visible(project_id));
drop policy if exists hang_gui_xu_ly_delete on hang_gui_xu_ly;
create policy hang_gui_xu_ly_delete on hang_gui_xu_ly for delete to authenticated
  using ((select my_role()) in ('admin', 'sale') and project_visible(project_id));

drop policy if exists hang_gui_files_select on hang_gui_files;
create policy hang_gui_files_select on hang_gui_files for select to authenticated
  using (exists (select 1 from hang_gui_xu_ly x where x.id = xu_ly_id and project_visible(x.project_id)));
drop policy if exists hang_gui_files_insert on hang_gui_files;
create policy hang_gui_files_insert on hang_gui_files for insert to authenticated
  with check ((select my_role()) in ('admin', 'sale')
    and exists (select 1 from hang_gui_xu_ly x where x.id = xu_ly_id and project_visible(x.project_id)));
drop policy if exists hang_gui_files_delete on hang_gui_files;
create policy hang_gui_files_delete on hang_gui_files for delete to authenticated
  using ((select my_role()) in ('admin', 'sale')
    and exists (select 1 from hang_gui_xu_ly x where x.id = xu_ly_id and project_visible(x.project_id)));

select count(*) as so_lan_xu_ly from hang_gui_xu_ly;

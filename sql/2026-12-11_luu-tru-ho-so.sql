-- Lưu trữ file scan: đơn hàng, hợp đồng dự án, hợp đồng nguyên tắc theo khách hàng.
-- File nằm trên Cloudflare R2 (qua Worker như ảnh phiếu giao nhận); bảng này chỉ giữ danh mục + phân quyền.
-- Chạy 1 lần trong Supabase SQL Editor.
create table if not exists documents (
  id uuid primary key default gen_random_uuid(),
  loai text not null check (loai in ('hop_dong_nguyen_tac', 'hop_dong_du_an', 'don_hang', 'phu_luc', 'khac')),
  partner_id uuid references partners(id) on delete cascade,      -- hợp đồng nguyên tắc: theo khách hàng
  project_id uuid references projects(id) on delete cascade,      -- hợp đồng dự án / đơn hàng: theo dự án
  order_id uuid references project_orders(id) on delete cascade,  -- scan của 1 đơn hàng cụ thể
  ten text not null,            -- tên file hiển thị
  r2_key text not null,         -- đường dẫn trong R2
  mime text,
  size_bytes bigint,
  ghi_chu text,
  uploaded_by uuid references profiles(id),
  uploaded_by_name text,
  uploaded_at timestamptz not null default now(),
  check (partner_id is not null or project_id is not null)
);
create index if not exists documents_partner_idx on documents(partner_id) where partner_id is not null;
create index if not exists documents_project_idx on documents(project_id) where project_id is not null;
create index if not exists documents_order_idx on documents(order_id) where order_id is not null;

alter table documents enable row level security;

-- Xem: ai thấy được dự án / khách hàng đó thì thấy hồ sơ (Sale chỉ thấy phần được gán).
drop policy if exists documents_select on documents;
create policy documents_select on documents for select to authenticated using (
  (select auth.uid()) is not null
  and case when project_id is not null then project_visible(project_id) else partner_visible(partner_id) end
);

-- Thêm: Admin, Kế toán, Sale (chỉ trong phạm vi được gán). BGĐ, Điều phối, Kho chỉ xem.
drop policy if exists documents_insert on documents;
create policy documents_insert on documents for insert to authenticated with check (
  (select my_role()) in ('admin', 'ke_toan', 'sale')
  and uploaded_by = (select auth.uid())
  and case when project_id is not null then project_visible(project_id) else partner_visible(partner_id) end
);

-- Xóa: Admin, Kế toán, hoặc chính người đã tải lên (nếu vẫn thuộc nhóm được tải).
drop policy if exists documents_delete on documents;
create policy documents_delete on documents for delete to authenticated using (
  (select my_role()) in ('admin', 'ke_toan')
  or ((select my_role()) = 'sale' and uploaded_by = (select auth.uid()))
);

select count(*) as so_ho_so from documents;

-- Phiếu xuất trả kho tạm: thêm thông tin như phiếu giao nhận (số phiếu theo giấy, người giao, quản lý duyệt, xe, phí vận chuyển).
-- Chạy 1 lần trong Supabase SQL Editor (an toàn chạy lại). Chạy SAU 2026-12-26_hang-gui-phieu.sql.
-- Các dòng cùng 1 phiếu (cùng phieu_id) lưu chung các thông tin này; phiếu cũ để trống.
alter table public.hang_gui_xu_ly add column if not exists so_phieu text;
alter table public.hang_gui_xu_ly add column if not exists nguoi_giao text;
alter table public.hang_gui_xu_ly add column if not exists quan_ly_xuat text;
alter table public.hang_gui_xu_ly add column if not exists nha_xe_id uuid references public.transport_carriers(id) on delete set null;
alter table public.hang_gui_xu_ly add column if not exists company_vehicle_id uuid references public.company_vehicles(id) on delete set null;
alter table public.hang_gui_xu_ly add column if not exists loai_xe_id uuid references public.vehicle_types(id) on delete set null;
alter table public.hang_gui_xu_ly add column if not exists loai_xe_khac text;
alter table public.hang_gui_xu_ly add column if not exists transport_fee numeric;
create index if not exists hang_gui_xu_ly_so_phieu_idx on public.hang_gui_xu_ly(so_phieu);
select count(*) as so_dong from public.hang_gui_xu_ly;

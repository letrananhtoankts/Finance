-- Hàng gửi (kho tạm): xuất trả theo PHIẾU — 1 phiếu = 1 xe, nhiều chủng loại.
-- Chạy 1 lần trong Supabase SQL Editor (an toàn chạy lại). Chạy SAU 2026-12-26_hang-gui-xuat-tra.sql.
-- phieu_id: các dòng cùng 1 phiếu có chung phieu_id (dòng cũ để trống = mỗi dòng là 1 phiếu riêng).
-- bien_so: biển số xe chở hàng của phiếu.
alter table public.hang_gui_xu_ly add column if not exists phieu_id uuid;
alter table public.hang_gui_xu_ly add column if not exists bien_so text;
create index if not exists hang_gui_xu_ly_phieu_idx on public.hang_gui_xu_ly(phieu_id);
select count(*) as so_dong_cu_chua_co_phieu from public.hang_gui_xu_ly where phieu_id is null;

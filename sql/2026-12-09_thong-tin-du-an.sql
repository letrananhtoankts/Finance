-- 2026-12-09: Thông tin dự án — vị trí, số hợp đồng dự án, công nợ (số ngày).
-- Chạy trong Supabase SQL Editor. An toàn khi chạy lại. Không đụng dữ liệu cũ (các cột mới để trống).
alter table public.projects add column if not exists vi_tri text;
alter table public.projects add column if not exists hop_dong_so text;
alter table public.projects add column if not exists cong_no_ngay integer check (cong_no_ngay is null or cong_no_ngay >= 0);

-- Cách tính bill 2 cấp (giống đơn giá):
--   Cấp 1 — khách hàng (partners): chuẩn. Khách MỚI tạo tự động "tính ngày cấp" + "tính ngày trả".
--   Cấp 2 — dự án (projects): để trống (NULL) = theo khách hàng; chỉ có giá trị khi dự án khác chuẩn của khách.
-- Khách hàng hiện có giữ nguyên cài đặt cũ. Dự án hiện có đều để trống = theo khách hàng nên bill không đổi.
-- Chạy 1 lần trong Supabase SQL Editor. Chạy lại nhiều lần không sao.

alter table public.partners alter column tinh_ngay_tra set default true;   -- khách mới: có tính ngày trả (ngày cấp đã mặc định true)

alter table public.projects add column if not exists tinh_ngay_cap boolean;  -- NULL = theo khách hàng
alter table public.projects add column if not exists tinh_ngay_tra boolean;  -- NULL = theo khách hàng

select (select count(*) from public.projects where tinh_ngay_cap is not null or tinh_ngay_tra is not null) as du_an_tinh_rieng,
       (select column_default from information_schema.columns where table_schema='public' and table_name='partners' and column_name='tinh_ngay_tra') as mac_dinh_ngay_tra_khach_moi;

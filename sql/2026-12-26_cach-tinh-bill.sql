-- Cách tính bill theo từng khách hàng: có / không tính tiền thuê NGÀY CẤP (giao) và NGÀY TRẢ.
-- Mặc định = cách đang dùng từ trước: TÍNH ngày cấp, KHÔNG tính ngày trả.
-- Chạy 1 lần trong Supabase SQL Editor; chạy lại không sao.
alter table public.partners
  add column if not exists tinh_ngay_cap boolean not null default true,
  add column if not exists tinh_ngay_tra boolean not null default false;

-- Central: KHÔNG tính ngày cấp, KHÔNG tính ngày trả. Tuấn Lê: có ngày cấp, không ngày trả (= mặc định, không cần sửa).
update public.partners set tinh_ngay_cap = false, tinh_ngay_tra = false where name = 'CÔNG TY CỔ PHẦN XÂY DỰNG CENTRAL';

select name, tinh_ngay_cap, tinh_ngay_tra from public.partners
 where name in ('CÔNG TY CỔ PHẦN XÂY DỰNG CENTRAL', 'CÔNG TY TNHH XÂY DỰNG TUẤN LÊ');

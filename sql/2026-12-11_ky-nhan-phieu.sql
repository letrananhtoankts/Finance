-- Phiếu giao nhận: ghi nhận "đã ký nhận" / "chưa ký" (chọn tay trong cửa sổ phiếu).
-- Chạy 1 lần trong Supabase SQL Editor. Phiếu cũ mặc định = chưa ký.
alter table transfer_notes
  add column if not exists da_ky_nhan boolean not null default false,
  add column if not exists ky_nhan_at timestamptz,
  add column if not exists ky_nhan_by_name text;

select count(*) filter (where da_ky_nhan) da_ky, count(*) filter (where not da_ky_nhan) chua_ky from transfer_notes;

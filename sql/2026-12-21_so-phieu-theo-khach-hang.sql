-- 2026-12-21: Số phiếu giao nhận duy nhất THEO KHÁCH HÀNG (khác khách hàng được trùng số).
--  - Thêm transfer_notes.khach_hang_id (tự điền từ dự án của phiếu bằng trigger; kho↔kho = NULL).
--  - Bỏ ràng buộc duy nhất toàn hệ thống (transfer_notes_code_key), thay bằng duy nhất theo (khách hàng, số phiếu).
-- Chạy lại nhiều lần an toàn. Chưa chạy file này thì app vẫn chạy: số trùng khác khách hàng sẽ bị tự thêm đuôi -02.

alter table public.transfer_notes add column if not exists khach_hang_id uuid;

create or replace function public.tg_phieu_khach_hang()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare v_pid uuid;
begin
  v_pid := coalesce(new.project_id,
                    case when new.from_location_type = 'du_an' then new.from_location_id end,
                    case when new.to_location_type = 'du_an' then new.to_location_id end);
  new.khach_hang_id := (select p.partner_id from public.projects p where p.id = v_pid);
  return new;
end $$;

drop trigger if exists tg_phieu_khach_hang on public.transfer_notes;
create trigger tg_phieu_khach_hang before insert or update of project_id, from_location_type, from_location_id, to_location_type, to_location_id
  on public.transfer_notes for each row execute function public.tg_phieu_khach_hang();

-- điền cho phiếu cũ
update public.transfer_notes n
set khach_hang_id = (select p.partner_id from public.projects p
  where p.id = coalesce(n.project_id,
                        case when n.from_location_type = 'du_an' then n.from_location_id end,
                        case when n.to_location_type = 'du_an' then n.to_location_id end))
where n.khach_hang_id is null;

alter table public.transfer_notes drop constraint if exists transfer_notes_code_key;
drop index if exists public.transfer_notes_code_key;
create unique index if not exists transfer_notes_code_khach_key
  on public.transfer_notes (coalesce(khach_hang_id, '00000000-0000-0000-0000-000000000000'::uuid), code);

-- Kiểm tra: số phiếu đang dùng chung giữa các khách hàng (chỉ để xem)
select code, count(*) so_phieu, count(distinct coalesce(khach_hang_id::text,'-')) so_khach from public.transfer_notes group by code having count(*) > 1;
select count(*) as tong_phieu, count(*) filter (where khach_hang_id is null) as khong_khach from public.transfer_notes;

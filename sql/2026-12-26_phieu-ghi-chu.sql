-- Phiếu giao nhận: dòng GHI CHÚ (Sale ghi nhớ trao đổi với khách). Sửa được cả khi phiếu đã xác nhận,
-- không cần lý do, không gửi thông báo. Chạy 1 lần trong Supabase SQL Editor; chạy lại không sao.
alter table public.transfer_notes
  add column if not exists ghi_chu text,
  add column if not exists ghi_chu_by text,
  add column if not exists ghi_chu_at timestamptz;

create or replace function public.ghi_chu_phieu(p_id uuid, p_text text)
returns void language plpgsql security definer set search_path = public as $$
declare n public.transfer_notes%rowtype; v_name text; v_text text := nullif(trim(coalesce(p_text, '')), '');
begin
  if (select my_role()::text) not in ('admin', 'kho', 'ke_toan', 'sale', 'dieu_phoi') then raise exception 'Không có quyền ghi chú phiếu'; end if;
  select * into n from public.transfer_notes where id = p_id;
  if not found then raise exception 'Không tìm thấy phiếu'; end if;
  if (select my_role()::text) = 'sale'
     and not public.note_visible(n.project_id, n.from_location_type, n.from_location_id, n.to_location_type, n.to_location_id) then
    raise exception 'Không có quyền với phiếu này';
  end if;
  select full_name into v_name from public.profiles where id = auth.uid();
  update public.transfer_notes
     set ghi_chu = v_text,
         ghi_chu_by = case when v_text is null then null else v_name end,
         ghi_chu_at = case when v_text is null then null else now() end
   where id = p_id;
end $$;
revoke all on function public.ghi_chu_phieu(uuid, text) from public;
grant execute on function public.ghi_chu_phieu(uuid, text) to authenticated;

select count(*) filter (where ghi_chu is not null) as phieu_co_ghi_chu from public.transfer_notes;

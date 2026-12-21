-- 2026-12-21: Sale được xóa file đính kèm (ảnh/PDF) ở MỌI phiếu (kể cả đã xác nhận) — vẫn chỉ phiếu thuộc dự án mình phụ trách (note_visible).
-- Chỉ thay hàm xoa_file_phieu; chạy lại nhiều lần an toàn.

create or replace function public.xoa_file_phieu(p_att_id uuid)
returns text language plpgsql security definer set search_path = public as $$
declare v_key text; v_note uuid; v_n public.transfer_notes%rowtype;
begin
  if (select public.my_role()) not in ('admin','kho','dieu_phoi','sale') then
    raise exception 'Vai trò của bạn không được xóa file đính kèm';
  end if;
  select r2_key, transfer_note_id into v_key, v_note from public.transfer_note_attachments where id = p_att_id;
  if v_key is null then raise exception 'Không tìm thấy file'; end if;
  select * into v_n from public.transfer_notes where id = v_note;
  if not public.note_visible(v_n.project_id, v_n.from_location_type, v_n.from_location_id, v_n.to_location_type, v_n.to_location_id) then
    raise exception 'Không có quyền với phiếu này';
  end if;
  delete from public.transfer_note_attachments where id = p_att_id;
  insert into public.transfer_note_edit_log (edited_by, edited_by_name, edited_by_role, note_id, code, ly_do, truoc, sau)
    values (auth.uid(), (select coalesce(full_name, email) from public.profiles where id = auth.uid()), (select public.my_role()), v_note, v_n.code, 'Xóa file đính kèm', jsonb_build_object('r2_key', v_key), null);
  return v_key;
end $$;
revoke all on function public.xoa_file_phieu(uuid) from public, anon;
grant execute on function public.xoa_file_phieu(uuid) to authenticated;

select 'ok' as ket_qua;

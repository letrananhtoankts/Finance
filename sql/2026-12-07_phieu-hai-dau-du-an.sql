-- Phiếu giao nhận giữa 2 dự án: Sale phụ trách dự án GỬI cũng phải thấy phiếu (trước đây chỉ dự án NHẬN thấy,
-- vì quyền xem dựa vào cột project_id = dự án nhận).
-- Quyền mới: thấy phiếu nếu được phân công dự án của project_id, dự án gửi, HOẶC dự án nhận.

create or replace function public.note_visible(pid uuid, ftype text, fid uuid, ttype text, tid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select project_visible(pid)
      or (ftype = 'du_an' and fid is not null and project_visible(fid))
      or (ttype = 'du_an' and tid is not null and project_visible(tid));
$$;

drop policy if exists transfer_notes_select_scoped on transfer_notes;
create policy transfer_notes_select_scoped on transfer_notes for select
  using (auth.uid() is not null and note_visible(project_id, from_location_type::text, from_location_id, to_location_type::text, to_location_id));

drop policy if exists transfer_notes_update_scoped on transfer_notes;
create policy transfer_notes_update_scoped on transfer_notes for update
  using (auth.uid() is not null and note_visible(project_id, from_location_type::text, from_location_id, to_location_type::text, to_location_id));

drop policy if exists transfer_notes_insert_scoped on transfer_notes;
create policy transfer_notes_insert_scoped on transfer_notes for insert
  with check (auth.uid() is not null and note_visible(project_id, from_location_type::text, from_location_id, to_location_type::text, to_location_id));

drop policy if exists transfer_note_items_select_scoped on transfer_note_items;
create policy transfer_note_items_select_scoped on transfer_note_items for select
  using (auth.uid() is not null and exists (
    select 1 from transfer_notes tn
    where tn.id = transfer_note_items.transfer_note_id
      and note_visible(tn.project_id, tn.from_location_type::text, tn.from_location_id, tn.to_location_type::text, tn.to_location_id)));

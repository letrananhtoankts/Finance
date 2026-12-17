-- Xóa phiếu giao nhận (nhập sai thì xóa). Chạy trong Supabase SQL Editor. An toàn chạy lại.
-- Quyền: Admin, Kho. Phiếu đã vào bill / biên bản hao hụt / trả dư / quy đổi thì KHÔNG xóa được
-- (phải gỡ ở nơi đó trước) để không làm lệch số tiền đã chốt.
-- Mỗi phiếu xóa được lưu lại 1 dòng nhật ký (transfer_note_deleted_log) để truy vết, chỉ Admin xem.

create table if not exists public.transfer_note_deleted_log (
  id bigint generated always as identity primary key,
  deleted_at timestamptz not null default now(),
  deleted_by uuid,
  deleted_by_name text,
  code text,
  note jsonb,
  items jsonb
);
alter table public.transfer_note_deleted_log enable row level security;
drop policy if exists tn_deleted_log_select on public.transfer_note_deleted_log;
create policy tn_deleted_log_select on public.transfer_note_deleted_log for select to authenticated
  using ((select public.is_admin()));

create or replace function public.xoa_phieu_giao_nhan(p_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_note public.transfer_notes%rowtype;
  v_keys jsonb;
  v_items jsonb;
  v_name text;
begin
  if (select public.my_role()) not in ('admin','kho') then
    raise exception 'Chỉ Admin hoặc Kho được xóa phiếu giao nhận';
  end if;

  select * into v_note from public.transfer_notes where id = p_id;
  if not found then raise exception 'Không tìm thấy phiếu (có thể đã bị xóa)'; end if;
  if not public.note_visible(v_note.project_id, v_note.from_location_type, v_note.from_location_id, v_note.to_location_type, v_note.to_location_id) then
    raise exception 'Không có quyền với phiếu này';
  end if;

  if exists (select 1 from public.billing_statement_lines where transfer_note_id = p_id)
     or exists (select 1 from public.billing_adjustments where related_transfer_note_id = p_id) then
    raise exception 'Phiếu % đã nằm trong bill thuê, không xóa được', v_note.code;
  end if;
  if exists (select 1 from public.hao_hut_statements where transfer_note_id = p_id) then
    raise exception 'Phiếu % đã có biên bản hao hụt, không xóa được', v_note.code;
  end if;
  if exists (select 1 from public.surplus_records where transfer_note_id = p_id) then
    raise exception 'Phiếu % đã có ghi nhận trả dư, không xóa được', v_note.code;
  end if;
  if exists (select 1 from public.asset_conversions c join public.transfer_note_items i on i.id = c.transfer_note_item_id where i.transfer_note_id = p_id) then
    raise exception 'Phiếu % đã có quy đổi chủng loại, không xóa được', v_note.code;
  end if;

  select coalesce(jsonb_agg(r2_key), '[]'::jsonb) into v_keys from public.transfer_note_attachments where transfer_note_id = p_id;
  select coalesce(jsonb_agg(to_jsonb(i)), '[]'::jsonb) into v_items from public.transfer_note_items i where i.transfer_note_id = p_id;
  select coalesce(full_name, email) into v_name from public.profiles where id = auth.uid();

  insert into public.transfer_note_deleted_log (deleted_by, deleted_by_name, code, note, items)
    values (auth.uid(), v_name, v_note.code, to_jsonb(v_note), v_items);

  delete from public.transport_trip_items where transfer_note_id = p_id;
  delete from public.transfer_notes where id = p_id;  -- items + attachments tự xóa theo (cascade)

  return jsonb_build_object('code', v_note.code, 'r2_keys', v_keys);
end $$;

revoke all on function public.xoa_phieu_giao_nhan(uuid) from public, anon;
grant execute on function public.xoa_phieu_giao_nhan(uuid) to authenticated;

select 'ok' as ket_qua, to_regprocedure('public.xoa_phieu_giao_nhan(uuid)') as ham;

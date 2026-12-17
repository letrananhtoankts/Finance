-- Xóa phiếu giao nhận (nhập sai thì xóa). Chạy trong Supabase SQL Editor. An toàn chạy lại.
-- Quyền: Admin, Kho, Sale (Sale chỉ phiếu thuộc khách/dự án của mình). Sale xóa thì Kho/Admin được báo
-- (hộp "Phiếu đã bị xóa" ở trang Giao nhận + số đỏ trên menu) cho tới khi bấm "Đã nắm". Phiếu đã vào bill / biên bản hao hụt / trả dư / quy đổi thì KHÔNG xóa được
-- (phải gỡ ở nơi đó trước) để không làm lệch số tiền đã chốt.
-- Mỗi phiếu xóa được lưu lại 1 dòng nhật ký (transfer_note_deleted_log) để truy vết; Admin và Kho xem được.

create table if not exists public.transfer_note_deleted_log (
  id bigint generated always as identity primary key,
  deleted_at timestamptz not null default now(),
  deleted_by uuid,
  deleted_by_name text,
  code text,
  note jsonb,
  items jsonb
);
alter table public.transfer_note_deleted_log add column if not exists deleted_by_role text;
alter table public.transfer_note_deleted_log add column if not exists du_an_name text;
alter table public.transfer_note_deleted_log add column if not exists kho_da_nam boolean not null default true;
alter table public.transfer_note_deleted_log add column if not exists kho_nam_at timestamptz;
alter table public.transfer_note_deleted_log add column if not exists kho_nam_by_name text;
alter table public.transfer_note_deleted_log enable row level security;
drop policy if exists tn_deleted_log_select on public.transfer_note_deleted_log;
create policy tn_deleted_log_select on public.transfer_note_deleted_log for select to authenticated
  using ((select public.my_role()) in ('admin','kho'));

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
  v_role text;
  v_proj text;
begin
  v_role := (select public.my_role());
  if v_role not in ('admin','kho','sale') then
    raise exception 'Vai trò của bạn không được xóa phiếu giao nhận';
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

  select p.name into v_proj from public.projects p
   where p.id = coalesce(case when v_note.to_location_type = 'du_an' then v_note.to_location_id end,
                         case when v_note.from_location_type = 'du_an' then v_note.from_location_id end,
                         v_note.project_id);

  -- Sale xóa -> Kho/Admin cần "nắm"; Admin/Kho tự xóa thì không cần báo.
  insert into public.transfer_note_deleted_log (deleted_by, deleted_by_name, deleted_by_role, du_an_name, code, note, items, kho_da_nam)
    values (auth.uid(), v_name, v_role, v_proj, v_note.code, to_jsonb(v_note), v_items, v_role <> 'sale');

  delete from public.transport_trip_items where transfer_note_id = p_id;
  delete from public.transfer_notes where id = p_id;  -- items + attachments tự xóa theo (cascade)

  return jsonb_build_object('code', v_note.code, 'r2_keys', v_keys);
end $$;

-- Kho/Admin bấm "Đã nắm" cho các thông báo xóa phiếu.
create or replace function public.kho_da_nam_phieu_xoa(p_ids bigint[])
returns void language plpgsql security definer set search_path = public as $$
declare v_name text;
begin
  if (select public.my_role()) not in ('admin','kho') then raise exception 'Chỉ Kho/Admin'; end if;
  select coalesce(full_name, email) into v_name from public.profiles where id = auth.uid();
  update public.transfer_note_deleted_log
     set kho_da_nam = true, kho_nam_at = now(), kho_nam_by_name = v_name
   where id = any(p_ids) and not kho_da_nam;
end $$;
revoke all on function public.kho_da_nam_phieu_xoa(bigint[]) from public, anon;
grant execute on function public.kho_da_nam_phieu_xoa(bigint[]) to authenticated;

revoke all on function public.xoa_phieu_giao_nhan(uuid) from public, anon;
grant execute on function public.xoa_phieu_giao_nhan(uuid) to authenticated;

select 'ok' as ket_qua, to_regprocedure('public.xoa_phieu_giao_nhan(uuid)') as ham;

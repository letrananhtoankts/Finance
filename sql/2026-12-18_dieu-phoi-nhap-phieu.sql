-- ĐIỀU PHỐI nhập được phiếu giao nhận của MỌI dự án (tạo / xác nhận nhận hàng / ký nhận / xóa),
-- và mỗi lần Điều phối thay đổi phiếu của dự án nào thì các Sale phụ trách dự án đó được thông báo.
-- Chạy trong Supabase SQL Editor. An toàn chạy lại.
--
-- Điều phối vẫn KHÔNG sửa được: bill, hao hụt, giá, danh mục, dự án, khách hàng, đơn hàng...
-- (các policy "no_write_dieu_phoi_*" ở bảng khác giữ nguyên).

-- ========== 1. Mở quyền ghi đúng các bảng của luồng phiếu giao nhận ==========
-- Xóa policy chặn Điều phối ở các bảng của luồng nhập phiếu. Policy cho phép thông thường
-- (transfer_notes_*_scoped, ...) đã cho mọi người dùng đăng nhập; note_visible() = true với Điều phối
-- nên thấy và ghi được phiếu của tất cả dự án, tất cả kho.
do $$
declare r record;
begin
  for r in
    select * from (values
      ('transfer_notes','ins'), ('transfer_notes','upd'),
      ('transfer_note_items','ins'), ('transfer_note_items','upd'),
      ('transfer_note_attachments','ins'),
      ('asset_conversions','ins'),
      ('asset_units','ins')
    ) v(t, c)
  loop
    execute format('drop policy if exists no_write_dieu_phoi_%s on public.%I', r.c, r.t);
  end loop;
end $$;
-- Xóa phiếu: chỉ qua hàm xoa_phieu_giao_nhan() bên dưới (có nhật ký + thông báo), không xóa trực tiếp được.

-- ========== 2. Bảng thông báo cho Sale ==========
create table if not exists public.thong_bao_dieu_phoi (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  user_id uuid not null,              -- Sale nhận thông báo
  actor_id uuid,
  actor_name text,
  hanh_dong text not null,            -- tao | sua | xac_nhan | xoa
  note_id uuid,
  note_code text,
  project_id uuid,
  du_an_name text,
  tom_tat text,
  da_xem boolean not null default false
);
create index if not exists thong_bao_dp_user_idx on public.thong_bao_dieu_phoi (user_id, da_xem, created_at desc);
alter table public.thong_bao_dieu_phoi enable row level security;
drop policy if exists tb_dp_select_own on public.thong_bao_dieu_phoi;
create policy tb_dp_select_own on public.thong_bao_dieu_phoi for select to authenticated
  using (user_id = (select auth.uid()));

create or replace function public.sale_da_xem_thong_bao(p_ids bigint[])
returns void language sql security definer set search_path = public as $$
  update public.thong_bao_dieu_phoi set da_xem = true
   where user_id = auth.uid() and id = any(p_ids);
$$;
revoke all on function public.sale_da_xem_thong_bao(bigint[]) from public, anon;
grant execute on function public.sale_da_xem_thong_bao(bigint[]) to authenticated;

-- ========== 3. Trigger: Điều phối đổi phiếu -> báo các Sale phụ trách dự án ==========
create or replace function public.tb_bao_sale(p_note public.transfer_notes, p_action text, p_tom_tat text)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_proj uuid;
  v_pname text;
  v_actor text;
  r record;
begin
  v_proj := coalesce(case when p_note.to_location_type = 'du_an' then p_note.to_location_id end,
                     case when p_note.from_location_type = 'du_an' then p_note.from_location_id end,
                     p_note.project_id);
  if v_proj is null then return; end if;
  select name into v_pname from public.projects where id = v_proj;
  select coalesce(full_name, email) into v_actor from public.profiles where id = auth.uid();

  for r in
    select distinct s.user_id from (
      select a.user_id from public.sale_project_assignments a where a.project_id = v_proj
      union
      select pa.user_id from public.sale_partner_assignments pa join public.projects p on p.partner_id = pa.partner_id where p.id = v_proj
    ) s
    join public.profiles pr on pr.id = s.user_id and pr.role = 'sale' and coalesce(pr.is_active, true)
    where s.user_id is distinct from auth.uid()
  loop
    -- gộp: cùng phiếu, chưa xem, trong 10 phút thì không báo lại (tránh 1 lần lưu = nhiều thông báo)
    if exists (select 1 from public.thong_bao_dieu_phoi t
                where t.user_id = r.user_id and t.note_id = p_note.id and not t.da_xem
                  and t.created_at > now() - interval '10 minutes'
                  and (t.hanh_dong = p_action or p_action = 'sua')) then
      continue;
    end if;
    insert into public.thong_bao_dieu_phoi (user_id, actor_id, actor_name, hanh_dong, note_id, note_code, project_id, du_an_name, tom_tat)
      values (r.user_id, auth.uid(), v_actor, p_action, p_note.id, p_note.code, v_proj, v_pname, p_tom_tat);
  end loop;
end $$;

create or replace function public.tg_phieu_dieu_phoi()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_note public.transfer_notes;
  v_action text;
  v_sum text;
begin
  if (select public.my_role()) is distinct from 'dieu_phoi' then
    if TG_OP = 'DELETE' then return old; end if;
    return new;
  end if;

  if TG_TABLE_NAME = 'transfer_notes' then
    if TG_OP = 'INSERT' then
      v_note := new; v_action := 'tao';
    elsif TG_OP = 'UPDATE' then
      v_note := new;
      v_action := case when old.status is distinct from new.status and new.status = 'chinh_thuc' then 'xac_nhan' else 'sua' end;
    else  -- DELETE
      v_note := old; v_action := 'xoa';
      select string_agg(c.name || ': ' || coalesce(i.sl_thuc_nhan, i.sl_xuat)::text, ' · ' order by c.sort_order)
        into v_sum
        from public.transfer_note_items i join public.categories c on c.id = i.category_id
       where i.transfer_note_id = old.id;
    end if;
  else  -- transfer_note_items: thêm / sửa / xóa dòng hàng của 1 phiếu
    select * into v_note from public.transfer_notes
     where id = case when TG_OP = 'DELETE' then old.transfer_note_id else new.transfer_note_id end;
    if not found then   -- phiếu đang bị xóa (cascade)
      if TG_OP = 'DELETE' then return old; end if;
      return new;
    end if;
    v_action := 'sua';
  end if;

  perform public.tb_bao_sale(v_note, v_action, v_sum);
  if TG_OP = 'DELETE' then return old; end if;
  return new;
end $$;

drop trigger if exists tg_dp_notes on public.transfer_notes;
create trigger tg_dp_notes after insert or update on public.transfer_notes
  for each row execute function public.tg_phieu_dieu_phoi();
-- Với DELETE cần chạy TRƯỚC khi xóa để còn đọc được dòng hàng:
drop trigger if exists tg_dp_notes_del on public.transfer_notes;
create trigger tg_dp_notes_del before delete on public.transfer_notes
  for each row execute function public.tg_phieu_dieu_phoi();
drop trigger if exists tg_dp_items on public.transfer_note_items;
create trigger tg_dp_items after insert or update or delete on public.transfer_note_items
  for each row execute function public.tg_phieu_dieu_phoi();

-- ========== 4. Hàm xóa phiếu: thêm Điều phối; Điều phối/Sale xóa thì Kho/Admin cũng được báo ==========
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
  if v_role not in ('admin','kho','sale','dieu_phoi') then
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

  -- Sale / Điều phối xóa -> Kho/Admin cần "nắm"; Admin/Kho tự xóa thì không cần báo.
  insert into public.transfer_note_deleted_log (deleted_by, deleted_by_name, deleted_by_role, du_an_name, code, note, items, kho_da_nam)
    values (auth.uid(), v_name, v_role, v_proj, v_note.code, to_jsonb(v_note), v_items, v_role not in ('sale','dieu_phoi'));

  delete from public.transport_trip_items where transfer_note_id = p_id;
  delete from public.transfer_notes where id = p_id;  -- items + attachments tự xóa theo (cascade); trigger báo Sale nếu là Điều phối

  return jsonb_build_object('code', v_note.code, 'r2_keys', v_keys);
end $$;

revoke all on function public.xoa_phieu_giao_nhan(uuid) from public, anon;
grant execute on function public.xoa_phieu_giao_nhan(uuid) to authenticated;

select 'ok' as ket_qua,
       (select count(*) from pg_trigger where tgname in ('tg_dp_notes','tg_dp_notes_del','tg_dp_items')) as so_trigger,
       (select count(*) from pg_policies where policyname like 'no_write_dieu_phoi%' and tablename in ('transfer_notes','transfer_note_items','transfer_note_attachments','asset_conversions','asset_units')) as policy_con_chan;

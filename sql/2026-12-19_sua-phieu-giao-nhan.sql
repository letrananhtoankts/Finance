-- SỬA phiếu giao nhận (Kho / Điều phối / Admin): ngày, số phiếu, nơi xuất-nhập, dòng hàng (SL, đổi/thêm/bớt chủng loại),
-- thông tin xe, xóa file đính kèm. Chạy trong Supabase SQL Editor. An toàn chạy lại.
--
-- * Phiếu Tạm và phiếu Chính thức đều sửa được. Phiếu Chính thức bắt buộc ghi lý do, và Sale phụ trách dự án được thông báo.
-- * Phiếu đã vào bill / hao hụt / trả dư / quy đổi chủng loại: KHÓA (gỡ ở nơi đó trước), giống quy tắc xóa phiếu.
-- * Mỗi lần sửa lưu nhật ký "trước - sau" (transfer_note_edit_log).
-- * Cần đã chạy các file: 2026-12-17_xoa-phieu-giao-nhan.sql và 2026-12-18_dieu-phoi-nhap-phieu.sql.

-- ========== 1. Nhật ký sửa ==========
create table if not exists public.transfer_note_edit_log (
  id bigint generated always as identity primary key,
  edited_at timestamptz not null default now(),
  edited_by uuid,
  edited_by_name text,
  edited_by_role text,
  note_id uuid,
  code text,
  ly_do text,
  truoc jsonb,
  sau jsonb
);
alter table public.transfer_note_edit_log enable row level security;
drop policy if exists tn_edit_log_select on public.transfer_note_edit_log;
create policy tn_edit_log_select on public.transfer_note_edit_log for select to authenticated
  using ((select public.my_role()) in ('admin','kho','dieu_phoi'));

-- ========== 2. Phiếu có đang bị khóa không? (trả về lý do, NULL = sửa được) ==========
create or replace function public.phieu_khoa_ly_do(p_id uuid)
returns text language plpgsql stable security definer set search_path = public as $$
declare v_code text;
begin
  select code into v_code from public.transfer_notes where id = p_id;
  if v_code is null then return 'Không tìm thấy phiếu'; end if;
  if exists (select 1 from public.billing_statement_lines where transfer_note_id = p_id)
     or exists (select 1 from public.billing_adjustments where related_transfer_note_id = p_id) then
    return format('Phiếu %s đã nằm trong bill thuê, không sửa được', v_code);
  end if;
  if exists (select 1 from public.hao_hut_statements where transfer_note_id = p_id) then
    return format('Phiếu %s đã có biên bản hao hụt, không sửa được', v_code);
  end if;
  if exists (select 1 from public.surplus_records where transfer_note_id = p_id) then
    return format('Phiếu %s đã có ghi nhận trả dư, không sửa được', v_code);
  end if;
  if exists (select 1 from public.asset_conversions c join public.transfer_note_items i on i.id = c.transfer_note_item_id where i.transfer_note_id = p_id) then
    return format('Phiếu %s đã có quy đổi chủng loại, không sửa được', v_code);
  end if;
  return null;
end $$;
revoke all on function public.phieu_khoa_ly_do(uuid) from public, anon;
grant execute on function public.phieu_khoa_ly_do(uuid) to authenticated;

-- ========== 3. Thông báo Sale: thêm tuỳ chọn không gộp (mỗi lần sửa 1 thông báo) ==========
drop function if exists public.tb_bao_sale(public.transfer_notes, text, text);
create or replace function public.tb_bao_sale(p_note public.transfer_notes, p_action text, p_tom_tat text, p_dedupe boolean default true)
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
    if p_dedupe and exists (select 1 from public.thong_bao_dieu_phoi t
                where t.user_id = r.user_id and t.note_id = p_note.id and not t.da_xem
                  and t.created_at > now() - interval '10 minutes'
                  and (t.hanh_dong = p_action or p_action = 'sua')) then
      continue;
    end if;
    insert into public.thong_bao_dieu_phoi (user_id, actor_id, actor_name, hanh_dong, note_id, note_code, project_id, du_an_name, tom_tat)
      values (r.user_id, auth.uid(), v_actor, p_action, p_note.id, p_note.code, v_proj, v_pname, p_tom_tat);
  end loop;
end $$;

-- Trigger của Điều phối: bỏ qua khi đang chạy trong hàm sửa phiếu (hàm tự báo 1 lần, có lý do)
create or replace function public.tg_phieu_dieu_phoi()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_note public.transfer_notes;
  v_action text;
  v_sum text;
begin
  if current_setting('tt.skip_tb', true) = '1' or (select public.my_role()) is distinct from 'dieu_phoi' then
    if TG_OP = 'DELETE' then return old; end if;
    return new;
  end if;

  if TG_TABLE_NAME = 'transfer_notes' then
    if TG_OP = 'INSERT' then
      v_note := new; v_action := 'tao';
    elsif TG_OP = 'UPDATE' then
      v_note := new;
      v_action := case when old.status is distinct from new.status and new.status = 'chinh_thuc' then 'xac_nhan' else 'sua' end;
    else
      v_note := old; v_action := 'xoa';
      select string_agg(c.name || ': ' || coalesce(i.sl_thuc_nhan, i.sl_xuat)::text, ' · ' order by c.sort_order)
        into v_sum
        from public.transfer_note_items i join public.categories c on c.id = i.category_id
       where i.transfer_note_id = old.id;
    end if;
  else
    select * into v_note from public.transfer_notes
     where id = case when TG_OP = 'DELETE' then old.transfer_note_id else new.transfer_note_id end;
    if not found then
      if TG_OP = 'DELETE' then return old; end if;
      return new;
    end if;
    v_action := 'sua';
  end if;

  perform public.tb_bao_sale(v_note, v_action, v_sum);
  if TG_OP = 'DELETE' then return old; end if;
  return new;
end $$;

-- ========== 4. Hàm sửa phiếu ==========
-- p_note: {code, ngay_ky, from_location_type, from_location_id, to_location_type, to_location_id, nguoi_giao, quan_ly_xuat,
--          nha_xe_id, bien_so, loai_xe_id, loai_xe_khac, company_vehicle_id, transport_fee}
-- p_items: [{id|null, category_id, sl_xuat, sl_thuc_nhan}]  (dòng có id nhưng không còn trong mảng sẽ bị xóa)
create or replace function public.sua_phieu_giao_nhan(p_id uuid, p_note jsonb, p_items jsonb, p_ly_do text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_old public.transfer_notes%rowtype;
  v_new public.transfer_notes%rowtype;
  v_role text;
  v_name text;
  v_khoa text;
  v_truoc jsonb;
  v_ct boolean;
  v_ft text; v_fid uuid; v_tt text; v_tid uuid;
  v_dir public.transfer_direction;
  v_proj uuid;
  v_it jsonb;
  v_old_it public.transfer_note_items%rowtype;
  v_new_id uuid;
  v_ids uuid[] := '{}';
  v_tom text;
  v_changes text[] := '{}';
  v_n_old int; v_n_new int;
begin
  v_role := (select public.my_role());
  if v_role not in ('admin','kho','dieu_phoi') then
    raise exception 'Chỉ Admin, Kho hoặc Điều phối được sửa phiếu giao nhận';
  end if;

  select * into v_old from public.transfer_notes where id = p_id for update;
  if not found then raise exception 'Không tìm thấy phiếu (có thể đã bị xóa)'; end if;
  if not public.note_visible(v_old.project_id, v_old.from_location_type, v_old.from_location_id, v_old.to_location_type, v_old.to_location_id) then
    raise exception 'Không có quyền với phiếu này';
  end if;
  v_khoa := public.phieu_khoa_ly_do(p_id);
  if v_khoa is not null then raise exception '%', v_khoa; end if;

  v_ct := (v_old.status::text = 'chinh_thuc');
  if v_ct and length(trim(coalesce(p_ly_do, ''))) < 3 then
    raise exception 'Phiếu Chính thức: phải ghi lý do sửa';
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Phiếu phải có ít nhất 1 dòng hàng';
  end if;

  select coalesce(full_name, email) into v_name from public.profiles where id = auth.uid();
  v_truoc := jsonb_build_object('note', to_jsonb(v_old),
    'items', (select coalesce(jsonb_agg(to_jsonb(i) order by i.id), '[]'::jsonb) from public.transfer_note_items i where i.transfer_note_id = p_id));

  perform set_config('tt.skip_tb', '1', true);   -- tắt trigger báo Điều phối: hàm này tự báo

  -- nơi xuất / nhập
  v_ft := coalesce(p_note->>'from_location_type', v_old.from_location_type);
  v_fid := coalesce(nullif(p_note->>'from_location_id','')::uuid, v_old.from_location_id);
  v_tt := coalesce(p_note->>'to_location_type', v_old.to_location_type);
  v_tid := coalesce(nullif(p_note->>'to_location_id','')::uuid, v_old.to_location_id);
  if v_ft not in ('kho','du_an') or v_tt not in ('kho','du_an') then raise exception 'Nơi xuất/nhập không hợp lệ'; end if;
  if v_ft = v_tt and v_fid = v_tid then raise exception 'Nơi xuất và Nơi nhập không được trùng nhau'; end if;
  v_dir := (case when v_ft = 'kho' and v_tt = 'du_an' then 'xuat_du_an'
                 when v_ft = 'du_an' and v_tt = 'kho' then 'nhap_kho'
                 else 'dieu_chuyen_kho' end)::public.transfer_direction;
  v_proj := case when v_ft = 'du_an' then v_fid when v_tt = 'du_an' then v_tid else null end;

  update public.transfer_notes set
    code = coalesce(nullif(trim(p_note->>'code'), ''), code),
    ngay_ky = coalesce(nullif(p_note->>'ngay_ky','')::date, ngay_ky),
    direction = v_dir,
    from_location_type = v_ft, from_location_id = v_fid,
    to_location_type = v_tt, to_location_id = v_tid,
    project_id = v_proj,
    nguoi_giao = p_note->>'nguoi_giao',
    quan_ly_xuat = p_note->>'quan_ly_xuat',
    nha_xe_id = nullif(p_note->>'nha_xe_id','')::uuid,
    bien_so = nullif(p_note->>'bien_so',''),
    loai_xe_id = nullif(p_note->>'loai_xe_id','')::uuid,
    loai_xe_khac = nullif(p_note->>'loai_xe_khac',''),
    company_vehicle_id = nullif(p_note->>'company_vehicle_id','')::uuid,
    transport_fee = nullif(p_note->>'transport_fee','')::numeric
  where id = p_id
  returning * into v_new;

  -- dòng hàng: cập nhật theo id, thêm dòng mới, xóa dòng không còn
  for v_it in select * from jsonb_array_elements(p_items) loop
    if coalesce(v_it->>'id','') <> '' then
      select * into v_old_it from public.transfer_note_items where id = (v_it->>'id')::uuid and transfer_note_id = p_id;
      if not found then raise exception 'Dòng hàng không thuộc phiếu này'; end if;
      update public.transfer_note_items set
        category_id = (v_it->>'category_id')::uuid,
        sl_xuat = (v_it->>'sl_xuat')::numeric,
        sl_thuc_nhan = case when v_ct then coalesce(nullif(v_it->>'sl_thuc_nhan','')::numeric, sl_thuc_nhan, (v_it->>'sl_xuat')::numeric) else sl_thuc_nhan end
      where id = v_old_it.id;
      v_ids := v_ids || v_old_it.id;
    else
      insert into public.transfer_note_items (transfer_note_id, category_id, sl_xuat, sl_thuc_nhan, tinh_trang, qty_thanh_ly, qty_tra_lai)
      values (p_id, (v_it->>'category_id')::uuid, (v_it->>'sl_xuat')::numeric,
              case when v_ct then coalesce(nullif(v_it->>'sl_thuc_nhan','')::numeric, (v_it->>'sl_xuat')::numeric) else null end,
              case when v_ct then 'Mới' else null end, 0, 0)
      returning id into v_new_id;
      v_ids := v_ids || v_new_id;
    end if;
  end loop;
  delete from public.transfer_note_items where transfer_note_id = p_id and not (id = any(v_ids));

  -- tóm tắt thay đổi (cho thông báo)
  if v_old.code is distinct from v_new.code then v_changes := v_changes || format('số phiếu %s → %s', v_old.code, v_new.code); end if;
  if v_old.ngay_ky is distinct from v_new.ngay_ky then v_changes := v_changes || format('ngày %s → %s', to_char(v_old.ngay_ky,'DD/MM/YYYY'), to_char(v_new.ngay_ky,'DD/MM/YYYY')); end if;
  if (v_old.from_location_id, v_old.to_location_id) is distinct from (v_new.from_location_id, v_new.to_location_id) then v_changes := v_changes || 'đổi nơi xuất/nhập'::text; end if;
  if (select coalesce(jsonb_agg(to_jsonb(i) - 'id' order by i.category_id::text, i.sl_xuat), '[]'::jsonb) from public.transfer_note_items i where i.transfer_note_id = p_id)
     is distinct from (select coalesce(jsonb_agg(x - 'id' order by x->>'category_id', (x->>'sl_xuat')::numeric), '[]'::jsonb) from jsonb_array_elements(v_truoc->'items') x) then
    v_changes := v_changes || 'sửa dòng hàng / số lượng'::text;
  end if;
  v_tom := trim(both ' ·' from concat_ws(' · ', nullif(array_to_string(v_changes, ', '), ''), nullif('Lý do: ' || trim(coalesce(p_ly_do,'')), 'Lý do: ')));

  insert into public.transfer_note_edit_log (edited_by, edited_by_name, edited_by_role, note_id, code, ly_do, truoc, sau)
  values (auth.uid(), v_name, v_role, p_id, v_new.code, nullif(trim(coalesce(p_ly_do,'')), ''), v_truoc,
    jsonb_build_object('note', to_jsonb(v_new),
      'items', (select coalesce(jsonb_agg(to_jsonb(i) order by i.id), '[]'::jsonb) from public.transfer_note_items i where i.transfer_note_id = p_id)));

  -- báo Sale phụ trách: phiếu Chính thức (Kho/Điều phối/Admin sửa) hoặc bất kỳ sửa nào của Điều phối
  if v_ct or v_role = 'dieu_phoi' then
    perform public.tb_bao_sale(v_new, 'sua', v_tom, false);
    if (v_old.project_id is distinct from v_new.project_id) and v_old.project_id is not null then
      perform public.tb_bao_sale(v_old, 'sua', v_tom || ' (phiếu đã chuyển sang dự án khác)', false);
    end if;
  end if;

  return jsonb_build_object('code', v_new.code);
end $$;
revoke all on function public.sua_phieu_giao_nhan(uuid, jsonb, jsonb, text) from public, anon;
grant execute on function public.sua_phieu_giao_nhan(uuid, jsonb, jsonb, text) to authenticated;

-- ========== 5. Xóa 1 file đính kèm của phiếu (trả r2_key để client xóa file trên Cloudflare) ==========
create or replace function public.xoa_file_phieu(p_att_id uuid)
returns text language plpgsql security definer set search_path = public as $$
declare v_key text; v_note uuid; v_n public.transfer_notes%rowtype;
begin
  if (select public.my_role()) not in ('admin','kho','dieu_phoi') then
    raise exception 'Chỉ Admin, Kho hoặc Điều phối được xóa file đính kèm';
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

select 'ok' as ket_qua,
  to_regprocedure('public.sua_phieu_giao_nhan(uuid,jsonb,jsonb,text)') as ham_sua,
  to_regprocedure('public.phieu_khoa_ly_do(uuid)') as ham_khoa,
  to_regprocedure('public.xoa_file_phieu(uuid)') as ham_xoa_file;

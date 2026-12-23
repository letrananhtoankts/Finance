-- 2026-12-23: SALE được SỬA phiếu giao nhận ĐÃ XÁC NHẬN (Chính thức) của dự án mình phụ trách.
-- Bắt buộc ghi lý do. Mỗi lần sửa tự gửi thông báo cho KHO + ĐIỀU PHỐI (kèm số lượng đổi: "RL1.5 100 → 120") vì tồn kho sẽ nhảy số.
-- Các khóa cũ vẫn giữ: phiếu đã vào bill / hao hụt / trả dư / quy đổi thì không sửa được; mọi lần sửa ghi vào nhật ký sửa phiếu.
-- Chạy trong Supabase SQL Editor (thay bản hàm sua_phieu_giao_nhan hiện tại + thêm hàm báo Kho/Điều phối). An toàn chạy lại.

create or replace function public.tb_bao_kho_dp(p_note public.transfer_notes, p_action text, p_tom_tat text)
returns void language plpgsql security definer set search_path = public as $fn$
declare
  v_proj uuid; v_pname text; v_actor text; r record;
begin
  v_proj := coalesce(case when p_note.to_location_type = 'du_an' then p_note.to_location_id end,
                     case when p_note.from_location_type = 'du_an' then p_note.from_location_id end,
                     p_note.project_id);
  select name into v_pname from public.projects where id = v_proj;
  select coalesce(full_name, email) into v_actor from public.profiles where id = auth.uid();
  for r in select id from public.profiles where role in ('kho','dieu_phoi') and coalesce(is_active, true) and id is distinct from auth.uid() loop
    insert into public.thong_bao_dieu_phoi (user_id, actor_id, actor_name, hanh_dong, note_id, note_code, project_id, du_an_name, tom_tat)
    values (r.id, auth.uid(), v_actor, p_action, p_note.id, p_note.code, v_proj, v_pname, p_tom_tat);
  end loop;
end $fn$;
revoke all on function public.tb_bao_kho_dp(public.transfer_notes, text, text) from public, anon, authenticated;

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
  v_qty text;
begin
  v_role := (select public.my_role());
  if v_role not in ('admin','kho','dieu_phoi','sale') then
    raise exception 'Vai trò của bạn không được sửa phiếu giao nhận';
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
  if v_role = 'sale' and not public.note_visible(v_proj, v_ft, v_fid, v_tt, v_tid) then
    raise exception 'Nơi xuất/nhập phải thuộc dự án bạn phụ trách';
  end if;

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
              case when v_ct then 'Cũ' else null end, 0, 0)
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
  -- chênh lệch số lượng từng dòng (số thực nhận nếu có, không thì SL xuất) — để Kho/Điều phối biết tồn kho nhảy thế nào
  select string_agg(x.txt, '; ' order by x.txt) into v_qty from (
    select format('%s %s → %s', coalesce(cn.code, co.code), trim_scale(coalesce(o.q, 0))::text, trim_scale(coalesce(n.q, 0))::text) as txt
      from (select (e->>'id')::uuid as id, (e->>'category_id')::uuid as cat,
                   coalesce(nullif(e->>'sl_thuc_nhan','')::numeric, (e->>'sl_xuat')::numeric) as q
              from jsonb_array_elements(v_truoc->'items') e) o
      full join (select i.id, i.category_id as cat, coalesce(i.sl_thuc_nhan, i.sl_xuat) as q
                   from public.transfer_note_items i where i.transfer_note_id = p_id) n on n.id = o.id
      left join public.categories co on co.id = o.cat
      left join public.categories cn on cn.id = n.cat
     where o.q is distinct from n.q or o.cat is distinct from n.cat
  ) x;
  if v_qty is not null then v_changes := array_append(v_changes, 'SL: ' || v_qty); end if;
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

  -- Sale sửa phiếu ĐÃ XÁC NHẬN: tồn kho sẽ đổi -> báo Kho + Điều phối
  if v_role = 'sale' and v_ct then
    perform public.tb_bao_kho_dp(v_new, 'sale_sua', v_tom);
  end if;

  return jsonb_build_object('code', v_new.code);
end $$;
revoke all on function public.sua_phieu_giao_nhan(uuid, jsonb, jsonb, text) from public, anon;
grant execute on function public.sua_phieu_giao_nhan(uuid, jsonb, jsonb, text) to authenticated;

-- Hao hụt: cho Sale sửa phiếu + đánh dấu Tranh chấp (trong phạm vi dự án Sale được xem).
-- Sale KHÔNG được: duyệt "Khách đồng ý — trừ số lượng", "Hoàn về chờ phản hồi", sửa phiếu đã được khách đồng ý.
-- Chạy 1 lần trong Supabase SQL Editor. Chạy lại nhiều lần không sao. Không đổi dữ liệu.

create or replace function public.sua_hao_hut(p_id uuid, p_lines jsonb, p_note text, p_ngay date)
returns void language plpgsql security definer set search_path = public as $$
declare
  st public.hao_hut_statements%rowtype;
  l jsonb; v_amount numeric := 0; v_vat numeric; v_line numeric;
begin
  if (select my_role()) not in ('admin', 'kho', 'ke_toan', 'sale') then raise exception 'Không có quyền sửa phiếu hao hụt'; end if;
  select * into st from public.hao_hut_statements where id = p_id for update;
  if not found then raise exception 'Không tìm thấy phiếu hao hụt'; end if;
  if (select my_role()) = 'sale' and st.customer_response_status = 'dong_y' then raise exception 'Phiếu khách đã đồng ý (đã trừ số lượng), Sale không sửa được — nhờ Kho / Kế toán'; end if;
  if not public.project_visible(st.project_id) then raise exception 'Không có quyền với dự án này'; end if;
  if st.paid_at is not null or st.cong_no_status <> 'chua_thu' then raise exception 'Phiếu đã thu tiền, không sửa được'; end if;
  if p_lines is null or jsonb_typeof(p_lines) <> 'array' or jsonb_array_length(p_lines) = 0 then raise exception 'Phiếu cần ít nhất 1 dòng'; end if;

  delete from public.hao_hut_lines where statement_id = p_id;
  for l in select * from jsonb_array_elements(p_lines) loop
    if (l->>'qty')::numeric <= 0 or (l->>'ref_price')::numeric <= 0 or (l->>'negotiated_pct')::numeric < 0 or (l->>'negotiated_pct')::numeric > 100 then
      raise exception 'Dòng không hợp lệ (SL > 0, giá > 0, %% còn lại 0–100)';
    end if;
    v_line := (l->>'qty')::numeric * (l->>'ref_price')::numeric * (l->>'negotiated_pct')::numeric / 100;
    insert into public.hao_hut_lines (statement_id, category_id, qty, ref_price, negotiated_pct, amount)
    values (p_id, (l->>'category_id')::uuid, (l->>'qty')::numeric, (l->>'ref_price')::numeric, (l->>'negotiated_pct')::numeric, v_line);
    v_amount := v_amount + v_line;
  end loop;
  v_vat := v_amount * st.vat_rate / 100;
  update public.hao_hut_statements
     set amount = v_amount, vat_amount = v_vat, total = v_amount + v_vat,
         note = nullif(trim(coalesce(p_note, '')), ''),
         ngay_hieu_luc = coalesce(p_ngay, ngay_hieu_luc),
         category_id = null, qty = null, ref_price = null, negotiated_pct = null   -- dữ liệu cũ 1 dòng đã chuyển hết sang hao_hut_lines
   where id = p_id;
end $$;
revoke all on function public.sua_hao_hut(uuid, jsonb, text, date) from public;
grant execute on function public.sua_hao_hut(uuid, jsonb, text, date) to authenticated;

-- 3) Phản hồi của khách: dong_y = duyệt (trừ SL từ ngày p_ngay), tranh_chap, cho_phan_hoi = hoàn lại
create or replace function public.phan_hoi_hao_hut(p_id uuid, p_status text, p_ngay date default null)
returns void language plpgsql security definer set search_path = public as $$
declare st public.hao_hut_statements%rowtype;
begin
  if (select my_role()) not in ('admin', 'kho', 'ke_toan', 'sale') then raise exception 'Không có quyền cập nhật phản hồi hao hụt'; end if;
  if p_status not in ('cho_phan_hoi', 'dong_y', 'tranh_chap') then raise exception 'Trạng thái không hợp lệ'; end if;
  select * into st from public.hao_hut_statements where id = p_id for update;
  if not found then raise exception 'Không tìm thấy phiếu hao hụt'; end if;
  -- Sale chỉ được đánh dấu "Tranh chấp" cho phiếu đang chờ phản hồi; duyệt trừ số lượng / hoàn lại là việc của Kho / Kế toán / Admin
  if (select my_role()) = 'sale' and not (p_status = 'tranh_chap' and st.customer_response_status = 'cho_phan_hoi') then
    raise exception 'Sale chỉ được đánh dấu Tranh chấp cho phiếu đang chờ phản hồi';
  end if;
  if not public.project_visible(st.project_id) then raise exception 'Không có quyền với dự án này'; end if;
  if p_status = 'dong_y' and p_ngay is null and st.ngay_hieu_luc is null then raise exception 'Chọn ngày bắt đầu trừ số lượng'; end if;
  update public.hao_hut_statements
     set customer_response_status = p_status,
         responded_at = case when p_status = 'cho_phan_hoi' then null else now() end,
         ngay_hieu_luc = coalesce(p_ngay, ngay_hieu_luc)
   where id = p_id;
end $$;
revoke all on function public.phan_hoi_hao_hut(uuid, text, date) from public;
grant execute on function public.phan_hoi_hao_hut(uuid, text, date) to authenticated;

select 'ok' as ket_qua;

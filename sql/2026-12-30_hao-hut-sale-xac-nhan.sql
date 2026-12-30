-- Sale được bấm 'Khách đồng ý' / 'Hoàn về chờ phản hồi' hao hụt (chỉ với dự án sale được xem)
create or replace function public.phan_hoi_hao_hut(p_id uuid, p_status text, p_ngay date default null)
returns void language plpgsql security definer set search_path = public as $$
declare st public.hao_hut_statements%rowtype;
begin
  if (select my_role()) not in ('admin', 'kho', 'ke_toan', 'sale') then raise exception 'Không có quyền cập nhật phản hồi hao hụt'; end if;
  if p_status not in ('cho_phan_hoi', 'dong_y') then raise exception 'Trạng thái không hợp lệ'; end if;
  select * into st from public.hao_hut_statements where id = p_id for update;
  if not found then raise exception 'Không tìm thấy phiếu hao hụt'; end if;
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

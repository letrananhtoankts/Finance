-- Hàng gửi (kho tạm): thêm "Trả lại dự án" cho hàng hư hỏng + cho Kho / Điều phối ghi xuất trả.
-- Chạy 1 lần trong Supabase SQL Editor (an toàn chạy lại).
--
-- 1) Cột hanh_dong: thanh_ly | tra_chu | tra_du_an. Dòng cũ tự gán theo loai (hu_hong → thanh_ly, ngoai → tra_chu).
--    tra_du_an chỉ dùng cho hàng hư hỏng (hu_hong): hàng đưa lại cho dự án, cộng lại vào số liệu tài sản của dự án, KHÔNG tính bill.
-- 2) Quyền ghi: admin, sale (dự án được gán), kho, dieu_phoi.
-- 3) Chặn xuất vượt số còn ở kho tạm (kiểm ở server, không chỉ ở giao diện).

alter table public.hang_gui_xu_ly add column if not exists hanh_dong text;
update public.hang_gui_xu_ly set hanh_dong = case loai when 'hu_hong' then 'thanh_ly' else 'tra_chu' end where hanh_dong is null;
alter table public.hang_gui_xu_ly drop constraint if exists hang_gui_xu_ly_hanh_dong_check;
alter table public.hang_gui_xu_ly add constraint hang_gui_xu_ly_hanh_dong_check check (
  hanh_dong is null
  or (hanh_dong = 'thanh_ly' and loai = 'hu_hong')
  or (hanh_dong = 'tra_du_an' and loai = 'hu_hong')
  or (hanh_dong = 'tra_chu' and loai = 'ngoai')
);

drop policy if exists hang_gui_xu_ly_insert on public.hang_gui_xu_ly;
create policy hang_gui_xu_ly_insert on public.hang_gui_xu_ly for insert to authenticated
  with check ((select my_role()) in ('admin', 'sale', 'kho', 'dieu_phoi') and project_visible(project_id));
drop policy if exists hang_gui_xu_ly_delete on public.hang_gui_xu_ly;
create policy hang_gui_xu_ly_delete on public.hang_gui_xu_ly for delete to authenticated
  using ((select my_role()) in ('admin', 'sale', 'kho', 'dieu_phoi') and project_visible(project_id));

drop policy if exists hang_gui_files_insert on public.hang_gui_files;
create policy hang_gui_files_insert on public.hang_gui_files for insert to authenticated
  with check ((select my_role()) in ('admin', 'sale', 'kho', 'dieu_phoi')
    and exists (select 1 from public.hang_gui_xu_ly x where x.id = xu_ly_id and project_visible(x.project_id)));
drop policy if exists hang_gui_files_delete on public.hang_gui_files;
create policy hang_gui_files_delete on public.hang_gui_files for delete to authenticated
  using ((select my_role()) in ('admin', 'sale', 'kho', 'dieu_phoi')
    and exists (select 1 from public.hang_gui_xu_ly x where x.id = xu_ly_id and project_visible(x.project_id)));

-- Chặn xuất vượt số còn: Đã gửi (phiếu chính thức dự án → kho) − tổng đã xử lý cùng dự án / chủng loại / loại
create or replace function public.tg_hang_gui_kiem_so() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_gui numeric; v_xl numeric;
begin
  select coalesce(sum(case when new.loai = 'hu_hong' then i.qty_thanh_ly else i.qty_tra_lai end), 0) into v_gui
    from public.transfer_notes n join public.transfer_note_items i on i.transfer_note_id = n.id
   where n.status = 'chinh_thuc' and n.from_location_type = 'du_an' and n.from_location_id = new.project_id
     and n.to_location_type = 'kho' and i.category_id = new.category_id;
  select coalesce(sum(so_luong), 0) into v_xl from public.hang_gui_xu_ly
   where project_id = new.project_id and category_id = new.category_id and loai = new.loai;
  if new.so_luong > v_gui - v_xl then
    raise exception 'Kho tạm của dự án chỉ còn % — không xuất được %', trim_scale(v_gui - v_xl), trim_scale(new.so_luong);
  end if;
  return new;
end $$;
drop trigger if exists tg_hang_gui_kiem_so on public.hang_gui_xu_ly;
create trigger tg_hang_gui_kiem_so before insert on public.hang_gui_xu_ly
  for each row execute function public.tg_hang_gui_kiem_so();

select hanh_dong, count(*) as so_dong from public.hang_gui_xu_ly group by 1;

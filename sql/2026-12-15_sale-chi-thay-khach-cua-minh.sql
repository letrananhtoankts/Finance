-- 2026-12-15: Sale chỉ thấy (và sửa) khách hàng do mình lập / được gắn (tạm thời).
-- Dự án đã giới hạn sẵn (project_visible). File này giới hạn nốt bảng khách hàng (partners).
-- Admin, Kế toán, Kho, BGĐ, Điều phối: thấy tất cả như cũ.
-- Sale mới lập khách hàng -> trigger có sẵn tự gắn cho người lập => thấy ngay.
-- Sale cũng thấy khách hàng nếu được gắn một dự án thuộc khách đó.
-- Muốn cho sale khác thấy 1 khách: Người dùng -> gắn khách hàng cho sale (admin).
-- An toàn khi chạy lại, không xóa dữ liệu.

drop policy if exists partners_select_authenticated on public.partners;
create policy partners_select_authenticated on public.partners for select
  using ((select auth.uid()) is not null and public.partner_visible(id));

drop policy if exists partners_update_authenticated on public.partners;
create policy partners_update_authenticated on public.partners for update
  using ((select auth.uid()) is not null and public.partner_visible(id));

-- Kiểm tra: khách hàng chưa gắn cho sale nào (sale sẽ không thấy, admin gắn lại nếu cần)
select p.name from public.partners p
where not exists (select 1 from public.sale_partner_assignments a where a.partner_id = p.id)
order by p.name;

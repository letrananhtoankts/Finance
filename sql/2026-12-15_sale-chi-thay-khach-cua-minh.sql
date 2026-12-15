-- 2026-12-15: Sale chỉ thấy (và sửa) khách hàng do mình lập / được gắn (tạm thời).
-- Dự án đã giới hạn sẵn (project_visible). File này giới hạn nốt bảng khách hàng (partners).
-- Admin, Kế toán, Kho, BGĐ, Điều phối: thấy tất cả như cũ.
-- Sale mới lập khách hàng -> trigger có sẵn tự gắn cho người lập => thấy ngay.
-- Sale cũng thấy khách hàng nếu được gắn một dự án thuộc khách đó.
-- Muốn cho sale khác thấy 1 khách: Người dùng -> gắn khách hàng cho sale (admin).
-- An toàn khi chạy lại, không xóa dữ liệu.

-- Bước 1: gắn bù khách hàng cho sale đang giữ dự án của khách đó
-- (các khách lập trước khi cơ chế tự gắn hoạt động chỉ được gắn dự án, chưa gắn khách).
insert into public.sale_partner_assignments (user_id, partner_id)
select distinct b.user_id, pr.partner_id
from public.sale_project_assignments b
join public.projects pr on pr.id = b.project_id
join public.profiles u on u.id = b.user_id and u.role = 'sale'
where pr.partner_id is not null
  and not exists (select 1 from public.sale_partner_assignments a where a.user_id = b.user_id and a.partner_id = pr.partner_id);

-- Bước 2: giới hạn quyền xem/sửa khách hàng
drop policy if exists partners_select_authenticated on public.partners;
create policy partners_select_authenticated on public.partners for select
  using ((select auth.uid()) is not null and public.partner_visible(id));

drop policy if exists partners_update_authenticated on public.partners;
create policy partners_update_authenticated on public.partners for update
  using ((select auth.uid()) is not null and public.partner_visible(id));

-- Kiểm tra: khách hàng chưa gắn cho sale nào (chỉ admin/kế toán... thấy; gắn lại ở Người dùng nếu cần)
select p.name from public.partners p
where not exists (select 1 from public.sale_partner_assignments a where a.partner_id = p.id)
order by p.name;

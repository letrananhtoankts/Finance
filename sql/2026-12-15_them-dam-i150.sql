-- 2026-12-15: Thêm 3 chủng loại Giáo H còn thiếu so với phiếu: Dầm I 150 L=3600 / 4000 / 6000.
-- Các chủng loại khác trong phiếu đã có sẵn (chỉ khác cách gọi tên), KHÔNG đổi tên.
-- !!! ref_value (giá trị quy đổi hao hụt) và weight_kg dưới đây là SỐ ƯỚC TÍNH nội suy từ
-- Dầm I150 L=3000 và L=3400 (437.500 đ/m, 15 kg/m). Anh sửa lại số đúng trước khi chạy.
-- An toàn khi chạy lại (không tạo trùng).

insert into public.categories (group_id, code, name, unit, ref_value, sort_order, weight_kg, coating)
select 'C', v.code, v.name, 'Cây', v.ref_value, v.s, v.w, 'Sơn dầu'
from (values
  ('DAMI3600','Dầm I 150, L=3600',1537500,9,53.0),
  ('DAMI4000','Dầm I 150, L=4000',1712500,10,59.0),
  ('DAMI6000','Dầm I 150, L=6000',2587500,11,89.0)
) as v(code,name,ref_value,s,w)
where not exists (select 1 from public.categories c where c.code = v.code);

refresh materialized view public.asset_summary;

select code, name, unit, ref_value, weight_kg, sort_order from public.categories where group_id='C' order by sort_order;

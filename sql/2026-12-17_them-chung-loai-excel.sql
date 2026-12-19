-- 2026-12-17: Thêm 6 chủng loại có trong file Excel tồn kho 15/12/2026 nhưng chưa có trong app:
-- Dầm I 150 L=2500 / 3600 / 4000 / 5000 / 6000 và Cùm chết D49.
-- Khối lượng (weight_kg) lấy theo cột kg/đv trong Excel.
-- ref_value (giá trị quy đổi hao hụt) của Dầm I là SỐ ƯỚC TÍNH nội suy theo 437.500 đ/m từ L=3000 và L=3400;
-- Cùm chết D49 lấy bằng Cùm xoay D49 (25.000). Sửa lại ở màn Danh mục nếu có giá chính thức.
-- An toàn khi chạy lại (không tạo trùng).
insert into public.categories (group_id, code, name, unit, ref_value, sort_order, weight_kg, coating)
select v.g, v.code, v.name, v.unit, v.ref_value, v.s, v.w, v.coat
from (values
  ('C','DAMI2500','Dầm I 150, L=2500','Cây',1056250,9, 32.5,'Sơn dầu'),
  ('C','DAMI3600','Dầm I 150, L=3600','Cây',1537500,10,52.0,'Sơn dầu'),
  ('C','DAMI4000','Dầm I 150, L=4000','Cây',1712500,11,60.0,'Sơn dầu'),
  ('C','DAMI5000','Dầm I 150, L=5000','Cây',2150000,12,65.0,'Sơn dầu'),
  ('C','DAMI6000','Dầm I 150, L=6000','Cây',2587500,13,75.0,'Sơn dầu'),
  ('E','CC49','Cùm chết D49','Cái',25000,8,0.6,'Xi mạ')
) as v(g,code,name,unit,ref_value,s,w,coat)
where not exists (select 1 from public.categories c where c.code = v.code);

refresh materialized view public.asset_summary;

select group_id, code, name, unit, ref_value, weight_kg, sort_order from public.categories where code like 'DAMI%' or code = 'CC49' order by group_id, sort_order;

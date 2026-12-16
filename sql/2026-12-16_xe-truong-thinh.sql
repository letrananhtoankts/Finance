-- Xe Trường Thịnh + khai báo xe thuê ngoài trên phiếu giao nhận.
-- Chạy trong Supabase SQL Editor. An toàn chạy lại nhiều lần.

-- 1) Phiếu: thêm ô "loại xe khác" (khi xe thuê ngoài không nằm trong danh mục loại xe)
alter table transfer_notes add column if not exists loai_xe_khac text;

-- 2) Loại xe cho 4 xe Trường Thịnh (nếu danh mục loại xe của anh khác, đổi tên ở mục Danh mục sau)
insert into vehicle_types (name)
select v from (values ('Xe cẩu 11T và 6T'), ('Xe thùng 6m 1T8')) t(v)
where not exists (select 1 from vehicle_types where name = t.v);

-- 3) Xe Trường Thịnh: chỉ còn 4 xe thật. Xe test cũ: xóa nếu chưa dùng trong phiếu nào.
delete from company_vehicles cv
where cv.ghi_chu like '%dữ liệu test%'
  and not exists (select 1 from transfer_notes n where n.company_vehicle_id = cv.id);

insert into company_vehicles (bien_so, loai_xe_id, ghi_chu)
select b.bien_so, (select id from vehicle_types where name = b.loai limit 1), 'Xe Trường Thịnh'
from (values
  ('50H-906.54', 'Xe cẩu 11T và 6T'),
  ('50H-907.80', 'Xe cẩu 11T và 6T'),
  ('50H-768.42', 'Xe cẩu 11T và 6T'),
  ('50H-916.67', 'Xe thùng 6m 1T8')
) b(bien_so, loai)
where not exists (select 1 from company_vehicles where bien_so = b.bien_so);

-- Kiểm tra
select bien_so, (select name from vehicle_types where id = loai_xe_id) as loai_xe, ghi_chu from company_vehicles order by bien_so;

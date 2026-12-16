-- Xe Trường Thịnh không gắn cố định với 1 loại xe nữa: loại xe / tải trọng chọn trên từng phiếu.
-- An toàn chạy lại nhiều lần.

-- 1) Bỏ loại xe cố định của 4 xe Trường Thịnh
update company_vehicles set loai_xe_id = null where ghi_chu = 'Xe Trường Thịnh';

-- 2) Loại xe / tải trọng để chọn (anh gửi danh mục đầy đủ thì em thêm/sửa sau)
insert into vehicle_types (name)
select v from (values ('Xe cẩu 11 tấn'), ('Xe cẩu 6 tấn')) t(v)
where not exists (select 1 from vehicle_types where name = t.v);

-- 3) Bỏ loại gộp "Xe cẩu 11T và 6T" nếu chưa dùng ở đâu
delete from vehicle_types vt
where vt.name = 'Xe cẩu 11T và 6T'
  and not exists (select 1 from transfer_notes n where n.loai_xe_id = vt.id)
  and not exists (select 1 from company_vehicles c where c.loai_xe_id = vt.id);

select name from vehicle_types order by name;

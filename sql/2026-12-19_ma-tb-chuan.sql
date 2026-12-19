-- 2026-12-19: Chuẩn hóa mã thiết bị theo file MA_TB.xlsx
--  1) Thêm cột categories.ma_tb (Mã TB chuẩn: RL1.0, H3, I2.5…). Cột `code` cũ GIỮ NGUYÊN để không ảnh hưởng dữ liệu/báo cáo cũ.
--  2) Thêm 3 chủng loại còn thiếu: Ống tuýp D49 L=1500, Dầm I 150 L=1250, Dầm I 150 L=2000.
--     Trị giá đền bù (ref_value) của 3 mã mới là SỐ ƯỚC TÍNH theo đơn giá/kg của mã cùng loại — sửa lại ở Danh mục nếu có giá chính thức.
--  3) Cập nhật trọng lượng (weight_kg) theo file cho toàn bộ 58 mã (các số Tấn trên Tổng quan sẽ đổi theo).
--  4) Sắp lại thứ tự hiển thị Dầm I và Ống tuýp theo chiều dài.
-- An toàn khi chạy lại.

alter table public.categories add column if not exists ma_tb text;
create unique index if not exists categories_ma_tb_key on public.categories (ma_tb) where ma_tb is not null;

-- (2) 3 chủng loại mới
insert into public.categories (group_id, code, name, unit, ref_value, sort_order, weight_kg, coating, is_convertible)
select v.g, v.code, v.name, v.unit, v.ref_value, v.s, v.w, v.coat, v.conv
from (values
  ('D','OT1500',  'Ống tuýp D49x2.0, L=1500','Cây',  70000, 13, 3.5, 'Kẽm lạnh', true),
  ('C','DAMI1250','Dầm I 150, L=1250',       'Cây', 680000,  6, 23.5,'Sơn dầu',  false),
  ('C','DAMI2000','Dầm I 150, L=2000',       'Cây', 940000,  8, 32.5,'Sơn dầu',  false)
) as v(g,code,name,unit,ref_value,s,w,coat,conv)
where not exists (select 1 from public.categories c where c.code = v.code);

-- (1)+(3) Mã TB chuẩn + trọng lượng theo file: (mã trong file, mã cũ trong app, kg)
update public.categories c
set ma_tb = m.ma_tb, weight_kg = m.w
from (values
  ('GG1.7','GGH',13),
  ('GG1.7NN','GGHKN',15),
  ('CK1.96','CHEO',2.8),
  ('MAM','MAM',14),
  ('THANG','THANG',24),
  ('T1.5','OT1500',3.5),
  ('T3','OT3000',7),
  ('T6','OT6000',14),
  ('CUM','CX49',0.6),
  ('CUMCHET','CC49',0.6),
  ('U34','KU34',2),
  ('D34','KD34',2.1),
  ('U38','KU38',3.2),
  ('D38','KD38',3.2),
  ('H6','XGH6000',24.6),
  ('H4','XGH4000',16.4),
  ('H3','XGH3000',12.3),
  ('H2','XGH2000',8.2),
  ('H1.5','XGH1500',6.2),
  ('H1.0','XGH1000',4.1),
  ('V6','XGV6000',16.8),
  ('V4','XGV4000',11.2),
  ('V3','XGV3000',8.4),
  ('V2','XGV2000',5.6),
  ('V1.5','XGV1500',4.2),
  ('V1.0','XGV1000',2.8),
  ('I1.25','DAMI1250',23.5),
  ('I1.7','DAMI1700',28),
  ('I2','DAMI2000',32.5),
  ('I2.5','DAMI2500',38),
  ('I3','DAMI3000',44),
  ('I3.4','DAMI3400',49),
  ('I3.6','DAMI3600',51.5),
  ('I4','DAMI4000',60),
  ('I5','DAMI5000',65),
  ('I6','DAMI6000',75),
  ('GONG','GONG1000',6),
  ('BAT','BATD17',0.53),
  ('CN1.0C','CN1000',3.4),
  ('CN1.5C','CN1500',4.7),
  ('CN2.0C','CN2000',6.2),
  ('CN2.5C','CN2500',7.6),
  ('TG0.6','GN600',2),
  ('TG1.2','GN1200',2.6),
  ('CDN','NECD1200',4),
  ('RL1.0','RL1000',4.8),
  ('RL1.5','RL1500',6.8),
  ('RL2.0','RL2000',10),
  ('RL2.5','RL2500',11.5),
  ('GNRL0.6','RLGN600',2),
  ('GNRL0.9','RLGN900',2.5),
  ('GNRL1.2','RLGN1200',3.1),
  ('GXRL0.6','RLGX1580',3.9),
  ('GXRL0.9','RLGX1700',3.8),
  ('GXRL1.2','RLGX1830',4.3),
  ('CDRL','RLCD1200',4.6),
  ('CSRL','RLCS1200',10.5),
  ('CSN','NECS1200',8.9)
) as m(ma_tb, code, w)
where c.code = m.code;

-- (4) Thứ tự hiển thị
update public.categories c set sort_order = v.s
from (values
  ('DAMI1250',6),('DAMI1700',7),('DAMI2000',8),('DAMI2500',9),('DAMI3000',10),('DAMI3400',11),('DAMI3600',12),('DAMI4000',13),('DAMI5000',14),('DAMI6000',15),
  ('OT1500',13),('OT3000',14),('OT6000',15)
) as v(code,s)
where c.code = v.code;

refresh materialized view public.asset_summary;

-- Kiểm tra: phải đủ 58 dòng có Mã TB, 0 dòng thiếu
select count(*) filter (where ma_tb is not null) as co_ma_tb, count(*) filter (where ma_tb is null) as thieu_ma_tb, count(*) as tong from public.categories;
select group_id, ma_tb, code, name, unit, weight_kg, ref_value, sort_order from public.categories order by group_id, sort_order, code;

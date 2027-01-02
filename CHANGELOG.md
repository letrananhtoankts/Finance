# Nhật ký cập nhật

## [Chưa phát hành] — Hàng hư hỏng trả về vẫn tính thuê đến khi có hao hụt

- Phiếu dự án trả về kho có **hàng hư hỏng**: bill và tồn dự án chỉ trừ phần **hàng tốt thực nhận** (SL thực nhận − hư hỏng − không phải của TT). Phần hư coi như chưa trả, **vẫn tính thuê** cho đến khi lập đợt **hao hụt** và khách đồng ý (lúc đó mới trừ, từ ngày hiệu lực). Áp dụng cho mọi khách.
- "Trả lại dự án" từ Hàng gửi không cộng thêm vào tồn dự án nữa (vì dự án chưa bị trừ phần hư).
- Bill đã chốt không đổi; bill nháp / chờ ký sẽ đổi khi bấm Tính bill lại. Không cần chạy SQL.

## [Chưa phát hành] — Tab "Hướng dẫn" cho mọi vị trí

- Menu mới **Hỗ trợ → Hướng dẫn** (mọi vai trò). Mở ra đúng tab theo vai trò của người đăng nhập.
- Các tab: **Bắt đầu** (đăng nhập, khái niệm, phiếu tạm / chính thức, Cần xử lý) · **Sale** (15 bài: tạo khách / dự án, giá, kế hoạch, đơn hàng, phiếu giao nhận, xác nhận, sửa / xóa, tồn kho, hàng gửi, hao hụt, làm bill 4 bước, hồ sơ) · **Điều phối** · **Kho** · **Kế toán** · **Ban giám đốc** · **Admin** · **Câu hỏi thường** (29 câu) · **Ai làm được gì** (bảng quyền).
- Ô tìm kiếm xuyên mọi tab, tô vàng từ khóa, không cần gõ dấu. Mỗi bài có nút mở thẳng trang liên quan; link dạng `#/huongdan?t=sale&g=sale-bill` mở đúng bài.
- **Có hình minh họa từng bước** (47 hình chụp từ app với dữ liệu mẫu, khung đỏ đánh số chỗ cần bấm); bấm vào hình để phóng to. Hình nằm ở `img/guide/`.
- Nội dung nằm ở `js/core/huongdanContent.js` (sửa chữ không cần đụng giao diện). Không đọc database, không cần chạy SQL.

## [Chưa phát hành] — Bill: nháp → chờ khách ký → chốt (kèm file ký), lũy kế, tự điền kỳ, nhắc sale

- **Quy trình:** Lưu nháp → "Đã xuất cho khách — chờ ký" → khách ký bản cứng → tải ảnh/PDF bill đã ký lên → "Chốt bản đã ký". **Không có file ký thì không chốt được** (database cũng chặn).
- **Tính lại:** mỗi dự án chỉ 1 bản chưa chốt cho mỗi kỳ; bấm Tính bill rồi cập nhật sẽ ghi đè bản đó (không sinh nhiều bản nháp). Báo chênh lệch nếu phiếu thay đổi so với bản đã lưu / đã xuất.
- **Tự điền kỳ:** theo kỳ đã chốt gần nhất (16/1→15/2, cuối tháng → cuối tháng). Không cho chồng lên kỳ đã chốt (app và database cùng chặn).
- **Lũy kế** (chưa VAT): bill đầu tiên của dự án nhập tay "lũy kế đến hết kỳ trước"; các bill sau tự thừa hưởng từ bill đã chốt trước. Hiện trên màn hình, lịch sử, Excel.
- **Nhắc sale:** bill chưa chốt sau 3 ngày hiện ở "Cần xử lý" và chấm trên tab Bill; sau 5 ngày báo đỏ (tính từ ngày xuất cho khách, chưa xuất thì từ ngày lưu).
- **Cần chạy SQL** `sql/2027-01-02_bill-cho-ky-luy-ke.sql` trước khi dùng.

## [Chưa phát hành] — Bill: VAT 10%

- Bill thuê định kỳ tính VAT **10%** (trước đây 8%, hết hiệu lực giảm thuế từ 1/1/2027). Bill đã lưu trước đó giữ nguyên mức VAT đã lưu. Không cần chạy SQL.

## [Chưa phát hành] — Dòng hao hụt âm (trả dư) không cần nhập giá / %

- Dòng số lượng âm lưu được dù giá = 0 hoặc để trống %; trước đó bị chặn nên dòng âm không lưu được.
- **Cần chạy SQL** `sql/2026-12-30_hao-hut-dong-am-khong-gia.sql`.

## [Chưa phát hành] — Hao hụt cho phép số lượng âm

- Dòng hao hụt nhập được **số lượng âm** (công trường trả dư) để bù trừ cùng phần thiếu trong 1 đợt: tiền hao hụt tự trừ đi, khi khách đồng ý thì tồn/tiền thuê của dự án **cộng lại** đúng số âm đó.
- **Cần chạy SQL** `sql/2026-12-30_hao-hut-so-luong-am.sql`.

## [Chưa phát hành] — Sale xác nhận hao hụt

- Sale có nút **"Khách đồng ý — trừ số lượng"** và **"Hoàn về chờ phản hồi"** trong chi tiết đợt hao hụt (chỉ dự án sale được xem).
- Sale vẫn chỉ sửa phiếu khi khách chưa đồng ý.
- **Cần chạy SQL** `sql/2026-12-30_hao-hut-sale-xac-nhan.sql`.

## [Chưa phát hành] — Phiếu phải có ảnh / file đính kèm mới chuyển được sang chính thức

- Bấm "Xác nhận toàn bộ phiếu" khi phiếu **chưa có ảnh / file đính kèm** sẽ hiện thông báo và **không chuyển** sang chính thức. Đính kèm xong xác nhận lại là được.
- **Không bắt nhập xe / nhà xe** (không phải xe nào cũng do Trường Thịnh chạy cho khách).
- Phiếu đã chính thức từ trước không bị ảnh hưởng. Không cần chạy SQL.

## [Chưa phát hành] — Cách tính bill 2 cấp: khách hàng → dự án

- **Cấp 1 — khách hàng:** chuẩn tính ngày cấp / ngày trả. Khách **mới tạo** tự động **tính cả ngày cấp và ngày trả**. Khách cũ giữ nguyên cài đặt hiện tại.
- **Cấp 2 — dự án:** trong "Sửa dự án" có thêm 2 ô ngày cấp / ngày trả, mặc định giống chuẩn của khách. Chọn khác chuẩn thì dự án đó tính riêng; để giống chuẩn thì tự theo khách (khách đổi sau này dự án cũng đổi theo). Có dòng cho biết dự án đang "theo khách hàng" hay "riêng của dự án".
- Bill và doanh thu tính theo thứ tự: dự án (nếu có) → khách hàng.
- **Cần chạy SQL** `sql/2026-12-30_cach-tinh-bill-2-cap.sql`. Không đổi bill hiện có (mọi dự án đang theo khách hàng).

## [Chưa phát hành] — Hao hụt: bỏ "Tranh chấp", chỉ còn Chờ phản hồi / Đồng ý

- Bỏ nút và trạng thái **Tranh chấp** (khách không đồng ý thì Sale làm việc trực tiếp với khách, không cần ghi vào app). Phản hồi chỉ còn **Chờ phản hồi** và **Đồng ý**.
- Sale vẫn xem mục Hao hụt, lập đợt và **sửa phiếu** khi khách chưa đồng ý; duyệt "Khách đồng ý" / hoàn lại vẫn của Admin / Kho / Kế toán.
- **Cần chạy SQL** `sql/2026-12-28_hao-hut-bo-tranh-chap.sql` (thay cho file `2026-12-28_hao-hut-sale-sua.sql` trước đó — chạy file mới là đủ).

## [Chưa phát hành] — Hao hụt: mở cho Sale sửa phiếu và đánh dấu Tranh chấp

- Mục **Hao hụt** hiện lại cho **Sale** (chỉ thấy dự án của mình, như các mục khác). Sale **lập đợt mới, sửa phiếu** và bấm **Tranh chấp** khi khách chưa đồng ý.
- Sale **không** duyệt "Khách đồng ý — trừ số lượng", không "Hoàn về chờ phản hồi", và không sửa được phiếu khách đã đồng ý (vì đã trừ số lượng của dự án) — những việc đó vẫn của Admin / Kho / Kế toán.
- **Cần chạy SQL** `sql/2026-12-28_hao-hut-sale-sua.sql` (nới quyền 2 hàm sửa / phản hồi cho Sale).

## [Chưa phát hành] — Chuyển tab nhanh hơn: tải phiếu một lần, nhớ tạm 30 giây

- Tổng quan trước đây tải toàn bộ phiếu khoảng 5 lần (tồn kho, doanh thu, tấn...). Nay **tải 1 lần dùng chung**, kể cả giữa Tổng quan / Tài sản / Kế hoạch. Hao hụt & hàng gửi trả cũng vậy.
- Kết quả được **nhớ tạm 30 giây**: chuyển qua lại giữa các tab trong 30 giây không phải tải lại. Mọi thao tác ghi (tạo / sửa / xóa phiếu, duyệt hao hụt...) **tự xóa bộ nhớ tạm** nên người đang thao tác luôn thấy số mới ngay; người khác sửa thì tối đa 30 giây sau mới thấy (hoặc F5).
- Không cần chạy SQL. Gồm cả thay đổi của PR #101.

## [Chưa phát hành] — Rà soát kỹ thuật: không cụt số liệu khi dữ liệu lớn, siết bảo mật

- **Tải dữ liệu theo từng trang** (`js/core/fetchAll.js`): Supabase chỉ trả tối đa 1.000 dòng mỗi lần mà không báo lỗi, nên khi phiếu vượt 1.000 thì tồn kho, bill, doanh thu, tồn dự án sẽ bị thiếu âm thầm. Mọi truy vấn phiếu / giá / hao hụt / hàng gửi nay tải đủ.
- **Escape tên** dự án, khách hàng, nhóm, thiết bị, người dùng ở tiêu đề hộp thoại, ô chọn dự án, tên người đăng nhập (tránh chèn mã HTML).
- **Ghim phiên bản** thư viện Supabase (2.121.0) — bản mới của thư viện không tự làm đổi app.
- **Cần chạy SQL** `sql/2026-12-27_hardening.sql` (thu hồi quyền của người chưa đăng nhập, view chạy theo quyền người xem, cố định search_path, thêm 69 chỉ mục, bỏ 1 chỉ mục trùng). Không đổi dữ liệu; chạy trước hoặc sau merge đều được.

## [Chưa phát hành] — Cách tính bill riêng cho từng khách hàng (ngày cấp / ngày trả)

- Khách hàng → **Thông tin chung** có thêm 2 lựa chọn **Cách tính bill**: tính tiền thuê **ngày cấp** (ngày giao hàng) Có/Không, tính tiền thuê **ngày trả** (ngày trả hàng) Có/Không. Sale (khách mình phụ trách), Kế toán, Admin chọn được.
- Bảng kê / bill của mọi dự án thuộc khách đó tự tính theo lựa chọn: "Không tính ngày cấp" → bắt đầu tính tiền từ ngày hôm sau; "Có tính ngày trả" → còn tính thêm đúng ngày trả. Ước tính doanh thu ở Tổng quan cũng theo cách này.
- Mặc định giữ cách cũ (có ngày cấp, không ngày trả) nên khách chưa cài không đổi. SQL đặt sẵn **Central**: không tính cả hai ngày; **Tuấn Lê**: có ngày cấp, không ngày trả.
- **Cần chạy SQL** `sql/2026-12-26_cach-tinh-bill.sql` trước khi merge.

## [Chưa phát hành] — Phiếu giao nhận: dòng ghi chú

- Mỗi phiếu giao nhận có thêm **dòng Ghi chú** (ghi nhớ trao đổi với khách): nhập được lúc tạo / sửa phiếu (ô cuối form), và **Sale (cùng Kho, Kế toán, Điều phối, Admin) ghi / sửa trực tiếp trong chi tiết phiếu, kể cả phiếu đã xác nhận** — tự lưu, không cần lý do sửa, không gửi thông báo. Hiện người ghi + giờ; ghi chú hiện gọn dưới số phiếu ở danh sách.
- **Cần chạy SQL** `sql/2026-12-26_phieu-ghi-chu.sql` trước khi merge.

## [Chưa phát hành] — Hao hụt: sửa phiếu đã lập + khách đồng ý thì tự trừ số lượng

- Phiếu hao hụt đã lập **sửa được** (Admin / Kho / Kế toán): đổi chủng loại, số lượng, giá trị hao hụt, % còn lại, ghi chú; tiền và VAT tự tính lại. Phiếu đã thu tiền thì khóa.
- Nút **✔ Khách đồng ý — trừ số lượng**: chọn ngày bắt đầu trừ (mặc định hôm nay / ngày đã lưu). Từ ngày đó dự án bị trừ số lượng như một phiếu dự án trả về Trường Thịnh: **ngừng tính tiền thuê phần hàng hao hụt**, không cộng vào kho, không có phí vận chuyển. Tính vào tồn dự án, bảng kê thuê, Tổng quan (doanh thu, tấn), Tài sản, Kế hoạch.
- Có thêm nút **Tranh chấp** và **Hoàn về chờ phản hồi** (số lượng đã trừ tự cộng lại).
- **Cần chạy SQL** `sql/2026-12-26_hao-hut-sua-duyet.sql` trước khi merge (thêm cột ngày hiệu lực + 2 hàm sửa/duyệt).

## [Chưa phát hành] — Phiếu xuất trả kho tạm: giao diện và thông tin như phiếu giao nhận

- Phiếu xuất trả (Thanh lý / Trả lại dự án / Trả chủ) giờ có bố cục và thông tin giống PGN: **Số phiếu theo giấy** (bắt buộc, không trùng), **Ngày ký phiếu**, **Nơi xuất / Nơi nhận**, bảng dòng hàng (STT, Mã TB, Tên hàng & quy cách, ĐVT, Còn, SL xuất; gõ mã hoặc tên để lọc), và mục **Thông tin vận chuyển**: người giao, quản lý duyệt, xe Trường Thịnh / xe thuê ngoài, số xe, loại xe / tải trọng, đơn vị vận chuyển, phí vận chuyển (chỉ ghi nhận), ghi chú, file đính kèm.
- Lịch sử xuất trả có thêm cột **Số phiếu**, hiện xe / người giao / ghi chú.
- Màn hẹp (điện thoại): mỗi dòng hàng là một thẻ.
- **Cần chạy SQL** `sql/2026-12-26_hang-gui-phieu-thong-tin.sql` trước khi merge.

## [Chưa phát hành] — Lập hao hụt: tự điền giá trị hao hụt và % còn lại từng dòng

- Form **Lập đợt hao hụt**: mỗi chủng loại có ô **Giá trị hao hụt (đ/ĐVT)** và **% còn lại** riêng, điền tay được (mỗi dự án một giá, mỗi chủng loại trong đợt một %). Giá tự gợi ý từ danh mục khi chọn chủng loại; % lấy từ ô "% còn lại mặc định" (đổi ô mặc định thì các dòng chưa sửa riêng đổi theo).
- Thành tiền, VAT 10% và Tổng thanh toán tính lại theo từng dòng. Chi tiết đợt đã lập hiển thị "Giá trị hao hụt" và "% còn lại" từng dòng.
- Màn hình hẹp (điện thoại): mỗi dòng là một thẻ, không tràn ngang.
- Không cần chạy SQL (bảng dòng hao hụt đã lưu giá và % riêng từng dòng).

## [Chưa phát hành] — Kho tạm: xuất trả hàng gửi (Thanh lý / Trả lại dự án / Trả chủ)

- **Xuất trả bằng PHIẾU (1 phiếu = 1 xe, nhiều chủng loại)**: nút **+ Phiếu thanh lý / + Phiếu trả lại dự án / + Phiếu trả chủ** ở đầu mỗi khối (tab Hàng gửi của dự án và màn Kho tạm). Trong phiếu: chọn nhiều chủng loại, mỗi dòng hiện **số còn** (tồn kho tạm cộng dồn mọi phiếu trả về của dự án) và nhập số lượng xuất; thêm ngày, biển số xe, ghi chú, ảnh. Lưu → trừ vào kho tạm của dự án. Xuất nhiều phiếu được.
- Hàng **hư hỏng**: **Thanh lý** hoặc **Trả lại dự án** (mới — cộng lại vào số liệu tài sản/tồn kho của dự án, không tính tiền thuê). Hàng **không phải của TT**: **Trả chủ**.
- **Kho, Điều phối, Sale, Admin** đều ghi được (trước chỉ Sale/Admin). Server chặn xuất vượt số còn. Lịch sử gom theo phiếu, xóa được cả phiếu.
- Màn **Kho tạm** (Tài sản → Kho tạm): bảng theo dự án + chủng loại, lọc theo dự án / loại hàng, lập phiếu ngay tại đó, có lịch sử xuất trả gần đây.
- **Cần chạy 2 SQL theo thứ tự**: `sql/2026-12-26_hang-gui-xuat-tra.sql` rồi `sql/2026-12-26_hang-gui-phieu.sql`.

## [Chưa phát hành] — Sửa phiếu: hiện danh sách thay đổi để xác nhận trước khi lưu

- Bấm **Lưu thay đổi** khi sửa phiếu → app liệt kê rõ sẽ lưu gì: ➕ thêm dòng (vd "U34 × 2"), ✏ đổi chủng loại / số lượng ("U38: SL xuất 750 → 748"), ➖ xóa dòng, đổi thông tin phiếu. Bấm OK mới lưu, Hủy để sửa tiếp — thiếu dòng hoặc chọn nhầm chủng loại là thấy ngay.
- Không cần chạy SQL.

## [Chưa phát hành] — Sửa phiếu giao nhận: chống lưu "không đổi gì" và bấm đúp

- Sửa phiếu mà **không đổi gì** so với phiếu hiện tại → app báo "Chưa có thay đổi nào…" (kèm hướng dẫn thêm dòng) thay vì im lặng lưu rồi người dùng tưởng đã thêm hàng.
- Dòng hàng để **số lượng trống / 0** → báo rõ dòng số mấy (trước đây âm thầm bỏ dòng đó).
- Chống **bấm Lưu 2 lần** (nhật ký từng ghi 2 lần sửa cách nhau 0,4 giây).
- Không cần chạy SQL.

## [Chưa phát hành] — Sale sửa được phiếu giao nhận ĐÃ xác nhận (báo Kho + Điều phối)

- **Sale** sửa được cả phiếu **đã xác nhận** của dự án mình phụ trách (trước chỉ phiếu Tạm). Bắt buộc ghi **lý do sửa**; form có cảnh báo "sửa số lượng sẽ làm thay đổi tồn kho".
- Mỗi lần Sale sửa phiếu đã xác nhận → **Kho và Điều phối nhận thông báo** (hộp đỏ 🔔 đầu trang Giao nhận + số đỏ trên menu) ghi rõ người sửa, lý do và số lượng đã đổi, vd "RL1.5 100 → 120". Bấm "Đã xem tất cả" để tắt.
- Thông báo cho Sale (khi Kho/Điều phối sửa) cũng có thêm phần số lượng đã đổi.
- Giữ nguyên các khóa cũ: phiếu đã vào bill / hao hụt / trả dư / quy đổi thì không sửa được; mọi lần sửa ghi nhật ký. Sale vẫn chỉ thấy/sửa phiếu dự án mình phụ trách.
- **Cần chạy SQL** `sql/2026-12-23_sale-sua-phieu-da-xac-nhan.sql` (chưa chạy: Sale bấm lưu phiếu đã xác nhận sẽ báo lỗi quyền).

## [Chưa phát hành] — Xem tồn kho theo ngày bất kỳ (trang Tài sản)

- Trang **Tài sản** có ô **"Tồn đến hết ngày"** (mặc định hôm nay). Chọn ngày bất kỳ để xem Tại kho / Tại dự án / Tổng tại cuối ngày đó = tồn đầu + phiếu Nhập mới/Quy đổi/Điều chỉnh + tất cả phiếu giao nhận (tạm và chính thức) đến hết ngày. Khi xem ngày cũ, dòng phụ đề ghi rõ "số liệu cuối ngày …". Lập phiếu kho vẫn dùng số hôm nay. Không cần chạy SQL.

## [Chưa phát hành] — Phiếu giao nhận tính vào tồn kho ngay (kể cả phiếu tạm)

- **Phiếu tạm tính ngay** theo số kho ghi (SL xuất); khi xác nhận **chính thức** thì thay bằng số thực nhận đã xác nhận. Kho→Dự án: kho **trừ**, dự án cộng. Dự án→Kho: dự án trừ, kho **cộng phần hàng tốt của Trường Thịnh** (hàng hư hỏng và hàng không phải của TT nằm ở Kho tạm, không cộng vào kho).
- Trước đây phiếu giao nhận (cả tạm lẫn chính thức) **không làm đổi "Tại kho"**, nên Tổng tài sản bị cộng dôi. Nay Tại kho / Tại dự án / Tổng ở **Tài sản, Tổng quan, Kế hoạch, Tồn kho dự án** đều dùng chung 1 quy tắc (`js/core/stockFlow.js`).
- Phiếu tồn đầu `TONDAU-…` chỉ ghi tồn dự án, không trừ kho. Tiền thuê / bill vẫn chỉ tính phiếu chính thức.
- Trang Tài sản hiện "đã tính cả N phiếu giao nhận tạm". Không cần chạy SQL; **số Tại kho sẽ đổi ngay** sau khi merge (tính thêm các phiếu từ sau 15/12).

## [Chưa phát hành] — Form Nhập mới giống phiếu giao nhận + Nhà cung cấp

- **Form Nhập mới** (Tài sản) làm lại giống phiếu giao nhận: Số phiếu/chứng từ, Ngày, **Nơi xuất (chọn nhà cung cấp)**, Nơi nhập (kho), Người giao, Ghi chú; bảng có cột **Mã TB** (gõ mã hoặc tên để lọc), Tên hàng, ĐVT, Tồn hiện tại, SL nhập, Sau phiếu. Cửa sổ rộng như phiếu giao nhận. Quy đổi / Điều chỉnh cũng có cột Mã TB + ĐVT.
- **Danh mục → Nhà cung cấp** (mới): khai báo nhà cung cấp dùng làm nơi xuất. Trong form Nhập mới có nút **+ Thêm NCC** để thêm nhanh. Lịch sử phiếu kho hiện "Từ: NCC · số phiếu · người giao".
- **Điều phối** vào được trang **Danh mục**: thêm thiết bị mới, thêm/sửa nhà cung cấp (không sửa/xóa thiết bị cũ; loại xe, nhà xe vẫn chỉ Admin).
- **Cần chạy SQL** `sql/2026-12-22_nha-cung-cap-nhap-moi.sql`. Chưa chạy: form vẫn lưu được (nơi xuất ghi vào ghi chú) nhưng chưa có danh sách nhà cung cấp.

## [Chưa phát hành] — Sửa: Điều phối vẫn không thấy nút Nhập mới / Quy đổi / Điều chỉnh

- Nguyên nhân: 1 dòng CSS cũ ẩn cả cụm nút này với vai Điều phối (dù đã cấp quyền ở PR trước). Đã gỡ dòng đó; các nút khác (tạo khách hàng, dự án…) vẫn ẩn như cũ. Không cần chạy SQL.

## [Chưa phát hành] — Điều phối lập được phiếu kho

- Vai trò **Điều phối** (VD anh Tuấn) thấy và dùng được các nút **+ Nhập mới / Quy đổi / Điều chỉnh** ở trang Tài sản (trước chỉ Admin/Kho/Kế toán). **Cần chạy SQL** `sql/2026-12-21_dieu-phoi-lap-phieu-kho.sql` (nếu chưa chạy thì bấm lập phiếu sẽ báo lỗi quyền).

## [Chưa phát hành] — Nút ✕ xóa ảnh/PDF ngay trong chi tiết phiếu

- Trong cửa sổ chi tiết phiếu, mỗi ảnh và file PDF (phiếu ký scan) có nút **✕** ở góc để xóa ngay, không cần vào Sửa phiếu. Kho/Điều phối/Admin và **Sale** đều xóa được ở mọi phiếu (Sale chỉ phiếu thuộc dự án mình phụ trách; Sale vẫn chỉ *sửa* được phiếu nhập tạm). **Cần chạy SQL** `sql/2026-12-21_sale-xoa-file-moi-phieu.sql` để Sale xóa được cả phiếu đã xác nhận. Việc xóa được ghi vào nhật ký sửa phiếu. Sửa luôn lỗi nút ✕ trên **ảnh** bị mất sau khi ảnh tải xong (cả trong Sửa phiếu). Không cần chạy SQL.

## [Chưa phát hành] — Số phiếu duy nhất theo khách hàng

- **Số PGN chỉ cần duy nhất trong 1 khách hàng**: 2 khách hàng khác nhau được dùng cùng 1 số phiếu. Khi lập/sửa phiếu, nếu số đã có ở khách hàng khác, dưới ô Số phiếu hiện dòng báo "Số phiếu này cũng tồn tại ở: khách hàng …, dự án …" (vẫn lưu bình thường). Nếu trùng trong **cùng khách hàng** thì tự thêm đuôi -02, -03… như trước.
- **Cần chạy SQL** `sql/2026-12-21_so-phieu-theo-khach-hang.sql` (thêm cột khách hàng cho phiếu + đổi ràng buộc duy nhất). Chưa chạy thì số trùng khác khách hàng vẫn bị tự thêm đuôi.

## [Chưa phát hành] — PGN trùng số: tự thêm đuôi -02, -03…

- Một công ty có thể trả hàng từ 2 dự án nhưng dùng chung 1 số PGN. Khi lập (hoặc sửa) phiếu mà số phiếu đã có, hệ thống **tự thêm đuôi -02, -03…** thay vì báo lỗi "duplicate key", và hiện 1 dòng nhỏ dưới ô Số phiếu: "Số PGN này đã có (trùng) nên hệ thống sẽ tự thêm số đuôi". Không cần chạy SQL.

## [Chưa phát hành] — Tình trạng hàng mặc định là "Cũ"

- Khi xác nhận phiếu, cột **Tình trạng** mặc định **Cũ** (hàng mới thì chọn lại "Mới"). Dòng thêm khi sửa phiếu chính thức cũng mặc định Cũ. Nếu đã chạy `2026-12-21_fix-sua-phieu.sql` bản trước, chạy lại bản mới để hàm sửa phiếu cũng mặc định Cũ (không bắt buộc).

## [Chưa phát hành] — Sửa lỗi "Không sửa được: malformed array literal"

- Lỗi khi **Sửa phiếu** (mọi vai trò) do hàm `sua_phieu_giao_nhan` nối chuỗi vào mảng sai kiểu. Chạy `sql/2026-12-21_fix-sua-phieu.sql` là sửa được; không đổi giao diện.

## [Chưa phát hành] — Phiếu nhập tạm quá hạn: báo chứ không tự xác nhận

- **Bỏ tính năng tự xác nhận**: phiếu nhập tạm quá 3 ngày không còn tự chuyển thành chính thức với số thực nhận = số xuất.
- Thay bằng **cảnh báo cho mọi người**: hộp đỏ "⏰ N phiếu nhập tạm đã quá 3 ngày chưa xác nhận" đầu trang Giao nhận (kèm số ngày trễ, bấm vào mở phiếu), nhãn đỏ "Quá hạn xác nhận N ngày" trên phiếu, và số đỏ ở menu Giao nhận. Phiếu được xác nhận thì cảnh báo tự mất. Sale chỉ thấy phiếu thuộc dự án mình phụ trách. Không cần chạy SQL.

## [Chưa phát hành] — Phiếu dự án → kho: 3 cột nhập riêng

- Khi xác nhận phiếu, **3 cột nhập riêng như phiếu giấy**: SL thực nhận (hàng đúng chất lượng, đúng của TT) + Hàng hư hỏng + Không phải của TT = tổng thực tế đã nhận. VD xuất 470: 331 + 0 + 139 → không còn báo thiếu/quy đổi.
- Số lưu trong DB vẫn là tổng thực tế đã nhận nên tồn kho, tiền thuê, hao hụt, phiếu cũ không đổi. Không cần chạy SQL.

## [Chưa phát hành] — Mã TB chuẩn + khung phiếu rộng

- **Cột Mã TB** (mã thiết bị chuẩn theo file MA_TB.xlsx: RL1.0, H3, I2.5…) — đây chính là cột mã duy nhất, thay mã cũ (RL1000…). Hiện ở: form tạo/sửa phiếu, chi tiết phiếu, Danh mục (có ô sửa Mã TB).
- **Chọn thiết bị trong phiếu lọc được cả mã lẫn tên**: gõ `rl1.0`, `h3`, `i2` hoặc `xà gồ hộp 3m` đều ra; mã hiện thành thẻ đỏ cạnh tên. Dòng phát sinh khi nhận cũng lọc được như vậy.
- **Khung phiếu giao nhận rộng hơn** (tới ~1240px trên laptop): tên thiết bị dài không còn xuống dòng.
- **Cần chạy SQL** `sql/2026-12-19_ma-tb-chuan.sql`: đổi mã sang chuẩn, thêm 3 mã thiếu (Ống tuýp L=1500, Dầm I L=1250, L=2000), cập nhật trọng lượng theo file cho 58 mã, sắp lại thứ tự Dầm I/Ống tuýp. Chạy SQL trước khi merge để mã hiển thị đúng.

## [Chưa phát hành] — Sale sửa phiếu Tạm

- **Sale** thấy nút **✏ Sửa phiếu** ở phiếu **Tạm** (chưa xác nhận) của dự án mình phụ trách: sửa số phiếu, ngày, nơi xuất/nhập (chỉ trong dự án mình), dòng hàng, xe, và **xóa/thêm ảnh, phiếu scan**. Không cần ghi lý do. Phiếu Chính thức Sale vẫn không sửa được (nhờ Kho/Điều phối).
- **Cần chạy SQL** `sql/2026-12-19_sale-sua-phieu-tam.sql` (chạy sau `2026-12-19_sua-phieu-giao-nhan.sql`).

## [Chưa phát hành] — Nút luôn hiện ở cửa sổ phiếu

- Mọi cửa sổ popup (chi tiết phiếu, sửa phiếu, tạo phiếu, …): tiêu đề và hàng nút ở chân (Sửa phiếu / Xóa phiếu / Lưu / Hủy…) **cố định**, chỉ phần nội dung ở giữa cuộn. Không còn phải kéo xuống cuối mới thấy nút. Không cần chạy SQL.

## [Chưa phát hành] — Sửa phiếu giao nhận

- Mở phiếu → nút **✏ Sửa phiếu** (Kho, Điều phối, Admin). Sửa được: số phiếu, ngày, nơi xuất/nhập, dòng hàng (số lượng, đổi chủng loại, thêm/bớt dòng; phiếu Chính thức sửa được cả SL thực nhận), thông tin xe & phí vận chuyển, **xóa/thêm file đính kèm** (nút ✕ trên ảnh). Không còn phải xóa cả phiếu để nhập lại.
- **Phiếu Chính thức** bắt buộc ghi lý do sửa; Sale phụ trách dự án nhận thông báo (hộp 🔔 + số đỏ ở Giao nhận, kèm tóm tắt thay đổi + lý do). Đổi sang dự án khác thì cả hai bên đều được báo. Điều phối sửa phiếu Tạm cũng báo Sale.
- Phiếu đã vào bill thuê, hao hụt, trả dư hoặc quy đổi chủng loại thì **khóa**, báo rõ lý do (gỡ ở nơi đó trước).
- Mỗi lần sửa lưu nhật ký trước/sau (người sửa, giờ sửa, lý do).
- **Cần chạy SQL** `sql/2026-12-19_sua-phieu-giao-nhan.sql`.

## [Chưa phát hành] — Phiếu giao nhận hiện khách hàng

- Form **Tạo phiếu giao nhận mới**: dưới ô Nơi xuất / Nơi nhập có thêm dòng **Khách hàng: …** (kho thì ghi *Trường Thịnh*), đổi theo nơi đang chọn. Danh sách chọn cũng ghi "Tên dự án — Khách hàng" và gõ tên khách để lọc được, nên dự án trùng tên khác công ty không còn nhầm.
- Danh sách dự án ở trang Giao nhận hiện thêm tên khách hàng dưới tên dự án. Không cần chạy SQL.

## [Chưa phát hành] — Ô ngày luôn dd/mm/yyyy

- Mọi ô nhập ngày trong app (phiếu giao nhận, đơn hàng, hợp đồng, giá, bill, kế hoạch, hàng gửi…) giờ luôn hiện **dd/mm/yyyy**, không còn phụ thuộc ngôn ngữ trình duyệt/máy (trước đây máy để tiếng Anh Mỹ thì ra mm/dd/yyyy). Gõ liền 8 số (vd 19122026) tự thêm dấu `/`; nút 📅 mở lịch để chọn. Ngày không hợp lệ (vd 31/02) báo viền đỏ. Không cần chạy SQL.

## [Chưa phát hành] — Sửa: Điều phối không thấy nút nhập phiếu

- Vai Điều phối trước đây bị ẩn nút **+ Tạo phiếu giao nhận mới**, **Xác nhận toàn bộ** và **+ Dòng phát sinh khi nhận** (giao diện ẩn dù quyền DB đã mở). Nay hiện lại cho Điều phối. Không cần chạy SQL.

## [Chưa phát hành] — Điều phối nhập phiếu giao nhận

- **Điều phối nhập được phiếu của mọi dự án, mọi kho:** tạo phiếu, xác nhận thực nhận (kể cả dòng phát sinh / quy đổi), ký nhận, đính ảnh, xóa phiếu. Vẫn không sửa được bill, hao hụt, giá, danh mục, khách hàng, dự án.
- **Điều phối đổi phiếu nào thì Sale phụ trách dự án đó được báo:** hộp "🔔 Điều phối đã thay đổi N phiếu thuộc dự án của bạn" ở đầu trang Giao nhận (dự án, phiếu bấm mở được, tạo/sửa/xác nhận/xóa, người làm, giờ) + số đỏ trên menu Giao nhận, tới khi bấm **Đã xem tất cả**. Một lần lưu nhiều thay đổi chỉ báo 1 lần (gộp trong 10 phút).
- Điều phối xóa phiếu thì Admin/Kho cũng nhận thông báo như khi Sale xóa.
- **Cần chạy SQL** `sql/2026-12-18_dieu-phoi-nhap-phieu.sql`.

## [Chưa phát hành] — Xóa phiếu giao nhận

- Mở phiếu giao nhận → nút **🗑 Xóa phiếu** (Admin, Kho, Sale — Sale chỉ phiếu của khách/dự án mình) để xóa phiếu nhập sai; có hỏi xác nhận. Xóa luôn dòng hàng và ảnh đính kèm; tồn / tiền thuê của dự án tự tính lại như chưa có phiếu. Áp dụng cho cả phiếu Chính thức (đã duyệt 2 bước).
- **Sale xóa thì Kho/Admin được báo:** hộp đỏ "Sale đã xóa N phiếu giao nhận" (số phiếu, dự án, người xóa, giờ xóa, nội dung phiếu) ở đầu trang Giao nhận + số đỏ trên menu Giao nhận, cho tới khi bấm **Đã nắm tất cả**.
- Phiếu đã nằm trong bill thuê, biên bản hao hụt, ghi nhận trả dư hoặc quy đổi chủng loại thì **không xóa được** (báo rõ lý do) để không lệch số đã chốt.
- Mọi phiếu bị xóa đều lưu nhật ký (Admin và Kho xem được).
- **Cần chạy SQL** `sql/2026-12-17_xoa-phieu-giao-nhan.sql` (chạy lại bản mới nếu đã chạy bản cũ).

## [Chưa phát hành] — Hàng gửi (kho tạm)

- Phiếu dự án → kho: hai cột đổi tên thành **Hàng hư hỏng** và **Không phải của TT**. Hàng không phải của TT không bị trừ khỏi tồn / tiền thuê của dự án (vì chưa từng là hàng Trường Thịnh ở đó).
- Tab mới **Hàng gửi** trong từng dự án: 2 bảng Hàng hư hỏng / Không phải của Trường Thịnh (Đã gửi · Đã xử lý · Còn). Admin và Sale bấm **Thanh lý** / **Trả chủ**: nhập số lượng, ngày, ghi chú và **đính kèm ảnh/PDF** (lưu R2 như phiếu giao nhận); có lịch sử xử lý, xóa được nếu nhập nhầm.
- **Tài sản → Kho tạm** (chỉ xem): tổng hợp theo dự án và theo chủng loại để kho đối chiếu.
- **Cần chạy SQL** `sql/2026-12-17_hang-gui.sql` (2 bảng mới + phân quyền: Admin/Sale ghi, các vai trò khác chỉ xem).

## [Chưa phát hành] — Admin đặt lại mật khẩu

- Mục Người dùng → Sửa → nút **Đặt lại mật khẩu**: tạo mật khẩu tạm ngẫu nhiên (hiện một lần, có nút sao chép). Người đó đăng nhập bằng mật khẩu tạm, app tự bật khung **Đổi mật khẩu** bắt họ đặt mật khẩu riêng.
- **Cần chạy SQL** `sql/2026-12-16_dat-lai-mat-khau.sql` (thêm cột cờ + 2 hàm; chỉ admin gọi được hàm đặt lại).

## [Chưa phát hành] — Nhớ trang đang xem

- Mọi trang (khách hàng, từng tab, dự án, từng tab dự án) đều có địa chỉ riêng nên F5 giữ nguyên trang. Thêm: app nhớ trang cuối cùng đã xem — mở lại app, đăng nhập lại hoặc vào link không có phần `#…` thì về đúng trang đó thay vì Tổng quan. Đăng xuất thì xóa. Không cần SQL.

## [Chưa phát hành] — Gọn tab Đơn hàng

- Bỏ ô "Chưa đặt so với đơn tổng" ở đầu tab Đơn hàng để các ô tóm tắt không tràn xuống dòng thứ hai trên điện thoại. Không cần SQL.

## [Chưa phát hành] — Tab Tồn kho trong dự án

- Trang dự án có thêm tab **Tồn kho** (sau Đơn hàng): STT, chủng loại, ĐVT, số lượng tồn (nhận vào − trả ra theo phiếu chính thức). Chọn **ngày** để xem tồn đến hết ngày đó; có tùy chọn hiện cả chủng loại tồn 0; số âm (trả dư) tô đỏ. Không cần SQL.

## [Chưa phát hành] — Xe Trường Thịnh và xe thuê ngoài dùng chung cách khai báo

- Phiếu giao nhận: chọn nguồn xe (Trường Thịnh / thuê ngoài). **Số xe**: xe Trường Thịnh chọn trong danh sách 4 biển số, xe thuê ngoài tự gõ. **Loại xe / tải trọng** (hoặc "Khác — khai báo riêng") chọn tự do cho cả hai, vì cùng một xe có thể chở 11 tấn hoặc 6 tấn tùy chuyến. Phí vận chuyển vẫn tự nhập theo dự án.
- Bill: mỗi dòng "Loại xe — Số xe" theo đúng loại chọn trên phiếu.
- **Cần chạy SQL** `sql/2026-12-16_xe-loai-tai-trong.sql` (bỏ loại xe cố định của 4 xe, thêm Xe cẩu 11 tấn / 6 tấn).

## [Chưa phát hành] — Xe Trường Thịnh và xe thuê ngoài trên phiếu giao nhận

- Phiếu giao nhận: mục "Xe vận chuyển" mặc định là **Xe Trường Thịnh** (chọn 1 trong 4 xe: 50H-906.54, 50H-907.80, 50H-768.42 cẩu 11T+6T; 50H-916.67 thùng 6m 1T8). Nếu thuê ngoài: chọn **Loại xe** (hoặc "Khác — khai báo riêng" rồi ghi rõ) và nhập **Số xe**; đơn vị vận chuyển là tùy chọn.
- Bill: nhóm Vận chuyển liệt kê theo từng xe kèm **loại xe — số xe** và từng chuyến, tính cho cả xe thuê ngoài có ghi phí vận chuyển (trước đây chỉ xe công ty). Bill đã chốt không đổi.
- **Cần chạy SQL** `sql/2026-12-16_xe-truong-thinh.sql` (thêm cột loại xe khác, 4 xe thật, bỏ xe test chưa dùng).

## [Chưa phát hành] — Điện thoại / màn hình gập: chữ và khung nhỏ lại ~25%

- Chỉ áp dụng khi màn hình ≤ 700px (điện thoại, màn gập); máy tính giữ nguyên. Chữ, ô bảng, nút, thanh tab, thanh trên/dưới đều gọn hơn nên một trang chứa nhiều dòng hơn.
- Bảng trên điện thoại chỉ cần hơn 5 dòng là tự có khung cuộn riêng theo chiều cao màn hình (trước là 10 dòng), tiêu đề cột vẫn dính.
- Không cần chạy SQL.

## [Chưa phát hành] — Gộp tab "Dự án" vào "Khách hàng & dự án"

- Bỏ tab "Dự án" ở menu. Trang "Khách hàng & dự án" nay có luôn khung **Cần xử lý** (phiếu chờ, hao hụt quá hạn, sắp hết đơn…) và các cột **Đơn hàng** (mức hết đơn), **Phiếu chờ**, **Hao hụt chờ KH** cho từng khách hàng; sắp xếp khách/dự án cần xử lý lên đầu.
- Trong khách hàng, bảng dự án cũng có 3 cột trạng thái đó. Ô tìm kiếm tìm được cả theo tên dự án.
- Số báo đỏ chuyển sang mục "Khách hàng & dự án"; Sale mở app vào thẳng mục này. Link cũ `#/duan` tự chuyển về đây.
- Không cần chạy SQL.

## [Chưa phát hành] — Hai cấp xem: Khách hàng và Dự án

- **Cấp Khách hàng** (`#/doitac?c=…`): tab Dự án | Hồ sơ | Bill | Bảng giá | Thông tin chung. Hồ sơ gom hợp đồng nguyên tắc + hồ sơ từng dự án (bấm mở từng dự án); Bill gom mọi bill của các dự án thuộc khách hàng.
- **Cấp Dự án** (`#/duan?p=…`): bấm tên dự án mở thẳng trang riêng của dự án — Đơn hàng | Giao nhận | Bill | Hao hụt | Hồ sơ (chỉ hồ sơ dự án) | Giá (chỉ xem giá áp dụng). Nút "Khách hàng: …" quay về cấp khách hàng.
- Không cần chạy SQL.

## [Chưa phát hành] — Dự án trả dư (tồn âm) không bị trừ tiền bill

- Khi một chủng loại của dự án có tồn âm (trả về nhiều hơn đã nhận), bill tính tiền thuê chủng loại đó bằng 0 cho phần âm, KHÔNG trừ/hoàn tiền cho khách. Tiền thuê = đơn giá × Σ (tồn dương × số ngày).
- Các dòng phát sinh vẫn hiện đủ để đối chiếu; phần chênh được ghi thành 1 dòng "Trả dư — không hoàn tiền". Bill đã chốt trước đây không đổi.
- Không cần chạy SQL.

## [Chưa phát hành] — Bảng dài gọn trong một màn hình

- Mọi bảng có hơn 10 dòng tự có khung cao vừa màn hình, cuộn bên trong bảng; tiêu đề cột luôn dính phía trên. Trang không còn kéo dài vô tận. Áp dụng cho cả máy tính và điện thoại, không đổi dữ liệu.

## [Chưa phát hành] — Danh sách khách hàng hiện tên Sale

- Cột "Sale phụ trách" hiện tên các Sale (thay vì số lượng); ô tìm kiếm tìm được cả theo tên Sale.

## [Chưa phát hành] — Màn hình Người dùng gọn hơn

- Tên không bị xuống dòng; ID đăng nhập và vai trò nằm dưới tên, nút Sửa dưới đó.
- Phụ trách hiển thị dạng thẻ, tách "Khách hàng (số lượng)" và "Dự án riêng (số lượng)".

## [Chưa phát hành] — Sale chỉ thấy khách hàng của mình

- Sale chỉ thấy/sửa khách hàng do mình lập hoặc được gắn (hoặc có dự án được gắn thuộc khách đó). Vai trò khác không đổi. Cần chạy `sql/2026-12-15_sale-chi-thay-khach-cua-minh.sql`. Không đổi code giao diện.

## [Chưa phát hành] — Giá mặc định chỉ nhập hàng loạt + lịch sử giá

- Cột Giá mặc định trong bảng giá không còn bấm ô để sửa; chỉ đổi qua nút "Nhập hàng loạt giá mặc định" rồi bấm Lưu.
- Nút **Lịch sử giá** gom theo đợt: mỗi lần bấm Lưu là một dòng (ngày giờ, người sửa, số chủng loại), bấm vào để xem giá cũ → giá mới từng chủng loại.
- Lịch sử do trigger trong DB ghi tự động, không sửa/xóa được từ giao diện. Cần chạy `sql/2026-12-15_lich-su-gia.sql` (nút Lịch sử sẽ báo thiếu nếu chưa chạy).

## [Chưa phát hành] — Bảng giá: cột dự án hiện số thay vì "= mặc định"

- Ô dự án chưa có giá riêng hiển thị luôn số giá mặc định (chữ thường); giá riêng khác mặc định vẫn in đậm đỏ nền hồng như cũ. Chưa có giá mặc định thì hiện "—".

## [Chưa phát hành] — Sale nhập giá và sửa thông tin khách/dự án

- Vai Sale thấy và dùng được: nhập hàng loạt giá mặc định, bấm ô sửa giá mặc định, sửa giá riêng từng dự án, sửa thông tin khách hàng và dự án (chỉ trong khách hàng/dự án được gắn cho Sale đó).
- Quyền ghi giá ở DB của hệ thống đang chạy đã cho Sale từ trước; file `sql/2026-12-15_gia-sale.sql` chỉ để đồng bộ lại (không bắt buộc chạy).

## [Chưa phát hành] — Lưu trữ file scan: hợp đồng & đơn hàng

- Tab **Hồ sơ** trong dự án: hợp đồng dự án, hợp đồng nguyên tắc của khách hàng, và scan từng đơn hàng.
- Tab **Hồ sơ** trong khách hàng: hợp đồng nguyên tắc (dùng chung cho mọi dự án của khách).
- Thẻ từng đơn hàng (tab Đơn hàng) có mục scan riêng khi mở rộng.
- Tải PDF/ảnh (tối đa 30 MB, nhiều file); Admin/Kế toán/Sale tải lên, các vai khác chỉ xem. Xóa: Admin/Kế toán hoặc Sale là người tải.
- Cần chạy `sql/2026-12-11_luu-tru-ho-so.sql` trước (tạo bảng documents + phân quyền).

## [Chưa phát hành] — Khách không có HĐ nguyên tắc & chốt bill cuối tháng

- Số hợp đồng nguyên tắc ghi rõ là không bắt buộc; khách mỗi công trình một hợp đồng thì để trống và nhập số hợp đồng ở từng dự án.
- Bảng kê xuất Excel: ưu tiên số hợp đồng của dự án; dự án không có thì ghi HĐ nguyên tắc của khách; không có cả hai thì bỏ trống dòng (trước đây luôn in HĐNT, khách không có thì in "số: , ký ngày ").
- Kỳ chốt bill nhận 1–31; từ 29 trở lên hiển thị "cuối tháng" (trước đây chặn ở 28).

## [Chưa phát hành] — Giao nhận: chọn Chưa ký / Đã ký nhận

- Trong cửa sổ phiếu, mục "Người nhận" có ô chọn **Chưa ký / Đã ký nhận** (Admin, Kho, Kế toán), chọn xong tự lưu; khi chọn Đã ký nhận có thể gõ tên người nhận. Ghi lại người bấm và thời điểm.
- Vai khác chỉ xem trạng thái. Trước đây mục này chỉ hiển thị, không có chỗ nào để nhập nên mọi phiếu đều "chưa ký".
- Cần chạy `sql/2026-12-11_ky-nhan-phieu.sql` trước (thêm 3 cột vào transfer_notes).

## [Chưa phát hành] — Kế hoạch tổng: bảng gọn, dễ đọc

- Mỗi kỳ chỉ còn 1 cột (số nhỏ = biến động trả/nhập, số to = tồn dự báo; đỏ khi âm); tên chủng loại trên một dòng, cột tên cố định khi cuộn.
- Cảnh báo thiếu liệt kê tên từng chủng loại, bấm để nhảy tới dòng; nút lọc "Chỉ thiếu hàng".
- Điện thoại: mỗi chủng loại là một thẻ với 6 kỳ xếp lưới 3×2. Máy tính có nút chuyển "Bảng / Thẻ" (nhớ lựa chọn), thẻ xếp 2 cột.
- Sửa lệch mốc kỳ (1–15 / 16–cuối tháng) do dùng giờ UTC — ở Việt Nam các mốc bị lùi 1 ngày.

## [Chưa phát hành] — Tổng quan: bỏ bảng Top 5

- Bỏ bảng "Top 5 chủng loại giá trị lớn nhất đang nằm ngoài công trình" (đã có biểu đồ phân bổ tấn theo nhóm).

## [Chưa phát hành] — Tổng quan: doanh thu theo tuần + cảnh báo thiếu hàng

- Biểu đồ doanh thu thuê 12 tuần (tiền/ngày hôm nay, tuần này, trung bình 4 tuần trước, lũy kế 12 tuần) có đường lũy kế (trục trái = doanh thu từng tuần, trục phải = lũy kế, đều có vạch chia); ô gõ để lọc theo khách hàng hoặc theo dự án. Tính = số lượng đang ở dự án × đơn giá thuê có hiệu lực từng ngày (giá riêng dự án ưu tiên hơn giá khách hàng), chưa VAT, chưa vận chuyển. Chỉ Admin, Kế toán, BGĐ thấy.
- Cảnh báo thiếu hàng: tồn kho hiện tại trừ/cộng theo Kế hoạch 90 ngày tới (nhập = lấy ra khỏi kho, trả = về kho); liệt kê chủng loại bị âm, ngày thiếu đầu tiên, số thiếu tối đa và dự án gây thiếu.
- 3 biểu đồ tròn phân bổ tấn theo dự án cho nhóm A (Ringlock), B (Nêm), C (Giáo H): dự án nào đang giữ nhiều tấn nhất (tính = số lượng × trọng lượng/đơn vị), top 6 dự án + Khác, kèm tấn còn tại kho.
- Gộp thẻ "Tổng giá trị tài sản" và biểu đồ tròn kho/đang thuê thành một thẻ: vòng tròn kèm tổng giá trị và giá trị từng phần, thêm số tấn (tổng, đang tại dự án, tại kho).
- Điện thoại: Top 5 ẩn cột ĐVT.

## [Chưa phát hành] — Tài sản: chi tiết chủng loại có dòng Tại kho

- Cửa sổ chi tiết chủng loại bỏ phần tóm tắt đầu; thêm dòng "Tại kho" lên đầu danh sách để thấy ngay kho còn bao nhiêu, rồi tới từng dự án.

## [Chưa phát hành] — Tài sản: cửa sổ chi tiết gọn trên điện thoại

- Cửa sổ chi tiết chủng loại và "Phân bổ" nhóm trên điện thoại chỉ hiện Dự án + Số lượng (nhóm: Nơi chứa + Giá trị), không còn tràn viền. Máy tính vẫn đủ cột.

## [Chưa phát hành] — Tài sản: tìm chủng loại / nhóm đang nằm ở đâu

- Trang Tài sản có ô tìm (gõ không dấu cũng được) và chọn sắp xếp: Tổng, Tại kho, Tại dự án nhiều → ít, hoặc theo giá trị.
- Bảng có thêm cột Tại kho / Tại dự án / Tổng; khi tìm hoặc sắp xếp, mỗi dòng hiện luôn 3 dự án đang giữ nhiều nhất.
- Dòng nhóm có nút "Phân bổ": nhóm đó đang nằm ở kho và từng dự án, xếp theo giá trị.

## [Chưa phát hành] — Sổ biến động kho: Nhập mới / Quy đổi / Điều chỉnh

- Trang Tài sản có 3 nút: Nhập mới, Quy đổi (cắt/ghép), Điều chỉnh. Mỗi phiếu nhập được nhiều chủng loại, người lập tự nhập số cộng (+) hoặc trừ (−), có xem trước tồn sau phiếu.
- Mỗi phiếu ghi người lập và thời điểm lập; nút Lịch sử xem lại tất cả. Phiếu đã lập không sửa/xóa được (muốn sửa thì lập phiếu điều chỉnh ngược lại).
- Chỉ Admin, Kho, Kế toán được lập phiếu; vai khác chỉ xem Lịch sử.
- Tồn kho trên Tài sản, Tổng quan, Kế hoạch giờ = số hiện có + cộng dồn các phiếu này. Thay cho "Thêm tài sản" cũ (tạo từng dòng/cây).
- Cần chạy `sql/2026-12-10_so-bien-dong-kho.sql` trước.

## [Chưa phát hành] — Bỏ mục Đơn hàng ở menu

- Đơn hàng chỉ còn trong tab Đơn hàng của từng dự án. Trang Dự án đã có sẵn cột tình trạng đơn hàng và mục Cần xử lý.

## [Chưa phát hành] — Ô chọn chủng loại đủ rộng

- Form Thêm/Sửa đơn hàng và Lập đợt hao hụt: ô chọn chủng loại rộng, đọc được đầy đủ tên (trước đây chỉ hiện chữ "Chống"). Điện thoại: nút Xóa không còn bị cắt.

## [Chưa phát hành] — Thông tin dự án

- Dự án có thêm: Vị trí, Số hợp đồng dự án, Công nợ (số ngày thanh toán). Nhập khi tạo dự án, sửa bằng nút "sửa" ở tab Dự án của khách hàng (Admin/Kế toán), hiện ở đầu trang dự án.
- Cần chạy `sql/2026-12-09_thong-tin-du-an.sql` (thêm 3 cột, không đụng dữ liệu cũ).

## [Chưa phát hành] — Bỏ mục Bill ở menu

- Bill chỉ còn trong tab Bill của từng dự án (không còn mục riêng ở menu và thanh dưới điện thoại).

## [Chưa phát hành] — Bảng theo dõi đơn hàng theo nhóm A–E

- Chủng loại xếp theo nhóm A–E, đúng thứ tự danh mục tài sản, có dòng tiêu đề từng nhóm.
- Ẩn chủng loại chưa có đơn đặt và chưa cấp (cả hai bằng 0). Dòng TỔNG vẫn tính đủ.

## [Chưa phát hành] — Trang Dự án gọn hơn

- "Cần xử lý" thu gọn thành một thanh có số đỏ, bấm để mở; vào tab Dự án là thấy danh sách dự án ngay.
- Dòng bảng trên máy tính thấp hơn (điện thoại giữ nguyên để dễ bấm); tên khách hàng dài được cắt gọn thay vì xuống dòng.

## [Chưa phát hành] — Đổi tên "Bảng kê" thành "Bill"

- Mọi nơi trong app (menu, tab dự án, tiêu đề, thông báo) gọi là "Bill". Dữ liệu và đường dẫn cũ không đổi.

## [Chưa phát hành] — Tăng tốc tải trang

- Nguyên nhân chậm: quy tắc phân quyền (RLS) chạy lại truy vấn vai trò cho từng dòng phiếu. Đo thực tế: đọc chi tiết phiếu 662 ms -> 34 ms. Cần chạy `sql/2026-12-08_toc-do-rls.sql` (không đổi quyền ai, không đụng dữ liệu).
- Số "Cần xử lý" trên menu và trang Dự án không còn tính trùng hai lần khi mở app.

## [Chưa phát hành] — Khách hàng là một trang riêng, bảng giá dạng ma trận

- Khách hàng & dự án: bấm khách hàng mở trang riêng (không còn cửa sổ chồng cửa sổ), 3 tab: Dự án | Bảng giá | Thông tin chung. Danh sách có ô tìm theo tên/MST, cột số dự án, Sale phụ trách, chốt bill.
- Tab Dự án: thấy ngay Sale phụ trách riêng (Admin bấm "đổi"), dự án nào có giá riêng, nút "Xem giá →".
- Tab Bảng giá: một bảng duy nhất — Giá mặc định + cột các dự án có giá riêng (số đỏ), lọc nhanh "1m", "+ Thêm cột dự án". Admin/Kế toán bấm ô để sửa; xóa trống ô dự án = quay về giá mặc định. Vai khác chỉ xem.
- Cần chạy `sql/2026-12-08_gia-admin-ke-toan.sql` (thêm quyền sửa/xóa giá, chỉ Admin/Kế toán).

## [Chưa phát hành] — Gọn lại luồng làm việc (Tài sản, Kế hoạch, BGD)

- Tài sản: bỏ tab "Tra cứu theo dự án / khách hàng" (đã có trang Dự án); Sale không còn nút "+ Thêm tài sản" (việc của Kho).
- Kế hoạch: "Tổng dự án cần" chỉ xem, có link sửa ở Đơn hàng (hết nhập hai nơi); cột Hạng mục rộng hơn, nút "Nhập đều / Trả đều" gọn.
- BGD chỉ xem: ẩn nút ghi; chạy `sql/2026-12-08_bgd-chi-xem.sql` để chặn ghi ở DB (có đoạn hoàn tác).

## [Chưa phát hành] — Dự án của tôi (không gian làm việc theo dự án)

- Mục mới "Dự án" (Sale: "Dự án của tôi", là trang mở đầu của Sale): khung "Cần xử lý" (vượt/sắp hết đơn hàng, phiếu chờ xác nhận, hao hụt quá hạn khách phản hồi, dự án chưa lập đơn) + danh sách dự án có trạng thái.
- Bấm vào dự án: các tab Đơn hàng | Giao nhận | Bảng kê | Hao hụt, chọn dự án một lần, các tab tự dùng lại (không phải chọn lại).
- Số đỏ "cần xử lý" ở góc biểu tượng mục Dự án (thanh bên + thanh dưới điện thoại) và trên từng tab của dự án (Đơn hàng, Giao nhận, Hao hụt).
- Sale: menu gọn hơn (Đơn hàng/Bảng kê/Hao hụt nằm trong trang dự án); chưa được gán dự án thì hiện thông báo hướng dẫn.

## [Chưa phát hành] — Vai Điều phối (chỉ xem) và Hao hụt nhiều chủng loại

- Thêm vai trò Điều phối: xem tất cả, không ghi được (RLS chặn ghi ở mọi bảng; giao diện ẩn các nút ghi). Cần chạy `sql/2026-12-08_dieu-phoi-va-hao-hut-nhieu-dong.sql`.
- Hao hụt: một đợt gồm nhiều chủng loại, VAT 10% tính trên tổng; 11 đợt cũ được chuyển thành đợt 1 dòng, không mất dữ liệu.

## [Chưa phát hành] — Rà soát logic cho Sale (v2)

- Tạo phiếu: Nơi xuất/nhập để trống bắt buộc chọn (hết tình trạng 2 đầu cùng Kho); đang xem 1 dự án thì Nơi nhập tự điền dự án đó; dòng hàng lên trước, thông tin vận chuyển thu gọn.
- Đơn hàng: tách "cấp ngoài đơn" (chủng loại chưa đặt) khỏi so sánh với đơn đã đặt; cột "Còn lại" không còn số âm với hàng ngoài đơn; cảnh báo của dự án lấy mức nặng nhất giữa tổng và từng chủng loại.
- Bảng kê: ẩn nút "Tạo dòng điều chỉnh" với Sale/Kho; thêm hướng dẫn khi chưa tính.
- Khách hàng & dự án: thống nhất tên trang. Kế hoạch: bỏ ghi chú thừa, sửa chữ trống bị cắt.

## [Chưa phát hành] — Giao diện mới: rõ chữ, gọn bảng, menu theo luồng việc
- **Chữ to và rõ hơn:** nội dung 15px, chữ trong bảng ~14px (trước ~12px), tiêu đề cột viết thường đậm thay cho chữ HOA nhỏ xám; bỏ phông Barlow Condensed ở tiêu đề (khó đọc tiếng Việt có dấu), dùng IBM Plex Sans.
- **Sửa lỗi căn lề:** bảng không còn bị lùi vào và chữ không còn căn giữa (do nhãn "Đang tải" còn dính). Tên dự án/chủng loại căn trái, số căn phải. Tài sản: thêm đúng tiêu đề cột "Đơn giá", "Nhóm A" không xuống dòng.
- **Bớt đỏ:** tên dự án/số phiếu chữ đen đậm (rê chuột mới đỏ); đỏ chỉ dành cho nút chính và cảnh báo thật. Đơn hàng: bỏ tô hồng cả dòng, thay bằng thanh màu bên trái + nhãn.
- **Menu theo luồng làm việc:** Dự án (Khách hàng & dự án → Đơn hàng → Giao nhận → Bảng kê → Hao hụt → Kế hoạch) / Kho (Tài sản) / Quản trị. Mỗi mục một biểu tượng riêng. Thanh đáy điện thoại: Đơn hàng, Giao nhận, Bảng kê, Tài sản.
- **Điện thoại:** bảng danh sách chỉ giữ cột quan trọng (cột phụ ẩn), nút chính rộng hết dòng.
- Nội dung giới hạn rộng 1240px để tên và số liệu không cách xa nhau. Không thay đổi CSDL.

## [Chưa phát hành] — Phiếu giữa 2 dự án; cảnh báo "Chưa lập đơn hàng"
- **Sửa lỗi quyền xem:** phiếu chuyển giữa 2 dự án nay hiện cho Sale của **cả dự án gửi lẫn dự án nhận** (trước đây chỉ dự án nhận thấy). **Cần chạy file SQL `sql/2026-12-07_phieu-hai-dau-du-an.sql`.**
- **Đơn hàng:** dự án đã có hàng về mà chưa lập đơn nào nay báo màu tím **"Chưa lập đơn hàng"** (nhắc việc) thay vì đỏ "VƯỢT ĐƠN". Đỏ chỉ dùng khi thật sự vượt tổng đơn đã đặt. Thêm ô đếm "Chưa nhập đơn tổng"; không còn hiện số âm khi chưa có đơn; bỏ dòng chú thích dưới bảng.

## [Chưa phát hành] — Lọc nhanh chủng loại khi tạo phiếu / thêm tài sản
- Ô chọn **Chủng loại** ở màn **Tạo phiếu giao nhận** và **Thêm tài sản** chuyển thành ô gõ để lọc, không cần kéo danh sách.
- Gõ **"1m"** ra mọi loại dài 1m (L=1000), **"1.5m"** hoặc **"1,5m"** ra L=1500…; gõ kết hợp được, VD **"ringlock 1m"**, **"nêm 2m"**, **"giằng 600"**. Không cần gõ dấu tiếng Việt.
- Không thay đổi CSDL.

## [Chưa phát hành] — Bố cục file Excel bảng kê
- Dòng "Hợp đồng nguyên tắc… số…, ký ngày…" chuyển xuống ngay dưới tên công trình; dòng "Từ ngày – Đến ngày" nằm dưới nữa, căn giữa.
- Khối **TỔNG PHÁT SINH TRONG KỲ / THUẾ VAT / TỔNG THANH TOÁN**: nhãn gộp ô và căn phải, số căn phải — không còn bị cắt chữ.
- "BÊN CHO THUÊ / BÊN THUÊ" và "(Ký, ghi rõ họ tên)" căn giữa, chừa sẵn khoảng trống bên dưới để ký tay khi in.
- Không thay đổi CSDL.

## [Chưa phát hành] — Chuẩn hóa cách ghi tên
- Tên khách hàng/đối tác tự **IN HOA** (VD: CÔNG TY CỔ PHẦN ABC); tên dự án tự **viết hoa chữ cái đầu mỗi từ** (VD: Dự Án Diamond Sky). Tự định dạng khi rời ô nhập và khi lưu.
- Tùy chọn: file `sql/2026-11-05_chuan-hoa-ten.sql` sửa các tên đã có (có câu xem trước).

## [Chưa phát hành] — Sale tạo dự án; đổi tên kho
- **Sale được tạo dự án** (trước đây báo "violates row-level security policy"). Dự án Sale tạo ra tự được gán cho chính Sale đó nên vẫn thấy. **Cần chạy file SQL `sql/2026-11-05_sale-tao-du-an.sql`.**
- Kho "Kho lớn" đổi tên thành **Kho Trường Thịnh-BD** (cùng file SQL).

## [Chưa phát hành] — Đơn hàng làm lại theo dự án
- **Đơn hàng** mở ra **danh sách dự án** (Sale chỉ thấy dự án mình phụ trách) kèm Tổng cần / Đã đặt / **Đã cấp về** (tấn), % cấp/đặt và cảnh báo màu: xanh (an toàn), vàng (≥90%), cam (≥95%), đỏ (vượt đơn hoặc chưa có đơn mà đã có hàng về). Dự án nguy hiểm xếp lên đầu; có ô gõ tìm.
- Bấm một dự án: **bảng theo dõi đơn hàng** đúng mẫu — Chủng loại | Tổng cần | ĐH01, ĐH02… | Tổng đặt | **Đã cấp về** | Còn lại | Cấp/Đặt, tô màu từng dòng; các đơn sổ dọc bên dưới (bấm để mở, sửa/xóa).
- **Đã cấp về** = tổng SL xuất của các phiếu giao nhận nhập vào dự án (không trừ hàng trả đi, khác tồn kho).
- Không thay đổi CSDL.

## [Chưa phát hành] — Giao nhận theo dự án
- **Giao nhận** mở ra **danh sách dự án** (Sale chỉ thấy dự án mình phụ trách), có ô gõ tìm; mỗi dự án hiện số phiếu nhập vào, xuất ra, số phiếu chờ xác nhận, ngày phiếu gần nhất. Dự án có phiếu chờ xác nhận xếp lên đầu.
- Bấm một dự án để xem phiếu: **NHẬP VÀO dự án** nằm trên, **XUẤT RA khỏi dự án** nằm dưới; mỗi phần xếp theo thời gian (nút đổi Mới nhất/Cũ nhất ở trên).
- Phiếu điều chuyển giữa hai dự án hiện ở **cả hai dự án** (nhập vào ở dự án nhận, xuất ra ở dự án gửi).
- Link chia sẻ phiếu (`?note=`) vẫn mở thẳng đúng phiếu. Không thay đổi CSDL.

## [Chưa phát hành] — Cập nhật hiện ngay sau khi Merge
- Service worker (v3): luôn hỏi lại máy chủ khi tải file, nên bản mới hiện ngay thay vì phải chờ ~10 phút do trình duyệt giữ file cũ.
- Không thay đổi CSDL.

## [Chưa phát hành] — Lọc dự án bằng cách gõ
- Các ô chọn dự án (**Giao nhận** lọc + chọn nơi xuất/nhập, **Hao hụt**, **Đơn hàng**, **Bảng kê → dòng điều chỉnh**) đổi từ danh sách kéo thành **ô gõ để lọc**: gõ số hoặc một phần tên (không cần dấu), bấm hoặc Enter để chọn; phím mũi tên lên/xuống chọn.
- **Người dùng**: danh sách tick khách hàng và dự án có ô gõ lọc.
- Không thay đổi CSDL.

## [Chưa phát hành] — Tab Đơn hàng
- **Đơn hàng** (mục mới): mỗi dự án có **đơn hàng tổng** (tổng dự án cần, dùng chung số liệu với Kế hoạch) và các **đơn đặt thực tế** (đơn 1, 2, 3...) có dòng chủng loại, tiền cọc, ngày thu cọc, trạng thái.
- Khối lượng tính theo **tấn** (số lượng × trọng lượng chủng loại). Lượng **đã giao tới dự án** là con số chung của dự án (không gắn xe nào vào đơn nào).
- Cảnh báo: **vàng từ 90%, cam từ 95%, đỏ khi vượt 100%** tổng đơn đã đặt — cần đặt đơn mới để bù.
- Sale (dự án được phân), Kế toán, Admin được nhập; các vai trò khác chỉ xem.
- **Cần chạy SQL** `sql/2026-11-04_don-hang.sql` trên Supabase TRƯỚC khi Merge (thêm 2 bảng).

## [Chưa phát hành] — Hiện ảnh giao nhận dưới phiếu
- **Giao nhận → chi tiết phiếu**: ảnh giao nhận hiện thành các ô xem trước ngay dưới phiếu (nhiều tấm), bấm vào ô để mở ảnh lớn; PDF hiện ô biểu tượng.
- Có ô **+ Thêm ảnh** để tải thêm nhiều ảnh/file một lần.
- Không thay đổi CSDL.

## [Chưa phát hành] — Sale không thấy Tổng quan
- Vai trò **Sale**: ẩn mục **Tổng quan** (tổng giá trị tài sản công ty) ở thanh bên và thanh dưới điện thoại.
- Sale đăng nhập vào thẳng **Giao nhận**; link cũ trỏ vào Tổng quan cũng tự chuyển sang Giao nhận.
- Các vai trò khác không đổi. Không thay đổi CSDL.

## [Chưa phát hành] — Sửa lỗi hiển thị ô tick ở màn Người dùng
- Ô tick chọn khách hàng / dự án gán riêng bị kéo giãn và lệch xa tên; đã đặt lại kích thước đúng.

## [Chưa phát hành] — Đăng nhập bằng ID
- **Đăng nhập:** ô nhập đổi thành "ID đăng nhập"; ID không có `@` được tự thêm đuôi `@truongthinhequip.com`. Vẫn đăng nhập được bằng email đầy đủ.
- **Người dùng:** tạo tài khoản bằng ID; cột hiển thị ID.
- Lưu ý: địa chỉ ghép ra không phải hộp thư thật nên không dùng "quên mật khẩu qua email" — admin đặt lại mật khẩu.

## [Chưa phát hành] — Danh mục chuẩn Trường Thịnh (bảng giá 01/10/2026)
- **Danh mục**: thêm 2 cột **Trọng lượng (kg, ±5%)** và **Lớp mạ** (kẽm nóng/kẽm lạnh/sơn dầu/gang đúc/xi mạ); xem và sửa được ở từng thiết bị.
- Thêm **Xà gồ vuông 50x50x1.8, L=1500** (trị giá 84.000, 4,2 kg).
- Sửa trị giá **Xà gồ hộp L=1500**: 123.000 → 124.000.
- Gộp mã trùng: `XGH1500B` → `XGH1500`; `CD1200` → `NECD1200` (toàn bộ phiếu, tài sản, đơn giá, kế hoạch chuyển sang mã giữ lại).
- Sắp xếp lại thứ tự và nạp trọng lượng + lớp mạ cho cả 50 chủng loại theo bảng giá chuẩn.
- **Cần chạy SQL** `sql/2026-11-04_danh-muc-chuan.sql` trên Supabase TRƯỚC khi Merge (thêm cột mới).

## [Chưa phát hành] — Đổi mật khẩu
- Thanh trên cùng (mọi vai trò): thêm nút **Đổi mật khẩu** cạnh nút Đăng xuất.
- Cửa sổ đổi mật khẩu: nhập mật khẩu hiện tại, mật khẩu mới (tối thiểu 8 ký tự), nhập lại để xác nhận.
- Mật khẩu hiện tại được xác minh trước khi đổi; mỗi người chỉ đổi được mật khẩu của chính mình.
- Điện thoại: ẩn tên và nhãn vai trò trên thanh trên để vừa nút mới.
- Không thay đổi CSDL Supabase.

## [Chưa phát hành] — Phân quyền Sale nhiều khách hàng + theo dự án
- **Người dùng**: Sale được tick **nhiều khách hàng** và/hoặc **gán riêng từng dự án**; cột "Phụ trách" hiển thị cả hai.
- **Đối tác → Dự án**: Admin có khối "Sale theo sát dự án này" để gán/bỏ Sale cho từng dự án.
- Quy tắc: Sale thấy mọi dự án của khách hàng được gán + đúng các dự án được gán riêng. Sale chỉ được gán 1 dự án thì chỉ thấy dự án đó.
- **Vá lỗi bảo mật**: (1) Sale từng xem được phiếu giao nhận của mọi khách hàng; (2) Sale tự đổi được vai trò của mình thành Admin. Cả hai đã được chặn ở CSDL.
- Cần chạy `sql/2026-11-03_phan-quyen-sale.sql` trên Supabase TRƯỚC khi Merge (không chạy thì màn Người dùng báo lỗi).

## [Chưa phát hành] — Hai cột "Hàng gửi thanh lý" / "Hàng gửi trả lại"
- **Giao nhận → chi tiết phiếu:** sau cột "SL thực nhận" có thêm 2 cột **Hàng gửi thanh lý** và **Hàng gửi trả lại**. Lúc xác nhận phiếu nhập 2 số này (mặc định 0); không cho tổng 2 số lớn hơn số thực nhận.
- **Tình trạng** chỉ còn **Mới / Cũ** (chọn ở ô thả xuống khi xác nhận, mặc định Mới); cột thu hẹp để nhường chỗ cho 2 cột mới. Phiếu cũ tự quy về Mới/Cũ khi hiển thị.
- **CSDL:** thêm 2 cột `qty_thanh_ly`, `qty_tra_lai` vào `transfer_note_items` (mặc định 0, đã chạy).
- Hiện **chỉ ghi nhận**, chưa trừ vào tồn kho (Tài sản/Tổng quan) và bảng kê.

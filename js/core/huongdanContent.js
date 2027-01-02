// js/core/huongdanContent.js
// Nội dung tab "Hướng dẫn". Sửa chữ ở đây — không cần đụng giao diện (js/modules/huongdan.js).
// Mỗi bài: { id, title, sum (tóm tắt 1 dòng), steps: [...], tips: [...], warn: [...], go: { label, href } }
// Trong steps/tips/warn có thể dùng <b>…</b>. Không dùng thẻ khác.

export const ROLE_TABS = [
  { key: 'batdau', label: 'Bắt đầu' },
  { key: 'sale', label: 'Sale' },
  { key: 'dieu_phoi', label: 'Điều phối' },
  { key: 'kho', label: 'Kho' },
  { key: 'ke_toan', label: 'Kế toán' },
  { key: 'bgd', label: 'Ban giám đốc' },
  { key: 'admin', label: 'Admin' },
  { key: 'faq', label: 'Câu hỏi thường' },
  { key: 'quyen', label: 'Ai làm được gì' },
];

// ------------------------------------------------------------------ BẮT ĐẦU (mọi người)
const BAT_DAU = [
  {
    id: 'bd-dangnhap', title: 'Đăng nhập, đổi mật khẩu, dùng trên điện thoại',
    sum: 'ID đăng nhập là phần trước @ — không cần email thật.',
    steps: [
      'Vào <b>truongthinhequip.com</b>. Ô đầu nhập <b>ID đăng nhập</b> (ví dụ <b>sale1</b>), ô sau nhập mật khẩu.',
      'Lần đầu (hoặc khi Admin vừa đặt lại mật khẩu) app bắt <b>đổi mật khẩu</b>: nhập mật khẩu tạm, rồi mật khẩu mới ít nhất 8 ký tự.',
      'Đổi mật khẩu lúc nào cũng được: góc trên phải bấm <b>Đổi mật khẩu</b>.',
      'Trên điện thoại: bấm <b>☰</b> để mở menu; thanh dưới màn hình có các mục hay dùng nhất. Màn hình gập/điện thoại chữ nhỏ hơn laptop, bảng tự bỏ bớt cột phụ.',
      'Quên mật khẩu: báo <b>Admin</b> đặt lại (không ai đọc được mật khẩu cũ, kể cả Admin).',
    ],
    tips: ['App nhớ trang bạn đang xem: mở lại sẽ về đúng chỗ cũ.', 'Mỗi trang có địa chỉ riêng — copy link gửi Zalo cho đồng nghiệp là họ mở đúng trang đó.'],
  },
  {
    id: 'bd-khainiem', title: 'Hiểu nhanh: app này quản lý gì?',
    sum: 'Công ty cho thuê giàn giáo / cốp pha: hàng đi từ kho → dự án → về kho, tính tiền theo số ngày thuê.',
    steps: [
      '<b>Khách hàng</b> (công ty) có nhiều <b>dự án</b> (công trình). Mọi thứ đều gắn vào dự án: đơn hàng, phiếu giao nhận, bill, hao hụt, hồ sơ.',
      '<b>Phiếu giao nhận (PGN)</b> là chứng từ hàng đi / về. Nó quyết định <b>tồn kho</b> và <b>tiền thuê</b>. Phiếu có 2 trạng thái: <b>Chờ xác nhận (tạm)</b> và <b>Chính thức</b>.',
      '<b>Bill</b> = bảng kê tiền thuê theo kỳ, tính <b>chỉ từ phiếu chính thức</b> × giá × số ngày.',
      '<b>Hao hụt</b> = hàng công trình làm mất / hư, tính tiền đền riêng (không nằm trong bill thuê).',
      '<b>Tài sản</b> = Tại kho + Đang tại dự án. <b>Kế hoạch</b> = dự kiến nhập thêm / trả bớt của từng dự án theo tháng.',
      '<b>Sale</b> chỉ thấy khách hàng và dự án mình được gán. Điều phối, Kho, Kế toán, Admin, BGĐ thấy tất cả.',
    ],
    tips: ['Muốn xem số thật của hôm nay: vào <b>Tài sản</b> hoặc tab <b>Tồn kho</b> của dự án.'],
  },
  {
    id: 'bd-phieu-tam-ct', title: 'Phiếu TẠM và phiếu CHÍNH THỨC khác nhau thế nào?',
    sum: 'Đây là khái niệm quan trọng nhất của app.',
    steps: [
      '<b>Phiếu tạm (Chờ xác nhận):</b> Kho vừa ghi nhận xuất / nhập theo số trên giấy. Đã tính vào <b>tồn kho</b> ngay (theo số kho ghi) nhưng <b>chưa tính tiền thuê</b>.',
      '<b>Phiếu chính thức:</b> sau khi có số <b>thực nhận</b> được xác nhận (kèm ảnh / scan phiếu ký). Lúc này số thực nhận thay số kho ghi, và bắt đầu <b>tính vào bill</b>.',
      'Phiếu tạm để quá <b>3 ngày</b> chưa xác nhận: hiện đỏ cho mọi người (mục “Cần xử lý”, số đỏ trên menu Giao nhận). App <b>không tự xác nhận</b> thay bạn.',
      'Phiếu chỉ chuyển sang chính thức khi <b>đã đính kèm ít nhất 1 ảnh / file</b>.',
    ],
    warn: ['Sửa số lượng phiếu đã chính thức làm thay đổi tồn kho và tiền thuê — bắt buộc ghi lý do, và Kho + Điều phối sẽ nhận thông báo.'],
  },
  {
    id: 'bd-cantxuly', title: 'Mục “Cần xử lý” — bắt đầu ngày làm việc từ đây',
    sum: 'App tự gom việc đang trễ hoặc sắp tới hạn.',
    steps: [
      'Vào <b>Khách hàng & dự án</b> (Sale) hoặc <b>Tổng quan</b> (vai khác): thanh <b>Cần xử lý</b> ở đầu trang, bấm để mở danh sách.',
      'Các loại việc: dự án <b>vượt / sắp hết đơn hàng</b>; <b>phiếu chờ xác nhận</b> (quá 3 ngày thì đỏ); <b>hao hụt quá hạn khách phản hồi</b>; <b>bill chưa chốt</b> (3 ngày nhắc, 5 ngày đỏ); dự án đã có hàng mà <b>chưa lập đơn hàng</b>.',
      'Bấm vào một việc để nhảy thẳng đến đúng dự án, đúng tab.',
    ],
    tips: ['Thanh menu Giao nhận có số đỏ: là số phiếu tạm quá hạn + thông báo bạn chưa xem.'],
  },
];

// ------------------------------------------------------------------ SALE
const SALE = [
  {
    id: 'sale-ngay', title: 'Một ngày làm việc của Sale (tóm tắt)',
    sum: 'Đọc bài này trước, các bài sau là chi tiết từng việc.',
    steps: [
      '<b>Sáng:</b> mở <b>Khách hàng & dự án</b> → xem <b>Cần xử lý</b> → xử lý việc đỏ trước (phiếu chờ xác nhận, bill chưa ký, hao hụt khách chưa phản hồi).',
      '<b>Khi có xe giao / thu hồi hàng:</b> kiểm tra phiếu Kho đã ghi tạm → đính ảnh phiếu ký → xác nhận thực nhận (bài “Xác nhận phiếu”).',
      '<b>Cuối kỳ bill:</b> tính bill → xuất cho khách ký → tải bản ký lên → chốt (bài “Làm bill”).',
      '<b>Khi công trình trả thiếu / dư hàng:</b> lập đợt hao hụt (bài “Hao hụt”).',
      '<b>Hằng tháng:</b> cập nhật Kế hoạch nhập / trả hàng với công trình.',
    ],
  },
  {
    id: 'sale-khach-duan', title: 'Tạo khách hàng và dự án mới',
    sum: 'Chỉ làm 1 lần cho mỗi khách / dự án.',
    go: { label: 'Mở Khách hàng & dự án', href: '#/doitac' },
    steps: [
      'Vào <b>Khách hàng & dự án</b> → <b>+ Tạo khách hàng mới</b>: nhập tên công ty, mã số thuế, địa chỉ, số hợp đồng nguyên tắc (nếu có), số ngày công nợ.',
      'Tại mục <b>Cách tính bill</b> của khách, chọn <b>tính tiền thuê ngày cấp</b> và <b>ngày trả</b> có / không đúng theo hợp đồng. Khách mới mặc định tính cả hai ngày.',
      'Bấm vào khách → tab <b>Dự án</b> → <b>+ Tạo dự án mới</b>: tên dự án, vị trí, mã dự án, số hợp đồng dự án. Dự án bạn tạo <b>tự gán cho bạn</b> nên bạn thấy ngay.',
      'Dự án có thể chọn cách tính ngày cấp / ngày trả <b>riêng</b>; để giống khách thì app tự theo khách (khách đổi thì dự án đổi theo).',
    ],
    warn: ['Tên khách hàng / dự án nhập đúng, đủ, viết hoa nhất quán — trùng tên gần giống sẽ gây nhầm khi làm bill.'],
  },
  {
    id: 'sale-gia', title: 'Nhập bảng giá thuê',
    sum: 'Bill lấy giá từ đây. Giá sai thì bill sai.',
    go: { label: 'Mở Khách hàng & dự án', href: '#/doitac' },
    steps: [
      'Vào khách hàng → tab <b>Bảng giá</b>. Bảng là ma trận: dòng = chủng loại thiết bị, cột = <b>Giá mặc định</b> (theo hợp đồng nguyên tắc) và các cột dự án có giá riêng.',
      'Bấm vào ô giá để sửa, nhập giá đ/ngày → <b>Lưu báo giá</b>. Muốn nhập nhiều chủng loại một lần: <b>Nhập hàng loạt giá mặc định</b>.',
      'Dự án có giá riêng: sửa ô ở cột dự án, ghi <b>lý do đổi giá riêng</b> và <b>ngày hiệu lực</b>.',
      'Xem quá trình đổi giá: nút <b>Lịch sử giá</b>.',
    ],
    tips: ['Giá lấy theo <b>ngày cuối kỳ bill</b> (giá còn hiệu lực ở ngày đó). Đổi giá giữa kỳ cần ngày hiệu lực chính xác.', 'Chủng loại chưa có giá sẽ hiện 0 đ trong bill — kiểm tra trước khi xuất bill.'],
  },
  {
    id: 'sale-kehoach', title: 'Cập nhật Kế hoạch nhập / trả hàng',
    sum: 'Trao đổi với công trình, ghi lại để Kho & Điều phối chuẩn bị hàng.',
    go: { label: 'Mở Kế hoạch', href: '#/kehoach' },
    steps: [
      'Vào <b>Kế hoạch</b> → tab <b>Cập nhật kế hoạch</b> → chọn dự án.',
      'Bảng lưới hiện <b>đủ mọi chủng loại</b>. Cột <b>Tổng dự án cần</b>: hỏi công trình rồi điền — để biết đã cấp được bao nhiêu %.',
      'Điền số nhập thêm (dương) / trả bớt (âm) theo từng mốc <b>Tháng X – 2 tuần đầu / 2 tuần sau</b>. Có nút <b>Nhập đều / Trả đều / Chia đều</b> để rải nhanh cho nhiều mốc.',
      'Lưu. Tab <b>Kế hoạch tổng</b> (3 tháng tới) sẽ cộng số liệu mọi dự án và báo chủng loại nào <b>thiếu hàng</b>.',
    ],
  },
  {
    id: 'sale-donhang', title: 'Đơn hàng: theo dõi cấp hàng so với đơn đã đặt',
    sum: 'Đơn hàng tổng = dự án cần; các đơn 1, 2, 3 = đợt khách thực sự đặt.',
    go: { label: 'Mở Khách hàng & dự án', href: '#/doitac' },
    steps: [
      'Vào dự án → tab <b>Đơn hàng</b>. Bấm <b>Sửa đơn hàng tổng</b> để nhập tổng số lượng dự án cần.',
      '<b>+ Thêm đơn hàng</b>: số đơn, ngày đặt, dự kiến giao, tiền cọc, ngày thu cọc, trạng thái, các dòng chủng loại. Đính file scan đơn bằng <b>+ Tải file lên</b>.',
      'Bảng theo dõi so sánh: Tổng cần | ĐH1…n | Tổng đặt | <b>Đã cấp về</b> | Còn lại, tính theo <b>tấn</b>.',
      'Màu cảnh báo: <b>xanh</b> an toàn, <b>vàng</b> ≥ 90%, <b>cam</b> ≥ 95%, <b>đỏ</b> vượt đơn. <b>Tím</b> = đã có hàng về mà chưa lập đơn.',
    ],
    tips: ['“Đã cấp về” = tổng hàng xuất vào dự án, không trừ hàng trả đi (khác với tồn kho).'],
  },
  {
    id: 'sale-phieu-tao', title: 'Lập / kiểm tra phiếu giao nhận',
    sum: 'Thường Kho hoặc Điều phối lập; Sale kiểm tra, bổ sung, sửa phiếu tạm.',
    go: { label: 'Mở Giao nhận', href: '#/giaonhan' },
    steps: [
      'Vào <b>Giao nhận</b> → chọn dự án → thấy phiếu <b>nhập vào dự án</b> (phía trên) và <b>xuất ra khỏi dự án</b> (phía dưới).',
      'Tạo mới: <b>+ Tạo phiếu giao nhận mới</b> → nhập <b>Số phiếu theo đúng số ghi trên giấy</b>, <b>Ngày ký phiếu</b>, <b>Nơi xuất</b>, <b>Nơi nhập</b> (kho hoặc dự án).',
      '<b>Dòng hàng:</b> gõ <b>mã</b> (ví dụ RL1.5, H3) hoặc <b>tên</b> thiết bị để lọc, rồi nhập số lượng, tình trạng (Mới / Cũ). Bấm <b>+ Thêm dòng</b> cho chủng loại tiếp theo.',
      '<b>Vận chuyển</b> (không bắt buộc): người giao, quản lý duyệt, số xe, loại xe, đơn vị vận chuyển, phí vận chuyển (chỉ tính khi nơi nhập là dự án).',
      '<b>File đính kèm</b>: ảnh chụp / scan phiếu ký. Bấm <b>Kho ghi nhận tạm</b> để lưu.',
    ],
    tips: [
      'Số phiếu chỉ cần duy nhất <b>trong 1 khách hàng</b>. Trùng số, app cảnh báo và tự thêm đuôi -02, -03.',
      'Phiếu giữa 2 dự án hiện ở <b>cả hai dự án</b>.',
      'Mỗi phiếu có dòng <b>Ghi chú</b> để ghi nhớ trao đổi với khách; Sale ghi / sửa được cả khi phiếu đã chính thức.',
    ],
    warn: ['Gõ sai số phiếu hay chọn nhầm chủng loại là lỗi hay gặp nhất. Khi sửa phiếu, app liệt kê thay đổi để bạn xác nhận trước khi lưu.'],
  },
  {
    id: 'sale-phieu-xacnhan', title: 'Xác nhận phiếu (tạm → chính thức)',
    sum: 'Bước quan trọng nhất: chưa xác nhận thì chưa tính tiền.',
    go: { label: 'Mở Giao nhận', href: '#/giaonhan' },
    steps: [
      'Mở phiếu <b>Chờ xác nhận</b> (huy hiệu vàng). Bấm <b>Đính kèm</b> ảnh / PDF phiếu đã ký nếu chưa có.',
      'Cột <b>SL thực nhận</b> mặc định = số hàng xuất. <b>Sửa dòng nào bị lệch</b> so với thực tế.',
      'Nhận thêm chủng loại không có trên phiếu gốc: khai ở <b>Dòng phát sinh khi nhận</b>. Hàng nhận về là hư hỏng / không phải của Trường Thịnh: ghi vào cột <b>Hàng gửi thanh lý</b> / <b>Hàng gửi trả lại</b> (tổng 2 cột không lớn hơn số thực nhận).',
      'Hàng thiếu do công trình làm mất: <b>Quy đổi</b> từ dòng dư (ví dụ cắt ống dài thành ống ngắn) — chọn “Quy đổi từ dòng dư nào”, nhập mét dài nếu có.',
      'Bấm <b>Xác nhận toàn bộ phiếu</b>. Phiếu chuyển <b>Chính thức</b>, tính vào bill.',
      'Chọn <b>Đã ký nhận</b> khi người nhận đã ký (Kho / Kế toán / Điều phối / Admin làm bước này).',
    ],
    warn: [
      'Không có ảnh / file đính kèm thì app <b>chặn</b> không cho xác nhận.',
      'Phiếu đã vào bill / hao hụt / trả dư / quy đổi thì <b>khóa</b> không sửa được.',
    ],
  },
  {
    id: 'sale-phieu-sua', title: 'Sửa, xóa phiếu và thông báo',
    sum: 'Sale sửa được cả phiếu đã xác nhận — nhưng mọi thay đổi đều được báo và ghi nhật ký.',
    go: { label: 'Mở Giao nhận', href: '#/giaonhan' },
    steps: [
      'Mở phiếu → <b>✏ Sửa phiếu</b>. Phiếu <b>tạm</b>: sửa tự do. Phiếu <b>chính thức</b>: bắt buộc nhập <b>Lý do sửa</b>; Kho và Điều phối nhận thông báo.',
      'Bấm <b>Lưu thay đổi</b>, app liệt kê ➕ thêm dòng, ✏ đổi số lượng, ➖ xóa dòng → kiểm tra rồi OK. Không đổi gì thì app báo “Chưa có thay đổi nào”.',
      'Xóa: <b>🗑 Xóa phiếu</b> (nút cuối cửa sổ). Tồn kho và tiền thuê tự tính lại như chưa có phiếu. Kho / Admin nhận thông báo Sale đã xóa.',
      'Hộp <b>🔔</b> đầu trang Giao nhận: khi Điều phối đổi phiếu thuộc dự án bạn, bạn thấy ở đây → bấm <b>Đã xem tất cả</b> để tắt.',
      '<b>🔗 Copy link chia sẻ</b>: gửi Zalo cho người khác mở đúng phiếu.',
    ],
  },
  {
    id: 'sale-tonkho', title: 'Xem tồn kho của dự án',
    sum: 'Công trình đang giữ bao nhiêu thiết bị của mình.',
    go: { label: 'Mở Khách hàng & dự án', href: '#/doitac' },
    steps: [
      'Vào dự án → tab <b>Tồn kho</b>. Số = tồn đầu + hàng nhập − hàng trả, theo phiếu (tạm tính theo số kho ghi, chính thức theo số xác nhận).',
      'Chọn <b>ngày bất kỳ</b> để xem tồn cuối ngày đó — hữu ích khi đối chiếu với khách.',
    ],
    tips: ['Tồn <b>âm</b> nghĩa là công trình trả nhiều hơn mình đã giao (thường do thiếu phiếu cũ hoặc trả dư). Báo Kho / Điều phối kiểm tra.'],
  },
  {
    id: 'sale-hanggui', title: 'Hàng gửi (kho tạm): hàng hư và hàng không phải của Trường Thịnh',
    sum: 'Hàng về kho nhưng không nhập kho sử dụng.',
    go: { label: 'Mở Khách hàng & dự án', href: '#/doitac' },
    steps: [
      '<b>Hàng hư hỏng</b> (chờ thanh lý) và <b>hàng không phải của TT</b> (chờ trả chủ) ghi ở cột <b>Hàng gửi</b> khi xác nhận phiếu trả về. Số <b>còn</b> cộng dồn theo dự án + chủng loại ở tab <b>Hàng gửi</b>. Hàng hư trả về coi như <b>chưa trả</b>: bill và tồn dự án chỉ trừ phần hàng tốt; phần hư vẫn tính thuê cho đến khi lập <b>hao hụt</b> và khách đồng ý.',
      'Xử lý bằng <b>phiếu</b> (1 phiếu = 1 xe): <b>+ Phiếu thanh lý</b>, <b>+ Phiếu trả lại dự án</b> (hàng hư nhưng công trình giữ, cộng lại số liệu dự án, không tính tiền thuê), <b>+ Phiếu trả chủ</b>.',
      'Mỗi phiếu có số phiếu theo giấy, ngày ký, nơi xuất / nhận, dòng hàng (thấy số còn), thông tin vận chuyển và ảnh đính kèm. Hệ thống <b>chặn xuất vượt số còn</b>.',
    ],
  },
  {
    id: 'sale-haohut', title: 'Lập đợt hao hụt và lấy phản hồi của khách',
    sum: 'Khi công trình trả thiếu / mất / hư hàng.',
    go: { label: 'Mở Hao hụt', href: '#/haohut' },
    steps: [
      'Vào dự án → tab <b>Hao hụt</b> (hoặc menu <b>Hao hụt</b>) → lập <b>đợt mới</b>. Hạn phản hồi của khách do app đặt sẵn.',
      'Mỗi dòng: chọn chủng loại, <b>số lượng</b>, <b>giá trị hao hụt (đ)</b> (tự gợi ý từ danh mục, sửa được), <b>% còn lại</b> (mặc định điền sẵn, sửa riêng từng dòng). Thành tiền, VAT 10% và tổng tự tính.',
      '<b>Dòng số âm</b> = công trình trả <b>dư</b>, Trường Thịnh mua lại và <b>trừ vào tổng</b> để giảm tiền hao hụt. Dòng âm không cần nhập giá hay %. Bạn nhập cả số dương và số âm trong cùng 1 đợt.',
      'Gửi bản hao hụt cho khách. Khi khách <b>đồng ý</b>: bấm <b>Khách đồng ý — trừ số lượng</b> và chọn <b>ngày bắt đầu trừ</b> (nên là ngày đầu tiên hàng hao hụt không còn ở công trình).',
      'Từ ngày đó dự án bị trừ số lượng: <b>ngừng tính tiền thuê</b> phần hàng hao hụt. Đổi ý: <b>Hoàn về chờ phản hồi</b> (số lượng tự cộng lại).',
    ],
    tips: [
      'Khách không đồng ý: Sale làm việc trực tiếp với khách, app không có trạng thái tranh chấp. Phiếu vẫn ở <b>Chờ phản hồi</b>.',
      'Sau khi khách đồng ý, Sale <b>không sửa</b> phiếu được nữa (vì đã trừ số lượng). Cần sửa thì nhờ Admin / Kho / Kế toán hoàn về trước.',
      'Tiền hao hụt nằm ở <b>công nợ riêng</b>, không cộng vào bill thuê.',
    ],
    warn: ['Hao hụt chỉ ảnh hưởng tồn kho và tiền thuê khi trạng thái là <b>Đồng ý</b>. Chờ phản hồi thì chưa ảnh hưởng gì.'],
  },
  {
    id: 'sale-bill', title: 'Làm bill: tính → xuất cho khách → tải bản ký → chốt',
    sum: 'Bill chỉ chốt khi có bản khách ký xác nhận.',
    go: { label: 'Mở Khách hàng & dự án', href: '#/doitac' },
    steps: [
      '<b>Bước 1 — Tính bill.</b> Vào dự án → tab <b>Bill</b> → <b>Tạo bill</b>. App tự điền kỳ kế tiếp sau kỳ đã chốt gần nhất (ví dụ 16/1 → 15/2). Bill đầu tiên của dự án: chọn kỳ và <b>nhập tay lũy kế đến hết kỳ trước</b>. Bấm <b>Tính bill</b>.',
      'Kiểm tra bảng kê: Tồn đầu kỳ, Phát sinh tăng, Phát sinh giảm (mỗi dòng có mã phiếu để đối chiếu). Cần điều chỉnh thêm (giảm giá, hoàn tiền…) thì nhập <b>lý do</b> và <b>số tiền</b> (số âm nếu giảm). Tổng thanh toán đã gồm <b>VAT 10%</b> và hiện <b>lũy kế</b>.',
      '<b>Bước 2 — Xuất cho khách.</b> Bấm <b>Xuất Excel</b> gửi / in cho khách. Rồi bấm <b>Đã xuất cho khách — chờ ký</b>. Bill chuyển trạng thái <b>Chờ khách ký</b> và bắt đầu đếm ngày.',
      '<b>Bước 3 — Tải bản đã ký.</b> Khách ký bản cứng → chụp / scan → ở mục <b>File bill đã ký xác nhận</b> bấm <b>+ Tải file bill đã ký</b>. Nhiều file được.',
      '<b>Bước 4 — Chốt.</b> Bấm <b>Chốt bản đã ký</b> → OK. Bill <b>khóa</b>; lũy kế của bill này tự thành số đầu kỳ cho bill sau. Kỳ kế tiếp được tự điền sẵn.',
      'Xem lại mọi bill ở <b>Lịch sử</b> (kỳ, lũy kế, trạng thái, số ngày chờ).',
    ],
    tips: [
      '<b>Nháp</b> tính lại thoải mái: mỗi dự án chỉ có 1 bản chưa chốt cho mỗi kỳ, bấm cập nhật là ghi đè.',
      'Phiếu đổi sau khi đã lưu: app hiện hộp so sánh <b>khác bản đã lưu</b>. Khi chốt, app giữ đúng <b>bản khách đã ký</b>; phần chênh xử lý sau bằng dòng điều chỉnh.',
      'Nhắc việc: chưa chốt sau <b>3 ngày</b> hiện ở Cần xử lý; sau <b>5 ngày</b> báo đỏ. Bill chưa xuất thì tính từ ngày lưu.',
    ],
    warn: [
      'Không có file ký thì <b>không chốt được</b> (database cũng chặn).',
      'Bill đã chốt <b>không sửa / không tính lại</b>. Phát hiện sai lệch: tạo <b>dòng điều chỉnh</b> cho kỳ hiện tại đang mở.',
      'Phiếu phải <b>chính thức</b> mới vào bill. Phiếu tạm chưa xác nhận sẽ bị bỏ sót — xử lý hết phiếu chờ trước khi tính bill.',
    ],
  },
  {
    id: 'sale-hoso', title: 'Hồ sơ: scan hợp đồng và đơn hàng',
    sum: 'Lưu file để ai cần cũng mở được.',
    go: { label: 'Mở Khách hàng & dự án', href: '#/doitac' },
    steps: [
      'Vào khách hàng → tab <b>Hồ sơ</b> gom hợp đồng nguyên tắc + hồ sơ từng dự án. Ở cấp dự án, tab <b>Hồ sơ</b> có hợp đồng dự án và scan từng đơn hàng.',
      'Bấm <b>+ Tải file lên</b>, chọn ảnh / PDF. Bấm tên file để xem, ✕ để xóa (nếu có quyền).',
    ],
  },
];

// ------------------------------------------------------------------ ĐIỀU PHỐI
const DIEU_PHOI = [
  {
    id: 'dp-tong', title: 'Điều phối làm được gì?',
    sum: 'Nhập phiếu cho mọi dự án, mọi kho; không sửa bill / giá / hao hụt.',
    steps: [
      '<b>Làm được:</b> lập / sửa / xóa <b>phiếu giao nhận</b> của mọi dự án; xác nhận thực nhận; đính ảnh; lập <b>phiếu kho</b> (Nhập mới / Quy đổi / Điều chỉnh); lập <b>phiếu xuất trả</b> ở Kho tạm; <b>Danh mục</b>: thêm thiết bị mới, thêm / sửa nhà cung cấp; xem mọi số liệu.',
      '<b>Chỉ xem:</b> bill, hao hụt, giá, đơn hàng, khách hàng & dự án, người dùng. Các nút ghi ở đó tự ẩn.',
      'Khi bạn đổi phiếu của dự án nào, <b>Sale phụ trách dự án đó được báo</b> (hộp 🔔 ở trang Giao nhận của Sale).',
    ],
  },
  {
    id: 'dp-phieu', title: 'Lập phiếu giao nhận cho công trình',
    sum: 'Việc hằng ngày của Điều phối.',
    go: { label: 'Mở Giao nhận', href: '#/giaonhan' },
    steps: [
      'Vào <b>Giao nhận</b> → <b>+ Tạo phiếu giao nhận mới</b>.',
      'Nhập <b>Số phiếu theo giấy</b> (đúng số in trên phiếu), <b>Ngày ký</b>, <b>Nơi xuất</b> / <b>Nơi nhập</b>. Nếu chọn dự án, app hiện tên <b>khách hàng</b> bên dưới để bạn chắc chắn không nhầm.',
      'Thêm <b>dòng hàng</b>: gõ mã (RL1.0, H3, I2.5…) hoặc tên thiết bị. Nhập số lượng thật theo phiếu giấy.',
      'Điền xe: số xe, loại xe / tải trọng, đơn vị vận chuyển, phí vận chuyển — không bắt buộc (không phải xe nào cũng do Trường Thịnh chạy).',
      'Đính ảnh phiếu → <b>Kho ghi nhận tạm</b>. Phiếu <b>tính ngay vào tồn kho</b> (theo số vừa ghi), chưa tính tiền thuê.',
    ],
    tips: ['Giữa 2 dự án: chọn Nơi xuất = dự án A, Nơi nhập = dự án B. Phiếu hiện ở cả hai.'],
  },
  {
    id: 'dp-xacnhan', title: 'Xác nhận nhận hàng (tạm → chính thức)',
    sum: 'Nhớ: phiếu tạm quá 3 ngày sẽ báo đỏ cho mọi người.',
    go: { label: 'Mở Giao nhận', href: '#/giaonhan' },
    steps: [
      'Mở phiếu <b>Chờ xác nhận</b>, đính ảnh phiếu đã ký nếu thiếu (không có file thì không xác nhận được).',
      'Đối chiếu <b>SL thực nhận</b> với thực tế; sửa dòng lệch. Hàng nhận thêm ngoài phiếu: <b>Dòng phát sinh khi nhận</b>. Hàng hư / không phải của TT: cột <b>Hàng gửi thanh lý / trả lại</b>.',
      'Bấm <b>Xác nhận toàn bộ phiếu</b>. Rồi chọn <b>Đã ký nhận</b> khi chắc chắn người nhận đã ký.',
    ],
    warn: ['Phiếu dự án → kho: kho chỉ <b>cộng phần hàng tốt của Trường Thịnh</b>. Hàng hư và hàng của chủ khác nằm ở Kho tạm.'],
  },
  {
    id: 'dp-phieukho', title: 'Phiếu kho: Nhập mới, Quy đổi, Điều chỉnh',
    sum: 'Làm thay đổi số tài sản tại kho.',
    go: { label: 'Mở Tài sản', href: '#/taisan' },
    steps: [
      '<b>Nhập mới:</b> mua / nhận thiết bị từ nhà cung cấp. Nhập số chứng từ, ngày, <b>Nơi xuất (chọn nhà cung cấp, có nút + Thêm NCC)</b>, nơi nhập (kho), người giao, các dòng hàng (mã + số lượng).',
      '<b>Quy đổi:</b> biến loại này thành loại khác (cắt ống dài thành ống ngắn…). Nhập số âm cho loại bị cắt, số dương cho loại mới.',
      '<b>Điều chỉnh:</b> cộng / trừ để khớp số thực kiểm kê. Ghi lý do rõ ràng.',
      'Mỗi phiếu lưu tên người lập và giờ lập — xem ở <b>Lịch sử</b>.',
    ],
    warn: ['Điều chỉnh làm thay đổi tài sản công ty; chỉ làm khi đã kiểm đếm thực tế, và ghi chú lý do.'],
  },
  {
    id: 'dp-khotam', title: 'Kho tạm: xuất trả hàng gửi',
    sum: 'Thanh lý / trả lại dự án / trả chủ.',
    go: { label: 'Mở Kho tạm', href: '#/khotam' },
    steps: [
      'Tài sản → <b>Kho tạm</b>: bảng theo dự án + chủng loại, lọc theo dự án / loại hàng.',
      'Bấm <b>+ Phiếu thanh lý</b>, <b>+ Phiếu trả lại dự án</b> hoặc <b>+ Phiếu trả chủ</b> → nhập số phiếu, ngày, dòng hàng (mỗi dòng hiện số còn), vận chuyển, ảnh → <b>Lưu phiếu</b>.',
      'Lịch sử xuất trả gần đây ở cuối trang; xóa được cả phiếu nếu nhập nhầm.',
    ],
  },
  {
    id: 'dp-danhmuc', title: 'Danh mục: thêm thiết bị mới và nhà cung cấp',
    sum: 'Điều phối thêm mới được, không sửa / xóa thiết bị cũ.',
    go: { label: 'Mở Danh mục', href: '#/danhmuc' },
    steps: [
      'Menu <b>Danh mục</b> → nhóm thiết bị A–E → <b>+ Thêm thiết bị vào nhóm …</b>: nhập <b>Mã TB</b> chuẩn, tên, đơn vị tính, trọng lượng, lớp mạ.',
      '<b>Nhà cung cấp</b> → <b>+ Thêm nhà cung cấp</b> hoặc <b>Sửa</b>. Nhà cung cấp dùng làm “Nơi xuất” của phiếu Nhập mới.',
      'Loại xe, xe công ty, đơn vị vận chuyển: chỉ Admin sửa.',
    ],
  },
  {
    id: 'dp-thongbao', title: 'Thông báo và cảnh báo bạn cần nắm',
    sum: 'Hộp đỏ đầu trang Giao nhận.',
    go: { label: 'Mở Giao nhận', href: '#/giaonhan' },
    steps: [
      '<b>Sale sửa phiếu đã xác nhận</b> → Kho và Điều phối nhận thông báo: người sửa, lý do, số lượng đổi (ví dụ RL1.5 100 → 120). Xem xong bấm <b>Đã xem tất cả</b>.',
      '<b>Phiếu tạm quá 3 ngày</b>: hiện nhãn đỏ trên phiếu, trên menu và ở mục Cần xử lý.',
    ],
  },
];

// ------------------------------------------------------------------ KHO
const KHO = [
  {
    id: 'kho-tong', title: 'Kho làm gì trong app?',
    sum: 'Ghi nhận thực tế xuất / nhập, giữ số tồn đúng.',
    steps: [
      '<b>Mỗi khi xe đi / về:</b> ghi <b>phiếu giao nhận</b> ngay (bấm <b>Kho ghi nhận tạm</b>) — để tồn kho khớp thực tế.',
      '<b>Xác nhận thực nhận</b> khi hàng về đến nơi (hoặc hàng công trình trả về đã kiểm đếm).',
      'Làm <b>phiếu kho</b> (Nhập mới / Quy đổi / Điều chỉnh) ở mục Tài sản.',
      'Theo dõi <b>Kho tạm</b> (hàng hư, hàng của chủ khác) và lập phiếu xuất trả.',
      'Hộp đỏ <b>🔔</b>: Sale xóa phiếu, Sale sửa phiếu đã xác nhận → bạn cần nắm và bấm <b>Đã nắm tất cả</b>.',
    ],
  },
  {
    id: 'kho-phieu', title: 'Ghi phiếu giao nhận và xác nhận',
    sum: 'Xem bài Điều phối để có các bước chi tiết — Kho làm y hệt.',
    go: { label: 'Mở Giao nhận', href: '#/giaonhan' },
    steps: [
      '<b>+ Tạo phiếu giao nhận mới</b> → số phiếu theo giấy, ngày, nơi xuất / nhập, dòng hàng (gõ mã hoặc tên), ảnh → <b>Kho ghi nhận tạm</b>.',
      'Hàng đến nơi: mở phiếu → kiểm <b>SL thực nhận</b> → <b>Xác nhận toàn bộ phiếu</b> (phải có ảnh đính kèm).',
      'Chọn <b>Đã ký nhận</b> khi phiếu có chữ ký người nhận.',
      'Phiếu đã chính thức mà cần sửa: bắt buộc ghi lý do; Sale phụ trách dự án được báo.',
    ],
  },
  {
    id: 'kho-taisan', title: 'Xem và kiểm tra Tài sản',
    sum: 'Tổng sở hữu = Tại kho + Đang tại dự án.',
    go: { label: 'Mở Tài sản', href: '#/taisan' },
    steps: [
      'Vào <b>Tài sản</b>: bảng theo nhóm A–E, từng chủng loại có <b>Tại kho / Tại dự án / Tổng</b>. Bấm một chủng loại để xem chi tiết nằm ở đâu.',
      'Ô <b>Tồn đến hết ngày</b>: chọn ngày bất kỳ để xem số cuối ngày đó (tồn đầu + phiếu kho + mọi phiếu giao nhận đến ngày đó).',
      'Nút <b>+ Nhập mới</b>, <b>✂ Quy đổi</b>, <b>± Điều chỉnh</b>: lập phiếu kho. <b>Lịch sử</b>: xem mọi phiếu kho đã lập.',
    ],
  },
  {
    id: 'kho-haohut', title: 'Hao hụt: Kho duyệt “Khách đồng ý”',
    sum: 'Kho, Kế toán, Admin (và Sale) duyệt được.',
    go: { label: 'Mở Hao hụt', href: '#/haohut' },
    steps: [
      'Mở đợt hao hụt → sửa dòng (chủng loại, số lượng, giá, % còn lại) khi khách chưa đồng ý.',
      'Khách đồng ý: <b>Khách đồng ý — trừ số lượng</b> → chọn ngày hiệu lực. Phiếu đã thu tiền thì khóa.',
    ],
  },
];

// ------------------------------------------------------------------ KẾ TOÁN
const KE_TOAN = [
  {
    id: 'kt-tong', title: 'Kế toán làm gì trong app?',
    sum: 'Giá, bill, công nợ, hao hụt, ký nhận.',
    steps: [
      '<b>Bảng giá:</b> nhập / sửa giá mặc định và giá riêng từng dự án (mỗi lần đổi có lịch sử).',
      '<b>Bill:</b> xem, xuất Excel, theo dõi trạng thái (nháp / chờ ký / đã chốt) và <b>công nợ</b> (chưa thu / đã thu).',
      '<b>Hao hụt:</b> sửa phiếu, duyệt khách đồng ý, theo dõi thu tiền.',
      '<b>Phiếu giao nhận:</b> ghi ký nhận, ghi chú.',
    ],
  },
  {
    id: 'kt-bill', title: 'Theo dõi bill và xử lý điều chỉnh',
    sum: 'Bill đã chốt là số cuối cùng.',
    go: { label: 'Mở Khách hàng & dự án', href: '#/doitac' },
    steps: [
      'Vào khách hàng → tab <b>Bill</b> gom bill mọi dự án của khách; hoặc vào dự án → tab <b>Bill</b> → <b>Lịch sử</b>.',
      'Bấm một dòng để xem chi tiết (kỳ, lũy kế, file đã ký). Bill đã chốt có file ký đính kèm làm bằng chứng.',
      'Phát hiện sai lệch sau chốt: <b>Tạo dòng điều chỉnh</b> ở kỳ hiện tại đang mở (không sửa bill cũ). Dòng điều chỉnh tự vào bill kế tiếp.',
      'Cột <b>Công nợ</b>: cập nhật trạng thái thu tiền. Các cột công nợ vẫn sửa được ở bill đã chốt.',
    ],
    warn: ['VAT thuê = 10%. Bill đã lưu trước đó giữ đúng mức VAT đã lưu.'],
  },
  {
    id: 'kt-gia', title: 'Nhập và sửa giá',
    sum: 'Giá lấy theo ngày cuối kỳ bill.',
    go: { label: 'Mở Khách hàng & dự án', href: '#/doitac' },
    steps: [
      'Khách hàng → <b>Bảng giá</b> → bấm ô giá → sửa → <b>Lưu báo giá</b>.',
      '<b>Nhập hàng loạt giá mặc định</b> cho nhiều chủng loại cùng lúc.',
      'Nhớ điền <b>ngày hiệu lực</b> và <b>lý do</b> khi đổi giá riêng của dự án. Xem <b>Lịch sử giá</b> để truy vết.',
    ],
  },
];

// ------------------------------------------------------------------ BGĐ
const BGD = [
  {
    id: 'bgd-tong', title: 'Ban giám đốc xem gì, ở đâu?',
    sum: 'BGĐ chỉ xem — không có nút ghi.',
    steps: [
      '<b>Tổng quan:</b> quy mô tài sản, doanh thu ước tính theo tuần, cảnh báo thiếu hàng.',
      '<b>Tài sản:</b> Tại kho / Tại dự án / Tổng theo từng chủng loại; chọn ngày bất kỳ để xem lại.',
      '<b>Kế hoạch:</b> kế hoạch nhập / trả 3 tháng tới theo nhóm A–E, có bộ lọc <b>Chỉ thiếu hàng</b>.',
      '<b>Khách hàng & dự án:</b> tình trạng từng dự án: đơn hàng, phiếu chờ, hao hụt chờ khách, hợp đồng & công nợ, bill.',
      'Mục <b>Cần xử lý</b> cho biết việc nào đang trễ.',
    ],
    tips: ['Trên điện thoại: bảng giữ cột quan trọng, cột phụ được ẩn.'],
  },
];

// ------------------------------------------------------------------ ADMIN
const ADMIN = [
  {
    id: 'ad-user', title: 'Tạo tài khoản và gán Sale phụ trách',
    sum: 'Sale chỉ thấy khách hàng / dự án được gán.',
    go: { label: 'Mở Người dùng', href: '#/users' },
    steps: [
      'Menu <b>Người dùng</b> → <b>+ Thêm người dùng</b>: nhập ID (không cần email thật), họ tên, vai trò (Sale / Điều phối / Kho / Kế toán / BGĐ / Admin), mật khẩu tạm.',
      'Vai Sale: tick <b>nhiều khách hàng</b> (thấy mọi dự án của khách) và / hoặc tick <b>từng dự án</b>. Ô lọc gõ tên để tìm nhanh.',
      'Bấm <b>Sao chép</b> để lấy thông tin đăng nhập gửi người dùng; họ sẽ bị bắt đổi mật khẩu lần đầu.',
      'Gán Sale cho một dự án cụ thể còn làm được ở Khách hàng & dự án → dự án → khối “Sale theo sát dự án này”.',
    ],
  },
  {
    id: 'ad-matkhau', title: 'Đặt lại mật khẩu',
    sum: 'Không ai đọc được mật khẩu cũ.',
    go: { label: 'Mở Người dùng', href: '#/users' },
    steps: [
      'Người dùng → <b>Sửa</b> → <b>Đặt lại mật khẩu</b> → app sinh mật khẩu tạm. Gửi cho người đó; họ đăng nhập sẽ phải đổi ngay.',
    ],
  },
  {
    id: 'ad-danhmuc', title: 'Danh mục: thiết bị, nhà cung cấp, xe, đơn vị vận chuyển',
    sum: 'Dữ liệu dùng chung cho mọi phiếu.',
    go: { label: 'Mở Danh mục', href: '#/danhmuc' },
    steps: [
      '<b>Thiết bị</b> theo nhóm A–E: mã TB chuẩn, tên, đơn vị, trọng lượng (kg), lớp mạ; sửa / xóa.',
      '<b>Nhà cung cấp</b>, <b>Loại xe</b>, <b>Xe công ty</b>, <b>Đơn vị vận chuyển</b>: thêm / sửa / xóa.',
    ],
    warn: ['Mã thiết bị đã dùng trong phiếu thì đừng đổi nghĩa — đổi mã chuẩn sẽ làm lệch lịch sử.'],
  },
  {
    id: 'ad-giamsat', title: 'Việc Admin nên kiểm tra định kỳ',
    sum: 'Tránh số liệu lệch âm thầm.',
    steps: [
      '<b>Phiếu tạm quá 3 ngày</b> chưa xác nhận — nhắc người phụ trách.',
      '<b>Tồn âm</b> ở dự án (ở Tồn kho dự án): thường do thiếu phiếu cũ hoặc nhập nhầm.',
      '<b>Bill chờ ký quá 5 ngày</b> (đỏ) — nhắc Sale lấy bản ký.',
      '<b>Hao hụt quá hạn khách phản hồi</b>.',
      'Chủng loại <b>chưa có giá</b> trong bảng giá (bill sẽ hiện 0 đ).',
    ],
  },
];

export const GUIDES = {
  batdau: BAT_DAU, sale: SALE, dieu_phoi: DIEU_PHOI, kho: KHO, ke_toan: KE_TOAN, bgd: BGD, admin: ADMIN,
};

// Hình minh họa: id bài → { số bước (tính từ 1): [tên file trong img/guide, ...] }.
// Hình chụp từ app thật với dữ liệu mẫu; khung đỏ đánh số là chỗ cần bấm / cần nhìn.
const IMG_MAP = {
  'bd-cantxuly': { 1: ['cantxuly'] },
  'sale-khach-duan': { 1: ['khach-list', 'khach-moi'], 2: ['khach-chung'], 3: ['khach-duan', 'duan-moi'] },
  'sale-gia': { 1: ['banggia'] },
  'sale-kehoach': { 1: ['kehoach-tong'], 2: ['kehoach-cn'] },
  'sale-donhang': { 2: ['donhang'] },
  'sale-phieu-tao': { 1: ['gn-list'], 2: ['gn-tao'] },
  'sale-phieu-xacnhan': { 1: ['gn-chitiet'] },
  'sale-phieu-sua': { 1: ['gn-chinhthuc'], 2: ['gn-sua'] },
  'sale-tonkho': { 1: ['tonkho'] },
  'sale-hanggui': { 1: ['hanggui'] },
  'sale-haohut': { 1: ['haohut', 'haohut-moi'], 4: ['haohut-chitiet'] },
  'sale-bill': { 1: ['bill-1', 'bill-2'], 2: ['bill-3', 'bill-4'], 3: ['bill-5'], 4: ['bill-6'], 5: ['bill-7', 'bill-9'], 6: ['bill-8'] },
  'sale-hoso': { 1: ['hoso'] },
  'dp-phieu': { 1: ['gn-projects'], 2: ['gn-tao'] },
  'dp-xacnhan': { 1: ['gn-chitiet'] },
  'dp-phieukho': { 1: ['taisan', 'phieukho-nhap'] },
  'dp-khotam': { 1: ['khotam'] },
  'dp-danhmuc': { 1: ['danhmuc'] },
  'kho-phieu': { 1: ['gn-tao'], 2: ['gn-chitiet'] },
  'kho-taisan': { 1: ['taisan'] },
  'kt-bill': { 1: ['bill-8'] },
  'kt-gia': { 1: ['banggia'] },
  'bgd-tong': { 2: ['bgd-taisan'], 3: ['bgd-kehoach'] },
  'ad-user': { 1: ['users', 'user-moi'] },
  'ad-danhmuc': { 1: ['danhmuc'] },
};
Object.values(GUIDES).flat().forEach(g => { if (IMG_MAP[g.id]) g.img = IMG_MAP[g.id]; });

// ------------------------------------------------------------------ CÂU HỎI THƯỜNG
export const FAQ = [
  { g: 'Phiếu giao nhận', q: 'Đã lập phiếu rồi mà bill không thấy hàng?', a: 'Bill chỉ tính <b>phiếu chính thức</b>. Mở phiếu, kiểm tra còn nhãn “Chờ xác nhận” thì đính ảnh và bấm <b>Xác nhận toàn bộ phiếu</b>. Sau đó tính lại bill (bản nháp sẽ cập nhật).' },
  { g: 'Phiếu giao nhận', q: 'Bấm xác nhận mà app báo thiếu file?', a: 'Phiếu phải có ít nhất <b>1 ảnh / PDF đính kèm</b> (phiếu ký scan) mới chuyển được sang chính thức. Đính file ở dòng đính kèm rồi xác nhận lại.' },
  { g: 'Phiếu giao nhận', q: 'Nhập sai số lượng trên phiếu đã chính thức, sửa thế nào?', a: 'Mở phiếu → <b>✏ Sửa phiếu</b> → sửa → ghi <b>Lý do sửa</b> (bắt buộc) → Lưu thay đổi. Kho và Điều phối được báo. Nếu phiếu đã nằm trong bill đã chốt / hao hụt / quy đổi thì bị khóa — nhờ Kế toán làm dòng điều chỉnh.' },
  { g: 'Phiếu giao nhận', q: 'Báo “số phiếu đã tồn tại”?', a: 'Số phiếu chỉ cần duy nhất trong 1 khách hàng. Kiểm tra lại số trên giấy. Nếu thật sự trùng (phiếu khác cùng số), app tự thêm đuôi -02, -03.' },
  { g: 'Phiếu giao nhận', q: 'Phiếu tạm đã tính vào tồn kho chưa?', a: 'Có — ngay khi Kho ghi tạm, tồn kho và Tài sản đã tính theo số kho ghi. Nhưng <b>chưa tính tiền thuê</b> cho đến khi chính thức.' },
  { g: 'Phiếu giao nhận', q: 'Xóa nhầm phiếu thì sao?', a: 'Phiếu xóa không khôi phục được; tồn kho và tiền thuê tự tính lại như chưa có phiếu. Kho / Admin được báo. Lập lại phiếu với đúng số phiếu giấy.' },
  { g: 'Phiếu giao nhận', q: 'Hàng công trình trả về bị hư hoặc không phải của mình?', a: 'Khi xác nhận phiếu, ghi số đó vào cột <b>Hàng gửi thanh lý</b> (hư) hoặc <b>Hàng gửi trả lại</b>. Hàng này không cộng vào kho sử dụng, nằm ở <b>Kho tạm</b>, rồi xử lý bằng phiếu thanh lý / trả lại dự án / trả chủ.' },
  { g: 'Tồn kho', q: 'Tồn kho của dự án bị âm?', a: 'Công trình trả nhiều hơn số đã giao theo phiếu. Nguyên nhân hay gặp: thiếu phiếu giao cũ, số đầu kỳ chưa nhập, trả dư (mua lại). Bill <b>không hoàn tiền</b> phần âm (tính tiền thuê 0, hiện dòng “trả dư”). Báo Admin / Kho rà soát.' },
  { g: 'Tồn kho', q: 'Tổng tài sản có bị cộng 2 lần không?', a: 'Không. Tổng sở hữu = Tại kho + Đang tại dự án, cùng một quy tắc tính cho Tài sản, Tổng quan, Kế hoạch và Tồn kho dự án.' },
  { g: 'Bill', q: 'Bill tính sai so với khách tự đếm?', a: 'Bấm từng dòng để xem <b>mã phiếu</b>, đối chiếu với phiếu giấy. Hay gặp: phiếu tạm chưa xác nhận (chưa vào bill), sai ngày ký, sai đơn giá, ngày cấp / ngày trả cài khác hợp đồng (<b>Cách tính bill</b> của khách / dự án).' },
  { g: 'Bill', q: 'Vì sao không chốt được bill?', a: 'Phải <b>tải ít nhất 1 file bill đã ký</b> lên trước. Ngoài ra kỳ không được chồng lên kỳ đã chốt.' },
  { g: 'Bill', q: 'Muốn sửa bill đã chốt?', a: 'Không sửa được (số đã khách ký). Tạo <b>dòng điều chỉnh</b> cho kỳ hiện tại — số được cộng / trừ vào bill kế tiếp.' },
  { g: 'Bill', q: 'Lũy kế là gì, lấy ở đâu?', a: 'Lũy kế = tổng tiền thuê <b>chưa VAT</b> từ đầu hợp đồng đến hết kỳ. Bill đầu tiên của dự án: nhập tay “lũy kế đến hết kỳ trước”. Các bill sau tự lấy từ bill đã chốt trước đó.' },
  { g: 'Bill', q: 'Kỳ bill chọn thế nào?', a: 'Theo kỳ bill trước: kỳ trước 16/1 → 15/2 thì kỳ này 16/2 → 15/3; kỳ trước kết thúc cuối tháng thì kỳ này cuối tháng sau. App tự điền, sửa được khi cần. Mỗi dự án kỳ khác nhau, không cần đồng nhất.' },
  { g: 'Bill', q: 'Khách chưa ký, đã 5 ngày app báo đỏ?', a: 'Đúng thiết kế: nhắc Sale lấy bản ký. Khi có bản ký thì tải lên và chốt; màu đỏ mất. Nếu khách yêu cầu sửa số, sửa phiếu → tính lại → xuất bản mới (vẫn là 1 bản nháp / chờ ký cho kỳ đó).' },
  { g: 'Bill', q: 'VAT bao nhiêu?', a: 'Bill thuê định kỳ dùng VAT <b>10%</b>. Bill đã lưu trước đó giữ mức đã lưu.' },
  { g: 'Hao hụt', q: 'Lập hao hụt rồi mà tồn kho không đổi?', a: 'Hao hụt chỉ trừ số lượng khi trạng thái là <b>Khách đồng ý</b> (và từ ngày hiệu lực đã chọn). Đang <b>Chờ phản hồi</b> thì chưa đổi gì.' },
  { g: 'Hao hụt', q: 'Tiền hao hụt có nằm trong bill thuê không?', a: 'Không. Tiền hao hụt theo dõi ở công nợ riêng. Bill thuê chỉ thay đổi bằng việc <b>ngừng tính tiền thuê</b> phần hàng đã được trừ.' },
  { g: 'Hao hụt', q: 'Công trình trả dư hàng, nhập thế nào?', a: 'Nhập <b>số lượng âm</b> trong cùng đợt hao hụt với phần thiếu. Tiền hao hụt tự trừ đi (Trường Thịnh mua lại). Khi khách đồng ý, tồn của dự án cộng lại đúng số âm đó.' },
  { g: 'Hao hụt', q: 'Sale sửa được phiếu hao hụt không?', a: 'Được khi khách chưa đồng ý. Sau khi <b>Khách đồng ý</b> thì Sale không sửa; cần Admin / Kho / Kế toán <b>Hoàn về chờ phản hồi</b> rồi sửa.' },
  { g: 'Giá', q: 'Bill ra giá 0 đ?', a: 'Chủng loại đó chưa có giá trong <b>Bảng giá</b> của khách (hoặc chưa có giá hiệu lực tại ngày cuối kỳ). Bổ sung giá, rồi tính lại bill.' },
  { g: 'Giá', q: 'Đổi giá giữa kỳ thì tính thế nào?', a: 'Bill lấy giá còn hiệu lực ở <b>ngày cuối kỳ</b> cho cả kỳ. Nếu cần tách, báo Kế toán để xử lý bằng điều chỉnh.' },
  { g: 'Tài khoản & quyền', q: 'Sale không thấy dự án nào đó?', a: 'Sale chỉ thấy khách hàng / dự án được gán. Nhờ Admin gán trong <b>Người dùng</b>.' },
  { g: 'Tài khoản & quyền', q: 'Vì sao em không thấy nút Tạo / Sửa?', a: 'Vai của bạn không có quyền ghi ở mục đó (ví dụ Điều phối chỉ xem bill, BGĐ chỉ xem). Xem bảng <b>Ai làm được gì</b>.' },
  { g: 'Tài khoản & quyền', q: 'Quên mật khẩu?', a: 'Báo Admin đặt lại. Đăng nhập xong bạn sẽ phải đổi mật khẩu ngay.' },
  { g: 'Sử dụng', q: 'Số liệu không cập nhật / vừa sửa xong không thấy?', a: 'Thao tác của chính bạn luôn cập nhật ngay. Số do người khác sửa có thể chậm tối đa 30 giây — bấm F5. Sau khi app có bản mới: <b>Ctrl+F5 hai lần</b>.' },
  { g: 'Sử dụng', q: 'Có dùng được trên điện thoại?', a: 'Có. Bấm ☰ mở menu; thanh đáy có các mục hay dùng. Màn nhỏ bảng tự ẩn cột phụ, dòng hàng hiện thành thẻ.' },
  { g: 'Sử dụng', q: 'Ô ngày nhập thế nào?', a: 'Luôn hiển thị <b>ngày/tháng/năm</b> (dd/mm/yyyy). Bấm biểu tượng lịch để chọn.' },
  { g: 'Sử dụng', q: 'Gõ tìm thiết bị thế nào nhanh nhất?', a: 'Trong ô chọn chủng loại gõ <b>mã</b> (rl1.0, h3, i2) hoặc <b>tên</b> (xà gồ hộp 3m) đều ra; không cần gõ dấu.' },
];

// ------------------------------------------------------------------ BẢNG QUYỀN
// ✔ = làm được, 👁 = chỉ xem, — = không thấy/không làm
export const MATRIX_COLS = ['Sale', 'Điều phối', 'Kho', 'Kế toán', 'BGĐ', 'Admin'];
export const MATRIX = [
  ['Xem khách hàng & dự án', ['Của mình', '👁', '👁', '👁', '👁', '✔']],
  ['Tạo / sửa khách hàng, dự án, bảng giá', ['✔ (của mình)', '👁', '👁', '✔', '👁', '✔']],
  ['Đơn hàng', ['✔', '👁', '👁', '✔', '👁', '✔']],
  ['Kế hoạch nhập / trả', ['✔', '👁', '👁', '👁', '👁', '✔']],
  ['Lập phiếu giao nhận, xác nhận thực nhận', ['✔', '✔', '✔', '👁', '👁', '✔']],
  ['Sửa phiếu đã xác nhận (ghi lý do)', ['✔', '✔', '✔', '—', '👁', '✔']],
  ['Đánh dấu “Đã ký nhận”', ['—', '✔', '✔', '✔', '—', '✔']],
  ['Ghi chú trên phiếu', ['✔', '✔', '✔', '✔', '—', '✔']],
  ['Xóa phiếu', ['✔', '✔', '✔', '—', '—', '✔']],
  ['Phiếu kho (Nhập mới / Quy đổi / Điều chỉnh)', ['—', '✔', '✔', '✔', '—', '✔']],
  ['Kho tạm: phiếu xuất trả', ['✔', '✔', '✔', '—', '—', '✔']],
  ['Bill: tính, lưu, chốt', ['✔', '👁', '👁', '✔', '👁', '✔']],
  ['Bill: dòng điều chỉnh sau chốt', ['—', '—', '—', '✔', '—', '✔']],
  ['Hao hụt: lập / sửa', ['✔ (khi khách chưa đồng ý)', '👁', '✔', '✔', '👁', '✔']],
  ['Hao hụt: duyệt “Khách đồng ý”', ['✔', '—', '✔', '✔', '—', '✔']],
  ['Danh mục: thêm thiết bị / nhà cung cấp', ['—', '✔', '—', '—', '—', '✔']],
  ['Danh mục: sửa, xóa, xe, vận chuyển', ['—', '—', '—', '—', '—', '✔']],
  ['Tổng quan', ['—', '✔', '✔', '✔', '✔', '✔']],
  ['Quản lý người dùng', ['—', '—', '—', '—', '—', '✔']],
];

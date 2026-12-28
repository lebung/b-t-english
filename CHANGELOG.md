# Changelog

Định dạng theo [Keep a Changelog](https://keepachangelog.com/), phiên bản theo SemVer.

## [2.0.0] – 2026-12-28

### Mở app, bấm một nút, học trọn một buổi

Bản lớn cho cả máy tính và điện thoại (điện thoại cũng lên 2.0.0). Dữ liệu học, bài làm dở và cài đặt cũ giữ nguyên. Nên cập nhật cả hai máy để tiến độ mới đồng bộ đủ.

**Nút và mục đổi chỗ (nên đọc trước)**
- Thanh bên Tiếng Anh còn 6 mục: Hôm nay · Lộ trình · Kỹ năng · Từ vựng · Thi thử IELTS · Tiến độ. Nghe, Nói, Đọc, Viết, Ngữ pháp, Truyện tương tác và Gia sư AI nằm trong Kỹ năng. **Ctrl+1–6 theo thứ tự mới.**
- Tiến độ mở bằng tab Năng lực; Thống kê, Phiêu lưu và Huấn luyện AI là các tab bên cạnh.
- Lập trình: Lịch sử và Phân tích gộp thành một mục.
- Điện thoại: nút chấm thẻ đổi thành Lại / Khó / Tốt / Dễ, giống máy tính.

**Buổi học hôm nay**
- Chọn 10, 20 hoặc 40 phút. App xếp các chặng Ôn thẻ → Nghe và đọc → Nói và viết → Kiểm tra nhanh, có thanh dẫn sang chặng tiếp theo.
- Bỏ qua hay mở lại từng chặng, thoát ra rồi vào lại vẫn đúng chỗ. Học được khi ngoại tuyến và không cần AI.
- Màn Hôm nay mới: một thẻ lớn có tranh cảnh, chỉ một nút chính.

**Biết mình vững gì, sai gì**
- Năng lực xếp từng chủ đề vào Đã kiểm chứng, Cần củng cố hoặc Đang vướng, dựa trên câu bạn đã trả lời chứ không theo số bài đã mở.
- "Lỗi cần sửa lại" ở Hôm nay: làm vài câu tương tự, đúng đủ thì lỗi được gỡ.

**Nội dung mới**
- 166 câu tình huống cho 83 bài giáo trình A1–A2.
- 6 bài đọc, 5 bài nghe, 16 đề nói và 13 đề viết, chủ yếu bậc C1–C2.

**Giao diện**
- Phông Be Vietnam Pro, màu riêng cho từng chế độ, bìa truyện lớn. Nút và ô số không bị chật khi dùng cỡ chữ rất lớn.
- Điện thoại có trang tìm kiếm dùng được khi ngoại tuyến.

**Sửa lỗi**
- Trình soạn Java không còn mất chữ vừa gõ khi máy chậm.
- Đồng bộ: dòng tải về bị lỗi được giữ lại để thử tiếp. Hai máy cùng học khi ngoại tuyến không mất lượt lỗi và cùng dùng một kế hoạch 12 tuần.
- Đổi tài khoản trên cùng máy không còn thấy bài đang dở của người trước.

## [1.47.0] – 2026-12-13

### Giao diện mới: mở app là biết hôm nay làm gì, màn làm bài tập trung, hai nền tảng chung một kiểu

Bản này gom cả đợt nâng cấp giao diện sau 1.46.0. Dữ liệu, bài làm dở và cài đặt cũ giữ nguyên. Bản điện thoại 1.7.0 có cùng thay đổi.

**Nút và màn đổi chỗ (nên đọc trước)**
- Màn thi ISTQB, luyện và thi thử OCP, IELTS chạy ở chế độ tập trung: ẩn thanh bên, thanh trên và ô tìm. Nút "Hủy bài" không còn trên màn làm bài: bấm "Thoát" để chọn "Lưu và thoát" hoặc "Hủy bài này". Thanh đáy: Trước · Đánh dấu · Sau/Nộp bài; phím tắt giữ nguyên (b, số, mũi tên, f).
- Thanh bên Tiếng Anh còn 12 mục: Khóa video VOA và Giáo trình là tab trong Hành trình; Thống kê, Phiêu lưu, Huấn luyện AI gộp thành "Tiến độ". **Ctrl+3 trở đi đổi**: Ctrl+3 Nghe … Ctrl+8 Thi thử IELTS, Ctrl+9 Từ vựng. Thanh bên ISTQB theo nhóm Hôm nay / Học / Luyện / Tiến độ – **Ctrl+1–8 theo thứ tự mới**. Lập trình: Xếp lớp là nút ở Hôm nay.
- Thanh trên bỏ cấp, XP và thanh lên cấp (xem ở Hôm nay); thêm biểu tượng đồng bộ (bảng "Đồng bộ"). Ctrl+R chỉ ôn thẻ ở Tiếng Anh.
- ISTQB: chọn "Ngôn ngữ đề thi" một chỗ ở trang chủ (bỏ hàng Tiếng Việt / Song ngữ / Tiếng Anh và "Đối chiếu song ngữ" ở kết quả). "Bài học FL-x" ở kết quả thành "Học lại FL-x". Bài dở hỏi "Làm tiếp bài cũ".
- Lập trình: bài tập Java đề và code cạnh nhau (kéo vạch chia); "Làm lại từ đầu" dời lên thanh tab file và hỏi lại. Chứng chỉ OCP: "Luyện ngẫu nhiên" và "Thi thử (50 câu)" sang bên phải tiêu đề.
- IELTS: bỏ hàng 40 ô câu và tab Part ở đầu màn làm bài; trình phát Listening ở hàng đáy, nút dừng của đề thi thử là "Dừng hẳn" (hỏi lại); "Cỡ chữ đề" ở đầu mỗi Part; Writing nút chính "Nộp bài để chấm band". Đề thi thử đổi tên "Đề số n" → "Đề thi thử n".
- Phân tích ISTQB: ba nút báo cáo sang bên phải tiêu đề (1280). Huấn luyện AI: "AI phân tích lại" nằm dưới hàng tab Tiến độ. Kết quả ISTQB có "Báo dịch chưa ổn" cạnh "Xem bản gốc tiếng Anh".
- Bài giáo trình: "Đánh dấu đã học xong" vẫn còn (nút phụ); bài tự đánh dấu xong ở bước cuối.

**Mở app là biết hôm nay làm gì**
- Trang đầu của cả ba chế độ tên "Hôm nay", mở bằng thẻ "Việc tiếp theo" với đúng một nút chính (có bài dở thì nút là "Làm tiếp"). Số liệu thành một dải một dòng; số chi tiết ở Tiến độ, Phân tích, Thống kê.
- ISTQB: bỏ thẻ Mức sẵn sàng, Tiến độ, Tiến độ theo chương ở trang chủ; số liệu duyệt câu sang Ngân hàng câu hỏi; Phân tích thành ba tab; Lịch sử có hàng lọc.
- Lập trình: một "Việc tiếp theo" chọn từ cả Khóa Java và OCP; bỏ thẻ mời chứng chỉ và nút ở tiêu đề; 11 chủ đề OCP thành danh sách. Khi chưa cài Java, thẻ "Bộ chạy Java" nằm dưới thẻ tiến độ.
- Tiếng Anh: thẻ ôn chỉ nhắc một lần; lưới kỹ năng chỉ còn ở Hành trình; thư viện Nghe, Đọc, Truyện tương tác, VOA, Ngữ pháp, Phòng nói, Xưởng viết, Giáo trình mở bằng thẻ "Làm tiếp"/gợi ý ngay màn đầu; "Tạo … bằng AI" là nút phụ.

**Làm bài xong luôn biết bước tiếp theo**
- Kết quả ISTQB, OCP, IELTS: "Xem lại N câu sai" là nút chính, rồi danh sách xem lại gập từng câu, "Bước tiếp theo", "Phân tích bài này" (gập). Cỡ chữ câu Vừa / Lớn / Rất lớn. Đề chuẩn và đề mẫu không hiện K/LO/nguồn khi đang làm.
- Bài giáo trình thành phiên học có bước; Phòng nói một màn tổng kết, Kịch bản tự lưu; Xưởng viết thang /10 là chính; Báo cáo Huấn luyện AI tạo bằng một nút.
- Onboarding còn 6 bước (bỏ bước khóa AI – thêm khóa ở Cài đặt bất kỳ lúc nào), xong là vào bài học đầu tiên.

**Tên gọi và khung app**
- Tên mới: "Hôm nay", "Truyện tương tác" (trước Rạp phim), "Kế hoạch 12 tuần" (trước lộ trình, tiêu đề "Kế hoạch 12 tuần · A2 → B2"), "Giáo trình", "thẻ cần ôn", "Ôn thẻ", "Ngoại tuyến"; tên chương, LO tiếng Việt trước mã, "K2 · Hiểu". Kế hoạch 12 tuần tạo sẵn hiện tiếng Việt.
- Trạng thái rỗng luôn có bước tiếp theo; lỗi có "Thử lại"; việc cần mạng báo "Cần mạng" trước. Cài đặt theo kiểu Windows Settings; Đăng xuất hỏi xác nhận.

**Đọc dễ, nhìn chỉn chu**
- Chữ theo một thang vai trò ở mọi màn; thanh trên thẳng cột nội dung, lề 24/32px, tiêu đề 28px; các trang canh trái; tab gạch chân hoặc chip; hộp thoại giữ cố định đầu và hàng nút.
- Thẻ thư viện, Yêu thích, Sách, lịch sử bài viết, hội thoại Gia sư: một điểm dừng Tab; thẻ không nhô lên khi rê chuột.
- Nhiệm vụ xong chỉ hiện thông báo nhỏ (hộp chúc mừng chỉ cho lên cấp và thành tích). Bật "Giảm chuyển động" của Windows hoặc Cài đặt: không chuyển trang, không pháo giấy.
- Dùng bằng bàn phím: Tab đầu là "Bỏ qua tới nội dung"; nút biểu tượng có tên đọc được. Giao diện tiếng Anh dịch đủ nhãn bài học.
- Nhỏ: tốc độ bài Nghe ghi theo ngôn ngữ ("1,25×"); ô Truyện ở Tiến độ ghi "Xong n truyện".

## [1.46.0] – 2026-12-10

### Giao diện đồng bộ hơn: màu, chữ, nút và biểu đồ dễ đọc

Không có nút hay màn nào đổi chỗ. Những gì bạn sẽ thấy khác:

- **Chữ dễ đọc hơn ở giao diện sáng**: chữ phụ, chữ trạng thái (đúng, sai, cảnh báo), nhãn trình độ A1/A2 và viền ô nhập, công tắc đậm hơn; thẻ ở giao diện sáng luôn có viền nên không chìm vào nền.
- **Màu theo chế độ**: ISTQB tím, Lập trình xanh lá ở cả máy tính và điện thoại; Tiếng Anh giữ màu bạn chọn.
- **Góc bo thống nhất**: nút, ô nhập bo nhỏ; thẻ, hộp thoại bo lớn hơn, giống nhau ở mọi màn.
- **Cỡ chữ theo một thang chung**: không còn chữ dưới 12px; mã nguồn (Java, ví dụ code) dùng font đơn cách thật.
- **Nút không còn gãy dòng hay bị bóp**; nút bị khóa nhìn rõ là đang khóa. Trên điện thoại mọi nút, ô chọn và nút đóng có vùng chạm đủ lớn; mỗi màn chỉ còn một nút chính (ví dụ "Lưu tất cả" trong bài Hành trình thành nút phụ).
- **Biểu đồ**: biểu đồ đề IELTS Writing Task 1 ghi đúng số trên trục (trước đây trục lệch với số liệu đề). Biểu đồ Thống kê, Huấn luyện, Kỹ năng, lịch học, dự báo ôn từ, xu hướng điểm Viết và Phiêu lưu có chữ 12px rõ ràng, nhãn ngày không bị cắt hay dính nhau, điểm duy nhất cũng ghi giá trị.
- **Mã Java chỉ đọc** (luyện chứng chỉ, thi thử, bài học) xuống dòng thay vì bị cắt mất cuối dòng.
- Bản điện thoại 1.6.0 có cùng thay đổi.

## [1.45.5] – 2026-12-07

### Sửa giao diện trang chủ ISTQB bị lệch

- Nút của các thẻ trong "Luyện tập" (Chẩn đoán điểm yếu, Đề mẫu chính thức) giờ thẳng hàng với nhau; dòng ghi chú chuyển lên trên hàng nút.
- Ô chọn "Ngôn ngữ đề" không còn ngắt chữ ("Tiếng / Việt") hay tràn ra ngoài khung khi cửa sổ hẹp; "Mục tiêu" và "Lộ trình học" không còn xuống dòng.
- Nút "Đề B/C/D" cùng cỡ với các nút khác; thẻ đề mẫu ghi đúng là đồng bộ qua tài khoản.

## [1.45.4] – 2026-12-07

### Đề mẫu chính thức đồng bộ qua tài khoản, làm được trên điện thoại

- **Câu đề mẫu chính thức và câu bạn nhập riêng giờ được đồng bộ lên tài khoản của bạn** (chỉ chủ tài khoản đọc được), nên máy tính ở nhà và điện thoại đều có. Trước đây chúng chỉ nằm trên máy đã nhập.
- **Điện thoại có chế độ "Đề mẫu chính thức ISTQB"**: làm đề mẫu đã nhập trên máy tính, như thi thật, chấm khi nộp.
- **Đề mẫu bản tiếng Việt** hiện nguyên văn tiếng Việt, khoá 60 phút như kỳ thi bản tiếng Việt.
- Máy tính tự nhập **gói đề mẫu soạn sẵn** (nguyên văn + đáp án chính thức) đặt trong thư mục dữ liệu của app khi khởi động. Nội dung đề mẫu không đóng gói trong app.
- Bản điện thoại 1.5.7 có cùng thay đổi.

## [1.45.3] – 2026-12-07

### Chọn ngôn ngữ thi trước khi làm bài, trong bài không còn phần dịch

- Ở mục **Luyện tập** chọn **Tiếng Việt** hoặc **Tiếng Anh** trước khi thi. Chọn tiếng Việt thì đề toàn bộ bằng tiếng Việt, 60 phút; chọn tiếng Anh thì đề nguyên bản tiếng Anh và có thể bật thêm 25% thời gian. Áp dụng cho đề chuẩn, luyện thích ứng và chẩn đoán (đề mẫu chính thức giữ bản gốc).
- **Trong bài thi** không còn nút đổi ngôn ngữ, "Xem bản gốc tiếng Anh" hay khung song ngữ – làm bài như phòng thi thật. Phần xem lại sau khi nộp vẫn đối chiếu được hai thứ tiếng.
- Bỏ thẻ "Đề thi thử tiếng Việt" riêng: đề chuẩn chọn tiếng Việt chính là đề thi tiếng Việt, điểm vẫn tách riêng với thi tiếng Anh.
- Bản điện thoại 1.5.6 có cùng thay đổi.

## [1.45.2] – 2026-12-07

### Đề thi thử ISTQB bằng tiếng Việt

- **Chế độ mới "Đề thi thử tiếng Việt"** mô phỏng kỳ thi CTFL bản tiếng Việt: 40 câu cùng phân bổ đề chuẩn, chỉ chọn câu đã có bản tiếng Việt và chỉ hiện tiếng Việt (không đổi ngôn ngữ, không xem được bản gốc tiếng Anh trong lúc làm), khoá đúng 60 phút, không cộng 25% thời gian như khi thi bằng tiếng Anh.
- **Điểm tách riêng:** trang ISTQB hiện điểm trung bình, cao nhất và số đề đạt của bài thi tiếng Việt cạnh các đề chuẩn còn lại để so hai cách thi; lịch sử ghi rõ "Đề tiếng Việt". Bài thi tiếng Việt vẫn tính vào mức sẵn sàng như đề chuẩn.
- Bản điện thoại 1.5.5 có cùng thay đổi.

## [1.45.1] – 2026-12-07

### Đề ISTQB thêm câu phủ định, ghi "Chọn MỘT đáp án." như đề thật

- **36 câu phủ định mới** ("…KHÔNG phải là…", "…ÍT phù hợp NHẤT…") ở 36 LO của cả 6 chương, có bản tiếng Việt theo thuật ngữ chính thức. Đề thật có 2–4 câu kiểu này trên 40 câu; trước đây ngân hàng chỉ có 13 câu (2%) nên đề luyện hiếm khi gặp, giờ là 49 câu (7%).
- **Dòng hướng dẫn dưới mỗi câu** như đề thật: "Chọn MỘT đáp án." / "Chọn HAI đáp án." khi xem tiếng Việt, "Select ONE option." / "Select TWO options." khi xem tiếng Anh.
- Bản điện thoại 1.5.3 có cùng thay đổi.

## [1.45.0] – 2026-12-04

### Đề ISTQB sát đề thi thật, tiếng Việt đúng thuật ngữ chính thức

- **Không còn đoán được đáp án nhờ độ dài:** trước đây đáp án đúng là phương án dài nhất ở 57% số câu (đoán bừa chỉ 25%). Toàn bộ 642 câu luyện được viết lại để các phương án dài ngang nhau; giờ chỉ còn khoảng 19%, như đề thật. Phương án sai là những nhầm lẫn thường gặp theo đề cương, không còn phương án "cho có".
- **Kiểm lại đáp án từng câu theo đề cương v4.0.1:** tính lại mọi câu K3 (phân vùng, giá trị biên, bảng quyết định, chuyển đổi trạng thái, độ bao phủ, ước lượng, ưu tiên). Sửa 11 câu có đề mơ hồ hoặc phương án sai cũng có thể đúng, bỏ một câu trùng.
- **Tiếng Việt theo đề cương và đề mẫu tiếng Việt chính thức (Brightest):** thuật ngữ Việt đứng trước – lỗi (defect), sự cố (failure), sai sót (error), rà soát (review), khía cạnh kiểm thử (test condition)… – và câu hỏi viết như đề thi tiếng Việt thật: "Phát biểu nào sau đây mô tả TỐT NHẤT…", "…KHÔNG phải là…", "Chọn HAI đáp án.". Bảng thuật ngữ và bài học cũng dùng cùng thuật ngữ.
- **Đề thi thử chuẩn đúng bảng phân bổ ISTQB v1.21:** chương 5 tách 5.1.7 thành một câu riêng; câu xếp theo thứ tự đề cương (chương 1 → 6) như đề thật.
- **Câu AI tạo cũng theo văn phong đề thật:** câu có đáp án đúng dài hơn hẳn hoặc câu phủ định không viết hoa bị loại và tạo lại.
- Thi bằng tiếng Việt có 60 phút, thi bằng tiếng Anh được 75 phút: app ghi rõ ở công tắc "Thêm 25% thời gian".
- Bản điện thoại 1.5.2 có cùng ngân hàng câu và thay đổi trên.

## [1.44.0] – 2026-12-04

### Xoá quá trình học, xoá tài khoản

- **Xoá quá trình học của chế độ đang dùng** (Cài đặt → Dữ liệu): đưa chế độ Tiếng Anh, ISTQB hoặc Lập trình về con số 0. Chỉ chế độ đang mở bị xoá, các chế độ khác giữ nguyên. Xoá cả trên máy này, trên tài khoản online, và các máy khác cùng tài khoản tự xoá theo ở lượt đồng bộ sau.
- **Xoá tài khoản** (Cài đặt → Tài khoản): xoá tài khoản đăng nhập, mọi dữ liệu trên máy chủ (đồng bộ, thiết bị, bản sao lưu đám mây, Telegram) và toàn bộ dữ liệu học trên máy này, rồi khởi động lại như mới cài. Chỉ giữ địa chỉ máy chủ và khoá AI.
- Không có bản sao lưu nào được giữ lại. Mỗi lệnh xoá phải xác nhận 3 bước: đọc danh sách những gì sẽ mất, gõ đúng cụm chữ (`XOA DU LIEU` / `XOA TAI KHOAN`), rồi chờ 5 giây mới bấm được.
- Mất mạng thì không xoá gì cả, tránh trường hợp máy về 0 mà tài khoản vẫn còn dữ liệu cũ.
- Bản điện thoại 1.5.1 có cùng hai chức năng ở Cài đặt → Vùng nguy hiểm.

## [1.43.0] – 2026-12-04

### Chỉ cần đăng nhập, không phải cài lại

- **Máy chủ gắn sẵn:** bản cài đã có sẵn máy chủ đồng bộ, không phải nhập Project URL hay anon key nữa. Vào Cài đặt → Tài khoản, nhập e-mail và mã là xong.
- **Cấu hình đi theo tài khoản:** API key Gemini/OpenAI, model và kiểu gia sư AI, token bot Telegram, giao diện (sáng/tối, màu, ngôn ngữ), mục tiêu XP, giọng đọc được lưu vào tài khoản. Đăng nhập máy khác là mọi thứ được thiết lập như máy cũ. Đổi ở máy nào thì các máy khác nhận ở lượt đồng bộ sau.
- Khoá được lưu trong dòng cấu hình riêng của tài khoản, chỉ chính bạn đọc được (Row Level Security); không nằm trong dữ liệu học, không gửi cho ai khác.

## [1.42.1] – 2026-12-04

### AI ISTQB trả lời lại bình thường

- **Gia sư ISTQB** không còn bỏ câu trả lời của AI chỉ vì nhắc tới thuật ngữ (như defect, regression testing) không nằm trong tài liệu kèm theo; thuật ngữ đó chỉ bị bỏ khỏi danh sách trích dẫn.
- **Giải thích câu, đánh giá, sinh đề, phản biện** không còn báo "AI trả về dữ liệu không đúng định dạng": app gửi kèm khuôn dữ liệu để Gemini trả đúng dạng ngay từ đầu.

## [1.42.0] – 2026-12-04

### Ngày và giờ hiện đúng kiểu Việt Nam

- **Ô ngày** (lọc theo ngày ở Lịch sử và Phân tích ISTQB, hạn của mục tiêu) luôn hiện **ngày/tháng/năm**. Trước đây ô ngày theo ngôn ngữ Windows nên máy cài tiếng Anh hiện mm/dd/yyyy. Gõ được nhiều kiểu (4/12/2026, 04-12-26, 04122026) hoặc bấm nút lịch để chọn. Ngày không có thật như 31/02 bị đánh dấu đỏ, bộ lọc giữ nguyên.
- **Ô giờ** (giờ nhắc học trong Cài đặt, lịch thông báo của Huấn luyện AI, giờ nhắc đọc sách) luôn dùng **24 giờ**, không còn SA/CH. Gõ được 7:30, 7h30 hoặc 730.
- Thời gian ở kết quả IELTS, lịch sử thi thử IELTS, chứng chỉ lập trình và mục "Kiểm tra lần cuối" của bản cập nhật hiện theo ngôn ngữ của app thay vì kiểu Mỹ.

| File                             | Kích thước       | SHA-256                                                            |
| -------------------------------- | ---------------- | ------------------------------------------------------------------ |
| `BT-English-Setup-1.42.0.exe`    | 143 089 283 byte | `cc41418591e5838ff373973a8ff19a112fc594506c982b722df9dd0bf8d4fb5d` |
| `BT-English-Portable-1.42.0.exe` | 126 183 561 byte | `69ead3584a5440792468d55561447ae0500d6ab8ab42ef5b0c0349fa9cb16ea7` |

## [1.41.0] – 2026-12-03

### Chế độ ISTQB được thiết kế lại

Mọi màn hình luyện thi ISTQB dùng chung một bộ thành phần giao diện (thẻ phân mục, thanh tỉ lệ có vạch đạt 65%, vòng điểm, biểu đồ xu hướng, trạng thái học). Cách chấm điểm, phân tích, dữ liệu và luồng thi giữ nguyên.

- **Trang chủ** thành trung tâm học tập: vòng điểm bài chuẩn gần nhất và mức thay đổi, độ phủ Learning Objective, biểu đồ xu hướng các bài gần đây, ba cách luyện tập dạng thẻ, tiến độ theo chương (chương yếu nhất lên đầu, bấm để vào bài học), mức sẵn sàng, hoạt động gần đây. Bỏ các nút trùng với thanh bên.
- **Làm bài**: thanh trên cố định có đồng hồ, nút nộp và thanh tiến độ. Bảng câu hỏi có chú thích màu và nút tới câu chưa trả lời. Phím tắt: A–D hoặc 1–9 chọn đáp án, ←/→ chuyển câu, F đánh dấu. Hộp xác nhận nộp bài liệt kê số câu chưa trả lời và đang đánh dấu.
- **Kết quả**: vòng điểm, khoảng cách tới ngưỡng đạt, thanh đúng/sai/bỏ trống, thời gian, điểm theo chương và cấp K, kiến thức cần cải thiện, xem lại từng câu kèm nút mở bài học của LO.
- **Phân tích năng lực**: chỉ số tổng hợp, biểu đồ xu hướng, mức sẵn sàng có việc nên làm tiếp, LO nghiêm trọng, lỗi lặp lại, xu hướng theo LO, bảng nhiệt theo chương và chủ đề.
- **Lịch sử bài thi**: mỗi bài hiện mức tăng/giảm so với bài trước cùng loại. Thanh so sánh cố định khi đã chọn bài. Phần so sánh nêu thay đổi nổi bật, lỗi đã khắc phục và lỗi vẫn lặp lại.
- **Lộ trình học**: mỗi LO có trạng thái đã nắm, đang học, cần ôn, chưa bắt đầu. Có bộ lọc theo trạng thái và dòng thời gian theo chương.
- **Bài học**: thẻ thông tin LO và mức nắm vững, khung ý chính, bẫy thường gặp đánh số, cặp dễ nhầm, nút bài trước/sau.
- **Báo cáo đánh giá**: đánh giá tổng quan, điểm yếu, xu hướng tiến bộ, kế hoạch học dạng các bước, điểm mạnh, lỗi thường lặp lại, giới hạn của báo cáo.
- **Ngân hàng câu hỏi**: kéo thả hoặc chọn **nhiều ảnh một lần**, hàng chờ hiện trạng thái từng ảnh khi AI Vision đọc, mở file .txt/.md, kết quả nhập có nút tới thẳng câu cần duyệt. Danh sách có ô tìm kiếm và lọc theo chương. File PDF/Word chưa đọc trực tiếp được: chụp ảnh trang hoặc dán nội dung.
- **Gia sư** và **Thuật ngữ**: gợi ý câu hỏi dạng thẻ, ô hỏi luôn ở cuối màn hình, chỉ số thuật ngữ có biểu tượng.

| File                             | Kích thước       | SHA-256                                                            |
| -------------------------------- | ---------------- | ------------------------------------------------------------------ |
| `BT-English-Setup-1.41.0.exe`    | 143 087 836 byte | `e12e44a2062278988c80c460162956590a255b56a82632d93a25ddc23ff088a6` |
| `BT-English-Portable-1.41.0.exe` | 126 181 446 byte | `da86ff4143ae545c5e35d6466c40c868daa2e6c38d257a0a3ccaedbc0ef80314` |

## [1.40.0] – 2026-12-03

### "Giảm chuyển động" có tác dụng trên mọi màn hình

- **Cài đặt → Giảm chuyển động** giờ tắt hiệu ứng trượt, phóng to, xoay trên mọi trang (tổng quan, rạp phim, ngữ pháp, đọc, từ vựng…). Trước đây chỉ màn trò chơi và thống kê làm theo, các trang khác vẫn chạy hiệu ứng.
- Khi chưa bật trong app, B&T English làm theo thiết lập **giảm hiệu ứng động của Windows**.

### Trợ năng

- Ô tìm kiếm ở **Thư viện bài đọc** và **Xưởng viết** có nhãn cho trình đọc màn hình. Trước đây chỉ có chữ gợi ý mờ.
- Kiểm thử tự động giờ rà mọi màn hình: mọi nút, liên kết, ô nhập, công tắc đều phải có tên đọc được.

### Kiểm thử và ảnh tài liệu

- **Cửa sổ test E2E** giờ trong suốt hoàn toàn và bấm xuyên qua, thay cho cách đặt ngoài màn hình của bản 1.39.0. Cách cũ làm Windows tính sai cỡ trang (cỡ nhỏ nhất 1024×680 thành 1040×719), nên kiểm tra bố cục ở cỡ nhỏ không còn chính xác. Bước đổi cỡ cửa sổ giờ tự kiểm tra cỡ thật.
- **Ảnh màn hình trong tài liệu** chỉ chụp khi màn hình đã đứng yên, không còn ảnh trống giữa hoạt ảnh vào trang. Bộ ảnh đã được chụp lại.

| File                             | Kích thước       | SHA-256                                                            |
| -------------------------------- | ---------------- | ------------------------------------------------------------------ |
| `BT-English-Setup-1.40.0.exe`    | 143 078 827 byte | `f93d84a2f5b93c0ab15b028f8e3ee85183dc5c19e2b91d058c87c9df2df3c5f3` |
| `BT-English-Portable-1.40.0.exe` | 126 172 438 byte | `3d60810a80aa4f5f4d092f571473691d674fa58d7c8df441a9b28705f49a86e0` |

## [1.39.0] – 2026-12-03

### Kiểm thử tự động không còn bật cửa sổ lên màn hình

- **Chạy test E2E không làm phiền:** khi chạy `npm run test:e2e`, cửa sổ ứng dụng được vẽ ngoài màn hình, không hiện ở thanh tác vụ và không giành tiêu điểm, nên có thể làm việc khác trong lúc test chạy. Trang vẫn được tính là "đang hiện" (đồng hồ đọc/viết, hoạt ảnh, chụp màn hình chạy như thường). Đặt `LQ_E2E_SHOW=1` để xem cửa sổ khi cần gỡ lỗi.
- Không đổi gì với bản cài đặt: chế độ này chỉ bật khi chạy kiểm thử từ mã nguồn.

| File                             | Kích thước       | SHA-256                                                            |
| -------------------------------- | ---------------- | ------------------------------------------------------------------ |
| `BT-English-Setup-1.39.0.exe`    | 143 079 730 byte | `c7a7868955dcd1d7bd824cd3cb974b29b8c79982f4a1f125db0e9b2cc53ef4b8` |
| `BT-English-Portable-1.39.0.exe` | 126 171 306 byte | `e9dcd1748cb50b679a68f6b897b1844b3c9f17c8aea3d9846cb8aebd91e325c6` |

## [1.38.0] – 2026-12-03

### ISTQB: hội thoại phản biện không còn tự đóng

- **Trả lời của AI khi phản biện luôn hiện ra:** khi AI đồng ý và đáp án đổi sang phiên bản mới, mục "Hỏi thêm hoặc phản biện đáp án" trước đây tự đóng và mất dòng kết quả. Giờ mục vẫn mở, hiện trả lời của AI cùng kết quả (đã đổi đáp án hay chỉ gắn cờ).
- **Phản biện đáp án in trong nguồn không làm câu biến mất:** câu bị gắn cờ sau phản biện vẫn ở lại trong danh sách đang xem (ví dụ thẻ "Đã duyệt") để bạn đọc lập luận của AI; câu sẽ chuyển sang thẻ "Gắn cờ" ở lần tải lại sau.
- **Kiểm thử tự động:** thêm bước E2E cho câu nhập không có đáp án – nhãn "Đáp án do AI giải", hỏi gia sư theo câu, phản biện được AI chấp nhận và tạo phiên bản 2.

| File                             | Kích thước       | SHA-256                                                            |
| -------------------------------- | ---------------- | ------------------------------------------------------------------ |
| `BT-English-Setup-1.38.0.exe`    | 143 077 665 byte | `17fcaa57377020989ca3a1a37628c30648a262158ae1dc62635d08e62773588a` |
| `BT-English-Portable-1.38.0.exe` | 126 166 883 byte | `ce9622e9c844b1bc96f47690cf7bc66af61001181b0f766d19ff24457069b615` |

## [1.36.0] – 2026-12-03

### Đọc sách: chuyển chương bằng phím và thẻ tra từ chuẩn hơn

- **Alt+← / Alt+→ không còn lỡ phím:** bấm chuyển chương liên tiếp ngay khi chương mới vừa hiện giờ luôn có tác dụng. Trước đây phím bấm quá nhanh sau khi sang chương có thể bị bỏ qua.

- **Thẻ tra từ khi đọc sách/bài đọc:** thẻ hiện khi bấm vào một từ giờ là HTML hợp lệ bên trong đoạn văn (trước đây chèn khối `<div>` vào giữa `<p>`, React cảnh báo và bố cục có thể lệch khi trình duyệt tự sửa thẻ). Trình đọc màn hình nhận thẻ là hộp thoại mang tên từ đang tra.
- **Kiểm thử tự động bớt chập chờn:** bài kiểm tra micro bị từ chối ở màn gia sư luôn bắt đầu cuộc trò chuyện mới trước khi bấm nút giọng nói; bài kiểm tra bước khóa AI ở màn chào chờ nút "Bỏ qua" hiện ra thay vì chỉ kiểm tra một lần.

| File                             | Kích thước       | SHA-256                                                            |
| -------------------------------- | ---------------- | ------------------------------------------------------------------ |
| `BT-English-Setup-1.36.0.exe`    | 143 077 689 byte | `f00833de405147c66f13e34fd8aec2c7502458e0faa5002b14c75bbc6a0d6a28` |
| `BT-English-Portable-1.36.0.exe` | 126 170 941 byte | `2f4c8ff36ffbfaa5b7f9915c3fc0720f2dd3f02db0d739f0c245fa89eb654a57` |

## [1.35.0] – 2026-12-03

### ISTQB: nhập câu từ ảnh có đáp án và giải thích, hỏi thêm và phản biện từng câu

- **Ảnh hoặc văn bản có đáp án** (trang đáp án, phương án được đánh dấu): app dùng đúng đáp án đó và AI viết giải thích cho từng phương án.
  - Giải thích được viết kể cả khi AI rà soát giải ra đáp án khác. Khi đó câu vẫn bị gắn cờ để bạn đối chiếu, và đáp án nguồn không bị đổi.
- **Không có đáp án:** AI tự giải, rồi một lượt AI khác giải lại độc lập để đối chiếu.
  - Hai lượt cùng kết quả: câu có đáp án và giải thích, gắn nhãn "Đáp án do AI giải".
  - Hai lượt khác nhau, hoặc AI không chắc chắn: câu chờ bạn chọn đáp án, không tự duyệt.
  - AI lỗi hoặc chưa có khóa AI: câu chờ bạn chọn đáp án như trước.
- **Hỏi thêm và phản biện ngay trên từng câu** (Ngân hàng câu hỏi → "Hỏi thêm hoặc phản biện đáp án"):
  - Hỏi gia sư về câu đó. Gia sư biết đáp án lấy từ nguồn, do AI giải hay do bạn chọn, và các câu hỏi tiếp nối trong cùng một hội thoại.
  - Phản biện: chọn phương án bạn cho là đúng, viết lý do. AI xét trung lập theo syllabus và trả lời từng ý; trả lời được lưu trong hội thoại để hỏi tiếp.
  - Đáp án do AI giải hoặc bạn chọn: nếu AI đồng ý với bạn, câu có phiên bản mới với đáp án của bạn và giải thích mới. Phiên bản cũ vẫn được giữ.
  - Đáp án in trong nguồn hoặc của câu có sẵn: không bao giờ tự đổi; câu được gắn cờ để bạn đối chiếu tài liệu gốc rồi tự sửa nếu cần.
  - Khi đang có bài thi dở, hỏi thêm và phản biện tạm khóa vì đáp án đang ẩn.
- Hội thoại về câu bạn tự nhập chỉ lưu trên máy này, như chính câu đó.
- Kiểm thử mới:
  - AI giải và rà soát cùng kết quả;
  - hai lượt AI khác nhau;
  - AI không chắc chắn;
  - AI lỗi;
  - phản biện được chấp nhận với đáp án AI và với đáp án nguồn;
  - phản biện bị bác rồi hỏi tiếp trong cùng hội thoại;
  - phản biện không hợp lệ hoặc khi đang thi;
  - hội thoại về câu nhập riêng không lên tài khoản.

| File                             | Kích thước       | SHA-256                                                            |
| -------------------------------- | ---------------- | ------------------------------------------------------------------ |
| `BT-English-Setup-1.35.0.exe`    | 143 077 490 byte | `5f582f7f6e200fe2a919941eb99263b9e1a775ea413dd17228c66bcba7216184` |
| `BT-English-Portable-1.35.0.exe` | 126 168 079 byte | `0055b3cc0fdc50ed655c1c1fde1a641a9a271a39ac846e5cbfb6dbc2d03501aa` |

## [1.34.0] – 2026-12-03

### Tiến độ ISTQB đồng bộ lên tài khoản

- **Học ISTQB trên máy nào cũng thấy cùng một tiến độ:** bài thi (cả bài đang làm dở), điểm và lịch sử, báo cáo đánh giá, câu tự soạn, trạng thái duyệt câu, luyện thuật ngữ, câu kiểm tra sau giải thích và hội thoại với gia sư AI giờ đi theo tài khoản.
- **Lịch sử không bị sửa:**
  - Bài thi đã nộp, báo cáo và câu trả lời luyện tập chỉ thêm, không bao giờ bị sửa hay xoá theo dữ liệu từ máy khác.
  - Khi đăng nhập trên máy đã học ISTQB mà tài khoản đã có tiến độ, máy dùng dữ liệu ISTQB của tài khoản như các phần học khác, sau khi đã sao lưu. Các khoá chống sửa lịch sử vẫn còn nguyên sau khi thay.
- **Câu bạn tự nhập vẫn chỉ ở trên máy này:**
  - Câu nhập từ đề mẫu chính thức ISTQB hoặc từ ảnh, văn bản của bạn không được đưa lên tài khoản, cùng nhật ký duyệt và giải thích AI của chúng. Khi đăng nhập lại, các câu này được giữ nguyên trên máy.
  - Bài thi có các câu đó vẫn đồng bộ điểm, LO và đáp án đã chọn. Trên máy khác, đề và phương án của các câu này hiện dòng "Nội dung câu này chỉ lưu trên máy đã nhập nó."
- **Máy đã đồng bộ từ bản trước:** lần đồng bộ đầu sau khi cập nhật đưa toàn bộ lịch sử ISTQB của máy lên và nhận phần ISTQB máy khác đã có, chỉ làm một lần.
- Dữ liệu lớn (bài thi chứa cả đề) được đẩy theo từng lô khoảng 1 MB.
- **Chưa đồng bộ (giữ trên máy):** sách đã nhập và bản nháp code.
- Kiểm thử mới:
  - tiến độ ISTQB qua lại hai máy;
  - bài đang làm dở rồi nộp;
  - server không mở lại hay xoá được bài đã nộp;
  - đăng nhập trên máy có lịch sử ISTQB riêng;
  - máy cập nhật từ bản cũ;
  - câu nhập riêng không lên tài khoản;
  - chia lô theo dung lượng.

| File                             | Kích thước       | SHA-256                                                            |
| -------------------------------- | ---------------- | ------------------------------------------------------------------ |
| `BT-English-Setup-1.34.0.exe`    | 143 071 806 byte | `9f8ae5d47e1dcdd996bff1cc3735f3bcc3a537c48aaa86411ef8188d9549f73a` |
| `BT-English-Portable-1.34.0.exe` | 126 156 402 byte | `72e37292911712ed292d8ea122e940da5f658d30c03347117f596af055c7fa41` |

## [1.33.0] – 2026-12-03

### Đọc sách: nhập file .txt gọn hơn

- **Không còn chương "Opening" thừa:** với file .txt tự soạn có dòng `Title:` và `Author:` ở đầu, các dòng này chỉ dùng làm tên sách và tác giả, không còn thành một chương riêng. Tiến độ đếm đúng số chương thật. Đoạn mở đầu thật (trước chương đầu tiên) vẫn được giữ là "Opening".
  - Sách đã nhập trước đây không đổi; nhập lại file để có mục lục mới.
- **Giao diện tiếng Anh đếm đúng số ít/số nhiều:** "1 highlight or note", "1 match in 1 chapter", "1 chapter", "1 time in this chapter".

| File                             | Kích thước       | SHA-256                                                            |
| -------------------------------- | ---------------- | ------------------------------------------------------------------ |
| `BT-English-Setup-1.33.0.exe`    | 143 065 455 byte | `7c94c57c8ea252baae722c221ad359c28e9f7f3b54c219fce30db43f86192c86` |
| `BT-English-Portable-1.33.0.exe` | 126 155 386 byte | `e1ed4433a5dee715ff5ecf471f18329c88f94415a909cd5d13185ef2723dd25a` |

## [1.32.0] – 2026-12-03

### Đăng nhập: lấy đúng tiến độ của tài khoản, không mất phần đang học

- **Tài khoản đã có tiến độ học:** khi đăng nhập trên máy đã học trước đó mà chưa có tài khoản, máy dùng toàn bộ dữ liệu của tài khoản. Dữ liệu học trên máy không bị gộp vào tài khoản nữa. Phần được thay gồm:
  - hồ sơ, trình độ kỹ năng;
  - từ vựng và lịch ôn;
  - bài học, nhật ký học, XP, thống kê ngày và thành tích.
- **Không mất gì:**
  - Trước khi thay, app tự sao lưu dữ liệu máy (Cài đặt → Dữ liệu & sao lưu, tên `before-join`, giữ 5 bản gần nhất). Thông báo sau khi đăng nhập có nút mở thẳng tới bản sao lưu.
  - Phần học **sau khi** đăng nhập luôn được giữ và đưa lên tài khoản, kể cả khi lần đồng bộ đầu bị lỗi mạng.
  - Đóng app khi chưa đồng bộ xong lần đầu không đẩy dữ liệu cũ của máy lên tài khoản.
- **Tài khoản mới (trống):** nhận toàn bộ tiến độ đang có trên máy, như trước.
- **Đổi tài khoản trên cùng một máy:** đăng xuất rồi đăng nhập tài khoản khác giờ đồng bộ được (trước đây máy chủ từ chối vì mã thiết bị thuộc tài khoản cũ). Máy chỉ hiện dữ liệu của tài khoản đang đăng nhập; quay lại tài khoản cũ thì lấy lại đúng dữ liệu của tài khoản đó.
- **Tải dữ liệu tài khoản không sót dòng:** app tải tiếp cho tới khi máy chủ hết dữ liệu, kể cả khi máy chủ trả mỗi lần ít dòng hơn mức yêu cầu.
- **Chưa đồng bộ lên tài khoản (giữ nguyên trên máy):** tiến độ ISTQB, sách đã nhập và bản nháp code.
- Kiểm thử mới cho từng trường hợp: tài khoản có tiến độ, tài khoản trống, học tiếp khi lần đồng bộ đầu lỗi, đóng app giữa chừng, máy chủ trả trang ngắn, đổi qua lại hai tài khoản.

| File                             | Kích thước       | SHA-256                                                            |
| -------------------------------- | ---------------- | ------------------------------------------------------------------ |
| `BT-English-Setup-1.32.0.exe`    | 143 064 712 byte | `df7e701ceead583f5427f020c7497ac5bed3d4dab6c39fbef29a0162edc20197` |
| `BT-English-Portable-1.32.0.exe` | 126 161 685 byte | `ee054c5f206027fcfb0ff0102fb8c2fa0fe163372c870f00793d7664cd72b3b8` |

## [1.31.1] – 2026-12-03

### Công tắc bật/tắt không còn bị bóp

- Ở hàng chữ dài trên cửa sổ hẹp (ví dụ "Thêm 25% thời gian" ở ISTQB), công tắc từng bị co lại còn khoảng 35 px khiến núm gạt lòi ra ngoài rãnh. Giờ công tắc luôn giữ đủ kích thước ở mọi trang, kể cả Cài đặt.
- Bài kiểm tra tự động: ở cửa sổ nhỏ nhất, mọi công tắc đang hiển thị phải rộng đủ 44 px.

| File                             | Kích thước       | SHA-256                                                            |
| -------------------------------- | ---------------- | ------------------------------------------------------------------ |
| `BT-English-Setup-1.31.1.exe`    | 143 058 570 byte | `27c81da679022b2070d89198f05fdd1513aaae58e6773ab75a8fc951b738a10c` |
| `BT-English-Portable-1.31.1.exe` | 126 148 677 byte | `8748cf8733d9c9b568c9f5acae2d88f64a6adc7c08dce8840d92634f6e505e9f` |

## [1.31.0] – 2026-12-03

### Giao diện gọn hơn trên màn hình nhỏ

- **Thẻ "Trình độ từng kỹ năng"** (Tổng quan, Hành trình): ở cửa sổ hẹp (1024 px), nhãn CEFR không còn bị cắt hay đẩy ra ngoài thẻ. Số cột giờ tính theo bề rộng thật của khung, tên kỹ năng dài được rút gọn bằng "…".
- **Ô thống kê Từ vựng:** biểu tượng không còn bị bóp mất; ở cửa sổ dưới 1280 px, biểu đồ dự báo xuống hàng riêng để các ô đủ rộng.
- **Ô thống kê ở mọi nơi trong app:** biểu tượng luôn giữ đúng kích thước khi nhãn dài.
- Bài kiểm tra tự động mới: ở cửa sổ nhỏ nhất, thẻ kỹ năng và ô thống kê không được có nội dung tràn hay biểu tượng bị bóp.

| File                             | Kích thước       | SHA-256                                                            |
| -------------------------------- | ---------------- | ------------------------------------------------------------------ |
| `BT-English-Setup-1.31.0.exe`    | 143 058 427 byte | `c37da83c3ec4ce52a9a81206e38fc567d0e24aca5b3be40a1fcb5d1f48731982` |
| `BT-English-Portable-1.31.0.exe` | 126 148 531 byte | `060ad49bbfbb6fe4b56e41ecd814994d06feeb02f790f10de48776ce678b35a9` |

## [1.30.0] – 2026-12-03

### Bảo trì: thư viện an toàn hơn, lộ trình không còn nhấp nháy

- **Khung soạn code Java (Monaco) lên 0.58.0:** vá lỗi bảo mật mức thấp trong thư viện làm sạch HTML đi kèm.
- **Công cụ kiểm thử lên Vitest 4** và vá các lỗ hổng của công cụ build (cross-spawn, tar, typescript-eslint). Không còn cảnh báo mức nghiêm trọng; thư viện chạy trong app không còn lỗ hổng nào.
- **Hành trình:** sau bài kiểm tra trình độ, bấm sang lộ trình giờ hiện ngay màn hình "Đang thiết kế lộ trình", không còn chớp qua "Chưa có lộ trình" trong tích tắc.
- Bài kiểm tra tự động ổn định hơn: chờ đúng trạng thái lộ trình, và cho phép kiểm tra trùng câu hỏi ISTQB chạy lâu hơn khi máy bận.

| File                             | Kích thước       | SHA-256                                                            |
| -------------------------------- | ---------------- | ------------------------------------------------------------------ |
| `BT-English-Setup-1.30.0.exe`    | 143 058 084 byte | `09b1d5dcd302ff4e60c9c6531bbe880f5176b9270f25eb7c656e5ba2762deef1` |
| `BT-English-Portable-1.30.0.exe` | 126 145 273 byte | `71a724cf6aaa9611fa1b2417a3d4a879e6a6d96373c4811cfbf903dc65d5c71a` |

## [1.29.0] – 2026-12-03

### Chế độ học là module: thêm chế độ mới không phải sửa vỏ app

- **Mỗi chế độ tự khai báo giao diện của mình** trong module mang chế độ đó (`modeHome.look`):
  - tên, mô tả, biểu tượng;
  - màu nhấn cho giao diện sáng và tối;
  - màu ô logo và nét dưới chữ B&T;
  - phông tiêu đề.
- **Vỏ app chỉ đọc từ module:** thanh bên, logo, menu "Chế độ học", thanh trên và bộ màu đều lấy thông tin từ danh sách module, không còn liệt kê chế độ nào trong mã.
  - Tiếng Anh do module Hành trình mang tới, Lập trình do module Code, ISTQB do module ISTQB.
- **Thêm chế độ mới chỉ cần:**
  - tạo module;
  - thêm id vào `APP_MODES`;
  - khai báo `modeHome` kèm `look`.
  - Không sửa Shell, CSS hay logo. Hướng dẫn ở mục "Chế độ học là module" trong `ARCHITECTURE.md`.
- **Kiểm thử mới** (`tests/renderer/modes.test.ts`) kiểm tra mỗi chế độ:
  - có đúng một module mang nó;
  - khai báo đủ giao diện;
  - có nét logo nằm dưới chữ B&T;
  - không dùng phông có chân cho tiêu đề.
- Giao diện mỗi chế độ giữ nguyên như bản 1.28.0.

| File                             | Kích thước       | SHA-256                                                            |
| -------------------------------- | ---------------- | ------------------------------------------------------------------ |
| `BT-English-Setup-1.29.0.exe`    | 143 034 634 byte | `b16f7591af5f669d4d084c6ae7af4ca92f67e4d066df8d00450d3fe0c53bd962` |
| `BT-English-Portable-1.29.0.exe` | 126 130 332 byte | `99c0997f359da5b6c9ce9f802120e2c4941fa33c61eb8253ac0cd6557296f9c5` |

## [1.28.0] – 2026-12-03

### Đổi chế độ học bằng logo, mỗi chế độ có ngôn ngữ thiết kế riêng

- **Bộ chuyển chế độ mới:** 3 nút "Tiếng Anh | Lập trình | ISTQB" dưới logo được thay bằng chính logo.
  - Logo hiện chế độ đang học và một dòng mô tả ngắn.
  - Bấm vào logo để mở menu "Chế độ học": mỗi chế độ có logo riêng, tên và mô tả, chế độ hiện tại có dấu ✓.
  - Dùng được bằng bàn phím: mũi tên lên/xuống để chọn, Esc để đóng.
  - Khi cửa sổ hẹp, chỉ còn logo; bấm vào vẫn mở cùng menu đó.
- **Mỗi chế độ một phong cách.** Chữ "B&T" của logo giữ nguyên ở mọi chế độ.
  - **Tiếng Anh:** xanh Windows và nét cười dưới chữ B&T, dùng màu nhấn bạn đã mở khóa.
  - **Lập trình:** xanh lá kiểu terminal, dấu nhắc `>_` dưới chữ B&T, tiêu đề dùng phông chữ lập trình (Cascadia Code).
  - **ISTQB:** chàm kiểu đề thi, dấu ✓ màu hổ phách dưới chữ B&T, tiêu đề dùng phông kỹ thuật không chân (Bahnschrift).
  - Nút, mục đang chọn ở thanh bên và các điểm nhấn trong trang đổi màu theo chế độ, ở cả giao diện sáng và tối.
- **Cài đặt → Màu nhấn:** ghi rõ màu nhấn mở khóa được dùng ở chế độ Tiếng Anh, còn Lập trình và ISTQB có màu riêng.

| File                             | Kích thước       | SHA-256                                                            |
| -------------------------------- | ---------------- | ------------------------------------------------------------------ |
| `BT-English-Setup-1.28.0.exe`    | 143 033 974 byte | `629d9872ad7aaeaeb6e22ebd5b8e3e1849e72938a41d87da0d852d19830807a7` |
| `BT-English-Portable-1.28.0.exe` | 126 126 951 byte | `198fec3d83210375912b8348c48dbf0d6c70fff305a5a826e67c40a195bce2db` |

## [1.27.0] – 2026-12-03

### Lập trình: sửa lỗi tràn ngang ở bài xếp lớp

- **Dòng code dài không còn tràn ra ngoài thẻ:** ở bài xếp lớp Java, các dòng code dài (ví dụ một chữ ký hàm hơn 100 ký tự) giờ xuống dòng gọn trong thẻ thay vì đẩy cả trang ra ngang. Thụt lề của code vẫn được giữ.
- Lỗi này chỉ thỉnh thoảng gặp, tùy câu xếp lớp nào được chọn; bài kiểm tra tự động bấm ngẫu nhiên khắp app đã phát hiện nó.

| File                             | Kích thước       | SHA-256                                                            |
| -------------------------------- | ---------------- | ------------------------------------------------------------------ |
| `BT-English-Setup-1.27.0.exe`    | 143 032 151 byte | `d0ce831ea70fe8e6df030e8448cb93e30bcefca102b262207ee1f0cf7bea6959` |
| `BT-English-Portable-1.27.0.exe` | 126 127 282 byte | `00b44e006776b08f1872e0675dd16b1bd404f610b383eef76313be1208633863` |

## [1.26.0] – 2026-12-03

### ISTQB: gia sư, giải thích sâu có câu kiểm chứng, mức sẵn sàng đầy đủ, ngân hàng câu chặt hơn

- **Gia sư ISTQB (mục "Gia sư"):** hỏi về khái niệm, Learning Objective hoặc một câu đã làm.
  - Câu trả lời dựa trên syllabus CTFL v4.0.1, bài học tiếng Việt và ISTQB Glossary, ghi nguồn LO và thuật ngữ, kèm một câu tự kiểm tra.
  - Mở từ bài học hoặc từ một câu trong bài đã nộp thì gia sư giữ đúng ngữ cảnh đó. Các cuộc trò chuyện được lưu.
  - Không có khóa AI thì gia sư trả lời từ tài liệu có sẵn và ghi rõ điều đó.
- **Xem lại bài thi:**
  - "Giải thích sâu" cho từng câu: khái niệm, vì sao đáp án đúng, vì sao từng phương án sai, hiểu nhầm đằng sau lựa chọn của bạn, mục syllabus, ví dụ thực tế.
  - Mỗi giải thích có một **câu kiểm chứng mới**; câu trả lời được chấm và lưu làm bằng chứng.
  - Câu bạn làm đúng có nút "kiểm tra hiểu thật", vì chọn đúng chưa chắc đã hiểu.
  - "Giải thích tất cả câu sai" một lần. Giải thích đã có được dùng lại, không gọi AI lần nữa.
  - Giải thích do AI viết có nhãn "chưa có người kiểm".
- **Mức sẵn sàng:** có thêm độ phủ LO (dưới 80% thì tối đa "đang tiến gần"), danh sách việc nên làm tiếp và chủ đề cần ôn bấm được để mở bài học.
- **Trang Phân tích:**
  - Mục "Hành vi làm bài": thời gian mỗi câu, đổi đáp án, áp lực cuối giờ, câu bị bỏ trống nhiều lần, câu hay đổi đáp án.
  - Biểu đồ điểm có trục và vạch 65%.
  - Lọc "N bài gần nhất". Lọc theo ngày tính theo giờ Việt Nam.
- **Báo cáo:**
  - Báo cáo lỗ hổng kiến thức có đủ 4 phần: tổng quan, điểm yếu, phân tích cải thiện, kế hoạch học. Có đủ cả khi không dùng AI.
  - AI không được đổi số liệu, xu hướng hay kết luận đã tính sẵn.
  - Báo cáo so sánh có kết luận "cải thiện thật / chưa xác nhận / không đổi / thụt lùi", lỗi lặp lại, kiến thức mới, dấu hiệu học thuộc và áp lực thời gian. Trang Lịch sử có thêm bảng hành vi làm bài.
  - So sánh hai bài cảnh báo khi độ khó ước tính khác nhau.
- **Ngân hàng câu hỏi:**
  - Câu "chọn 2 đáp án" duyệt đúng.
  - AI duyệt chỉ là bước trung gian: câu có nhãn "AI duyệt – chưa có người kiểm" và nút "Xác nhận đã kiểm".
  - AI ước tính độ khó, gắn kiểu hiểu nhầm cho phương án sai và viết giải thích tiếng Việt. Câu bị loại không còn chặn câu mới vì trùng.
- **Đang có bài thi dở:** đáp án và giải thích (ngân hàng, kết quả bài cũ, gia sư) tạm ẩn cho tới khi nộp hoặc hủy bài.
- **Đề thích ứng:** chọn câu theo cả cấp K yếu, bên cạnh LO yếu, chương ít làm, độ khó và thời gian chưa ôn. Có thể chọn 10/20/30/40 câu.
- **Lựa chọn "+25% thời gian"** được nhớ trên máy.
- **Checklist yêu cầu:** `docs/istqb/CHECKLIST.md` đối chiếu từng yêu cầu ISTQB với tính năng và bài kiểm thử.

| File                             | Kích thước       | SHA-256                                                            |
| -------------------------------- | ---------------- | ------------------------------------------------------------------ |
| `BT-English-Setup-1.26.0.exe`    | 143 033 194 byte | `d574f292c292fb8d068558cde0f218f5d09a78f199e52f6169456b855024baf2` |
| `BT-English-Portable-1.26.0.exe` | 126 129 814 byte | `5462707129d2056743edd0058d2d89a0a80b0e09020cd9fc3c11c11513d08fa0` |

## [1.25.0] – 2026-12-03

### Đọc sách: hoàn thiện – sửa ghi chú trong Sổ tay, phím tắt, chương dài và hướng dẫn

- **Sửa và xóa ghi chú ngay trong Sổ tay:** bút chì để sửa (hoặc thêm) ghi chú, thùng rác để bỏ đoạn tô sáng, có hỏi lại trước khi xóa. Không cần mở lại chương.
- **Phím tắt:** Alt+← / Alt+→ chuyển chương trước / sau khi đang đọc.
- **Tab dùng được bằng bàn phím:** ở mọi tab trong app (Mục lục, Sổ tay, Tìm trong sách…), dùng phím mũi tên, Home và End để chuyển tab.
- **Chương rất dài mở nhanh hơn:** với chương có nhiều đoạn, các đoạn ở xa màn hình chỉ được dựng khi bạn cuộn tới.
  - Đã kiểm tra với sách khoảng 270 000 từ: tìm trong cả cuốn và dựng Sổ tay 300 ghi chú đều xong trong chưa tới một giây.
- **Hướng dẫn sử dụng mới:** `docs/READING_BOOKS.md` tóm tắt mọi tính năng đọc sách và các lệnh `/sach` trên Telegram.

| File                             | Kích thước       | SHA-256                                                            |
| -------------------------------- | ---------------- | ------------------------------------------------------------------ |
| `BT-English-Setup-1.25.0.exe`    | 142 984 995 byte | `9793004200a021046e509bc50483ee33e32eb15f47c0cee3d32a15d9daeb7f56` |
| `BT-English-Portable-1.25.0.exe` | 126 084 757 byte | `98a2e1ced7990fc9250123c628a468a97ef7761911626f78ffb785d2ae3b0b9d` |

## [1.24.0] – 2026-12-03

### Đọc sách: mục tiêu đọc mỗi ngày và tổng kết tuần

- **Mục tiêu đọc mỗi ngày:** dải thống kê ở "Sách của bạn" có vòng tiến độ "Mục tiêu hôm nay" (mặc định 15 phút đọc mỗi ngày).
  - Bấm "đổi" để đặt số phút (1–240) hoặc số chương (1–20) mỗi ngày.
  - Thời gian tính theo các chương đọc xong và được tính (không tính khi lướt quá nhanh).
  - Ngày đạt mục tiêu có cột màu xanh lá trong biểu đồ 14 ngày; bên dưới vòng tiến độ ghi số ngày đạt mục tiêu trong tuần.
  - `/sach tk` trên Telegram có thêm dòng "Hôm nay: 8/15 phút".
- **Tổng kết tuần đọc sách:** tối Chủ nhật (từ 20:00), app gửi một tin tổng kết qua Telegram, kèm thông báo Windows khi thông báo đang bật. Tin gồm:
  - số chương, số từ, số phút đã đọc trong tuần;
  - số ngày có đọc và số ngày đạt mục tiêu;
  - so sánh với tuần trước, ngày đọc nhiều nhất và biểu đồ 7 ngày;
  - nút "📖 Đọc tiếp".
  - Bật/tắt bằng công tắc "Tổng kết tuần" ngay dưới phần nhắc giờ đọc. Xem bất cứ lúc nào bằng `/sach tuan`.
  - Không gửi khi hai tuần qua bạn không đọc chương nào.

| File                             | Kích thước       | SHA-256                                                            |
| -------------------------------- | ---------------- | ------------------------------------------------------------------ |
| `BT-English-Setup-1.24.0.exe`    | 142 982 605 byte | `8b8a1f3013e24c82ca3648468bc7464f50e905609a9bce183ac79afc7c60dda8` |
| `BT-English-Portable-1.24.0.exe` | 126 080 833 byte | `8b4f9131cf1e1c9dc7dec74c5d0d5a5224aa9b9b0baa8b0b87d667dfcb26d0b1` |

## [1.23.0] – 2026-12-03

### Đọc sách: ôn từ theo từng cuốn và nhắc giữ chuỗi ngày đọc

- **Ôn từ của một cuốn sách:** nút "Ôn N từ của sách" (ở trang sách và trong Sổ tay) mở màn ôn thẻ quen thuộc nhưng chỉ với các từ bạn đã lưu từ cuốn đó. Ôn xong, nút "Quay lại" đưa bạn về Sổ tay của sách.
- **Nhắc giữ chuỗi ngày đọc:** nếu bạn đang có chuỗi ngày đọc mà đến giờ nhắc (mặc định 21:00) hôm đó chưa đọc xong chương nào, app nhắc một lần:
  - qua Telegram, kèm nút "📖 Đọc tiếp" mở đúng cuốn đang đọc;
  - và bằng thông báo Windows (khi thông báo đang bật).
  - Bật/tắt và đổi giờ ngay dưới "Chuỗi ngày đọc" trong "Sách của bạn", hoặc trên điện thoại: `/sach nhac`, `/sach nhac tat`, `/sach nhac 21:30`.
  - Không nhắc khi bạn đã đọc hôm đó hoặc chưa có chuỗi nào; mỗi ngày nhắc tối đa một lần, kể cả khi mở app muộn.

| File                             | Kích thước       | SHA-256                                                            |
| -------------------------------- | ---------------- | ------------------------------------------------------------------ |
| `BT-English-Setup-1.23.0.exe`    | 142 978 789 byte | `6df86a9944365dfe380c1cad842a11bb0e223def7ae36c696472c63ddcac51f4` |
| `BT-English-Portable-1.23.0.exe` | 126 080 488 byte | `21661465a45a4f83ce40ef6745bac7f49fdc9dc7cf5e95a63a78c32ed2b274c4` |

## [1.22.0] – 2026-12-03

### Đọc sách: sổ tay theo từng cuốn và tìm trong sách

- **Sổ tay của cuốn sách** (tab "Sổ tay" trong trang sách): gom mọi đoạn tô sáng và ghi chú của cả cuốn, xếp theo chương và theo thứ tự đọc, cùng các từ bạn đã lưu từ sách này (nghĩa, câu ví dụ, trạng thái ôn).
  - Bấm vào một ghi chú để mở chương đúng đoạn đó; đoạn được tô sáng thoáng qua để dễ thấy.
  - Nút "Ôn N từ đến hạn" khi có từ của sách cần ôn.
  - "Lưu file .md" xuất sổ tay ra file Markdown (chương, trích đoạn, ghi chú, bảng từ) để giữ hoặc in; "Chép" sao chép cùng nội dung đó.
- **Tìm trong sách** (tab "Tìm trong sách"): gõ một từ hoặc cụm từ để thấy mọi chỗ nó xuất hiện trong cả cuốn, kèm câu xung quanh và số chương, số đoạn. Bấm vào kết quả để mở đúng đoạn.
  - Không phân biệt chữ hoa/thường; tìm theo đầu từ ("run" thấy "running" nhưng "art" không khớp "start").
- **`/sach tim <từ>` trên Telegram:** tìm trong cuốn bạn đọc gần nhất, hiện 5 chỗ đầu tiên với nút mở đúng trang trên điện thoại.
- Mục lục hiện nhãn "đoạn N" ở chương bạn đang đọc dở.

| File                             | Kích thước       | SHA-256                                                            |
| -------------------------------- | ---------------- | ------------------------------------------------------------------ |
| `BT-English-Setup-1.22.0.exe`    | 142 974 266 byte | `ed6d06da217b86fe6159a07076c982ab5d2296fe60c3f2ea6c1fcc8832ded797` |
| `BT-English-Portable-1.22.0.exe` | 126 073 040 byte | `a87d673e7b91a30776534c90c50ed38096bbd95c994bb5385f42dadc8e5df0c1` |

## [1.21.0] – 2026-12-02

### Đọc sách: nhớ chỗ đọc dở, chuỗi ngày đọc và biểu đồ 14 ngày

- **Nhớ chỗ đọc dở trong chương:** app ghi nhớ đoạn bạn đang đọc khi cuộn trang. Lần sau mở lại chương, một thanh nhỏ báo "Lần trước bạn dừng ở đoạn N/M" với nút "Đọc tiếp từ đó" (hoặc "Đọc từ đầu").
  - Vị trí được dùng chung với điện thoại: `/sach` trên Telegram mở đúng trang có đoạn bạn dừng trong app, và lật trang trên điện thoại cũng cập nhật vị trí cho app.
  - Đọc xong chương (được tính) thì vị trí được xóa, lần sau đọc lại từ đầu.
- **"Tiếp tục từ lần trước" ở trang Tổng quan nay gồm cả sách của bạn:** nếu lần gần nhất bạn đọc sách, thẻ này mở thẳng chương đang đọc. Trước đây thẻ bỏ qua sách và chỉ đưa về bài học khác.
- **Chuỗi ngày đọc và biểu đồ 14 ngày:** dải thống kê ở "Sách của bạn" có thêm:
  - số ngày liên tiếp bạn đọc xong ít nhất một chương, kèm nhắc khi hôm nay chưa đọc;
  - cột số từ đã đọc mỗi ngày trong 14 ngày qua (rê chuột để xem ngày và số từ).
  - Ngày được tính theo giờ trên máy của bạn.
- **`/sach tk` trên Telegram:** xem nhanh thống kê đọc sách trên điện thoại (chương, số từ, thời gian, tốc độ, chuỗi ngày đọc và biểu đồ 14 ngày), với nút "📖 Đọc tiếp".
- Ô "Thời gian đọc" trong thống kê nay ghi "giờ/phút" bằng tiếng Việt.

| File                             | Kích thước       | SHA-256                                                            |
| -------------------------------- | ---------------- | ------------------------------------------------------------------ |
| `BT-English-Setup-1.21.0.exe`    | 142 967 318 byte | `0cfb8eb22451d847f3f6729c48da69d33c47cbd6dc9970358c1cb4947286ac36` |
| `BT-English-Portable-1.21.0.exe` | 126 070 007 byte | `4c5bc68fe9afa729587141e6d1565706220041c99a96545fc68f7c965a76c17a` |

## [1.20.0] – 2026-12-02

### ISTQB: mức hiểu theo mục syllabus, đề thích ứng thông minh hơn, liên kết TBoK

- **Mức hiểu theo mục syllabus (topic):** trang Phân tích có thêm bảng "Theo mục syllabus", nằm giữa cấp chương và cấp LO (ví dụ 4.2 Black-Box Test Techniques).
  - Mỗi mục có tỉ lệ đúng, số câu, mức hiểu và độ tin cậy; bảng lọc theo chương cùng bảng LO.
  - Một tỉ lệ cao khi còn ít dữ liệu không được xếp "vững" trở lên: mức hiện tối đa là "khá – cần kiểm chứng", giống quy tắc ở cấp LO.
- **Bài luyện thích ứng chọn câu kỹ hơn.** Ngoài LO yếu, lỗi lặp lại và câu chưa gặp, giờ còn xét thêm:
  - **Lâu chưa luyện:** LO đã 7 ngày, nhất là 14 ngày, chưa làm lại được ưu tiên hơn.
  - **Chương ít được luyện:** chương có số câu đã làm dưới một nửa tỉ trọng của chương đó trong đề thi thật (theo blueprint chính thức) được thêm câu.
  - **Độ khó hợp trình độ:** LO đang yếu ưu tiên câu dễ/trung bình để sửa gốc; LO trông đã tốt ưu tiên câu khó để kiểm chứng.
  - Đề thi thử chuẩn 40 câu vẫn giữ nguyên blueprint chính thức, không bị điều chỉnh theo điểm yếu.
- **ISTQB Testing Body of Knowledge (TBoK):** mỗi bài học có nút "Tra TBoK", mỗi thuật ngữ có nút "Tra trong TBoK". Nút mở trang tìm kiếm chính thức tbok.istqb.org với nội dung LO hoặc tên thuật ngữ. TBoK chỉ có dạng trang web, nên app chỉ liên kết sang, không chép nội dung.

| File                             | Kích thước       | SHA-256                                                            |
| -------------------------------- | ---------------- | ------------------------------------------------------------------ |
| `BT-English-Setup-1.20.0.exe`    | 142 960 563 byte | `cbaf124121c98385602ea39eac172763fe08e1bf9be74e8c92dbe6f795325a58` |
| `BT-English-Portable-1.20.0.exe` | 126 064 923 byte | `325ca537f6857b153e54c0e09bf49451f2974d461eb654c55576e64e5daed5f9` |

## [1.19.0] – 2026-12-02

### Đọc sách: nghe cả chương theo từng đoạn, và thống kê đọc sách

- **Nghe cả chương (đọc theo):** trong trang đọc chương có nút "🎧 Nghe cả chương". App đọc to từng đoạn, tô sáng đoạn đang đọc và tự cuộn theo, nên bạn vừa nghe vừa nhìn chữ.
  - Bấm "Tạm dừng" thì app nhớ chỗ; bấm "Nghe tiếp từ đoạn N" để nghe tiếp đúng đoạn đó.
  - Chọn tốc độ 0.75× / 0.9× / 1× / 1.15× (app nhớ lựa chọn của bạn); đổi tốc độ khi đang nghe sẽ đọc lại đoạn hiện tại với tốc độ mới.
  - Rê chuột vào một đoạn có thêm nút "Nghe từ đoạn này đến hết", bên cạnh nút nghe riêng đoạn đó.
  - Bấm tra một từ (tự đọc phát âm) sẽ dừng phần đọc theo; bấm "Nghe tiếp" để tiếp tục.
  - Dùng giọng đọc bạn đã chọn trong Cài đặt (giọng Windows hoặc giọng AI).
- **Thống kê đọc sách:** mục "Sách của bạn" trong Thư viện có thêm một dải thống kê cho tất cả sách:
  - số chương đã đọc và số từ đã đọc, kèm số đọc thêm trong 7 ngày qua;
  - tổng thời gian đọc và tốc độ đọc trung bình (từ/phút);
  - tỉ lệ trả lời đúng câu hỏi hiểu bài;
  - số sách đã đọc xong.
  - Chỉ những chương được tính (không đọc lướt) mới vào thống kê; xóa sách thì phần đọc của sách đó cũng ra khỏi thống kê.

| File                             | Kích thước       | SHA-256                                                            |
| -------------------------------- | ---------------- | ------------------------------------------------------------------ |
| `BT-English-Setup-1.19.0.exe`    | 142 959 610 byte | `3e3f3a706403b9e56513d8f14f9972ba10f3ea91ca21f6eeb0ae2a82b2f22338` |
| `BT-English-Portable-1.19.0.exe` | 126 061 423 byte | `1602615ba72fb0c6b2249b1afd60b37b8f088175cb589ed4c3d30b1776e1b677` |

## [1.18.0] – 2026-12-02

### ISTQB: thuật ngữ chuẩn Glossary, bài học theo LO và 357 câu luyện tập mở

- **Thuật ngữ ISTQB (mục mới "Thuật ngữ"):** 97 từ khóa của syllabus CTFL v4.0.1 với định nghĩa tiếng Anh **nguyên văn từ ISTQB Glossary v4.8.2** (CC BY 4.0, có ghi nguồn). Đề thi dùng đúng các định nghĩa này.
  - Mỗi thuật ngữ có tên tiếng Việt, giải thích, ví dụ thực tế và mục "Dễ nhầm với" (136 cặp hay nhầm, ví dụ test case ↔ test procedure, EP ↔ BVA, các loại review).
  - Tìm theo tiếng Anh hoặc tiếng Việt, lọc theo chương, lọc thuật ngữ đang sai.
- **Luyện thuật ngữ:** mỗi lượt 10 câu, đọc định nghĩa chọn thuật ngữ hoặc ngược lại; thuật ngữ trong định nghĩa được che để không đoán theo chữ. Thuật ngữ sai lần trước và chưa luyện được hỏi trước; phương án nhiễu ưu tiên các thuật ngữ hay bị nhầm với nó.
  - **Độ chính xác thuật ngữ** hiện trên trang Thuật ngữ và trang Phân tích, kèm số câu, số thuật ngữ đã luyện và độ tin cậy (dưới 10 câu là "chưa đủ dữ liệu"). Mỗi câu trả lời được lưu vĩnh viễn, không sửa hay xóa được.
- **Bài học (mục mới "Bài học"):** 64 bài tiếng Việt, mỗi Learning Objective một bài: tóm tắt, nội dung chính, ví dụ có lời giải cho các LO K3, bẫy thường gặp trong đề và các cặp dễ nhầm.
  - Bài phỏng theo ghi chú mã nguồn mở (MIT) đã được đối chiếu lại syllabus v4.0.1: sửa các chỗ còn theo v3.1 (ví dụ năm mức kiểm thử, vai trò review leader tách khỏi moderator, đếm cả nhánh không điều kiện trong branch coverage).
  - Mỗi bài hiện mức hiểu hiện tại của bạn ở LO đó, các thuật ngữ của chương và nút "Làm câu chẩn đoán LO này".
  - Trên trang Phân tích, bấm mã LO trong bảng hoặc "Xem bài học" ở lỗ hổng nghiêm trọng để mở bài tương ứng.
- **357 câu luyện tập mới** phỏng theo ba kho mã nguồn mở (MIT): ayazhamiya/istqb-ctfl-practice-exam, darekwojciechowski/istqb-foundation-4-study-lab, mightyman007/test-engineer-track. Ngân hàng câu bundled tăng từ 285 lên 642 câu.
  - Mỗi câu ghi rõ nguồn và là câu luyện tập, không phải câu hỏi chính thức của ISTQB; giải thích tiếng Việt cho từng phương án do B&T viết.
  - Đã loại 85 câu khỏi 442 câu gốc: trùng đề mẫu chính thức, trùng câu đã có, nội dung chỉ có ở v3.1, đáp án mơ hồ hoặc sai theo v4.0.1, đề bị mất bảng hay sơ đồ. Mọi câu tính toán (BVA, bảng quyết định, độ phủ, ước lượng) được tính lại.
  - Đáp án được kiểm thêm bằng một lượt giải mù (không xem đáp án).

| File                             | Kích thước       | SHA-256                                                            |
| -------------------------------- | ---------------- | ------------------------------------------------------------------ |
| `BT-English-Setup-1.18.0.exe`    | 142 957 253 byte | `b791de7548751c9abdac014cedcd4a3888dc73f0a96803782f53f4b8ff5f15c3` |
| `BT-English-Portable-1.18.0.exe` | 126 063 032 byte | `fdb02b6e0e846d82b9c4424dee31f71dfe508880a0c31e68340fec8579b6c4b8` |

## [1.17.0] – 2026-12-02

### Đọc sách của bạn trên điện thoại qua Telegram

- **Lệnh mới `/sach`:** đọc tiếp cuốn sách bạn đang đọc dở, từng trang vừa màn hình điện thoại.
  - Mỗi trang kèm danh sách từ khó trong trang, có trình độ CEFR và nghĩa tiếng Việt.
  - Nút "Trang tiếp" và "◀️" để lật trang; nút "💾 Lưu từ khó" lưu các từ khó của trang vào sổ từ vựng.
  - Ở trang cuối có nút "✅ Xong chương". Chương được tính như khi đọc trong app (cộng XP và tiến độ ở lần đầu), với thời gian tính từ lúc mở trang đầu của chương. Bấm xong ngay mà chưa đọc thì chương chưa được tính.
  - `/sach ds` liệt kê sách của bạn; `/sach 2` mở cuốn thứ hai trong danh sách.
  - Vị trí đọc được dùng chung: đọc trên điện thoại rồi mở app thì nút "Đọc tiếp" đưa bạn đúng chương đó, và ngược lại.
- **Lưu cả từ khó của chương một lần:** trong app, khung "Từ khó" có nút "Lưu cả … từ vào sổ từ". Mỗi từ được lưu kèm câu trong sách có chứa từ đó làm ví dụ, nên khi ôn thẻ bạn thấy lại đúng ngữ cảnh đã đọc.

| File                             | Kích thước       | SHA-256                                                            |
| -------------------------------- | ---------------- | ------------------------------------------------------------------ |
| `BT-English-Setup-1.17.0.exe`    | 142 748 482 byte | `b7af1141ab89bea73fbc5f622655da92bbbe14d472816ac153b1dbb99379ed37` |
| `BT-English-Portable-1.17.0.exe` | 125 849 933 byte | `e6568d648bccff09d31831c67f15bb035022298049fac257e920ba08c89a0fb0` |

## [1.16.0] – 2026-12-02

### Đọc: học sâu hơn với sách của bạn

- **Từ khó trong chương:** khung bên phải liệt kê tới 12 từ cao hơn trình độ đọc của bạn, lấy từ bộ từ vựng CEFR có sẵn (không cần mạng, không cần AI):
  - ưu tiên từ gần trình độ của bạn nhất và từ lặp lại nhiều lần trong chương;
  - nhận cả dạng chia của từ (ví dụ "wandered" → "wander");
  - có phiên âm, nghĩa tiếng Việt, nút nghe và nút lưu vào sổ từ;
  - các từ này cũng được đánh dấu ngay trong bài, bấm vào là thấy nghĩa.
- **Câu hỏi kiểm tra hiểu chương (AI):** sau khi đọc xong một chương, bấm "Làm câu hỏi về chương" để AI soạn 5 câu trắc nghiệm từ chính nội dung chương (ý chính, chi tiết, suy luận, nghĩa của từ trong ngữ cảnh), kèm giải thích tiếng Việt.
  - Bộ câu hỏi được lưu theo chương nên làm lại không tốn thêm lượt AI; có nút "Câu hỏi mới" khi muốn đổi bộ.
  - Lần chấm đầu tiên được tính vào kỹ năng Đọc; mục lục hiện kết quả câu hỏi của từng chương.
- **Kể lại chương:** viết lại nội dung chương bằng tiếng Anh, AI nhận xét các ý chính đã nêu, chỗ chưa đúng, sửa câu và gợi ý bài kể mẫu (dùng chung với phần kể lại của bài đọc có sẵn).

| File                             | Kích thước       | SHA-256                                                            |
| -------------------------------- | ---------------- | ------------------------------------------------------------------ |
| `BT-English-Setup-1.16.0.exe`    | 142 740 574 byte | `5d6f188096cf7962a8e79927419c06c49bcce2e53fa9eb9576856760d57203a8` |
| `BT-English-Portable-1.16.0.exe` | 125 845 344 byte | `d044b3e7199c11383e600a3c4d29c82d8bb1fd8921dfca9f9424a850b8a034fd` |

## [1.15.0] – 2026-12-02

### ISTQB: phân tích lịch sử đầy đủ và chẩn đoán tự tạo câu mới

- **Trang Phân tích có thêm số liệu tổng hợp:**
  - số bài đã nộp;
  - điểm trung bình, cao nhất và gần nhất;
  - tỉ lệ đạt;
  - thời gian làm bài trung bình;
  - mức cải thiện (điểm % mỗi đề), kèm độ tin cậy.

  Các số này chỉ tính đề chuẩn 40 câu, vì bài luyện và bài chẩn đoán có bộ câu khác nhau nên không cộng chung được.

- **Thêm ba mục mới trên trang Phân tích:**
  - **Lỗ hổng nghiêm trọng hiện tại:** các LO yếu có đủ bằng chứng (ít nhất 2 câu) hoặc sai lặp lại qua nhiều phiên, kèm kiểu hiểu nhầm hay gặp. Có nút chẩn đoán ngay các lỗ hổng này.
  - **Bảng điểm theo chương và cấp K1/K2/K3** của 10 bài gần nhất.
  - **Xu hướng theo Learning Objective:** 3 bài gần nhất so với các bài trước. Mỗi LO được xếp vào tiến bộ, không đổi hoặc đi xuống, và ghi rõ tiến bộ đã được kiểm chứng bằng câu mới chưa.
- **Lọc trang Phân tích** theo kiểu bài và khoảng ngày. Mức sẵn sàng luôn tính trên toàn bộ lịch sử, để bộ lọc không giấu được bài kém.
- **Lịch sử bài thi:**
  - lọc theo khoảng ngày và khoảng điểm;
  - nút "So sánh lần đầu với lần gần nhất";
  - bảng so sánh có thêm số câu đúng, câu sai, thời gian làm bài và một dòng chênh lệch (cuối − đầu) cho từng chỉ số.
- **Bài chẩn đoán không còn bị kẹt khi hết câu mới.** Khi một LO yếu không còn câu chưa từng làm, AI tạo câu mới cho LO đó:
  - câu mới nhắm vào đúng kiểu hiểu nhầm bạn đã mắc;
  - tình huống khác với các câu bạn đã làm sai;
  - chỉ dùng câu đã qua kiểm tra chất lượng.
- **Sửa lỗi:** bài chẩn đoán cho 1–2 LO trước đây bị cắt còn 2 câu mỗi LO thay vì 4.

### Đọc: nhập sách EPUB / TXT của bạn

- **Mục mới "Sách của bạn" trong Phiêu lưu đọc.** Nhập file EPUB (EPUB 2 và 3) hoặc .txt từ máy, ví dụ sách kinh điển miễn phí từ Project Gutenberg hay Standard Ebooks:
  - sách được chia theo chương, tên chương lấy từ mục lục của sách;
  - chương quá dài được chia thành nhiều phần khoảng 2 000 từ (đoạn văn không xuống dòng cũng được cắt theo câu);
  - file .txt của Project Gutenberg tự nhận tên sách, tác giả và bỏ phần giấy phép ở đầu/cuối;
  - trình độ của sách được ước tính (CEFR) theo độ dài câu và từ vựng.
- **Đọc từng chương** với cùng trình đọc như các bài đọc có sẵn:
  - bấm vào từ để tra nghĩa và lưu vào sổ từ vựng;
  - bôi đen câu để đánh dấu, ghi chú hoặc nhờ AI giải thích;
  - nghe từng đoạn, chỉnh cỡ chữ và giao diện đọc;
  - bấm giờ để đo tốc độ đọc (từ/phút).
- **Tiến độ theo chương:** đọc xong một chương lần đầu được cộng XP, tính vào chuỗi ngày học và nhiệm vụ "Đọc". Đọc nhanh hơn 600 từ/phút (lướt) thì chưa được tính. Mục lục đánh dấu chương đã đọc, nút "Đọc tiếp" mở đúng chương đang dở.
- **An toàn:** chỉ giữ lại chữ của sách, không bao giờ hiển thị HTML hay chạy script trong sách. Có giới hạn kích thước (30 MB, chống file "zip bomb") và từ chối sách có DRM. Sách chỉ lưu trên máy này, không đồng bộ lên mạng.

| File                             | Kích thước       | SHA-256                                                            |
| -------------------------------- | ---------------- | ------------------------------------------------------------------ |
| `BT-English-Setup-1.15.0.exe`    | 142 733 803 byte | `7739780c744e9fb61daa71998dfc97dd3143598636e2718ed52d58d4cbdb9457` |
| `BT-English-Portable-1.15.0.exe` | 125 834 379 byte | `0a39a28ee67ca3f061c28f768b2dc5cc7eaed18ed8f048a750cc20e682285465` |

## [1.14.0] – 2026-12-02

### Chế độ mới: ISTQB – luyện thi Certified Tester Foundation Level (CTFL v4.0.1)

- **Chế độ thứ ba "ISTQB"** bên cạnh Tiếng Anh và Lập trình. Câu hỏi bằng tiếng Anh như đề thật. Giải thích bằng tiếng
  Việt, giữ nguyên thuật ngữ tiếng Anh.
- **Đề thi thử chuẩn 40 câu, 60 phút** (75 phút nếu thi bằng ngôn ngữ không phải tiếng mẹ đẻ), đạt từ 26 câu (65%).
  - Đề được ghép đúng cấu trúc phân bổ câu hỏi của ISTQB theo chương, Learning Objective và cấp K1/K2/K3.
  - Có đồng hồ, danh sách câu, đánh dấu câu để xem lại.
  - Mở lại ứng dụng vẫn làm tiếp được bài đang dở.
- **Ba kiểu luyện khác:**
  - **Thích ứng:** 5–40 câu, tập trung vào LO yếu.
  - **Chẩn đoán:** chỉ dùng câu bạn chưa từng gặp, để đo mức hiểu thật chứ không phải trí nhớ.
  - **Đề mẫu chính thức:** dùng câu bạn tự nhập vào máy.
  - Điểm của các kiểu này không trộn vào điểm đề chuẩn.
- **285 câu luyện tập tự soạn**, phủ đủ 64 Learning Objective. Mỗi câu có:
  - giải thích từng lựa chọn;
  - ví dụ minh họa;
  - nhãn kiểu nhầm lẫn thường gặp.

  Mọi đáp án đã được giải lại độc lập để đối chiếu. Đây là câu luyện tập của B&T, không phải câu hỏi chính thức của
  ISTQB.

- **Kết quả bài làm không sửa được:** bài đã nộp được khóa trong cơ sở dữ liệu kèm phiên bản syllabus, cấu trúc đề và
  cách chấm.
  - Trang kết quả cho điểm theo chương và theo cấp K.
  - Có thời gian trung bình cho câu đúng và câu sai.
  - Có số lần đổi đáp án và hiệu suất ở 15% thời gian cuối.
- **Đánh giá nghiêm ngặt bằng AI:**
  - không khen suông;
  - không nhận xét "vững" khi chưa đủ bằng chứng;
  - mỗi nhận xét gắn với dữ liệu và độ tin cậy (thấp / trung bình / cao).

  Báo cáo vi phạm các quy tắc này bị loại và thay bằng bản tính theo quy tắc. Báo cáo được lưu theo phiên bản, không ghi
  đè, kèm dữ liệu kiểm tra (model, prompt, phiên bản tiêu chí).

- **Mức hiểu theo từng Learning Objective** gồm 6 bậc, từ 0–49 đến 95–100.
  - Bậc "vững" trở lên chỉ hiện khi có ít nhất 3 phiên, đủ câu mới và không sai lặp lại.
  - Có nhận diện kiểu lỗi lặp lại: nhầm định nghĩa, bỏ sót chữ "NOT", đoán mò, phân bổ thời gian. Mỗi kiểu ghi rõ mức
    chắc chắn: đã xác nhận, có khả năng, hay mới là giả thuyết.
- **So sánh hai bài thi** có kiểm tra trước xem hai bài có so sánh được không (cùng syllabus, cùng kiểu đề, mức trùng
  câu). Nếu trùng nhiều câu, app cảnh báo điểm có thể đến từ trí nhớ.
- **Mức sẵn sàng đi thi** dựa trên tối đa 3 đề chuẩn gần nhất, có ghi độ tin cậy. App không bao giờ hứa chắc đỗ.
- **Ngân hàng câu hỏi:**
  - nhập câu từ ảnh chụp (AI đọc ảnh) hoặc văn bản dán vào;
  - nhờ AI soạn thêm câu theo LO.

  Mọi câu mới qua 10 bước kiểm tra chất lượng và được AI giải lại độc lập. Nếu đáp án không khớp, câu bị gắn cờ chờ xem
  lại; app không tự ý đổi đáp án.

- Tài liệu chính thức của ISTQB (PDF) chỉ để trên máy bạn, không đưa lên GitHub. Xem `docs/istqb/README.md`.

### Lập trình

- Trang "Chứng chỉ OCP" có gợi ý **"Nên làm tiếp"**. Gợi ý chỉ ra bài học chưa đọc, chủ đề yếu nhất (dưới 68%) hoặc đề thi
  thử nên làm. Trang khóa Java có thêm thẻ dẫn sang phần luyện thi OCP.
- **Thi thử OCP không mất bài khi đóng app:** bài đang làm (câu trả lời, câu đánh dấu, đồng hồ) được tự lưu. Mở lại thì
  bấm "Làm tiếp". Đồng hồ vẫn chạy trong lúc app đóng, như thi thật; nếu đã hết giờ thì bài được nộp.

| File                             | Kích thước       | SHA-256                                                            |
| -------------------------------- | ---------------- | ------------------------------------------------------------------ |
| `BT-English-Setup-1.14.0.exe`    | 142 705 235 byte | `d9263b24cd34d458cbfa1713fcf818493c2a1ac338ac41e4527c2fdef43de0ca` |
| `BT-English-Portable-1.14.0.exe` | 125 801 642 byte | `5b25209450f19f5e85521485d82f59dff745a04f7c7189f48e54a98d08c7a4ca` |

## [1.13.0] – 2026-12-02

### Lập trình: luyện thi chứng chỉ Java OCP (1Z0-830)

- **Mục mới "Chứng chỉ OCP"** trong chế độ Lập trình: luyện thi Oracle Java SE 21 Developer Professional (1Z0-830).
  Trang chính có thông tin kỳ thi (50 câu, 120 phút, đạt từ 68%), tiến độ của bạn và lịch sử thi thử.
- **11 chủ đề theo đề cương kỳ thi:**
  - kiểu dữ liệu, chuỗi và ngày giờ;
  - điều khiển luồng;
  - lớp và record;
  - kế thừa, interface, sealed và enum;
  - ngoại lệ;
  - mảng, collection và generics;
  - lambda và Stream;
  - module;
  - lập trình đồng thời;
  - I/O và NIO.2;
  - bản địa hóa.
- **Bài học tiếng Việt cho mỗi chủ đề** (khoảng 2.000–3.000 từ). Mỗi phần có ví dụ code chạy được và danh sách "bẫy
  thường gặp trong đề thi". Đọc xong một bài được 20 XP lập trình.
- **280 câu trắc nghiệm** kiểu đề thi thật: "đoạn code in ra gì", "có biên dịch được không", "chọn 2 đáp án đúng"…
  Mỗi câu có giải thích bằng tiếng Việt, nói rõ vì sao từng lựa chọn sai là sai.
- **Đáp án đã được kiểm chứng:** mỗi câu hỏi dạng code (237 câu) đều được biên dịch và chạy thật trên JDK 21. Đáp án là
  đúng kết quả máy cho ra.
- **Luyện tập theo chủ đề** hoặc ngẫu nhiên: chấm từng câu, hiện giải thích ngay. Câu chưa làm ra trước, rồi đến câu đã
  sai. Lần đầu làm đúng một câu được 2 XP.
- **Hỏi gia sư AI vì sao sai:** với câu làm sai (khi luyện tập hoặc khi xem lại bài thi thử), AI giải thích từng bước vì
  sao lựa chọn của bạn sai, chỉ ra bẫy của đề và cho một quy tắc cần nhớ. Nút này chỉ hiện sau khi bạn đã trả lời, nên
  không lộ đáp án trước.
- **Luyện OCP trên điện thoại qua Telegram:** lệnh `/ocp` (hoặc `/ocp streams`, `/ocp 7`, `/ocp ngoại lệ` để chọn
  chủ đề) gửi một câu hỏi kèm nút A, B, C, D. Bấm là chấm ngay, tính XP như trong app, hiện giải thích và nút "Câu
  tiếp". Câu "chọn 2 đáp án" chỉ làm trong app.
- **Thi thử có tính giờ:**
  - 50 câu chia theo tỉ lệ các chủ đề của đề thật, làm trong 120 phút;
  - chuyển qua lại giữa các câu, đánh dấu câu cần xem lại; hết giờ thì tự nộp;
  - kết quả: đạt hay chưa đạt, điểm theo từng chủ đề, và xem lại câu sai kèm đáp án và giải thích;
  - XP: 1 cho mỗi câu đúng, thêm 30 khi đạt.
- Kết quả được đồng bộ, và ngày học tính vào chuỗi ngày chung.
- Toàn bộ bài học và câu hỏi do B&T English tự soạn. Không phải câu hỏi từ đề thi thật; B&T English không liên kết với
  Oracle.

| File                             | Kích thước       | SHA-256                                                            |
| -------------------------------- | ---------------- | ------------------------------------------------------------------ |
| `BT-English-Setup-1.13.0.exe`    | 142 510 846 byte | `91fe0263c24fa6368cb0e355554205dc6ac5b97a3d24507a743cc521aac51773` |
| `BT-English-Portable-1.13.0.exe` | 125 617 457 byte | `e58c50f0a061167e019b5b9f2f8c8230c62c049ce7c1e38a7548e56b57c0c5e5` |

## [1.12.0] – 2026-12-02

### Thi thử IELTS: đề đầy đủ 4 kỹ năng, chấm band như thi thật

- **Mục mới "Thi thử IELTS"** (nhóm Kỹ năng): chọn dạng **Học thuật** hoặc **Tổng quát**. Trang chính hiện band mục
  tiêu, **band ước tính** và band mới nhất của từng kỹ năng.
- **Đề thi thử đầy đủ:** 7 đề Học thuật, 4 đề Tổng quát. Mỗi đề gồm Nghe 30 phút → Đọc 60 phút → Viết 60 phút → Nói.
  Dừng được giữa các phần rồi quay lại. Xong cả 4 phần thì có **band tổng**, làm tròn theo quy tắc IELTS.
- **Nghe:** 7 đề, 4 part, 40 câu. Mỗi người nói có giọng riêng (Anh, Mỹ, Úc) và có khoảng lặng như băng thật. Trong đề
  thi thử chỉ được nghe một lần.
- **Đọc:** 12 đề, 3 bài, 40 câu. Bài đọc và câu hỏi nằm cạnh nhau, có đủ các dạng: True/False/Not Given, chọn
  heading, nối thông tin, điền vào ghi chú, bảng, sơ đồ… Có lưới câu đã làm và đồng hồ đếm ngược, hết giờ thì tự nộp.
- **Chấm Nghe và Đọc offline:** số câu đúng được quy ra band theo bảng chuẩn. Đáp án có kiểm tra giới hạn số từ và
  các cách viết số. Phần xem lại có **đáp án đúng, giải thích và câu trích** trong băng hoặc bài đọc chứng minh đáp án.
- **Viết:** Task 1 có **biểu đồ vẽ sẵn** (cột, đường, tròn, bảng, quy trình, bản đồ, biểu đồ kép) hoặc đề thư. Task 2
  là bài luận. Có đếm từ và tự lưu nháp. AI chấm từng task theo **4 tiêu chí** (TA/TR, CC, LR, GRA), nhận xét bằng
  tiếng Việt có trích câu của bạn, kèm câu viết lại tốt hơn. Band Viết = (Task 1 + 2 × Task 2) / 3.
- **Nói:** giám khảo đọc câu hỏi Part 1, đưa thẻ đề Part 2 (1 phút chuẩn bị, tối đa 2 phút nói) rồi hỏi Part 3.
  Mỗi câu trả lời được ghi âm, chuyển thành chữ và đo độ trôi chảy. AI chấm 4 tiêu chí (FC, LR, GRA, P).
- **Luyện từng phần** bất kỳ đề nào. Mọi lượt làm lưu trong lịch sử (đồng bộ), được cộng XP và tính vào chuỗi ngày học.
- Viết và Nói cần khoá AI. Nghe và Đọc chạy offline hoàn toàn.
- Nguồn đề: **BandReady Core** (CC0). Đây là đề luyện tự soạn theo format IELTS, **không phải đề thi chính thức**.
  B&T English không liên kết với British Council, IDP hay Cambridge. Band của Viết và Nói là ước lượng.

| File                             | Kích thước       | SHA-256                                                            |
| -------------------------------- | ---------------- | ------------------------------------------------------------------ |
| `BT-English-Setup-1.12.0.exe`    | 142 375 734 byte | `8c3510bc35603a7613363e3e11cc2efeda615329f56b362e619274a420380c2b` |
| `BT-English-Portable-1.12.0.exe` | 125 495 055 byte | `a57867fb383397c322d1eb2b3c378dc52541b0c88a4f9c212f58e17acf587706` |

## [1.11.0] – 2026-12-02

### Lập trình: 129 bài luyện thêm từ Exercism Java

- **Mục "Bài luyện thêm"** dưới bản đồ khóa Java: 129 bài toán thật của Exercism (năm nhuận, mã Caesar, bộ đếm từ, cây
  nhị phân…), xếp từ dễ đến khó (độ khó 1–10), **đề bài đã dịch sang tiếng Việt**, vẫn xem được bản tiếng Anh gốc.
- Mỗi bài **mở khi bạn đã nắm các khái niệm nó cần**, từ bài học trên bản đồ hoặc từ bài xếp lớp. Người đã biết Java
  làm được bài khó ngay, không phải làm lại từ đầu.
- Lọc theo **Dễ / Vừa / Khó** và theo **Đang mở / Đã làm**. Mỗi bài có thanh độ khó và các khái niệm liên quan.
- Làm bài trong cùng trình soạn thảo, chấm bằng JUnit như bài khái niệm. Mục tiêu là **qua hết test**, danh sách test
  hiện rõ test nào đạt, test nào chưa và vì sao. Gia sư AI vẫn giải thích lỗi khi có.
- Làm xong lần đầu được **10 + 5 × độ khó** XP lập trình, và ngày đó tính vào chuỗi ngày học chung. Xong một bài,
  app gợi ý bài luyện mở tiếp theo.
- Lời giải mẫu của cả 129 bài đã được chạy thử. Bỏ 7 bài không chấm công bằng được trong app: bài tái cấu trúc mà code ban đầu
  đã qua hết test, bài cần thư viện ngoài, và bài chạy quá giới hạn thời gian.

| File                             | Kích thước       | SHA-256                                                            |
| -------------------------------- | ---------------- | ------------------------------------------------------------------ |
| `BT-English-Setup-1.11.0.exe`    | 142 011 796 byte | `4ad557b4a87a67e41757a905e1d2271798fb6b5a55c9cbeffd8ee2801776fa29` |
| `BT-English-Portable-1.11.0.exe` | 125 137 033 byte | `b77a7c479bc88aaa75fa268a70234750da3b6d134ed0dc211a9c5867f023d536` |

## [1.10.0] – 2026-12-02

### Lộ trình liên kết: học theo khóa, ôn đúng từ vừa học, kiểm tra cuối cấp

- **Kế hoạch hằng ngày bám theo khóa học:**
  - Việc chính mỗi ngày là **bài tiếp theo của lộ trình khóa học**, bắt đầu từ trình độ của bạn. Bài đã biết qua
    bài xếp lớp hoặc đã vượt thì tự bỏ qua.
  - Người học A1–A2 có thêm **một tập video VOA** khi đặt từ 30 phút/ngày trở lên.
  - Học xong ở trang bài, mục trong kế hoạch tự đánh dấu xong, kể cả khi học trên máy khác (đồng bộ).
- **Ôn đúng từ vừa học:** hoàn thành một bài khóa học hoặc một bài VOA thì từ mới của bài tự vào kho ôn tập (không
  cộng XP), nên phần "ôn từ đến hạn" hôm sau chính là các từ đó.
- **Bài kiểm tra cuối cấp** (nút trên mỗi cấp ở Lộ trình khóa học):
  - 20 câu về từ vựng của cả cấp và ngữ pháp cùng cấp; mỗi lần làm lại là bộ câu mới.
  - Đạt 80%: cả cấp được đánh dấu "đã vượt", trình độ từ vựng và ngữ pháp được nâng lên cấp tiếp theo.

| File                             | Kích thước       | SHA-256                                                            |
| -------------------------------- | ---------------- | ------------------------------------------------------------------ |
| `BT-English-Setup-1.10.0.exe`    | 141 724 002 byte | `bd71c78f84fd4a4a3cf965dbfe8c284bda76a0ba342f0610ac41220a856ae5a5` |
| `BT-English-Portable-1.10.0.exe` | 124 862 450 byte | `f95331c2b7d483f1bb10336d328e3e8b52bb3e88a18feb03750e2699b4979fde` |

## [1.9.0] – 2026-12-02

### Tiếng Anh: khóa video A1–A2 và chấm ngữ pháp offline

- **Khóa video "Let's Learn English" của VOA** (mục **Khóa video A1–A2**):
  - 52 bài Level 1 (A1) và 29 bài Level 2 (A2): phim ngắn về cuộc sống hằng ngày, nội dung thuộc phạm vi công
    cộng.
  - Mỗi bài có video (240p, có lựa chọn chất lượng cao hơn), audio đoạn hội thoại, video luyện nói và phát âm.
  - **Lời thoại có sẵn trong app**, bấm vào từ để tra nghĩa theo ngữ cảnh; đọc được cả khi không có mạng.
  - **Từ mới của bài** kèm nghĩa tiếng Việt, lưu tất cả vào kho từ bằng một nút.
  - Hoàn thành bài được XP nghe; video phát trực tiếp từ máy chủ VOA (cần Internet).
- **Kiểm tra ngữ pháp & chính tả offline trong Xưởng viết** bằng LanguageTool:
  - Cài một lần (khoảng 240 MB, kiểm tra SHA-256), dùng chung Java với chế độ Lập trình.
  - Chạy ngay trên máy, miễn phí, không cần API key; bắt các lỗi kiểu "I has went", "buyed", "many book".
  - Mỗi lỗi có nhãn tiếng Việt (ngữ pháp, chính tả, dấu câu…) và gợi ý sửa một chạm.
  - Máy chủ chấm chỉ nghe trên máy (127.0.0.1), tự tắt sau 10 phút không dùng và khi thoát app.

| File                            | Kích thước       | SHA-256                                                            |
| ------------------------------- | ---------------- | ------------------------------------------------------------------ |
| `BT-English-Setup-1.9.0.exe`    | 141 717 639 byte | `ab3f23cd7c75834664452dcdfb1caa4261f2690d71b4c7f30c483259ee92aee3` |
| `BT-English-Portable-1.9.0.exe` | 124 856 148 byte | `a28d8d909efc52cb15f9d75cc654de32fb47a5616f752ab3b870d621dd6a0dea` |

## [1.8.0] – 2026-12-02

### Tiếng Anh: dữ liệu chuẩn, xếp lớp thích ứng, không học lại phần đã biết

- **Từ vựng theo cấp CEFR (Từ vựng → Theo cấp độ):**
  - 8.648 từ A1–C2: cấp theo CEFR-J và Octanove, thứ tự theo độ thông dụng (NGSL).
  - **~95% có nghĩa tiếng Việt** từ Wiktionary; nghĩa thông dụng được chọn lọc thay cho nghĩa hiếm mà Wiktionary
    xếp đầu (ví dụ _want_ → "muốn", không phải "thiếu").
  - Câu ví dụ Anh–Việt của Tatoeba cho phần lớn từ A1–A2.
  - Bấm **Thêm 20 từ tiếp theo** để đưa vào kho ôn tập (bỏ qua từ đã có, không cộng XP ảo).
- **Tra từ có nghĩa cho hầu hết từ trong khóa học** (trước đây chỉ 206/1.264 mục có nghĩa).
- **Bài xếp lớp mới theo IRT** (mô hình chuẩn của các bài thi thích ứng):
  - Sau mỗi câu, app ước lượng lại trình độ và chọn câu cung cấp nhiều thông tin nhất ở đúng mức đó.
  - Mỗi kỹ năng dừng khi đủ chắc chắn (5–10 câu) thay vì cố định 6 câu.
  - Phần từ vựng có thêm câu hỏi "chọn nghĩa đúng" lấy từ danh sách CEFR.
- **Không phải học lại cái đã biết:**
  - Sau bài xếp lớp, các cấp thấp hơn trình độ của bạn hiện là "đã biết qua bài xếp lớp".
  - Mỗi unit có nút **Kiểm tra vượt bài**: 12 câu về từ vựng của chính unit và ngữ pháp cùng cấp; đạt 80% là cả
    unit được đánh dấu "đã vượt". Mỗi lần làm lại là bộ câu hỏi mới.
- Ghi công nguồn dữ liệu trong `THIRD_PARTY_NOTICES.md` và `docs/ENGLISH_DATA.md`.

| File                            | Kích thước       | SHA-256                                                            |
| ------------------------------- | ---------------- | ------------------------------------------------------------------ |
| `BT-English-Setup-1.8.0.exe`    | 141 610 087 byte | `c67ab15949cb94eb5b0c22558a42d27ab42b061e64fc9f93df9e6692d3434889` |
| `BT-English-Portable-1.8.0.exe` | 124 758 286 byte | `a7e9fc3ffd7a54f4ea0b418b5f655989f00dbcc2ca9ed701014c9194c8d83279` |

## [1.7.0] – 2026-12-02

### Mới: chế độ Lập trình (Java)

- **Công tắc Tiếng Anh | Lập trình** dưới logo. Mỗi chế độ có thanh menu, trang chủ và **cấp độ riêng**
  (XP lập trình không lẫn vào XP tiếng Anh). Chuỗi ngày học vẫn dùng chung: học code cũng giữ được chuỗi.
- **Giáo trình chuẩn từ Exercism** (github.com/exercism/java, giấy phép MIT), không phải bài tự soạn:
  - 24 bài theo 28 khái niệm Java, từ kiến thức cơ bản tới kế thừa, interface, Map/Set, ngày giờ.
  - **Toàn bộ bài học, nhiệm vụ và gợi ý đã dịch sang tiếng Việt**. Bấm "English" để xem bản gốc.
  - Bản đồ khóa học chia theo **tầng**: bài mở khi đã nắm các khái niệm nó cần.
- **Bài tập thật, chấm bằng test thật:**
  - Trình soạn code Monaco (lõi của VS Code), có tô màu cú pháp, gạch đỏ dòng lỗi, nhiều file một bài.
  - Bấm **Chạy kiểm tra** (hoặc Ctrl+Enter): app biên dịch và chạy bộ test JUnit của Exercism, rồi báo **đạt/chưa
    đạt theo từng nhiệm vụ**.
  - Lỗi biên dịch được giải thích bằng tiếng Việt; nút **Hỏi gia sư AI** chỉ ra chỗ sai mà không đưa lời giải.
  - Code đang làm được tự lưu; mở lại bài là thấy tiếp.
- **Xếp lớp thích ứng, không bắt học lại phần đã biết:**
  - Câu hỏi xếp dòng code lấy từ lời giải mẫu của giáo trình. Trả lời đúng một câu thì các khái niệm nền của nó
    cũng được tính là đã biết; chưa biết thì các khái niệm xây trên nó cũng chưa biết.
  - Người mới chỉ cần 2–3 câu; tối đa 12 câu. Bài đã biết được đánh dấu "đã biết sẵn" và có thể bỏ qua.
- **Chạy Java:** dùng JDK 17+ có sẵn trên máy, hoặc bấm **Cài Java** một lần (OpenJDK 21 của Adoptium, khoảng
  200 MB, kiểm tra SHA-256). Mỗi lần chạy có giới hạn thời gian và bộ nhớ, nên vòng lặp vô tận không làm treo app.
- Ghi công Exercism, Monaco, JUnit, AssertJ trong `THIRD_PARTY_NOTICES.md`.

| File                            | Kích thước       | SHA-256                                                            |
| ------------------------------- | ---------------- | ------------------------------------------------------------------ |
| `BT-English-Setup-1.7.0.exe`    | 141 271 439 byte | `a175685b00771a78021cf23128080715a09af0dde0e9a5256a586b2271c7a378` |
| `BT-English-Portable-1.7.0.exe` | 124 436 273 byte | `e58ca83f310d7ce118e81374969809953ec39c8102430f279287d5492a16a82a` |

## [1.6.1] – 2026-12-02

### Sửa lỗi đồng bộ khi đăng nhập trên máy thứ hai

- **Đăng nhập tài khoản trên máy khác giờ lấy đúng dữ liệu của tài khoản.**
  - Trước đây, máy đã dùng app từ trước khi đăng nhập (ví dụ máy ở nhà) có thể giữ hồ sơ, trình độ và từ vựng
    cũ của máy đó. Tệ hơn, nó còn đè dữ liệu cũ này lên tài khoản.
  - Nay ở lần đồng bộ đầu tiên, app tải dữ liệu tài khoản về trước và dữ liệu tài khoản được ưu tiên.
  - Sau đó app chỉ đẩy lên những gì tài khoản chưa có, như từ chỉ lưu ở máy này. Lịch sử học của các máy được
    gộp lại.
  - Nếu lần đồng bộ đầu bị mất mạng giữa chừng thì lần sau vẫn ưu tiên dữ liệu tài khoản.
  - Hồ sơ trống của một bản cài mới không bao giờ đè lên hồ sơ thật.
- **Màn hình cập nhật ngay sau khi đồng bộ.**
  - Trước đây dữ liệu đã tải về nhưng tên, trình độ, XP vẫn hiện như cũ cho tới khi mở lại app.
  - Nay sau khi đăng nhập, cả trang đang mở được tải lại.
  - Đồng bộ ngầm định kỳ chỉ làm mới hồ sơ và tiến độ, không làm mất bài đang làm dở.
- **Phát hành:** `npm run release` tạo bản nháp, tải đủ 4 file rồi mới công khai, tự thử lại khi lỗi mạng. Có
  thêm `--skip-build` để chỉ tải lên mà không build lại.

| File                            | Kích thước       | SHA-256                                                            |
| ------------------------------- | ---------------- | ------------------------------------------------------------------ |
| `BT-English-Setup-1.6.1.exe`    | 133 248 342 byte | `7f0314a80615c6aaf3c358bafcf9c787d57ad17094a54206ffc741a8a9c450ce` |
| `BT-English-Portable-1.6.1.exe` | 116 541 926 byte | `864d4ae773273ba683e0e6a4f5868aeb436e0cf615730d31be848e122ab0f5cb` |

## [1.6.0] – 2026-12-01

### Tự cập nhật – không cần gỡ ra cài lại

- **Có bản mới là có nút "Cập nhật ngay":**
  - App kiểm tra bản mới sau khi mở khoảng 15 giây, rồi 6 tiếng một lần.
  - Bản mới được tải ngầm, và chỉ tải phần thay đổi.
  - Bấm nút là app lưu dữ liệu, cài đè và tự mở lại.
  - Không bấm thì bản mới tự cài khi bạn thoát app.
- **Cài đặt → Cập nhật & giới thiệu:**
  - Xem phiên bản hiện tại, nút "Kiểm tra cập nhật", "Xem thay đổi".
  - Công tắc "Tự động cập nhật". Khi tắt, app không tự kiểm tra; bấm "Kiểm tra cập nhật" để xem bản mới.
- **An toàn:**
  - Bản tải về được kiểm tra mã SHA-512 trước khi cài.
  - Dữ liệu học, key và bản sao lưu được giữ nguyên.
- **Bản Portable:** không tự cập nhật (giới hạn của bộ cập nhật), có nút tải bản Setup.
- **Lưu ý:** bản 1.6.0 cần cài tay một lần đè lên bản cũ. Từ đây về sau app tự cập nhật.
- **Kiểm thử:**
  - 662 test Vitest và 57 test Playwright đạt.
  - Đã chạy thử bản đóng gói: app kiểm tra cập nhật sau 15 giây. Repo bản phát hành chưa có nên app báo "chưa có bản phát hành", không lỗi gì khác.
- **Tải phần thay đổi:** từ 1.5.1 lên 1.6.0, bộ cài thay đổi 12,4 MB trên 133 MB.

  | File                            | Kích thước       | SHA-256                                                            |
  | ------------------------------- | ---------------- | ------------------------------------------------------------------ |
  | `BT-English-Setup-1.6.0.exe`    | 133 247 605 byte | `e071510da7b3a868916fbe4d005a0e6da21766c52cbb5e7f17f6eac969abd103` |
  | `BT-English-Portable-1.6.0.exe` | 116 540 360 byte | `a918f8bb9464dd2c8d30fe7ebc6f03bdeebeea4736cf6440c55b863c3ea4824a` |

## [1.5.1] – 2026-11-09

### Sửa lỗi "AI trả lời sai định dạng"

- **Gemini 2.5 Flash:**
  - Tắt chế độ "suy nghĩ" (thinking), vì phần suy nghĩ ăn hết giới hạn độ dài câu trả lời.
  - Trước đây các câu trả lời ngắn (quiz, từ của ngày, nhắc học) bị rỗng hoặc cắt giữa JSON.
  - Bản Pro được cộng thêm giới hạn riêng cho phần suy nghĩ.
  - JSON bị cắt ở giới hạn token được nhận ra và hỏi lại AI một lần.
- **AI Coach:**
  - "Giờ học tốt nhất" trả về dạng `{giờ, lý do}` hoặc quá dài không còn làm hỏng cả báo cáo.
  - App tự gộp thành một dòng và tự cắt cho vừa.
- **Server Supabase:** đã deploy cùng bản sửa (bot `@botcheck_english_bot`).
- **Thêm:** script `supabase/setup-bot.sh` thiết lập bot server trong một lần chạy.
- **Kiểm thử:** 646 test Vitest đạt.
- **Bản phát hành:** đã chạy thử bản đóng gói (cửa sổ "B&T English", phiên bản 1.5.1, log không lỗi).

  | File                            | Kích thước       | SHA-256                                                            |
  | ------------------------------- | ---------------- | ------------------------------------------------------------------ |
  | `BT-English-Setup-1.5.1.exe`    | 133 201 088 byte | `b8a2c74b12c7d20bd5d263e9d77e72cce8dd34291226e2ddeacd0351746553c5` |
  | `BT-English-Portable-1.5.1.exe` | 116 343 371 byte | `2763c5214281d7ec2374c8e37ae9821d5cba5603c5ef5847a034f5ffd17bc832` |

## [1.5.0] – 2026-11-06

### Đổi tên thành B&T English

- **Tên mới:** "B&T English" ở cửa sổ, khay hệ thống, thông báo, bộ cài, lối tắt, bot Telegram, app điện thoại (PWA) và các prompt AI.
- **Logo mới (tự vẽ):**
  - Hai chữ B và T dùng chung một nét ngang, bên dưới là một nét bút gạch chân.
  - Màu xanh Windows 11 `#005FB8`, không gradient.
  - Nguồn: `build/logo.svg`. Bộ icon (`.ico`, PNG, PWA) được tạo lại từ file này.
- **Tên file:**
  - Không còn dấu "&": `BTEnglish.exe`, `BT-English-Setup-x.y.z.exe`, `BT-English-Portable-x.y.z.exe`.
  - Tin nhắn Telegram dạng HTML dùng `B&amp;T` để tránh lỗi phân tích.
- **Giữ tương thích:**
  - `appId` không đổi, nên cài đè lên bản cũ như một bản cập nhật.
  - Thư mục dữ liệu vẫn là `%APPDATA%\Lingua Quest`, nên không mất tiến độ học.
  - Tên file sao lưu, xuất dữ liệu và bucket cloud giữ nguyên định dạng cũ.
- **Server Supabase:** mã bot đã đổi tên, nhưng cần deploy lại Edge Functions thì bot trên server mới hiện tên mới.
- **Kiểm thử:**
  - 644 test Vitest và 56 test Playwright đều đạt.
  - Đã chạy thử bản đóng gói: cửa sổ "B&T English", phiên bản 1.5.0, log không có lỗi.
- **Bản phát hành:**

  | File                            | Kích thước       | SHA-256                                                            |
  | ------------------------------- | ---------------- | ------------------------------------------------------------------ |
  | `BT-English-Setup-1.5.0.exe`    | 133 199 754 byte | `26f62e36597d1b760a4df43018f7a4bbb19b0c48d97ccf7f2fa5426f46abaf21` |
  | `BT-English-Portable-1.5.0.exe` | 116 340 568 byte | `17341c81b3b688bff51c33d406238c6be67d2e085610e66c96c804b6b93a8eef` |

## [1.4.0] – 2026-11-06

### Đề không còn "tĩnh"

- **Kiểm tra đầu vào:**
  - Mỗi lần làm lại là một đề khác: câu hỏi được rút ngẫu nhiên trong ngân hàng (gấp đôi, 192 câu), đáp án xáo trộn, đề viết / nói chọn ngẫu nhiên trong 6 đề mỗi loại.
  - Tiếp tục bài đang làm dở vẫn giữ nguyên câu và thứ tự.
- **Ngữ pháp:** mỗi lượt (kể cả "Làm lại") xáo trộn thứ tự bài tập và đáp án.
- **Đọc, Nghe, Phim:**
  - Xáo trộn thứ tự câu hỏi và đáp án mỗi lần làm.
  - Lựa chọn hội thoại trong phim không còn luôn để câu hay nhất ở vị trí 1.
- **Phát âm:** thứ tự từ trong bài luyện và bài kiểm tra thay đổi mỗi lần.
- **Giữ nguyên thứ tự có chủ đích:** True / False / Not Given, "All of the above", thứ tự lời thoại khi chép chính tả, hàng đợi ôn thẻ SRS.

### Chống "phá app" trước khi phát hành công khai

Đợt kiểm thử lạm dụng: sửa 39 lỗi (B18–B56), chi tiết trong `docs/QA_ABUSE_REPORT.md` và `docs/BUGS.md`.

- **Dữ liệu và IPC:**
  - Fuzz 168 kênh IPC (hơn 20 000 lần gọi).
  - DB hỏng hoặc 0 byte tự mở bản `.bak` hoặc tạo DB mới, có thông báo; không còn ghi đè bản `.bak` tốt.
  - Khôi phục sao lưu không còn bị ghi đè trước khi khởi động lại.
  - Bấm đúp không còn nhân đôi bản ghi hay XP.
  - Đồng hồ lùi không làm kẹt thẻ ôn.
  - Nhập từ vựng nhanh hơn khoảng 25 lần và không còn cộng XP.
  - CSV xuất ra an toàn với Excel.
  - Lỗi luôn bằng tiếng Việt, không lộ đường dẫn hay key.
- **Giao diện:**
  - Monkey test ngẫu nhiên khoảng 14 000 thao tác, cộng 28 kịch bản phá có chủ đích.
  - Esc chỉ đóng hộp thoại trên cùng.
  - Kết quả về trễ không còn kéo người học về trang cũ.
  - Mọi nút khoá khi đang chờ.
  - Ô nhập có bộ đếm và giới hạn theo contract.
  - Từ rất dài không làm vỡ bố cục; phóng to 200 % vẫn dùng được.
  - Chúc mừng hàng loạt có "Bỏ qua tất cả".
  - Micro bị từ chối báo lỗi rõ ràng.
- **Bền hơn với dữ liệu lạ:**
  - Thời lượng vượt giới hạn (trang để mở qua đêm) được kẹp thay vì làm mất kết quả bài.
  - Câu tìm kiếm quá dài bị cắt thay vì báo lỗi.
  - Nút sao chép dùng được Clipboard API.
- **Kiểm thử:** 644 test Vitest và 56 test Playwright.
- **Bản phát hành:** đã chạy thử bản đóng gói (khởi động, tạo dữ liệu mới, không lỗi trong log).

  | File                              | Kích thước       | SHA-256                                                            |
  | --------------------------------- | ---------------- | ------------------------------------------------------------------ |
  | `Lingua-Quest-Setup-1.4.0.exe`    | 133 418 550 byte | `afd47547b9486b28383d92718c2075dc3f7bf31096c1a06214062d43fee4e224` |
  | `Lingua-Quest-Portable-1.4.0.exe` | 116 622 186 byte | `afccb86531796550b70eb28133ecef805738f15e730a77330115452a55e57a04` |

## [1.3.0] – 2026-11-06

### Bảo vệ mã nguồn

- **Tiến trình chính:**
  - Biên dịch sang V8 bytecode (`out/main/index.jsc`), không còn mã JavaScript đọc được.
  - Tên hàm và class bị loại bỏ.
- **Preload và giao diện:** nén (minify), không kèm source map.
- **Electron Fuses:**
  - Tắt `ELECTRON_RUN_AS_NODE`, `NODE_OPTIONS` và `--inspect`.
  - Chỉ nạp code từ `app.asar`, có kiểm tra toàn vẹn ASAR.
  - Mã hóa cookie.
- **Bản phát hành:**
  - Từ chối các cờ gỡ lỗi (`--inspect`, `--remote-debugging-port`…).
  - Không còn cách bật DevTools.
  - Bỏ qua chế độ kiểm thử `LQ_E2E`.
- **Installer:** có trang Thỏa thuận cấp phép người dùng (EULA) song ngữ, cấm dịch ngược và phân phối lại.
- **Đã kiểm chứng trên bản đóng gói:**
  - Bản gốc chạy bình thường.
  - Gói bị sửa mục lục hoặc bị đóng gói lại với code đã chỉnh đều bị từ chối khởi động.
- **Giới hạn còn lại:** các chuỗi văn bản (gồm prompt AI) vẫn nằm trong bytecode dưới dạng UTF-16, công cụ chuyên dụng vẫn trích ra được. Muốn giấu hoàn toàn phải chuyển prompt lên server.
- **Hệ quả cho kiểm thử:** Playwright không gắn được vào bản phát hành (fuse `--inspect`). E2E chạy trên bản build từ cùng mã nguồn (`out/`, cũng là bytecode); bản đóng gói được kiểm bằng phép chạy thử và phép thử chống sửa đổi.
- **Bản phát hành:**

  | File                              | Kích thước       | SHA-256                                                            |
  | --------------------------------- | ---------------- | ------------------------------------------------------------------ |
  | `Lingua-Quest-Setup-1.3.0.exe`    | 133 392 419 byte | `345bb11b8920a5ffd0e2547d9e83d668ea3a5f3cc50ffc4d1a4acfdc034bcbb9` |
  | `Lingua-Quest-Portable-1.3.0.exe` | 116 597 845 byte | `d222d55db96b9a09b94c07073c949ca29079d9244e1921463c897f32a396d7cd` |

### Sửa lỗi

- App giải thích rõ lỗi gửi email mã đăng nhập từ Supabase (SMTP, mẫu email).
- Test nhiệm vụ "nói" phụ thuộc ngày chạy (B17).

## [1.2.0] – 2026-11-05

### Sửa lỗi

- **Âm thanh bị phát chồng khi bấm nhiều lần:** trình phát mới theo "thế hệ"; mỗi lệnh phát mới hủy mọi lệnh cũ, kể cả bản đang tải (B14).
- **Âm thanh phát chậm (B15):**
  - Ưu tiên giọng Windows offline.
  - Lưu giọng AI trên đĩa (tối đa 150 MB).
  - Tải trước câu kế tiếp và chia câu dài.
- **Nhãn trạng thái và ô (B16):**
  - Màu nhãn CEFR theo chủ đề sáng/tối.
  - Tiêu đề viết chữ thường kiểu Fluent.
  - Nút tắt màu xám trung tính.
  - Ô chọn có mũi tên riêng.

### Thêm mới – Lingua Quest Online (tùy chọn)

- **GĐ1 – Tài khoản:**
  - Đăng nhập bằng mã email; phiên đăng nhập mã hóa DPAPI.
  - Sao lưu, khôi phục cloud; tự sao lưu hằng ngày.
  - Xóa toàn bộ dữ liệu cloud.
- **GĐ2 – Server:**
  - Bot Telegram chạy trên Supabase, vẫn hoạt động khi máy tắt.
  - Lịch gửi brief, nhắc học và báo cáo theo múi giờ.
  - Function gia sư cho điện thoại.
  - App có công tắc "Bot chạy trên máy này / trên server".
- **GĐ3 – Đồng bộ nhiều máy:**
  - Ghi nhận thay đổi bằng trigger, push/pull theo `seq`.
  - Bản sửa sau cùng được giữ; log chỉ được ghi thêm nên không trùng; thống kê được tính lại.
- **GĐ4 – App điện thoại (PWA, thư mục `web/`):** Hôm nay, ôn thẻ FSRS (ôn được cả khi offline), thống kê, báo cáo AI, gia sư.
- **Tài liệu:**
  - `docs/ONLINE_PLAN.md`: thiết kế và hợp đồng dữ liệu đồng bộ.
  - `supabase/README.md`: hướng dẫn triển khai.
  - `web/README.md`.
- **Kiểm thử:** 522/522 Vitest, 23/23 E2E trên bản đóng gói.
- **Bản phát hành:**

  | File                              | Kích thước       | SHA-256                                                            |
  | --------------------------------- | ---------------- | ------------------------------------------------------------------ |
  | `Lingua-Quest-Setup-1.2.0.exe`    | 133 185 588 byte | `4bac32b1c6961f2dcfb9bff9be231ddbf32e3efce2dcc712763246beb50d1054` |
  | `Lingua-Quest-Portable-1.2.0.exe` | 116 326 481 byte | `cd72f3278e6c08acd3097f9990c423118991320c9ce5dd0271182e314dbfb882` |

## [1.1.0] – 2026-11-05

### Thay đổi

- **Giao diện Windows 11 (Fluent):**
  - Màu phẳng, nền Mica, lớp nội dung giống app Settings.
  - Sidebar kiểu NavigationView, accent xanh Windows, bo góc 4–8 px.
  - Bỏ toàn bộ gradient, quầng sáng và hiệu ứng kính mờ.
- **Font:**
  - Dùng font hệ thống Segoe UI Variable thay cho font web.
  - IPA cũng dùng Segoe để không bị lẫn font.
  - Có kiểm tra tự động `scripts/check_text.py` và E2E `fonts.spec.ts`.

### Thêm mới

- **Huấn luyện AI:**
  - Ghi lại thói quen học: phiên học, thời gian thực sự học, giờ và ngày hay học, nhịp độ, hiệu quả nhắc nhở.
  - Thống kê theo ngày, tuần, tháng.
  - AI phân tích và đưa lời khuyên, kế hoạch "Áp dụng" vào lịch học, mục hỏi đáp về thói quen.
- **Lịch thông báo:** brief buổi sáng, nhắc buổi tối, báo cáo ngày/tuần/tháng; gửi qua thông báo Windows và Telegram, có gửi bù khi máy tắt.
- **Bot Telegram trong app:**
  - Gia sư AI hiểu văn bản, ảnh và giọng nói.
  - Lệnh: `/today`, `/review` (ôn thẻ bằng nút bấm), `/word`, `/quiz`, `/anh`, `/report`, `/advice`, `/habits`, `/plan`, `/reset`, `/help`.
  - Liên kết tài khoản bằng mã ghép đôi.
- **Chạy nền:** biểu tượng ở khay hệ thống, tùy chọn khởi động cùng Windows.
- **Bản phát hành 1.1.0:**

  | File                              | Kích thước       | SHA-256                                                            |
  | --------------------------------- | ---------------- | ------------------------------------------------------------------ |
  | `Lingua-Quest-Setup-1.1.0.exe`    | 133 163 493 byte | `47f74093b906c47a947711ccbf9aaebbf3bd0ce1819dcd8eb18daecb77556217` |
  | `Lingua-Quest-Portable-1.1.0.exe` | 116 313 653 byte | `8b671d3d22594c67981f296c0ef309c156e8b5f18305a4f9fc27735bce3cc7d7` |

- **Kiểm thử:** 366/366 test Vitest, 23/23 E2E trên bản đóng gói (gồm 3 test font).
- **Chuyển từ bot cũ:** tự nhập token, chat_id và key Gemini (mã hóa DPAPI), rồi xóa file cấu hình dạng chữ thường. Bot Python cũ và 2 tác vụ Windows của nó đã được gỡ.

## [1.0.0] – 2026-11-05

### Thêm mới

- **Platform Kernel:**
  - SQLite (sql.js) với migration v1–v3 và migration theo module; ghi atomic, có `.bak` và tự khôi phục khi file hỏng.
  - AI Gateway cho Gemini, OpenAI và Mock, gồm Prompt Library có version và schema zod, ràng buộc ngôn ngữ theo CEFR, tự sửa JSON 1 vòng, kiểm tra lộ đáp án.
  - Key store mã hóa bằng DPAPI.
  - Learner (hồ sơ, CEFR, bộ nhớ lỗi), Progress (XP, quest, achievement, streak có ngày nghỉ), Vocab Hub dùng ts-fsrs, tìm kiếm không dấu, sao lưu/khôi phục, nhập/xuất CSV/JSON, nhật ký tự che key.
- **10 module:**
  - Journey: onboarding, đánh giá thích ứng, roadmap 12 tuần, giáo trình A1→C2, kế hoạch ngày, dashboard.
  - Listening Lab: nghe 3 tầng, chép chính tả, AI tạo bài.
  - Speaking Studio: shadowing, đóng vai, IELTS, Pronunciation Path.
  - Reading Adventure: tra từ, highlight, WPM, quiz, AI tạo bài.
  - Writing Workshop: AI chấm, diff, vòng tự sửa.
  - Grammar Kingdom.
  - Cinema Mode: 7 phim, 80 cảnh, AI viết phim.
  - Từ vựng: ôn FSRS, luyện tập, từ điển.
  - AI Tutor 7 chế độ.
  - Phiêu lưu và Thống kê: bản đồ 7 vùng, biểu đồ SVG.
- **Shell:**
  - Giao diện tối/sáng, 5 màu nhấn mở khóa theo level, song ngữ Anh/Việt.
  - Ctrl+K, phím tắt F1, toast, hiệu ứng nhận thưởng, nhắc học bằng thông báo Windows.
- **Content pack:** khung giáo trình Sprigo (MIT) và dữ liệu phát âm Cadence (MIT), kèm `THIRD_PARTY_NOTICES.md`.
- **Kiểm thử và đóng gói:**
  - Bộ test Vitest (unit, renderer, integration) và Playwright E2E chạy trên Electron thật.
  - Cấu hình electron-builder: NSIS và portable.

### Sửa lỗi

- Xem `docs/BUGS.md` (B1–B12).

### Bản phát hành

| File                              | Kích thước       | SHA-256                                                            |
| --------------------------------- | ---------------- | ------------------------------------------------------------------ |
| `Lingua-Quest-Setup-1.0.0.exe`    | 133 274 042 byte | `49e94c98d9ad1e9997a68f51887c7a5ff84f14dd3ecc0a36c43c71c6b651e333` |
| `Lingua-Quest-Portable-1.0.0.exe` | 116 419 559 byte | `6492f7c9a590dca56bc97d134cf077b28c51598610c526d4a40af299e445ab09` |

Bản build chưa được ký số (không có chứng chỉ code signing), nên Windows SmartScreen có thể cảnh báo khi chạy lần đầu.

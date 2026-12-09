# Kế hoạch nâng cấp UX/UI – B&T English

> Bản 2 · 09/12/2026 · Áp dụng cho bản máy tính 1.45.5 và bản điện thoại 1.5.7.
> Bản 2 đã áp các quyết định trong [REVIEW-TODO.md](REVIEW-TODO.md) (đợt duyệt độc lập 08/12/2026). Chưa có dòng code sản phẩm nào bị đổi.
> Đi kèm: [PROMPT.md](PROMPT.md) (prompt để giao từng giai đoạn), [findings.json](findings.json) (269 phát hiện, có bằng chứng và đề xuất sửa), [harness/](harness/) (script chụp và đo của đợt rà soát).
> Ảnh bằng chứng của đợt rà soát nằm ở `%LOCALAPPDATA%\bt-ui-baseline\audit-2026-12-08\` (cách đối chiếu tên ở mục 2.1).

## 0. Tóm tắt

**Cách lập kế hoạch.**
- Chụp toàn bộ app ở giao diện tối và sáng, nhiều cỡ cửa sổ, cả lúc trống lẫn lúc có dữ liệu:
  - 81 màn máy tính: 73 trang, kể cả 5 trong 8 bước onboarding, và 8 trạng thái phủ hoặc đặc biệt (bảng lệnh Ctrl+K, bảng phím tắt, menu chế độ, cửa sổ hẹp 880px);
  - 73 màn điện thoại: 72 trang và bảng chọn chế độ.
- 13 người rà soát độc lập (7 cho máy tính, 6 cho điện thoại), mỗi người một mảng. Họ xem ảnh thật và đọc mã nguồn.
- Đo bằng script: cỡ chữ đang hiển thị, vùng chạm, tràn ngang, tương phản của token theo công thức WCAG, và đếm các mẫu tự dựng trong mã.
- Kết quả là 269 phát hiện: 2 P0 (chặn việc học), 93 P1 (khó chịu hằng ngày), 149 P2 (chưa chỉn chu), 25 P3 (nhỏ).

**Kết luận chính.**
1. **Nền móng tốt, giữ nguyên ngôn ngữ thiết kế.** Token Fluent 2 phẳng, giao diện sáng làm thật, mỗi chế độ có bản sắc riêng trên máy tính, bàn phím được chăm. Không cần làm lại giao diện từ đầu.
2. **Cảm giác "lệch" có nguyên nhân cụ thể.** Không có thang chữ (máy tính hiện 20 cỡ chữ khác nhau). Thư viện component thiếu nhiều mẫu nên module tự dựng: 140 nút và 118 thẻ trên máy tính, 193 nút trên điện thoại. `Card` bỏ qua class ghi đè trên **cả hai nền tảng**: máy tính 48 chỗ; điện thoại 38 chỗ `p-0`, 28 chỗ `p-3` và 23 chỗ màu. Hậu quả: danh sách thụt lề gấp đôi, thẻ mất viền đỏ hay màu nhấn. Sửa một lần ở token và component sẽ chữa được nhiều màn cùng lúc.
3. **Mở app chưa biết ngay học gì.** Trang đầu của cả ba chế độ có 2–3 nút chính tranh nhau. Thư viện kỹ năng lấy "Tạo bằng AI" làm nút nổi nhất. Kết quả thi đặt báo cáo AI lên trước việc xem lại câu sai.
4. **Chữ nhỏ và tương phản kém.**
   - Chữ dưới 12px: 548 phần tử chữ trên máy tính; 1.452 phần tử, tức 21%, trên điện thoại.
   - Chữ phụ ở giao diện sáng chỉ đạt 2,9–3,5:1.
   - Biểu đồ đề IELTS Writing Task 1 có chữ 6–7px (P0).
5. **Điện thoại chưa hợp dùng một tay.** 16% vùng chạm dưới 44px. Thanh nút đáy lơ lửng cách thanh tab khoảng 32px. Màn thi vẫn giữ đủ header.
6. **Khung app chưa theo kịp số tính năng.**
   - Thanh bên Tiếng Anh 15 mục, bị cắt ở 1280×800.
   - Tìm kiếm Ctrl+K chỉ hiểu tiếng Anh.
   - Một tính năng mang nhiều tên giữa hai nền tảng.
   - Trạng thái đồng bộ nói mỗi nơi một kiểu.

**Lộ trình 7 giai đoạn.** Mỗi giai đoạn kết thúc bằng bản phát hành, trừ GĐ0. GĐ1, GĐ2 và GĐ3 chia thành các phần nhỏ; mỗi phần là một lần phát hành bắt buộc (bảng ngay dưới).

| GĐ | Tên | Bạn sẽ thấy gì | Phát hiện | Khối lượng | Phần phát hành |
| --- | --- | --- | --- | --- | --- |
| 0 | Lưới an toàn và thước đo | Chưa thấy gì; có công cụ chụp, đo và test điện thoại bằng một lệnh, ảnh "trước" làm mốc | 0 | Vừa | Không phát hành |
| 1 | Nền móng: màu, chữ, bố cục, component | Mọi màn dễ đọc hơn, thẳng hàng hơn; nút trên điện thoại to hơn, thanh đáy sát thanh tab; biểu đồ IELTS đọc được | 82 | Lớn | 1a, 1b, 1c |
| 2 | ISTQB trọn vòng | Trang chủ ISTQB mở bằng một việc chính, ngày thi và mục tiêu ngày thấy ngay; thi ở chế độ tập trung; kết quả dẫn thẳng tới câu sai; thanh bên ISTQB trên máy tính chia nhóm Học · Luyện · Tiến độ (bảng ở 2.7) | 43 | Lớn | 2a, 2b |
| 3 | Khung app: điều hướng, tên gọi, trạng thái | Thanh bên vừa màn hình; tìm kiếm hiểu từng chế độ; một tên cho một tính năng; báo đồng bộ rõ ràng; thanh tab điện thoại theo Q3 | 50 | Lớn | 3a, 3b |
| 4 | Tiếng Anh: vòng học hằng ngày | Bài giáo trình có việc để làm; trang Hôm nay và các thư viện mở ra là học được ngay | 55 | Lớn | 4 |
| 5 | Lập trình và IELTS | Luyện OCP giống màn thi ISTQB; bài OCP có mục lục; IELTS làm bài toàn màn hình | 36 | Lớn | 5 |
| 6 | Hoàn thiện và nghiệm thu | Quét nốt phần còn lại ở 320px, 1024px, giao diện sáng, giao diện tiếng Anh; đối chiếu đủ chỉ tiêu | 3 | Vừa | 6 |

| Phần | Thứ tự việc |
| --- | --- |
| GĐ1a | 1.1 (kèm token bo góc) → 1.2 (kèm nút không gãy dòng, cỡ nút điện thoại) → 1.8 → 1.3 |
| GĐ1b | 1.6 → 1.7 |
| GĐ1c | 1.4 → 1.5 → 1.9 |
| GĐ2a | 2.1 → 2.8 → 2.4 → 2.5 → 2.6 |
| GĐ2b | 2.2 → 2.3 → 2.7 → 2.9 |
| GĐ3a | 3.1 → 3.2 → 3.6 |
| GĐ3b | 3.3 → 3.5 → 3.4 → 3.7 → 3.8 |

**Năm quyết định cần bạn chốt.** Nếu bạn không trả lời, các giai đoạn làm theo đề xuất.

| # | Câu hỏi | Đề xuất |
| --- | --- | --- |
| Q1 | Làm ISTQB ngay sau nền móng (GĐ2), trước khung app? | **Có.** ISTQB không thể làm trước GĐ0 và GĐ1: GĐ0 dựng công cụ chụp và đo, GĐ1 dựng token và component mà màn ISTQB dùng. Vì vậy ISTQB là giai đoạn thứ ba, ngay sau nền móng, và là phần làm sớm nhất có thể. GĐ2 cũng dựng chế độ tập trung và khối "Việc tiếp theo" để các chế độ khác dùng lại. |
| Q2 | Thanh bên Tiếng Anh trên máy tính gom từ 15 xuống 12 mục? | **Có.** Gộp "Khóa video" vào Hành trình (thành một tab). Gộp Thống kê, Phiêu lưu và Huấn luyện AI thành mục "Tiến độ" có 3 tab. Nhãn dùng tên ngắn (Nghe, Nói, Đọc, Viết, Ngữ pháp), tên cũ ("Phòng nghe", "Vương quốc ngữ pháp") làm phụ đề trang. Đường dẫn cũ vẫn mở đúng trang. |
| Q3 | Cùng một khung trang đầu và thanh tab cho ba chế độ? | **Có**, nhưng giữ vị trí quen thuộc (nguyên tắc 10). Trang đầu của mỗi chế độ tên "Hôm nay" trên cả hai nền tảng; tab 1 luôn là "Hôm nay", tab 5 luôn là "Tiến độ". Từng chế độ, hiện tại → đề xuất, ở bảng ngay dưới. |
| Q4 | Tên chung cho các tính năng đang có nhiều tên? | **"Truyện tương tác"** cho Rạp phim (máy tính) và Truyện tương tác/Phim ngắn (điện thoại). **"Huấn luyện AI"** cho AI Coach/Thói quen học, với các trang con Thói quen học, Báo cáo, Lịch nhắc. Chính tả **"khóa, xóa, hóa, tùy"** như bản máy tính đang dùng. Toàn bộ bảng tên ở bảng 4.7 (tên gọi). |
| Q5 | Bạn thi ISTQB CTFL ngày nào? | **Mặc định:** đọc ngày thi đã lưu trong app (máy tính: ô "Ngày thi" ở trang chủ ISTQB; điện thoại: "Ngày dự kiến thi ISTQB CTFL"), chỉ đọc, không sửa. Trong 7 ngày trước ngày thi, không phát hành thay đổi nào ở màn thi hay điều hướng ISTQB; các phần khác vẫn phát hành bình thường. Chưa lưu ngày thi thì không có khoảng chặn này. |

**Q3, hiện tại → đề xuất.** Đường dẫn giữ nguyên; chỉ đổi nhãn và chỗ đặt.

| Nơi | Hiện tại | Đề xuất |
| --- | --- | --- |
| Điện thoại · Tiếng Anh | Hôm nay · Học · Ôn thẻ · Gia sư · Thống kê | Hôm nay · Học · Ôn thẻ · Gia sư · Tiến độ (nội dung Thống kê chi tiết, việc 3.6) |
| Điện thoại · ISTQB | Tổng quan · Luyện thi · Bài học · Thuật ngữ · Lịch sử | Hôm nay · Luyện thi · Bài học · Thuật ngữ · Tiến độ<br>• "Tổng quan" đổi thành "Hôm nay".<br>• "Lịch sử" đổi thành "Tiến độ", có tab con Lịch sử / Phân tích / Báo cáo.<br>• Gia sư mở từ câu hỏi và bài học; Ngân hàng câu hỏi nằm dưới Luyện thi. |
| Điện thoại · Lập trình | Tổng quan · Khoá Java · Bài học · Luyện tập · Lịch sử | Hôm nay · Khóa Java · Bài OCP · Luyện tập · Tiến độ |
| Máy tính · Tiếng Anh | Thanh bên 15 mục | 12 mục theo Q2 |
| Máy tính · ISTQB | Thi thử · Bài học · Thuật ngữ · Gia sư · Ngân hàng câu hỏi; nhóm tiến độ: Phân tích · Lịch sử · Báo cáo | Hôm nay; nhóm Học: Bài học · Thuật ngữ · Gia sư; nhóm Luyện: Ngân hàng câu hỏi; nhóm Tiến độ: Lịch sử · Phân tích · Báo cáo (bảng ở việc 2.7) |
| Máy tính · Lập trình | Lộ trình Java · Xếp lớp · Chứng chỉ OCP | Hôm nay · Chứng chỉ OCP; "Xếp lớp" thành nút trong Hôm nay (việc 3.2) |

## 1. Mục tiêu và chỉ tiêu đo được

Mục tiêu viết theo trải nghiệm của chính người dùng:

1. **Biết ngay việc cần làm.** Mở app ở bất kỳ chế độ nào, một lần bấm là bắt đầu được việc quan trọng nhất của hôm nay, không phải cuộn hay tìm.
2. **Nhìn là thấy chỉn chu.** Các khối thẳng hàng, nhịp khoảng cách đều, cùng một việc luôn trông và hoạt động giống nhau ở mọi màn hình.
3. **Đọc thoải mái.** Không còn chữ li ti. Chữ phụ vẫn đọc rõ ở giao diện sáng. Bài đọc và câu hỏi thi có cỡ chữ và độ rộng dòng dễ đọc.
4. **Học trọn một vòng.** Làm bài xong luôn biết mình sai ở đâu và nên làm gì tiếp, không có ngõ cụt.
5. **Điện thoại dùng một tay.** Nút chính nằm trong tầm ngón cái, vùng bấm đủ lớn, luôn biết mình đang ở đâu và quay lại thế nào.
6. **Một ngôn ngữ thiết kế cho hai nền tảng.** Cùng tên gọi, cùng màu của từng chế độ, cùng mẫu thành phần.

| Chỉ tiêu | Hiện tại (mốc GĐ0, 09/12/2026) | Mục tiêu (cuối GĐ6) | Đo bằng |
| --- | --- | --- | --- |
| Trang đầu của chế độ có đúng một nút chính trong màn đầu | 1/6. Máy tính 0/3 ở 1024×680: Tiếng Anh 2 nút chính, ISTQB 3, Lập trình 4. Điện thoại 1/3: Tiếng Anh đạt, ISTQB 2 nút, Lập trình 0 nút | 6/6 ở 1024×680, 390×844 và 320×568 | `layoutProbe` (số nút chính và vị trí nút chính đầu tiên) + kiểm tay |
| Thư viện kỹ năng: thẻ bài đầu tiên nằm trong màn đầu | Probe báo 16/16 mỗi nền tảng nhưng đang lấy ô số liệu làm "thẻ đầu". Kiểm tay: Từ vựng 1024×680 danh sách nằm dưới mép; Đọc trên điện thoại: thẻ gợi ý ở y≈345, bài đầu của danh sách ở y≈708/844 | Mọi thư viện, ở 1024×680 và 390×844 | `layoutProbe` (vị trí thẻ đầu tiên) + kiểm tay |
| Màn làm bài ở chế độ tập trung | Máy tính: 0, khung app chiếm 24% (1280×800), 30% (1024×680), 15% (880×680) ở mọi màn làm bài. Điện thoại: chỉ ẩn thanh tab, header vẫn đầy đủ (khung 7% ở 390×844, 10% ở 320×568; OCP và bài Java 14%/20%) | ISTQB, IELTS, OCP trên cả hai nền tảng; bài tập Java trên máy tính (điện thoại không chạy được Java) | `layoutProbe` (tỉ lệ khung app so với vùng làm bài) + kiểm tay |
| Thanh bên Tiếng Anh vừa cửa sổ 1024×680 | Không: thanh bên phải cuộn ở 100/100 màn Tiếng Anh 1024×680 | Có, không cần cuộn | `layoutProbe` (thanh bên có tràn không) |
| Chữ phụ đạt tương phản 4,5:1 | 44/195 cặp chưa đạt: chữ 12/60, huy hiệu 15/48, chữ trên nền nhấn nhạt 8/40, theme trình đọc 9/27 (chữ trên màu nhấn 0/20) | Mọi cặp trong danh sách ở mục 4.1 ≥ 4,5, ở cả hai giao diện, hai nền tảng, ba màu chế độ | `ui_contrast.py` |
| Viền của control đạt 3:1 | 12/12 cặp chưa đạt, 1,20–1,24 | ≥ 3:1 cho ô nhập, checkbox, radio, công tắc, segmented | `ui_contrast.py` |
| Chữ nhỏ hơn 12px đang hiển thị | Máy tính: 2.790 phần tử trên 216/232 ảnh (tối 1280×800 và 1024×680). Điện thoại: 2.579 phần tử trên 135/138 ảnh (tối 390×844), chưa tính 510 nhãn thanh tab được phép. Đo theo cách mới (cả `document.body`, cỡ SVG thật, trạng thái đã đồng bộ) | 0. Ngoại lệ duy nhất: nhãn thanh tab dưới của điện thoại (11px, theo chuẩn iOS) | Harness: cỡ hiển thị thật (SVG lấy `fontSize × getScreenCTM().a`), quét cả `document.body` (gồm portal và khung app); giao diện tối, máy tính 1280×800 và 1024×680, điện thoại 390×844 ở cỡ chữ "Vừa" |
| Cỡ chữ tùy ý trong mã (`text-[11px]`…) | Máy tính 71 chỗ; điện thoại 181 chỗ ngoài danh sách (thô 182). Dưới 12px: 53 và 87 | 0 ngoài danh sách cho phép, chỉ dùng thang chữ ở mục 4.2 | `ui_census.py` |
| Cỡ Tailwind mặc định chưa có vai trò (`text-sm`, `text-lg`…) | Máy tính 1.395 chỗ; điện thoại 1.326 chỗ | 0; sau đó GĐ6 đặt `--text-*: initial` | `ui_census.py` |
| Vùng bấm trên điện thoại nhỏ hơn 44px | 675 control trên 94/138 ảnh (tối 390×844, đã đồng bộ, có dữ liệu mẫu). Harness chưa đếm tổng số control nên chưa có tỉ lệ % | 0 với nút và liên kết chính; dưới 5% tổng số, phần còn lại có lý do ghi lại | Số đo của harness |
| Thanh nút đáy tự dựng trên điện thoại | 18 chỗ trên điện thoại (máy tính 2); ảnh bài học Hành trình cho thấy nút "Đánh dấu đã học xong" lơ lửng trên thanh tab | 0. Chỉ một `ActionBar` | `ui_census.py` (bộ đếm thanh đáy) + kiểm tay |
| Kính mờ (`backdrop-blur`) | Máy tính 3 chỗ; điện thoại 11 chỗ | 0 | `ui_census.py` |
| `Card` mang class `p-`/`py-`/`bg-`/`border-` | Máy tính 81 chỗ; điện thoại 101 chỗ (đếm theo `ui_census.py`, gồm mọi class `p-`/`py-`/`bg-`/`border-`) | 0 từ cuối GĐ1; dùng prop `padding`/`tone` | `ui_census.py` |
| `window.scrollTo` trên điện thoại | 6 chỗ (không có tác dụng vì vùng cuộn là `<main>`) | 0 từ cuối GĐ1 | `ui_census.py` |
| Tên bo góc cũ (`rounded-xl`, `rounded-2xl`…) | Máy tính 435 chỗ; điện thoại 393 chỗ | 0; chỉ còn `rounded-control`, `rounded-card`, `rounded-full` | `ui_census.py` |
| Nút tự dựng (`<button>` thô) | Máy tính 134; điện thoại 188 | Chỉ báo cáo, không ép giảm. Thay khi ảnh cho thấy lệch. Số không được tăng (ratchet). Cuối GĐ6 mọi chỗ còn lại nằm trong danh sách cho phép, kèm lý do; ExamKit và file minh họa được miễn | `ui_census.py` |
| Thẻ tự dựng | Máy tính 148; điện thoại 109 (đếm theo tập class) | Như dòng trên: chỉ báo cáo, không được tăng, cuối GĐ6 mọi chỗ còn lại có lý do | `ui_census.py` (nhận theo tập class, không phụ thuộc thứ tự hay tên bo góc) |
| Mã màu hex | Ngoài danh sách cho phép: máy tính 13 (thô 402), điện thoại 16 (thô 302). `text-white` 25 và 7, `bg-white` 8 và 3 | 0 ngoài danh sách cho phép (in cả số thô lẫn số ngoài danh sách) | `ui_census.py` |
| Màn lỗi tự dựng | Máy tính 32; điện thoại 25 | 0; mọi màn dùng `ErrorState` | `ui_census.py` (đo ở 0.4) |
| Trạng thái rỗng có bước đi tiếp | Mẫu kiểm tay 4/4 có bước đi tiếp (Lịch sử luyện nói hai nền tảng, trang ISTQB trống hai nền tảng); chưa kiểm hết mọi màn rỗng | 100%, khi nền tảng đó làm được việc | Kiểm tay |
| Trạng thái lỗi trên điện thoại | `ErrorState` 0 chỗ, 25 chỗ tự hiển thị lỗi; dải lỗi đồng bộ chỉ có lời, không có nút thử lại | Mọi màn tải dữ liệu có trạng thái đang tải, rỗng và lỗi dùng component chung | `ui_census.py` + kiểm tay |
| Một khái niệm một tên | 162 chỗ ngoài danh sách cho phép, trong 72 file | Đúng bảng 4.7 (tên gọi) ở mọi màn, hai nền tảng, hai ngôn ngữ giao diện | `ui_names_scan.py`: 0 tên cấm ngoài danh sách cho phép |
| Tràn ngang hoặc chữ bị cắt | 0 tràn ngang: máy tính 0/598 ảnh (gồm 880, 1600 và giao diện tiếng Anh), điện thoại 0/552 (gồm 320). `routes.spec.ts` chưa có route ISTQB | Vẫn 0, thêm route ISTQB (GĐ2), điện thoại 390 và 320 | `routes.spec.ts` + harness |
| Truy cập: tên truy cập của nút, không có nút lồng trong liên kết | `routes.spec.ts` xanh (66/66 e2e), chưa có route ISTQB; điện thoại chưa quét | 0 lỗi ở mọi route đã quét, cả hai nền tảng; mở rộng phần quét sang ISTQB và điện thoại | `routes.spec.ts` + `tests/phone` |

Ghi chú cách đo:
- "Kiểm tay" là xem ảnh và ghi kết quả vào PROGRESS.md. `ui:metrics` không in các dòng này; dòng nào có số `layoutProbe` thì in số đó.
- Các số đếm trong mã (hex, nút, thẻ, cỡ chữ, bo góc…) dùng cơ chế chỉ cho giảm (việc 1.8): báo lỗi khi vượt file mốc đã commit. Mỗi giai đoạn chỉ chặn cứng những gì giai đoạn đó đã làm xong.
- Số hiện tại của điện thoại đo trên trạng thái lỗi đồng bộ, dữ liệu trống. Việc 0.5 đo lại trên trạng thái đã đồng bộ, có dữ liệu mẫu, và đó là mốc thật.

## 2. Hiện trạng

### 2.1 Cách rà soát

| Nền tảng | Màn hình | Cỡ cửa sổ | Giao diện | Ảnh |
| --- | --- | --- | --- | --- |
| Máy tính | 81 | 1280×800 (cả trang), 1024×680, 880×680 (3 màn phủ) | tối, sáng (ở 1280) | 260 + 20 ảnh trạng thái (bài đã nộp, lịch sử, kho từ). Dữ liệu ISTQB chỉ có luyện thích ứng, chưa có đề chuẩn 40 câu nào |
| Điện thoại | 73 | 390×844 (cả trang), 320×568 (9 màn) | tối, sáng (ở 390) | 196 + 16 ảnh trạng thái. Mọi ảnh ở trạng thái lỗi đồng bộ (dải vàng), dữ liệu gần như trống; bài ISTQB đã nộp có 0 câu trả lời |

Vì vậy các ảnh ISTQB của đợt rà soát chỉ cho thấy trạng thái "chưa có đề chuẩn" mà bạn không gặp, và ảnh điện thoại không cho thấy trạng thái đã đồng bộ. GĐ0 chụp lại bằng bộ dữ liệu "đang ôn" và máy chủ giả (việc 0.2 và 0.9).

Giới hạn khác của đợt rà soát. GĐ0 chụp bù theo bảng ma trận ở việc 0.1 và danh sách màn bổ sung ở việc 0.9:
- giao diện sáng ở 1024px chưa chụp; chưa có khổ rộng hơn 1280;
- cỡ 320px mới chụp 9 màn; chưa có giao diện tiếng Anh trên điện thoại;
- onboarding mới có 5 trong 8 bước;
- trạng thái đang tải và lỗi, viền focus, sách EPUB, đề mẫu chính thức, trang kết quả IELTS và OCP chưa có ảnh.

**Gốc bằng chứng.** Ảnh và tệp của đợt rà soát đã chép sang `%LOCALAPPDATA%\bt-ui-baseline\audit-2026-12-08\`. Cách đọc đường dẫn trong `findings.json`:

| Đường dẫn trong bằng chứng | Tệp thật |
| --- | --- |
| `desktop/X.png`, `phone/X.png` | `<gốc>\desktop\X.png`, `<gốc>\phone\X.png` |
| `desktop-extra/X.png`, `phone-extra/X.png` | `<gốc>\desktop-extra\X.png`, `<gốc>\phone-extra\X.png` |
| `audit/work/X.png`, `work/X.png` (ảnh phóng to) | `<gốc>\work\X.png` |
| `contrast.txt`, `census.txt`, `index.md` | `<gốc>\contrast.txt`, `<gốc>\census.txt`; `index.md` nằm trong thư mục ảnh tương ứng |

Danh sách phát hiện đầy đủ ở `<gốc>\all_findings.json`.

Mỗi phát hiện trong `findings.json` có:
- mã (ví dụ `d-istqb-06`: máy tính, mảng ISTQB, số 6; `p-…` là điện thoại);
- mức độ, nền tảng, màn hình;
- bằng chứng: đường dẫn ảnh, dòng mã;
- ảnh hưởng tới người dùng, đề xuất sửa cụ thể;
- công sức (S/M/L), độ chắc chắn;
- có phải lỗi hệ thống hay không.

Tên ảnh của GĐ0 so với bằng chứng:
- ảnh chuẩn trong `desktop/` và `phone/` (ví dụ `desktop/istqb__home__dark-1280.png`) giữ đúng tên khi GĐ0 chụp lại;
- hậu tố `-tall` là ảnh cả trang; `_p1`, `_p2`… là phần cắt của ảnh cả trang; `_sheet_N.png` là tấm tổng hợp;
- ảnh trạng thái trong `desktop-extra/` và `phone-extra/` được GĐ0 tạo lại đủ tên (việc 0.9). Riêng trang chủ và kết quả ISTQB có tên trạng thái cố định: `istqb__home-empty`, `istqb__home-running`, `istqb__home-after-exams`, `istqb__result-locked`, `istqb__result-ok`;
- ảnh GĐ0 chụp trên dữ liệu khác đợt rà soát, nên cùng tên chưa chắc cùng trạng thái. Muốn xem đúng điều người rà soát thấy thì mở ảnh ở gốc bằng chứng.

### 2.2 Những điểm đang tốt, phải giữ

- **Token Fluent 2 phẳng và rõ.** Lớp nền, ba bậc màu chữ, bo góc 4/6/8px, không gradient. (Sau GĐ1, bo góc còn hai vai trò 4/8px, mục 4.4; thứ bậc chữ dựa thêm vào cỡ và độ đậm vì `faint` phải sẫm lại cho đủ tương phản, mục 4.1.) Giao diện sáng được làm thật, không chỉ đảo màu.
- **Bản sắc từng chế độ trên máy tính.** Màu nhấn, font tiêu đề, BrandMark riêng, và menu đổi chế độ rõ ràng.
- **Bàn phím được chăm.**
  - Viền focus 2px, Esc chỉ đóng lớp trên cùng.
  - Ctrl+K và bảng phím tắt F1.
  - Bài thi ISTQB có phím A–D, ←/→, F và ghi chú phím ngay dưới câu.
- **Tôn trọng "Giảm chuyển động"** ở cả CSS lẫn framer-motion.
- **Màn thi ISTQB trên điện thoại.** Chế độ tập trung đã ẩn thanh tab, có lưới câu và Sheet xác nhận nộp bài. Đây là mẫu tốt để nhân rộng.
- **Banner "Bài đang làm dở… Làm tiếp"** ở ISTQB; trang kết quả ISTQB đã có hai bước tiếp theo.
- **Có sẵn mẫu "học gì tiếp" tốt để nhân rộng:**
  - thư viện VOA;
  - "Gợi ý tiếp theo" của Ngữ pháp;
  - lộ trình phát âm;
  - ba chặng của Phòng nghe;
  - trình đọc và thẻ ôn từ.
- **Cài đặt máy tính theo mẫu Windows Settings.** Nhóm bên trái, hàng nhãn và mô tả, điều khiển bên phải.
- **Trạng thái rỗng tốt ở Hành trình.** Có giải thích và hai lối đi.
- **Vùng nguy hiểm xác nhận ba bước**, và lời nhắn trung thực về mức sẵn sàng thi.
- **Điện thoại:**
  - ô nhập 16px (iPhone không tự phóng to);
  - thanh tab 58px có vùng an toàn;
  - Learn hub chia nhóm hợp lý.

Mọi thay đổi phải giữ nguyên các điểm trên, hoặc làm chúng tốt hơn.

### 2.3 Mười vấn đề lớn

1. **Không trả lời được "học gì bây giờ".**
   - Tổng quan Tiếng Anh có nhiều nút chính tranh nhau.
   - Trang chủ ISTQB có "Làm tiếp", "Bắt đầu", "Thi thử" cùng tô màu.
   - Lộ trình Java có Bắt đầu, Làm bài xếp lớp, Cài Java.
   - Thư viện Nghe, Đọc, Phim lấy "Tạo bằng AI" làm nút nổi nhất.
   - Trên điện thoại, "Bước tiếp theo" nằm ở khối thứ tư; máy 320px không thấy.
   - Mã: d-cross-02, d-en-home-02, d-istqb-01, d-code-03, d-en-receptive-01, p-shell-core-01, p-cross-09, p-istqb-08, p-code-04.
2. **Không có thang chữ, chữ quá nhỏ.**
   - Máy tính có 20 cỡ chữ đang hiển thị; điện thoại 12 cỡ tự đặt cộng 9 cỡ Tailwind, nhiều bậc chỉ chênh 1px.
   - Biểu đồ IELTS Writing Task 1 chữ 6–7px, nhãn trục làm tròn sai (P0).
   - Bản đồ Phiêu lưu chữ 8–10px.
   - Mã: d-cross-07, d-shell-ds-03, p-cross-05, p-shell-core-09, d-en-productive-01, d-en-home-11, p-en-a-06.
3. **Giao diện sáng thiếu tương phản.**
   - `--faint` chỉ 2,92–3,45:1.
   - Huy hiệu success, warning, danger, CEFR A1 dưới 4,5:1.
   - Viền ô nhập và công tắc đang tắt chỉ 1,2–1,6:1, gần như vô hình.
   - Ở giao diện tối, chữ trắng trên màu nhấn (nút ghi âm) chỉ khoảng 1,8:1.
   - Mã: d-cross-08, p-cross-06, d-shell-ds-05, d-en-productive-07, p-cross-17.
4. **Thiếu component nên mỗi màn tự dựng, sinh ra chỗ lệch.**
   - Máy tính:
     - Tabs gãy xuống hai hàng, nút bị bóp nên chữ xuống dòng;
     - StatTile cao thấp khác nhau, hàng bộ lọc để lại một ô lẻ;
     - đầu trang chi tiết mỗi nơi một kiểu (tiêu đề 18–36px, bề rộng nhảy).
   - Điện thoại: khoảng 20 viên lọc tự vẽ với 4 chiều cao khác nhau.
   - Cả hai nền tảng: `Card` bỏ qua class ghi đè (máy tính 48 chỗ; điện thoại 38 chỗ `p-0`, 28 chỗ `p-3`, 23 chỗ màu).
   - Mã: d-shell-ds-04, d-cross-03, d-cross-09, d-cross-10, d-cross-12, d-cross-13, d-en-receptive-02, d-en-receptive-03, p-shell-core-12, p-en-a-01, p-code-02, p-istqb-01, p-cross-08.
5. **Điện thoại chưa hợp một tay.**
   - 302 vùng chạm dưới 44px. Phần lớn do ba component dùng chung cao 36px: Segmented, Button cỡ nhỏ, nút đóng Sheet.
   - Thanh nút đáy lơ lửng, để lộ nội dung bên dưới.
   - Trình phát Nghe và lưới câu thi nằm ở góc trên, xa ngón cái.
   - Bàn phím che số từ khi viết bài luận.
   - Mã: p-cross-03, p-cross-04, p-shell-core-05, p-en-a-02, p-en-b-01, p-istqb-03, p-en-a-04, p-en-b-06, p-shell-core-13.
6. **Màn làm bài chưa tập trung.**
   - Thi ISTQB, IELTS, bài tập Java chạy trong khung đầy đủ.
   - Ở 1024px phải cuộn mới thấy nút Câu sau.
   - Vùng đọc IELTS chỉ còn khoảng 360–480px, với ba tầng cuộn lồng nhau.
   - Trên điện thoại vẫn bấm được nút đổi chế độ khi đang thi.
   - Mã: d-cross-15, d-shell-ds-18, d-istqb-04, d-en-productive-02, d-code-02, p-istqb-03, p-en-a-11, p-cross-14, p-code-06.
7. **Làm xong không dẫn tới bước học tiếp.**
   - Bài giáo trình tiếng Anh không có gì để làm, nút chính là "Đánh dấu đã học xong" (P0).
   - Kết quả ISTQB để phần xem lại câu sai ở cuối.
   - Bài nói không có màn hoàn thành.
   - Kết quả Viết để bước tự sửa ở cuối trang.
   - Cuối bài đọc và bài VOA không có bước tiếp theo.
   - Mã: d-en-home-01, d-istqb-06, d-istqb-07, p-istqb-04, d-en-productive-03, d-en-productive-04, d-en-receptive-13.
8. **Điều hướng không theo kịp số tính năng.**
   - Thanh bên Tiếng Anh bị cắt.
   - Ctrl+K, Yêu thích, Ctrl+R chỉ hiểu tiếng Anh, chọn kết quả thì tự đổi chế độ mà không báo.
   - Sáu trang tiến độ lặp khối và số liệu vênh nhau: cùng một tuần lúc 7 phút, lúc 8 phút.
   - Ba chế độ trên điện thoại có ba bộ tab khác nhau.
   - Có trang trùng: hai trang Báo cáo, hai trang Thống kê.
   - Mã: d-cross-01, d-shell-ds-01, d-cross-06, d-shell-ds-02, d-en-home-04, p-cross-01, p-cross-12, p-en-b-08.
9. **Trạng thái và đồng bộ nói chưa đúng.**
   - Hai phần ba trạng thái rỗng không có nút đi tiếp. Có chỗ bảo "mở máy tính" dù điện thoại làm được.
   - Báo đồng bộ ba kiểu, số vênh nhau: header ghi "2 chờ gửi", Cài đặt ghi "85 dòng". Chỉ ngoại tuyến cũng hiện như lỗi.
   - Việc cần AI không báo trước khi mất mạng.
   - Đăng xuất chỉ một chạm, không hỏi lại.
   - Mã: d-cross-16, p-cross-02, p-shell-core-04, p-cross-07, p-shell-core-03, p-en-b-15, p-shell-core-06.
10. **Tên gọi và ngôn ngữ không thống nhất.**
    - Một tính năng nhiều tên: Rạp phim / Truyện tương tác / Phim ngắn; Huấn luyện AI / AI Coach / Thói quen học; Hành trình / Lộ trình.
    - Chữ tiếng Anh lọt vào: "Review 12 due words", "Wanderer", "1m/8d", khóa nội bộ "istqb_exam".
    - Tên chương và LO của ISTQB lúc tiếng Việt, lúc tiếng Anh.
    - Màn chào vẫn mang tên "Lingua Quest".
    - Điện thoại dùng một màu xanh cho cả ba chế độ.
    - Mã: d-cross-05, d-cross-14, d-en-home-06, d-en-home-07, d-istqb-08, p-en-b-07, p-shell-core-15, d-cross-21, p-cross-10.

## 3. Nguyên tắc thiết kế (luật cho mọi giai đoạn)

1. **Một màn, một việc chính.**
   - Mỗi màn có đúng một nút chính (màu nhấn, đặc). Các hành động khác là nút phụ hoặc liên kết.
   - Trang đầu mỗi chế độ mở bằng "Việc tiếp theo".
   - "Tạo … bằng AI" luôn là nút phụ.
2. **Nội dung là nhân vật chính khi học.**
   - Màn làm bài, đọc, nghe, học từ giấu bớt khung app và số liệu không cần.
   - Chữ nội dung dùng `body-read` trên máy tính (đề thi, bài học) và `body-lg` trên điện thoại; vùng đọc rộng tối đa `max-w-reading` (33rem, khoảng 73 ký tự tiếng Việt, mục 4.3).
3. **Học trọn vòng.** Mỗi màn kết thúc (kết quả, cuối bài, cuối phiên) có một bước tiếp theo cụ thể. Không có ngõ cụt.
4. **Nhất quán trước, sáng tạo sau.**
   - Cùng một việc thì dùng cùng một component, ở cả hai nền tảng.
   - Thiếu biến thể thì thêm vào component dùng chung, không tự dựng trong màn.
5. **Đọc dễ là bắt buộc.** Theo thang chữ ở mục 4.2, chữ phụ đạt 4,5:1, viền control đạt 3:1, có vòng focus rõ khi dùng bàn phím.
6. **Điện thoại cho ngón cái.**
   - Hành động chính đặt ở nửa dưới màn hình hoặc trên `ActionBar`.
   - Vùng bấm ít nhất `max(44px, 2.75rem)` mỗi chiều, kể cả ở cỡ chữ "Nhỏ"; ô nhập 16px; chừa vùng an toàn.
7. **Mỗi chế độ một bản sắc.** Màu nhấn riêng cho Tiếng Anh, ISTQB và Lập trình, giống nhau trên máy tính và điện thoại.
8. **Trạng thái đầy đủ, lời nói có ích.**
   - Đang tải, rỗng, lỗi, mất mạng, đang đồng bộ, thành công: mỗi trạng thái nói người dùng có thể làm gì tiếp.
   - Một khái niệm chỉ có một tên tiếng Việt (bảng 4.7 tên gọi).
9. **Chuyển động nhẹ và có mục đích.** Chỉ để đáp lại thao tác (mở, đóng, đúng, sai), dài 150–250ms, và luôn tôn trọng chế độ giảm chuyển động.
10. **Giữ vị trí quen thuộc.**
    - Không di chuyển các điều khiển dùng hằng ngày (Nộp bài, Làm tiếp, tab Luyện thi, Ngày thi, khối Luyện tập trên trang chủ ISTQB…) trừ khi PLAN ghi rõ.
    - Mỗi di chuyển có ghi trong CHANGELOG và ghi chú phát hành của điện thoại, kèm ảnh trước/sau.
    - Người duyệt so vị trí các nút này trước và sau; di chuyển ngoài kế hoạch tính là P1.

## 4. Hệ thiết kế sau nâng cấp (giá trị cụ thể)

Đây là các giá trị khởi điểm, đã tính trước bằng công thức WCAG. Người làm GĐ1 được chỉnh nếu ảnh chụp cho thấy cần, nhưng phải chạy lại `ui_contrast.py` và ghi lý do vào PROGRESS.md.

### 4.1 Màu: chỉ sửa những chỗ chưa đạt, giữ nguyên tông Fluent

| Token | Hiện tại | Đề xuất | Vì sao |
| --- | --- | --- | --- |
| `--faint` (sáng) | `#8a8a8a`: 2,92–3,45 | `#6b6b6b`: 4,51–5,33 | Chữ phụ (ngày, số câu, gợi ý) chưa đạt 4,5:1 trên mọi nền sáng |
| `--faint` (tối) | `#9a9a9a`: 4,04 trên `surface-3` | `#a8a8a8`: khoảng 4,8 trên `surface-3` | Chữ trên nền đang chọn chưa đạt |
| `--success` (sáng) | `#0f7b0f`: 4,38 trên nền nhạt của chính nó | `#0c6e0c`: 5,13 | Huy hiệu "Đúng", "Đạt" |
| `--warning` (sáng) | `#9d5d00`: 4,29 | `#8f5400`: 4,90 | Huy hiệu cảnh báo |
| `--danger` (sáng) | `#c42b1c`: 4,45 | `#b42619`: 5,05 | Huy hiệu "Sai" |
| `--cefr-a1` (sáng) | `#0f7b0f`: 4,33 | `#0c6e0c`: ≥ 5,0 | Nhãn trình độ A1 |
| `--cefr-a2` (sáng) | `#00727a`: 4,50 (sát ngưỡng) | `#00686f`: 5,13 | Nhãn trình độ A2 |
| Màu nhấn Lập trình (sáng) | `#0B7A4B`: 4,36 | `#086b41`: 5,25 | Khai báo trong `modeHome.look` của module code |
| Màu nhấn ember (sáng) | `#b6470a`: 4,33 | `#a33f08`: 5,08 | Màu nhấn mở khóa |
| `--line-control` (mới) | Chưa có; ô nhập dùng `--line` (1,19–1,25:1) | Tối `rgb(255 255 255 / 0.54)`, sáng `rgb(0 0 0 / 0.45)` (Fluent ControlStrongStroke): 3,3–5,1:1 | WCAG 1.4.11: viền là ranh giới duy nhất của control phải đạt 3:1. Dùng cho viền dưới ô nhập, checkbox, radio, công tắc, segmented |
| `--disabled` (mới) | Nút vô hiệu dùng lẫn `faint` và nền xám | Chữ khoảng 36% độ đậm như Fluent; nút vô hiệu không có nền đặc | Nút bị khóa phải trông bị khóa, không nổi hơn nút đang dùng được. WCAG không bắt chữ vô hiệu đạt 4,5:1, nhưng nút bị khóa luôn có dòng lý do bên cạnh |
| `--faint` của theme trình đọc (máy tính, `READER_THEMES` trong `ReaderSettings.tsx`) | paper `#878b9c`, sepia `#937e64`, night `#626777`: 2,65–3,44 | paper `#585d70`, sepia `#6b5841`, night `#80859a`: ≥ 4,5 trên nền của chính theme đó | Chữ phụ trong trình đọc chưa đạt; ba bộ token cục bộ này không nằm trong file CSS |

Sửa nào chỉ có ở máy tính: `--cefr-a1`, `--cefr-a2`, màu nhấn ember và theme trình đọc (điện thoại không có các token này). Các dòng còn lại sửa ở cả hai file CSS.

**Danh sách cặp màu `ui_contrast.py` phải kiểm** (ở hai giao diện, hai nền tảng, ba màu chế độ):
- chữ `text`, `muted`, `faint` trên cả 5 nền: `bg`, `layer`, `surface`, `surface-2`, `surface-3`;
- huy hiệu (success, warning, danger) và nhãn CEFR, dạng nền nhạt, đặt trên `surface` và `layer`;
- chữ accent trên accent/15, đặt trên `surface` và `surface-2`;
- `--accent-ink` trên `--accent` của từng chế độ (4 cặp màu nhấn/chữ của ISTQB và Lập trình, hai giao diện);
- viền `--line-control` trên các nền của control;
- ba theme của trình đọc, với nền riêng của từng theme;
- không kiểm `--disabled`.

Quyết định đi kèm:
- Ô đang chọn của Segmented dùng nền `surface` đặc với chữ accent (không dùng nền accent/15 trên rãnh `surface-2`, vì màu ISTQB tối chỉ đạt 4,33:1 ở đó).
- Huy hiệu nền nhạt không đặt trên `bg` hay `surface-3`.
- Với giá trị mới, `faint` gần như bằng `muted`. Vì vậy `faint` chỉ dùng cho chú thích cỡ `caption`; thứ bậc chữ dựa vào cỡ và độ đậm, không dựa vào ba bậc màu.

Quy tắc dùng màu:
- `--line` và `--line-strong` vẫn để phân tách thẻ. Đó là trang trí, không cần đạt 3:1.
- Nền trang và nền thẻ chỉ chênh 1,05–1,13 lần. Giữ đúng kiểu Fluent, nhưng ở giao diện sáng thẻ luôn có viền `--line` để không chìm vào nền.
- Chữ trên nền màu nhấn luôn dùng `--accent-ink`, không bao giờ `text-white`.
- Nhãn đặt trên ảnh dùng một kiểu cố định: nền đen 60%, chữ trắng.
- `text-faint` chỉ cho chữ không quan trọng. Nút phụ dùng `variant="ghost"` (chữ `--muted`).

**Màu từng chế độ.** Bản điện thoại hiện dùng màu xanh dương cho mọi chế độ.
- Một nguồn duy nhất: `src/shared/modeAccents.ts` (dữ liệu thuần, màu nhấn và màu chữ trên nền nhấn của từng chế độ, hai giao diện). Ba manifest `modeHome.look` (journey, istqb, code) import từ đây; điện thoại import qua `@shared`; `ui_contrast.py` đọc file này.
- ISTQB dùng `#A9A3FF` (tối) và `#4B40B8` (sáng). Lập trình dùng `#5BD6A0` (tối) và `#086b41` (sáng).
- Điện thoại dùng luật CSS, không đặt biến bằng JS:
  - `:root[data-mode='istqb'] { --accent: #A9A3FF; --accent-ink: #000 }`;
  - `:root[data-theme='light'][data-mode='istqb'] { --accent: #4B40B8; --accent-ink: #fff }`;
  - tương tự cho `code`.
- `document.documentElement.dataset.mode` đặt trong cùng hiệu ứng với theme (phụ thuộc `[theme, mode]`), để đổi sáng/tối không giữ màu cũ.
- Máy tính: Tiếng Anh giữ màu học viên chọn. Điện thoại: Tiếng Anh giữ màu xanh mặc định (`#60cdff` tối, `#005fb8` sáng), vì điện thoại không có lựa chọn màu nhấn.
- Không mang theo font tiêu đề, vì Bahnschrift và Cascadia Code không có trên iPhone.

### 4.2 Thang chữ: một thang, đặt tên theo vai trò

Thang chữ khai báo bằng biến `@theme` của Tailwind 4, sinh ra các class `text-caption`, `text-body`…:

```css
--text-caption: 0.75rem;
--text-caption--line-height: 1rem;
```

Thang chữ khai báo bằng rem. Bỏ dần mọi cỡ tùy ý như `text-[11px]` hay `text-[0.6875rem]`.
- **Không đổi `font-size` của `html` ở cả hai bản.** Mọi khoảng cách Tailwind tính bằng rem; đổi cỡ gốc sẽ làm co hoặc giãn mọi khoảng cách. Cỡ 14px của máy tính nằm ở `body`, không ở `html`.
- Lựa chọn cỡ chữ của người học (Nhỏ 0,9 · Vừa 1 · Lớn 1,15 · Rất lớn 1,3) **hiện chỉ có trên điện thoại** và áp lên `html`. Máy tính không có lựa chọn chung; chỉ trình đọc có thanh chỉnh riêng 14–28px.

| Vai trò | Máy tính (body 14px = 0.875rem) | Điện thoại (body 15px = 0.9375rem) | Dùng cho |
| --- | --- | --- | --- |
| `caption` | 12/16 | 12/16, không dưới `max(12px, 0.75rem)` | Nhãn phụ, ngày giờ, huy hiệu, chữ trục biểu đồ. **Cỡ nhỏ nhất được phép** |
| `footnote` | 13/18 | 13/18 | Chú thích dưới ô nhập, dòng phụ của hàng danh sách, tiêu đề nhóm trên điện thoại |
| `body` | 14/20 | 15/22 | Mặc định của giao diện |
| `body-lg` | 16/24 | 17/26 | Nội dung để đọc trên điện thoại (bài đọc, câu hỏi thi, bài học); kèm `font-semibold` làm tiêu đề thẻ |
| `body-read` | 16/28 | Không có; điện thoại dùng `body-lg` | Đề thi và bài học trên máy tính. Dòng cao 1,75 lần như câu hỏi thi hiện nay (`text-base leading-7`) |
| `subtitle` | 20/28, đậm 600 | 20/26, đậm 600 | Tiêu đề khối lớn; tiêu đề trang chi tiết và trang làm bài trên máy tính |
| `title` | 28/36, đậm 600 | 24/30, đậm 600 | Tiêu đề trang chính (thay `text-3xl` 30px) |
| `display` | 40/52, đậm 600 | 32/40, đậm 600 | Con số lớn: điểm, phần trăm |

- Đối chiếu với thang Fluent: Fluent dùng Body Large 18. Kế hoạch giữ 16 cho chữ đọc trên máy tính vì:
  - câu hỏi thi hiện đã là 16px, đổi lên 18 làm đề dài phải cuộn thêm;
  - GĐ2 thêm lựa chọn "Cỡ chữ đề" (Vừa / Lớn / Rất lớn) cho máy tính, lưu trong cài đặt giao diện, áp qua biến CSS (`body-read` nhân hệ số), không áp lên `html`;
  - dòng cao 1,75 lần hợp với dấu tiếng Việt.
- Điện thoại:
  - `body` dùng token rem (`font-size: var(--text-body)`), không để cố định 15px, để lựa chọn cỡ chữ áp được cho mọi chữ;
  - cỡ chữ không dưới `max(12px, 0.75rem)`, vùng chạm không dưới `max(44px, 2.75rem)`, để mức "Nhỏ" không kéo chúng xuống dưới ngưỡng.
- Header điện thoại giữ 17px semibold, bằng `body-lg` đậm.

**Cỡ Tailwind mặc định.** Hai bản đang dùng rất nhiều `text-xs`, `text-sm`… (mỗi bản khoảng 1.300–1.400 chỗ), có bậc riêng không khớp vai trò nào. Cách chuyển:

| Cỡ Tailwind | Máy tính | Điện thoại | Khi nào đổi |
| --- | --- | --- | --- |
| `text-xs` (12px) | `caption` | `caption` | Việc 1.2, đổi hàng loạt |
| `text-sm` (14px) | `body` | Không trùng vai trò | Máy tính: việc 1.2. Điện thoại: khi làm lại màn đó |
| `text-base` (16px) | `body-lg` | Không trùng vai trò | Máy tính: việc 1.2. Điện thoại: khi làm lại màn đó |
| `text-lg` (18px) | Không trùng vai trò | Không trùng vai trò | Khi làm lại màn đó |
| `text-xl` (20px) | `subtitle` | `subtitle` | Việc 1.2, đổi hàng loạt |
| `text-2xl` (24px) | Không trùng vai trò | `title` | Máy tính: khi làm lại màn đó. Điện thoại: việc 1.2 |
| `text-3xl`, `text-4xl`, `text-5xl` | Không trùng vai trò | Không trùng vai trò | Khi làm lại màn đó |
| Mọi cỡ tùy ý (`text-[11px]`…) | Vai trò gần nhất | Vai trò gần nhất | Việc 1.2 |

- "Khi làm lại màn đó" nghĩa là ở giai đoạn có việc làm lại màn đó (GĐ2–GĐ5); màn không được làm lại thì đổi ở GĐ6.
- GĐ6 đưa số đếm "cỡ Tailwind mặc định chưa có vai trò" về 0, rồi đặt `--text-*: initial` trong `@theme` và chỉ khai báo các vai trò, để cỡ cũ không quay lại.
- Bỏ nhãn IN HOA (Fluent viết hoa chữ đầu câu). Nếu cần nhãn nhóm thì dùng `footnote` đậm, màu `--muted`.
- Font code: `pre` và `code` dùng font code thật (Cascadia Mono trên máy tính, `ui-monospace` trên điện thoại) qua `--default-mono-font-family`. Giữ `--font-mono` là Segoe UI cho IPA như hiện nay. Chữ tiếng Việt (tiêu đề, đáp án là câu văn) không dùng font code.

### 4.3 Khoảng cách và bố cục trang (lưới 4px)

| Thành phần | Máy tính | Điện thoại |
| --- | --- | --- |
| Lề trang | 32px khi cửa sổ ≥ 1280; 24px ở 1024 | 16px |
| Khoảng giữa các khối lớn của trang | 32px | 24px |
| Đệm trong thẻ | 20px; 16px cho thẻ gọn trong lưới dày | 16px |
| Khoảng giữa phần tử trong thẻ | 12px; 8px giữa nhãn và giá trị | 12px |
| Chiều rộng tối đa vùng đọc (bài đọc, câu hỏi) | `max-w-reading`: token `--container-reading: 33rem` (528px, khoảng 73 ký tự tiếng Việt hoặc 79 ký tự tiếng Anh ở 16px). Đo lại nếu cỡ chữ đọc đổi; không dùng đơn vị `ch` với Segoe UI | toàn chiều ngang trừ lề |
| Bề rộng trang | Hai loại: `wide` (mặc định) và `reading`. Mép trái tiêu đề trang không đổi giữa các trang | Toàn chiều ngang |

Quy tắc bố cục:
- Đầu mỗi trang máy tính có một `PageHeader` duy nhất, gồm:
  - nút quay lại (nếu là trang con);
  - dòng meta (chương, trình độ);
  - tiêu đề, một dòng mô tả;
  - tối đa một hành động chính ở bên phải.
- Trên điện thoại, tiêu đề nằm ở header của app (`usePageTitle`). Hành động chính nằm trên `ActionBar`.
- Mép trái của tiêu đề trang, các thẻ và các nhóm phải thẳng một đường. Thanh trên của máy tính thẳng lề với cột nội dung.
- Lưới có nhiều loại thẻ khác nhau dùng `items-start`, để thẻ ngắn không bị kéo giãn. Hàng ô số cùng loại (`StatTile`, `Kpi`, `Stat`, thẻ trong thư viện) giữ kiểu kéo giãn mặc định để cao bằng nhau, nhãn một dòng.
- Ở 1024×680 và 390×844, việc chính của màn phải nằm trong màn đầu.

### 4.4 Bo góc, viền và bóng

- Bo góc đặt tên theo vai trò (token khai báo ở việc 1.1):
  - `--radius-control: 4px`: nút, ô nhập, chip vuông;
  - `--radius-card: 8px`: thẻ, hộp thoại, sheet, popover;
  - `rounded-full`: chỉ cho avatar, chấm trạng thái, chip dạng viên thuốc và nút tròn.
- Bảng chuyển tên cũ (hiện có `md` = `lg` = 4px, `xl` = 6px, `2xl` = `3xl` = 8px):

  | Tên cũ | Tên mới |
  | --- | --- |
  | `rounded`, `rounded-sm`, `rounded-md`, `rounded-lg`, `rounded-[3px]`, `rounded-[4px]` | `rounded-control` |
  | `rounded-2xl`, `rounded-3xl` | `rounded-card` |
  | `rounded-xl` trên khung (thẻ, `Notice`, `Stat`, panel) | `rounded-card` |
  | `rounded-xl` trên ô nhập, ô tìm, nút, chip | `rounded-control` |

- Giữ các biến `--radius-*` cũ, gán bằng giá trị theo vai trò, cho tới khi số đếm "tên bo góc cũ" về 0. Xóa biến cũ trước lúc đó thì chỗ sót sẽ rơi về giá trị mặc định của Tailwind (`xl` 12px, `2xl` 16px…).
- Bóng: thẻ dùng `--shadow`, hộp thoại và flyout dùng `--shadow-flyout`. Không dùng bóng nào khác, không dùng kính mờ (`backdrop-blur`).
- Thẻ bấm được: khi rê chuột chỉ đổi nền và viền, không nhô lên.

### 4.5 Component dùng chung (cùng hành vi ở hai nền tảng)

Máy tính: `src/renderer/src/components/ui/` và `src/renderer/src/components/learning/`. Điện thoại: `web/src/components/ui.tsx`, tách file khi quá dài.
- Hai kit có sẵn component cần đưa lên thư viện chung: `src/modules/istqb/renderer/components/kit.tsx` (máy tính) và `web/src/lib/istqb-analysis/kit.tsx` (điện thoại). Tìm trong kit trước khi thêm component mới.
- Tên có thể khác giữa hai nền tảng khi đã quen dùng (`SegmentedControl`/`Segmented`, `StatTile`/`Stat`, `EmptyState`/`Empty`), nhưng hành vi và prop giống nhau.
- **Lỗi `Card` bỏ qua class ghi đè có trên cả hai nền tảng.** Hàm `cx` chỉ nối class, và Tailwind 4 xếp utility theo thứ tự cố định, nên class ghi đè nào đứng trước class mặc định của `Card` thì mất. Máy tính: 48 chỗ (`p-4` 40, `p-0` 4, `p-3` 2, `p-2` 2). Điện thoại: 38 chỗ `p-0`, 28 chỗ `p-3`/`p-3.5`, 23 chỗ màu (ví dụ thẻ câu sai mất viền đỏ, thẻ "Làm tiếp" mất màu nhấn).

| Component | Máy tính | Điện thoại | Giai đoạn |
| --- | --- | --- | --- |
| `Button` | Sửa: `shrink-0 whitespace-nowrap`; nút vô hiệu không có nền đặc; render `data-variant` | `md` đã cao 44px và là mặc định. Sửa: `sm` vẫn có vùng chạm ≥ 44px (`min-h-11`, hoặc dáng 36px trong vùng chạm 44px); nút chính không bao giờ dùng `sm`; `variant="danger"` dùng đúng; render `data-variant` | 1 |
| `IconButton` | Có (36px, dùng chuột) | **Thêm**: vùng chạm 44px, bắt buộc có `aria-label` | 1 |
| `Card` (`padding`, `tone`, `interactive`) | Sửa lỗi bỏ qua class ghi đè; `interactive` đã có (bỏ hiệu ứng nhô lên); thêm `padding` (`none` / `sm` / `md`) và `tone` | Sửa lỗi bỏ qua class ghi đè; thêm `padding`, `tone`; thêm `ListCard` cho danh sách có đường kẻ chạm mép | 1 |
| `PageHeader` + `BackLink` | Sửa `PageHeader`: slot `back`, slot `meta`, hai cỡ tiêu đề, khối nút không rơi dòng ở 1024. `BackLink` đưa từ kit ISTQB lên `components/ui` | Không cần: header của app đã có nút quay lại | 1 |
| `TabList` / `SegmentedControl` / `FilterChips` / `FilterBar` | Tách từ `Tabs` hiện tại; thêm `FilterBar` có thứ tự cố định | `Segmented` `min-h-11`, ô đang chọn nền `surface` chữ accent; `ChoiceChips` trong kit đổi tên thành `FilterChips` và đưa lên thư viện; thêm `HScroll`, `SubTabs` | 1 |
| `StatTile` / `Stat` / `StatStrip` | Sửa `StatTile`: cao đều, số cùng đường cơ sở; thêm `StatStrip` (một dòng 3–4 số) | `Stat`; thêm `StatStrip` | 1, 2 |
| `Callout`, `Panel`, `Meter`, `ScoreRing` | Đưa từ kit ISTQB máy tính lên `components/ui` | Đưa `Panel`, `Meter`, `ScoreRing`, `Callout`, `DateField` từ `web/src/lib/istqb-analysis/kit.tsx` lên `web/src/components`; thay `Callout` cục bộ ở `istqb/Result.tsx` | 1 |
| `ChoiceCard`, `Select`, `DateInput` | `ChoiceCard` hiện là hàm riêng trong `OnboardingPage.tsx`: đưa lên `components/ui`, căn trên; `Select` không để mũi tên đè chữ | `ChoiceCard` đang ở `en/journey/parts.tsx`: giữ, dùng chung khi cần | 1 |
| `Modal` / `ConfirmDialog` / `Sheet` | `Modal` giữ focus, đầu và hàng nút dính; `ConfirmDialog` thêm `cancelLabel`, giữ prop `danger` đang có | `Sheet`: tay nắm, vuốt xuống để đóng, nút đóng 44px, chuyển động mở/đóng | 1 |
| `ActionBar` | Nằm trong khung tập trung (GĐ2) | **Thêm**, gắn vào khung app ngay trên thanh tab | 1 |
| `EmptyState` / `ErrorState` / trạng thái đang tải | Có; prop hành động thành gần như bắt buộc | Mở rộng `Empty`; **thêm** `ErrorState` và `LoadingState` (skeleton) | 1 (dựng), 3 (áp dụng) |
| `ChartAxis` (trục và nhãn biểu đồ) | **Thêm** | **Thêm** | 1 |
| `NextStepCard` | **Thêm**; khi có bài dở, thẻ tự hiện "Làm tiếp" | **Thêm**; như máy tính | 2 |
| Khung tập trung | Bố cục `focus` của `Shell` | Header thu gọn trong `web/src/App.tsx` | 2 |
| `ExamKit` (`ExamHeader`, `QuestionNavigator`, `OptionList`, `useExamKeys`) | Tách từ màn thi ISTQB | Tách từ màn thi ISTQB | 2 (tách), 5 (OCP dùng) |
| `ReadingLayout` (mục lục, tiến độ đọc, nhớ chỗ đọc) | **Thêm** | **Thêm** | 2 (ISTQB), 5 (OCP) |
| `LibraryHeader` / `ContinueCard` | **Thêm** | **Thêm** | 4 |
| Trạng thái đồng bộ | Biểu tượng trên thanh trên | Một mô hình 4 trạng thái | 3 |

### 4.6 Mẫu màn hình

1. **Trang đầu của chế độ ("Hôm nay")**, theo thứ tự:
   - `NextStepCard` với một nút chính, nhãn nói rõ việc ("Học tiếp: Basic Greetings · 9 phút"). Khi có bài dở, chính thẻ này là thẻ "Làm tiếp"; không có thẻ "Làm tiếp" riêng. Bài dở khác hiện thành liên kết phụ trong thẻ;
   - Tiếng Anh: danh sách việc hôm nay ngay dưới `NextStepCard`, giữ "Đã xong x/y", thời lượng và nút bỏ qua; các hàng là nút phụ;
   - tiến độ gọn (`StatStrip`);
   - lối vào các phần.

   Không đặt bảng số dài hay form thiết lập dài ở đây. Thiết lập lần đầu là một dòng gọn, bấm mở Modal hoặc Sheet.
2. **Thư viện** (Nghe, Đọc, Truyện tương tác, VOA, Ngữ pháp, Phòng nói, Xưởng viết):
   - `ContinueCard`: bài dở, hoặc 1–3 bài gợi ý hợp trình độ, với một nút chính;
   - `FilterBar`: ô tìm, chip, "Lọc (n)";
   - danh sách.

   Số liệu chỉ một dòng. "Tạo bằng AI" là nút phụ.
3. **Màn làm bài** (thi, luyện, bài tập), theo khung ở việc 2.1:
   - chế độ tập trung;
   - máy tính, thanh trên mảnh: [Thoát] · tên đề · đồng hồ · "3/40 đã trả lời" · [Nộp bài] (luôn thấy, kiểu nút phụ);
   - máy tính: lưới câu bên phải giữ nguyên ở khổ từ 1024; hàng đáy Trước · Đánh dấu · Sau (nút chính), ở câu cuối Sau thành "Nộp bài";
   - điện thoại: đầu trang lùi · tên đề · đồng hồ; thanh đáy Trước · Đánh dấu · "5/40" · Sau, bấm "5/40" mở lưới câu có nút Nộp bài;
   - "Thoát" (và nút lùi trên điện thoại) mở cùng một hộp thoại: "Lưu và thoát" (mặc định) / "Hủy bài này" (kiểu nguy hiểm);
   - nội dung cỡ `body-read` (máy tính) hoặc `body-lg` (điện thoại); sang câu mới thì cuộn về đầu;
   - có phím tắt trên máy tính.
4. **Màn kết quả**, theo thứ tự:
   - điểm và một câu nhận xét;
   - nút chính "Xem lại N câu sai";
   - danh sách xem lại có lưới nhảy câu;
   - "Bước tiếp theo" (luyện phần yếu);
   - phần phân tích, gập lại.

   Việc cần AI là nút phụ, ghi "Cần mạng" khi ngoại tuyến.
5. **Bài đọc dài** dùng `ReadingLayout`:
   - mục lục gập được, thanh tiến độ đọc;
   - nhớ chỗ đọc ("Đọc tiếp từ mục 3");
   - nút "Luyện phần này" dính đáy;
   - vùng đọc rộng tối đa `max-w-reading`.
6. **Thanh hành động trên điện thoại** dùng `ActionBar`:
   - nền phẳng, sát thanh tab (hoặc sát đáy ở chế độ tập trung);
   - một nút chính bên phải, cao ≥ 48px.
7. **Trạng thái:**
   - Đang tải: skeleton theo hình nội dung.
   - Rỗng: giải thích, và một hành động chính nếu nền tảng đó làm được.
   - Lỗi: nói chuyện gì xảy ra, có nút "Thử lại".
   - Ngoại tuyến hoặc cần AI: báo trước; nút bị khóa có lý do.
8. **Hộp thoại xác nhận:**
   - Nút hủy mang tên rõ việc, ví dụ "Tiếp tục làm bài", không ghi "Hủy" khi hành động chính cũng là "Hủy bài".
   - Nút nguy hiểm màu danger; focus mặc định ở nút an toàn.

### 4.7 Tên gọi và lời chữ

Một file tên dùng chung cho cả hai bản, `src/shared/names.ts` (khung dựng ở việc 1.9, điền đủ ở việc 3.1), điện thoại import qua alias `@shared`. Mỗi tên xuất dạng `{ vi, en }`. Mọi nhãn điều hướng, tiêu đề trang, mục Learn hub và i18n lấy tên từ đây.

Trong tài liệu này, "bảng 4.7 (tên gọi)" là bảng dưới đây; "việc 4.7" là việc Từ vựng và ôn thẻ ở GĐ4.

| Chế độ | Khái niệm | Tên dùng (vi) | Tên dùng (en) | Không dùng (trong chế độ này) |
| --- | --- | --- | --- | --- |
| Chung | Trang đầu của mỗi chế độ | Hôm nay | Today | Tổng quan, Dashboard, Overview |
| Tiếng Anh | Trang `/journey` | Hành trình | Journey | Lộ trình học, Lộ trình & khóa học |
| Tiếng Anh | Kế hoạch dài hạn (roadmap) | Kế hoạch 12 tuần | 12-week plan | Lộ trình 12 tuần, lộ trình |
| Tiếng Anh | Giáo trình A1–C2 (`/journey/course`) | Giáo trình | Course | Lộ trình khóa học, Khóa học |
| Tiếng Anh | Đơn vị của giáo trình | Chương (unit), Bài (lesson) | Unit, Lesson | "Bài 1" cho chương |
| Tiếng Anh | Trình độ ngôn ngữ / cấp trò chơi | Trình độ (A1–C2) / Cấp | Level (A1–C2) / Rank | Level (trong giao diện tiếng Việt) |
| Tiếng Anh | Thẻ cần ôn hôm nay | thẻ cần ôn | cards due | due words, thẻ đến hạn |
| Tiếng Anh | Rạp phim / Truyện (`/cinema`, `/stories`) | Truyện tương tác | Interactive stories | Rạp phim, Phim ngắn, HẾT PHIM, Cinema Mode |
| Tiếng Anh | Coach | Huấn luyện AI (trang con: Thói quen học, Báo cáo, Lịch nhắc) | AI coach (Study habits, Reports, Reminders) | AI Coach (trong giao diện tiếng Việt), Báo cáo AI (là mục riêng) |
| Tiếng Anh | Tutor | Gia sư AI | AI tutor | |
| Tiếng Anh | Kỹ năng | Nghe, Nói, Đọc, Viết, Ngữ pháp, Từ vựng (phụ đề trang: Phòng nghe, Phòng nói, Phiêu lưu đọc, Xưởng viết, Vương quốc ngữ pháp) | Listening, Speaking, Reading, Writing, Grammar, Vocabulary | |
| Tiếng Anh | VOA | Khóa video VOA | VOA video course | VOA Let's Learn English (làm tên mục) |
| Tiếng Anh | Trang tiến độ (tab 5 điện thoại, mục Q2 máy tính) | Tiến độ | Progress | Thống kê (làm tên tab) |
| ISTQB | Trang `/istqb` | Hôm nay | Today | Thi thử, Tổng quan, Mock exams |
| ISTQB | Trang `/istqb/practice` (điện thoại) | Luyện thi | Practice | |
| ISTQB | Trang `/istqb/learn` | Bài học | Lessons | Lộ trình học |
| ISTQB | Trang `/istqb/glossary` | Thuật ngữ | Glossary | |
| ISTQB | Trang `/istqb/tutor` | Gia sư | Tutor | |
| ISTQB | Trang `/istqb/bank` | Ngân hàng câu hỏi | Question bank | |
| ISTQB | Trang `/istqb/dashboard` | Phân tích | Analytics | |
| ISTQB | Trang `/istqb/history` | Lịch sử | History | |
| ISTQB | Trang `/istqb/reports` | Báo cáo | Reports | |
| ISTQB | Báo cáo AI của một bài làm | Báo cáo đánh giá | Assessment report | Báo cáo AI |
| ISTQB | Tab 5 điện thoại (Lịch sử + Phân tích + Báo cáo) | Tiến độ | Progress | |
| ISTQB | Thang mức sẵn sàng | Chưa sẵn sàng · Sát ngưỡng · Gần đạt · Có thể đạt | Not ready · Borderline · Close · Likely to pass | |
| ISTQB | Cấp K | K1 · Nhớ, K2 · Hiểu, K3 · Áp dụng | K1 · Remember, K2 · Understand, K3 · Apply | |
| Lập trình | Trang `/code` | Hôm nay | Today | Lộ trình Java, Tổng quan |
| Lập trình | Khóa học Java (bản đồ bài tập) | Khóa Java | Java course | Khoá Java, Lộ trình Java |
| Lập trình | Bài học OCP (tab điện thoại `/code/learn`) | Bài OCP | OCP lessons | Bài học (làm tên tab) |
| Lập trình | Trang `/code/cert` | Chứng chỉ OCP | OCP certification | |
| Lập trình | Bài xếp lớp | Xếp lớp | Placement | |
| Chung | Đi tiếp | Học tiếp (bài học), Làm tiếp (bài thi, bài tập dở) | Continue | |
| Chung | Mất mạng | Ngoại tuyến | Offline | Offline (trong giao diện tiếng Việt) |
| Chung | Cần mạng | Cần mạng | Needs internet | |
| Chung | Khoảng ôn | 1 phút, 6 phút, 10 phút, 8 ngày | 1 min, 6 min, 10 min, 8 days | 1m, 6m, 10m, 8d |
| Chung | Thương hiệu | B&T English | B&T English | Lingua Quest |
| Chung | Chính tả | khóa, xóa, hóa, tùy, hòa | | khoá, xoá, hoá, tuỳ, hoà |

Quy tắc:
- Nhãn điều hướng trùng tiêu đề trang, và tên trên máy tính trùng tên trên điện thoại.
- Tên cấm chỉ cấm trong chế độ ghi ở cột đầu, và chỉ cho đúng khái niệm ở dòng đó. Ví dụ "Tổng quan" bị cấm làm tên trang đầu, nhưng tab con "Tổng quan" trong trang Phân tích hay Từ vựng vẫn dùng được (ghi vào danh sách cho phép của `ui_names_scan.py`). Ví dụ "Lộ trình học" bị cấm ở ISTQB và ở Tiếng Anh (cho `/journey`), nhưng "Lộ trình phát âm" vẫn được dùng.
- Khung giao diện (nút, nhãn, hướng dẫn) bằng tiếng Việt khi giao diện là tiếng Việt. Nội dung học (câu, đoạn văn, đề tiếng Anh) giữ nguyên.
- **Chuỗi sinh ra từ code.** Chuỗi sinh ở `src/core`, `main` hay `web/src/lib` mà được lưu lại hoặc được so bằng regex (ví dụ "Review 12 due words" trong kế hoạch ngày, mã khoảng ôn "1m", mô tả "AI Coach · …") thì giữ nguyên từng byte ở nguồn. Dịch lúc hiển thị bằng hàm ở tầng giao diện (`displayPlanTitle`, `formatIntervalVi`), có unit test ở cả hai nền tảng.
- Không hiện khóa nội bộ (`istqb_exam`) hay thuật ngữ lập trình (`localStorage`) ra giao diện.
- Câu lỗi viết cho người học: chuyện gì xảy ra, và bấm gì để tiếp.
- Kiểm bằng `scripts/ui_names_scan.py` (việc 0.4): khớp nguyên từ trong chuỗi TSX và chữ trong JSX, theo từng chế độ, cho cả hai ngôn ngữ; bỏ qua `content`, `data`, test và chú thích; có danh sách cho phép.

## 5. Lộ trình theo giai đoạn

Cách đọc:
- Trước khi làm một giai đoạn, đọc mục 1 (chỉ tiêu), phần "Cách đọc" này, mục 6 (những việc không làm), mục 7 (rủi ro chung) cùng mục của giai đoạn đó.
- Mỗi việc (ví dụ 1.3) là một hoặc vài **lát cắt** nhỏ, mỗi lát một commit.
- Dòng "Phát hiện" liệt kê mã trong `findings.json`, nơi có bằng chứng, ảnh và đề xuất chi tiết. Người làm phải đọc các mã này trước khi sửa. Ảnh bằng chứng mở ở gốc bằng chứng (mục 2.1). Khi PLAN và đề xuất trong một phát hiện khác nhau, làm theo PLAN.
- Dòng "Test sẽ phải sửa có chủ đích" liệt kê test sẽ đỏ vì thay đổi đã định. Sửa test đó trong cùng lát, theo bảng 4.7 (tên gọi) hoặc theo mô tả của việc, và ghi lý do vào commit. Test đỏ không có trong danh sách là lỗi thật.
- **Thứ tự làm theo prompt B của giai đoạn** (PROMPT.md), khớp với bảng phần phát hành ở mục 0. Số thứ tự của việc chỉ là mã, không phải thứ tự làm.
- GĐ1, GĐ2 và GĐ3 chia thành các phần (1a, 1b, 1c, 2a, 2b, 3a, 3b). Mỗi phần có tiêu chí con, một mốc trong PROGRESS.md, một lượt duyệt C và một lần phát hành bắt buộc.
- **Cổng phát hành chung.** Mọi lần phát hành, kể cả giữa giai đoạn, qua cùng một cổng: cổng kiểm tra xanh (gồm `npm run test:phone` từ GĐ2), so ảnh với mốc gần nhất, người duyệt độc lập (PROMPT.md, mục C) duyệt các màn đổi, và làm thử bài luyện 5 câu bằng Playwright trên bản build (dữ liệu tạm).
- Ngày thi (Q5): trong 7 ngày trước ngày thi không phát hành thay đổi nào ở màn thi hay điều hướng ISTQB.
- Mỗi giai đoạn chỉ xong khi đạt tiêu chí hoàn thành, đã xem ảnh sau và đã được người duyệt độc lập duyệt.

### Giai đoạn 0 – Lưới an toàn và thước đo

**Mục tiêu.** Có công cụ chụp ảnh, đo giao diện và test điện thoại, chạy lại được bằng một lệnh, cùng bộ ảnh "trước" làm mốc. Từ GĐ1 trở đi, mọi thay đổi được kiểm bằng ảnh và con số chứ không bằng cảm giác. Đây là cách trực tiếp để không lặp lại lỗi của bản 1.45.5.

**Đầu vào.**
- `docs/ux-upgrade/harness/` chứa các script tạm đã dùng cho đợt rà soát. README trong đó ghi cách chạy và các lỗi đã biết.
- Các script `.ts` và `.cjs` trong đó mang thêm đuôi `.txt` để lint của repo không quét chúng. Không bỏ đuôi `.txt` của các file này; chép sang chỗ mới rồi mới đổi tên.
- Không sửa `eslint.config.mjs` (file dùng chung với các phiên khác). File trong `scripts/` vẫn bị ESLint bỏ qua như hiện nay.
- Ảnh bằng chứng của đợt rà soát ở `%LOCALAPPDATA%\bt-ui-baseline\audit-2026-12-08\` (mục 2.1).

**Thứ tự làm.** 0.7 → 0.1 → 0.2 → 0.9 → 0.3 → 0.4 → 0.8 → 0.5 → 0.6 → 0.10. PROGRESS.md (0.7) có trước, để ghi trạng thái trước mỗi lệnh chạy lâu (PROMPT.md A §8); số mốc và ảnh mốc điền vào sau, ở 0.5.

#### 0.1 Harness chụp máy tính
- Tạo `tests/visual/desktop.spec.ts` và `playwright.visual.config.ts`, dựa trên `harness/desktop-shots*.spec.ts`.
  - `testDir: tests/visual`; `outputDir: 'test-results/ui-shots/.pw-output'`. Không để `outputDir` mặc định: Playwright xóa thư mục đó mỗi lần chạy.
  - Không chạy trong `npm run test:e2e`.
  - Thêm `tests/visual/**/*` và `tests/phone/**/*` vào `include` của `tsconfig.e2e.json` để được typecheck và lint.
- Sửa các lỗi đã biết:
  - đặt `appMode` trước mỗi nhóm route;
  - dùng id bài học thật;
  - nộp bài ISTQB (có trả lời câu) trước khi chụp kết quả và ngân hàng câu.
- **Ảnh ổn định giữa hai lần chụp.**
  - Móc chỉ dùng cho test: biến `LQ_E2E_SEED` và `LQ_E2E_NOW`, chỉ đọc khi `LQ_E2E=1` và app chưa đóng gói (`!app.isPackaged`). Khi có, phần main của module truyền `rng` có seed vào các service đang nhận `rng` (ISTQB: `service.ts`, `glossary.ts`; Code: `cert.ts`) và cố định ngày dùng cho kế hoạch ngày và giờ bắt đầu bài. Người dùng không thấy gì; móc này là ngoại lệ ghi ở mục 6.
  - Trước mỗi ảnh: bỏ focus khỏi phần tử đang chọn và dời chuột ra ngoài vùng nội dung.
  - Danh sách vùng che `MASKS` (ngày giờ, đồng hồ, chuỗi ngày) truyền vào `screenshot({ mask })`.
  - Ghi phiên bản Electron và trình duyệt vào manifest; `--compare` từ chối so hai bộ ảnh khác phiên bản.
- **Biến điều khiển** (dùng chung cho cả 0.1 và 0.2):
  - `UI_SHOTS_OUT=<thư mục>`: nơi ghi ảnh, mặc định `test-results/ui-shots/current/`;
  - `UI_SHOTS_ONLY=<regex>`: chỉ chụp các màn khớp tên;
  - `SIZES`, `THEMES`, `LANG`: chọn cỡ, giao diện, ngôn ngữ trong bảng ma trận;
  - `UI_SHOTS_FULL=1`: chụp thêm bộ mở rộng.
- Lệnh `npm run ui:shots`: build rồi chụp, xong thì tự chạy `ui_sheet.py` (cắt ảnh dài, `index.md`, tấm tổng hợp). Ghi giờ build và sha của HEAD vào `index.md`.

**Bảng ma trận chụp** (bảng duy nhất; PROMPT.md mục 7, việc 6.5 và prompt C trỏ về đây):

| Bộ | Nền tảng | Cỡ, giao diện, ngôn ngữ | Màn |
| --- | --- | --- | --- |
| Chuẩn (mọi lát cắt) | Máy tính | tối 1280×800 (cả trang), sáng 1280×800, tối 1024×680, sáng 1024×680 | Mọi màn |
| Chuẩn (mọi lát cắt) | Điện thoại | tối 390×844 (cả trang), sáng 390×844, tối 320×568 | Mọi màn, kể cả các sheet của màn thi |
| Mở rộng (`UI_SHOTS_FULL=1`, cuối giai đoạn và GĐ6) | Máy tính | tối 880×680 | Mọi màn |
| Mở rộng | Máy tính | tối và sáng 1600×900 | Khung app và trang chủ ba chế độ |
| Mở rộng | Máy tính | giao diện tiếng Anh, tối 1024×680 | Mọi màn |
| Mở rộng | Điện thoại | sáng 320×568 | Mọi màn |
| Mở rộng | Điện thoại | giao diện tiếng Anh, tối 390×844 | Mọi màn |
| Mở rộng | Điện thoại | cỡ chữ 0,9 ("Nhỏ") và 1,3 ("Rất lớn"), tối 390×844 và 320×568 | Trang đầu ba chế độ, Learn hub, màn thi ISTQB, Ôn thẻ, Cài đặt |
| Trạng thái (chụp trong bộ chuẩn) | Cả hai | hậu tố `__loading`, `__notfound`, `__focus`; điện thoại thêm `__offline`, `__sync-error`, `__pending` | Theo danh sách ở 0.2 và 0.9 |

- Bộ chuẩn chụp xong trong 10 phút cho mỗi nền tảng; có cờ `--no-build` để chụp lại mà không build.
- Tên ảnh: `<chế độ>__<màn>__<giao diện>-<cỡ>.png`; hậu tố `-tall` là ảnh cả trang; `_p1`, `_p2`… là phần cắt.

Test sẽ phải sửa có chủ đích: không có. Test ảnh không chạy trong `npm run test:e2e`; móc `LQ_E2E_SEED`/`LQ_E2E_NOW` không đổi hành vi khi thiếu biến, nên e2e hiện có phải vẫn xanh.

Phát hiện: (không)

#### 0.2 Harness chụp điện thoại
- Tạo `scripts/ui-shots-phone.cjs`, dựa trên `harness/phone-shots*.cjs`. Lấy playwright từ gốc repo bằng `require.resolve`.
- **Build riêng, không đụng bản của phiên khác.**
  - Build bằng `vite build --config web/vite.config.ts --outDir test-results/ui-shots/.web-dist --emptyOutDir`.
  - Preview bằng `vite preview --config web/vite.config.ts --outDir test-results/ui-shots/.web-dist --host 127.0.0.1 --port <cổng trống> --strictPort`; lấy cổng trống bằng `net.createServer().listen(0)`, đợi tới khi nhận HTTP 200.
  - Tắt server (cả cây tiến trình) trong `finally` và khi bị ngắt.
  - Có cờ `--no-build`.
  - Không bao giờ ghi vào `web/dist`, không chạy `npm run web:build` và không dùng cổng 5180 (phiên khác đang phục vụ điện thoại của bạn ở đó).
- **Máy chủ giả.**
  - `route.fulfill` cho `/rest/v1`, `/auth/v1`, `/functions/v1`, `/storage/v1` trên tên miền giả, trả dữ liệu mẫu (việc 0.9), với phiên đăng nhập giả. Dựa trên `tests/helpers/fakeCloud.ts` nếu dùng lại được.
  - Ảnh mặc định ở trạng thái đã đồng bộ: không có dải lỗi đồng bộ hay dấu ⚠.
  - Biến thể có tên riêng: `__offline` (`context.setOffline(true)`), `__sync-error` (HTTP 500), `__pending` (có việc chờ gửi), `__loading` (trả lời chậm). Chụp các biến thể này cho Hôm nay, Cài đặt và một màn ISTQB.
  - Sửa `harness/README.md`: dải vàng trong ảnh của đợt rà soát là lỗi đồng bộ (máy chủ không trả lời), không phải mất mạng thật.
- **Ảnh ổn định:** seed `Math.random` và đặt `page.clock` (giờ cố định) qua `addInitScript`; bỏ focus và dời chuột trước mỗi ảnh (đóng sheet bằng cách bấm nền, không bấm Escape); dùng chung `MASKS`.
- **Sửa lỗi harness như bên máy tính:**
  - id bài học thật (`a1-basic-greetings`, không phải id chương);
  - route unit test có tham số unit và cấp;
  - chọn đáp án rồi mới nộp, trước khi chụp kết quả và lịch sử. Chọn đáp án theo role hoặc `aria-pressed` trong vùng câu hỏi, không thêm `data-testid` vào `web/`.
- Chụp theo bảng ma trận ở 0.1, cho **mọi** màn, kể cả các sheet của màn thi.
- Kết quả: lệnh `npm run ui:shots:phone`, nhận cùng các biến `UI_SHOTS_OUT`, `UI_SHOTS_ONLY`, `SIZES`, `THEMES`, `LANG`, `UI_SHOTS_FULL`; xong thì tự chạy `ui_sheet.py`.

Test sẽ phải sửa có chủ đích: không có (công cụ mới, không đổi `web/`).

Phát hiện: (không)

#### 0.3 Tấm tổng hợp và so sánh ảnh
- Tạo `scripts/ui_sheet.py`, dựa trên `harness/postprocess.py`: cắt ảnh dài thành `_p1`, `_p2`…, lập `index.md` có số đo, và làm tấm tổng hợp.
- Thêm chế độ `--compare <trước> <sau>`:
  - liệt kê màn có điểm ảnh thay đổi trên ngưỡng, bỏ qua vùng trong `MASKS`;
  - xếp các màn đổi theo chênh lệch `layoutProbe` (vị trí tiêu đề, nút, thẻ);
  - tạo ảnh ghép trước/sau cho các màn đó.
- **So với mốc gần nhất**: ảnh đầu giai đoạn (hoặc đầu phần), hoặc lần chụp đủ gần nhất trong giai đoạn. Mốc GĐ0 chỉ dùng cho bảng chỉ tiêu ở mục 1 và cho GĐ6.

Test sẽ phải sửa có chủ đích: không có (script mới).

Phát hiện: (không)

#### 0.4 Số đo
- Tạo `scripts/ui_census.py` và `scripts/ui_contrast.py`, dựa trên `harness/census.py` và `harness/contrast.py`.
- `ui_contrast.py`:
  - đọc token thẳng từ hai file CSS, màu nhấn từng chế độ từ `src/shared/modeAccents.ts` (trước khi file này có ở việc 1.1 thì đọc `modeHome.look`) và ba theme của trình đọc;
  - kiểm đúng danh sách cặp màu ở mục 4.1.
- Chữ dưới 12px (trong harness 0.1 và 0.2):
  - tính theo cỡ hiển thị thật; với chữ SVG lấy `fontSize × getScreenCTM().a`; dùng `getClientRects()` thay cho `offsetParent`;
  - quét `document.body`, gồm cả portal (hộp thoại, sheet) và khung app.
- `ui_census.py`:
  - thẻ tự dựng nhận theo tập class (`rounded-*` bất kỳ hoặc token bo góc + `border` + `border-line*` + `bg-surface*`/`bg-layer`), không phụ thuộc thứ tự hay tên bo góc; bỏ qua `components/ui` và `components/learning`;
  - bộ đếm mới: `Card` mang class `p-`/`py-`/`bg-`/`border-`; thanh đáy tự dựng (`sticky…bottom-`, `fixed…bottom-0`); `backdrop-blur`; `window.scrollTo` (điện thoại); cỡ Tailwind mặc định chưa có vai trò (mục 4.2); tên bo góc cũ (mục 4.4); màn lỗi tự dựng;
  - in cả số thô lẫn số ngoài danh sách cho phép.
- **Danh sách cho phép** `scripts/ui_allowlist.json`: ghi từng file kèm lý do. Ví dụ: manifest `modeHome.look` (trước khi chuyển sang `modeAccents.ts`), hình minh họa (`grammar/art.tsx`, `game` Landmarks/AchievementsGrid/`meta.ts`, `cinema/**`, `web/src/screens/en/stories/**`, `BrandMark`, `RewardCelebration`), bảng màu cú pháp của `JavaCode.tsx`, ô chọn màu nhấn trong `GeneralSettings.tsx`, nhãn thanh tab 11px của điện thoại, các component bên trong ExamKit.
- **`layoutProbe()`** trong cả hai harness, ghi vào manifest của từng ảnh (Button render `data-variant` ở việc 1.2; trước đó probe nhận nút chính theo class):
  - số nút chính và vị trí nút chính đầu tiên;
  - vị trí thẻ đầu tiên;
  - thanh bên có tràn không (`scrollHeight > clientHeight`);
  - tỉ lệ khung app so với vùng làm bài;
  - số vùng cuộn lồng nhau;
  - số nút gãy dòng (nhãn có hơn một dòng);
  - số hàng của mỗi thanh tab;
  - chênh chiều cao `StatTile` trong cùng hàng;
  - lề trái của tiêu đề trang so với cột nội dung.
- **Quét tên gọi** `scripts/ui_names_scan.py`:
  - khớp nguyên từ (Unicode) trong chuỗi TSX và chữ trong JSX;
  - bỏ qua `src/content/**`, `data/**`, test và chú thích;
  - bảng tên cấm lấy từ bảng 4.7 (tên gọi), theo từng chế độ, cho cả hai ngôn ngữ;
  - có danh sách cho phép; in số theo từng file.
- Kết quả: lệnh `npm run ui:metrics`, in các dòng của mục 1 đo bằng `ui_contrast`, `ui_census`, `ui_names_scan` và harness. Dòng "kiểm tay" không in mà ghi vào PROGRESS.md.

Test sẽ phải sửa có chủ đích: không có (script mới).

Phát hiện: (không)

#### 0.5 Chụp mốc
- Chạy 0.1–0.4 trên bản hiện tại với `UI_SHOTS_FULL=1`, ảnh ra `test-results/ui-shots/baseline/`.
- Chép **đủ** bộ mốc (ảnh, phần cắt, `index.md`, manifest, tấm tổng hợp) sang `%LOCALAPPDATA%\bt-ui-baseline\gd0\`, vì `test-results/` có thể bị xóa. Ghi đường dẫn vào PROGRESS.md mục "Ảnh của giai đoạn".
- Đo lại các số ở mục 1 theo cách đo mới (chữ dưới 12px, vùng chạm và thẻ tự dựng thay đổi so với số của đợt rà soát), ghi vào PROGRESS.md và cập nhật cột "Hiện tại" của mục 1 trong cùng commit.
- Ghi số đếm mốc của `ui:metrics` vào `scripts/ui_metrics_baseline.json` (việc 1.8 dùng làm mốc chỉ cho giảm).

Test sẽ phải sửa có chủ đích: không có.

Phát hiện: (không)

#### 0.6 Cập nhật luật module
- Sửa `docs/MODULE_GUIDE.md`, đoạn thiết kế trong §4 (Renderer). Bỏ các câu đã sai:
  - "giao diện tối cao cấp";
  - class `bg-accent-gradient` (không còn tồn tại);
  - "animation dùng framer-motion" (bản điện thoại không dùng).
- Thay bằng luật ở mục 3 và 4 của PLAN này.

Test sẽ phải sửa có chủ đích: không có (chỉ sửa tài liệu).

Phát hiện: (không)

#### 0.7 Trí nhớ ngoài
- Tạo `docs/ux-upgrade/PROGRESS.md` theo khung trong PROMPT.md.
- Ghi vào đó câu trả lời Q1–Q5, đường dẫn gốc bằng chứng, thư mục mốc GĐ0 và ngày thi đọc được từ app (Q5). Làm đầu tiên trong GĐ0.

Test sẽ phải sửa có chủ đích: không có (chỉ tạo tài liệu).

Phát hiện: (không)

#### 0.8 Test cho điện thoại
- Thêm `playwright.phone.config.ts`:
  - `testDir: tests/phone`, `outputDir: 'test-results/phone-artifacts'`;
  - trình duyệt msedge, khổ 390×844, chế độ di động;
  - server riêng như 0.2 (build vào thư mục riêng, cổng trống, không dùng 5180);
  - máy chủ giả và phiên giả như 0.2.
- Thêm lệnh `npm run test:phone`. Lệnh này vào cổng kiểm tra từ GĐ2.
- Test đầu tiên: mỗi chế độ một test mở trang đầu và các tab; một lượt luyện ISTQB 5 câu (chọn đáp án theo role hoặc `aria-pressed`, nộp bài, kết quả có 5 câu).
- Các giai đoạn sau thêm test vào đây: GĐ2 (luồng thi, thoát và làm tiếp, mất mạng), GĐ3 (chuyển hướng đường dẫn cũ), GĐ5 (làm tiếp bài luyện OCP).

Test sẽ phải sửa có chủ đích: không có; đây là test mới.

Phát hiện: (không)

#### 0.9 Dữ liệu chụp và màn bổ sung
- **Bộ "đang ôn" ISTQB cố định** (cả hai nền tảng):
  - 4 đề chuẩn 40 câu đã nộp, đúng 55/62/66/70%, các chương đúng không đều;
  - 3 phiên luyện thích ứng;
  - vài câu gắn cờ;
  - 1 bài làm dở;
  - ngày thi sau 30 ngày;
  - mục tiêu ngày làm được một phần.
- **Gói đề mẫu giả:** dựng gói như trong `tests/integration/istqb-vi-exam.test.ts` (câu bịa), đặt vào `istqb-packs` của thư mục dữ liệu tạm. Không chép gói thật trong `%APPDATA%\Lingua Quest\istqb-packs`. Chụp thẻ đề mẫu, một câu và trang kết quả.
- **Dữ liệu Tiếng Anh và Code:** thẻ đến hạn, kế hoạch hôm nay, kết quả IELTS, kết quả OCP và bài viết có kết quả.
- **Tên ảnh cố định cho từng trạng thái ISTQB:** `istqb__home-empty`, `istqb__home-running`, `istqb__home-after-exams`, `istqb__result-locked`, `istqb__result-ok`. Tạo lại đủ các tên trong `desktop-extra/` và `phone-extra/` của đợt rà soát (ví dụ `history-with-data`, `dashboard-with-data`, `bank-unlocked`, `result-explain-open`, `exam-grid-sheet`, `exam-submit-confirm`, `practice-idle`, `shared__modal-add-word`). Màn nào không tạo lại được thì ghi tên cũ → tên mới vào PROGRESS.md.
- **Màn còn thiếu, chụp thêm:**
  - đủ 8 bước onboarding trên hai nền tảng (điền tên, chọn sở thích trước khi bấm "Tiếp") và bài học đầu tiên sau onboarding;
  - trạng thái `__loading`, `__notfound` (id giả, ví dụ `/journey/lesson/khong-co`, `/istqb/result/0`) và `__focus` (sau vài lần bấm Tab ở trang chủ, thanh bên, menu chế độ, màn thi);
  - sách EPUB: nhập sách như `tests/e2e/reading-books`, chụp trang sách và trình đọc;
  - trang kết quả IELTS và OCP trên hai nền tảng; kết quả bài viết trên điện thoại; trang chi tiết báo cáo (`/istqb/reports/:id`, `/coach/reports/:id`, điện thoại `/istqb/reports/new`, `/r/:key`);
  - điện thoại: `/code/mock/run`, `/vocab/word/:key`, `/vocab/edit/:key`, màn Setup, bước nhập mã khi đăng nhập;
  - lỗi khởi động, ErrorBoundary, DataRecoveryNotice và banner cập nhật: mở qua route chỉ có khi `LQ_E2E=1`, hoặc ghi lý do bỏ qua vào PROGRESS.md;
  - các hộp thoại xác nhận của màn thi ISTQB.

Test sẽ phải sửa có chủ đích: không có. Route chỉ có khi `LQ_E2E=1` không đổi hành vi bản cài.

Phát hiện: (không)

#### 0.10 Ghi chú phát hành cho điện thoại
- `scripts/ios_publish.py` nhận ghi chú phát hành tiếng Việt và ghi vào phần thân release `ios` và trường `localizedDescription` trong `altstore.json`.
- Banner cập nhật trên điện thoại hiện ghi chú này ở việc 3.8.

Test sẽ phải sửa có chủ đích: không có (chỉ sửa `scripts/ios_publish.py`).

Phát hiện: (không)

**Tiêu chí hoàn thành.**
- Hai lệnh chụp chạy từ đầu tới cuối không cần thao tác tay. Bộ chuẩn xong trong 10 phút mỗi nền tảng. Ảnh phủ:
  - 81 màn máy tính và 73 màn điện thoại của đợt rà soát, cùng các sheet của màn thi;
  - danh sách màn bổ sung ở 0.9 (màn bỏ qua có lý do trong PROGRESS.md);
  - trang ISTQB ở 5 trạng thái có tên cố định, bằng bộ "đang ôn";
  - trang chủ Tiếng Anh không bị chuyển sang chế độ khác.
- Ảnh điện thoại mặc định không có dải lỗi đồng bộ hay dấu ⚠; các biến thể `__offline`, `__sync-error`, `__pending`, `__loading` có ảnh riêng.
- Chụp hai lần liền rồi chạy `--compare`: không có màn nào khác nhau ngoài vùng trong `MASKS`.
- `ui:metrics` in đủ các dòng của mục 1 đo được bằng công cụ; dòng "kiểm tay" có kết quả trong PROGRESS.md. Số mốc đã ghi và cột "Hiện tại" của mục 1 đã cập nhật.
- Mọi đường dẫn ảnh trong `findings.json` mở được ở gốc bằng chứng.
- `npm run test:phone` xanh. typecheck, lint, vitest và e2e đều xanh. Người dùng không nhìn thấy thay đổi nào.

**Phát hành.** Không có. Chỉ commit công cụ, tài liệu (kể cả thư mục `docs/ux-upgrade/`) và móc chỉ dùng cho test (mục 6).

**Rủi ro.**
- Ảnh có thể khác nhau giữa hai lần chụp vì ngày giờ, đề xáo ngẫu nhiên hay hoạt ảnh. Dùng móc seed và ngày (0.1), `page.clock` và seed trên điện thoại (0.2), `MASKS`, và chỉ chụp khi màn đứng yên.
- Chụp toàn bộ mất nhiều phút. Có `UI_SHOTS_ONLY`, `SIZES`, `THEMES` để chụp nhanh từng lát cắt.
- Build điện thoại vào `web/dist` hay dùng cổng 5180 sẽ thay bản đang chạy của phiên khác. Chỉ dùng thư mục build và cổng riêng (0.2).

### Giai đoạn 1 – Nền móng: màu, chữ, bố cục, component

**Mục tiêu.** Sửa một lần ở token và component dùng chung để mọi màn đẹp lên cùng lúc:
- chữ đọc được, tương phản đạt;
- nút trên điện thoại đủ lớn, thanh đáy sát thanh tab;
- khối thẳng hàng;
- biểu đồ IELTS đọc được.

Giai đoạn này không sắp xếp lại nội dung của màn nào.

**Phạm vi.**
- Hai file `styles.css`; `src/shared/modeAccents.ts` và `src/shared/names.ts` (mới).
- Thư mục `src/renderer/src/components/ui/` và `components/learning/`.
- `web/src/components/ui.tsx` (và file tách ra từ đó), `web/src/lib/scroll.ts`, `useOnline()`.
- `web/src/App.tsx`: phần đệm của `<main>`, chỗ cho `ActionBar`, hiệu ứng theme và `data-mode`.
- `src/main/index.ts`: chỉ `useContentSize` của cửa sổ (việc 1.4).
- Các component biểu đồ.
- Sửa cơ học trong các màn:
  - thay cỡ chữ tùy ý, và cỡ Tailwind mặc định trùng một vai trò (bảng ở mục 4.2);
  - đổi tên bo góc theo bảng ở mục 4.4;
  - bỏ class ghi đè trên `Card` ở **cả hai nền tảng**, chuyển sang prop;
  - thay thanh đáy tự dựng, thay hàng lọc bằng `FilterBar`;
  - thay 6 chỗ `window.scrollTo` trên điện thoại.

**Ba phần phát hành.**

| Phần | Việc | Tiêu chí con |
| --- | --- | --- |
| GĐ1a | 1.1 → 1.2 → 1.8 → 1.3 | Tương phản, thang chữ, nút không gãy dòng, cỡ nút điện thoại, biểu đồ IELTS; cơ chế chỉ cho giảm chạy |
| GĐ1b | 1.6 → 1.7 | Component điện thoại, `Card` điện thoại, `ActionBar` |
| GĐ1c | 1.4 → 1.5 → 1.9 | Bố cục trang máy tính, `Card` máy tính, component máy tính, khung tên gọi, cuộn về đầu, `useOnline()` |

#### 1.1 Màu, tương phản, bo góc và màu từng chế độ
- Sửa token theo bảng 4.1 ở cả hai file CSS. CEFR, ember và theme trình đọc chỉ có ở máy tính.
- Sửa `--faint` của ba theme trình đọc (`READER_THEMES`) theo bảng 4.1.
- Thêm `--line-control` cho viền ô nhập, checkbox, radio, công tắc, segmented. Thêm `--disabled`.
- Ở giao diện sáng, thẻ luôn có viền.
- Thay `text-white` trên nền màu nhấn bằng `text-accent-ink`: nút ghi âm, ô số câu đã làm. Nhãn trên ảnh dùng kiểu "trên ảnh" cố định.
- Màu từng chế độ (mục 4.1): tạo `src/shared/modeAccents.ts`; ba manifest `modeHome.look` import từ đây; điện thoại dùng luật CSS `:root[data-mode=…]`, đặt `dataset.mode` trong cùng hiệu ứng với theme; Tiếng Anh trên điện thoại giữ màu xanh mặc định.
- **Token bo góc** (chuyển từ 1.4 sang đây): khai báo `--radius-control`, `--radius-card` ở cả hai file CSS; giữ biến cũ, gán bằng giá trị theo vai trò. Đổi tên class theo bảng ở mục 4.4 trong một commit, chạy `ui_census.py` trước và sau trong cùng commit, rồi so ảnh toàn bộ.

Test sẽ phải sửa có chủ đích: `tests/e2e/routes.spec.ts:118` chọn `'[data-testid="vocab-stats"] .rounded-2xl'`. Đổi sang `data-testid` **trước** khi đổi tên bo góc.

Phát hiện: d-cross-08, p-cross-06, d-shell-ds-05, d-en-home-10, d-istqb-22, d-code-08, d-en-receptive-07, p-code-18, p-shell-core-10, p-istqb-16, p-cross-17, d-en-productive-07, d-cross-17, p-cross-10, p-istqb-22, p-code-15, d-shell-ds-15

#### 1.2 Thang chữ, chữ code và cỡ nút
- Khai báo thang chữ ở mục 4.2 trong cả hai file CSS, bằng rem, kể cả `body-read` (máy tính). Không đổi `font-size` của `html`.
- Điện thoại:
  - `body` dùng `font-size: var(--text-body)` và line-height theo token, không để cố định 15px;
  - `caption` không dưới `max(12px, 0.75rem)`;
  - áp lựa chọn cỡ chữ của người học cho cả nhãn tab và chữ biểu đồ;
  - mức "Nhỏ" không làm ô nhập dưới 16px.
- `pre` và `code` dùng font code thật.
- Thay cỡ chữ theo bảng "Cỡ Tailwind mặc định" ở mục 4.2:
  - mọi cỡ tùy ý → vai trò gần nhất (11px → `caption`; 13px → `footnote`);
  - máy tính: `text-xs` → `caption`, `text-sm` → `body`, `text-base` → `body-lg`, `text-xl` → `subtitle`;
  - điện thoại: `text-xs` → `caption`, `text-xl` → `subtitle`, `text-2xl` → `title`;
  - các cỡ Tailwind khác giữ nguyên tới giai đoạn làm lại màn đó.
- Chữ nội dung học trên điện thoại (câu ví dụ, phiên âm) lên `body`.
- **Nút** (làm ở đây, trước lần phát hành 1a):
  - máy tính: `Button` có `shrink-0 whitespace-nowrap`; nút ghost hoặc secondary khi vô hiệu không có nền đặc;
  - điện thoại: nút `sm` vẫn có vùng chạm ≥ 44px; nút chính không dùng cỡ `sm`; `Segmented` có `min-h-11`;
  - `Button` hai bản render `data-variant` để `layoutProbe` đếm nút chính.

Test sẽ phải sửa có chủ đích: không dự kiến test nào đỏ. Ảnh trong `docs/screenshots/` do `routes.spec.ts` chụp lại sẽ đổi.

Phát hiện: d-cross-07, d-shell-ds-03, p-cross-05, p-shell-core-09, d-code-01, p-code-01, p-cross-21, p-en-a-06, d-en-receptive-03, p-cross-04

#### 1.3 Biểu đồ và hình SVG có chữ (có P0)
- Một helper trục và nhãn (`ChartAxis`) cho mọi biểu đồ SVG: chữ ≥ 12px **theo cỡ hiển thị thật**, màu `--muted`, cỡ chữ không phóng to hay co lại theo bề rộng khung.
- **P0:** biểu đồ đề IELTS Writing Task 1, ở `src/modules/ielts/renderer/components/ChartView.tsx` và `web/src/screens/en/ielts/ChartView.tsx`. Nhãn trục phải đúng giá trị gốc, không làm tròn lệch; chữ đọc được ở 1024 và 390. Đề bài phải đọc được số liệu thì mới làm bài được.
- Màu dữ liệu của `ChartView` chuyển sang token (`--chart-1`…), bỏ mã hex.
- Lịch nhiệt chiếm đủ thẻ; nhãn mục tiêu không đè cột hôm nay; nhãn radar không đè điểm.
- Biểu đồ dự báo 14 ngày không cắt số ở 1024. Biểu đồ xu hướng chỉ có một điểm không chiếm cả khung.
- Bản đồ Phiêu lưu: chữ ≥ 12px theo cỡ hiển thị thật.

Test sẽ phải sửa có chủ đích: không dự kiến.

Phát hiện: d-en-productive-01, d-en-home-14, p-en-b-12, d-en-receptive-06, d-en-productive-17, d-en-home-11

#### 1.4 Bố cục trang trên máy tính
- `PageHeader` có:
  - slot `back`: `BackLink` chung, nhãn là tên trang cha, mũi tên thẳng mép tiêu đề;
  - slot `meta`;
  - tiêu đề `title` cho trang chính, `subtitle` cho trang chi tiết và trang làm bài;
  - khối nút `shrink-0`, căn trên. Khối chỉ xếp chồng khi vùng nội dung hẹp hơn khoảng 720px.
- Thay mọi `h1` và liên kết quay lại tự viết trong module bằng `PageHeader`.
- Hai bề rộng trang, `wide` và `reading` (`max-w-reading`); mép trái của đầu trang không đổi.
- Thanh trên thẳng lề với cột nội dung, kiểm cả ở khổ 1600×900. Vùng cuộn chính có `scrollbar-gutter: stable`.
- `items-start` chỉ cho lưới có nhiều loại thẻ; hàng ô số giữ chiều cao bằng nhau (mục 4.3).
- **Cỡ cửa sổ nhỏ nhất:** đặt `useContentSize: true` trong `src/main/index.ts`, để vùng nội dung nhỏ nhất đúng 1024×680 như harness và e2e đang đo. Hiện 1024×680 là cỡ ngoài của cửa sổ, vùng nội dung chỉ khoảng 1008×641.

Test sẽ phải sửa có chủ đích: test e2e tìm tiêu đề trang bằng chữ hoặc vị trí. Giữ chữ tiêu đề; rà `tests/e2e` theo `h1` trước khi thay.

Phát hiện: d-cross-03, d-cross-11, d-cross-20, d-code-10, d-shell-ds-08, d-en-receptive-16, d-shell-ds-16, d-en-productive-12

#### 1.5 Component máy tính
- **`Card`:** sửa lỗi bỏ qua class ghi đè (48 chỗ).
  - Dùng script lập danh sách mọi `<Card className=…>` có `p-`, `py-`, `bg-`, `border-`.
  - Thêm prop `padding` (`none` / `sm` / `md`) và `tone`; `interactive` đã có, bỏ hiệu ứng nhô lên.
  - Chuyển hết các chỗ trong danh sách sang prop, theo nhóm file, mỗi nhóm so ảnh trước/sau; rồi mới bật hàm gộp class.
  - Liệt kê các màn sẽ đổi dáng (ví dụ video VOA hết thụt 20px, danh sách ở `CertPage`, `IeltsPage` hết thụt đôi) vào PROGRESS.md.
- Hàm gộp class có unit test cho các nhóm xung đột, nhất là `text-` cỡ chữ và `text-` màu (ví dụ gộp `text-muted text-body` với `text-caption` vẫn giữ `text-muted`).
- Tách `Tabs` thành ba component, giữ `role="tab"`:
  - `TabList`: trang con, gạch chân kiểu Fluent; không bao giờ xuống hai hàng, khi chật thì cuộn ngang;
  - `SegmentedControl`: 2–4 lựa chọn loại trừ nhau;
  - `FilterChips`.
- `FilterBar` có thứ tự cố định: tìm → chip → tối đa 3 ô chọn → kiểu xem → số kết quả. Nhiều hơn thì gom vào nút "Bộ lọc". Thay hàng lọc ở các thư viện bằng `FilterBar`.
- `StatTile`: cao đều, nhãn một dòng, số cùng đường cơ sở. `Select` không để mũi tên đè chữ.
- Đưa lên `components/ui`: `Panel`, `Meter`, `ScoreRing`, `Callout`, `BackLink` từ kit ISTQB; `ChoiceCard` từ `OnboardingPage.tsx` (căn trên). Một kiểu tiêu đề khối (16px semibold), bỏ nhãn IN HOA. Nút trong đầu `Panel` không gãy chữ.
- `Modal`: giữ focus, có `inert` cho phần sau, đầu và hàng nút dính, trả focus khi đóng. Thêm e2e: bấm Tab nhiều lần trong Modal, focus không thoát ra ngoài.
- `ConfirmDialog`: thêm `cancelLabel`; giữ prop `danger` đang có (16/24 chỗ đang dùng), không thêm `tone="danger"`.
- Bỏ 3 chỗ `backdrop-blur` (IELTS `ObjectiveRunner`, ISTQB `ExamPage`, ISTQB `TutorPage`).
- Vòng focus không bị cắt trong sidebar và menu chế độ.
- Thanh tiến độ chỉ chạy hiệu ứng khi giá trị đổi. Thẻ không nhô lên khi rê chuột.

Test sẽ phải sửa có chủ đích: locator `role=tab` ở `istqb.spec.ts:141`, `modules.spec.ts:218, 259`, `reading-books.spec.ts:190, 233, 235, 253, 258` phải vẫn chạy. Giữ `role="tab"` trong component mới; chỗ nào đổi sang Segmented không có tab thì sửa locator trong cùng lát.

Phát hiện: d-shell-ds-04, d-cross-09, d-cross-10, d-cross-12, d-cross-13, d-cross-18, d-cross-19, d-en-receptive-02, d-en-receptive-05, d-en-receptive-09, d-en-productive-09, d-en-productive-21, d-en-home-09, d-en-home-20, d-shell-ds-11, d-shell-ds-12, d-shell-ds-13, d-shell-ds-14, d-istqb-03, d-istqb-10

#### 1.6 Component điện thoại
- **`Card`:** sửa lỗi bỏ qua class ghi đè (38 chỗ `p-0`, 28 chỗ `p-3`/`p-3.5`, 23 chỗ màu).
  - Dùng script lập danh sách mọi `<Card className=…>` có `p-`, `py-`, `bg-`, `border-`.
  - `Card` nhận `padding` (`none` | `sm` | `md`) và `tone` (`accent` | `success` | `warning` | `danger`). Thêm `ListCard`.
  - Chuyển hết các chỗ trong danh sách sang prop, theo nhóm file, mỗi nhóm một commit; rồi mới bật hàm gộp class.
  - Liệt kê các màn sẽ đổi dáng khi màu ghi đè bắt đầu có tác dụng (thẻ câu sai của màn thi ISTQB có viền đỏ, thẻ "Làm tiếp" ở trang chủ ISTQB có màu nhấn, thẻ kết quả, bản đồ khóa Java) và xem kỹ ở lần so ảnh.
- Hàm gộp class nhỏ trong `ui.tsx`, không thêm thư viện, có unit test cho các nhóm xung đột (`text-` cỡ chữ và `text-` màu).
- `DangerZone` dùng `variant="danger"` cho nút "Xóa tài khoản".
- Vùng chạm:
  - `Segmented`: ô đang chọn nền `surface` đặc, chữ accent, đậm; không cắt chữ ở 320px (chiều cao đã sửa ở 1.2);
  - thêm `IconButton`;
  - thêm lớp `tap-target` cho liên kết chữ.
- `Sheet`: tay nắm, vuốt xuống để đóng, nút đóng 44px, chuyển động mở và đóng ngắn.
- Đưa `Panel`, `Meter`, `ScoreRing`, `Callout`, `DateField` từ `web/src/lib/istqb-analysis/kit.tsx` lên `web/src/components`; `ChoiceChips` đổi tên thành `FilterChips`. Thay `Callout` cục bộ ở `istqb/Result.tsx`. Thêm `HScroll`, `SubTabs`.
- Mở rộng `Empty` thành `{icon, title, description, primary, secondary}`. Thêm `ErrorState` (có nút Thử lại, câu riêng khi mất mạng) và `LoadingState` (skeleton).
- Lưới khoảng cách: lề 16px, khoảng giữa khối 24px, tiêu đề mục thẳng mép thẻ.

Test sẽ phải sửa có chủ đích: chưa có test giao diện điện thoại ngoài `tests/phone` của 0.8; test đó phải vẫn xanh.

Phát hiện: p-code-02, p-en-a-01, p-istqb-01, p-shell-core-11, p-shell-core-08, p-istqb-09, p-cross-16, p-shell-core-12, p-shell-core-13, p-cross-19, p-cross-08, p-en-a-05, p-en-b-14, p-shell-core-07

#### 1.7 Thanh hành động điện thoại (`ActionBar`)
- Một `ActionBar` trong `ui.tsx`: nền phẳng `bg-layer`, viền trên, nút chính bên phải cao 48px. Đệm vùng an toàn chỉ thêm khi thanh tab bị ẩn.
- Khung app (`web/src/App.tsx`) có chỗ cho `ActionBar` ngay trên thanh tab, qua portal hoặc context, và bỏ đệm `pb-8` của `<main>` khi trang có `ActionBar`. Ở chế độ tập trung, thanh nằm sát đáy kể cả khi nội dung ngắn.
- Thay mọi thanh tự dựng:
  - `BottomBar` trong `en/vocab/parts.tsx`, `en/speaking/parts.tsx`, `en/ielts/shared.tsx`;
  - các thanh trong `stories/Player.tsx`, `writing/Editor.tsx`;
  - ô soạn của Gia sư;
  - thanh "Bắt đầu luyện".
- Bỏ hết `backdrop-blur`.

Test sẽ phải sửa có chủ đích: không dự kiến.

Phát hiện: p-cross-03, p-en-a-02, p-en-b-01, p-shell-core-05, p-istqb-12, p-code-19

#### 1.8 Hàng rào tự động (chỉ cho giảm)
- **Test so token** (vitest):
  - chỉ so màu, bo góc và bóng có ở cả hai file, theo từng giao diện sáng/tối;
  - có danh sách token riêng của từng nền tảng (máy tính: `--accent-2`, `--color-accent-2`, `--brand-bg`, `--brand-mark`, `--cefr-*`, `--chevron`, `--display-font`, `--radius-3xl`, `--shadow-flyout`, `data-accent`; điện thoại: `--font-code`);
  - bỏ qua font; riêng `--font-sans` của điện thoại phải vẫn có `-apple-system`;
  - vai trò cỡ chữ: hai file khai báo cùng tên vai trò, mỗi file so với cột của chính nền tảng đó ở bảng 4.2, không so hai file với nhau;
  - màu nhấn của điện thoại khớp `src/shared/modeAccents.ts`.
- **`npm run ui:metrics -- --check` chỉ cho giảm:**
  - đọc file mốc đã commit `scripts/ui_metrics_baseline.json` (lập ở 0.5), báo lỗi khi bất kỳ số đếm nào vượt mốc;
  - mỗi phần phát hành cập nhật file mốc xuống số mới trong cùng commit;
  - chặn cứng (phải bằng 0) chỉ những gì đã làm xong: từ GĐ1a là cỡ chữ tùy ý dưới 12px, cặp màu dưới ngưỡng, `text-white` trên nền màu nhấn; từ GĐ1b là class ghi đè trên `Card` điện thoại, thanh đáy tự dựng, `backdrop-blur` điện thoại; từ GĐ1c là class ghi đè trên `Card` máy tính, `backdrop-blur` máy tính, `window.scrollTo`;
  - mã hex ngoài danh sách cho phép về 0 ở GĐ6;
  - số nút và thẻ tự dựng chỉ để báo cáo, không ép giảm (chỉ không được tăng); ExamKit được miễn. Ở GĐ6, số ngoài danh sách cho phép cũng về 0 vì mọi chỗ còn lại được ghi vào danh sách cho phép kèm lý do (việc 6.1);
  - danh sách cho phép (`scripts/ui_allowlist.json`) ghi từng file kèm lý do.
- Bảng "Số đo" trong PROGRESS.md ghi từ phần nào mỗi số đếm bị chặn cứng (theo danh sách ngay trên).

Test sẽ phải sửa có chủ đích: không có; đây là test mới.

Phát hiện: (không)

#### 1.9 Khung dùng chung cho các giai đoạn sau
- `src/shared/names.ts`: khung file tên, mỗi tên dạng `{ vi, en }`. Ở đây chỉ có tên các chế độ và tên các trang ISTQB (bảng 4.7, phần ISTQB), để GĐ2 dùng. Việc 3.1 điền phần còn lại.
- `scrollMainToTop()` trong `web/src/lib/scroll.ts`: cuộn `<main>` về đầu (vùng cuộn của điện thoại là `<main>`, không phải `window`). Thay đủ 6 chỗ `window.scrollTo`: `ielts/ObjectiveRunner.tsx`, `ielts/Section.tsx`, `journey/Assessment.tsx` (2 chỗ), `Onboarding.tsx`, `UnitTest.tsx`.
- `useOnline()` dùng chung cho hai nền tảng, cùng trạng thái nút "Cần mạng" (nút bị khóa, ghi lý do). GĐ2 dùng ở 2.6, GĐ3 dùng ở 3.5 và 3.7.
- Tab ISTQB trên điện thoại **không** làm ở đây; chỉ làm ở việc 3.6.

Test sẽ phải sửa có chủ đích: không có. Thêm unit test cho `scrollMainToTop()` và `useOnline()`.

Phát hiện: p-en-a-10

**Tiêu chí hoàn thành.**
- GĐ1a:
  - `ui_contrast.py`: mọi cặp trong danh sách ở mục 4.1 ≥ 4,5:1 và viền control ≥ 3:1, ở hai giao diện, hai nền tảng, ba màu chế độ.
  - Chữ dưới 12px theo cỡ hiển thị thật: 0 trên máy tính; 0 trên điện thoại ngoài nhãn thanh tab. Cỡ chữ tùy ý ngoài danh sách cho phép: 0.
  - Biểu đồ IELTS Writing Task 1: nhãn trục cỡ hiển thị ≥ 12px ở 1024 và 1280, đọc được ở 390, khớp số liệu gốc.
  - Máy tính: nút không xuống dòng (`layoutProbe`: 0 nút gãy dòng). Điện thoại: nút chính không dùng `sm`, `Segmented` ≥ 44px.
  - Test so token xanh; `ui:metrics --check` không báo lỗi.
- GĐ1b:
  - vùng chạm dưới 44px giảm từ mốc đo ở 0.5 xuống ≤ 100;
  - không còn class `p-`/`py-`/`bg-`/`border-` trên `Card` điện thoại, không còn thanh đáy tự dựng hay `backdrop-blur`;
  - `ActionBar` không hở khe với thanh tab. Kiểm bằng ảnh `english/vocab-levels`, `english/grammar-topic`, `english/speaking-pron-lesson`;
  - ba chế độ có màu nhấn riêng;
  - ở cỡ chữ "Rất lớn" khổ 320: không tràn ngang, nhãn tab không bị cắt, `ActionBar` vẫn thấy. Ở cỡ "Nhỏ": vùng chạm và chữ không dưới ngưỡng.
- GĐ1c:
  - không còn class `p-`/`py-`/`bg-`/`border-` trên `Card` máy tính, không còn `backdrop-blur`;
  - `TabList` không xuống hai hàng ở 1024 (Phòng nói, kết quả Viết);
  - `StatTile` trong cùng hàng cao bằng nhau (`layoutProbe`);
  - đầu trang chi tiết thẳng mép (`layoutProbe`: lề tiêu đề);
  - e2e: focus không thoát khỏi `Modal`;
  - vùng nội dung nhỏ nhất của cửa sổ là 1024×680;
  - điện thoại: không còn `window.scrollTo`.
- Mỗi phần: so ảnh với mốc gần nhất, mọi màn khác biệt đã được xem theo PROMPT.md mục 7, không có màn lệch mới. Cổng kiểm tra xanh.

**Phát hành.** Bắt buộc sau mỗi phần GĐ1a, GĐ1b, GĐ1c, cả máy tính và điện thoại, qua cổng phát hành chung (đầu mục 5).

**Rủi ro riêng.**
- Thay cỡ chữ hàng loạt có thể làm tràn ở màn dày. Phải so ảnh toàn bộ sau 1.2.
- Đổi tên bo góc và sửa `Card` đụng gần như mọi màn trên cả hai nền tảng. Chuyển các chỗ ghi đè sang prop trước, theo nhóm file, mỗi nhóm một commit; bật hàm gộp class sau cùng; so ảnh toàn bộ sau 1.1, 1.5 và 1.6.
- Khi hàm gộp class bắt đầu chạy, các màu ghi đè đang bị mất sẽ hiện ra. Đó là thay đổi có chủ đích; xem danh sách màn đổi dáng ở 1.5 và 1.6.

### Giai đoạn 2 – ISTQB trọn vòng (hai nền tảng)

**Mục tiêu.** Vòng ôn thi ISTQB, ưu tiên hiện tại của bạn, chạy trơn trên cả hai nền tảng:
- mở chế độ ISTQB là biết việc tiếp theo, thấy ngay ngày thi và mục tiêu ngày;
- làm bài ở màn tập trung;
- kết quả dẫn thẳng tới câu sai, rồi tới phần cần luyện.

Giai đoạn này cũng dựng hai thứ dùng chung, với ISTQB là nơi dùng đầu tiên: chế độ tập trung và khối "Việc tiếp theo".

**Phạm vi.**
- Máy tính: `src/modules/istqb/renderer/` (pages, components) và `src/renderer/src/components/shell/Shell.tsx` (bố cục tập trung, chặn phím tắt toàn cục).
- Điện thoại: `web/src/screens/istqb/`, `web/src/components/Goal.tsx`, `web/src/App.tsx` (header tập trung).
- Component chung mới trong `components/learning` và `web/src/components`.
- Test: `tests/e2e/istqb.spec.ts`, `tests/e2e/routes.spec.ts` (thêm route ISTQB), `tests/phone/`.
- Không đổi cách chấm điểm, ngân hàng câu, nội dung đề hay `src/modules/istqb/shared/analysis.ts`.
- Ngày thi (Q5): không phát hành thay đổi màn thi hay điều hướng ISTQB trong 7 ngày trước ngày thi.

**Hai phần phát hành.**

| Phần | Việc | Tiêu chí con |
| --- | --- | --- |
| GĐ2a (vòng làm bài) | 2.1 → 2.8 → 2.4 → 2.5 → 2.6 | Chế độ tập trung, thanh bài thi, nhãn chương và LO, ngôn ngữ đề, kết quả → câu sai |
| GĐ2b (trang chủ và phần còn lại) | 2.2 → 2.3 → 2.7 → 2.9 | Việc tiếp theo, trang chủ, thanh bên, Phân tích, Bài học |

#### 2.1 Chế độ tập trung (khung dùng chung)
- **Trước khi sửa màn thi:** commit e2e phím của màn thi máy tính (b, f, mũi tên, phím số) và giữ xanh suốt giai đoạn, kể cả khi tách ExamKit ở 2.5.
- Máy tính, `Shell` có bố cục `focus`: ẩn sidebar, thanh trên, ô tìm, chuỗi ngày. Bật cho `/istqb/exam/:id`; IELTS và bài tập Java dùng ở GĐ5.
- **Khung màn thi máy tính:**

  ```
  ┌──────────────────────────────────────────────────────────────────────┐
  │ [Thoát]  Đề thi thử chuẩn 3   ⏱ 42:15   3/40 đã trả lời   [Nộp bài] │
  ├───────────────────────────────────────────────┬──────────────────────┤
  │ Câu hỏi (body-read, max-w-reading)            │ Lưới câu + chú thích │
  │ Đáp án A–D                                    │ (giữ nguyên ở ≥1024) │
  ├───────────────────────────────────────────────┴──────────────────────┤
  │ [Trước]   [Đánh dấu]                                       [Sau ▶]   │
  └──────────────────────────────────────────────────────────────────────┘
  ```

  - "Nộp bài" ở thanh trên luôn thấy, kiểu nút phụ. "Sau" là nút chính duy nhất; ở câu cuối, "Sau" thành "Nộp bài".
  - Lưới câu bên phải (chú thích, "Tới câu chưa trả lời") giữ nguyên ở khổ từ 1024.
  - Hàng đáy dính đáy; Trước, Sau, Nộp luôn thấy ở 1024×680 mà không cần cuộn.
  - "Hủy bài" bỏ khỏi thanh trên, chuyển vào hộp thoại Thoát.
- **Hộp thoại Thoát** (cùng lời trên hai nền tảng): "Bài đã được lưu. Bạn muốn làm gì?" · "Tiếp tục làm bài" · "Lưu và thoát" (mặc định) · "Hủy bài này" (kiểu nguy hiểm). Focus mặc định ở nút an toàn.
- Chế độ tập trung chặn phím tắt toàn cục của `Shell` (Ctrl+K, Ctrl+,, Ctrl+R, Ctrl+1–9), hoặc cho chúng đi qua hộp thoại Thoát. Thêm e2e: đang thi bấm Ctrl+R thì hiện hộp thoại, không rời màn thi.
- Sang câu mới thì cuộn về đầu câu (máy tính: vùng cuộn chính; điện thoại: `scrollMainToTop()` của việc 1.9).
- Điện thoại:
  - trang `focus` trong `web/src/App.tsx` có header thu gọn: lùi · tên đề · đồng hồ. Nút lùi mở hộp thoại Thoát;
  - "5/40" chỉ nằm ở thanh đáy (việc 2.5), không lặp ở header;
  - ẩn nút đổi chế độ, đồng bộ và Cài đặt.

Test sẽ phải sửa có chủ đích: `istqb.spec.ts:128-129` bấm "Hủy bài" ở thanh trên. Đổi sang mở hộp thoại Thoát rồi bấm "Hủy bài này".

Phát hiện: d-cross-15, d-shell-ds-18, d-istqb-04, p-istqb-03, p-en-a-11, p-cross-14

#### 2.2 Khối "Việc tiếp theo" và luật một nút chính
- `NextStepCard` dùng chung cho hai nền tảng:
  - một câu nói việc gì, vì sao, mất bao lâu;
  - một nút chính, tối đa hai gợi ý phụ dạng liên kết;
  - khi có bài dở, chính thẻ này hiện "Làm tiếp"; không có thẻ "Làm tiếp" riêng;
  - thứ tự ưu tiên: bài dở ("Làm tiếp") → việc của kế hoạch hôm nay → thiết lập.
- **Luật của ISTQB**, dùng cho cả hai nền tảng: lấy luật đang chạy trên điện thoại (`web/src/screens/istqb/Home.tsx:96-121`):
  - có bài dở → "Làm tiếp";
  - chưa có đề chuẩn nào → "Làm đề thi thử chuẩn đầu tiên (60 phút)";
  - có LO yếu → "Luyện LO yếu nhất: …";
  - còn lại → "Luyện thích ứng hôm nay";
  - dòng phụ là `paceHint` theo ngày thi (`web/src/components/Goal.tsx`).
- Ánh xạ việc sang đường dẫn làm ở tầng giao diện; không sửa `analysis.ts`.
- Ví dụ nhãn: "Làm tiếp · Luyện thích ứng 4/20 · còn 52 phút"; "Luyện LO yếu nhất: FL-4.2.1 · đang đúng 1/4"; "Còn 12 ngày · Làm đề chuẩn 40 câu hôm nay".
- `StatStrip`: một dòng 3–4 con số, thay lưới ô số ở trang làm việc.
- Ghi luật vào `docs/MODULE_GUIDE.md`:
  - mỗi màn một nút primary;
  - "Tạo … bằng AI" luôn là nút phụ;
  - ở 1024×680 và 390×844 việc chính nằm trong màn đầu.
- ISTQB áp dụng ở 2.3. Tiếng Anh và Lập trình áp dụng ở GĐ4 và GĐ5.

Test sẽ phải sửa có chủ đích: chưa biết trước; rà `istqb.spec.ts` theo chữ và `data-testid` của trang chủ trước khi sửa.

Phát hiện: d-cross-02, p-cross-09, d-cross-04, p-cross-15

#### 2.3 Trang chủ ISTQB
Áp dụng cho `HomePage.tsx` (máy tính) và `istqb/Home.tsx` (điện thoại).

| Khối hiện tại | Máy tính, sau | Điện thoại, sau |
| --- | --- | --- |
| Banner/thẻ "Bài đang làm dở… Làm tiếp" | Gộp vào `NextStepCard` (khối 1) | Gộp vào `NextStepCard` (khối 1) |
| Dải "Hôm nay" (`TodayStrip`: mục tiêu ngày, ngày thi, ngôn ngữ đề) / `TodayCard` | Thành hàng trạng thái (khối 2); ngôn ngữ đề chuyển vào khối Luyện tập (2.4) | Thành hàng trạng thái (khối 2) |
| "Mức sẵn sàng" (`ReadinessCard`) | Gọn vào hàng trạng thái; các mục "Nên làm tiếp" thành nút, đặt trong khối Luyện tập | Gọn vào hàng trạng thái; mục "Nên làm tiếp" thành nút |
| "Luyện tập" (Đề thi thử chuẩn · Luyện thích ứng · Chẩn đoán điểm yếu · Đề mẫu chính thức ISTQB) | Giữ các thẻ và thứ tự thẻ như hiện nay, đặt ngay sau hàng trạng thái (khối 3); nút trong thẻ là nút phụ | Không có trên trang chủ; nằm ở trang Luyện thi |
| "Tiến độ của bạn", "Tiến độ theo chương", K-level, "LO cần ôn" | Một dòng "Yếu nhất…" (khối 4); phần chi tiết sang Phân tích | Một dòng "Yếu nhất…" (khối 4); phần chi tiết sang Phân tích |
| "Hoạt động gần đây" | Bên dưới màn đầu | Bên dưới màn đầu |
| "Ngân hàng câu hỏi" (số câu chờ duyệt, bị gắn cờ) | Chuyển sang trang Ngân hàng câu hỏi | Chuyển sang trang Ngân hàng câu hỏi |
| Các ô lối vào (Phân tích, Báo cáo đánh giá, Gia sư AI, Ngân hàng) | Không cần; thanh bên đã có | Bên dưới màn đầu, sau dòng "Yếu nhất…" |

- **Màn đầu ở 1024×680 (máy tính) và 390×844 (điện thoại)**, theo thứ tự:
  1. `NextStepCard` theo luật ở 2.2. Bài dở ghi tiến độ thay vì tên bị cắt, ví dụ "Luyện thích ứng · đã làm 4/20 · còn 52 phút".
  2. Một hàng trạng thái: "Thi 15/01 · còn 38 ngày · Hôm nay 6/10 câu · Sẵn sàng: Sát ngưỡng [?] · Sửa". "Sửa" mở Modal (máy tính) hoặc Sheet (điện thoại) để đặt ngày thi và mục tiêu ngày; ô ngày dùng `DateInput`/`DateField`. Hàng này không vỡ dòng ở 1024.
  3. Máy tính: khối Luyện tập như bảng trên. Mọi loại đề bắt đầu được bằng một cú bấm.
  4. Một dòng "Yếu nhất: Chương 4 · 45% · Xem phân tích".
- Khi chưa có dữ liệu: không gắn "Chưa sẵn sàng" màu đỏ. Hiện chữ xám "Chưa đủ dữ liệu – cần N đề chuẩn" (2.8) và `NextStepCard` có nút "Làm đề thi thử chuẩn đầu tiên (60 phút)", không phải bài chẩn đoán (bài chẩn đoán cần ít nhất một bài đã nộp). Có thể thêm liên kết phụ "Luyện thích ứng 10 câu".

Test sẽ phải sửa có chủ đích: `istqb.spec.ts:40` ("Chưa sẵn sàng" khi chưa có dữ liệu) đổi theo câu mới ở 2.8; `:178` (`dashboard-terminology`) nếu khối đó rời trang chủ.

Phát hiện: d-istqb-01, p-istqb-08, d-istqb-11, p-istqb-19

#### 2.4 Một bộ chọn ngôn ngữ đề
- Tên: "Ngôn ngữ đề thi". Hai lựa chọn Tiếng Việt / Tiếng Anh, dạng `SegmentedControl`. Một component dùng chung:
  - máy tính: trong khối Luyện tập ở trang chủ (thay ô chọn trong `TodayStrip` và nhóm nút radio đang có);
  - điện thoại: ở trang Luyện thi (thay hai chỗ chọn hiện nay).
- Ngôn ngữ chọn là ngôn ngữ của phiên làm bài. **Quy tắc không dịch chỉ áp trong lúc làm bài** (luyện và thi), như bản 1.45.3: trong bài không có bản dịch, nút xem bản gốc hay song ngữ. Hai nền tảng đã khóa ngôn ngữ trong bài; giữ nguyên.
- Một khóa lưu ngôn ngữ đề: `istqb.examLang` trên máy tính, `acct.istqbLang` trên điện thoại.
- Xem lại kết quả, Ngân hàng câu hỏi, Báo cáo:
  - giữ "Xem bản gốc tiếng Anh" và "Báo dịch chưa ổn" ở từng câu;
  - bỏ hàng chọn ngôn ngữ trong thẻ câu (`QuestionBody`) và lựa chọn Song ngữ.
  - PLAN thay cho phần Song ngữ trong đề xuất của d-istqb-02 và p-istqb-06.
- Giá trị `bi` đã lưu thì khi đọc coi là `vi`, không ghi lại vào chỗ lưu (kể cả bản đồng bộ trên điện thoại). Có unit test. Không sửa `src/modules/istqb/shared/lang.ts`.
- Công tắc +25% thời gian chỉ hiện khi chọn Tiếng Anh. Không đổi mặc định đang có.
- Việc đọc `bi` thành `vi` là ngoại lệ ghi ở mục 6.

Test sẽ phải sửa có chủ đích: `tests/unit/istqb-lang.test.ts:94-118` vẫn đúng vì `shared/lang.ts` không đổi; thêm test cho lớp đọc mới.

Phát hiện: d-istqb-02, p-istqb-06

#### 2.5 Màn làm bài ISTQB
- Khung theo 2.1.
- Chế độ luyện có xem đáp án:
  - nút lớn ở thanh dưới đổi từ "Kiểm tra" sang "Câu tiếp";
  - khi chưa kiểm tra, nút sang câu là nút phụ "Bỏ qua";
  - sau khi chấm thì cuộn tới thẻ kết quả.
- Thanh dưới trên điện thoại:
  - Trước · Đánh dấu · "5/40" · Sau, mỗi nút 44px;
  - bấm "5/40" mở lưới câu (Sheet), có chú thích 3 trạng thái và nút "Nộp bài".
- Ở câu cuối, nút Sau thành "Nộp bài" (cả hai nền tảng).
- Đề chuẩn và đề mẫu: ẩn cấp K, mã LO, chương và dòng miễn trừ trong lúc làm. Chúng hiện lại ở trang kết quả.
- Khi có bài dở:
  - không làm mờ nút bắt đầu; bấm thì hỏi "Làm tiếp bài cũ" hoặc "Hủy bài cũ và bắt đầu đề này";
  - trang kết quả đang bị khóa có lối "Làm tiếp".
- Hộp thoại hủy bài dùng `ConfirmDialog` với `cancelLabel` "Tiếp tục làm bài", nút "Xóa bài làm" có `danger`.
- Trang Luyện thi (điện thoại) đưa các bài thi lên trước khối cài đặt.
- **Cỡ chữ đề (máy tính):** thêm lựa chọn Vừa / Lớn / Rất lớn, lưu trong cài đặt giao diện, áp qua biến CSS lên `body-read` (không áp lên `html`).
- Tách phần dùng chung của màn thi (`ExamHeader`, `QuestionNavigator`, `OptionList`, `useExamKeys`) ra component chung, không đổi hành vi, để GĐ5 dùng cho OCP. E2e phím ở 2.1 phải xanh trước và sau khi tách.
- Thêm e2e bắt đầu một đề mẫu bằng gói đề giả (việc 0.9).

Test sẽ phải sửa có chủ đích: chưa biết trước ngoài các dòng ở 2.1; e2e phím là test mới.

Phát hiện: p-istqb-02, d-istqb-05, d-istqb-21, p-istqb-20, d-istqb-12, p-istqb-07, p-istqb-18

#### 2.6 Kết quả → xem lại → luyện lại
- Thứ tự trang kết quả:
  - thẻ điểm, một câu nhận xét;
  - nút chính "Xem lại N câu sai";
  - danh sách xem lại: lưới nhảy câu, mỗi câu gập sẵn, lọc Sai / Đánh dấu / Tất cả;
  - "Bước tiếp theo": "Luyện lại các LO sai";
  - "Phân tích bài này", gập lại.
- **Khi mất mạng** (dùng `useOnline()` của việc 1.9):
  - chỉ "Báo cáo đánh giá" và "Giải thích bằng AI" là nút phụ ghi "Cần mạng";
  - "Luyện lại các LO sai" vẫn chạy, bằng những câu chưa làm trong ngân hàng; thiếu câu thì báo "Còn N câu mới; cần mạng để tạo thêm".
- Dòng tóm tắt trong danh sách xem lại lấy đề theo ngôn ngữ bài làm và bỏ ký hiệu Markdown (bảng → "[bảng]").
- Bài luyện không dán nhãn "Chưa đạt" màu đỏ. Chỉ đề thi chuẩn và đề mẫu mới có Đạt / Chưa đạt.
- E2e ở trạng thái mất mạng: "Luyện lại các LO sai" bắt đầu được một bài (máy tính và `tests/phone`).

Test sẽ phải sửa có chủ đích: `istqb.spec.ts:209` (`explain-2`) và `:217` ("Hỏi gia sư về câu này") nếu câu đã gập sẵn; mở câu trước khi bấm.

Phát hiện: d-istqb-06, d-istqb-07, p-istqb-04, p-istqb-05, d-istqb-19

#### 2.7 Phân tích, Lịch sử, Ngân hàng câu hỏi, thanh bên ISTQB
- Phân tích chia 3 tab:
  - Tổng quan: mức sẵn sàng, xu hướng;
  - Theo chương/LO: bảng 64 LO, mặc định ẩn mục "Chưa làm";
  - Lỗ hổng.
- Phân tích trên điện thoại có mục lục nhảy phần. Ô trống ghi "Chưa có dữ liệu" thay vì gạch ngang.
- Lịch sử: cả hàng bấm được, hàng lọc dùng `FilterBar`.
- Ngân hàng câu hỏi mở tab có dữ liệu, nhận khối số liệu duyệt câu từ trang chủ (2.3). Trạng thái trống có hành động.
- **Thanh bên ISTQB trên máy tính, trước → sau.** Đường dẫn giữ nguyên, số mục giữ nguyên.

  | Hiện tại | Sau |
  | --- | --- |
  | Nhóm đầu: Thi thử (`/istqb`) · Bài học · Thuật ngữ · Gia sư · Ngân hàng câu hỏi | Hôm nay (`/istqb`, chứa khối Luyện tập) |
  | | Nhóm Học: Bài học · Thuật ngữ · Gia sư |
  | | Nhóm Luyện: Ngân hàng câu hỏi |
  | Nhóm tiến độ: Phân tích · Lịch sử · Báo cáo | Nhóm Tiến độ: Lịch sử · Phân tích · Báo cáo |

  - Trang thi sáng mục "Hôm nay"; trang kết quả sáng mục "Lịch sử".
  - Tên lấy từ `src/shared/names.ts` (việc 1.9).
- Thanh tab ISTQB trên điện thoại không đổi ở giai đoạn này; đổi ở việc 3.6.

Test sẽ phải sửa có chủ đích: `istqb.spec.ts:82` (`lo-table` 64 hàng) bật hiện "Chưa làm" trước khi đếm; `:84`, `:90`, `:93` (bộ lọc "Kiểu bài") và `:98` ("Điểm từ") nếu hàng lọc đổi sang `FilterBar`.

Phát hiện: d-istqb-09, p-istqb-14, d-istqb-13, d-istqb-14, d-istqb-20, p-istqb-15, d-istqb-17

#### 2.8 Nhãn chương, LO, mức sẵn sàng và thuật ngữ
- Helper `chapterLabel()` và `loLabel()` dùng chung cho hai nền tảng: tên tiếng Việt, mã LO là phụ. Tên lấy từ `src/shared/names.ts`.
- Điện thoại hiện tên chương tiếng Việt như máy tính.
- Mức sẵn sàng:
  - thang "Chưa sẵn sàng · Sát ngưỡng · Gần đạt · Có thể đạt";
  - thiếu dữ liệu thì hiện chữ xám "Chưa đủ dữ liệu – cần N đề chuẩn"; đủ dữ liệu thì giữ màu đỏ, vàng như hiện nay, không làm nhẹ kết luận;
  - dòng ví dụ: "Sẵn sàng: Sát ngưỡng · 3 đề gần nhất 62–68% · [?]".
- Giữ mã LO và cấp K, kèm nghĩa: "K2 · Hiểu".

Test sẽ phải sửa có chủ đích: `istqb.spec.ts:41` (huy hiệu `istqb-level`) và `:222-225` (readiness, behaviour, trend) theo thang mới.

Phát hiện: d-istqb-08, p-istqb-10, d-istqb-18, p-istqb-17

#### 2.9 Bài học và Thuật ngữ
- `ReadingLayout` dùng chung, gồm:
  - mục lục gập được, dựng từ heading;
  - thanh tiến độ đọc;
  - nhớ chỗ đọc, lưu trên máy (kho key-value của giao diện hoặc localStorage), không đổi schema hay đồng bộ;
  - nút "Luyện phần này" dính đáy;
  - vùng đọc `max-w-reading`, chữ `body-read` (máy tính);
  - cuối bài có "Bài tiếp theo" và 3–5 câu tự kiểm tra lấy từ câu hỏi có sẵn.
- Chip thuật ngữ trong bài gom thành danh sách gập được.
- Danh sách dài có dấu hiệu bấm mở và ô tìm nhanh.
- Phần giải thích tiếng Việt trong Thuật ngữ có nút mở rõ ràng.
- Trang `/istqb/learn` mang tiêu đề "Bài học", trùng nhãn điều hướng (bảng 4.7).

Test sẽ phải sửa có chủ đích: chưa biết trước; rà `tests/e2e` theo "Lộ trình học" và `role=tab` trước khi sửa.

Phát hiện: d-istqb-16, p-istqb-13, d-istqb-15, p-istqb-21

**Tiêu chí hoàn thành.**
- GĐ2a:
  - Màn thi máy tính ở chế độ tập trung theo khung ở 2.1; Trước, Sau, Nộp thấy ngay ở 1024×680; "Nộp bài" luôn thấy ở thanh trên.
  - Màn thi điện thoại: header và thanh dưới chiếm ≤ 25% chiều cao ở 320×568 (hiện khoảng một phần ba), mọi nút ≥ 44px; câu mới bắt đầu ở đầu màn ở 390 và 320 với câu dài.
  - Câu cuối dẫn tới Nộp bài. Thoát luôn qua hộp thoại, kể cả khi bấm phím tắt toàn cục.
  - Kết quả: "Xem lại N câu sai" là nút chính trong màn đầu; từ kết quả tới câu sai đầu tiên chỉ một lần bấm; đề trong danh sách xem lại đúng ngôn ngữ bài làm.
  - Một bộ chọn ngôn ngữ đề, giống nhau ở hai nền tảng. Trong bài không có bản dịch; xem lại vẫn có "Xem bản gốc tiếng Anh" và "Báo dịch chưa ổn". Giá trị `bi` đã lưu mở ra là Tiếng Việt.
  - Mất mạng: "Luyện lại các LO sai" vẫn chạy.
  - Tên chương và LO giống nhau ở mọi màn ISTQB trên hai nền tảng.
- GĐ2b:
  - Ở 1024×680, 390×844 và 320×568, trang chủ ISTQB có đúng một nút chính trong màn đầu, nhãn nói rõ việc.
  - Ngày thi, số ngày còn lại và mục tiêu ngày thấy ngay trong màn đầu ở 1024×680 và 390×844.
  - Mọi loại đề (chuẩn, thích ứng, chẩn đoán, đề mẫu) bắt đầu được bằng một cú bấm từ trang chủ máy tính.
  - Thanh bên ISTQB đúng bảng ở 2.7, không mất mục nào.
- Test:
  - `tests/e2e/istqb.spec.ts` xanh; thêm e2e: phím của màn thi; thoát chế độ tập trung phải hỏi lại; Ctrl+R khi đang thi; câu cuối hiện "Nộp bài"; bắt đầu đề mẫu; mất mạng vẫn luyện lại LO.
  - `routes.spec.ts` có thêm các route ISTQB (`/istqb`, `/istqb/history`, `/istqb/dashboard`, `/istqb/bank`, `/istqb/learn`, `/istqb/glossary`, `/istqb/tutor`, một trang kết quả), qua được phần quét tràn ngang và tên truy cập.
  - `npm run test:phone` vào cổng kiểm tra; có luồng thi 5 câu, thoát rồi làm tiếp, nộp bài tới câu sai đầu tiên.
  - Làm thử bài luyện 5 câu bằng Playwright với `launchApp()` và dữ liệu tạm, trên bản build.
- Ảnh trước/sau dùng bộ "đang ôn" của việc 0.9.
- Người duyệt độc lập không còn P0 hay P1.

**Phát hành.** Bắt buộc sau GĐ2a và sau GĐ2b, cả máy tính và điện thoại, qua cổng phát hành chung (đầu mục 5). Không phát hành trong 7 ngày trước ngày thi (Q5).

**Rủi ro riêng.**
- Màn thi là nơi bạn dùng nhiều nhất. Mỗi thay đổi ở màn thi phải chạy lại e2e ISTQB, `npm run test:phone`, và làm thử một bài luyện 5 câu trên bản build bằng Playwright với `launchApp()` (dữ liệu tạm). Không mở app bằng dữ liệu thật.
- Phiên khác có thể đang sửa file ISTQB. Trước khi sửa một file, chạy `git diff --numstat -- <file>`; file có thay đổi nội dung của người khác thì không sửa, ghi vào PROGRESS.md.

### Giai đoạn 3 – Khung app: điều hướng, tên gọi, trạng thái, đồng bộ

**Mục tiêu.**
- Tìm đường dễ: thanh bên vừa màn hình, tìm kiếm hiểu chế độ, thanh tab ba chế độ cùng khung.
- Mỗi tính năng một tên.
- Trạng thái rỗng, lỗi, ngoại tuyến và đồng bộ nói đúng và có lối đi tiếp.

**Phạm vi.**
- `src/renderer/src/components/shell/` (Shell, CommandPalette, Toaster).
- `src/main/kernel/search/search.ts`.
- `src/renderer/src/pages/settings/`.
- Khai báo nav của các module.
- `web/src/App.tsx`, `web/src/screens/{Today,Settings,LearnHub,Reports,Stats}.tsx`, `web/src/i18n.ts`, `web/src/lib/update.ts` (banner cập nhật).
- `src/shared/names.ts` (điền đủ), `src/core/game` (nhận `levelTitleBi`).
- Hàm dịch lúc hiển thị ở tầng giao diện. Không sửa chuỗi được lưu hay được so bằng regex ở `src/core`, `main`, `web/src/lib`.

**Hai phần phát hành.**

| Phần | Việc | Tiêu chí con |
| --- | --- | --- |
| GĐ3a (tên gọi và điều hướng) | 3.1 → 3.2 → 3.6 | Bảng tên, thanh bên máy tính, thanh tab điện thoại, chuyển hướng |
| GĐ3b (tìm kiếm và trạng thái) | 3.3 → 3.5 → 3.4 → 3.7 → 3.8 | Ctrl+K, đồng bộ, trạng thái rỗng và lỗi, Cài đặt |

#### 3.1 Bảng tên gọi và lời chữ chung
- Điền đủ `src/shared/names.ts` theo bảng 4.7 (tên gọi), mỗi tên dạng `{ vi, en }`, và áp cho nhãn điều hướng, tiêu đề trang, Learn hub, i18n của hai bản.
- **Chuỗi sinh ra từ code** (quy tắc ở mục 4.7):
  - chuỗi sinh ở `src/core`, `main` hay `web/src/lib` mà được lưu lại hoặc so bằng regex thì giữ nguyên. Ví dụ "Review 12 due words" (`src/core/roadmap.ts`) là khóa để xếp, chọn đường dẫn và đánh dấu xong của kế hoạch ngày; mã khoảng ôn "1m"; mô tả "AI Coach · …";
  - dịch lúc hiển thị bằng `displayPlanTitle` và `formatIntervalVi`, có unit test ở cả hai nền tảng.
- Tên cấp: chuyển `levelTitleBi` (và bảng tên cấp tiếng Việt) về `src/core/game`, hai nền tảng cùng import; xóa bản chép `LEVEL_TITLE_VI` trên điện thoại.
- Bỏ khóa nội bộ khỏi giao diện.
- Màn chào dùng "B&T English" và `BrandMark`.
- `ui_names_scan.py` chạy theo từng chế độ, cho cả hai ngôn ngữ giao diện.

Test sẽ phải sửa có chủ đích: không có. Các test đang so chuỗi nguồn (`journey-logic.test.ts:25`, `engine.test.ts:53, 76`, `web-review.test.ts:90`, `coach.test.ts:240`, `web-en-path.test.ts:597`) phải vẫn xanh vì nguồn không đổi. Chuỗi hiển thị bị test e2e so thì sửa theo bảng 4.7 trong lát đổi chuỗi đó.

Phát hiện: d-cross-05, d-cross-14, d-en-home-06, d-en-home-07, d-en-home-13, p-cross-11, p-en-a-15, p-en-b-07, p-shell-core-15, p-shell-core-20, p-en-a-14, d-shell-ds-20, d-en-home-08, d-cross-21

#### 3.2 Thanh bên máy tính
- Tiếng Anh từ 15 xuống 12 mục, theo Q2.
- Hàng cao 32px, khoảng giữa các nhóm nhỏ lại.
- Tự cuộn mục đang chọn vào tầm nhìn. Trang con sáng mục cha.
- Chế độ thu gọn (dưới 900px) không có icon trùng và mở rộng được.
- Lập trình: trang đầu tên "Hôm nay"; "Xếp lớp" thành nút trong trang đầu Lập trình (bảng Q3).
- Lập bảng "trước → sau" cho mọi mục thanh bên trong PROGRESS.md trước khi sửa.

Test sẽ phải sửa có chủ đích: `modules.spec.ts:71` đếm 3 liên kết ở thanh bên Lập trình; còn 2 sau khi "Xếp lớp" thành nút.

Phát hiện: d-cross-01, d-shell-ds-01, d-shell-ds-07, d-shell-ds-19, d-code-13

#### 3.3 Tìm kiếm và lối tắt theo chế độ
- `search.ts` thêm nguồn:
  - ISTQB: LO, thuật ngữ, đề;
  - Lập trình: bài tập, chủ đề OCP;
  - trang của từng chế độ.
- `CommandPalette`:
  - ưu tiên kết quả của chế độ hiện tại;
  - phần còn lại nằm dưới nhóm "Chế độ khác", có nhãn chế độ;
  - placeholder đổi theo chế độ;
  - khi ô còn trống: hiện "Mở gần đây" và các lệnh nhanh, không để trống trơn.
- Khi mở một trang thuộc chế độ khác: hiện thông báo "Đã chuyển sang chế độ …".
- Yêu thích, Ctrl+R và F1 hoạt động theo chế độ. Không nút nào của khung kéo người học sang Tiếng Anh ngoài ý muốn.

Test sẽ phải sửa có chủ đích: chưa biết trước; rà `tests/e2e` theo Ctrl+K và Ctrl+R trước khi sửa.

Phát hiện: d-cross-06, d-shell-ds-02, d-shell-ds-06

#### 3.4 Thanh trên máy tính
- Bỏ số liệu lặp với trang chủ và chữ tiếng Anh. Giữ một chỉ báo nhỏ của chế độ: ISTQB là mức sẵn sàng, Lập trình là tiến độ khóa, Tiếng Anh là chuỗi ngày.
- Thêm biểu tượng trạng thái đồng bộ tài khoản, dùng cùng mô hình với điện thoại (3.5, làm trước việc này); bấm để xem chi tiết.

Test sẽ phải sửa có chủ đích: chưa biết trước; rà test theo chữ trên thanh trên.

Phát hiện: d-shell-ds-09, d-shell-ds-17

#### 3.5 Header điện thoại và trạng thái đồng bộ
- Header một dòng: [Quay lại] [Tiêu đề 17px] … [biểu tượng đồng bộ] [Cài đặt].
  - Chip đổi chế độ chỉ hiện ở trang đầu của chế độ.
  - Tiêu đề dài thì rút gọn, không lặp lại trong trang.
- Một mô hình trạng thái trong `web/src/lib/syncStatus.ts`, chỉ đọc dữ liệu có sẵn, gồm 4 câu:
  - "Đã đồng bộ lúc 20:15";
  - "Đang đồng bộ…";
  - "Đã lưu trên máy · n việc sẽ gửi khi có mạng", màu trung tính;
  - "Chưa gửi được · Thử lại".
- Cùng một con số, đơn vị "việc", ở header, Cài đặt và Hôm nay.
- Chỉ một dải báo mạng, đặt trong khung app; dùng `useOnline()` của việc 1.9.
- Kiểm bằng các ảnh `__offline`, `__sync-error`, `__pending` của harness.

Test sẽ phải sửa có chủ đích: không dự kiến; thêm unit test cho `syncStatus.ts`.

Phát hiện: p-shell-core-02, p-cross-13, p-cross-07, p-shell-core-03

#### 3.6 Thanh tab điện thoại, gộp trang trùng và chuyển hướng
- Thanh tab theo bảng Q3. Đây là chỗ duy nhất đổi thanh tab ISTQB trên điện thoại.
  - ISTQB: Hôm nay (`/istqb`) · Luyện thi (`/istqb/practice`, gồm cả `/istqb/exam`, `/istqb/bank`) · Bài học · Thuật ngữ · Tiến độ (`/istqb/history`, tab con Lịch sử / Phân tích / Báo cáo mở đúng `/istqb/history`, `/istqb/dashboard`, `/istqb/reports`; gồm cả `/istqb/result`). Gia sư (`/istqb/tutor`) mở từ câu hỏi và bài học, vẫn thuộc tab Hôm nay như hiện nay. Sửa nút quay lại của Phân tích, Báo cáo, Ngân hàng cho khớp tab mới.
  - Lập trình: Hôm nay · Khóa Java · Bài OCP · Luyện tập · Tiến độ (đường dẫn giữ nguyên).
  - Tiếng Anh: tab 5 thành "Tiến độ".
- Learn hub ghi tiến độ từng mảng, giữ vị trí cuộn khi quay lại, mô tả không cắt ở 320px.
- Tiếng Anh:
  - chỉ một trang Báo cáo, nằm trong Huấn luyện AI;
  - tab Tiến độ dùng nội dung Thống kê chi tiết (`en/adventure/StatsPage.tsx`); `/adventure/stats` và `/reports` chuyển hướng;
  - Kế hoạch 12 tuần có lối vào ở Hành trình và Hôm nay.
- **Đường dẫn cũ.** Ưu tiên giữ đường dẫn cũ (ví dụ các tab Tiến độ trên máy tính giữ `/stats`, `/game`, `/coach`; VOA giữ `/voa`). Nếu phải đổi, sửa trong cùng commit:
  - `ALLOWED_ROUTES` của coach và danh sách route trong prompt AI;
  - mẫu nhiệm vụ (quest);
  - route của khay hệ thống và thông báo (`src/main/index.ts`);
  - `phoneRoute`;
  - `moduleForRoute` và `phoneModuleForRoute`;
  - `PAGES` của tìm kiếm;
  - bảng route trong `docs/MODULE_GUIDE.md`.
- Unit test: mọi route đã lưu hoặc sinh ra (nhiệm vụ, lời khuyên của coach, khay, thông báo) đều mở được trang thật trên hai nền tảng và không bị tính là "khác" trong thống kê thời gian.

Test sẽ phải sửa có chủ đích: test e2e dựa trên nhãn tab và thanh bên ("Tổng quan", "Thống kê", "Lịch sử"). Sửa theo bảng 4.7 trong cùng commit, ghi lý do.

Phát hiện: p-cross-01, p-shell-core-14, p-cross-12, p-en-b-08, p-en-a-18, p-shell-core-21

#### 3.7 Trạng thái rỗng, lỗi, ngoại tuyến và cần AI
- Mọi `EmptyState` có một bước tiếp theo khi nền tảng đó làm được. Ví dụ:
  - Ôn thẻ trống: "Thêm từ đầu tiên" và "Chọn gói từ theo trình độ";
  - Thống kê trống: biểu đồ rỗng có đường nền và nút "Học 5 phút đầu tiên".
- Bỏ mọi câu "mở máy tính" ở việc điện thoại làm được.
- `ErrorState` và `LoadingState` chung thay các màn lỗi và đang tải tự viết; thanh tab không bị ẩn khi có lỗi.
- Bài không tồn tại hiện "Không tìm thấy bài" và nút "Về danh sách", không có nút "Thử lại".
- Việc cần AI (Phòng nói, IELTS Viết và Nói, tạo truyện, báo cáo, gia sư) báo trước khi ngoại tuyến: nút bị khóa ghi "Cần mạng" (`useOnline()`).
- Lần đầu mở trang số liệu: thay "bức tường số 0" bằng một câu giải thích và một hành động.

Test sẽ phải sửa có chủ đích: chưa biết trước; rà test theo chữ của trạng thái rỗng trước khi sửa.

Phát hiện: d-cross-16, p-cross-02, p-shell-core-04, p-cross-18, p-en-a-16, p-en-b-09, p-en-b-15, p-istqb-11, p-en-b-19, d-en-home-22

#### 3.8 Cài đặt, tài khoản, nhắc học và ghi chú cập nhật
- Cài đặt máy tính: mọi tab cùng mẫu Windows Settings; ở 1024 không chật vì hai cột điều hướng.
- Cài đặt điện thoại chia nhóm: Tài khoản và đồng bộ · Học tập · Giao diện · Thông báo · Dữ liệu.
- Đăng xuất là hàng riêng, bấm mở Sheet xác nhận. Sheet nêu số việc chưa gửi, bài thi đang dở, và việc cần có mạng để đăng nhập lại.
- Dải nhắc học có thêm nút "Học ngay" bên cạnh "Để sau".
- Lịch thông báo:
  - kênh chưa kết nối (Telegram) không ở trạng thái "bật" và không cho "Gửi thử";
  - trên điện thoại, chip trạng thái không trông như công tắc.
- Banner cập nhật trên điện thoại hiện ghi chú của bản mới (đọc từ release, việc 0.10), một lần cho mỗi bản.

Test sẽ phải sửa có chủ đích: chưa biết trước; rà test của Cài đặt theo chữ trước khi sửa.

Phát hiện: d-shell-ds-10, p-shell-core-22, p-shell-core-06, p-shell-core-17, d-en-home-21, p-en-b-20

**Tiêu chí hoàn thành.**
- GĐ3a:
  - Thanh bên Tiếng Anh hiện đủ mục mà không cần cuộn ở 1024×680 và 1280×800 (`layoutProbe`). Mục đang mở luôn sáng, kể cả ở trang con.
  - `ui_names_scan.py`: 0 tên cấm ngoài danh sách cho phép, theo từng chế độ, cả hai ngôn ngữ. Không còn chữ tiếng Anh trong khung giao diện tiếng Việt ở các màn đã chụp.
  - Mục ôn thẻ của kế hoạch ngày vẫn mở `/vocabulary/review` và vẫn tính là xong đúng lúc, trên hai nền tảng.
  - Thanh tab điện thoại đúng bảng Q3. Không còn trang trùng.
  - Đường dẫn cũ mở đúng trang: unit test route ở 3.6 xanh; e2e cho các mục thanh bên đã gộp trên máy tính; `tests/phone` cho `/adventure/stats`, `/reports` và các đường dẫn ISTQB cũ.
- GĐ3b:
  - Ctrl+K ở ISTQB và Lập trình trả kết quả của chế độ đó. Đổi chế độ luôn có thông báo.
  - Điện thoại: header một dòng; trạng thái đồng bộ cùng số, cùng câu ở header, Cài đặt và Hôm nay; ngoại tuyến không hiện màu cảnh báo (kiểm bằng ảnh `__offline`, `__sync-error`, `__pending`).
  - Mọi tab chính khi trống có một hành động. Không còn câu "mở máy tính" ở việc điện thoại làm được. Số màn lỗi tự dựng: 0.

**Phát hành.** Bắt buộc sau GĐ3a và sau GĐ3b, cả máy tính và điện thoại, qua cổng phát hành chung. GĐ3a đổi điều hướng ISTQB nên không phát hành trong 7 ngày trước ngày thi (Q5). Ghi chú phát hành nêu rõ các nút và tab đã đổi chỗ (nguyên tắc 10).

**Rủi ro riêng.**
- Đổi điều hướng làm hỏng test e2e dựa trên nhãn. Sửa test trong cùng commit và ghi lý do.
- Gộp trang có thể làm mất lối vào một tính năng. Lập bảng "trước → sau" cho mọi mục điều hướng trong PROGRESS.md trước khi sửa.
- Đổi đường dẫn làm hỏng route đã lưu trong dữ liệu (nhiệm vụ, lời khuyên của coach). Ưu tiên giữ đường dẫn cũ; nếu đổi thì làm đủ danh sách ở 3.6.

### Giai đoạn 4 – Tiếng Anh: vòng học hằng ngày và các phòng kỹ năng

**Mục tiêu.**
- Mở chế độ Tiếng Anh là học được ngay.
- Bài giáo trình có việc thật để làm.
- Mỗi phòng kỹ năng mở ra là thấy bài nên học; làm xong biết bước tiếp theo.

**Phạm vi.**
- Máy tính: các module `journey`, `game`, `coach`, `vocabulary`, `listening`, `reading`, `voa`, `cinema`, `speaking`, `writing`, `grammar`, `tutor`.
- Điện thoại: `web/src/screens/Today.tsx`, `Review.tsx`, `Tutor.tsx` và `web/src/screens/en/*`.
- Riêng IELTS làm ở GĐ5.

#### 4.1 Bài giáo trình thành phiên học thật (P0)
Áp dụng cho `CourseLessonPage.tsx` (máy tính) và `en/journey/Lesson.tsx` (điện thoại).
- Biến danh sách hoạt động thành các bước làm được ngay trong bài: học từ → nghe hoặc đọc → nói hoặc viết ngắn → câu hỏi nhanh. Dùng lại màn và dữ liệu sẵn có của các phòng kỹ năng.
- Có thanh tiến độ bước.
- "Đánh dấu đã học xong" chỉ còn là nút phụ, hoặc tự đánh dấu khi xong các bước.
- Trước khi làm, đọc dữ liệu bài để biết hoạt động nào có dữ liệu thật, rồi ghi thiết kế bước vào PROGRESS.md.
- Nếu cần nội dung mới thì hỏi bạn. Tiến độ từng bước lưu trong kho key-value của giao diện, không đổi schema.
- Giáo trình đánh dấu "Bài tiếp theo". Nhãn kiểm tra cuối cấp không lặp. Ở 1024, nút chính không rơi xuống dưới nút phụ.

Test sẽ phải sửa có chủ đích: `journey.spec.ts` nếu nó bấm "Đánh dấu đã học xong" ở đầu bài; đổi sang đi qua các bước. Thêm e2e đi trọn một bài giáo trình.

Phát hiện: d-en-home-01, d-en-home-19

#### 4.2 Trang Hôm nay của Tiếng Anh
Áp dụng cho `journey/DashboardPage.tsx` (máy tính) và `web/src/screens/Today.tsx` (điện thoại).
- `NextStepCard` ở đầu trang, nhãn là việc cụ thể. Khi có bài dở, chính thẻ này hiện "Làm tiếp"; không có thẻ "Làm tiếp" riêng.
- Danh sách việc hôm nay ("Kế hoạch hôm nay") nằm ngay dưới `NextStepCard`: giữ "Đã xong x/y", thời lượng và nút bỏ qua; các hàng là nút phụ. Tên mục hiển thị qua `displayPlanTitle` (việc 3.1).
- Ôn thẻ chỉ nhắc một lần trên trang.
- Lưới thẳng cột, khoảng cách theo mục 4.3.
- Danh sách "Bài học hôm nay" bấm được.

Test sẽ phải sửa có chủ đích: `routes.spec.ts:116` tìm `journey-skills` ở `/`; lưới kỹ năng chỉ còn ở Hành trình (4.3), nên bỏ kiểm ở `/`.

Phát hiện: d-en-home-02, d-en-home-05, p-shell-core-01, p-shell-core-16

#### 4.3 Phân vai các trang tiến độ
- Mỗi trang một vai:
  - Hôm nay: việc hôm nay;
  - Hành trình: kế hoạch dài hạn và giáo trình; đây là nơi duy nhất có lưới kỹ năng;
  - Tiến độ › Thống kê: mọi con số và biểu đồ;
  - Tiến độ › Huấn luyện AI: nhận định, báo cáo, lịch nhắc. Bỏ 8 ô KPI trùng;
  - Tiến độ › Phiêu lưu: bản đồ, nhiệm vụ, thành tích.
- Số liệu lấy từ một nguồn, nhãn thời gian rõ ràng ("7 ngày qua").
- Phiêu lưu:
  - đầu trang cân đối;
  - thành tích dạng lưới gọn: đã đạt đứng trước, chưa đạt mờ rõ ràng;
  - đơn vị phút và giờ đúng;
  - trên điện thoại, bản đồ gọn và trang ngắn hơn.
- Huấn luyện AI:
  - người mới không thấy cảnh báo "0% kế hoạch";
  - trang con dùng `SubTabs`, không trông như chip lọc.
- Báo cáo: một hàng lọc; nút tạo báo cáo là nút phụ.
- Trình độ nghe hiển thị cùng một giá trị ở mọi màn.

Test sẽ phải sửa có chủ đích: `journey.spec.ts:72-86` (`assessment-to-roadmap`, `roadmap-week-1`, `journey-skills`) và `routes.spec.ts:117` theo bố cục mới; giữ các `data-testid` này nếu khối còn.

Phát hiện: d-en-home-04, d-en-home-12, p-en-b-13, d-en-home-15, d-en-home-16, d-en-home-17, p-en-b-17, p-shell-core-19, p-en-a-13

#### 4.4 Người mới
- Onboarding gọn, từ 8 xuống 6 bước. Quyết định này đã chốt trong PLAN, không cần hỏi lại:
  - gộp bước Tên với bước Trình độ;
  - bỏ bước AI (hỏi khóa API) khỏi luồng bắt buộc, chuyển vào Cài đặt;
  - còn 6 bước: Chào mừng → Tên và trình độ → Mục tiêu → Sở thích → Lịch học → Bài xếp lớp;
  - bước Chủ đề căn giữa;
  - nút "Tiếp" bị khóa thì có lý do.
- Onboarding kết thúc ở bài học đầu tiên, không ở trang kế hoạch.
- Hành trình lần đầu trên điện thoại không còn thông báo mâu thuẫn và khối trống.

Test sẽ phải sửa có chủ đích: test nào (nếu có) đếm bước onboarding hay bấm qua bước AI thì sửa theo 6 bước mới.

Phát hiện: d-en-home-03, d-en-home-18, p-en-a-07

#### 4.5 Thư viện các phòng kỹ năng
- `LibraryHeader` dùng chung cho Nghe, Đọc, Truyện tương tác, Khóa video VOA, Ngữ pháp, Phòng nói, Xưởng viết và Giáo trình. Bố cục theo mẫu ở mục 4.6, điểm 2.
- Thẻ bài:
  - bỏ chip lặp trên mọi thẻ;
  - chủ đề viết đúng kiểu, không viết hoa từng chữ như "Work And Society";
  - truyện dạng hàng gọn thay poster cao 350px;
  - một kiểu thẻ bài luyện cho các phòng.
- Phòng nói gợi ý bài theo trình độ.
- Cuối bài đọc và bài VOA có "Bước tiếp theo". "Hoàn thành bài" không là nút chính ở đầu trang.

Test sẽ phải sửa có chủ đích: chưa biết trước; rà `modules.spec.ts` theo chữ và `data-testid` của các thư viện trước khi sửa.

Phát hiện: d-en-receptive-01, p-en-a-03, d-en-receptive-08, d-en-receptive-20, p-en-b-16, p-en-a-17, d-en-receptive-13, d-en-productive-13, p-en-b-05, d-en-productive-08

#### 4.6 Trình phát và trình đọc
- Màn Nghe trên điện thoại:
  - trình phát thành dock dính đáy: nghe lại câu · phát/dừng · câu sau, nút 48–56px;
  - tốc độ là nút xoay vòng;
  - tab chặng cao 44px.
- Máy tính:
  - thanh phát dính của Phòng nghe không còn dải nền lệch màu;
  - VOA dùng trình phát chung, mỗi hội thoại một trình phát;
  - bài VOA khi ngoại tuyến chỉ hiện một câu báo.
- Truyện tương tác:
  - gợi ý "sang câu tiếp" rõ ràng, bằng nút và phím;
  - màn xem bớt lớp điều khiển; câu thoại không hiện hai lần.
- Trình đọc:
  - ở 1024, cột chữ ≥ 60 ký tự (bảng Từ khóa thu gọn);
  - gạch chân dưới từ đã lưu có chú thích và tắt được;
  - nút Đọc to / Tạm dừng luôn thấy.

Test sẽ phải sửa có chủ đích: `reading-books.spec.ts:190, 233, 235, 253, 258` dùng `role=tab` trong trình đọc; giữ `role="tab"` hoặc sửa locator trong cùng lát.

Phát hiện: p-en-a-04, d-en-receptive-19, d-en-receptive-14, p-en-a-12, d-en-receptive-17, p-en-b-11, d-en-receptive-10, d-en-receptive-11, p-en-a-20

#### 4.7 Từ vựng và ôn thẻ
- Khối số liệu chỉ ở tab Tổng quan; các tab khác dùng `StatStrip`.
- Khi đang luyện (phiên `PracticePanel` đang chạy), ẩn tiêu đề trang và khối tóm tắt.
- Danh sách từ theo cấp độ lưu và mở được từng từ.
- Nút chấm thẻ ghi khoảng ôn bằng tiếng Việt (bảng 4.7) qua `formatIntervalVi` lúc hiển thị; mã "1m", "8d" ở nguồn giữ nguyên.
- Điện thoại:
  - khi không có thẻ cần ôn, nút chính là "Học từ mới";
  - form Thêm từ chỉ hiện ô bắt buộc, phần mở rộng nằm sau nút "Thêm chi tiết".

Test sẽ phải sửa có chủ đích: test e2e Từ vựng tìm khối số liệu trên mọi tab; khối chỉ còn ở tab Tổng quan. Test so mã "1m" ở nguồn vẫn giữ.

Phát hiện: d-en-receptive-04, d-en-receptive-15, d-en-receptive-12, p-en-a-08, p-en-a-09

#### 4.8 Phòng nói
- Màn hoàn thành chung cho mọi dạng luyện nói: số câu, điểm, câu cần luyện lại, bước tiếp theo.
- Sau khi ghi âm: kết quả chính đứng trước, số đo phụ đứng sau; nút chuyển câu ở vị trí cố định.
- Chip từ ví dụ đủ lớn và có biểu tượng loa. Tên bài trong lộ trình không bị cắt.
- Một kiểu nút ghi âm và một câu báo lỗi micro cho cả Phòng nói và IELTS Nói.

Test sẽ phải sửa có chủ đích: chưa biết trước; rà `modules.spec.ts` phần Phòng nói.

Phát hiện: d-en-productive-04, d-en-productive-10, d-en-productive-20, p-en-b-18

#### 4.9 Xưởng viết
- Trang kết quả: bước tự sửa (Vòng 2) nằm cạnh danh sách lỗi. Trình độ báo bằng một thang, thêm band nếu là đề IELTS.
- Điện thoại: dải đếm dính ở đầu màn, "x/150 từ · còn mm:ss · Đã lưu", để bàn phím không che. IELTS Writing dùng lại ở GĐ5.

Test sẽ phải sửa có chủ đích: chưa biết trước; rà test của trang kết quả Viết.

Phát hiện: d-en-productive-03, p-en-b-06

#### 4.10 Gia sư AI
- Nút "Bắt đầu trò chuyện" thấy ngay; phong cách gia sư là một bộ chọn gọn.
- Ở 1024, khung chat đủ rộng; chữ tin nhắn cỡ `body`.
- Điện thoại: nút "Lỗi của tôi" có nhãn chữ. Lỗi AI viết bằng lời thường, kèm nút "Thử lại".
- Biểu tượng không trùng nghĩa: trái tim chỉ dùng cho Yêu thích, mũ tốt nghiệp chỉ dùng cho IELTS.

Test sẽ phải sửa có chủ đích: chưa biết trước; rà test của Gia sư theo chữ nút.

Phát hiện: d-en-productive-05, d-en-productive-11, p-shell-core-18, d-en-productive-22

#### 4.11 Lời chữ trong các phòng
- Khung giao diện bằng tiếng Việt, nội dung học giữ nguyên tiếng Anh.
- Không lặp hướng dẫn.
- Bỏ đơn vị và từ viết tắt tiếng Anh (wpm, det/conj) khỏi khung giao diện.

Test sẽ phải sửa có chủ đích: test so chữ "wpm" hay chữ viết tắt trong khung giao diện; sửa theo chữ mới.

Phát hiện: d-en-productive-18, d-en-receptive-18, p-en-b-21

**Tiêu chí hoàn thành.**
- Bài giáo trình: từ "Bắt đầu" tới "Xong" có ít nhất 3 bước tương tác, không phải rời trang. Thoát giữa chừng thì giữ tiến độ.
- Ở 1024×680, 390×844 và 320×568:
  - Hôm nay và mọi thư viện có một nút chính trong màn đầu;
  - thẻ bài đầu tiên của mỗi thư viện nằm trong màn đầu.
- Onboarding đúng 6 bước như 4.4 và kết thúc trong bài học đầu tiên (kiểm bằng ảnh đủ các bước).
- Các trang tiến độ không còn khối trùng. Mọi số liệu cùng định nghĩa.
- Màn Nghe trên điện thoại: điều khiển phát nằm ở nửa dưới màn hình.
- `tests/e2e/journey.spec.ts` và `modules.spec.ts` xanh. Thêm e2e đi trọn một bài giáo trình.

**Phát hành.** Có, cả máy tính và điện thoại.

### Giai đoạn 5 – Lập trình và IELTS

**Mục tiêu.**
- Lập trình: một lối vào rõ cho hai lộ trình (Khóa Java và OCP); luyện OCP giống màn thi ISTQB; bài dài có mục lục.
- IELTS: làm bài toàn màn hình, đọc và viết thoải mái.

**Phạm vi.**
- `src/modules/code/renderer/`, `web/src/screens/code/`.
- `src/modules/ielts/renderer/`, `web/src/screens/en/ielts/`.

#### 5.1 Trang đầu Lập trình và hai lộ trình
- Một `NextStepCard` chọn việc từ cả Khóa Java và Luyện thi OCP. Ưu tiên lộ trình vừa làm gần nhất.
- Hai dòng tiến độ, một nút chính.
- Thông tin kỳ thi rút thành một dòng ở cuối trang.
- Trang Chứng chỉ OCP: "Nên làm tiếp" là nút chính, 11 nút "Bài học" thành hàng danh sách.
- Bản đồ bài tập:
  - thanh tiến độ thẳng hàng;
  - không lặp tên tiếng Anh;
  - tầng ít thẻ không để trống nửa hàng.

Test sẽ phải sửa có chủ đích: chưa biết trước; rà `code-cert.spec.ts` và `modules.spec.ts` phần Lập trình.

Phát hiện: d-code-03, d-code-04, p-code-03, p-code-04, p-code-16, d-code-11

#### 5.2 Bộ làm bài chung cho OCP và luyện Java
- Luyện tập và thi thử OCP dùng `ExamKit` tách ở GĐ2, ở cả hai nền tảng. Gồm:
  - phím tắt, lưới câu, chú thích;
  - tiến độ, chế độ tập trung;
  - lưu bài để "Làm tiếp" được, lưu trên máy (localStorage hoặc kho key-value của giao diện), không đổi schema hay đồng bộ;
  - kết quả có phần xem lại câu sai.
- Bài đang làm dở trước khi cập nhật (ví dụ thi thử OCP đang lưu ở `lq.code.certMock.v1`, `lq.cert.run.<user>`) vẫn làm tiếp được sau khi cập nhật: giữ tên khóa và dạng giá trị, đọc được dạng cũ (mục 7).
- Điện thoại:
  - "Bắt đầu luyện" nằm trên `ActionBar` và ghi rõ lựa chọn, ví dụ "Bắt đầu 10 câu · Tất cả các mảng";
  - bảng số câu theo mảng không cắt chữ;
  - bấm vào một mảng thì luyện mảng đó.
- Bài xếp lớp cho biết còn bao nhiêu câu.

Test sẽ phải sửa có chủ đích: `code-cert.spec.ts` theo màn luyện và thi thử mới; thêm `tests/phone` cho làm tiếp sau khi đổi tab.

Phát hiện: d-code-05, p-code-06, p-code-12, p-code-05, p-code-11, p-code-14, d-code-15

#### 5.3 Màn bài tập Java
- Máy tính (`ExercisePage.tsx`):
  - chạy ở chế độ tập trung;
  - dưới 1280px, đề bài và trình soạn vẫn nằm cạnh nhau: chia hai cột kéo được, hoặc đề bài gập lại;
  - "Chạy kiểm tra" luôn thấy;
  - "Làm lại từ đầu" hỏi lại trước khi xóa code và đặt xa nút chạy.
- Điện thoại (bài Khóa Java):
  - thanh 4 tab dính dưới header, cao 44px; đổi tab thì về đầu nội dung;
  - ghi chú "chỉ chạy trên máy tính" chỉ hiện ở tab Code;
  - bản nháp có nút Sao chép; code khởi đầu không hiện hai lần.

Test sẽ phải sửa có chủ đích: chưa biết trước; rà test của màn bài tập Java.

Phát hiện: d-code-02, d-code-12, p-code-07, p-code-13, p-code-17

#### 5.4 Bài OCP dài và hiển thị code
- Bài OCP dùng `ReadingLayout` (GĐ2) ở hai nền tảng, vùng đọc `max-w-reading`.
- Hiển thị code:
  - chữ đậm chứa code không lộ dấu backtick;
  - font code chỉ dùng cho code;
  - khối code trên điện thoại cỡ theo rem, có nền riêng, có dấu hiệu cuộn ngang.
- Thẻ bài bị khóa vẫn đọc được tiêu đề.
- Lời chữ:
  - Việt hóa "B&T English cần Java" và chân trang;
  - thống nhất cách gọi Lộ trình, Lập trình, Giáo trình.

Test sẽ phải sửa có chủ đích: chưa biết trước; rà test của bài OCP theo chữ "đã đọc".

Phát hiện: d-code-06, p-code-08, d-code-07, p-code-09, d-code-09, p-code-10, d-code-16, d-code-14

#### 5.5 IELTS: trang chủ và lần đầu
- Một thẻ tổng hợp: Band ước tính / Mục tiêu 6.5, kèm nút "?"; 4 kỹ năng trên một hàng.
- Chưa có bài nào: thẻ "Bắt đầu" với một nút chính, ví dụ "Làm Listening Part 1 – 10 phút".
- Có bài dở: "Làm tiếp".
- Điện thoại đưa "Luyện từng phần" lên trước "Đề thi thử đầy đủ".
- 7 đề thi thử phân biệt được với nhau (số đề, chủ đề, trạng thái).

Test sẽ phải sửa có chủ đích: chưa biết trước.

Phát hiện: p-en-b-04, d-en-productive-14

#### 5.6 IELTS: màn làm bài
- Reading, Listening, Writing, Speaking chạy ở chế độ tập trung (GĐ2): một vùng cuộn, đồng hồ rõ, thanh không dùng kính mờ và thẳng lề.
- Ô viết dùng font thường như Xưởng viết, không serif.
- Ô điền đáp án theo kiểu `Input` chung: cao ≥ 32px trên máy tính, 44px trên điện thoại, rộng theo nội dung.
- Listening:
  - trình phát luôn thấy ở thanh dưới;
  - nút dừng làm đúng như tên gọi;
  - đổi Part khi đang phát thì hỏi lại;
  - luật "chỉ nghe một lần" vẫn giữ khi đổi Part: cờ "đã nghe" của từng Part lưu trong trạng thái bài làm, không để trong component trình phát.
- Reading trên điện thoại:
  - một thanh công cụ dính: Bài đọc | Câu hỏi, và chọn bài;
  - nhớ vị trí cuộn của từng tab;
  - nút "Câu hỏi (x/13)" mở Sheet.
- Hướng dẫn giới hạn từ không lặp. Ô điền không làm chữ rớt dòng.
- **Trang kết quả IELTS** (hai nền tảng), theo mẫu màn kết quả ở mục 4.6: band tổng và band từng phần, xem lại từng câu, một "Việc tiếp theo".
- Bài IELTS và bản nháp Writing đang làm dở trước khi cập nhật vẫn làm tiếp được: giữ tên khóa (`ielts.mock.…`, `ielts.draft.…`, `lq.ielts.mock.…`, `lq.ielts.draft.…`) và dạng giá trị.
- Thêm `tests/e2e/ielts.spec.ts`: nghe xong một Part, đổi Part rồi quay lại, vẫn không nghe lại được trong đề thi thử.

Test sẽ phải sửa có chủ đích: chưa có e2e IELTS; `tests/e2e/ielts.spec.ts` là test mới.

Phát hiện: d-en-productive-02, d-en-productive-06, d-en-productive-15, d-en-productive-16, d-en-productive-19, p-en-b-02, p-en-b-03, p-en-b-10

**Tiêu chí hoàn thành.**
- Luyện và thi thử OCP dùng chung bộ làm bài với ISTQB (cùng phím tắt, lưới câu, chế độ tập trung) ở hai nền tảng. Lượt luyện trên điện thoại "Làm tiếp" được sau khi đổi tab.
- Bài OCP có mục lục, tiến độ đọc, nhớ chỗ đọc.
- Code hiển thị bằng chữ đơn cách ở mọi nơi; không còn dấu backtick lộ ra.
- IELTS: ở 1024×680, vùng làm bài chiếm ≥ 70% chiều cao cửa sổ; không còn cuộn lồng; ô viết không dùng serif.
- Màn bài tập Java ở 1024×680 thấy đề, trình soạn và nút chạy cùng lúc.
- Trang kết quả OCP và trang kết quả IELTS: ảnh ở 1024×680, 390×844 và 320×568 có điểm và nút "Xem lại câu sai" (OCP) hoặc band và "Việc tiếp theo" (IELTS) trong màn đầu.
- Bài thi thử OCP, bài IELTS và bản nháp Writing làm dở từ bản trước vẫn làm tiếp được sau khi cập nhật (unit test đọc dạng cũ).
- `tests/e2e/code-cert.spec.ts` và `tests/e2e/ielts.spec.ts` xanh; `tests/phone` có làm tiếp bài luyện OCP sau khi đổi tab.

**Phát hành.** Có, cả máy tính và điện thoại.

### Giai đoạn 6 – Hoàn thiện và nghiệm thu

**Mục tiêu.** Đạt mọi chỉ tiêu ở mục 1 trên toàn app và chốt lại tài liệu.

#### 6.1 Quét phần tự dựng còn lại
- Mã hex ngoài danh sách cho phép: đưa về 0, rồi bật chặn cứng ở `ui:metrics --check`.
- Nút và thẻ tự dựng: số thô chỉ để báo cáo, không ép giảm. Chỉ thay chỗ nào ảnh cho thấy lệch so với component chung; không viết lại màn đang chạy tốt. ExamKit (`OptionList`, `QuestionNavigator`) và file minh họa được miễn. Chỗ nào giữ lại thì thêm vào danh sách cho phép kèm lý do.
- Cỡ Tailwind mặc định chưa có vai trò: đổi nốt những màn chưa được làm lại, đưa số đếm về 0, rồi đặt `--text-*: initial` trong `@theme` và chỉ khai báo các vai trò (mục 4.2).
- Tên bo góc cũ: đưa về 0, rồi xóa các biến `--radius-*` cũ (mục 4.4).

Test sẽ phải sửa có chủ đích: không dự kiến.

Phát hiện: (không; đóng nốt các phát hiện hệ thống của GĐ1)

#### 6.2 Truy cập
- Bỏ nút lồng trong liên kết.
- Một lượt chỉ dùng bàn phím trên máy tính qua các luồng chính: Tab, Enter, Esc, phím tắt.
- Nút biểu tượng nào cũng có tên truy cập.
- Mở rộng phần quét tên truy cập của `routes.spec.ts` sang mọi route ISTQB, và thêm phần quét tương tự vào `tests/phone` cho điện thoại.

Test sẽ phải sửa có chủ đích: `routes.spec.ts` thêm phần quét tên truy cập cho điện thoại và ISTQB; lỗi tìm ra là lỗi thật.

Phát hiện: p-en-a-19

#### 6.3 Chuyển động và ngắt quãng
- Hộp chúc mừng toàn màn hình chỉ dùng cho cột mốc lớn. Hoàn thành nhiệm vụ ngày chỉ hiện thông báo nhỏ.
- Điện thoại có chuyển trang nhẹ, nếu không làm chậm máy.
- Tiêu chí: khi hệ thống bật "Giảm chuyển động" (`prefers-reduced-motion`), không có chuyển trang, hộp chúc mừng không có hoạt ảnh; kể cả hoạt ảnh chạy bằng JS chứ không chỉ CSS. Có test đặt `reducedMotion: 'reduce'` trong Playwright.

Test sẽ phải sửa có chủ đích: chưa biết trước; rà test chờ hộp chúc mừng.

Phát hiện: d-shell-ds-21

#### 6.4 Tìm kiếm trên điện thoại (tùy chọn)
- Thêm một ô tìm trong Learn hub. Dùng cùng nguồn với máy tính nếu làm được đơn giản; nếu không thì ghi vào "Đề xuất".

Test sẽ phải sửa có chủ đích: không dự kiến.

Phát hiện: p-cross-20

#### 6.5 Quét theo cỡ, giao diện và ngôn ngữ
- Chụp toàn bộ bằng bộ mở rộng (`UI_SHOTS_FULL=1`) của bảng ma trận ở việc 0.1: máy tính 880, khổ rộng 1600×900, giao diện tiếng Anh; điện thoại 320 sáng, giao diện tiếng Anh, cỡ chữ 0,9 và 1,3.
- Sửa mọi chỗ còn lệch, tràn hay cắt chữ.

Test sẽ phải sửa có chủ đích: không dự kiến.

Phát hiện: (không)

#### 6.6 Nghiệm thu
- Lập bảng chỉ tiêu trước/sau từ `ui:metrics`, đủ mọi dòng ở mục 1.
- Người duyệt độc lập duyệt toàn app.
- Cập nhật `docs/MODULE_GUIDE.md`, `docs/screenshots/` và README.
- Tổng kết trong PROGRESS.md, kèm danh sách đề xuất cho đợt sau.

Test sẽ phải sửa có chủ đích: không dự kiến.

Phát hiện: (không)

**Tiêu chí hoàn thành.**
- Mọi chỉ tiêu ở mục 1 đạt mục tiêu. Dòng chỉ để báo cáo (nút, thẻ tự dựng) ghi số cuối và danh sách cho phép kèm lý do; không cần bạn đồng ý từng dòng.
- Người duyệt độc lập không còn P0 hay P1 trên toàn app.
- Mọi phát hiện P0, P1 trong `findings.json` đã được sửa, hoặc ghi rõ vì sao không sửa.

**Phát hành.** Có, cả máy tính và điện thoại.

## 6. Những việc không làm

- **Không đổi ngôn ngữ thiết kế.** Không gradient, kính mờ, font tải từ web, thư viện UI hay thư viện icon mới.
- **Không thêm dependency.** Chụp ảnh và test điện thoại dùng Playwright có sẵn; xử lý ảnh dùng Python và Pillow như `scripts/make_icons.py`.
- **Không đổi phần lõi.** Logic học, cách chấm điểm, thuật toán ôn tập, đồng bộ, schema và kênh IPC giữ nguyên. Chuỗi được lưu hay được so bằng regex giữ nguyên ở nguồn (mục 4.7). Chỉ có các ngoại lệ sau, đều nhỏ và đã chốt trong PLAN, không cần hỏi lại:
  - **Móc chỉ dùng cho test** (việc 0.1): `LQ_E2E_SEED` và `LQ_E2E_NOW`, chỉ đọc khi `LQ_E2E=1` và app chưa đóng gói; seed `rng` của ISTQB và Code, cố định ngày. Bản cài không bao giờ đọc hai biến này.
  - **Móc cho test và đo** (việc 0.9, 1.2): route chỉ có khi `LQ_E2E=1` để mở màn lỗi khởi động, ErrorBoundary, DataRecoveryNotice, banner cập nhật; Button render `data-variant`.
  - **Ngôn ngữ đề** (việc 2.4): giá trị `bi` đã lưu được đọc như `vi` ở tầng giao diện, không ghi lại, không sửa `src/modules/istqb/shared/lang.ts`.
  - **Lưu trên máy** (việc 4.1, 2.9, 5.2): tiến độ bước của bài giáo trình, chỗ đọc của `ReadingLayout`, bài luyện OCP làm dở; lưu trong kho key-value của giao diện hoặc localStorage, không đổi schema hay đồng bộ.
  - **Trạng thái đồng bộ** (việc 3.5): mô hình chỉ đọc dữ liệu có sẵn.
  - **Cửa sổ** (việc 1.4): `useContentSize: true` để vùng nội dung nhỏ nhất đúng 1024×680.
  - **Tên cấp** (việc 3.1): `levelTitleBi` chuyển về `src/core/game`, giữ nguyên kết quả.
- **Không bỏ tính năng đang có.** Gộp màn thì giữ đường dẫn cũ và chuyển hướng sang màn mới. Gộp ngoài những chỗ đã nêu ở Q2, Q3, 3.6 và 4.4 (onboarding 6 bước) thì phải hỏi bạn trước. Trong lúc xem lại bài ISTQB vẫn giữ "Xem bản gốc tiếng Anh" và "Báo dịch chưa ổn".
- **Không đụng nội dung.** Bài học, đề, từ vựng và bản dịch câu ISTQB giữ nguyên.
- **Không đưa nội dung ISTQB chính thức vào repo, bản cài, test hay ảnh.** Không chép gói đề trong `%APPDATA%\Lingua Quest\istqb-packs`; test và ảnh dùng gói giả (việc 0.9).
- **Không viết lại màn đang chạy tốt.** Nếu sửa token và component dùng chung đã đủ thì dừng ở đó. Số nút và thẻ tự dựng chỉ để báo cáo, không phải lý do để viết lại.

## 7. Rủi ro chung và cách giảm

| Rủi ro | Dấu hiệu | Cách giảm |
| --- | --- | --- |
| Sửa token hoặc component dùng chung làm lệch hàng chục màn cùng lúc | Ảnh sau khác ảnh trước ở những màn ngoài phạm vi | Chụp bộ chuẩn trước và sau mỗi lát cắt có đụng token hay component dùng chung, so với mốc gần nhất bằng `--compare`, xếp màn đổi theo `layoutProbe`. Mỗi lát một commit để dễ lùi lại |
| Test E2E hỏng vì đổi chữ, `data-testid` hay cấu trúc | `npm run test:e2e` hoặc `npm run test:phone` đỏ | Giữ `data-testid` và `role="tab"`. Test dự kiến đỏ đã ghi ở dòng "Test sẽ phải sửa có chủ đích" của từng việc; sửa trong cùng commit, ghi lý do |
| Hai bộ token lệch nhau, vì `web/src/styles.css` là bản chép tay | Màu, bo góc hay bóng khác nhau giữa hai bản | GĐ1 thêm test so token dùng chung (việc 1.8): chỉ so màu, bo góc, bóng; có danh sách token riêng của từng nền tảng; không so font, nhưng kiểm `--font-sans` của điện thoại vẫn có `-apple-system` |
| Mỗi lần push lên main lại chạy CI iOS trên máy macOS, mất vài chục phút | Nhiều lượt dựng IPA dở dang | CI chạy khi đổi `web/`, `mobile/`, `src/core/`, `src/shared/`; điện thoại còn gói `src/modules/*/shared` và nội dung bài học. Gom thay đổi điện thoại và push theo lô cuối mỗi phần. CI tự hủy lượt cũ (`cancel-in-progress`) |
| Phiên Claude khác đang sửa cùng repo | `git status` có file lạ | Chỉ commit file của mình, theo đường dẫn; file mới thì `git add -- <file>` trước. File đã có thay đổi nội dung của người khác (xem bằng `git diff --numstat`) thì không sửa, ghi vào PROGRESS.md. Không stash hay reset |
| Build điện thoại hay chạy app làm hỏng bản của phiên khác hoặc dữ liệu thật | Bản trên cổng 5180 đổi; lịch sử học có bài lạ | Build điện thoại vào thư mục riêng, cổng riêng (việc 0.2). Mở app từ mã nguồn luôn có `LQ_USER_DATA` trỏ tới thư mục tạm; không đăng nhập tài khoản thật |
| Bạn đang học dở khi bản mới tự cập nhật | Mất bài đang làm | Khóa localStorage là dữ liệu người dùng: giữ nguyên tên khóa và dạng giá trị; nếu buộc phải đổi thì đọc được dạng cũ và chuyển khi mở, không xóa khóa cũ trước khi chuyển xong; có unit test đọc dạng cũ. Các khóa đang giữ bài dở hay lựa chọn (lập đủ bằng grep ở GĐ0, ghi vào PROGRESS.md): máy tính `ielts.mock.<format>.<n>`, `ielts.draft.…`, `lq.writing.draft.…`, `lq.code.certMock.v1`, `lq.istqb.questionLang`, `istqb.examLang`, `istqb.nonNative`, `lq.istqb.examDate`, `lq.istqb.dailyGoal`, `lq.reading.prefs`, `lq.journey.onboarding`; điện thoại `lq.istqb.run.<user>`, `lq.cert.run.<user>`, `lq.ielts.mock.<user>.…`, `lq.ielts.draft.<user>.…`, `lq.code.draft.<user>.…`, `lq.writing.draft.…`, `lq.istqb.prefs`, `lq.queue.<user>`, `lq.prefs`. Ghi rõ thay đổi trong CHANGELOG |
| Bản phát hành có lỗi | Bạn báo lỗi sau khi cập nhật | **Lùi bản:** PROGRESS.md ghi sha và version của mỗi lần phát hành. Không xóa release cũ; lùi bằng `git revert` rồi phát hành bản mới có số cao hơn (máy tính không tự hạ bản). Điện thoại: trước khi phát hành, giữ một IPA cũ tên `BT-English-iOS-rieng-<bản cũ>.ipa` và không dọn file này |
| Phát hành sát ngày thi | Màn thi hay điều hướng ISTQB đổi ngay trước kỳ thi | Q5: không phát hành thay đổi màn thi hay điều hướng ISTQB trong 7 ngày trước ngày thi đã lưu trong app |
| Giao diện tiếng Anh (`uiLanguage: 'en'`) bị bỏ quên | Chữ tiếng Anh dài làm tràn nút | Bảng 4.7 có cột tiếng Anh; `names.ts` xuất `{ vi, en }`; bộ mở rộng chụp tiếng Anh ở máy tính 1024 và điện thoại 390; GĐ6 quét lại toàn bộ |
| Ảnh điện thoại chụp bằng font Windows, khác iPhone | Chữ vừa khít ở 320 trong ảnh nhưng tràn trên iPhone | Ở khổ 320 chừa 8px; sau mỗi lần phát hành điện thoại, liệt kê 3–5 màn để bạn kiểm trên iPhone thật |
| Giai đoạn quá dài cho một phiên làm việc | Ngữ cảnh bị nén giữa chừng | Chia phần phát hành (mục 0). PROGRESS.md ghi lát cắt đang làm, ảnh của giai đoạn, phát hành đang dở, file đang sửa chưa commit; phiên mới đọc lại PROGRESS.md và mục giai đoạn rồi làm tiếp |

## 8. Cách dùng kế hoạch này

1. Đọc mục 0, trả lời năm câu Q1–Q5, hoặc để mặc định theo đề xuất.
2. Mở một phiên Claude Code mới trên chính thư mục `D:\LinguaQuest` (không dùng worktree riêng), dán prompt A cùng prompt của giai đoạn ở mục B trong [PROMPT.md](PROMPT.md). Bắt đầu từ GĐ0.
3. Mỗi phần phát hành kết thúc bằng báo cáo tiếng Việt, ảnh trước/sau, bảng số đo và bản phát hành. Xem báo cáo xong, cập nhật app trên máy tính và iPhone, xem các màn báo cáo liệt kê, rồi giao phần tiếp theo.
4. Chi tiết từng phát hiện (bằng chứng, ảnh, đề xuất sửa) nằm trong [findings.json](findings.json); ảnh bằng chứng ở `%LOCALAPPDATA%\bt-ui-baseline\audit-2026-12-08\`. Script của đợt rà soát nằm trong [harness/](harness/).

## Phụ lục A. Mục lục phát hiện P0 và P1 theo việc

<!-- APPENDIX-A:START -->
95 phát hiện P0 và P1, xếp theo việc. Toàn bộ 269 phát hiện (kể cả P2, P3) có trường `phase` và `task` trong `findings.json`.

| Mã | Mức | Nền tảng | Vấn đề | Việc |
| --- | --- | --- | --- | --- |
| d-cross-08 | P1 | Cả hai | Chữ phụ màu --faint và nhãn trạng thái chưa đủ tương phản, nhất là giao diện sáng | 1.1 Màu, tương phản, bo góc và màu từng chế độ |
| d-en-home-10 | P1 | Máy tính | Chữ phụ 11 px màu faint không đạt độ tương phản ở giao diện sáng | 1.1 Màu, tương phản, bo góc và màu từng chế độ |
| d-en-productive-07 | P1 | Máy tính | Chữ/biểu tượng trắng trên nền màu nhấn ở giao diện tối: nút ghi âm và ô số câu đã làm chỉ đạt khoảng 1.8:1 | 1.1 Màu, tương phản, bo góc và màu từng chế độ |
| p-cross-06 | P1 | Cả hai | Chữ phụ màu faint và nhãn trạng thái không đạt tương phản ở giao diện sáng | 1.1 Màu, tương phản, bo góc và màu từng chế độ |
| d-code-01 | P1 | Máy tính | Khối mã Java chỉ đọc hiển thị bằng phông chữ thường (không đơn cách) trong bài học, câu hỏi và xếp lớp | 1.2 Thang chữ, chữ code và cỡ nút |
| d-cross-07 | P1 | Máy tính | Không có thang chữ: 20 cỡ chữ khác nhau, nhiều chữ 8–11px khó đọc | 1.2 Thang chữ, chữ code và cỡ nút |
| d-en-receptive-03 | P1 | Máy tính | Nút dùng chung bị bóp trong hàng flex: chữ “Tra từ”, “Hỏi AI” gãy dòng, nút loa co còn 16px làm lệch cột | 1.2 Thang chữ, chữ code và cỡ nút |
| d-shell-ds-03 | P1 | Máy tính | Không có thang chữ chung: tiêu đề mỗi nơi một cỡ, nhiều chữ 10–11px | 1.2 Thang chữ, chữ code và cỡ nút |
| p-code-01 | P1 | Điện thoại | Khối code hiển thị bằng chữ tỉ lệ thay vì chữ đơn cách | 1.2 Thang chữ, chữ code và cỡ nút |
| p-cross-04 | P1 | Điện thoại | Hơn 300 nút bấm thấp hơn 44px, phần lớn đến từ ba thành phần dùng chung cao 36px | 1.2 Thang chữ, chữ code và cỡ nút |
| p-cross-05 | P1 | Điện thoại | Chữ quá nhỏ và quá nhiều bậc cỡ chữ chênh nhau 1px | 1.2 Thang chữ, chữ code và cỡ nút |
| d-en-productive-01 | P0 | Máy tính | Biểu đồ đề IELTS Writing Task 1 có chữ quá nhỏ để đọc và nhãn trục bị làm tròn lệch | 1.3 Biểu đồ và hình SVG có chữ (có P0) |
| d-en-home-11 | P1 | Máy tính | Chữ trên bản đồ Phiêu lưu quá nhỏ để đọc (khoảng 8–10 px) | 1.3 Biểu đồ và hình SVG có chữ (có P0) |
| d-cross-03 | P1 | Máy tính | Trang chi tiết mỗi nơi một kiểu đầu trang: nút quay lại lệch, tiêu đề 18–36px, bề rộng trang nhảy | 1.4 Bố cục trang trên máy tính |
| d-cross-09 | P1 | Máy tính | Một kiểu Tabs dùng cho 4 việc khác nhau, còn ISTQB tự vẽ thêm công tắc khác kiểu | 1.5 Component máy tính |
| d-en-home-09 | P1 | Máy tính | Ô số liệu StatTile cao thấp khác nhau trong cùng một hàng, giá trị không cùng đường cơ sở | 1.5 Component máy tính |
| d-en-productive-09 | P1 | Máy tính | Thanh tab lọc dùng chung bị gãy xuống hai hàng (Phòng nói, kết quả Viết) | 1.5 Component máy tính |
| d-en-receptive-02 | P1 | Máy tính | Hàng bộ lọc bị rớt dòng để lại một ô chọn mồ côi; thứ tự và tên bộ lọc khác nhau giữa các thư viện | 1.5 Component máy tính |
| d-istqb-03 | P1 | Máy tính | Hộp thoại hủy bài có hai nút “Hủy” và “Hủy bài”, nút xóa lại màu tím như nút chính | 1.5 Component máy tính |
| d-shell-ds-04 | P1 | Máy tính | Thư viện component thiếu nhiều mẫu hay dùng nên module tự vẽ, cùng một điều khiển nhiều kiểu | 1.5 Component máy tính |
| p-code-02 | P1 | Điện thoại | Danh sách trong thẻ bị thụt đôi vì Card không cho đè padding | 1.6 Component điện thoại |
| p-cross-08 | P1 | Điện thoại | Bộ chọn và bộ lọc mỗi màn một kiểu: viên thuốc tự vẽ ở khoảng 20 file với 4 chiều cao | 1.6 Component điện thoại |
| p-en-a-01 | P1 | Điện thoại | Card bỏ qua class ghi đè: danh sách thụt lề gấp đôi, thẻ “nên làm” mất màu nhấn | 1.6 Component điện thoại |
| p-istqb-01 | P1 | Điện thoại | Danh sách trong thẻ bị thụt lề gấp đôi, đường kẻ không chạm mép thẻ | 1.6 Component điện thoại |
| p-istqb-09 | P1 | Điện thoại | Ba kiểu nút chọn khác nhau cho cùng một việc, phần lớn thấp hơn 44px | 1.6 Component điện thoại |
| p-cross-03 | P1 | Điện thoại | Thanh hành động dính đáy lơ lửng trên thanh tab, nội dung lộ ra bên dưới; khoảng 20 bản tự vẽ khác nhau | 1.7 Thanh hành động điện thoại (`ActionBar`) |
| p-en-a-02 | P1 | Điện thoại | Thanh nút dưới đáy có 5 cách làm: lơ lửng giữa màn hoặc hở một dải nội dung phía dưới | 1.7 Thanh hành động điện thoại (`ActionBar`) |
| p-en-b-01 | P1 | Điện thoại | Thanh hành động dưới đáy làm theo 4 kiểu, có màn bị lơ lửng giữa màn hình hoặc hở nội dung | 1.7 Thanh hành động điện thoại (`ActionBar`) |
| p-shell-core-05 | P1 | Điện thoại | Thanh nút dính đáy (Bắt đầu luyện, ô soạn Gia sư, nút chấm thẻ) lơ lửng cách thanh tab ~32px, nội dung lộ ra ở khe hở | 1.7 Thanh hành động điện thoại (`ActionBar`) |
| d-istqb-04 | P1 | Máy tính | Màn làm bài chưa phải chế độ tập trung; ở 1024px phải cuộn mới thấy nút Câu sau | 2.1 Chế độ tập trung (khung dùng chung) |
| p-istqb-03 | P1 | Điện thoại | Màn làm bài chưa thật sự tập trung: thanh trên chiếm chỗ, lưới câu và nộp bài nằm ở góc khó với | 2.1 Chế độ tập trung (khung dùng chung) |
| d-cross-02 | P1 | Máy tính | Nút chính không dẫn vào việc học tiếp: nút nổi nhất là 'Tạo … bằng AI', có trang 2–3 nút chính cùng lúc | 2.2 Khối "Việc tiếp theo" và luật một nút chính |
| d-cross-04 | P1 | Máy tính | Khối ô thống kê đứng trước việc cần làm; ở Từ vựng 8 ô số lặp lại trên cả 4 tab và che mất danh sách ở 1024 | 2.2 Khối "Việc tiếp theo" và luật một nút chính |
| p-cross-09 | P1 | Điện thoại | Nhiều nút chính cùng lúc, nút nổi bật đặt sai việc; thẻ thiết lập chiếm cả màn đầu | 2.2 Khối "Việc tiếp theo" và luật một nút chính |
| d-istqb-01 | P1 | Máy tính | Trang chủ ISTQB không có một việc chính rõ ràng ở màn hình đầu | 2.3 Trang chủ ISTQB |
| d-istqb-11 | P1 | Máy tính | Dải “Hôm nay” vỡ dòng ở 1024px và dùng điều khiển gốc (ô ngày kiểu mm/dd/yyyy) | 2.3 Trang chủ ISTQB |
| p-istqb-08 | P1 | Điện thoại | Trang Tổng quan dài gần 4 màn, ba nút chính tranh nhau và lặp lại trang Phân tích | 2.3 Trang chủ ISTQB |
| d-istqb-02 | P1 | Máy tính | Hai công tắc ngôn ngữ đề chồng chéo trên trang chủ; công tắc “Ngôn ngữ đề” không hề đổi ngôn ngữ bài thi | 2.4 Một bộ chọn ngôn ngữ đề |
| p-istqb-06 | P1 | Điện thoại | Ngôn ngữ đề được chọn ở hai nơi theo hai kiểu khác nhau; 'Song ngữ' không có tác dụng khi làm bài | 2.4 Một bộ chọn ngôn ngữ đề |
| p-istqb-02 | P1 | Điện thoại | Khi luyện có xem đáp án, nút 'Kiểm tra' nằm khuất còn nút qua câu lại nổi bật nhất | 2.5 Màn làm bài ISTQB |
| p-istqb-07 | P1 | Điện thoại | Khi đang có bài dở, các nút bắt đầu bị làm mờ mà không nói lý do | 2.5 Màn làm bài ISTQB |
| d-istqb-06 | P1 | Máy tính | Trang kết quả đặt báo cáo AI làm việc chính, không mời ôn câu sai và kết thúc cụt | 2.6 Kết quả → xem lại → luyện lại |
| d-istqb-07 | P1 | Máy tính | Phần xem lại từng câu rất dài, mỗi câu mở sẵn mọi thứ, không có lưới nhảy câu | 2.6 Kết quả → xem lại → luyện lại |
| p-istqb-04 | P1 | Điện thoại | Trang kết quả đẩy phần xem lại câu sai xuống cuối, nút chính lại là báo cáo AI | 2.6 Kết quả → xem lại → luyện lại |
| p-istqb-05 | P1 | Điện thoại | Danh sách xem lại hiện đề tiếng Anh dù bài làm bằng tiếng Việt, còn lộ ký hiệu bảng | 2.6 Kết quả → xem lại → luyện lại |
| d-istqb-09 | P1 | Máy tính | Trang Phân tích năng lực quá tải: khoảng 12 khối, bảng 64 LO gần như toàn “Chưa làm” | 2.7 Phân tích, Lịch sử, Ngân hàng câu hỏi, thanh bên ISTQB |
| d-istqb-08 | P1 | Máy tính | Tên chương và tên LO mỗi màn một kiểu, lúc Việt lúc Anh | 2.8 Nhãn chương, LO, mức sẵn sàng và thuật ngữ |
| d-cross-05 | P1 | Cả hai | Cùng một khái niệm nhiều tên, tên mục khác tiêu đề trang, còn chữ tiếng Anh lọt vào giao diện | 3.1 Bảng tên gọi và lời chữ chung |
| d-en-home-06 | P1 | Máy tính | Chữ tiếng Anh lọt vào Tổng quan: 'Review 12 due words', cấp 'Wanderer' – cùng một cấp có ba tên | 3.1 Bảng tên gọi và lời chữ chung |
| d-en-home-07 | P1 | Máy tính | Thuật ngữ lẫn lộn: Hành trình / Lộ trình / Lộ trình khóa học; “Bài” vừa là chương vừa là bài; Cấp / level | 3.1 Bảng tên gọi và lời chữ chung |
| d-en-home-08 | P1 | Máy tính | Màn chào mừng vẫn mang tên cũ “Lingua Quest” thay vì “B&T English” | 3.1 Bảng tên gọi và lời chữ chung |
| d-cross-01 | P1 | Máy tính | Thanh bên chế độ Tiếng Anh quá dài: mục cuối bị cắt, mục đang mở không hiện | 3.2 Thanh bên máy tính |
| d-shell-ds-01 | P1 | Máy tính | Sidebar Tiếng Anh không vừa cửa sổ: mục cuối bị cắt nửa, phải cuộn mới thấy | 3.2 Thanh bên máy tính |
| d-cross-06 | P1 | Máy tính | Ô tìm kiếm Ctrl+K, Yêu thích và Ctrl+R chỉ phục vụ tiếng Anh, chọn kết quả là app tự đổi chế độ | 3.3 Tìm kiếm và lối tắt theo chế độ |
| d-shell-ds-02 | P1 | Máy tính | Ô tìm kiếm trên thanh trên chỉ tìm được nội dung Tiếng Anh và mở ra trống trơn | 3.3 Tìm kiếm và lối tắt theo chế độ |
| p-cross-07 | P1 | Điện thoại | Báo trạng thái mạng và đồng bộ mỗi nơi một kiểu, có chỗ nói sai | 3.5 Header điện thoại và trạng thái đồng bộ |
| p-shell-core-02 | P1 | Điện thoại | Thanh trên dùng hai dòng cho chế độ + tiêu đề, giữ chỗ cố định cho đồng bộ; bấm tiêu đề trang lại mở bảng đổi chế độ | 3.5 Header điện thoại và trạng thái đồng bộ |
| p-shell-core-03 | P1 | Điện thoại | Trạng thái đồng bộ/ngoại tuyến nói nhiều kiểu, số liệu vênh nhau và nghe như lỗi | 3.5 Header điện thoại và trạng thái đồng bộ |
| p-cross-01 | P1 | Điện thoại | Ba chế độ có ba bộ thanh tab và trang đầu khác nhau, việc cần làm hôm nay không nằm cùng chỗ | 3.6 Thanh tab điện thoại, gộp trang trùng và chuyển hướng |
| p-cross-02 | P1 | Điện thoại | Trạng thái trống ở tab chính là ngõ cụt, còn bảo sang máy tính dù điện thoại đã làm được | 3.7 Trạng thái rỗng, lỗi, ngoại tuyến và cần AI |
| p-shell-core-04 | P1 | Điện thoại | Trạng thái trống của các tab chính là ngõ cụt và bảo mở máy tính dù điện thoại làm được | 3.7 Trạng thái rỗng, lỗi, ngoại tuyến và cần AI |
| p-shell-core-06 | P1 | Điện thoại | Đăng xuất một chạm, không hỏi lại, nằm sát nút 'Đồng bộ ngay' | 3.8 Cài đặt, tài khoản, nhắc học và ghi chú cập nhật |
| d-en-home-01 | P0 | Cả hai | Bài học trong giáo trình không có gì để làm – nút chính lại là “Đánh dấu đã học xong” | 4.1 Bài giáo trình thành phiên học thật (P0) |
| d-en-home-02 | P1 | Máy tính | Trang Tổng quan không trả lời được “học gì bây giờ” – nhiều nút chính tranh nhau | 4.2 Trang Hôm nay của Tiếng Anh |
| d-en-home-05 | P1 | Máy tính | Lưới Tổng quan lệch cột: hàng thẻ gợi ý chia đôi còn lưới bên dưới chia 2/3–1/3, khoảng cách 16 và 24 px lẫn lộn | 4.2 Trang Hôm nay của Tiếng Anh |
| p-shell-core-01 | P1 | Điện thoại | Hôm nay không có một việc chính rõ ràng: 'Bước tiếp theo' nằm ở khối thứ tư, máy nhỏ không thấy | 4.2 Trang Hôm nay của Tiếng Anh |
| d-en-home-04 | P1 | Máy tính | Sáu trang cùng nói về tiến độ và kế hoạch: lặp khối, lặp số liệu và số liệu vênh nhau | 4.3 Phân vai các trang tiến độ |
| d-en-home-03 | P1 | Máy tính | Luồng người mới kết thúc ở trang kế hoạch 12 tuần, không dẫn vào bài học đầu tiên | 4.4 Người mới |
| d-en-productive-08 | P1 | Máy tính | Trang chủ Phòng nói không chỉ ra bài nên làm; 28 bài trộn A1–C1, không lọc theo trình độ | 4.5 Thư viện các phòng kỹ năng |
| d-en-receptive-01 | P1 | Máy tính | Thư viện Nghe/Đọc/Phim lấy “Tạo bằng AI” làm nút chính, còn “học gì tiếp” thì mờ nhạt và mỗi trang một kiểu | 4.5 Thư viện các phòng kỹ năng |
| p-en-a-03 | P1 | Điện thoại | Thư viện Đọc, Nghe, Ngữ pháp, Khóa học: số liệu và bộ lọc chiếm gần hết màn đầu, bài học bị đẩy xuống | 4.5 Thư viện các phòng kỹ năng |
| p-en-b-05 | P1 | Điện thoại | Phòng nói và Truyện tương tác mở ra là danh mục dài, không có 'việc nên làm tiếp' như Xưởng viết | 4.5 Thư viện các phòng kỹ năng |
| p-en-a-04 | P1 | Điện thoại | Màn nghe: trình phát dính ở đỉnh màn, thanh tốc độ và tab chặng nhỏ, khó dùng một tay | 4.6 Trình phát và trình đọc |
| d-en-receptive-04 | P1 | Máy tính | Trang Từ vựng lặp khối 8 ô thống kê + biểu đồ trên cả bốn tab, đẩy kho từ, luyện tập và từ điển xuống dưới | 4.7 Từ vựng và ôn thẻ |
| d-en-productive-04 | P1 | Máy tính | Bài nói đuổi/nghe-nhắc lại không có màn hoàn thành; mỗi dạng luyện nói kết thúc một kiểu | 4.8 Phòng nói |
| d-en-productive-10 | P1 | Máy tính | Phản hồi sau khi ghi âm: số đo chung chung đứng trước kết quả chính, nút chuyển câu bị đẩy xa | 4.8 Phòng nói |
| d-en-productive-03 | P1 | Máy tính | Trang kết quả Viết: bước tự sửa (Vòng 2) nằm cuối trang, xa danh sách lỗi; trình độ báo bằng bốn thang | 4.9 Xưởng viết |
| p-en-b-06 | P1 | Điện thoại | Gõ bài luận trên iPhone: số từ, đồng hồ và nút nộp nằm ở đáy nên bị bàn phím che; IELTS Writing còn để số từ dưới ô nhập cao nửa màn | 4.9 Xưởng viết |
| d-en-productive-05 | P1 | Máy tính | Trang Gia sư AI giấu nút 'Bắt đầu trò chuyện' dưới 7 thẻ phong cách trong vùng cuộn lồng | 4.10 Gia sư AI |
| d-code-03 | P1 | Máy tính | Trang Lộ trình Java lần đầu có ba nút chính cùng lúc (Bắt đầu, Làm bài xếp lớp, Cài Java), không rõ nên làm gì trước | 5.1 Trang đầu Lập trình và hai lộ trình |
| d-code-04 | P1 | Máy tính | Trang Chứng chỉ OCP: nút chính là “Thi thử” và 11 nút “Bài học” tô đầy làm lu mờ bước “Nên làm tiếp” | 5.1 Trang đầu Lập trình và hai lộ trình |
| p-code-03 | P1 | Điện thoại | Hai lộ trình trộn trong một chế độ, Tổng quan và mục tiêu ngày bỏ quên Khoá Java | 5.1 Trang đầu Lập trình và hai lộ trình |
| p-code-04 | P1 | Điện thoại | Tổng quan đặt thông tin tĩnh trên việc nên làm, bài thi dở bị đẩy xuống | 5.1 Trang đầu Lập trình và hai lộ trình |
| d-code-05 | P1 | Máy tính | Luyện tập và thi thử OCP làm khác hẳn màn thi ISTQB cho cùng một việc: thiếu phím tắt, chú thích, tiến độ và xem lại câu sai | 5.2 Bộ làm bài chung cho OCP và luyện Java |
| p-code-05 | P1 | Điện thoại | Luyện tập: nút “Bắt đầu luyện” khuất dưới 12 hàng chọn mảng | 5.2 Bộ làm bài chung cho OCP và luyện Java |
| p-code-06 | P1 | Điện thoại | Lượt luyện câu hỏi Java không toàn màn hình, mất khi đổi tab, kết thúc không xem lại câu sai | 5.2 Bộ làm bài chung cho OCP và luyện Java |
| d-code-02 | P1 | Máy tính | Màn làm bài tập: đề bài và trình soạn bị xếp chồng dưới 1280 px, nút “Chạy kiểm tra” rơi khỏi màn hình | 5.3 Màn bài tập Java |
| p-code-07 | P1 | Điện thoại | Bài Khoá Java: thanh 4 tab không dính, thấp 36px, đổi tab không về đầu nội dung | 5.3 Màn bài tập Java |
| d-code-06 | P1 | Máy tính | Bài học chứng chỉ là một khối chữ dài hơn 6.000 px, dòng ~110 ký tự, không mục lục, nút “đã đọc” chỉ ở cuối trang | 5.4 Bài OCP dài và hiển thị code |
| p-code-08 | P1 | Điện thoại | Bài OCP dài khoảng 14 màn hình, không mục lục, không tiến độ đọc, không nhớ chỗ đọc | 5.4 Bài OCP dài và hiển thị code |
| p-en-b-04 | P1 | Điện thoại | Trang chủ IELTS lần đầu: 7 ô toàn dấu gạch, ô 'Nói' lẻ một hàng, không có nút bắt đầu | 5.5 IELTS: trang chủ và lần đầu |
| d-en-productive-02 | P1 | Máy tính | Màn làm bài IELTS chật và cuộn lồng ba tầng: vẫn hiện toàn bộ khung ứng dụng, vùng đọc chỉ còn khoảng 480 px | 5.6 IELTS: màn làm bài |
| d-en-productive-06 | P1 | Máy tính | Ô soạn bài IELTS Writing dùng font serif: vỡ dấu tiếng Việt và khác hẳn trình soạn của Xưởng viết | 5.6 IELTS: màn làm bài |
| p-en-b-02 | P1 | Điện thoại | IELTS Reading: phải cuộn về đầu trang để chuyển Bài đọc/Câu hỏi, mất chỗ đang đọc | 5.6 IELTS: màn làm bài |
| p-en-b-03 | P1 | Điện thoại | IELTS Listening: nút phát trôi khỏi màn khi làm câu hỏi; nút 'Dừng' thực chất dừng hẳn và khoá nghe lại trong đề thi thử | 5.6 IELTS: màn làm bài |
<!-- APPENDIX-A:END -->

## Phụ lục B. Lệnh hay dùng (Git Bash)

Mỗi lệnh node/npm chạy trong cùng một lệnh Bash với dòng `export PATH` (biến không giữ giữa hai lần gọi).

```bash
# Node 20 theo .nvmrc
export PATH="/c/Users/Admin/AppData/Roaming/nvm/v20.20.0:$PATH"

# Cổng kiểm tra
npm run typecheck && npm run lint && npm test
npm run test:e2e            # tự build; routes.spec.ts chụp lại docs/screenshots/
npm run test:phone          # sau GĐ0; vào cổng kiểm tra từ GĐ2

# Sau GĐ0
npm run ui:shots                                   # chụp máy tính, bộ chuẩn
npm run ui:shots:phone                             # chụp điện thoại, bộ chuẩn
UI_SHOTS_ONLY='istqb' npm run ui:shots             # chụp nhanh một nhóm
UI_SHOTS_FULL=1 npm run ui:shots                   # thêm bộ mở rộng
UI_SHOTS_OUT=test-results/ui-shots/gd1-before npm run ui:shots   # ảnh đầu giai đoạn
npm run ui:metrics                                 # số đo theo mục 1
npm run ui:metrics -- --check                      # chỉ cho giảm so với file mốc
python scripts/ui_names_scan.py                    # quét tên gọi theo bảng 4.7

# So với mốc gần nhất (đầu giai đoạn hoặc lần chụp đủ gần nhất), không so với mốc GĐ0
python scripts/ui_sheet.py --compare test-results/ui-shots/gd1-before/desktop test-results/ui-shots/current/desktop
# Mốc GĐ0 (chỉ cho bảng chỉ tiêu và GĐ6): %LOCALAPPDATA%\bt-ui-baseline\gd0\
```

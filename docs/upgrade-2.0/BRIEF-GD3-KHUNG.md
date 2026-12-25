# Giao việc GĐ3 – khung app

Bối cảnh: `PLAN.md` mục 3–6. Lượt này chỉ đổi điều hướng, thêm một trang cho Lập trình và tìm kiếm trên điện thoại. Không đổi luật học, dữ liệu, cách chấm. Không thêm thư viện.

## 1. Thanh bên Tiếng Anh trên máy tính: 12 mục còn 6

| Mục | Mở | Gộp |
|---|---|---|
| Hôm nay | `/` | |
| Lộ trình | `/journey` | Hành trình, Giáo trình, Khóa video VOA (tab đang có) |
| Kỹ năng | `/skills` (trang mới) | Nghe, Nói, Đọc, Viết, Ngữ pháp, Truyện tương tác, Gia sư AI |
| Từ vựng | `/vocabulary` | giữ số thẻ cần ôn |
| Thi thử IELTS | `/ielts` | |
| Tiến độ | `/stats` | Tổng quan, Phiêu lưu, Huấn luyện AI (tab đang có) |

- Dùng cơ chế mục gộp sẵn có: `src/renderer/src/lib/navSections.ts`, `components/shell/SectionTabs.tsx`, `nav` của từng module. Thêm phần `skills`; tab hiện ở trang chính của từng kỹ năng, không hiện trong màn làm bài hay chế độ tập trung. Bảy tab phải vừa ở cửa sổ 1024.
- Trang `/skills`: mỗi kỹ năng một ô, có tên, trình độ hiện tại nếu đã có, và bài nên học tiếp nếu lấy được từ API đang có. Không thêm API chỉ để trang trí; không có dữ liệu thì mô tả một câu. Đặt trong module `journey`.
- Mọi đường dẫn cũ còn chạy và mục cha sáng đúng. Ctrl+1–6 theo thứ tự thanh bên; bảng phím tắt cập nhật theo.
- Tên "Lộ trình" chỉ dùng cho mục thanh bên; tab bên trong giữ tên cũ. Tên đặt ở `src/shared/names.ts` nếu file đó đang quản tên tương ứng.
- Bỏ tiêu đề nhóm khi thanh bên chỉ còn 6 mục. ISTQB giữ nguyên các mục.

## 2. Lập trình trên máy tính: "Lịch sử & Phân tích"

Mục thứ ba của thanh bên Lập trình, đường dẫn `/code/history`. Khai báo route **trước** `/code/:slug`, và kiểm tra không có bài tập nào mang slug `history`.

- Nội dung theo bản điện thoại `web/src/screens/code/History.tsx`: các lượt thi thử OCP, điểm, ngày, độ đúng theo từng mảng, mở lại kết quả cũ, đường tới luyện mảng yếu.
- Dùng lại API OCP có sẵn trong `src/modules/code`. Nếu thiếu thì thêm một API chỉ đọc có kiểu và test tích hợp.
- Chưa có lượt nào: trạng thái trống có nút sang thi thử.

## 3. Tìm kiếm trên điện thoại

- Nút kính lúp ở thanh đầu của các màn gốc (năm tab), cả ba chế độ, mở màn `/search`. Có nhãn cho trình đọc màn hình, vùng chạm ít nhất 44 px, thanh đầu không vỡ ở 320 px và cỡ chữ 1,3.
- Tìm trong nội dung **đã có trên máy**: bài giáo trình, bài nghe, đọc, truyện, ngữ pháp, từ của người học, thuật ngữ và bài ISTQB, bài Java, các màn của app. Phải chạy khi ngoại tuyến.
- Kết quả của chế độ đang dùng ở trên, chế độ khác thành nhóm riêng. Bỏ dấu tiếng Việt và chữ hoa khi so khớp; khớp đầu từ xếp trước. Luật so khớp là hàm thuần ở `src/shared`, có test.
- Nội dung nặng chỉ tải khi mở màn tìm; không làm gói đầu lớn lên. Gõ phải mượt.
- Có "Mở gần đây" (lưu trên máy), trạng thái chưa có kết quả, nút xóa ô tìm. Quay lại từ kết quả thì từ khóa còn nguyên.

## Test

- Cập nhật kỳ vọng là hệ quả trực tiếp ở `tests/renderer/desktop-nav.test.ts`, `desktop-routes`, `command-palette`, e2e `routes`, `keyboard`, `modules`, và các spec bấm mục thanh bên cũ. Không xóa, không skip test.
- Thêm route mới vào `tests/phone/routes.ts` và danh sách màn chụp của hai nền tảng (`scripts/ui-shots-phone.cjs`, `tests/visual/desktop.spec.ts`).
- Mọi chữ mới có tiếng Việt và tiếng Anh. Không viết cứng cỡ chữ, màu, bo góc.

## Báo cáo

File đã sửa và lý do; test đã sửa; chỗ cần xem ảnh; điều chưa làm.

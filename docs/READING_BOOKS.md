# Đọc sách của bạn – hướng dẫn sử dụng

Phần "Sách của bạn" trong **Phiêu lưu đọc** cho phép bạn đọc sách tiếng Anh của chính mình (EPUB hoặc .txt) ngay trong app, theo từng chương, kèm từ khó, câu hỏi hiểu bài, sổ tay, thống kê và nhắc đọc. Mọi thứ được lưu trên máy của bạn.

## Nhập và đọc sách

- **Nhập sách:** Phiêu lưu đọc → Sách của bạn → "Nhập sách", chọn file EPUB (không có DRM) hoặc .txt. Giữ tối đa 40 cuốn; sách quá dài chỉ nhập phần đầu (khoảng 600 000 từ).
- **Đọc theo chương:** đồng hồ chỉ chạy khi cửa sổ đang mở. Bấm "Đọc xong chương" ở cuối chương để được tính XP và tiến độ (lần đầu). Đọc nhanh hơn 600 từ/phút được coi là lướt nên không tính.
- **Từ khó:** các từ trên trình độ của bạn được gạch chân. Bấm vào từ để xem nghĩa tiếng Việt; "Lưu từ khó" đưa cả chương vào sổ từ vựng kèm câu ví dụ trong sách.
- **Tô sáng và ghi chú:** bôi đen một đoạn để tô màu, thêm ghi chú, hoặc nhờ AI giải thích câu.
- **Nghe cả chương:** "Nghe cả chương" đọc to từng đoạn, đoạn đang đọc được tô sáng; chọn tốc độ 0.75–1.15×. Rê chuột vào một đoạn để nghe từ đoạn đó.
- **Câu hỏi hiểu bài:** AI tạo câu hỏi cho chương (cần khóa AI); kết quả được lưu theo chương.
- **Nhớ chỗ đọc dở:** khi mở lại chương, thanh "Lần trước bạn dừng ở đoạn N/M" cho bạn đọc tiếp từ đó. Mục lục cũng ghi "đoạn N" ở chương đang đọc dở.
- **Phím tắt:** Alt+← / Alt+→ sang chương trước / sau. Trong các tab, dùng phím mũi tên, Home và End.

## Sổ tay và tìm trong sách

Trong trang của một cuốn sách có ba tab: **Mục lục**, **Sổ tay** và **Tìm trong sách**.

- **Sổ tay** gom mọi đoạn tô sáng và ghi chú của cả cuốn, theo thứ tự đọc, cùng các từ đã lưu từ sách.
  - Bấm vào một đoạn để mở chương đúng chỗ đó.
  - Bút chì để sửa ghi chú; thùng rác để bỏ đoạn tô sáng (có hỏi lại trước khi xóa).
  - "Lưu file .md" xuất sổ tay ra Markdown để giữ hoặc in; "Chép" sao chép cùng nội dung.
- **Ôn từ của sách:** nút "Ôn N từ của sách" (ở trang sách và trong Sổ tay) mở màn ôn thẻ chỉ với từ của cuốn đó.
- **Tìm trong sách:** gõ một từ hoặc cụm từ (không phân biệt hoa/thường, tìm theo đầu từ) để thấy mọi chỗ nó xuất hiện. Bấm vào kết quả để mở đúng đoạn.

## Thói quen đọc

Dải thống kê ở "Sách của bạn" có:

- **Tổng số:** chương và từ đã đọc, thời gian đọc, tốc độ trung bình, số cuốn đã đọc xong.
- **Chuỗi ngày đọc:** số ngày liên tiếp bạn đọc xong ít nhất một chương.
- **Biểu đồ 14 ngày:** số từ mỗi ngày; cột xanh lá là ngày đạt mục tiêu.
- **Mục tiêu hôm nay:** mặc định 15 phút. Bấm "đổi" để đặt số phút (1–240) hoặc số chương (1–20) mỗi ngày.
- **Nhắc giữ chuỗi:** nếu đang có chuỗi mà đến giờ nhắc (mặc định 21:00) bạn chưa đọc, app nhắc một lần qua Telegram và Windows.
- **Tổng kết tuần:** tối Chủ nhật (từ 20:00) app gửi tổng kết tuần đọc sách. Bật/tắt bằng công tắc ngay bên dưới.

## Trên điện thoại (Telegram)

Khi đã kết nối bot Telegram trong Cài đặt:

| Lệnh                  | Tác dụng                                                                     |
| --------------------- | ---------------------------------------------------------------------------- |
| `/sach`               | Đọc tiếp cuốn gần nhất, đúng trang bạn dừng (trong app hoặc trên điện thoại) |
| `/sach ds`, `/sach 2` | Danh sách sách; mở cuốn thứ 2 trong danh sách                                |
| `/sach tk`            | Thống kê đọc sách, mục tiêu hôm nay, chuỗi ngày và biểu đồ 14 ngày           |
| `/sach tuan`          | Tổng kết 7 ngày qua so với tuần trước                                        |
| `/sach tim <từ>`      | Tìm trong cuốn gần nhất, với nút mở đúng trang                               |
| `/sach nhac`          | Xem giờ nhắc; `/sach nhac tat`, `/sach nhac bat`, `/sach nhac 21:30`         |

Trên điện thoại, các nút dưới mỗi trang dùng để lật trang, lưu từ khó của trang, và "✅ Xong chương" ở trang cuối (được tính như trong app).

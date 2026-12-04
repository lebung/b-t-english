# Phản biện trải nghiệm bản điện thoại và kế hoạch cá nhân hoá (12/2026)

Góc nhìn kép: người học lần đầu mở app trên iPhone, và một product designer kiêm kỹ sư frontend làm app học cho số đông.
Phạm vi: bản web PWA trong `web/` (cũng là app iOS bọc bằng Capacitor trong `mobile/`), các chế độ Tiếng Anh, ISTQB, Lập trình.

## 1. Vấn đề, xếp theo mức ảnh hưởng tới người dùng

| #   | Vấn đề                                                                  | Màn / file                               | Vì sao khó chịu                                                           | Cách sửa                                                                                                      | Công sức | Trạng thái |
| --- | ----------------------------------------------------------------------- | ---------------------------------------- | ------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- | -------- | ---------- |
| 1   | Đề ISTQB chỉ có tiếng Anh, trong khi lời giải tiếng Việt                | `istqb/Exam.tsx`, desktop `ExamPage.tsx` | Người học tiếng Anh yếu mất sức đọc đề thay vì học kiến thức; bỏ cuộc sớm | Bản dịch 642 câu (`bank-vi.json`), chọn Việt / Song ngữ / Anh, nút “Xem bản gốc”, thi như thật bằng tiếng Anh | Lớn      | **Đã làm** |
| 2   | Không có mục tiêu, ngày thi: app không biết bạn cần gì                  | `istqb/Home.tsx`, `code/Home.tsx`        | Mở app ra không biết hôm nay nên làm gì, bao nhiêu là đủ                  | Bước thiết lập 30 giây theo tài khoản: ngày thi, số câu/ngày, ngôn ngữ, thêm giờ                              | Vừa      | **Đã làm** |
| 3   | Thiếu “một việc nên làm ngay” cá nhân hoá ở ISTQB                       | `istqb/Home.tsx`                         | Trang tổng quan nhiều số liệu nhưng không dẫn hành động                   | Thẻ Hôm nay: nút việc tiếp theo (đề đầu tiên / LO yếu nhất / luyện thích ứng)                                 | Nhỏ      | **Đã làm** |
| 4   | Thuật ngữ khó hiểu: mức sẵn sàng, độ tin cậy, LO, K-level, mức nắm vững | `istqb/Home.tsx`                         | Người mới nhìn biểu đồ không hiểu, mất niềm tin vào con số                | Nút “?” mở bảng giải thích ngắn                                                                               | Nhỏ      | **Đã làm** |
| 5   | Không có động lực quay lại mỗi ngày ở ISTQB/Java                        | Home các chế độ                          | Không thấy tiến bộ trong ngày, không có chuỗi ngày                        | Tiến độ hôm nay so với mục tiêu, chuỗi ngày học (lửa), nhắc giữ chuỗi, gợi ý nhịp theo số ngày còn lại        | Vừa      | **Đã làm** |
| 6   | Lựa chọn luyện (thêm giờ) chỉ nhớ theo máy                              | `istqb/parts.tsx`                        | Đổi điện thoại/đăng nhập máy khác phải chọn lại                           | Chuyển sang hồ sơ tài khoản `account_prefs` (đồng bộ)                                                         | Nhỏ      | **Đã làm** |
| 7   | Không có thông báo nhắc học                                             | app iOS                                  | Người học quên, chuỗi đứt                                                 | Thông báo cục bộ trên iPhone theo giờ chọn trong Cài đặt; trình duyệt hiện dải nhắc khi quá giờ mà chưa học   | Vừa      | **Đã làm** |
| 8   | Chưa có cỡ chữ riêng trong app                                          | toàn app                                 | Người lớn tuổi đọc đề dài mỏi mắt                                         | Cỡ chữ Nhỏ / Vừa / Lớn / Rất lớn theo tài khoản; chữ trong đề đổi từ px sang rem để co giãn                   | Nhỏ      | **Đã làm** |
| 9   | Kết quả bài thi chưa so với lần trước                                   | `istqb/Result.tsx`                       | Thiếu cảm giác tiến bộ                                                    | Dòng tăng/giảm so với bài cùng loại trước, trên điện thoại và máy tính                                        | Nhỏ      | **Đã làm** |
| 10  | Bản dịch chưa có người duyệt chuyên môn                                 | `bank-vi.json`                           | Có thể có câu dịch gượng                                                  | Nút “Báo dịch chưa ổn” (4 loại lỗi + ghi chú), ghi bảng đồng bộ `istqb_translation_reports`                   | Vừa      | **Đã làm** |

Những điểm đã ổn (giữ nguyên): tab Tiếng Anh, chế độ làm bài toàn màn hình, vuốt chuyển câu, thanh dưới tránh vùng an toàn, ô nhập 16px chống zoom.

## 2. Cá nhân hoá cho số đông (không giả định chỉ có một người dùng)

- **Dữ liệu tách theo tài khoản**: hồ sơ học là một dòng `account_prefs` của chính tài khoản (Supabase RLS theo `user_id`), cache và bài đang làm lưu theo `userId`; đăng xuất xoá bài dở của người đó.
- **Người mới chưa có dữ liệu**: thẻ thiết lập thay cho biểu đồ trống, việc đầu tiên là đề chuẩn để đo mức.
- **Người học lâu**: việc tiếp theo dựa vào LO yếu nhất dưới 65%.
- **Người chỉ có 5 phút**: mục tiêu 5 câu/ngày, chuỗi ngày vẫn giữ.
- **Sát ngày thi**: gợi ý nhịp đổi theo số ngày còn lại.
- **Khả năng tiếp cận**: nút tối thiểu 36–44px, thao tác một tay ở nửa dưới màn hình, chế độ tối có sẵn, thuộc tính `lang` đúng cho trình đọc màn hình (vi/en).

## 3. Học và thi ISTQB bằng tiếng Việt

- **Nội dung**: `src/modules/istqb/content/bank-vi.json`, mỗi câu `{hash, stem, options}`. `hash` là FNV-1a của câu gốc tiếng Anh; câu gốc đổi (phiên bản mới, đổi giáo trình) thì bản dịch tự bị bỏ qua và màn hình ghi “chưa có bản dịch”, không bao giờ dịch máy rồi coi như chuẩn.
- **Quy tắc dịch**: thuật ngữ chuẩn giữ tiếng Anh kèm nghĩa tiếng Việt lần đầu, giữ nhấn mạnh KHÔNG/HAI, giữ nguyên bảng, code, số liệu.
- **Ai duyệt**: bản dịch của B&T (không chính thức). Câu AI tạo hoặc nhập ảnh trên máy tính chưa có bản dịch và hiện bản gốc.
- **Cập nhật khi giáo trình đổi**: chạy lại dịch cho các câu có hash lệch; test `istqb-lang.test.ts` sẽ đỏ nếu câu nào thiếu hoặc lệch.
- **Bản quyền**: chỉ dịch câu luyện của B&T và ngân hàng mở; đề mẫu chính thức ISTQB không được dịch hay đồng bộ.
- **Thống kê chung**: ngôn ngữ chỉ lưu trên bài đang làm trong máy (`lang`), bị bỏ khi nộp, nên điểm, mức nắm vững và lịch sử tính chung, đồng bộ đúng với máy tính.
- **Thi như thật**: nút “Thi như thật bằng tiếng Anh” và tuỳ chọn +25% thời gian (75 phút) theo quy định ISTQB.
- **Máy tính**: màn làm bài và xem lại có thanh chọn Việt / Song ngữ / Anh, nút xem bản gốc.

## 4. Kế hoạch test

**Tự động (vitest)**

- `tests/unit/istqb-lang.test.ts`
  - Đủ 642/642 câu có bản dịch khớp hash, không có bản dịch mồ côi.
  - Khoá phương án, số `|` của bảng, khối code và mọi con số khớp bản gốc.
  - Không có “Đúng/Sai” trong phương án.
  - Phát hiện lộ đáp án: đáp án đúng dài hẳn chỉ trong bản dịch phải dưới 3% (thực tế 0 sau khi cân lại 42 câu).
  - Câu có NOT phải còn KHÔNG/NOT.
  - Câu gốc sửa, câu AI, bản dịch thiếu phương án thì quay về tiếng Anh và báo thiếu.
  - Tra theo hash khi không có mã câu (màn thi desktop).
- `tests/unit/web-prefs.test.ts`
  - Hồ sơ mặc định an toàn với dữ liệu hỏng; ghi rồi đọc lại; gộp thay đổi; hai tài khoản tách nhau.
  - Đếm ngày tới ngày thi theo lịch máy.
  - Chuỗi ngày (có/không học hôm nay, ngắt quãng).
  - Đếm câu ISTQB, thuật ngữ, Java theo ngày.
  - Ngôn ngữ đề không lọt vào bản ghi đồng bộ.
- `tests/unit/web-sync.test.ts`: bảng `account_prefs` được kéo bù một lần cho cache của bản 1.1.0 mà không lùi con trỏ.
- Toàn bộ bộ test, typecheck desktop và web, eslint, build web.

**Thủ công trên cỡ điện thoại (375×812, sáng và tối)**

1. Tài khoản mới: vào ISTQB thấy thẻ thiết lập, đặt ngày thi và 5 câu/ngày, chọn Tiếng Việt, Bắt đầu, thấy thẻ Hôm nay với đếm ngược.
2. Luyện thích ứng 10 câu tiếng Việt: đề và phương án tiếng Việt, nút “Xem bản gốc tiếng Anh” đổi qua lại, kiểm tra đáp án, lời giải vẫn hiện.
3. Đổi ngôn ngữ giữa bài trong bảng câu (Song ngữ): có mục “Đối chiếu song ngữ”.
4. Nộp bài, xem lại câu theo ngôn ngữ đã chọn, thẻ Hôm nay tăng số câu, chuỗi ngày bật màu.
5. “Thi như thật bằng tiếng Anh”: đề tiếng Anh, 75 phút khi bật thêm giờ.
6. Nút “?” mở giải thích chỉ số.
7. Java: thẻ thiết lập riêng, đếm câu luyện/thi thử.
8. Đăng xuất và đăng nhập tài khoản khác: hồ sơ, bài dở không lẫn.
9. Máy tính: màn thi ISTQB có thanh Việt / Song ngữ / Anh, xem lại kết quả cũng vậy; trang ngân hàng câu vẫn hiện bản gốc.

## 5. Máy tính

- Trang chủ ISTQB có dải Hôm nay: số câu đã làm hôm nay so với mục tiêu, ngày thi và đếm ngược, chọn ngôn ngữ đề (lưu trên máy).
- Màn làm bài và kết quả: chọn Việt / Song ngữ / Anh, xem bản gốc; kết quả có dòng so với bài cùng loại trước.
- Test: `tests/unit/web-extras.test.ts` (so điểm, nhắc học, cỡ chữ, báo lỗi dịch, đếm ngày).

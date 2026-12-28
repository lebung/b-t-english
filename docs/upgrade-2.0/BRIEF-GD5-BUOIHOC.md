# Giao việc GĐ5 – Buổi học

Bối cảnh: `PLAN.md` mục 1, 5, 6, 7. GPT làm luật và dữ liệu, Gemini làm giao diện, **hai bên chạy song song** trên hai nhánh. Kiểu chung đã có ở `src/shared/session.ts`; cần đổi kiểu thì ghi rõ trong báo cáo, không tự đổi tên trường.

## Người học thấy gì

Mở Hôm nay, chọn 10 / 20 / 40 phút, bấm **Bắt đầu**. App đưa đi qua Ôn → Nghe/Đọc → Nói/Viết → Kiểm tra. Thoát lúc nào cũng được; mở lại thì tiếp ở chặng chưa xong. Hết buổi có màn tổng kết ngắn.

## Quyết định đã chốt

1. **Buổi học là cách nhìn kế hoạch hôm nay**, không phải kế hoạch thứ hai. Chặng là dòng của bảng `lessons` hôm nay, vốn đã đồng bộ. Không thêm bảng, không đồng bộ bài dở.
2. Loại chặng suy từ `module`: `vocabulary` → review; `listening`, `reading`, `journey`, `voa`, `cinema`, `grammar` → input; `writing`, `speaking` → output.
3. Chặng **Kiểm tra** không ghi vào `lessons` (bản 1.47.0 sẽ mở nhầm đường dẫn). Trạng thái của nó đọc từ sự kiện bằng chứng của ngày hôm đó.
4. Số phút chọn riêng cho hôm nay lưu trên máy; chưa chọn thì lấy mức gần nhất với `dailyMinutes`. Không sửa `dailyMinutes` trong hồ sơ.
5. Đổi số phút chỉ thay các dòng **chưa làm**. Dòng đã xong hoặc bỏ qua giữ nguyên và tính vào ngân sách. Đã làm vượt mức mới thì không thêm chặng.
6. Tổng phút, kể cả chặng kiểm tra, không vượt số phút đã chọn. Gợi ý: 10 phút gồm ôn, một bài ngắn, kiểm tra; 20 phút thêm giáo trình hoặc nói/viết; 40 phút đủ bốn loại. Không có thẻ cần ôn thì bỏ chặng ôn. Không có bài vừa thì ít chặng hơn, không nhét bài sai bậc.
7. Cùng chủ đề là ưu tiên mềm: đúng bậc và chưa học quan trọng hơn. Không ghép được thì `topic: null`.
8. Kiểm tra gồm 3–5 câu trắc nghiệm từ nội dung có sẵn (ngữ pháp, từ, câu hỏi nghe/đọc), gắn với buổi hoặc với lỗi còn mở. Ưu tiên câu người học chưa gặp. Không đủ 3 câu thì bỏ chặng này.
9. Nói/Viết khi không có AI hay mất mạng vẫn làm được và tính là đã luyện.
10. Chỉ áp dụng cho Tiếng Anh. ISTQB và Lập trình giữ nguyên trong lượt này. Không hiện thanh buổi học trong phòng thi thử, xếp lớp.

## Phần của GPT

- `src/shared/session.ts` hoặc `src/core/session.ts`: hàm thuần dựng chặng, chọn bài, xem trạng thái, dựng câu kiểm tra. Cả hai nền tảng cùng gọi, cùng đầu vào cho cùng kết quả. Thay phần trùng trong `buildDailyPlan`, không để hai luật chạy song song.
- Máy tính: thêm kênh vào `src/modules/journey/contract.ts` và dịch vụ:
  - `journey:session` `()` → `LearningSession`
  - `journey:sessionMinutes` `({ minutes })` → `LearningSession`
  - `journey:sessionSkip` `({ key })` → `LearningSession`, kể cả `key: 'check'`
  - `journey:sessionCheck` `()` → `SessionCheck`
  - `journey:sessionCheckAnswer` `({ id, choice })` → `SessionCheck`, ghi một sự kiện bằng chứng, gọi lặp không ghi thêm
- Điện thoại, tệp mới `web/src/lib/en-path/session.ts`, theo kiểu hàm thuần trả dòng cần ghi như `journey.ts`:
  - `sessionOf(cache, now): LearningSession`
  - `sessionMinutesRows(cache, minutes, now): PushRow[]`
  - `sessionSkipRows(cache, key, now): PushRow[]`
  - `sessionCheckOf(cache, now): SessionCheck`
  - `sessionCheckAnswerRows(cache, id, choice, now): PushRow[]`
- Đường dẫn chặng kiểm tra: `/session/check` trên cả hai nền tảng.
- Xong một chặng ở màn bài học thì trạng thái tự đổi như `autoComplete` hiện nay, không cộng XP lần hai.
- Test: 10/20/40 phút không vượt ngân sách ở mọi bậc; đổi 40 → 10 → 40 giữa buổi không mất dòng đã xong, không nhân dòng, không hồi sinh sai sau đồng bộ; thoát giữa chừng rồi mở lại; qua nửa đêm; hai máy cùng ngày; ngoại tuyến; hồ sơ mới chưa có dữ liệu; hết sạch bài; ngang bằng hai nền tảng.
- Không sửa tệp giao diện `.tsx`. Chạy typecheck, lint, vitest, rồi commit lên nhánh của bạn.

## Phần của Gemini

- **Thẻ Hôm nay** (`DashboardPage.tsx`, `web/src/screens/Today.tsx`): nút chọn 10 / 20 / 40 phút, dải chặng lấy từ `LearningSession`, một nút **Bắt đầu** hoặc **Học tiếp**. Buổi xong thì thẻ báo đã xong và mời việc phụ. Các trường hợp ưu tiên có sẵn (bài đang dở, xếp lớp, thiết lập) giữ nguyên.
- **Màn `/session`**: đường chặng theo bản mẫu `mockups/b-duong-hoc.html`, chặng hiện tại nổi bật, số phút còn lại, nút Bắt đầu chặng, Bỏ qua chặng. Buổi xong thì hiện tổng kết: chặng đã làm, số câu đúng ở phần kiểm tra, một việc nên làm tiếp. Không pháo giấy, không khen quá lời.
- **Màn `/session/check`**: từng câu một, chọn đáp án rồi hiện đúng/sai và giải thích, sang câu tiếp. Dùng bàn phím được.
- **Thanh buổi học** trong màn bài: mở bài từ buổi thì có thanh mỏng "Buổi học · chặng 2/4", nút về buổi, và khi chặng xong thì đổi thành "Chặng tiếp theo". Mở bài từ nơi khác thì không có thanh. Đặt ở khung chung, không chép vào từng màn.
- **Đọc và Nghe trên máy tính rộng (từ 1280px)**: tài liệu 65%, câu hỏi 35%, mỗi cột cuộn riêng. Hẹp hơn giữ như cũ. Điện thoại: câu hỏi từng bước, tài liệu ở bảng kéo lên, mở được bất cứ lúc nào.
- Có đủ trạng thái đang tải, lỗi, rỗng, ngoại tuyến. Dùng thành phần và token sẵn có, đủ sáng/tối, chữ lớn, 320/390/1024/1280, giảm chuyển động, trình đọc màn hình. Mọi chữ có tiếng Việt và tiếng Anh; dùng "thẻ cần ôn", không viết hoa giữa câu.
- Gọi đúng tên kênh và hàm ở phần GPT. Chúng chưa có trên nhánh của bạn, nên lỗi kiểu ở đúng các tên đó là chấp nhận được; **không viết bản thay thế hay dữ liệu giả**.
- Không sửa `src/core`, `src/main`, `src/modules/*/main`, `web/src/lib/en-path/session.ts`. Không chạy lệnh terminal hay git, không đọc ngoài thư mục được giao.

## Báo cáo của mỗi bên

Tệp đã sửa, việc chưa chắc, phần chưa làm. GPT kèm kết quả kiểm tra thật.

# Giao việc GĐ4 – dữ liệu bằng chứng

Bối cảnh: `PLAN.md` mục 2, 3, 6. Lượt này chỉ làm dữ liệu và luật, **không đổi giao diện**. GĐ5 (Buổi học) và GĐ7 (Tiến độ theo bằng chứng, Lỗi cần sửa lại) sẽ dùng.

## Mục tiêu

Mỗi lần người học trả lời hay hoàn thành một phần có thể đánh giá, app ghi một **sự kiện chỉ thêm**. Hai máy cùng học ngoại tuyến rồi đồng bộ: không mất lượt, không đếm hai lần, không nhân XP.

## 1. Sự kiện

Bảng mới `evidence_events`. Kiểu và luật chung ở `src/shared/evidence.ts`, dùng cho cả hai nền tảng. Trường tối thiểu:

- `id`: mã duy nhất toàn cục tạo ở máy ghi, cũng là khóa đồng bộ.
- `at`, `mode` (english, istqb, code), `skill`.
- `method`: cách làm thật: nghe, đọc, nói, viết, chọn đáp án, gõ đáp án, ôn thẻ, chạy test. Bước tên "listen" mà người học đọc chữ thì ghi là đọc.
- `source` và `ref`: bài nào, câu nào. `target`: điểm kiến thức được kiểm (điểm ngữ pháp, từ, LO, mảng OCP, mẫu lỗi).
- `outcome`: đúng, sai, một phần, hoặc đã luyện; `score` nếu có.
- `basis`: đáp án, JUnit, phép đo, AI, tự đánh giá. Chỉ ba loại đầu về sau được tính là "đã kiểm chứng".
- `novel`: người học gặp đúng câu này lần đầu hay không. Tính khi ghi, từ dữ liệu trên máy.

Không lưu bài viết, bản ghi lời nói, hay nội dung đề ISTQB riêng tư trong sự kiện; chỉ lưu mã tham chiếu. Đã ghi thì không sửa. "Xóa dữ liệu học" (`src/shared/resetScope.ts` và phần tương ứng trên điện thoại) phải xóa cả bảng này.

## 2. Nơi ghi

Tìm mọi chỗ chấm bài ở cả hai nền tảng: giáo trình, ngữ pháp, nghe, đọc, viết, nói, ôn thẻ, IELTS, xếp lớp, ISTQB, OCP, bài Java. Ghi cùng giao dịch với kết quả đang lưu; bấm đúp hay nộp lại không tạo sự kiện thừa. Ghi sự kiện không được cộng XP hay đổi điểm kỹ năng.

Bảng nào đã là nhật ký chỉ thêm và đủ thông tin (ví dụ `review_logs`, bảng câu trả lời ISTQB) thì **không chép đôi**: viết hàm đọc đưa nó về cùng kiểu sự kiện. Nêu rõ trong báo cáo bảng nào dùng cách nào.

## 3. Đồng bộ

- Khai báo ở `src/main/kernel/cloud/syncTables.ts` với `since` đúng phiên bản sắp phát hành, và phần tương ứng ở `web/src/lib/sync.ts`. Không đổi schema Supabase (`sync_rows` lưu JSON chung).
- Chứng minh bằng test: máy đang chạy bản 1.47.0 nhận dòng của bảng lạ thì không lỗi, không kẹt con trỏ đồng bộ, không xóa dòng đó. Đọc cả bot máy chủ ở `supabase/functions`.
- Ước tính số dòng sau một năm học đều, và ảnh hưởng tới lần tải đầu trên điện thoại cùng bộ nhớ đệm. Nếu lớn thì đề xuất cách gộp phần cũ, chưa cần làm.

## 4. Đếm lỗi

`learner_mistakes.count` đang mất lượt khi hai máy cùng tăng. Cách làm: số lượt mới lấy từ sự kiện, số cũ giữ làm mốc. Bản 1.47.0 vẫn đọc và ghi bảng này, nên không đổi nghĩa cột cũ theo cách làm bản cũ hiện sai. Viết rõ công thức và chứng minh không đếm hai lần khi một máy cũ và một máy mới cùng dùng.

## 5. Luật đọc

Hàm thuần ở `src/shared/evidence.ts`, có test, chưa nối giao diện:

- `evidenceState(events, now)` cho từng `target`: Đã kiểm chứng, Cần củng cố, Đang vướng, hoặc Mới luyện. "Đã kiểm chứng" đòi hỏi câu mới (`novel`), đúng, `basis` khách quan, và cách lần học đầu ít nhất một ngày.
- `openMistakes(events)`: lỗi chưa làm đúng lại ở một câu khác.

## Test bắt buộc

- Hai máy cùng ngoại tuyến, cùng một lỗi, đồng bộ theo cả hai thứ tự: đủ lượt, XP không đổi.
- Đồng bộ lặp lại, đứt giữa chừng: không nhân đôi.
- Nâng cấp từ cơ sở dữ liệu 1.47.0 có dữ liệu: mọi bảng cũ nguyên vẹn. Thử trên bản sao tạo trong test, không chạm dữ liệu thật của người dùng.
- Sao lưu và khôi phục giữ sự kiện.
- `npm run typecheck`, `npm run lint`, vitest xanh.

## Báo cáo

Bảng nơi ghi → `method`, `basis`, `target`; công thức đếm lỗi; kết quả thử với bản cũ; ước tính dung lượng; việc chưa chắc.

# Giao việc GĐ7 – Tiến độ theo bằng chứng và "Lỗi cần sửa lại"

Bối cảnh: `PLAN.md` mục 1, 3, 5, 7; cuối `BAOCAO-GD4-BANGCHUNG.md`. GPT làm luật và dữ liệu, Gemini làm giao diện, **chạy song song** trên hai nhánh. Kiểu chung ở `src/shared/mastery.ts`; cần đổi thì ghi rõ trong báo cáo, không tự đổi tên trường.

## Người học thấy gì

- **Hôm nay** có mục "Lỗi cần sửa lại": tối đa 3 lỗi, mỗi lỗi một nút **Sửa lại**. Hết lỗi thì mục này biến mất.
- Bấm **Sửa lại** thì làm 1–3 câu **khác** cùng chủ đề. Đúng thì lỗi rời danh sách.
- **Tiến độ** cho biết từng chủ đề đang ở đâu: Đã kiểm chứng / Cần củng cố / Đang vướng, và vì sao chưa được kiểm chứng.

## Quyết định đã chốt

1. Chỉ Tiếng Anh. ISTQB và Lập trình đã có báo cáo riêng, giữ nguyên.
2. **Nhóm, không phải từng bài.** Một bài đọc hay bài giáo trình bị hỏi hết câu ngay lần đầu, nên nếu tính theo `target` thì không bao giờ kiểm chứng được. Nhóm:
   - Ngữ pháp: theo chủ điểm (`grammar:<topic>`), gộp cả câu ngữ pháp của bài giáo trình khi có liên kết rõ; không rõ thì theo đơn vị giáo trình.
   - Đọc, Nghe: theo bậc CEFR của bài (`reading:B1`). Câu tình huống giáo trình thuộc nhóm Đọc cùng bậc.
   - Từ vựng: theo đơn vị giáo trình, từ ngoài giáo trình thì theo bậc.
   - Nói, Viết: theo dạng bài và bậc nếu biết.
   - Không suy được nhóm thì bỏ khỏi trang, không tạo nhóm "Khác".
3. **Đã kiểm chứng**: từ ngày hôm sau lần học đầu của nhóm trở đi, trong 5 câu khách quan **chưa gặp** gần nhất có ít nhất 3 câu, và đúng từ 80%. Đoán trúng một câu trắc nghiệm chưa đủ.
4. **Đang vướng**: ít nhất 2 lỗi mở ở hai câu khác nhau và đúng dưới 60% trong 5 câu khách quan gần nhất. **Đã luyện**: chưa có câu khách quan nào. Còn lại là **Cần củng cố**.
5. Đã kiểm chứng mà sau đó sai nhiều thì tụt lại theo đúng luật trên. Không có trạng thái vĩnh viễn.
6. **Gỡ lỗi**: giữ luật GĐ4 – một câu khác cùng đích, đúng, chấm khách quan, làm sau. Câu cùng nhóm khác đích cũng gỡ được khi làm từ phần Sửa lại.
7. **Lỗi AI chỉ ra** (`mistake:` và sổ `learner_mistakes`): không có câu khách quan, nên rời danh sách khi 3 bài viết/nói có nhận xét AI sau đó không lặp lại lỗi. Ghi là "không lặp lại", **không bao giờ** ghi "Đã kiểm chứng". Người học tự xóa được, dùng `mistake-reset` sẵn có.
8. **Phép đo nói đuổi**: từ 80% là đạt, dưới 80% là lỗi mở. Áp dụng lúc đọc, không sửa sự kiện đã ghi. Chỉ với thang 0–1; điểm IELTS là band, không dùng ngưỡng này.
9. Bài thi thử IELTS và xếp lớp vẫn góp bằng chứng, nhưng không đưa câu đề thi vào phần Sửa lại.
10. Danh sách lỗi: tối đa 20, gộp các lần sai cùng một câu. Ưu tiên lỗi lặp nhiều, rồi lỗi mới. Dữ liệu cũ trước 2.0 vẫn đọc được.
11. Không thêm bảng, không đổi schema, không cộng XP cho việc sửa lỗi (chống cày điểm). Không phần thưởng, không phần trăm "tới IELTS".

## Phần của GPT

- `src/core/mastery.ts`: hàm thuần, cả hai nền tảng cùng gọi, cùng đầu vào cho cùng kết quả. Dùng chung ngân hàng câu với `src/core/sessionCheck.ts`, tách phần chung ra nếu cần, không chép. `evidenceState` cũ không còn ai dùng thì xóa cùng test cũ của nó.
- Chặng Kiểm tra trong buổi học cũng ưu tiên câu giúp kiểm chứng: nhóm đang chờ kiểm lại, câu chưa gặp. Giữ 3–5 câu và mã câu ổn định trong ngày.
- Máy tính, thêm vào `src/modules/journey/contract.ts` và dịch vụ:
  - `journey:mastery` `()` → `MasteryOverview`
  - `journey:masteryTopic` `({ id })` → `MasteryDetail | null`
  - `journey:retry` `({ id })` → `RetryQuiz | null`
  - `journey:retryAnswer` `({ id, run, item, choice })` → `boolean`, gọi lặp không ghi thêm
  - `journey:mistakeDismiss` `({ id })` → `boolean`, chỉ với lỗi `source: 'ai'`
- Điện thoại, tệp mới `web/src/lib/en-path/mastery.ts`:
  - `masteryOf(cache, now): MasteryOverview`
  - `masteryTopicOf(cache, id, now): MasteryDetail | null`
  - `retryOf(cache, id, now): RetryQuiz | null`
  - `retryAnswerRows(cache, id, run, item, choice, now): PushRow[]`
  - `mistakeDismissRows(cache, id, now): PushRow[]`
  - Nạp chậm: thêm vào `sessionLoader.ts` hoặc một bộ nạp cùng kiểu, tên `loadMastery()`. Gói mở đầu (hiện 745.616 byte) không tăng quá 5 KB.
- Tốc độ: một năm dữ liệu (khoảng 22.000 lượt) tính xong dưới 150 ms trên máy này.
- Test: ranh giới 24 giờ và qua nửa đêm; đoán trúng một câu; tụt trạng thái; làm lại đúng câu cũ không gỡ lỗi; hai máy ngoại tuyến rồi đồng bộ; lỗi AI sau 3 bài sạch và khi lặp lại; band IELTS; nội dung đã bị gỡ; hồ sơ trống; ngang bằng hai nền tảng.
- Không sửa tệp `.tsx`. Chạy typecheck, lint, vitest, rồi commit lên nhánh của bạn.

## Phần của Gemini

- **Hôm nay** (`DashboardPage.tsx`, `web/src/screens/Today.tsx`): mục "Lỗi cần sửa lại" ngay dưới thẻ buổi học. Mỗi dòng: chủ đề, câu đã sai rút gọn, nút Sửa lại (hoặc Học lại khi `retry` là false). Có link "Xem tất cả" khi còn nhiều hơn 3. Không cạnh tranh với nút chính của thẻ buổi học.
- **Trang `/progress`**: một câu tóm tắt đọc được ngay, rồi các kỹ năng, mỗi kỹ năng liệt kê chủ đề theo thứ tự Đang vướng → Cần củng cố → Đã kiểm chứng → Đã luyện. Mỗi chủ đề nói bước tiếp theo từ `need` (ví dụ "Kiểm lại được từ ngày mai", "Đúng thêm 2 câu mới"). Trạng thái có chữ và biểu tượng, không chỉ màu. Nhiều chủ đề thì gọn lại, không đổ hàng trăm dòng.
- **`/progress/topic/:id`**: trạng thái và lý do, lỗi còn mở, câu đã làm, nút học lại.
- **`/progress/mistakes`**: toàn bộ lỗi mở. Lỗi AI hiện "Không lặp lại 1/3 bài", có nút xóa kèm xác nhận.
- **`/progress/retry/:id`**: dùng lại giao diện từng câu của `SessionCheckPage`/`SessionCheck` – tách thành phần chung nếu cần, không chép. Xong thì nói rõ lỗi đã gỡ hay chưa và một việc nên làm tiếp.
- **Đường vào**: máy tính thêm mục "Năng lực" vào nhóm Tiến độ ở `src/renderer/src/lib/navSections.ts`, đứng đầu nhóm. Điện thoại: khối tóm tắt có link ở đầu tab Tiến độ (`web/src/screens/Stats.tsx`), không thêm tab.
- **Kết quả IELTS máy tính** (`ResultPage.tsx`): thêm nút phụ "Luyện phần khác" như điện thoại.
- Đủ trạng thái đang tải, lỗi, rỗng (người mới chưa có gì), ngoại tuyến. Dùng thành phần và token sẵn có; sáng/tối, chữ lớn, 320/390/1024/1280, bàn phím, trình đọc màn hình. Mọi chữ có tiếng Việt và tiếng Anh. Lời văn bình thường, không khen quá lời, không trách.
- Gọi đúng tên kênh và hàm ở phần GPT. Chúng chưa có trên nhánh của bạn nên lỗi kiểu ở đúng các tên đó là chấp nhận được; **không viết bản thay thế hay dữ liệu giả**.
- Không sửa `src/core`, `src/main`, `src/modules/*/main`, `src/modules/*/contract.ts`, `web/src/lib/en-path`. Không chạy lệnh terminal hay git, không đọc ngoài thư mục được giao.

## Báo cáo của mỗi bên

Tệp đã sửa, việc chưa chắc, phần chưa làm. GPT kèm kết quả kiểm tra thật.

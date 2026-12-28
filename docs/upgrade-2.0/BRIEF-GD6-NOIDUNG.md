# Giao việc GĐ6 – Nội dung

Bối cảnh: `PLAN.md` mục 3, 6; `BRIEF-GD5-BUOIHOC.md`. Buổi học đã chạy được, nhưng kho bài mỏng. Lượt này chỉ thêm nội dung và phần nối tối thiểu, không đổi giao diện, không đổi luật chia phút.

## Chỗ thiếu đã đo

- Bài giáo trình A1–A2 (83 bài) chỉ hỏi nghĩa từ và ghép câu; chưa có câu kiểm tra **hiểu và dùng được**.
- C1 có 1 đề nói, 0 đề viết, 1 bài đọc, 1 bài nghe. C2 không có gì. A1 chỉ 2 đề nói, 3 đề viết.
- Buổi 20 phút chỉ còn khoảng 6 phút cho nói/viết, nên cần đề nói ngắn (`durationSec` tối đa 120, app tính 6 phút).

Ngân hàng ISTQB và OCP đã có hàng trăm câu có giải thích, nên **bỏ phần tình huống ISTQB/Java khỏi 2.0** theo thứ tự cắt ở `PLAN.md` mục 6.

## Chất lượng, áp dụng cho mọi câu

- Tự viết hoàn toàn. Không chép hay viết lại từ sách, đề thi, trang web. Không nêu người thật, thương hiệu, tin tức.
- Tiếng Anh tự nhiên, đúng bậc: từ và cấu trúc ngoài bậc chỉ xuất hiện khi đoán được từ ngữ cảnh.
- Chỉ một đáp án đúng. Đáp án nhiễu cùng loại, cùng độ dài, sai vì một lý do nói ra được. Đáp án đúng không thường xuyên dài nhất và nằm rải đều các vị trí.
- Phải đọc hoặc nghe mới trả lời được, không đoán được từ kiến thức chung.
- Giải thích tiếng Việt nói **vì sao đúng**, và vì sao lựa chọn dễ nhầm nhất lại sai. Tiếng Việt tự nhiên, không dịch từng chữ.
- Không ép số lượng: thà ít hơn mức gợi ý còn hơn câu gượng.

## Phần của GPT

1. Tệp mới `src/content/lesson-checks.json`: mỗi bài giáo trình A1 và A2 hai câu tình huống ngắn (1–3 câu ngữ cảnh rồi hỏi), dùng đúng từ và mẫu câu của bài. Trường: `lessonId`, `id`, `prompt`, `options` (3–4), `answerIndex`, `explanationVi`, `explanationEn`.
2. Nối vào bước "Câu hỏi nhanh" của bài (`src/shared/courseLesson.ts` và nơi gọi ở hai nền tảng) và vào kho câu của chặng kiểm tra (`src/core/sessionCheck.ts`). Mỗi câu trả lời vẫn ghi bằng chứng như các câu khác, với `target` ổn định theo bài. Người đang học dở bài lúc nâng cấp không bị mất bước đã xong hay lệch chỉ số câu.
3. Gói mở đầu của app điện thoại không tăng quá 10 KB: nội dung nằm ở phần tải sau.
4. Test kiểm tra dữ liệu cho **mọi** tệp trong `src/content` có câu hỏi: id không trùng, đáp án hợp lệ, lựa chọn không trùng, có giải thích, vị trí đáp án đúng không lệch quá nhiều, bài giáo trình tham chiếu có tồn tại. Test này sẽ kiểm luôn phần của Gemini sau khi gộp.

## Phần của Gemini

Thêm vào cuối các tệp có sẵn, đúng cấu trúc phần tử đang có, không sửa phần tử cũ:

| Tệp                                 | Thêm                                                                  |
| ----------------------------------- | --------------------------------------------------------------------- |
| `src/content/speaking-prompts.json` | A1: 4, B2: 2, C1: 5, C2: 5. `durationSec` tối đa 120                  |
| `src/content/writing-prompts.json`  | A1: 3, B2: 2, C1: 4, C2: 4. `maxWords` tối đa 150 cho ít nhất một nửa |
| `src/content/reading.json`          | C1: 3, C2: 3                                                          |
| `src/content/listening.json`        | C1: 2, C2: 3                                                          |

Bài đọc và nghe có đủ câu hỏi, từ khóa, phiên âm, nghĩa Việt và bản dịch như các bài cũ. Đề nói/viết nên ghép chủ đề được với bài đọc/nghe cùng bậc; ghi các nhóm chủ đề trong báo cáo để thêm vào `sessionTopic`.

## Soát chéo

Xong cả hai, mỗi bên soát phần của bên kia. Claude đọc mẫu, chạy kiểm tra và quyết định câu nào bị bỏ.

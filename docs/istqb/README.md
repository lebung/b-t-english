# Tài liệu chính thức ISTQB CTFL v4.0.1

Chế độ **ISTQB** của B&T English dựa trên bộ tài liệu chính thức của ISTQB® cho chứng chỉ Certified Tester Foundation
Level (CTFL) v4.0. Trang nguồn: https://istqb.org/certifications/certified-tester-foundation-level-ctfl-v4-0/

Đối chiếu từng yêu cầu của chế độ ISTQB với tính năng và bài kiểm thử: [CHECKLIST.md](CHECKLIST.md).

## Bản quyền: PDF chỉ lưu trên máy, không đưa lên GitHub

Mọi tài liệu thuộc bản quyền của International Software Testing Qualifications Board (ISTQB®). Điều khoản trong từng
PDF chỉ cho phép **trích đoạn, dùng phi thương mại, có ghi nguồn**; mọi cách dùng khác cần ISTQB đồng ý bằng văn bản.

- Các file PDF nằm trong `docs/istqb/official/`. Thư mục này bị `.gitignore` loại khỏi git vì repo là public.
- Tải lại bằng `node scripts/istqb/fetch-docs.cjs`. Script đối chiếu SHA-256 bên dưới; nếu ISTQB ra bản mới thì mã băm
  sẽ khác và script báo lại.
- App chỉ đóng gói **trích đoạn**: danh sách chương, mục, từ khóa, các Learning Objective kèm cấp K, và cấu hình
  đề thi (`src/modules/istqb/content/ctfl-syllabus.json`, dựng bằng `node scripts/istqb/build-syllabus.cjs`).
- Câu hỏi của các đề mẫu chính thức **không** được đóng gói vào app. Người dùng có thể nhập đề mẫu từ chính file PDF
  trên máy mình. Câu hỏi nhập vào giữ nguồn "ISTQB Sample Exam", chỉ nằm trong dữ liệu trên máy, không đồng bộ lên
  cloud và luôn được gắn nhãn là câu hỏi chính thức.
- Câu hỏi luyện tập do app tạo luôn mang nhãn "câu hỏi luyện tập, không phải câu hỏi chính thức của ISTQB".

## Danh mục tài liệu (tải ngày 2026-12-02)

| Tài liệu                                   | Phiên bản         | File                                                | Trạng thái        | Dùng cho                                                                          | SHA-256 (16 ký tự đầu)  |
| ------------------------------------------ | ----------------- | --------------------------------------------------- | ----------------- | --------------------------------------------------------------------------------- | ----------------------- |
| CTFL Syllabus                              | 4.0.1, 2024-09-15 | `ISTQB_CTFL_Syllabus_v4.0.1.pdf`                    | Có, đã phân tích  | Chương, mục, từ khóa, 64 LO + cấp K; nguồn chính cho kiến thức thi và truy vết    | `3b072f81db5c7671`      |
| Exam Structures and Rules                  | 1.2               | `ISTQB_Exam-Structures-and-Rules_v1.2.pdf`          | Có, đã phân tích  | Luật thi: điểm đạt 65 %, thêm 25 % thời gian cho người thi không phải tiếng mẹ đẻ | `caca1b3aa513e936`      |
| Exam Structures & Rules Tables             | 1.21, 2026-11-09  | `ISTQB_Exam-Structures-and-Rules-Tables_v1.21.pdf`  | Có, đã phân tích  | 40 câu / 40 điểm / đạt 26, 60 (75) phút; phân bổ câu hỏi theo nhóm LO và cấp K    | `be64bc55e7f98757`      |
| Sample Exam A – Questions / Answers        | 1.7               | `ISTQB_CTFL_v4.0_Sample-Exam-A-*_v1.7.pdf`          | Có                | Đối chiếu phân bổ đề (LO của 40 câu); mẫu văn phong câu hỏi; nhập trên máy        | `f2996eec` / `cd772480` |
| Sample Exam B – Questions / Answers        | 1.7               | `ISTQB_CTFL_v4.0_Sample-Exam-B-*_v1.7.pdf`          | Có                | Như trên                                                                          | `861ae3a9` / `d4b616a7` |
| Sample Exam C – Questions / Answers        | 1.6               | `ISTQB_CTFL_v4.0_Sample-Exam-C-*_v1.6.pdf`          | Có                | Như trên                                                                          | `0ae653c7` / `dd85bff9` |
| Sample Exam D – Questions / Answers        | 1.5               | `ISTQB_CTFL_v4.0_Sample-Exam-D-*_v1.5.pdf`          | Có                | Như trên                                                                          | `fe11bffb` / `aa55a690` |
| CTFL v4.0 Release Notes                    | –                 | `ISTQB_CTFL_v4.0_Release-Notes.pdf`                 | Có                | Tham khảo: thay đổi so với v3.1                                                   | `1d106d8d56302872`      |
| Accreditation Guidelines (Foundation v4.0) | 0.3               | `ISTQB_CTFL_v4.0_Accreditation-Guidelines_v0.3.pdf` | Có                | Tham khảo: thời lượng học theo chương                                             | `af7eda71b029e446`      |
| ISTQB Glossary                             | 4.8.2 (API)       | https://glossary.istqb.org/ (CC BY 4.0)             | Có, ảnh chụp JSON | 97 từ khóa CTFL: định nghĩa tiếng Anh nguyên văn trong `content/glossary.json`    | –                       |
| Testing Body of Knowledge (TBoK)           | trực tuyến        | https://tbok.istqb.org/                             | **Không có file** | Điều hướng kiến thức: nút "Tra TBoK" ở bài học và thuật ngữ mở trang tìm kiếm     | –                       |

Mã băm đầy đủ nằm trong `scripts/istqb/fetch-docs.cjs`.

### Nguồn tải từng tài liệu

Mỗi file tải từ trang chính thức của ISTQB theo mã tải (download id). `fetch-docs.cjs` dùng đúng các địa chỉ này:

| File                                                | Địa chỉ tải chính thức                                     |
| --------------------------------------------------- | ---------------------------------------------------------- |
| `ISTQB_CTFL_Syllabus_v4.0.1.pdf`                    | https://istqb.org/?sdm_process_download=1&download_id=3345 |
| `ISTQB_Exam-Structures-and-Rules_v1.2.pdf`          | https://istqb.org/?sdm_process_download=1&download_id=3829 |
| `ISTQB_Exam-Structures-and-Rules-Tables_v1.21.pdf`  | https://istqb.org/?sdm_process_download=1&download_id=3832 |
| `ISTQB_CTFL_v4.0_Sample-Exam-A-Questions_v1.7.pdf`  | https://istqb.org/?sdm_process_download=1&download_id=3352 |
| `ISTQB_CTFL_v4.0_Sample-Exam-A-Answers_v1.7.pdf`    | https://istqb.org/?sdm_process_download=1&download_id=3357 |
| `ISTQB_CTFL_v4.0_Sample-Exam-B-Questions_v1.7.pdf`  | https://istqb.org/?sdm_process_download=1&download_id=3359 |
| `ISTQB_CTFL_v4.0_Sample-Exam-B-Answers_v1.7.pdf`    | https://istqb.org/?sdm_process_download=1&download_id=3365 |
| `ISTQB_CTFL_v4.0_Sample-Exam-C-Questions_v1.6.pdf`  | https://istqb.org/?sdm_process_download=1&download_id=3369 |
| `ISTQB_CTFL_v4.0_Sample-Exam-C-Answers_v1.6.pdf`    | https://istqb.org/?sdm_process_download=1&download_id=3372 |
| `ISTQB_CTFL_v4.0_Sample-Exam-D-Questions_v1.5.pdf`  | https://istqb.org/?sdm_process_download=1&download_id=3376 |
| `ISTQB_CTFL_v4.0_Sample-Exam-D-Answers_v1.5.pdf`    | https://istqb.org/?sdm_process_download=1&download_id=3380 |
| `ISTQB_CTFL_v4.0_Release-Notes.pdf`                 | https://istqb.org/?sdm_process_download=1&download_id=3336 |
| `ISTQB_CTFL_v4.0_Accreditation-Guidelines_v0.3.pdf` | https://istqb.org/?sdm_process_download=1&download_id=3340 |
| ISTQB Glossary                                      | https://glossary.istqb.org/ (API công khai, CC BY 4.0)     |
| Testing Body of Knowledge                           | https://tbok.istqb.org/ (chỉ có trang web)                 |

**Glossary:** ISTQB không phát hành file tải về, nhưng nội dung glossary.istqb.org được cấp phép CC BY 4.0. Ngày
2026-12-02 app lấy 97 từ khóa của syllabus CTFL v4.0.1 (Glossary v4.8.2) qua API công khai của trang và lưu nguyên văn
định nghĩa tiếng Anh; phần tiếng Việt là giải thích riêng của B&T. Glossary là chuẩn thuật ngữ: bài luyện thuật ngữ
dùng đúng các định nghĩa này. TBoK chỉ có dạng trang tìm kiếm trên web (không có file để đóng gói), nên app chỉ liên
kết sang: mỗi bài học mở `tbok.istqb.org/search?q=<nội dung LO>`, mỗi thuật ngữ mở tìm kiếm theo tên thuật ngữ.

**Tài liệu mở (MIT):** ngân hàng câu luyện tập có thêm câu phỏng theo ba kho mã nguồn mở (ayazhamiya,
darekwojciechowski, mightyman007), đã bỏ câu trùng đề mẫu chính thức, câu lỗi thời v3.1 hoặc mơ hồ, và kiểm lại đáp án
bằng một lượt giải mù. Chi tiết giấy phép trong `THIRD_PARTY_NOTICES.md`.

## Phân bổ đề thi đã kiểm chứng

`build-syllabus.cjs` dựng blueprint gồm 28 nhóm LO (40 câu) và kiểm tra ba lớp:

1. Tổng số câu từng chương và theo từng cấp K phải khớp đúng câu chữ trong Tables v1.21. Ví dụ: Chương 1 có 8 câu
   (K1 = 2, K2 = 6).
2. Cấp K của từng LO trong nhóm phải khớp cấp K ghi trong syllabus.
3. LO của 40 câu trong **mỗi** đề mẫu chính thức A, B, C, D phải rơi đúng số câu vào từng nhóm.

Bản PDF của bảng phân bổ bị lệch dòng khi trích chữ ở chương 5. Nhóm đúng (`5.1.7, 5.2.2, 5.2.3, 5.2.4` = 2 câu;
`5.3.2, 5.3.3` = 1 câu) được xác định nhờ lớp kiểm tra thứ 3: cả bốn đề mẫu đều khớp.

## Ngân hàng câu luyện tập (`src/modules/istqb/content/bank.json`)

285 câu **tự biên soạn** cho đủ 64 LO, câu hỏi tiếng Anh như đề thật, giải thích tiếng Việt (giữ thuật ngữ ISTQB tiếng
Anh): khái niệm, vì sao đúng, vì sao từng phương án sai, kiểu hiểu nhầm (`misconceptions`), ví dụ thực tế.

- Chỉ dựa trên câu chữ của syllabus v4.0.1; người soạn không mở các file đề mẫu và không chép từ sách hay web.
- Câu K3 (BVA, decision table, state transition, ước lượng, ưu tiên test case…) được tính lại bằng script.
- **Kiểm chứng mù:** người soạn và người kiểm tra là hai tác tử AI tách biệt. Người kiểm tra chỉ thấy câu hỏi (không thấy
  đáp án), tự giải theo syllabus; 285/285 câu ra cùng đáp án. Câu bị chê (hai cách hiểu, quá dễ so với cấp K, đáp án
  lộ) được viết lại và giải mù lần nữa.
- `tests/unit/istqb-bank.test.ts` giữ các quy tắc: đúng cấu trúc đề, giải thích khớp đáp án, phủ đủ LO, đủ câu để ghép
  ít nhất 3 đề chuẩn khác nhau, không có câu gần trùng.
- Mọi câu đều mang nhãn "Câu luyện tập B&T – không phải câu hỏi chính thức của ISTQB".

## Đánh giá nghiêm ngặt

- Mọi con số (điểm, mức hiểu từng LO, độ tin cậy, kiểu lỗi, so sánh, mức sẵn sàng) do `shared/analysis.ts` tính từ dữ
  liệu bài làm. AI chỉ diễn đạt lại; prompt `istqb.assess` bị kiểm tra và từ chối khi khen suông, hứa đỗ, nhận là
  "thành thạo" khi chưa đủ bằng chứng, nêu LO không có trong dữ liệu, hoặc đổi độ tin cậy. Không có khóa AI thì báo cáo
  dùng cách diễn đạt theo quy tắc và ghi rõ như vậy.
- Mức hiểu (0–49 nghiêm trọng, 50–64 yếu, 65–74 cơ bản, 75–84 khá – cần kiểm chứng, 85–94 vững, 95–100 có thể thành
  thạo – cần kiểm chứng lặp lại) là chỉ số học tập nội bộ. Mức "vững" trở lên chỉ hiện khi có ≥ 3 phiên, ≥ 4 câu chưa
  từng gặp, ≥ 6 câu và không sai lặp lại; nếu không thì giữ ở "khá".
- Bài đã nộp, các quyết định duyệt câu và báo cáo được trigger SQLite chặn sửa/xóa. Báo cáo tạo lại là phiên bản mới,
  lưu kèm bài, câu (id@phiên bản), phiên bản syllabus/chấm điểm/tiêu chí, nhà cung cấp AI, model, prompt.
- Câu nhập từ ảnh/văn bản chỉ lấy đáp án in trong nguồn. Người kiểm tra AI tự giải không nhìn đáp án; nếu khác, câu bị
  gắn cờ và đáp án gốc giữ nguyên. Đổi đáp án luôn do người học chọn và tạo phiên bản mới.
- Trang Ngân hàng câu hỏi nhận nhiều ảnh một lần (kéo thả hoặc chọn), văn bản dán vào hoặc file .txt/.md. Mỗi ảnh được
  gửi lần lượt qua cùng kênh `istqb:import` như trước. File PDF và Word chưa đọc trực tiếp được: chụp ảnh trang hoặc
  chép nội dung vào ô văn bản.

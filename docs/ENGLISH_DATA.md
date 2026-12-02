# Dữ liệu mở cho phần tiếng Anh

Từ bản 1.8.0, danh sách từ theo cấp, nghĩa tiếng Việt khi tra từ, câu hỏi từ vựng trong bài xếp lớp và bài kiểm tra vượt
unit đều lấy từ gói `src/content/packs/cefr-vocab/` (giấy phép **CC BY-SA 4.0**, vì được ghép từ các nguồn ShareAlike).

## Nguồn

| Dữ liệu               | Nguồn                                                              | Giấy phép                              | Dùng cho                                             |
| --------------------- | ------------------------------------------------------------------ | -------------------------------------- | ---------------------------------------------------- |
| Cấp A1–B2             | CEFR-J Wordlist 1.5 – github.com/openlanguageprofiles/olp-en-cefrj | Miễn phí cả thương mại, phải trích dẫn | Cấp độ của từ                                        |
| Cấp C1–C2             | Octanove Vocabulary Profile C1/C2 1.0 (cùng repo)                  | CC BY-SA 4.0                           | Cấp độ của từ                                        |
| Tần suất              | New General Service List 1.2 – newgeneralservicelist.com           | CC BY-SA 4.0                           | Thứ tự "thông dụng trước", độ khó câu hỏi            |
| Nghĩa tiếng Việt, IPA | Wiktionary tiếng Việt qua kaikki.org (`vi-extract.jsonl.gz`)       | CC BY-SA 3.0 / GFDL                    | Nghĩa, phiên âm                                      |
| Câu ví dụ Anh–Việt    | Tatoeba qua manythings.org/anki (`vie-eng.zip`)                    | CC BY 2.0 FR                           | Câu ví dụ (mỗi câu giữ số Tatoeba và người đóng góp) |

Wiktionary liệt kê nghĩa theo lịch sử, nên nghĩa đầu tiên thường là nghĩa hiếm. File `scripts/data/cefr-vocab-picks.json`
ghi lại **1–3 nghĩa thông dụng được chọn ra từ chính các nghĩa Wiktionary** cho từng từ (không viết thêm nghĩa mới); 73
từ không có nghĩa đúng nào trong Wiktionary nên được để trống và không dùng làm câu hỏi.

## Dựng lại gói

1. Tải về một thư mục, ví dụ `D:\data-en\`:
   - `olp-en-cefrj/` (clone repo ở trên),
   - `ngsl/NGSL_12_stats.csv`,
   - `vi-wiktionary-en.clean.json`: lọc `vi-extract.jsonl.gz` lấy mục có `lang_code == "en"` và làm sạch (bỏ "Quá khứ
     của …", "Xem <từ tiếng Anh>", mã wiki, nghĩa toàn tiếng Anh),
   - `vie.txt` (giải nén `vie-eng.zip`).
2. Chạy:

   ```powershell
   python -I scripts/build_cefr_vocab.py D:\data-en
   ```

3. Chạy `npm test`: test kiểm tra độ phủ nghĩa từng cấp, nghĩa không chứa mã wiki, ngoặc đóng đủ, và câu ví dụ có
   ghi nguồn.

## Bài xếp lớp (IRT)

`src/core/irt.ts` dùng mô hình 3 tham số (3PL; tham số đoán mò cố định theo số phương án), ước lượng năng lực EAP và
chọn câu hỏi có lượng thông tin lớn nhất. Mỗi kỹ năng dừng khi sai số < 0,45 (khoảng nửa cấp CEFR) hoặc sau 10 câu,
tối thiểu 5 câu. Độ khó ban đầu lấy từ cấp CEFR của câu hỏi; câu hỏi từ vựng được dịch trong cấp theo thứ hạng NGSL.
Khi có đủ dữ liệu trả lời, có thể hiệu chỉnh lại độ khó (trường `difficulty` của câu hỏi).

## Khóa video VOA (Let's Learn English)

`scripts/import_voa.py <thư mục crawl>` đọc `crawl.json` (bài, link media mọi chất lượng) và các trang bài đã lưu
(`pages/L<level>_lesson_<n>.html`), rồi ghi `src/content/packs/voa-lle/lessons.json`: lời thoại theo người nói, link
video 240p và 360p, audio 64 kbps, video luyện nói/phát âm, và từ mới (từ in đậm của Level 2, hoặc từ A1–B1 trong lời
thoại) kèm nghĩa lấy từ gói cefr-vocab. Khi lấy trang từ learningenglish.voanews.com, giữ khoảng cách 1–2 giây giữa các
yêu cầu; `robots.txt` không chặn `/a/` và `/p/`. Media không đóng gói: app phát trực tiếp từ máy chủ VOA, nên các host
media phải có trong `media-src` của CSP (`src/main/index.ts`); test kiểm tra điều này.

## Thi thử IELTS (BandReady Core)

`node scripts/import-bandready.cjs <thư mục ielts-prep>` đọc `content/core-en` của BandReady (CC0, kiểm tra giấy phép
trước khi chuyển) và ghi `src/content/packs/ielts-bandready/`: 12 đề Đọc (Học thuật và Tổng quát), 7 đề Nghe (kịch bản
theo người nói, giọng Anh/Mỹ/Úc, khoảng lặng), 102 đề Viết (số liệu biểu đồ, bài mẫu) và 108 bộ câu hỏi Nói. Mỗi đề
Nghe/Đọc có đúng 40 câu; test tích hợp kiểm tra điều này. Đáp án chỉ nằm ở main: renderer nhận đề đã bỏ đáp án, giải
thích và trích dẫn, và chỉ thấy chúng sau khi nộp. Bảng quy đổi số câu đúng → band (IDP) và cách làm tròn band ở
`src/core/ielts.ts`.

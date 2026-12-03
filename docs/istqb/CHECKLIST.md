# Checklist yêu cầu ISTQB (bản 1.26.0)

Đối chiếu từng yêu cầu bạn giao cho chế độ ISTQB với cái đã có trong app, kèm bằng chứng (file hoặc bài kiểm thử tự
động). ✅ = xong và có kiểm thử. ⚠️ = xong nhưng có giới hạn được nêu rõ.

## Quyết định của bạn

| Yêu cầu                                                    | Trạng thái | Bằng chứng                                                                                                                      |
| ---------------------------------------------------------- | ---------- | ------------------------------------------------------------------------------------------------------------------------------- |
| ISTQB là chế độ thứ ba của app (cạnh Tiếng Anh, Lập trình) | ✅         | Nút chế độ `mode-istqb`, menu riêng; e2e `tests/e2e/istqb.spec.ts`                                                              |
| PDF chính thức chỉ để trên máy, không lên GitHub           | ✅         | `.gitignore` chặn `docs/istqb/official/*.pdf`; 13 file có trong `docs/istqb/official/`                                          |
| Câu hỏi tiếng Anh, giải thích tiếng Việt                   | ✅         | Mọi câu trong ngân hàng có `conceptVi`, `explanationVi`, `optionsVi`, `exampleVi`                                               |
| Ngân hàng câu từ ảnh chụp của bạn                          | ✅         | Ngân hàng → "Nhập từ ảnh/chữ" (PNG/JPEG/WebP ≤ 8 MB); `tests/integration/istqb-bank.test.ts`                                    |
| Ngân hàng câu do AI tạo                                    | ✅         | Ngân hàng → "Tạo câu mới (AI)", qua 10 bước duyệt §9                                                                            |
| Ngân hàng câu từ tài liệu mở trên web                      | ✅         | 357 câu giấy phép MIT từ 3 kho GitHub, ghi nguồn từng câu (`content/open-bank.json`) + 285 câu B&T tự viết                      |
| Glossary                                                   | ✅         | 97 thuật ngữ CTFL (ISTQB Glossary v4.8.2, CC BY 4.0, định nghĩa gốc + giải thích Việt), luyện thuật ngữ, độ chính xác thuật ngữ |
| Bài học                                                    | ✅         | 64 bài, mỗi LO một bài (khái niệm, bẫy đề, ví dụ, "Tra TBoK", chẩn đoán LO, hỏi gia sư)                                         |
| Exam Simulator & AI Tutor                                  | ✅         | Thi thử 40 câu/60 phút (+25% cho người không bản ngữ); trang Gia sư (`/istqb/tutor`) trả lời có trích nguồn LO và thuật ngữ     |

## Đặc tả mở rộng §1–15

| §   | Yêu cầu                                                                                     | Trạng thái | Bằng chứng                                                                                                                                              |
| --- | ------------------------------------------------------------------------------------------- | ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Tài liệu chính thức, README nguồn/phiên bản/ngày/tính năng dùng                             | ⚠️         | `docs/istqb/README.md` liệt kê 9 tài liệu và link tải từng file. TBoK chỉ có bản web, nên app mở trang tìm kiếm của nó thay vì kèm file                 |
| 1   | Truy vết Câu → Chương → Chủ đề → LO → K → mục syllabus                                      | ✅         | Mỗi câu có `lo`, `k`, `syllabusRef`; bảng chủ đề `istqb-topic-table`; cấu trúc đề kiểm với Exam Structure Tables v1.21 (`istqb-analysis.test.ts`)       |
| 1   | Không nhầm câu luyện với câu chính thức; tôn trọng bản quyền                                | ✅         | Nhãn nguồn `originLabel` trên mọi câu; câu đề mẫu chính thức chỉ nhập từ máy bạn và không đóng gói                                                      |
| 2   | Mỗi bài thi lưu độc lập, bất biến, có snapshot câu/đáp án/thời gian/cấu hình                | ✅         | Trigger append-only; snapshot cả độ khó, mục syllabus, giải thích (`istqb-tutor.test.ts` "keeps the review material")                                   |
| 2   | Xem lại, lọc theo ngày/điểm/đạt, so sánh lần đầu và lần cuối, chọn hai bài bất kỳ           | ✅         | Trang Lịch sử; e2e lọc theo điểm; ngày lọc theo giờ Việt Nam (`istqb-tutor.test.ts` "local calendar day")                                               |
| 2   | Không lộ đáp án sớm                                                                         | ✅         | Đang thi thì ẩn đáp án ở ngân hàng, kết quả cũ, giải thích và gia sư (`istqb-tutor.test.ts` "hides the keys", `istqb-bank.test.ts`)                     |
| 3A  | Mức nắm theo chương, chủ đề, LO, K1/K2/K3, thuật ngữ                                        | ✅         | Trang Phân tích: bảng chương/K, bảng chủ đề, bảng 64 LO, độ chính xác thuật ngữ                                                                         |
| 3B  | Hành vi làm bài (thời gian, đổi đáp án, bỏ trống lặp lại, áp lực cuối giờ)                  | ✅         | Mục "Hành vi làm bài" (`istqb-behaviour`), bảng hành vi ở trang So sánh                                                                                 |
| 3C  | Kiểu lỗi lặp lại, phân biệt xác nhận / có thể / giả thuyết                                  | ✅         | "Kiểu lỗi lặp lại" với nhãn độ chắc; không kết luận từ một câu sai                                                                                      |
| 4   | Đánh giá nghiêm khắc, không khen suông, không hứa đỗ                                        | ✅         | Bộ lọc câu khen; kiểm tra AI không được đổi số liệu tính sẵn (`istqb-reports.test.ts`); e2e kiểm tra không có "xuất sắc", "chắc chắn đỗ"                |
| 4   | Ngưỡng mức nắm 0–49 … 95–100, không gắn "thành thạo" từ một lần điểm cao                    | ⚠️         | `MASTERY_BANDS`; mức hiển thị bị giới hạn khi độ tin cậy chưa cao. Ngưỡng là hằng số có phiên bản (`CRITERIA_VERSION`), chưa chỉnh được trong giao diện |
| 5   | So sánh nhiều bài: bảng số liệu, cải thiện thật / không đổi / thụt lùi, học thuộc           | ✅         | Báo cáo so sánh có kết luận tính sẵn mà AI không đổi được; `istqb-reports.test.ts`                                                                      |
| 5   | Chỉ so điểm khi hai bài tương đương                                                         | ✅         | Kiểm tra cùng syllabus, cùng blueprint, độ phủ LO, phân bổ K, câu lặp, **độ khó ước tính** (mới)                                                        |
| 6   | Bài chẩn đoán LO yếu bằng câu chưa gặp                                                      | ✅         | Nút "Chẩn đoán" ở kết quả, bài học, phân tích; e2e mở bài chẩn đoán                                                                                     |
| 7   | Báo cáo lỗ hổng: tổng quan, điểm yếu, phân tích cải thiện, kế hoạch học                     | ✅         | Đủ 4 phần, cả khi không có AI (bản viết từ dữ liệu); `istqb-reports.test.ts`                                                                            |
| 8   | Đề chuẩn giữ blueprint; đề thích ứng theo điểm yếu, chương ít làm, K yếu, độ khó, thời gian | ✅         | `assembleStandard` / `assembleAdaptive`; `istqb-analysis.test.ts`                                                                                       |
| 9   | Duyệt câu 10 bước, AI không là bằng chứng cuối, không thay đáp án gốc                       | ✅         | Nhãn "AI duyệt – chưa có người kiểm" và nút "Xác nhận đã kiểm"; câu chọn hai đáp án; câu trùng; độ khó ước tính (`istqb-bank.test.ts`)                  |
| 10  | Giải thích từng câu, sâu hơn cho câu sai, câu kiểm chứng mới, đúng chưa chắc đã hiểu        | ✅         | "Giải thích sâu + câu kiểm chứng", "Giải thích tất cả câu sai", câu kiểm chứng được chấm và lưu; e2e làm câu kiểm chứng                                 |
| 11  | Bảng phân tích: điểm, xu hướng, chương, LO, K, lỗi lặp, lọc theo ngày và số bài             | ✅         | Biểu đồ điểm có trục và vạch 65%, lọc kiểu bài/ngày/"N bài gần nhất"; số liệu lấy từ bài đã lưu                                                         |
| 12  | Mức sẵn sàng có bằng chứng, rủi ro, chủ đề cần ôn, việc nên làm, độ tin cậy                 | ✅         | Thẻ "Mức sẵn sàng": độ phủ LO (dưới 80% thì tối đa "đang tiến gần"), việc nên làm tiếp; không bao giờ hứa đỗ                                            |
| 13  | Báo cáo lưu thời điểm, bài, câu, phiên bản, nhà cung cấp AI, prompt, tiêu chí               | ✅         | Mục "Dữ liệu kiểm toán" của mỗi báo cáo; báo cáo mới là phiên bản mới, không ghi đè                                                                     |
| 14  | 20 tiêu chí nghiệm thu, có kiểm thử tự động                                                 | ✅         | 8 file vitest ISTQB (86 bài) + e2e ISTQB chạy qua giao diện thật                                                                                        |
| 15  | Ưu tiên đánh giá chính xác hơn cảm giác đang tiến bộ                                        | ✅         | Thể hiện ở §4, §5, §12 ở trên                                                                                                                           |

## Giới hạn còn lại (có chủ đích)

- Đồng hồ bài thi dừng khi đóng app và chạy tiếp khi mở lại. Thời gian làm bài vẫn được tính đúng.
- Ngưỡng đánh giá là hằng số trong mã, có phiên bản `assessment-criteria-2`. Mỗi báo cáo ghi lại phiên bản tiêu chí
  đã dùng.
- TBoK không có file tải về, nên app chỉ liên kết tới trang tìm kiếm của nó.
- Không có khóa AI thì gia sư, giải thích và báo cáo dùng bản viết từ tài liệu có sẵn. Mỗi câu trả lời ghi rõ nó đến
  từ AI hay từ tài liệu.

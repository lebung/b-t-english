# B&T English 2.0 – Kế hoạch nâng cấp lớn

Ngày chốt: 25/12/2026. Nguồn: GPT (Codex) và Gemini (Antigravity) tranh luận ba vòng (đề xuất độc lập, phản biện chéo, lập trường cuối); Claude kiểm chứng trong mã và quyết định. Trạng thái: xem Nhật ký ở cuối mục 6.

## 1. Ý tưởng chủ đạo

**Mở app là vào một buổi học trọn vẹn, vừa đúng số phút bạn có; vài ngày sau app kiểm tra lại xem bạn còn làm được không.**

Đợt 1.47.0 đã làm app gọn và nhất quán. Bản 2.0 đổi hai thứ còn lại: dáng "phần mềm quản trị", và cách học theo danh sách bài rời nhau.

## 2. Lỗi thật tìm được khi tranh luận (đã kiểm trong mã)

| Lỗi | Bằng chứng | Hậu quả |
|---|---|---|
| Kế hoạch ngày vượt số phút đã chọn | `src/modules/journey/main/plan.ts:175-179`, `web/src/lib/en-path/journeyCore.ts:1494`, `src/core/roadmap.ts:231-256`: bài giáo trình không bị giới hạn, luyện tập luôn được thêm ít nhất 5 phút, còn 5 phút vẫn nhận nguyên một bài dài hơn | Chọn 10 phút vẫn có thể nhận kế hoạch dài hơn nhiều |
| Mục ôn thẻ chỉ xong khi còn 0 thẻ | `plan.ts:225-229`, `web/src/lib/en-path/journey.ts:436-440` | Còn nhiều thẻ thì ôn đủ phần hôm nay vẫn hiện "chưa xong" |
| Xong bài giáo trình không phụ thuộc điểm | `LessonSession.tsx:364-373`, `web/src/screens/en/journey/Lesson.tsx:269-274` | Sai hết vẫn tính là đã học xong |
| Bước "listen" có thể là bài đọc | `src/shared/courseLesson.ts:302-327` | Nếu tính năng lực theo mã bước, đọc sẽ bị ghi nhầm thành nghe |
| Đếm lỗi có thể thiếu khi hai máy cùng ngoại tuyến | `web/src/lib/en-produce/learner.ts:66-88`, `supabase/migrations/0001_init.sql:70-73` (bản ghi sau thắng) | Hai máy cùng tăng 3 lên 4, sau đồng bộ còn 4 thay vì 5 |
| Còn chữ cũ "thẻ đến hạn" | `src/shared/englishNext.ts:42,54` | Lệch tên đã chốt "thẻ cần ôn" |

## 3. Quyết định các điểm bất đồng

| Vấn đề | GPT | Gemini | Quyết định |
|---|---|---|---|
| Trọng tâm | Buổi học và bằng chứng năng lực | Đại tu thị giác, phiên đa kỹ năng | **Cả hai.** Lấy khung của GPT, tham vọng thị giác của Gemini |
| Nội dung | Ưu tiên cao từ đầu | Ban đầu P2, sau nhận P0 | **GPT đúng.** Nhưng làm buổi học từ nội dung đã có trước: 12 bài Nghe và 18 bài Đọc đều có sẵn câu hỏi và chủ đề. Chỉ soạn thêm chỗ thiếu |
| Điều hướng máy tính | Ban đầu 4 mục, sau nhận 6 | 6 mục | **Gemini đúng.** 6 mục cho Tiếng Anh, điện thoại giữ 5 tab |
| Gia sư AI cạnh bài | Chỉ khi luyện tập hoặc sau khi nộp | Ban đầu ở mọi màn, sau rút | **GPT đúng.** Không bao giờ hiện khi thi thử |
| "% tới IELTS 6.5" | Bỏ | Ban đầu muốn có, sau rút | **Bỏ.** Chưa có cách hiệu chuẩn |
| Đồng bộ bài dở OCP, IELTS, giáo trình, nháp Java | Hoãn | Làm ngay | **Hoãn.** Rủi ro mất dữ liệu quá lớn cho một lần phát hành. Chỉ đồng bộ sự kiện mới, chỉ thêm |
| Mục "Lịch sử & Phân tích" ở Lập trình máy tính | Không bàn | Thêm | **Thêm**, dùng lại dữ liệu OCP; điện thoại đã có `web/src/screens/code/History.tsx` |
| Nói/Viết khi không có AI | "Đã luyện" hoặc "Có nhận xét" | "Tự đánh giá" | **Như nhau.** Chỉ bài có đáp án, JUnit hoặc phép đo khách quan được ghi "Đã kiểm chứng" |
| Minh họa | Hoãn bản đồ | Bìa truyện, huy hiệu, bản đồ | **Bìa truyện và màn chính trước**, bản đồ và huy hiệu để sau 2.0 |
| Nền kem toàn app | Đồng ý | Đề xuất | **Bác cả hai** – xem mục 4 |

Hai luận điểm bị loại vì sai:
- Gemini nói bấm nhảy tới bước cuối thì bài tự hoàn thành. Sai: `lessonSteps.ts:219` tìm bước đầu tiên chưa xong, nên còn bước thiếu là chưa xong.
- Cả hai coi `TutorAnswer.tsx` đang được sửa dở. File này giống hệt HEAD (chỉ khác kiểu xuống dòng), nên dọn 7 dòng CSS tạm được ngay.

## 4. Hướng giao diện

Hai bên đều chọn nền kem với chữ có chân. Không dùng cho toàn app: nền kem lấn át ba màu chế độ, không hợp màn code và phòng thi, và khiến app giống nhiều sản phẩm khác. Nền giấy ấm chỉ dùng trong **trình đọc dài** (Đọc, sách).

- **Nền:** trung tính pha rất nhẹ màu của từng chế độ. Tối dùng xanh than thay xám `#202020`.
- **Màu mạnh, dùng ít chỗ:** thẻ "Buổi học hôm nay" là một mảng màu đặc lớn có tranh cảnh. Phần còn lại yên tĩnh.
- **Tranh:** app đã có tranh cảnh vẽ bằng mã (`src/modules/cinema/renderer/components/Backdrop.tsx`) nhưng đang bị thu nhỏ và che bằng ô biểu tượng. Phóng to, bỏ ô che, dùng lại cho thẻ buổi học.
- **Chữ:** đóng gói Be Vietnam Pro cho tiêu đề và giao diện, giống nhau trên Windows và iPhone. Phiên âm IPA dùng font riêng đã kiểm đủ ký tự. Nếu font không đạt test dấu tiếng Việt và IPA thì đổi font, không bỏ test.
- **Hình khối:** bo góc 10 / 16 / 24. Bớt viền và thẻ lồng thẻ.
- **Chuyển động:** 180–240 ms, chỉ khi qua chặng, lật thẻ, xong buổi. Tôn trọng chế độ giảm chuyển động.
- **Giữ:** thang chữ, tương phản 4,5:1, bàn phím, chế độ tập trung, `ui:metrics`.

## 5. Ba màn quyết định

1. **Hôm nay:** một thẻ lớn nêu mục tiêu buổi học, 3–4 chặng nối nhau, nút đổi 10 / 20 / 40 phút, một nút Bắt đầu. Dưới là "Lỗi cần sửa lại" và dải tiến bộ tuần. Bỏ việc lặp cùng một bài ở "Việc tiếp theo" và "Kế hoạch hôm nay".
2. **Buổi học:** Ôn → Nghe/Đọc → Nói/Viết → Kiểm tra, cùng chủ đề. Máy tính rộng chia tài liệu 65 / câu hỏi 35; điện thoại từng bước, tài liệu ở bảng kéo lên. Thoát ở đâu, mở lại ở ranh giới chặng đó.
3. **Tiến độ:** Đã kiểm chứng / Cần củng cố / Đang vướng. Bấm vào thấy câu đã làm và bài luyện lại.

ISTQB và Lập trình dùng cùng khung buổi học nhưng giữ điều hướng, đề thi và cách chấm riêng.

## 6. Giai đoạn

Không build hay phát hành giữa chừng. Mỗi giai đoạn: người viết xong, bên còn lại phản biện diff, Claude chạy kiểm tra và quyết định gộp.

| GĐ | Việc | Người viết chính | Nghiệm thu |
|---|---|---|---|
| 1 | **Nền luật học:** sửa các lỗi ở mục 2 (trừ đếm lỗi, làm ở GĐ4); gộp luật viết đôi vào `src/shared` | GPT | Kế hoạch 10/20/40 phút không vượt ngân sách; ôn đủ chỉ tiêu là xong; hai nền tảng cùng đầu vào cho cùng kết quả |
| 2 | **Hệ thị giác:** 2 bản mẫu màn Hôm nay để chủ app chọn, rồi màu, font, hình khối, bìa truyện | Gemini | Tương phản 0 lỗi; đủ dấu và IPA; không tràn ở 320/390/1024 |
| 3 | **Khung app:** 6 mục, Lịch sử & Phân tích cho Lập trình, tìm kiếm điện thoại | Gemini | Đường dẫn cũ còn chạy; phím tắt mới có bảng hướng dẫn; tìm được khi ngoại tuyến |
| 4 | **Dữ liệu bằng chứng:** sự kiện chỉ thêm, ID riêng, ghi cách làm thật (nghe hay đọc) | GPT | Hai máy ngoại tuyến cùng học không mất lượt, không nhân XP; dữ liệu cũ nguyên vẹn |
| 5 | **Buổi học và Hôm nay mới** | GPT làm luật, Gemini làm giao diện | Đi trọn một buổi khi ngoại tuyến, trên cả hai nền tảng |
| 6 | **Nội dung:** câu kiểm hiểu cho giáo trình A1–A2, tình huống ISTQB và Java | GPT soạn, Gemini soát | Mỗi câu có đáp án, giải thích, được soát chéo; không ép số lượng |
| 7 | **Tiến độ theo bằng chứng, Lỗi cần sửa lại** | GPT làm luật, Gemini làm giao diện | Chưa qua câu mới thì không ghi "Đã kiểm chứng" |
| 8 | **Nghiệm thu và phát hành 2.0** một lần | Claude | Toàn bộ kiểm tra xanh, thử nâng cấp từ dữ liệu 1.47.0 |

GĐ1 và GĐ2 chạy song song được trong hai worktree riêng.

**Đồng bộ:** bảng máy chủ `sync_rows` lưu JSON chung cho mọi loại dữ liệu, nên GĐ4 dự kiến không cần đổi schema Supabase, chỉ thêm khai báo ở `syncTables.ts` và bản điện thoại. Phải thử máy đang chạy bản cũ trước khi chốt.

**Cắt trước nếu quá tải:** tranh ngoài màn chính, rồi tình huống mới cho ISTQB/Java. Không cắt GĐ1, GĐ4 và phần thử dữ liệu cũ.

### Quyết định sau khi bắt đầu

- 25/12/2026: chủ app giao toàn quyền quyết định cho Claude.
- Màn Hôm nay theo bản mẫu **A "Sân khấu"** (`mockups/a-san-khau.html`), hai chỉnh sửa: tranh trên điện thoại phải thấy rõ; đường chặng của bản B dùng bên trong buổi học.
- Font Be Vietnam Pro đủ dấu tiếng Việt nhưng không có ký tự phiên âm: phiên âm giữ font hệ thống.
- Bài giáo trình tự tính là đã học xong khi đúng từ 60%.
- Gộp từng giai đoạn vào `main` trên máy khi kiểm tra đạt; không push, không phát hành trước GĐ8 (push `web/**` chạy CI iOS tốn tiền).

### Nhật ký

- **GĐ1 xong 25/12/2026** (GPT viết, Gemini phản biện, Claude duyệt và sửa thêm). E2e điện thoại 150/150; e2e máy tính 99/99 (nhóm `modules` lấy từ lần chạy riêng); typecheck, lint xanh; vitest đỏ 1 bài đo tốc độ khi chạy cả bộ, chạy riêng thì đạt.
- **GĐ2, phần nền, 25/12/2026** (Gemini viết, Claude duyệt và sửa thêm): màu ba chế độ sáng/tối, Be Vietnam Pro, bo góc 10/16/24, bìa truyện lớn, phiên âm giữ font hệ thống. Tương phản 0 lỗi. Đã xem ảnh các màn trên hai nền tảng. Phần còn lại của GĐ2: màn Hôm nay, theo `BRIEF-GD2-HOMNAY.md`.
- **GĐ2 xong 25/12/2026:** màn Hôm nay "Sân khấu" trên hai nền tảng (Gemini dựng, Claude duyệt và sửa). Màu nhấn trong thẻ (`--stage-warm`) giống nhau ở nền sáng và tối vì thẻ luôn sẫm. Nút 10/20/40 phút chờ GĐ5; "Lỗi cần sửa lại" chờ GĐ7. E2e máy tính 100/100, điện thoại 150/150; bài đo tốc độ tìm kiếm vẫn đỏ khi chạy cả bộ (317–342 ms, ngưỡng 300), chạy riêng đạt.
- **GĐ3 xong 25/12/2026** (Gemini viết, Claude duyệt và sửa): thanh bên Tiếng Anh 6 mục, trang `/skills`, `/code/history`, tìm kiếm ngoại tuyến `/search` trên điện thoại. Claude sửa: mục Giáo trình đọc sai cấu trúc, ô tìm kiếm có thể mất chữ do chép ngược từ URL, Ctrl+K xếp trang khớp tên trước trang khớp từ khóa, thuật ngữ ISTQB mở đúng mục (`?term=`).
- **GĐ4 xong 28/12/2026** (GPT viết, Gemini soát chéo, Claude duyệt và sửa): bảng `evidence_events` chỉ thêm, đồng bộ hai chiều, đếm lỗi không mất lượt khi hai máy cùng ngoại tuyến. Claude sửa: xóa lỗi rồi mắc lại thì đếm từ 1, đặt lại một chế độ không làm mất dấu xóa của chế độ khác, chấm lại bài nói/viết không nhân lượt lỗi, các lượt đẩy trên điện thoại không chồng nhau. Vitest 1810 đạt. Hai việc để GĐ7: xem cuối `BAOCAO-GD4-BANGCHUNG.md`.
- **GĐ5 xong 28/12/2026** (GPT làm luật, Gemini làm giao diện, Claude ghép và sửa): buổi học 10/20/40 phút trên hai nền tảng, đi qua ôn, nghe/đọc, nói/viết, kiểm tra; dựng trên kế hoạch hôm nay, không có bảng riêng. Claude sửa: chia phút để buổi 10 phút luôn có bài và buổi 20 phút có nói/viết, hết bài thì lấy bài lệch một bậc rồi học lại, tách luật khỏi gói mở đầu điện thoại (3,3 MB về 743 KB), qua nửa đêm thì sang buổi mới. Bỏ bố cục 65/35 ở bài Nghe vì lời thoại đang ẩn; Đọc vẫn giữ. Vitest 1821, e2e 260/260.
- **GĐ6 bắt đầu 28/12/2026:** bỏ phần tình huống ISTQB/Java vì hai ngân hàng đã có hàng trăm câu; dồn sức cho giáo trình A1–A2 và kho bài C1–C2. Đề bài: `BRIEF-GD6-NOIDUNG.md`.
- **GĐ6 xong 28/12/2026** (GPT soạn 166 câu tình huống cho 83 bài A1–A2, Gemini soạn 6 bài đọc, 5 bài nghe, 16 đề nói, 13 đề viết; Claude đọc hết, sửa và ghép): đáp án đúng không còn thường xuyên là câu dài nhất, lời giải thích trích lựa chọn thay vì gọi bằng chữ cái, thêm 6 nhóm chủ đề. Gói mở đầu điện thoại 745.616 byte. Vitest 1829, e2e 260/260.
- **GĐ7 bắt đầu 28/12/2026:** đề bài `BRIEF-GD7-TIENDO.md`. Kiểm chứng tính theo nhóm chủ đề chứ không theo từng bài, vì một bài bị hỏi hết câu ngay lần đầu.
- **GĐ7 xong 28/12/2026** (GPT làm luật và kênh dữ liệu, Gemini làm giao diện, Claude ghép và sửa): mục Năng lực theo bằng chứng, danh sách lỗi cần sửa lại, làm lại câu tương tự. Claude sửa: câu cần bài đọc không vào phần sửa lỗi; thẻ quên, đề IELTS và bài xếp lớp không thành lỗi; phần mới nạp sau trên điện thoại (gói mở đầu 747 KB). Vitest 1841, e2e 269/269.
- **GĐ8 bắt đầu 28/12/2026:** Gemini soát giao diện (trên bản `main` trước GĐ7), Claude đối chiếu và sửa: bỏ qua hết chặng không còn báo "Đã xong"; mở lại chặng đã bỏ qua thì chặng về chưa học; dải chặng ở Hôm nay luôn đi theo buổi học dù thẻ chính là bài làm dở; mời làm tiếp 14 ngày trên cả hai app; Ctrl+K giữ phím Tab; nút và ô số ở cỡ chữ rất lớn; thống nhất tên gọi. GPT soát lỗi dữ liệu (10 mục, sửa 4): dòng kéo về bị lỗi được giữ lại để thử tiếp, hai máy chọn cùng kế hoạch 12 tuần, câu xếp lớp trùng, bài dở khi đổi tài khoản. Nâng cấp thử trên bản sao dữ liệu thật 1.47.0: số dòng và XP giữ nguyên. Để lại: nhãn đọc màn hình của thanh điều hướng còn là "Main", một số màn điện thoại chưa có bản tiếng Anh.
- **GĐ8 xong, phát hành 2.0.0 ngày 28/12/2026** (mã `d5dce9b`): máy tính `v2.0.0`, điện thoại 2.0.0 (build 22) trên release `ios`, cùng ở `lebung/b-t-english-releases`. Vitest 1844, e2e 269/269, CI Windows và iOS đạt. Đã tải lại từ trang công khai: checksum khớp `latest.yml`, cả hai bản có sẵn máy chủ đồng bộ.
- **Đã sửa lỗi mất chữ trong trình soạn Java:** sau mỗi lần vẽ lại, trình soạn bị ghi đè bằng bản dữ liệu cũ hơn chữ vừa gõ khi máy chậm. Tái hiện 10/12 lần trước khi sửa, 0/12 sau khi sửa; có test `code-typing.spec.ts`.
- **Để GĐ giao diện:** kết quả IELTS máy tính thiếu nút phụ "Luyện phần khác" như điện thoại.

## 7. Không làm trong 2.0

- Không gộp hai cây giao diện thành một; chỉ gộp luật.
- Không bắt buộc có AI mới học được.
- Không thêm phần thưởng, bảng xếp hạng, chế độ học mới.
- Không đồng bộ bài đang làm dở của OCP, IELTS, Java.

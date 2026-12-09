# Việc còn lại sau đợt duyệt độc lập (08/12/2026)

**Trạng thái:** đã áp xong vào `PLAN.md` (bản 2) và `PROMPT.md` ngày 09/12/2026; `plan_check.py` báo đủ 269 phát hiện, không trùng. File này giữ lại làm hồ sơ vì sao kế hoạch đổi.

- Kết quả duyệt: 8 người duyệt, 117 điểm (7 chặn, 77 quan trọng, 33 nhỏ). Toàn văn ở `review/all_results.json`; mỗi điểm có `id`, vị trí, bằng chứng và cách sửa. Tóm tắt ở `review/summaries.md`.
- Mã trong ngoặc ở cuối mỗi dòng là `id` của điểm duyệt tương ứng.
- Ảnh rà soát gốc (bằng chứng của `findings.json`) ở `%LOCALAPPDATA%\bt-ui-baseline\audit-2026-12-08\`.
- Áp xong thì chạy lại `review/plan_check.py` với `--write`, theo cách dùng ghi ở đầu file. Đầu vào: `all_findings.json` trong thư mục ảnh ở trên. Nếu số phát hiện của từng giai đoạn đổi thì sửa bảng ở mục 0.

## A. GĐ0: công cụ chụp và đo

1. **Build riêng cho điện thoại.** Build bằng `vite build --config web/vite.config.ts --outDir test-results/ui-shots/.web-dist --emptyOutDir`. Preview bằng `--host 127.0.0.1 --port <cổng trống> --strictPort`, tắt server trong `finally`, có cờ `--no-build`. Không bao giờ ghi vào `web/dist` hay dùng cổng 5180. (phone-harness-build-serve, phone-build-isolation, CR-05)
2. **Máy chủ giả cho điện thoại.** `route.fulfill` cho `/rest/v1`, `/auth/v1`, `/functions/v1`, `/storage/v1`, trả dữ liệu mẫu.
   - Ảnh mặc định ở trạng thái đã đồng bộ.
   - Thêm các biến thể `__offline`, `__sync-error`, `__pending`, `__loading`.
   - Sửa harness/README.md: dải vàng trong ảnh là lỗi đồng bộ, không phải mất mạng.
   (phone-harness-error-state, phone-network-state, CR-10, C4)
3. **Ảnh ổn định giữa hai lần chụp.**
   - Móc chỉ dùng cho test: `LQ_E2E_SEED` và `LQ_E2E_NOW`, chỉ đọc khi `LQ_E2E=1` và chưa đóng gói. Móc seed `rng` của ISTQB và Code và cố định ngày. Ghi móc này vào ngoại lệ ở §6.
   - Điện thoại: seed `Math.random` và đặt `page.clock` qua `addInitScript`.
   - Trước khi chụp: bỏ focus và dời chuột ra ngoài.
   - Có danh sách vùng che (mask) và ghi phiên bản trình duyệt.
   (VD-05, capture-determinism, C3)
4. **Lưu ảnh và so sánh.**
   - Playwright visual dùng `outputDir` riêng: `test-results/ui-shots/.pw-output`.
   - Thư mục ảnh đặt qua `UI_SHOTS_OUT`.
   - Mốc GĐ0 chép đủ (không chỉ tấm tổng hợp) sang `%LOCALAPPDATA%\bt-ui-baseline\gd0\`.
   - So với mốc gần nhất (đầu giai đoạn hoặc lần chụp đủ gần nhất). Mốc GĐ0 chỉ dùng cho bảng chỉ tiêu và GĐ6.
   (shots-storage-compare, CR-09, evidence-names-and-baseline)
5. **Một bảng ma trận chụp duy nhất** trong 0.1/0.2; PROMPT §7, việc 6.5 và prompt C trỏ về bảng này.
   - Bộ chuẩn:
     - máy tính: tối 1280 (cả trang), sáng 1280, tối 1024, sáng 1024;
     - điện thoại: tối 390 (cả trang), sáng 390, tối 320.
   - Bộ mở rộng (`UI_SHOTS_FULL=1`), dùng ở cuối giai đoạn và GĐ6:
     - máy tính: tối 880 cho mọi màn; khổ rộng 1600×900 cho khung và trang chủ; giao diện tiếng Anh ở 1024;
     - điện thoại: sáng 320; tiếng Anh 390; cỡ chữ 0.9 và 1.3.
   - Cả hai lệnh nhận `UI_SHOTS_ONLY`, `SIZES`, `THEMES`, `LANG`.
   - Bộ chuẩn chụp xong trong 10 phút cho mỗi nền tảng.
   (VD-08, shot-matrix, gd0-spec-gaps, C12)
6. **Cỡ cửa sổ nhỏ nhất.** Ở việc 1.4, đặt `useContentSize: true` để vùng nội dung nhỏ nhất đúng 1024×680, và sửa chữ "cỡ nhỏ nhất". (VD-07)
7. **Dữ liệu chụp.**
   - Bộ "đang ôn" ISTQB cố định:
     - 4 đề chuẩn (55/62/66/70%);
     - 3 phiên luyện thích ứng;
     - câu gắn cờ;
     - 1 bài làm dở;
     - ngày thi sau 30 ngày;
     - mục tiêu ngày làm được một phần.
   - Gói đề mẫu giả, lấy từ `tests/integration/istqb-vi-exam.test.ts`, đặt vào `istqb-packs` của thư mục dữ liệu tạm.
   - Dữ liệu Tiếng Anh và Code: thẻ đến hạn, kế hoạch hôm nay, kết quả IELTS, OCP và bài viết.
   - Tên ảnh cố định cho từng trạng thái: `istqb__home-empty`, `-running`, `-after-exams`, `result-locked`, `result-ok`. Tạo lại đủ các tên trong `desktop-extra/` và `phone-extra/`. Ghi rõ hậu tố `-tall` là ảnh cả trang.
   (c-ux-05, C5, CR-15, VD-04)
8. **Chụp thêm các màn còn thiếu.**
   - Đủ 8 bước onboarding (chọn sở thích trước khi bấm "Tiếp") và bài học đầu tiên.
   - Các trạng thái `__loading`, `__notfound`, `__focus`.
   - Sách EPUB.
   - Trang kết quả IELTS, OCP và bài viết trên điện thoại; trang chi tiết báo cáo.
   - Điện thoại: `/code/mock/run`, `/vocab/word`, `/vocab/edit`, màn Setup, bước nhập mã khi đăng nhập.
   - Lỗi khởi động, ErrorBoundary, DataRecoveryNotice và banner cập nhật. Mở qua route chỉ có khi `LQ_E2E`, hoặc ghi lý do bỏ qua.
   - Sửa các lỗi của harness điện thoại như đã sửa bên máy tính: id bài học thật, route unit test có tham số, chọn đáp án rồi mới nộp.
   (VD-06, C6, C7, C10, phone-harness-routes)
9. **Cách đo.**
   - Chữ dưới 12px tính theo cỡ hiển thị thật; với SVG lấy `fontSize × getScreenCTM().a`. Quét `document.body`, gồm cả portal và khung app.
   - Thẻ tự dựng nhận theo tập class, không phụ thuộc thứ tự hay tên bo góc.
   - Bộ đếm mới:
     - Card mang class `p-`/`py-`/`bg-`/`border-`;
     - thanh đáy tự dựng;
     - `backdrop-blur`;
     - `window.scrollTo` (điện thoại);
     - cỡ Tailwind mặc định chưa có vai trò;
     - tên bo góc cũ;
     - màn lỗi tự dựng.
   - `layoutProbe()` ghi vào manifest (Button thêm `data-variant`):
     - số nút chính và vị trí;
     - thẻ đầu tiên;
     - thanh bên có tràn không;
     - tỉ lệ khung app so với vùng làm bài;
     - cuộn lồng;
     - nút gãy dòng;
     - số hàng tab;
     - chênh chiều cao StatTile;
     - lề tiêu đề.
   - Các dòng "Xem ảnh" ở mục 1 ghi là kiểm tay.
   (VD-03, VD-10, metrics-blind-spots, geometry-criteria-unprobed, C13)
10. **Việc 1.8 thành cơ chế chỉ cho giảm (ratchet).**
    - Báo lỗi khi số đếm vượt file mốc đã commit.
    - Chặn cứng chỉ những gì giai đoạn đó đã làm xong. Mã hex, thẻ và nút tự dựng về 0 ở GĐ6.
    - Số nút và thẻ tự dựng chỉ để báo cáo, không ép giảm; ExamKit được miễn.
    - Danh sách cho phép ghi từng file kèm lý do.
    (VS-02, VD-09, metrics-gate-vs-gd6, 1-8-fences-contradict, c-ux-15)
11. **Quét tên gọi.** Thêm `scripts/ui_names_scan.py`:
    - khớp nguyên từ trong chuỗi TSX và chữ trong JSX;
    - bỏ qua `content`, `data`, test và chú thích;
    - bảng tên cấm theo từng chế độ, cho cả hai ngôn ngữ;
    - có danh sách cho phép.
    (spelling-sweep-undefined, c-ux-11, CR-13)
12. **Test cho điện thoại.**
    - Thêm `playwright.phone.config.ts`: thư mục `tests/phone`, trình duyệt msedge, khổ 390×844, server riêng như mục 1, máy chủ giả như mục 2.
    - Thêm lệnh `npm run test:phone`, vào cổng kiểm tra từ GĐ2. Chọn đáp án theo role hoặc `aria-pressed`.
    - Thêm `tests/visual` và `tests/phone` vào `include` của `tsconfig.e2e.json`.
    - Không sửa `eslint.config.mjs`; không bỏ đuôi `.txt` của các file trong `docs/ux-upgrade/harness`.
    (no-phone-e2e, phone-e2e-runner, C9, CR-11, CR-14)
13. **Ghi chú phát hành cho điện thoại.** `ios_publish.py` nhận ghi chú tiếng Việt và ghi vào phần thân release `ios` và trường `localizedDescription`. (c-ux-10)

## B. Hệ thiết kế (§4)

1. **Test so token.**
   - Chỉ so màu, bo góc và bóng dùng chung, theo từng giao diện sáng/tối.
   - Có danh sách token riêng của từng nền tảng; bỏ qua font.
   - Kiểm `--font-sans` của điện thoại vẫn có `-apple-system`.
   - Vai trò cỡ chữ so với cột của chính nền tảng đó.
   - Không đổi `font-size` của `html`. Đổi tiêu đề cột ở bảng 4.2.
   (VS-01, VD-12, CR-12)
2. **Cỡ Tailwind mặc định.**
   - Việc 1.2 chỉ đổi những cỡ trùng một vai trò:
     - máy tính: xs→caption, sm→body, base→body-lg, xl→subtitle;
     - điện thoại: xs→caption, xl→subtitle, 2xl→title;
     - cùng mọi cỡ tùy ý.
   - Cỡ không trùng vai trò thì đổi theo từng màn, ở giai đoạn làm lại màn đó.
   - GĐ6 đưa số đếm về 0 rồi đặt `--text-*: initial`.
   - Ghi bảng ánh xạ vào 4.2.
   (VS-03)
3. **Bo góc.**
   - `rounded`, `sm`, `md`, `lg`, `[3px]`, `[4px]` → control.
   - `2xl`, `3xl` → card.
   - `xl` → card nếu là khung (thẻ, Notice, Stat, panel); control nếu là ô nhập, nút hay chip.
   - Giữ biến cũ, gán bằng giá trị theo vai trò, cho tới khi số đếm về 0.
   - Token bo góc chuyển sang việc 1.1.
   (VS-04, VD-11)
4. **Độ rộng dòng đọc.** Dùng `--container-reading: 33rem` (`max-w-reading`) và bỏ câu "max-w-3xl ≈ 72 ký tự". (VS-07)
5. **Cỡ chữ.**
   - Sửa câu sai: lựa chọn cỡ chữ hiện chỉ có trên điện thoại.
   - Máy tính:
     - thêm vai trò `body-read` 16/28 cho đề thi và bài học;
     - GĐ2 thêm lựa chọn cỡ chữ đề (Vừa/Lớn/Rất lớn), lưu trong cài đặt giao diện, áp qua biến CSS.
   - Điện thoại:
     - `body` dùng token rem;
     - cỡ chữ không dưới `max(12px, 0.75rem)`, vùng chạm không dưới `max(44px, 2.75rem)`.
   (VS-06, C8, body-font-scale, VS-10)
6. **Tương phản.**
   - Ghi rõ các cặp màu `ui_contrast.py` phải kiểm:
     - chữ trên cả 5 nền;
     - badge và CEFR trên `surface` và `layer`;
     - chữ accent trên accent/15, đặt trên `surface` và `surface-2`;
     - các theme của trình đọc.
   - Ô đang chọn của Segmented dùng nền `surface` với chữ accent.
   - Badge nhạt không đặt trên `bg` hay `surface-3`.
   - `faint` chỉ dùng cho chú thích; thứ bậc chữ dựa vào cỡ và độ đậm.
   - Sửa `--faint` của 3 theme trình đọc.
   (VS-08, VS-12, VS-15)
7. **Màu theo chế độ.**
   - Một nguồn duy nhất: `src/shared/modeAccents.ts`.
   - Điện thoại dùng luật CSS `:root[data-mode=…]`; đặt `dataset.mode` trong cùng hiệu ứng với theme.
   - Tiếng Anh trên điện thoại giữ màu xanh mặc định.
   (phone-accent-mechanism, VS-11)
8. **Component.**
   - **Card bỏ qua class ghi đè trên cả hai nền tảng:** máy tính 48 chỗ; điện thoại 38 chỗ `p-0`, 28 chỗ `p-3` và 23 chỗ màu.
     - Dùng script lập danh sách các chỗ này.
     - Chuyển hết sang prop `padding`/`tone`, rồi mới bật hàm gộp class.
     - Liệt kê các màn sẽ đổi dáng.
     - `ui:metrics` cấm class `p-`/`py-`/`bg-`/`border-` trên Card.
   - **Đưa lên thư viện component dùng chung:**
     - điện thoại: Panel, Meter, ScoreRing, Callout, ChoiceChips (đổi thành FilterChips), DateField, từ `web/src/lib/istqb-analysis/kit.tsx`;
     - máy tính: BackLink, ChoiceCard.
   - **Các việc nhỏ khác:**
     - ConfirmDialog giữ prop `danger`.
     - Điện thoại:
       - nút `sm` vẫn phải có vùng chạm ≥44px;
       - nút chính không dùng cỡ `sm`;
       - Segmented `min-h-11`.
     - Máy tính: sửa 3 chỗ `backdrop-blur`.
     - Hàm gộp class có unit test cho các nhóm xung đột (`text-` cỡ chữ và `text-` màu).
     - PROMPT A §4 thêm hai file kit vào danh sách nguồn component.
   (VD-01, card-override-scope, VS-05, VS-14, VD-14, button-sm-44, CR-11)
9. **Lưới và thẻ việc tiếp theo.**
   - `items-start` chỉ dùng cho lưới có nhiều loại thẻ; hàng ô số giữ chiều cao bằng nhau.
   - NextStepCard tự hiện "Làm tiếp", không có thẻ "Làm tiếp" riêng.
   - Danh sách việc hôm nay của Tiếng Anh nằm ngay dưới NextStepCard.
   (VS-13, VS-09, c-ux-13)

## C. Thứ tự việc và phát hành từng phần

- **Việc mới 1.9:**
  - khung `src/shared/names.ts` (tên ISTQB và tên các chế độ);
  - `scrollMainToTop()`, thay 6 chỗ `window.scrollTo`;
  - `useOnline()`.
  - Tab ISTQB trên điện thoại chỉ làm ở việc 3.6.
- **Phát hành bắt buộc theo từng phần:**

  | Phần | Thứ tự việc |
  | --- | --- |
  | GĐ1a | 1.1 (kèm bo góc) → 1.2 (kèm nút không gãy dòng, cỡ nút điện thoại) → 1.8 → 1.3 |
  | GĐ1b | 1.6 → 1.7 |
  | GĐ1c | 1.4 → 1.5 → 1.9 |
  | GĐ2a | 2.1 → 2.8 → 2.4 → 2.5 → 2.6 |
  | GĐ2b | 2.2 → 2.3 → 2.7 → 2.9 |
  | GĐ3a | 3.1 → 3.2 → 3.6 |
  | GĐ3b | 3.3 → 3.5 → 3.4 → 3.7 → 3.8 |

- Mỗi phần có tiêu chí con, một mốc trong PROGRESS và một lượt duyệt C.
- Mọi lần phát hành, kể cả giữa giai đoạn, qua cùng một cổng: so ảnh, duyệt C, làm thử bài 5 câu bằng Playwright.
- PLAN §5 ghi: làm theo thứ tự trong prompt B.
(sequencing-inversions, phase-size-splits, c-ux-09, scroll-reset-order, reading-list-and-order)

## D. ISTQB (GĐ2)

1. **Việc 2.3, trang chủ.** Lập bảng khối trước → sau cho từng nền tảng.
   - Màn đầu ở 1024×680 và 390×844, theo thứ tự:
     - NextStepCard, gộp luôn banner bài làm dở;
     - một hàng trạng thái: "Thi 15/01 · còn 38 ngày · Hôm nay 6/10 câu · Sẵn sàng: Sát ngưỡng [?] · Sửa";
     - khối Luyện tập trên máy tính giữ chỗ và thứ tự như hiện nay, các nút là nút phụ;
     - một dòng "Yếu nhất…".
   - Hoạt động gần đây đặt bên dưới. Số liệu duyệt câu chuyển sang trang Ngân hàng.
   - Tiêu chí:
     - mọi loại đề bắt đầu được bằng một cú bấm từ trang chủ máy tính;
     - ngày thi, đếm ngược và mục tiêu ngày thấy ngay trong màn đầu.
   - Khi chưa có dữ liệu: nút "Làm đề thi thử chuẩn đầu tiên (60 phút)", không phải bài chẩn đoán.
   - Các mục "Nên làm tiếp" thành nút.
   (c-ux-01, C1, c-ux-12, C11)
2. **Việc 2.1/2.5, thanh bài thi.**
   - Máy tính:
     - thanh trên: [Thoát] · tên đề · đồng hồ · "3/40 đã trả lời" · [Nộp bài] (luôn thấy, kiểu nút phụ);
     - lưới câu bên phải giữ nguyên ở khổ từ 1024;
     - hàng đáy: Trước · Đánh dấu · Sau (nút chính); ở câu cuối, Sau thành Nộp bài;
     - "Hủy bài" chuyển vào hộp thoại Thoát, gồm "Lưu và thoát" và "Hủy bài này" (kiểu nguy hiểm).
   - Điện thoại:
     - đầu trang: lùi · tên đề · đồng hồ;
     - "5/40" chỉ nằm ở thanh đáy, bấm vào mở lưới câu có nút Nộp bài.
   - Chế độ tập trung chặn phím tắt toàn cục, hoặc cho chúng đi qua hộp thoại thoát; có e2e bấm Ctrl+R.
   - Commit test phím (b, f, mũi tên, số) trước khi tách ExamKit.
   - Sang câu mới thì cuộn về đầu.
   (c-ux-02, VD-13, CR-08)
3. **Việc 2.4, ngôn ngữ đề.**
   - Quy tắc không dịch chỉ áp trong lúc làm bài, như bản 1.45.3.
   - Một khóa lưu ngôn ngữ đề: `istqb.examLang` trên máy tính, `acct.istqbLang` trên điện thoại.
   - Xem lại kết quả, Ngân hàng, Báo cáo:
     - giữ "Xem bản gốc tiếng Anh" và "Báo dịch chưa ổn";
     - bỏ hàng chọn ngôn ngữ trong thẻ câu và lựa chọn Song ngữ.
   - Giá trị `bi` đã lưu thì khi đọc coi là `vi`, không ghi lại; có unit test. Không sửa `shared/lang.ts`.
   - Không đổi mặc định của lựa chọn +25% thời gian.
   - Ghi việc này vào ngoại lệ ở §6.
   (VD-02, c-ux-06, C2, CR-04, unsanctioned-data-changes)
4. **Việc 2.6, khi mất mạng.** Chỉ "Báo cáo đánh giá" và "Giải thích bằng AI" ghi "Cần mạng". "Luyện lại các LO sai" vẫn chạy khi mất mạng, bằng những câu chưa làm; có e2e ở trạng thái mất mạng. (c-ux-07)
5. **Việc 2.2, việc tiếp theo.** NextStepCard của ISTQB dùng luật đang có trên điện thoại (`Home.tsx:96-121`) cho cả hai nền tảng, kèm `paceHint`. Ánh xạ việc sang đường dẫn làm ở tầng giao diện; không sửa `analysis.ts`. (c-ux-08)
6. **Việc 2.8, mức sẵn sàng.**
   - Thang mức: "Chưa sẵn sàng · Sát ngưỡng · Gần đạt · Có thể đạt".
   - Thiếu dữ liệu thì hiện chữ xám "Chưa đủ dữ liệu – cần N đề chuẩn".
   - Giữ mã LO và K-level, kèm nghĩa ("K2 · Hiểu").
   (c-ux-14)
7. **Việc 2.7 và câu Q3.**
   - Lập bảng thanh bên ISTQB trên máy tính, trước → sau. Bỏ câu "Nếu bạn đã chốt Q3…".
   - Đề xuất mặc định mới cho tab ISTQB trên điện thoại, giữ vị trí quen: "Hôm nay · Luyện thi · Bài học · Thuật ngữ · Tiến độ".
     - "Tổng quan" đổi thành "Hôm nay".
     - "Lịch sử" đổi thành "Tiến độ", có tab con Lịch sử / Phân tích / Báo cáo; giữ nguyên đường dẫn.
     - Gia sư mở từ câu hỏi và bài học; Ngân hàng nằm dưới Luyện thi.
   - Viết lại Q3 thành bảng "Hiện tại → Đề xuất" cho mọi chế độ.
   (c-ux-04, q3-istqb-map)
8. **Làm thử trên bản build.** Bỏ việc làm thử bằng tay; dùng Playwright với `launchApp()` và dữ liệu tạm. (CR-01)

## E. GĐ3–GĐ6 và các mục chung

- **Việc 3.1, chuỗi sinh ra từ code.**
  - Chuỗi sinh ở `src/core`, `main` hay `web/src/lib` mà được lưu lại hoặc so bằng regex thì giữ nguyên.
  - Dịch lúc hiển thị bằng `displayPlanTitle` và `formatIntervalVi`, có unit test.
  - Tiêu chí: mục ôn thẻ vẫn mở `/vocabulary/review` và vẫn tính là xong đúng lúc.
  - Bảng 4.7 thêm dòng cho ISTQB và Code, thêm cột tiếng Anh. `names.ts` xuất `{ vi, en }`.
  - `levelTitleBi` chuyển về `src/core/game`.
  (generated-strings-are-keys, c-ux-11, CR-13, level-title-source)
- **Việc 3.6, chuyển hướng đường dẫn cũ.**
  - Ưu tiên giữ đường dẫn cũ.
  - Nếu phải đổi, sửa trong cùng commit:
    - `ALLOWED_ROUTES` và danh sách route trong prompt AI;
    - mẫu nhiệm vụ;
    - route của khay hệ thống và thông báo;
    - `phoneRoute`;
    - `moduleForRoute` và `phoneModuleForRoute`;
    - `PAGES` của tìm kiếm;
    - MODULE_GUIDE.
  - Có unit test: mọi route đã lưu hoặc sinh ra đều mở được trang thật.
  (CR-03)
- **Việc 3.8 và mục 3.**
  - Banner cập nhật trên điện thoại hiện ghi chú của bản mới.
  - §3 thêm nguyên tắc 10: giữ vị trí quen thuộc của các nút dùng hằng ngày.
  (c-ux-10)
- **Việc 4.4, onboarding.** Gộp bước Tên với bước Trình độ, bỏ bước AI, còn 6 bước. Ghi rõ trong kế hoạch để agent khỏi phải hỏi. (C10)
- **Ba bổ sung nhỏ** (C11):
  - việc 4.5 thêm Giáo trình vào LibraryHeader;
  - việc 4.7 ẩn tiêu đề trang khi đang luyện;
  - việc 3.3 thêm trạng thái lúc ô Ctrl+K còn trống.
- **GĐ5.**
  - Việc 5.6 thêm trang kết quả IELTS. Lưu cờ "đã nghe" của từng Part trong trạng thái bài làm, có `tests/e2e/ielts.spec.ts`.
  - Thêm tiêu chí ảnh cho trang kết quả OCP.
  - Việc 5.2/5.6: bài đang làm dở trước khi cập nhật vẫn làm tiếp được.
  (C7, CR-08, CR-04)
- **Mục 7, rủi ro.** Thay câu "đã lưu vào cơ sở dữ liệu" bằng quy tắc: khóa localStorage là dữ liệu người dùng; giữ nguyên tên và dạng giá trị, đọc được dạng cũ, có unit test. Kèm danh sách các khóa. (CR-04)
- **Mục 1 và vài tiêu chí khác.**
  - Mục 1:
    - bỏ điện thoại khỏi chỉ tiêu "bài tập Java ở chế độ tập trung";
    - thêm dòng về truy cập: mở rộng phần quét tên truy cập sang ISTQB và điện thoại.
  - Việc 6.3 thêm tiêu chí giảm chuyển động.
  - GĐ1 thêm e2e kiểm focus không thoát khỏi Modal.
  - GĐ2 thêm các route ISTQB vào `routes.spec.ts`.
  (C13, C12)
- **Test sẽ phải sửa.** Mỗi việc thêm dòng "Test sẽ phải sửa có chủ đích". Ví dụ: đổi `routes.spec.ts:118` sang `data-testid` trước khi đổi tên bo góc; giữ `role="tab"`. (tests-broken-by-plan)
- **GĐ6.** Bỏ yêu cầu người dùng phải đồng ý với các chỉ tiêu về cách cài đặt. (c-ux-15)
- **Thêm câu Q5 về ngày thi CTFL.**
  - Mặc định: đọc ngày thi đã lưu trong app, chỉ đọc.
  - Không phát hành thay đổi màn thi hay điều hướng ISTQB trong 7 ngày trước ngày thi.
  - Sửa lý do của Q1: ISTQB thực ra đứng sau GĐ0 và GĐ1.
  (c-ux-03)

## F. PROMPT.md

- **§2, danh sách đọc.** Thêm mục 1, phần "Cách đọc" của mục 5, mục 6 và mục 7. Ghi gốc bằng chứng là `%LOCALAPPDATA%\bt-ui-baseline\audit-2026-12-08\`.
- **§5, ràng buộc.**
  - Mở app từ mã nguồn thì luôn đặt `LQ_USER_DATA` trỏ tới thư mục tạm.
  - Không đặt `LQ_E2E=1` khi thiếu `LQ_USER_DATA`.
  - Không đăng nhập tài khoản thật.
  - Không chép gói đề trong `istqb-packs`.
  - Quy tắc "không tải gì từ internet" có ngoại lệ cho các bước phát hành.
  - File mới thì `git add -- <file>` trước khi commit.
  - File đã có thay đổi nội dung của người khác (xem bằng `git diff --numstat`) thì không sửa.
  (CR-01, CR-15, git-lint-tooling, CR-05)
- **§6/§7, xem ảnh và môi trường.**
  - Xem ảnh có giới hạn:
    - so với mốc gần nhất;
    - xếp các màn đổi theo `layoutProbe`;
    - mở khoảng 12 màn mẫu mỗi nền tảng, cộng các màn của phát hiện P0/P1 và các màn vượt ngưỡng; còn lại xem trên tấm tổng hợp;
    - tối đa 40 ảnh mỗi ngữ cảnh; phần còn lại giao cho subagent chỉ đọc.
  - Mọi lệnh node/npm phải export PATH của Node 20 ngay trong cùng lệnh.
  - Ảnh điện thoại chụp bằng font Windows, nên ở khổ 320 chừa 8px và liệt kê 3–5 màn để kiểm trên iPhone thật.
  (visual-review-volume, review-volume, release-commands, CR-12)
- **§9, câu hỏi cho người dùng.**
  - Trong việc nâng cấp này, prompt thay cho ghi nhớ "không hỏi".
  - Việc cần hỏi thì chưa làm, ghi vào PROGRESS, làm tiếp lát khác.
  - Hết giai đoạn mà chưa có câu trả lời thì làm theo đề xuất, trừ việc chạm tới dữ liệu hay đồng bộ.
  - Xong giai đoạn thì dừng.
  - B4 bỏ câu "Dừng và hỏi".
  (ask-protocol-vs-memory, C10)
- **§10, phát hành.** Viết lại thành hai khối, mỗi khối là một lệnh Bash.
  - **Chuẩn bị chung:**
    - export PATH và `GH_TOKEN`;
    - tạo file cấu hình máy chủ tạm trong thư mục tạm của phiên: chỉ đọc từ `app_settings`, không in ra, `trap` để xóa.
  - **Máy tính:**
    - trong worktree chạy `npm ci`, cài Electron, typecheck, lint, test, `test:e2e`;
    - rồi chạy `LQ_CLOUD_CONFIG=… npm run release`, ghi ra log bằng `tee`;
    - log phải có dòng "> Gắn sẵn máy chủ Supabase vào bản cài"; có dòng "! Không có LQ_CLOUD_URL" thì dừng;
    - chỉ dùng `LQ_CLOUD_CONFIG`, không đặt `LQ_CLOUD_URL`/`KEY`, vì app chạy thử sẽ đọc chúng và trỏ tới máy chủ thật.
  - **Điện thoại:**
    - máy không có `gh`, nên kiểm CI bằng API của GitHub: run của đúng sha HEAD đã xong thì mới chạy `ios_publish`;
    - phát hành khi đổi `web/`, `mobile/`, `src/core/`, `src/shared/`, `src/modules/*/shared` hoặc nội dung bài học;
    - CI không tự chạy thì gọi `workflow_dispatch` qua API.
  - **Phiên bản:**
    - trước khi tăng version, kiểm các file version chưa bị sửa và trùng với tag mới nhất;
    - theo SemVer: giai đoạn tăng số phụ, bản sửa lỗi tăng số vá.
  - **Mục "Lùi bản":**
    - ghi sha và version của mỗi lần phát hành;
    - không xóa release cũ; lùi bằng `git revert` rồi phát hành bản mới;
    - giữ một IPA cũ tên `BT-English-iOS-rieng-<bản cũ>.ipa` và không dọn file này.
  (rel-cloud-config, CR-02, CR-06, CR-07, release-commands, phone-release-steps)
- **§8 và mục D, file PROGRESS.**
  - Thêm các mục: Ảnh của giai đoạn, Phát hành đang dở, File đang sửa chưa commit, Duyệt độc lập.
  - Nhật ký thêm cột "Phát hiện"; mẫu có chỗ cho Q5.
  - Cập nhật file trước mỗi lệnh dài và trước khi kết thúc lượt.
  (progress-template-resume)
- **Mục C, người duyệt.**
  - Người làm đưa danh sách màn và báo cáo so sánh.
  - Chia người duyệt theo nền tảng × chế độ.
  - So vị trí các nút quen thuộc; di chuyển ngoài kế hoạch tính là P1.
  (review-volume, c-ux-10)
- **Mục E và phần "Cách dùng".**
  - Lệnh `/ux-upgrade`:
    - chữ sau số giai đoạn là câu trả lời Q;
    - không có số thì lấy giai đoạn từ PROGRESS;
    - nhờ Claude tạo và commit file lệnh.
  - "Cách dùng" ghi rõ:
    - chỗ điền câu trả lời Q;
    - mở phiên trên `D:\LinguaQuest`, không dùng worktree;
    - chế độ quyền cho phép chạy npm, git, python mà không hỏi;
    - đường dẫn ảnh cho prompt C nằm trong PROGRESS;
    - việc cần làm sau báo cáo: cập nhật app trên PC và iPhone, xem các màn được liệt kê.
  (skill-e, usage-steps)

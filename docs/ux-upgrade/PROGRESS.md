# Tiến độ nâng cấp UX/UI

## Quyết định của người dùng
- Ngày 09/12/2026 người dùng bấm "Bắt đầu GĐ0" ở câu hỏi "Bắt đầu Giai đoạn 0 với câu trả lời Q1–Q5 theo đề xuất?". Vì vậy cả năm câu theo đề xuất trong PLAN.md mục 0.
- Q1 (thứ tự giai đoạn): theo đề xuất – ISTQB là GĐ2, ngay sau nền móng.
- Q2 (thanh bên Tiếng Anh): theo đề xuất – 15 xuống 12 mục.
- Q3 (khung trang đầu và thanh tab): theo đề xuất – bảng "hiện tại → đề xuất" ở PLAN mục 0.
- Q4 (tên gọi): theo đề xuất – bảng 4.7.
- Q5 (ngày thi CTFL): app máy tính chưa lưu ngày thi (khóa localStorage `lq.istqb.examDate` không có trong `%APPDATA%\Lingua Quest\Local Storage`, đọc ngày 09/12/2026). Chưa có khoảng chặn phát hành. Đọc lại trước mỗi lần phát hành có đổi màn thi hay điều hướng ISTQB. Bản điện thoại chưa đọc được (dữ liệu nằm trên iPhone).

## Đang làm
- Giai đoạn / phần: GĐ1a – tương phản, bo góc, màu chế độ, thang chữ, nút, hàng rào chỉ cho giảm, biểu đồ IELTS (PLAN 1.1 → 1.2 → 1.8 → 1.3)
- Đã xong: A §6 bước 1–3; lát 1.1 (1.1a 6b0d44e, 1.1b bb750b7, 1.1c 6b9d2af + 42932cc), đã chụp bộ chuẩn hai nền tảng sau 1.1 (`gd1a-work/s11`); lát 1.2 (682a519, 0ee490c, 093b758), bộ chuẩn hai nền tảng sau 1.2 (`gd1a-work/s12`).
- Lát tiếp theo: 1.8 (hàng rào chỉ cho giảm), rồi 1.3.
- GĐ0 xong: đã duyệt độc lập, sửa P1, commit ee95b74, 006ea39.

### Kế hoạch GĐ1a
Thứ tự theo PROMPT B1. Sau 1.1 và sau 1.2: chụp bộ chuẩn hai nền tảng, `--compare` với lần chụp đủ gần nhất (đầu tiên là `gd1a-before`), xem theo A §7 và danh sách "màn bắt buộc mở đủ cỡ" của B1 (điện thoại: english/vocab-levels, english/grammar-topic, english/speaking-pron-lesson, english/today, istqb/home, istqb/exam, code/learn, code/course-exercise; máy tính: english/ielts-writing, english/speaking, english/writing-result, english/vocabulary, english/game, istqb/dashboard ở 1024 và 1280, sáng và tối). Mỗi lát: typecheck, lint, test liên quan, chụp lại nhóm màn (`UI_SHOTS_ONLY`), commit, một dòng nhật ký.

**Lát 1.1 – màu, tương phản, màu chế độ, bo góc**
- 1.1a token màu. File: `src/renderer/src/styles.css`, `web/src/styles.css` (bảng 4.1: `--faint`, chữ trạng thái trên nền 15%, CEFR, ember chỉ máy tính, `--line-control`, `--disabled`, thẻ sáng luôn có viền, lớp nền sáng tách nhau); `--faint` của `READER_THEMES` (`src/modules/reading/renderer/components/ReaderSettings.tsx:21`); `text-white` trên nền nhấn → `text-accent-ink`: `src/modules/ielts/renderer/components/Questions.tsx:424`, `src/modules/istqb/renderer/pages/HomePage.tsx:277`, nút ghi âm `src/renderer/src/components/learning/index.tsx:413`; nhãn trên ảnh dùng kiểu "trên ảnh" cố định.
- 1.1b màu chế độ. File: `src/shared/modeAccents.ts` (mới); `modeHome.look` ở `src/modules/{istqb,code,journey}/renderer/index.tsx` import từ đây; `web/src/styles.css` luật `:root[data-mode=…]`; `web/src/App.tsx` đặt `dataset.mode` trong cùng hiệu ứng với theme (Tiếng Anh điện thoại giữ xanh mặc định).
- 1.1c bo góc. Trước tiên (commit riêng): `tests/e2e/routes.spec.ts:118` đổi `'[data-testid="vocab-stats"] .rounded-2xl'` sang `data-testid` (thêm `data-testid` cho ô số liệu trong `src/modules/vocabulary/renderer/components/StatsHeader.tsx`); `tests/visual/desktop.spec.ts:257` đang chọn `.rounded-xl.bg-surface-2` cũng đổi sang `data-testid`/role trước. Sau đó khai báo `--radius-control`, `--radius-card` ở hai file CSS, gán biến cũ theo vai trò, đổi tên class theo bảng 4.4 trong một commit (`rounded-xl` chia theo khung hay control), `ui_census.py` trước và sau trong cùng commit.
- Phát hiện: d-cross-08, p-cross-06, d-shell-ds-05, d-en-home-10, d-istqb-22, d-code-08, d-en-receptive-07, p-code-18, p-shell-core-10, p-istqb-16, p-cross-17, d-en-productive-07, d-cross-17, p-cross-10, p-istqb-22, p-code-15, d-shell-ds-15.
- Cách kiểm: `ui_contrast.py` mọi cặp ≥ 4,5:1, viền control ≥ 3:1, hai giao diện, hai nền tảng, ba màu chế độ; `ui_census.py` tên bo góc cũ về 0, `text-white` trên nền nhấn về 0; bộ chuẩn hai nền tảng + `--compare`; mở ảnh sáng: settings-general (công tắc tắt), journey, listening, istqb/home, code/course, result-ok 390.
- Test sẽ phải sửa có chủ đích: `tests/e2e/routes.spec.ts:118` (selector bo góc → `data-testid`, làm trước khi đổi tên); `tests/visual/desktop.spec.ts:257` (cùng lý do). `docs/screenshots/` đổi.

**Lát 1.2 – thang chữ, chữ code, nút**
- File: hai `styles.css` (`@theme` vai trò `caption`, `footnote`, `body`, `body-lg`, `body-read` (máy tính), `subtitle`, `title`, `display` bằng rem; điện thoại `body { font-size: var(--text-body) }`, `caption` `max(12px, 0.75rem)`; `pre`/`code` qua `--default-mono-font-family`; không đổi `font-size` của `html`). Đổi cơ học bằng script, theo nhóm thư mục, mỗi nhóm một commit: mọi cỡ tùy ý → vai trò gần nhất; máy tính `text-xs`→`caption`, `text-sm`→`body`, `text-base`→`body-lg`, `text-xl`→`subtitle`; điện thoại `text-xs`→`caption`, `text-xl`→`subtitle`, `text-2xl`→`title`. Điện thoại: `web/src/App.tsx` (nhãn chế độ, nhãn thanh tab theo cỡ người học), `web/src/components/Markdown.tsx`, `web/src/lib/prefs.ts` (mức "Nhỏ" không đưa ô nhập dưới 16px), `web/src/screens/en/vocab/Levels.tsx` (câu ví dụ, phiên âm lên `body`). Font code: `src/modules/code/renderer/components/JavaCode.tsx`, `web/src/screens/code/parts.tsx`, `web/src/screens/code/course/parts.tsx`.
- Nút: `src/renderer/src/components/ui/index.tsx` `Button` có `shrink-0 whitespace-nowrap`, ghost/secondary vô hiệu không nền đặc, `data-variant`; kiểm `WordEditor.tsx` ("Tra từ", "Hỏi AI") và `VoaLessonPage.tsx` (nút loa). `web/src/components/ui.tsx`: `sm` vẫn có vùng chạm ≥ 44px, nút chính không dùng `sm` (rà các chỗ `variant="primary" size="sm"`), `Segmented` `min-h-11`, `data-variant`.
- Phát hiện: d-cross-07, d-shell-ds-03, p-cross-05, p-shell-core-09, d-code-01, p-code-01, p-cross-21, p-en-a-06, d-en-receptive-03, p-cross-04.
- Cách kiểm: `ui_census.py` (cỡ tùy ý ngoài danh sách cho phép 0; cỡ Tailwind mặc định chưa có vai trò giảm), probe chữ < 12px = 0 (điện thoại trừ nhãn thanh tab), `layoutProbe` 0 nút gãy dòng, vùng chạm của `Segmented`; bộ chuẩn hai nền tảng + `--compare`; xem kỹ màn dày (bài học ISTQB, bài phát âm, Phòng nói, bảng Phân tích) ở 1024 và 320.
- Test sẽ phải sửa có chủ đích: không dự kiến test đỏ; ảnh `docs/screenshots/` đổi.

**Lát 1.8 – hàng rào chỉ cho giảm**
- File: `tests/unit/ui-tokens.test.ts` (mới, chạy trong `npm test`): so màu, bo góc, bóng có ở cả hai file theo từng giao diện; danh sách token riêng (máy tính `--accent-2`, `--color-accent-2`, `--brand-bg`, `--brand-mark`, `--cefr-*`, `--chevron`, `--display-font`, `--radius-3xl`, `--shadow-flyout`, `data-accent`; điện thoại `--font-code`); bỏ qua font, riêng `--font-sans` điện thoại phải có `-apple-system`; vai trò cỡ chữ mỗi file so với cột của chính nó ở bảng 4.2; màu nhấn điện thoại khớp `src/shared/modeAccents.ts`. `scripts/ui-metrics.cjs`: chặn cứng bằng 0 từ GĐ1a cho cỡ chữ tùy ý dưới 12px, cặp màu dưới ngưỡng, `text-white` trên nền nhấn; mọi số khác không vượt mốc; số nút/thẻ tự dựng chỉ báo cáo (ExamKit miễn). `scripts/ui_allowlist.json` ghi từng file kèm lý do. `scripts/ui_metrics_baseline.json` hạ xuống số mới. Cột "chặn cứng từ" trong bảng Số đo.
- Phát hiện: (không).
- Cách kiểm: `npm test` (test mới xanh; thử làm sai một token cục bộ để thấy đỏ rồi trả lại), `npm run ui:metrics -- --check` đạt, thử đưa một `text-[11px]` tạm để thấy `--check` báo lỗi rồi bỏ.
- Test sẽ phải sửa có chủ đích: không có (test mới).

**Lát 1.3 – biểu đồ và SVG có chữ (có P0)**
- File: `ChartAxis` (helper trục, chữ ≥ 12px theo cỡ hiển thị thật, màu `--muted`, không co giãn theo bề rộng) cho máy tính (`src/renderer/src/components/ui/`) và điện thoại (`web/src/components/`); **P0** `src/modules/ielts/renderer/components/ChartView.tsx`, `web/src/screens/en/ielts/ChartView.tsx` (nhãn trục đúng giá trị gốc, màu `--chart-1`… thay hex); `src/modules/game/renderer/charts/{BarChart,Heatmap,RadarChart}.tsx`; `src/modules/vocabulary/renderer/components/StatsHeader.tsx` (dự báo 14 ngày); `src/modules/writing/renderer/components/shared.tsx` (xu hướng một điểm); `src/modules/game/renderer/components/AdventureMap.tsx`; điện thoại `web/src/screens/en/adventure/charts.tsx`, `web/src/screens/en/coach/parts.tsx`, `BarChart` trong `web/src/components/ui.tsx`.
- Phát hiện: d-en-productive-01 (P0), d-en-home-14, p-en-b-12, d-en-receptive-06, d-en-productive-17, d-en-home-11.
- Cách kiểm: ảnh `english__ielts-writing` ở 1024 và 1280 (máy tính) và 390 (điện thoại), đối chiếu từng nhãn trục với số liệu gốc trong `src/content/packs/ielts-bandready/writing.json`; probe chữ < 12px; ảnh coach, stats, vocabulary 1024, writing-history, game, adventure-stats 390.
- Test sẽ phải sửa có chủ đích: không dự kiến.

**Sau 1.3:** cổng phát hành A §6.5 (cổng kiểm tra, bộ chuẩn hai nền tảng, `ui:metrics --check`, `--compare` với `gd1a-before`, bài luyện 5 câu Playwright, duyệt C), phát hành cả hai nền tảng.

## File đang sửa chưa commit
- `docs/ux-upgrade/**` – tài liệu kế hoạch, commit cùng GĐ0 (chặng 3 sửa PROGRESS.md và cột "Hiện tại" ở PLAN §1)
- `package.json` (4 lệnh ui:shots, ui:shots:phone, ui:metrics, test:phone), `tsconfig.e2e.json`, `tsconfig.node.json` – GĐ0
- 0.1: `src/main/e2eSeam.ts`, `src/main/index.ts`, `src/main/kernel/index.ts`, `src/modules/istqb/main/index.ts`, `src/modules/code/main/index.ts`, `tests/unit/e2e-seam.test.ts`, `tests/visual/*`, `playwright.visual.config.ts`, `scripts/ui-probe.cjs`, `scripts/ui-shots-desktop.cjs`
- 0.3/0.4: `scripts/ui_sheet.py`, `scripts/ui_census.py`, `scripts/ui_contrast.py`, `scripts/ui_names_scan.py`, `scripts/ui_allowlist.json`, `scripts/ui-metrics.cjs`
- 0.2/0.8/0.9: `scripts/web-test-server.cjs`, `scripts/phone-fake-cloud.cjs`, `scripts/phone-fixture.cjs`, `scripts/ui-shots-phone.cjs`, `playwright.phone.config.ts`, `tests/phone/*`
- 0.5: `scripts/ui_metrics_baseline.json` (mới); sửa ở chặng 3: `tests/visual/desktop.spec.ts`, `tests/visual/shots.ts`, `scripts/ui-probe.cjs`, `scripts/ui-metrics.cjs`, `scripts/phone-fixture.cjs`
- `tests/e2e/routes.spec.ts` – sửa test cũ (xem nhật ký 0.5)
- 0.6/0.10: `docs/MODULE_GUIDE.md`, `scripts/ios_publish.py`
- `docs/screenshots/*.png` do `npm run test:e2e` chụp lại; để nguyên, phiên chính quyết định có commit hay không
- (file khác trong `git status`: `src/modules/istqb/main/migrations.ts`, `src/modules/istqb/renderer/components/TutorAnswer.tsx`, `tests/integration/istqb-bank.test.ts`, `IELTS_Tracker.xlsx`, `telegram/`, `tools/` là của phiên khác, không đụng)

## Ảnh của giai đoạn
- Mốc GĐ0 (đủ ảnh, phần cắt, `index.md`, `manifest.json`, tấm tổng hợp): `%LOCALAPPDATA%\bt-ui-baseline\gd0\desktop\` (780 ảnh, 970 file, 101 MB) và `%LOCALAPPDATA%\bt-ui-baseline\gd0\phone\` (788 ảnh, 1.075 file, 145 MB). Chụp ngày 09/12/2026, `UI_SHOTS_FULL=1`, HEAD `bfe9fcc` + thay đổi GĐ0 chưa commit; app máy tính 1.45.5, app điện thoại 1.5.7.
- Bản trong repo: `test-results/ui-shots/baseline/<desktop|phone>` và bản chép ở `test-results/ui-shots/current/<desktop|phone>` (để `npm run ui:metrics` đọc).
- Trình duyệt: máy tính Electron 44.10.2 (Chromium 152.0.7977.169); điện thoại Edge 158.0.4370.61 (channel msedge). `--compare` từ chối so hai bộ khác phiên bản: đổi Electron hay Edge thì chụp lại mốc gần nhất trước khi so.
- Các lượt chụp kiểm độ ổn định (`det-a-*`, `det-b-*`) và ảnh thử (`dev-phone`, `dev-desktop`, `trial3`) đã xóa.
- Ảnh rà soát gốc: `%LOCALAPPDATA%\bt-ui-baseline\audit-2026-12-08\`
- **GĐ1a "trước"** (bộ chuẩn, mốc so sánh của GĐ1a): `test-results/ui-shots/gd1a-before/desktop` (533 ảnh, 63 ảnh dài đã cắt, 8 tấm tổng hợp, 1 màn bỏ qua, 83 MB, chụp 392 s) và `test-results/ui-shots/gd1a-before/phone` (484 ảnh, 70 ảnh dài đã cắt, 10 tấm tổng hợp, 5 màn bỏ qua, 115 MB, chụp 390 s). Chụp ngày 10/12/2026 trên HEAD `006ea39`, cùng Electron 44.10.2 và Edge như mốc GĐ0. `--compare` với `test-results/ui-shots/baseline/<nền tảng>`: 0 ảnh đổi (533 và 484 giữ nguyên; phần khác danh sách là bộ mở rộng chỉ có ở mốc). Giữ tới hết GĐ1a.

- **Sau lát 1.1** (bộ chuẩn, mốc so sánh cho 1.2): `test-results/ui-shots/gd1a-work/s11/desktop` (533 ảnh, 404 s) và `test-results/ui-shots/gd1a-work/s11/phone` (484 ảnh). `--compare` với `gd1a-before`: máy tính 220 đổi / 313 giữ nguyên, điện thoại 349 đổi / 135 giữ nguyên (báo cáo `gd1a-work/s11/cmp-<nền tảng>/compare.md`). Ảnh chụp một phần của từng lát: `gd1a-work/s11a`, `gd1a-work/s11b` (xóa khi xong GĐ1a).
- **Sau lát 1.2** (bộ chuẩn, mốc so sánh cho 1.8/1.3): `test-results/ui-shots/gd1a-work/s12/desktop` (533 ảnh, 421 s) và `test-results/ui-shots/gd1a-work/s12/phone` (484 ảnh, 385 s), chụp trên mã của 682a519…093b758 trừ nhãn thanh tab (sửa sau, chụp lại một phần ở `gd1a-work/s12b/phone`: istqb__home, code__home, english__today). `--compare` với `s11`: máy tính 496 đổi / 37 giữ nguyên, điện thoại 484 / 0 (báo cáo `gd1a-work/s12/cmp-<nền tảng>/compare.md`).

### Độ ổn định và thời gian (bộ chuẩn)
- Máy tính: 533 ảnh, 119 tên màn (112 màn + trạng thái). Lần 1 (có build) 465 s, lần 2 (`--no-build`) 423 s. So hai lần: 0 màn đổi ở ngưỡng 0,1%. Ở ngưỡng 0: 23 ảnh lệch dưới 0,02% (khử răng cưa chữ; trang kết quả đề mẫu ghi "Thời gian làm 0:13/0:14" vì thời gian làm câu tính theo giờ thật khi harness làm bài).
- Điện thoại: 484 ảnh, 138 tên. Lần 1 (có build) 468 s, lần 2 395 s. So hai lần: 1 ảnh đổi (`english__voa-lesson__light`, 0,13%: ô audio gốc lúc "0:00", lúc "0:00 / 0:00") → đã che `audio`; lượt mốc so với lần 2: 0 đổi.
- Bộ mở rộng (mốc): máy tính 631 s (780 ảnh), điện thoại 680 s (788 ảnh).
- Nguyên nhân lệch đã sửa ở chặng 3: Math.random của renderer máy tính chưa có seed (thứ tự câu Nghe đổi) → seed theo tên màn; vị trí cuộn còn giữ từ màn trước (Lịch sử ISTQB) → đưa `#main-scroll` về đầu khi mở route; thư mục dữ liệu tạm có tên ngẫu nhiên hiện ở trang Chẩn đoán → tên cố định `lq-vis-shots` trong thư mục tạm; video và audio gốc đang tải → che `video`, `audio`; thanh cuộn Monaco và ô "Mở ứng dụng" của Huấn luyện AI (đếm phút mở app thật) → che.

### Đối chiếu tên màn với đợt rà soát
- Máy tính: 81/81 tên của `desktop/` có trong mốc, trừ 5 tên đổi: `english__onboarding-0..4` → `onboarding__step-0-welcome`, `step-1-name`, `step-2-level`, `step-3-goals`, `step-4-interests` (mốc có thêm `step-5-schedule`, `step-6-ai`, `step-7-placement`). `desktop-extra/`: 10/10.
- Điện thoại: 73/73 tên của `phone/`, 8/8 của `phone-extra/`. `istqb__home-with-data` chụp cả dưới tên `istqb__home-after-exams`.
- Năm trạng thái ISTQB có tên cố định (`home-empty`, `home-running`, `home-after-exams`, `result-locked`, `result-ok`) có ở cả hai nền tảng. Trang chủ Tiếng Anh không bị chuyển chế độ (xem `english__dashboard__dark-1280x800.png`).
- Ảnh mặc định của điện thoại không có dải lỗi đồng bộ hay dấu ⚠ (xem `english__today__dark-390x844.png`, `istqb__home__dark-390x844.png`); biến thể `__offline`, `__sync-error`, `__pending`, `__loading` có cho Hôm nay, Cài đặt và trang chủ ISTQB.
- Màn bỏ qua có lý do: máy tính `shared__error-boundary` (chưa có route chỉ cho test làm trang ném lỗi khi render; không thêm ở GĐ0). Điện thoại: `shared__startup-error` (không có màn riêng, lỗi đồng bộ đã chụp `__sync-error`), `shared__error-boundary` (như trên), `shared__data-recovery` (chỉ có ở máy tính), `shared__update-banner` (chỉ hiện trong app iOS), `english__tutor-chat` (cần AI máy chủ).
- `findings.json`: 309 đường dẫn ảnh đầy đủ và 23 đường dẫn viết tắt (`… và _p3.png`, `__light-390.png`) đều mở được ở gốc bằng chứng; thiếu 0.

## Số đo
Đo ngày 09/12/2026 trên mốc GĐ0 bằng `npm run ui:metrics` (số đếm chỉ cho giảm ghi ở `scripts/ui_metrics_baseline.json`, 30 số; `--check` đạt). "Kiểm tay" là kết quả xem ảnh mốc.

| Chỉ tiêu | Mốc (GĐ0) | Hiện tại | Mục tiêu |
| --- | --- | --- | --- |
| Trang đầu có đúng một nút chính trong màn đầu | 1/6 (máy tính 0/3: Tiếng Anh 2, ISTQB 3, Lập trình 4 nút ở 1024×680; điện thoại 1/3: ISTQB 2, Lập trình 0) | như mốc | 6/6 ở 1024×680, 390×844, 320×568 |
| Thư viện: thẻ đầu trong màn đầu | probe 16/16 mỗi nền tảng (đang lấy ô số liệu); kiểm tay: Từ vựng 1024 chưa đạt, Đọc điện thoại bài đầu danh sách y≈708/844 | như mốc | mọi thư viện ở 1024×680 và 390×844 |
| Màn làm bài ở chế độ tập trung | máy tính 0 (khung 0,24/0,30/0,15); điện thoại chỉ ẩn thanh tab (khung 0,07–0,20) | như mốc | ISTQB, IELTS, OCP hai nền tảng; Java trên máy tính |
| Thanh bên Tiếng Anh vừa 1024×680 | không (tràn ở 100/100 màn) | như mốc | có, không cuộn |
| Chữ phụ đạt 4,5:1 | 44/195 cặp chưa đạt | 0/195 (sau 1.1, `ui_contrast.py`) | 0 |
| Viền control đạt 3:1 | 12/12 chưa đạt (1,20–1,24) | 0/12 (3,32–5,42, `--line-control`) | 0 |
| Chữ nhỏ hơn 12px đang hiển thị | máy tính 2.790 phần tử / 216 của 232 ảnh; điện thoại 2.579 / 135 của 138 (+510 nhãn thanh tab được phép) | sau 1.2 (bộ chuẩn `s12`, cộng mọi ảnh): máy tính 6.635 → 921 phần tử trên 79/533 ảnh, điện thoại 10.036 → 199; **toàn bộ phần còn lại là chữ `<text>` trong SVG biểu đồ** (thống kê, huấn luyện, phiêu lưu, WeeklyChart, dự báo Từ vựng, IELTS Task 1) – việc 1.3. Ngoài SVG: 0 (nhãn thanh tab điện thoại 11px được phép) | 0, trừ nhãn thanh tab điện thoại |
| Cỡ chữ tùy ý trong mã | máy tính 71; điện thoại 181 (thô 182); dưới 12px 53/87 | máy tính 2 (cả hai trong `TutorAnswer.tsx` của phiên khác); điện thoại 0; dưới 12px 0/0 (sau 1.2) | 0 ngoài danh sách |
| Cỡ Tailwind mặc định chưa có vai trò | máy tính 1.395; điện thoại 1.326 | máy tính 135 (text-lg, 2xl–7xl); điện thoại 751 (text-sm, base, lg, 3xl+) – còn lại đổi khi làm lại màn (PLAN 4.2) | 0 |
| Vùng bấm điện thoại < 44px | 675 control trên 94/138 ảnh (chưa có tổng số control) | sau 1.2, cộng mọi ảnh bộ chuẩn: 2.680 → 1.915; nút `sm`, `Segmented`, nút đóng `Sheet` và mọi nút chính ≥ 44px; còn lại là nút/liên kết tự dựng (chấm điểm biểu đồ ISTQB 32px, "Xem tất cả" 36px, chip LO, "Tất cả LO" 16px…) – GĐ1b và màn của chúng | 0 với nút chính; < 5% tổng |
| Thanh nút đáy tự dựng | máy tính 2; điện thoại 18 (kiểm tay: nút "Đánh dấu đã học xong" lơ lửng trên thanh tab) | như mốc | 0, chỉ `ActionBar` |
| Kính mờ | máy tính 3; điện thoại 11 | như mốc | 0 |
| Card mang class p-/py-/bg-/border- | máy tính 81; điện thoại 101 | như mốc | 0 từ cuối GĐ1 |
| window.scrollTo điện thoại | 6 | như mốc | 0 từ cuối GĐ1 |
| Tên bo góc cũ | máy tính 435; điện thoại 393 | máy tính 4 (cả 4 trong `TutorAnswer.tsx` của phiên khác); điện thoại 0 | 0 |
| Nút tự dựng | máy tính 134; điện thoại 188 | như mốc | không tăng; cuối GĐ6 có lý do |
| Thẻ tự dựng | máy tính 148; điện thoại 109 | như mốc | không tăng; cuối GĐ6 có lý do |
| Mã màu hex (ngoài danh sách) | máy tính 13 (thô 402); điện thoại 16 (thô 302); text-white 25/7; bg-white 8/3 | máy tính 13 (thô 398); điện thoại 16 (thô 302); text-white 22/5 (không còn chỗ nào trên nền nhấn; còn lại là chữ trên video/ảnh truyện và ô màu nhấn bị khóa); bg-white 7/3 | 0 ngoài danh sách |
| Màn lỗi tự dựng | máy tính 32; điện thoại 25 | như mốc | 0 |
| Trạng thái rỗng có bước đi tiếp (kiểm tay) | mẫu 4/4 đạt (Lịch sử luyện nói, trang ISTQB trống, hai nền tảng); chưa kiểm hết | như mốc | 100% khi nền tảng làm được việc |
| Trạng thái lỗi điện thoại | ErrorState 0 chỗ, 25 chỗ tự viết; kiểm tay: dải "Máy chủ đang lỗi. Thử lại sau." không có nút thử lại | như mốc | mọi màn tải dữ liệu dùng component chung |
| Một khái niệm một tên | 162 chỗ ngoài danh sách (72 file) | như mốc | 0 |
| Tràn ngang | máy tính 0/598 ảnh; điện thoại 0/552 | như mốc | 0, thêm route ISTQB, điện thoại 390 và 320 |
| Truy cập | `routes.spec.ts` xanh, chưa có route ISTQB; điện thoại chưa quét | như mốc | 0 lỗi ở mọi route, hai nền tảng |

### Kiểm tay (19 ảnh mốc đã mở)
- Một nút chính: Tổng quan Tiếng Anh có "Bắt đầu" (xếp lớp) và "Ôn ngay"; trang ISTQB máy tính có "Làm tiếp", nút ngôn ngữ đang chọn và các nút thẻ; Lập trình máy tính có 4 nút màu nhấn trong màn đầu ("Bắt đầu: Nấu món Lasagna", "Làm bài xếp lớp", "Cài Java"…); Lập trình điện thoại không có nút chính (thẻ "Nên làm tiếp" là liên kết). Khớp số probe.
- Thư viện: probe nhận ô số liệu là thẻ đầu nên báo đạt; nhìn ảnh thì Từ vựng 1024×680 chưa thấy danh sách từ, Đọc điện thoại thấy thẻ gợi ý ở y≈345 nhưng bài đầu của danh sách ở y≈708. Cần sửa probe nhận "thẻ bài" ở GĐ1 (xem Đề xuất).
- Màn làm bài: máy tính giữ thanh bên và thanh trên (ISTQB 1024×680); điện thoại giữ header đầy đủ, chỉ thay thanh tab bằng hàng nút.
- Trạng thái rỗng: Lịch sử luyện nói có nút/liên kết "Bắt đầu luyện nói" ở cả hai nền tảng; trang ISTQB trống có "Làm đề thi thử chuẩn đầu tiên" (điện thoại) và thẻ luyện tập (máy tính).
- Lỗi điện thoại: dải cảnh báo vàng chỉ có lời, không có nút thử lại; header đổi thành "⚠ Lỗi đồng bộ".

## Nhật ký
| Ngày | Việc | Đã làm | Commit | Phát hiện (đã sửa / bỏ qua + lý do) | Ảnh |
| --- | --- | --- | --- | --- | --- |
| 09/12/2026 | 0.7 | Tạo PROGRESS.md, ghi Q1–Q5, đọc ngày thi | ee95b74 | – | – |
| 09/12/2026 | 0.1 | Harness chụp máy tính `npm run ui:shots` (`tests/visual/*`, `playwright.visual.config.ts`, móc `LQ_E2E_SEED`/`LQ_E2E_NOW` ở `src/main/e2eSeam.ts`); chặng 3 thêm seed Math.random renderer theo tên màn, cuộn về đầu, thư mục dữ liệu tên cố định | ee95b74 | – | mốc gd0\desktop |
| 09/12/2026 | 0.2 | Harness chụp điện thoại `npm run ui:shots:phone` (build riêng `.web-dist`, cổng trống, máy chủ giả, biến thể đồng bộ) | ee95b74 | – | mốc gd0\phone |
| 09/12/2026 | 0.3 | `scripts/ui_sheet.py` (cắt ảnh, index.md, tấm tổng hợp, `--compare` bỏ vùng che) | ee95b74 | – | – |
| 09/12/2026 | 0.4 | `ui_census.py`, `ui_contrast.py`, `ui_names_scan.py`, `ui_allowlist.json`, `ui-metrics.cjs`, `ui-probe.cjs`; chặng 3: probe điện thoại tính khung app theo `<main>`, đếm riêng nhãn thanh tab dưới 12px, che thêm `video`, `audio`, thanh cuộn Monaco, ô "Mở ứng dụng" | ee95b74 | – | – |
| 09/12/2026 | 0.5 | Hai lượt chụp ổn định mỗi nền tảng (0 màn đổi), mốc `UI_SHOTS_FULL=1` chép sang `%LOCALAPPDATA%\bt-ui-baseline\gd0\`, `ui_metrics_baseline.json`, cột "Hiện tại" PLAN §1. Sửa `tests/e2e/routes.spec.ts`: công tắc "Thêm 25% thời gian" trên trang chủ ISTQB chỉ hiện khi chọn thi tiếng Anh (ô chọn ngôn ngữ thi từ 800ba8c/eaaef69), test bấm "Tiếng Anh" rồi trả về "Tiếng Việt". Dữ liệu mẫu điện thoại thêm kế hoạch hôm nay (trước đó ảnh Hôm nay ghi "chưa có bài trong kế hoạch") | ee95b74 | test e2e `routes.spec.ts:147` hỏng từ commit eaaef69 (công tắc 25% chuyển vào sau ô chọn ngôn ngữ), không phải lỗi app | mốc gd0 |
| 09/12/2026 | 0.6 | `docs/MODULE_GUIDE.md` §4 theo luật PLAN mục 3, 4 | ee95b74 | – | – |
| 09/12/2026 | 0.8 | `npm run test:phone` (`playwright.phone.config.ts`, `tests/phone/*`): 4 test xanh | ee95b74 | – | – |
| 09/12/2026 | 0.9 | Dữ liệu "đang ôn" ISTQB, gói đề mẫu giả, dữ liệu Tiếng Anh và Code, 8 bước onboarding, trạng thái `__loading`/`__notfound`/`__focus`, sách EPUB, hộp thoại màn thi | ee95b74 | màn bỏ qua; điểm 4 đề là 55/63/65/70% (máy tính) và 55/62,5/65/70% (điện thoại), không phải 55/62/66/70 như PLAN: 62% không đạt được với 40 câu, đề 3 ra đúng ngưỡng đạt 65%: xem "Đối chiếu tên màn" | mốc gd0 |
| 09/12/2026 | 0.10 | `scripts/ios_publish.py --notes/--notes-file/--dry-run` ghi ghi chú vào release `ios` và `localizedDescription` | ee95b74 | – | – |
| 09/12/2026 | cổng | typecheck xanh; lint xanh; vitest 1156 đạt, 1 đỏ (`tests/integration/abuse-data.test.ts` giới hạn 300 ms: `search:query` 306 ms khi cả bộ chạy song song; chạy riêng file 34/34 xanh, 52 ms); e2e 66/66; test:phone 4/4; `ui:metrics --check` đạt | – | test hiệu năng phụ thuộc tải máy, không do GĐ0 | – |
| 09/12/2026 | duyệt | Sửa sau duyệt độc lập: `ui-metrics --write-baseline` giữ min(cũ, mới) từng số (thêm `--reset-baseline` để ghi đè), `--check` báo lỗi khi số trong mốc bị thiếu; harness máy tính xóa `LQ_CLOUD_URL`/`LQ_CLOUD_ANON_KEY` trước khi mở app; chính tả xóa/khóa trong chú thích. Chạy lại: vitest 1157 đạt, typecheck xanh, `ui:metrics --check` đạt | ee95b74 | – | – |
| 10/12/2026 | GĐ1a bước 1–3 | Định hướng; chụp "trước" bộ chuẩn hai nền tảng vào `gd1a-before`, so với mốc GĐ0 (0 đổi); lọc `findings.json` theo việc 1.1/1.2/1.3/1.8; ghi kế hoạch lát GĐ1a ở "Đang làm". Không đổi mã nguồn | c901cc3 | thêm vào kế hoạch 1.1c: `tests/visual/desktop.spec.ts:257` cũng chọn theo class bo góc (`.rounded-xl.bg-surface-2`), PLAN chỉ ghi `routes.spec.ts:118` | gd1a-before |
| 10/12/2026 | 1.1a | Token theo bảng 4.1 ở hai file CSS (`--faint` sáng #6b6b6b / tối #a8a8a8, success/warning/danger sáng, CEFR A1/A2, ember sáng #a33f08), `--line-control` (viền dưới ô nhập, công tắc tắt, ô đang chọn của Segmented), `--disabled` (chữ nút vô hiệu), lớp `.on-media` cho nhãn trên ảnh (CEFR trên bìa phim, nhãn truyện điện thoại); `--faint` ba theme trình đọc; `text-white` → `text-accent-ink` ở nút ghi âm, lưới số câu IELTS, chọn ngôn ngữ thi ISTQB; ô số liệu `Stat` điện thoại có viền (thẻ sáng không chìm). Chụp một phần `gd1a-work/s11a` | 6b0d44e | d-cross-08, p-cross-06, d-shell-ds-05, d-en-home-10, d-istqb-22, d-en-receptive-07, p-code-18, p-shell-core-10, p-istqb-16, p-cross-17, d-en-productive-07, d-cross-17 (phần nền nhấn; text-white trên video để 1.8 đưa vào danh sách cho phép). d-code-08 (màu tô cú pháp Java) để 1.2 cùng font code | gd1a-work/s11a |
| 10/12/2026 | 1.1b | `src/shared/modeAccents.ts`; manifest ISTQB, Lập trình import từ đây; điện thoại luật `:root[data-mode]`, `dataset.mode` đặt trong cùng hiệu ứng với theme (`[theme, mode]`); Tiếng Anh điện thoại giữ xanh. `ui_contrast.py`: 0/195, 0/12 | bb750b7 | p-code-15, p-cross-10, p-istqb-22 | gd1a-work/s11b |
| 10/12/2026 | 1.1c | Commit riêng trước: test chọn ô số liệu Từ vựng (`stat-tile`, `vocab-forecast`) và khung giải thích ISTQB (`istqb-explanation`) bằng `data-testid`; công tắc máy tính viền bằng ring (viền thật làm rãnh còn 42px, test `routes.spec.ts:110` bắt được). Sau đó token `--radius-control`/`--radius-card`, đổi tên 431 + 393 chỗ bằng script (xl: có đệm ≥ p-3 → card; nút, ô nhập, ô biểu tượng ≤ 48px → control; 10 chỗ chỉnh tay). typecheck, lint, vitest 1157 xanh, `ui:metrics --check` đạt; bộ chuẩn hai nền tảng `gd1a-work/s11` | 6b9d2af, 42932cc | d-shell-ds-15. Màn `istqb__result-explain-open` máy tính giờ cuộn đúng tới khung giải thích (selector cũ khớp nhầm khối khác ở giao diện sáng). `firstCard.y` điện thoại đổi ở nhiều màn vì `Stat` có viền nên probe nhận là thẻ – không phải lệch bố cục | gd1a-work/s11 |
| 10/12/2026 | 1.2 | Thang chữ theo vai trò ở hai file CSS (rem; điện thoại `@theme static`, `body` dùng `var(--text-body)` và dòng cao theo token, `caption`/`footnote` không dưới 12px, `body-lg` không dưới 16px nên ô nhập không dưới 16px ở mức "Nhỏ", `text-tab` 11px cho nhãn thanh tab theo cỡ người học); `pre`/`code` font code thật qua `--default-mono-font-family` (máy tính Cascadia Mono, điện thoại ui-monospace), `.font-code` máy tính đọc cùng biến; từ khóa Java sáng #c678dd → #8b2fc9 (6,27:1 trên trắng). Nút: máy tính `shrink-0 whitespace-nowrap`, vô hiệu theo biến thể (ghost/secondary không nền đặc), `IconButton` `shrink-0`, `data-variant`; điện thoại `sm` `min-h-11`, `Segmented` `min-h-11`, nút đóng `Sheet` 44px, `data-variant`, 3 nút chính bỏ `sm`. Đổi cỡ bằng script theo nhóm (máy tính 1.329 chỗ/141 file, điện thoại 742 chỗ/108 file); `text-base leading-7` → `body-read`; 13 chỗ cỡ đậm (subtitle/title) chưa có độ đậm thêm `font-normal`. Từ theo cấp độ điện thoại: phiên âm, nghĩa, câu ví dụ lên `body`. typecheck, lint, vitest 1157 xanh, `routes.spec.ts` 7/7, `test:phone` 4/4, `ui:metrics --check` đạt. Đã xem 13 ảnh máy tính, 13 ảnh điện thoại (màn bắt buộc của B1) | 682a519, 0ee490c, 093b758 | d-cross-07, d-shell-ds-03, p-cross-05, p-shell-core-09 (thang chữ; chữ SVG để 1.3), d-code-01, p-code-01 (font code), d-code-08 (màu từ khóa Java), p-cross-21 (nhãn tab, nhãn chế độ, Markdown theo rem; chữ SVG để 1.3), p-en-a-06, d-en-receptive-03 (nút không gãy dòng, nút loa không co), p-cross-04 (phần thành phần chung; nút tự dựng để GĐ1b). Hồi quy đã sửa trước commit: nhãn thanh tab 12px bị cắt "Tổng qu…" ở 320 → `text-tab` 11px | gd1a-work/s12, s12b |

## Duyệt độc lập
- 09/12/2026 (GĐ0): 0 P0, 2 P1 (vitest chưa xanh; `--write-baseline` có thể nâng mốc) – đã sửa, vitest chạy lại xanh 1157. P2 đã sửa: chú thích điểm đề, biến cloud, chính tả, ghi lệch so với PLAN. P2 để lại: xem "Đề xuất ngoài phạm vi".

## Phát hành đang dở
- Không có (GĐ0 không phát hành).

## Phát hành

## Quyết định thiết kế
- 09/12/2026 (0.5): số ở PLAN §1 đổi nhiều so với đợt rà soát vì cách đo mới. Chữ dưới 12px tăng từ 548 lên 2.790 (máy tính) vì quét cả `document.body` (thanh bên, thanh trên: "Ctrl K", tên nhóm thanh bên, phụ đề logo 11px lặp ở mọi trang), đo hai cỡ 1280 và 1024 và nhiều màn hơn (232 ảnh so với 73). Điện thoại 1.452 → 2.579 (không tính 510 nhãn thanh tab) vì có dữ liệu mẫu và đủ màn. Vùng bấm 302 → 675 vì trạng thái đã đồng bộ, có dữ liệu. Card mang class 48 → 81 (máy tính) vì `ui_census.py` đếm mọi class `p-`/`py-`/`bg-`/`border-`. Thẻ tự dựng 118 → 148 vì đếm theo tập class. Contrast 44/195 vì danh sách cặp đúng mục 4.1 (cả huy hiệu, nền nhấn nhạt, theme trình đọc).
- 09/12/2026 (0.2): đồng hồ điện thoại không dùng `page.clock` như PLAN ghi mà thay `Date` bằng lớp đóng băng 07/12/2026 09:00 giờ VN trong máy chủ giả (`scripts/phone-fake-cloud.cjs`), cùng lý do như máy tính: `page.clock` làm đứng hiệu ứng hộp thoại.
- 09/12/2026 (0.5): ngưỡng `--compare` 0,1% điểm ảnh. Lệch dưới ngưỡng còn lại là khử răng cưa chữ và thời gian làm câu của đề mẫu (đo theo giờ thật); không che thêm.
- 10/12/2026 (1.1b): màu nhấn ISTQB tối đổi #A9A3FF → #B0ABFF: chữ tím trên nền tím 15% đặt trên `surface-2` chỉ đạt 4,33:1 (cặp bắt buộc ở PLAN 4.1); #B0ABFF đạt 4,60. Lập trình sáng #086B41 như bảng.
- 10/12/2026 (1.1a): `--faint` theme trình đọc "night" dùng #858a9e thay #80859a của bảng (#80859a chỉ đạt 4,497 trên `surface-3`).
- 10/12/2026 (1.1a): nút ghi âm khi đang ghi dùng chữ `text-bg` trên `bg-danger` (không có token "chữ trên nền đỏ"): tối là chữ tối trên đỏ hồng, sáng là chữ sáng trên đỏ đậm, cả hai ≥ 4,5:1.
- 10/12/2026 (1.1a): nút vô hiệu đổi chữ `text-faint` → `text-disabled` ngay ở 1.1 (vì `faint` đậm lên làm nút khóa trông như dùng được); bỏ nền đặc của nút vô hiệu để lát 1.2.
- 10/12/2026 (1.2): thêm vai trò `text-tab` (11px, chỉ điện thoại) cho nhãn thanh tab: ở `caption` 12px, nhãn "Tổng quan" đậm bị cắt ở khổ 320 (5 tab × 64px). PLAN cho phép nhãn thanh tab dưới 12px; nhãn vẫn tính bằng rem nên theo cỡ chữ người học chọn. Test so token (1.8) phải biết token riêng này.
- 10/12/2026 (1.2): `body-lg` điện thoại là `max(16px, 1.0625rem)` thay vì cố định 17px, để ô nhập (dùng `body-lg`) không dưới 16px ở mức "Nhỏ" (iOS phóng trang khi ô nhập dưới 16px); `footnote` điện thoại cũng có sàn 12px.
- 10/12/2026 (1.2): `subtitle`, `title`, `display` mang độ đậm 600 trong token (`--text-*--font-weight`), class `font-*` ghi rõ vẫn thắng. 13 chỗ đổi từ text-xl/2xl không có độ đậm (câu hỏi Ngữ pháp, câu luyện nói, đồng hồ, ký hiệu IPA, emoji) được thêm `font-normal` để giữ dáng cũ. Câu luyện nói điện thoại 22px → `subtitle` 20px (hai vai trò cách đều, chọn nhỏ hơn để ít xuống dòng ở 320); chữ của từ trong bài phát âm điện thoại 40px → `display` 32px.
- 10/12/2026 (1.2): cỡ tùy ý 15px trên máy tính (giải thích ISTQB, bài học, báo cáo, đề Assessment) → `body-lg` 16px; chỗ đi kèm `leading-7` → `body-read`. 17px (Chép chính tả, trình soạn bài viết) → `body-lg` 16px.
- 10/12/2026 (1.2): nút `sm` điện thoại cao 44px bằng `min-h-11` (phương án đầu ở PLAN 4.5), không dùng dáng 36px trong vùng chạm 44px: probe đo khung thật nên dáng 36px vẫn bị đếm là vùng bấm nhỏ.
- 10/12/2026 (1.1c): ô biểu tượng vuông 36–44px (`size-9`…`size-11`) dùng `rounded-control` (4px); thẻ đáp án/lựa chọn dạng nút (có đệm ≥ p-3, viền) dùng `rounded-card`. Ô lịch nhiệt trên điện thoại (`coach/parts.tsx`, 2px) dùng `rounded-xs` của Tailwind: là dấu biểu đồ, không phải control hay thẻ. `--radius-xl` giữ 6px (vai trò lẫn), không còn chỗ nào dùng.

## Đề xuất ngoài phạm vi
- `layoutProbe.firstCard` nhận ô số liệu (`StatTile`) là thẻ đầu, nên dòng "Thư viện" luôn đạt. Ở GĐ1 (khi Card có `data-*`) cho probe nhận thẻ bài của danh sách.
- Harness chưa đếm tổng số control trên điện thoại nên chưa tính được tỉ lệ vùng bấm nhỏ (mục tiêu < 5%). Thêm `smallTargets.total` vào probe.
- Ghi chú dưới bảng PLAN §1 ("Số hiện tại của điện thoại đo trên trạng thái lỗi đồng bộ…") đã cũ sau 0.5; chỉ sửa cột "Hiện tại" theo phạm vi chặng 3.

- Thời gian làm câu của đề mẫu ("0:13/0:14") còn theo giờ thật: đóng băng `now` của main khi `takeIstqb` hoặc che ô đó.
- Chạy một phần (`UI_SHOTS_ONLY`) xóa sạch thư mục ra: cho `ui:metrics` cảnh báo/`--check` từ chối khi `manifest.env.UI_SHOTS_ONLY` có giá trị.
- Test ISTQB điện thoại nạp sẵn lượt 5 câu vào localStorage: ở GĐ2 thêm bước bắt đầu luyện từ `/istqb/practice`.
- `TutorAnswer.tsx` (phiên khác đang sửa) còn 4 tên bo góc cũ: đổi sang `rounded-control`/`rounded-card` khi phiên kia commit xong (trước khi 1.8 chặn cứng số này).
- Chụp một phần (`UI_SHOTS_ONLY`) cho dữ liệu khác bộ đủ ở vài màn (Tổng quan Tiếng Anh: kế hoạch hôm nay, thẻ "Tạo lộ trình"), vì trạng thái phụ thuộc màn chụp trước: chỉ dùng để xem màn của lát, so đủ bằng bộ chuẩn.
- `layoutProbe.wrappedButtons` đếm mọi nút/liên kết có chữ trên hai dòng, kể cả thẻ bấm được (tiêu đề + mô tả), nên không đo được "nút gãy dòng": ở 1.8 thêm số riêng cho `[data-variant]` (nút của thư viện) và chặn cứng số đó.
- Trang chủ ISTQB điện thoại ở 320: tiêu đề "Mức sẵn sàng thi CTFL" xuống 3 dòng vì huy hiệu "Độ tin cậy cao" (12px) ngồi cùng hàng – sắp xếp lại khi làm 2.3.
- `textarea` điện thoại (Exercise, Ask, WritingRunner, Assessment) còn cỡ dưới 16px ở mức "Nhỏ": đổi sang `body-lg` khi làm lại màn.
- `tests/visual/ipc.ts` đọc `ipcMain._invokeHandlers` (trường nội bộ Electron): báo lỗi rõ khi hỏng, kiểm lại khi nâng Electron.

## Câu hỏi chờ người dùng

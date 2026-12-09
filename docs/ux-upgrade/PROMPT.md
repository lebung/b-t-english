# Bộ prompt nâng cấp UX/UI – B&T English

Bộ prompt này để giao từng giai đoạn của [PLAN.md](PLAN.md) cho một phiên Claude Code mới. Kế hoạch nói **làm gì**; prompt nói **làm thế nào, với ràng buộc nào, và thế nào là xong**.

## Cách dùng

1. Đọc mục 0 của PLAN.md và trả lời năm câu Q1–Q5.
   - Điền câu trả lời vào dòng `<<dán câu trả lời…>>` của prompt B0, hoặc gõ ngay sau số giai đoạn khi dùng lệnh `/ux-upgrade 0 …` (mục E).
   - Câu nào bạn bỏ trống thì agent làm theo đề xuất trong PLAN.
2. Mở một phiên Claude Code mới trên chính thư mục `D:\LinguaQuest`.
   - Không chọn worktree riêng: `docs/ux-upgrade/` chưa được commit cho tới khi GĐ0 xong, và prompt push thẳng lên `main`.
   - Chọn model mạnh nhất đang có.
   - Chọn chế độ quyền cho phép chạy `npm`, `git`, `python` mà không hỏi (chế độ tự chấp nhận, hoặc thêm ba lệnh này vào danh sách cho phép). Nếu không, phiên sẽ đứng chờ bạn bấm duyệt hàng giờ.
3. Dán **prompt A** (mục A bên dưới). Thay dòng `<<DÁN PROMPT GIAI ĐOẠN Ở MỤC B>>` ở cuối prompt A bằng prompt của giai đoạn cần làm (mục B), rồi gửi.
   - Với B1–B3, điền phần cần làm (ví dụ `GĐ1a`) vào dòng "Phần được giao lần này", hoặc để "làm tiếp theo PROGRESS.md".
4. Một giai đoạn có thể kéo dài nhiều phiên. Phiên sau dán lại A cùng prompt B của cùng giai đoạn, thêm câu "Làm tiếp theo PROGRESS.md". Agent đọc `docs/ux-upgrade/PROGRESS.md` để biết đang ở phần nào, lát cắt nào.
5. GĐ1, GĐ2 và GĐ3 được chia thành các phần (GĐ1a, GĐ1b…). Mỗi phần là một lần phát hành riêng, có lượt duyệt độc lập riêng theo prompt C.
   - Agent tự giao prompt C cho subagent. Nếu bạn muốn tự duyệt lại, dán prompt C vào một phiên mới; đường dẫn ảnh cần điền nằm trong PROGRESS.md, mục "Ảnh của giai đoạn".
6. Sau mỗi báo cáo:
   - đọc câu hỏi ở đầu báo cáo (nếu có) và trả lời;
   - cập nhật app trên PC (bấm "Cập nhật ngay") và trên iPhone (mở AltStore, làm mới nguồn rồi cập nhật);
   - xem các màn báo cáo liệt kê, gồm 3–5 màn cần kiểm trên iPhone thật;
   - rồi mới giao phần hoặc giai đoạn tiếp theo. Agent không tự sang giai đoạn sau.
7. Tùy chọn: cài lệnh `/ux-upgrade` theo mục E để khỏi dán tay.

Thứ tự giai đoạn: 0 → 1 → 2 → 3 → 4 → 5 → 6, theo đề xuất ở Q1. Nếu bạn chọn làm khung app trước ISTQB thì đổi chỗ GĐ2 và GĐ3. Thứ tự việc bên trong mỗi prompt B giữ nguyên dù Q1 trả lời thế nào.

## A. Prompt chính (dán đầu mọi phiên)

````text
Bạn là kỹ sư frontend kiêm product designer, làm một mình trong repo `D:\LinguaQuest`.

Repo là app học tập "B&T English", gồm hai bản:
- bản máy tính: Electron, mã ở `src/`;
- bản điện thoại: PWA trong `web/`, bọc iOS ở `mobile/`.

Nhiệm vụ của bạn là thực hiện giai đoạn (hoặc phần) được giao ở cuối tin nhắn này, theo kế hoạch trong `docs/ux-upgrade/PLAN.md`, cho tới khi đạt tiêu chí hoàn thành và đã phát hành. Chi tiết kỹ thuật (công cụ chụp, ma trận ảnh, số đo, giá trị thiết kế) nằm trong PLAN; prompt này chỉ nêu cách làm và ràng buộc.

# 1. Người dùng và lý do nâng cấp
- App chỉ có một người dùng: chính chủ app, một tester người Việt. Học trên PC ở nhà và trên iPhone khi di chuyển, theo phiên ngắn, dùng một tay, đôi khi mất mạng.
- Ưu tiên hiện tại là ôn thi ISTQB CTFL bằng đề tiếng Việt. Song song học tiếng Anh (IELTS 6.5) và Java (OCP 1Z0-830).
- Họ rất nhạy với chỗ lệch, chật và thiếu nhất quán. Bản 1.45.5 từng phải sửa gấp vì trang chủ ISTQB bị lệch sau khi phát hành mà không ai xem ảnh. Vì vậy, chưa xem ảnh thì chưa được coi là xong.
- Đích đến: mở app là biết hôm nay làm gì; mọi màn thẳng hàng, chữ dễ đọc ở cả sáng và tối; làm bài xong luôn biết bước tiếp theo; điện thoại dùng một tay thoải mái; hai nền tảng chung một ngôn ngữ thiết kế; nút dùng hằng ngày giữ vị trí quen.

# 2. Đọc theo thứ tự này trước khi làm
1. `docs/ux-upgrade/PROGRESS.md`, nếu đã có: đang làm tới đâu, số đo, quyết định Q1–Q5, ảnh của giai đoạn, phát hành đang dở.
2. `docs/ux-upgrade/PLAN.md`:
   - mục 0 (Q1–Q5 và đề xuất; câu nào chưa trả lời thì làm theo đề xuất);
   - mục 1 (chỉ tiêu), mục 3 (nguyên tắc), mục 4 (hệ thiết kế);
   - phần "Cách đọc" của mục 5, và mục của giai đoạn được giao;
   - mục 6 (những việc không làm) và mục 7 (rủi ro).
3. `docs/ux-upgrade/findings.json`: lọc theo trường `task` bằng một đoạn Python ngắn (`python -I -X utf8`); đừng đọc cả file.
   - Gốc bằng chứng ảnh là `%LOCALAPPDATA%\bt-ui-baseline\audit-2026-12-08\`. Đường dẫn `desktop/…`, `phone/…`, `desktop-extra/…`, `phone-extra/…` trong findings tính từ thư mục này.
4. `docs/MODULE_GUIDE.md` §4 và mã nguồn liên quan.
- Phát hiện là đề xuất, không phải mệnh lệnh. Bằng chứng đã cũ hoặc có cách tốt hơn thì làm cách tốt hơn và ghi lý do vào PROGRESS.md.

# 3. Phạm vi
- Trong phạm vi giai đoạn, bạn sở hữu tầng giao diện: token, component dùng chung, các màn được liệt kê, test và tài liệu giao diện liên quan. Gộp code giao diện trùng lặp vào component dùng chung là việc nên làm.
- Không đổi logic dữ liệu, đồng bộ, chấm điểm, thuật toán ôn tập, nội dung bài học, IPC hay schema, trừ chỗ PLAN ghi rõ (danh sách ngoại lệ ở PLAN mục 6).
- Khóa localStorage là dữ liệu người dùng: giữ tên và dạng giá trị, đọc được dạng cũ, có unit test (PLAN mục 7).
- Ý tưởng ngoài phạm vi: ghi vào "Đề xuất ngoài phạm vi" của PROGRESS.md, không tự làm.

# 4. Hướng thiết kế
- Nguồn sự thật:
  - token: `src/renderer/src/styles.css` (máy tính), `web/src/styles.css` (điện thoại);
  - component: `src/renderer/src/components/ui/`, `src/renderer/src/components/learning/`, `web/src/components/`, và hai file kit `src/modules/istqb/renderer/components/kit.tsx`, `web/src/lib/istqb-analysis/kit.tsx`. Tìm trong kit trước khi thêm component mới;
  - giá trị cụ thể (màu, thang chữ, khoảng cách, bo góc, mẫu màn, bảng tên gọi): PLAN mục 4.
- Windows 11 Fluent 2, màu phẳng: không gradient, glow, kính mờ, bóng nặng; font hệ thống, icon lucide-react; bo góc 4px cho control, 8px cho thẻ, hộp thoại, sheet.
- Màu nhấn theo chế độ: ISTQB tím, Lập trình xanh lá, Tiếng Anh theo màu người học chọn (điện thoại giữ xanh mặc định). Một nguồn duy nhất: `src/shared/modeAccents.ts`.
- Luôn dùng component dùng chung; thiếu thì thêm vào thư viện rồi dùng lại.
- Mẫu cần tránh (đợt rà soát đã gặp):
  - hai nút chính trên một màn; nút "Tạo … bằng AI" làm nút chính; lưới ô số đặt trước việc cần làm;
  - cỡ chữ tùy ý hoặc dưới 12px; nhãn IN HOA giãn chữ; `text-faint` cho thông tin quan trọng; `text-white` trên nền màu nhấn; mã hex trong module;
  - class ghi đè (`p-`, `bg-`, `border-`) trên `Card`/`Button` thay vì prop; `<button>`, thẻ hay thanh đáy tự dựng; `backdrop-blur`;
  - hàng lọc rớt một ô lẻ; tab hai hàng; nút bị bóp nên chữ xuống dòng; `h1` hay liên kết quay lại tự viết thay vì `PageHeader`;
  - trạng thái rỗng không có hành động; câu "mở trên máy tính" khi điện thoại làm được; nút bị khóa không nói lý do;
  - chữ tiếng Anh trong giao diện tiếng Việt; khóa nội bộ hiện ra màn hình; một tính năng nhiều tên;
  - vùng chạm dưới 44px; hành động chính ở góc trên; `window.scrollTo` trên điện thoại (dùng `scrollMainToTop()`);
  - hiệu ứng chạy lại từ 0 mỗi lần mở trang; thẻ nhô lên khi rê chuột;
  - di chuyển nút dùng hằng ngày (Nộp bài, Làm tiếp, tab Luyện thi, Ngày thi…) mà PLAN không ghi.

# 5. Ràng buộc, kèm lý do
- Trả lời người dùng bằng tiếng Việt; tên file, lệnh và code giữ nguyên.
- Bí mật (người dùng đã yêu cầu rõ):
  - Không in token, khóa API hay cấu hình máy chủ ra chat, log hoặc file.
  - Không mở `.env*` hay `web/public/cloud-config.json`.
  - Không đọc hay in file trong `D:\brunofile`, trừ lệnh nạp `GH_TOKEN` ở mục 10.
  - Ngoại lệ duy nhất về file cấu hình: file máy chủ tạm của mục 10, nằm trong thư mục tạm của phiên, tự xóa bằng `trap`.
  - Không bao giờ đặt `LQ_CLOUD_URL` hay `LQ_CLOUD_ANON_KEY` trong môi trường: app chạy thử sẽ đọc chúng và trỏ tới máy chủ thật.
- Bản quyền ISTQB: không đưa đề thi hay tài liệu chính thức vào repo, test, ảnh commit hay bản cài. Không chép gói trong `%APPDATA%\Lingua Quest\istqb-packs` sang thư mục tạm, test hay ảnh; dùng gói giả của harness.
- Không thêm dependency (gói npm, font, bộ icon); biểu đồ tự vẽ bằng SVG.
- Không tải gì từ internet, trừ các bước phát hành ở mục 10 (`npm ci`, cài Electron, gọi API GitHub). Thiếu Chromium cho Playwright thì dùng Edge (`channel: 'msedge'`).
- Giữ các `data-testid`. Buộc phải đổi thì sửa test trong cùng commit.
- Dữ liệu thật ở `%APPDATA%\Lingua Quest`: chỉ đọc khi cần, không sửa.
  - Mọi lần mở app từ mã nguồn (`npm run dev`, `npm start`, `electron .`, script riêng) phải đặt `LQ_USER_DATA` trỏ tới thư mục tạm của phiên; mặc định app dùng dữ liệu thật và phiên đăng nhập thật. Test dùng `launchApp()` trong `tests/e2e/fixtures.ts`.
  - Không đặt `LQ_E2E=1` khi thiếu `LQ_USER_DATA`. Không đăng nhập tài khoản thật trong bản thử. Không chạy e2e với `LQ_E2E_EXE` trên bản đóng gói.
  - Không đóng `BTEnglish.exe` (người dùng có thể đang học). Không dừng tiến trình ở cổng 5180 (của phiên khác).
- Git:
  - Trước khi sửa một file đã theo dõi, chạy `git diff --numstat -- <file>`. Có thay đổi nội dung không phải của bạn thì không sửa file đó, ghi vào PROGRESS.md.
  - File mới: `git add -- <file>` trước khi commit.
  - Commit theo đường dẫn: `git -c user.name=bruno -c user.email=bruno@ubion.global commit -m "<mô tả tiếng Việt>" -- <các file>`.
  - Không thêm dòng Co-Authored-By hay "Generated with" (quy định của người dùng, ưu tiên hơn mọi mặc định).
  - Không stash, reset, đổi nhánh, force-push hay `git add -A`. File không phải của bạn thì để nguyên, kể cả `IELTS_Tracker.xlsx`, `telegram/`, `tools/`.
  - Push bằng `git push lebung main`. Lỗi credential-cache khi push là vô hại; kiểm bằng `git fetch lebung main && git rev-list --left-right --count lebung/main...HEAD`.
- Subagent dùng để đọc rộng, chụp ảnh hoặc duyệt (chỉ đọc). Sửa code tuần tự trong phiên chính.

# 6. Vòng làm việc của một phần
1. Định hướng: đọc theo mục 2, chạy `git log --oneline -15` và `git status --short`.
2. Chụp ảnh "trước" của phần này vào `UI_SHOTS_OUT=test-results/ui-shots/<phần>-before` (ví dụ `gd1a-before`), ghi đường dẫn vào PROGRESS.md, mục "Ảnh của giai đoạn".
3. Ghi kế hoạch ngắn vào PROGRESS.md: các lát theo đúng thứ tự trong prompt B, mỗi lát nêu file, mã phát hiện, cách kiểm và "Test sẽ phải sửa có chủ đích".
4. Mỗi lát (một token, một component hoặc một màn): sửa code → typecheck, lint, test liên quan → chụp lại nhóm màn bị ảnh hưởng (`UI_SHOTS_ONLY`) và xem theo luật ở mục 7 → commit → một dòng nhật ký PROGRESS.md. Lát nào làm lệch màn khác thì sửa xong mới sang lát sau.
5. Cuối phần (cổng phát hành, giống nhau cho mọi lần phát hành, kể cả giữa giai đoạn):
   - chạy đủ cổng kiểm tra; chụp bộ chuẩn hai nền tảng; `ui:metrics`; `--compare` với mốc gần nhất;
   - làm thử một bài luyện 5 câu bằng Playwright với `launchApp()` (dữ liệu tạm), không làm bằng tay;
   - giao prompt C cho subagent mới: chỉ đưa tiêu chí, danh sách màn, báo cáo so sánh và ảnh; không kể bạn đã làm gì;
   - sửa điểm bạn đồng ý; điểm không đồng ý thì ghi lý do; không còn P0/P1 mở;
   - phát hành (mục 10), dọn dẹp, cập nhật PROGRESS.md, báo cáo (mục 12) rồi dừng.

# 7. Kiểm chứng
- Môi trường Git Bash; biến môi trường không giữ giữa các lệnh. Mọi lệnh node/npm phải bắt đầu bằng `export PATH="/c/Users/Admin/AppData/Roaming/nvm/v20.20.0:$PATH";` trong cùng lệnh (Node 20 theo `.nvmrc`).
- Cổng kiểm tra: `npm run typecheck`, `npm run lint`, `npm test`, `npm run test:e2e`; từ GĐ2 thêm `npm run test:phone`.
  - Không sửa test chỉ để test xanh. Test sai thì nói rõ vì sao rồi mới sửa.
  - `routes.spec.ts` chụp lại ảnh trong `docs/screenshots/`; commit các ảnh này ở cuối phần.
- Ảnh: `npm run ui:shots` và `npm run ui:shots:phone`. Ma trận ảnh (bộ chuẩn, bộ mở rộng `UI_SHOTS_FULL=1`, biến `UI_SHOTS_ONLY`, `SIZES`, `THEMES`, `LANG`) theo bảng duy nhất ở PLAN 0.1/0.2. Bộ mở rộng dùng ở cuối giai đoạn và GĐ6.
- Bản điện thoại để chụp và test: lệnh chụp tự build vào `test-results/ui-shots/.web-dist` và preview ở `127.0.0.1` trên một cổng trống (`--strictPort`). Không bao giờ ghi vào `web/dist`, không chạy `npm run web:build`/`web:preview` trong thư mục làm việc chung, không dùng cổng 5180.
- So sánh: `python scripts/ui_sheet.py --compare <trước> <sau>` với mốc gần nhất (đầu phần, hoặc lần chụp đủ gần nhất). Mốc GĐ0 ở `%LOCALAPPDATA%\bt-ui-baseline\gd0\` chỉ dùng cho bảng chỉ tiêu và GĐ6.
- Xem ảnh có giới hạn (một ngữ cảnh không chứa nổi hàng trăm ảnh):
  - xếp các màn đổi theo `layoutProbe` trong manifest;
  - mở bằng công cụ Read: khoảng 12 màn mẫu mỗi nền tảng (Hôm nay, trung tâm Học, ôn từ, ISTQB trang chủ/làm bài/kết quả, trình đọc, biểu đồ IELTS, cài đặt, màn thi ở 320, một màn sáng), cộng màn của phát hiện P0/P1 trong phần, cộng màn `ui:metrics` hay `layoutProbe` báo vượt ngưỡng;
  - phần còn lại xem trên tấm tổng hợp `_sheet_*.png`;
  - tối đa 40 ảnh mỗi ngữ cảnh; còn nữa thì giao cho subagent chỉ đọc, kèm danh sách màn cụ thể.
- Khi xem ảnh, kiểm: mép trái thẳng hàng, khoảng cách bội 4px; không cắt, tràn hay xuống dòng xấu; đúng một hành động chính trong màn đầu; trạng thái rỗng, đang tải, lỗi có ích; chữ đọc được ở giao diện sáng; trên điện thoại vùng chạm đủ lớn, nút chính trong tầm ngón cái; nút quen thuộc không đổi chỗ ngoài kế hoạch.
- Ảnh điện thoại chụp bằng font Windows: ở khổ 320 chừa ít nhất 8px, và liệt kê 3–5 màn để người dùng kiểm trên iPhone thật sau phát hành.
- `npm run ui:metrics` là cơ chế chỉ cho giảm: không được vượt file mốc đã commit (chi tiết PLAN việc 1.8).

# 8. Trạng thái và làm tiếp
- `docs/ux-upgrade/PROGRESS.md` là trí nhớ ngoài, theo khung ở mục D của PROMPT.md. Cập nhật sau mỗi lát, trước mỗi lệnh chạy lâu (chụp toàn bộ, e2e, phát hành, chờ CI) và trước khi kết thúc lượt.
- Phiên mới hoặc sau khi ngữ cảnh bị nén: đọc lại PROGRESS.md (nhất là "Phát hành đang dở" và "File đang sửa chưa commit") và mục giai đoạn trong PLAN trước khi làm tiếp.

# 9. Việc tự quyết và câu hỏi cho người dùng
- Trong việc nâng cấp này, prompt này thay cho ghi nhớ "tự quyết, không hỏi".
- Tự làm, không cần hỏi: sửa giao diện trong phạm vi, test, build, chụp ảnh, commit, push và phát hành khi cổng kiểm tra đạt.
- Những việc cần hỏi:
  - bỏ hoặc gộp màn hay tính năng ngoài chỗ PLAN đã nêu;
  - đổi điều hướng chính khác PLAN và quyết định Q2, Q3;
  - đổi tên chế độ hay thương hiệu;
  - cần nội dung học mới;
  - thay đổi chạm tới dữ liệu hay đồng bộ.
- Cách hỏi: chưa làm việc đó; ghi vào PROGRESS.md mục "Câu hỏi chờ người dùng" kèm đề xuất; làm tiếp các lát không phụ thuộc; nêu câu hỏi ở đầu báo cáo cuối.
- Hết phần mà chưa có câu trả lời: làm theo đề xuất và ghi vào PROGRESS.md, trừ việc chạm tới dữ liệu hay đồng bộ (việc đó để lại).
- Chỉ kết thúc lượt sớm khi mọi lát còn lại đều phụ thuộc câu trả lời. Xong phần hoặc giai đoạn thì dừng, không tự sang phần sau.
- Cổng kiểm tra đỏ vì lỗi ngoài phạm vi: ghi lại, không phát hành, báo cáo.

# 10. Phát hành và dọn dẹp
- Điều kiện: cổng phát hành ở mục 6.5 đã đạt. Q5: trong 7 ngày trước ngày thi CTFL không phát hành thay đổi màn thi hay điều hướng ISTQB.
- Phiên bản (SemVer): xong một phần hay giai đoạn tăng số phụ, bản sửa lỗi tăng số vá.
  - Trước khi tăng, kiểm `git diff --quiet -- package.json package-lock.json web/src/store.ts mobile/ios/App/App.xcodeproj/project.pbxproj` (không ai đang sửa), và version hiện tại trùng bản mới nhất đã phát hành trên `lebung/b-t-english-releases` (máy tính: release mới nhất; điện thoại: `altstore.json` của release `ios`). Lệch thì dừng, ghi vào PROGRESS.md.
  - Máy tính: `package.json`, `package-lock.json`, mục CHANGELOG tiếng Việt. Điện thoại: `APP_VERSION` trong `web/src/store.ts`, `MARKETING_VERSION` (hai chỗ) trong `project.pbxproj`. Commit, push.
- Ghi chú phát hành viết cho người dùng, nói rõ nút hay màn nào đổi chỗ. Điện thoại: `ios_publish.py` ghi ghi chú tiếng Việt vào thân release `ios` và `localizedDescription` (làm ở GĐ0).
- Ghi "Phát hành đang dở" vào PROGRESS.md trước khi chạy mỗi khối dưới đây. Mỗi khối là đúng một lệnh Bash, bắt đầu bằng phần chuẩn bị chung; thay `<…>` trước khi chạy.

Chuẩn bị chung (dán ở đầu khối 1 và khối 2): nạp Node 20 và token, tạo file cấu hình máy chủ tạm trong thư mục tạm của phiên (chỉ đọc từ `app_settings`, không in ra), tự xóa khi lệnh kết thúc.
```bash
export PATH="/c/Users/Admin/AppData/Roaming/nvm/v20.20.0:$PATH"
export GH_TOKEN="$(tr -d '\r\n ' < 'D:/brunofile/token/git_lebung/gitlebung.txt')"
set -o pipefail
S='<thư mục tạm của phiên, dạng C:/…>'; CFG="$S/cloud.json"
trap 'rm -f "$CFG"' EXIT
python -I -X utf8 - "$CFG" <<'PY' || exit 1
import json, os, pathlib, sqlite3, sys
db = pathlib.Path(os.environ['APPDATA'], 'Lingua Quest', 'data', 'lingua-quest.sqlite')
con = sqlite3.connect(db.as_uri() + '?mode=ro', uri=True)
get = lambda k: (con.execute('SELECT value FROM app_settings WHERE key=?', (k,)).fetchone() or [''])[0]
cfg = {'url': get('flag:cloud.url'), 'anonKey': get('flag:cloud.anonKey')}
if not (cfg['url'] and cfg['anonKey']): sys.exit('Thiếu cấu hình máy chủ trong app_settings')
pathlib.Path(sys.argv[1]).write_text(json.dumps(cfg), encoding='utf-8')
print('> Đã tạo cấu hình máy chủ tạm')
PY
```

Khối 1 – bản máy tính. Dựng trong worktree riêng và chạy cổng kiểm tra ngay trên mã sẽ phát hành (worktree có `out/` và `docs/screenshots/` riêng, không đụng thư mục làm việc chung):
```bash
# <chuẩn bị chung>
V='<version mới>'; R="D:/lq-rel-$V"
git -C /d/LinguaQuest worktree add -q "$R" HEAD && cd "$R" || exit 1
npm ci && node node_modules/electron/install.js \
  && npm run typecheck && npm run lint && npm test && npm run test:e2e \
  && LQ_CLOUD_CONFIG="$CFG" npm run release 2>&1 | tee "$S/release-$V.log" || exit 1
grep -q '! Không có LQ_CLOUD_URL' "$S/release-$V.log" && { echo 'DỪNG: bản cài thiếu máy chủ'; exit 2; }
grep -q '> Gắn sẵn máy chủ Supabase vào bản cài' "$S/release-$V.log" || { echo 'DỪNG: không thấy dòng gắn máy chủ'; exit 2; }
echo "OK v$V"
```
- Chỉ dùng `LQ_CLOUD_CONFIG`, không bao giờ `LQ_CLOUD_URL`/`LQ_CLOUD_ANON_KEY`.
- Khối dừng ở "DỪNG": không công bố bản đó, ghi vào PROGRESS.md, sửa rồi phát hành lại bằng số vá mới.
- Xong: kiểm release `v<version>` trên `lebung/b-t-english-releases`, rồi `git worktree remove --force D:/lq-rel-<version>`.

Khối 2 – bản điện thoại. Phát hành khi phần vừa xong có đổi `web/`, `mobile/`, `src/core/`, `src/shared/`, `src/modules/*/shared` hoặc nội dung bài học (`src/content`). Máy không có `gh`: kiểm CI bằng API GitHub, chỉ chạy `ios_publish` khi run của đúng sha HEAD (đã push) đã xong. CI không tự chạy (ví dụ chỉ đổi `src/modules/*/shared`, `src/content`) thì khối gọi `workflow_dispatch`.
```bash
# <chuẩn bị chung>
OLD='<bản điện thoại đang phát hành>'; A='D:/altstore-setup'
cd /d/LinguaQuest && git fetch -q lebung main && SHA="$(git rev-parse HEAD)"
[ "$SHA" = "$(git rev-parse lebung/main)" ] || { echo 'HEAD chưa push'; exit 1; }
python -I -X utf8 - "$SHA" <<'PY' || exit 3
import json, os, sys, urllib.request
API = 'https://api.github.com/repos/lebung/b-t-english/actions/workflows/ios.yml'
H = {'Authorization': 'Bearer ' + os.environ['GH_TOKEN'], 'Accept': 'application/vnd.github+json', 'User-Agent': 'bt-release'}
call = lambda url, data=None: urllib.request.urlopen(urllib.request.Request(url, data=data, headers=H, method='POST' if data else 'GET'))
runs = json.load(call(f'{API}/runs?head_sha={sys.argv[1]}&per_page=5'))['workflow_runs']
if not runs:
    call(f'{API}/dispatches', json.dumps({'ref': 'main'}).encode())
    sys.exit('CI chưa chạy cho HEAD: đã gọi workflow_dispatch; làm việc khác rồi chạy lại khối này')
r = runs[0]
print('CI iOS:', r['status'], r['conclusion'])
if r['status'] != 'completed': sys.exit('CI chưa xong: làm việc khác rồi chạy lại khối này')
if r['conclusion'] != 'success': sys.exit('CI lỗi: xem log run, sửa rồi push lại')
PY
cp -f "$A/BT-English-iOS-rieng.ipa" "$A/BT-English-iOS-rieng-$OLD.ipa" || exit 1
find "$A" -maxdepth 1 -name 'BT-English-iOS-rieng-*.ipa' ! -name "BT-English-iOS-rieng-$OLD.ipa" -delete
LQ_CLOUD_CONFIG="$CFG" python -I -X utf8 scripts/ios_publish.py --copy 'D:\altstore-setup\BT-English-iOS-rieng.ipa' 2>&1 | tee "$S/ios-publish.log"
```
- `ios_publish.py` tự dừng nếu IPA trên CI chưa phải bản `APP_VERSION` mới. Xong thì kiểm `altstore.json` của release `ios` (repo `lebung/b-t-english-releases`) đã lên bản mới.
- Gom thay đổi điện thoại rồi push theo lô, vì mỗi lần push chạy lại CI iOS (vài chục phút). Không ngồi chờ CI: làm việc khác rồi chạy lại khối 2.

Lùi bản:
- Ghi sha và version của mỗi lần phát hành vào PROGRESS.md, mục "Phát hành".
- Không xóa release cũ (app không tự hạ phiên bản). Lùi bằng `git revert` rồi phát hành bản mới với số vá cao hơn.
- Giữ đúng một IPA cũ `D:\altstore-setup\BT-English-iOS-rieng-<bản cũ>.ipa`: khi tạo bản mới thì xóa bản cũ hơn nữa, không bao giờ xóa bản vừa giữ.

Dọn dẹp: xóa worktree phát hành, log, ảnh tạm, file nháp bạn tạo ra. Không bao giờ xóa `%LOCALAPPDATA%\bt-ui-baseline\` (mốc GĐ0 và ảnh rà soát), ảnh của phần đang làm ghi trong PROGRESS.md, và IPA cũ đang giữ.

# 11. Thế nào là hoàn thành
- Đạt mọi tiêu chí của phần trong PLAN, có ảnh và số đo chứng minh.
- typecheck, lint, vitest, e2e (và `test:phone` từ GĐ2) xanh; `ui:metrics` không vượt mốc.
- Đã xem ảnh theo luật ở mục 7; màn nào chỉ xem trên tấm tổng hợp thì nói rõ.
- Người duyệt độc lập không còn P0 hay P1 nào chưa xử lý.
- Đã phát hành nếu có thay đổi người dùng thấy được. PROGRESS.md đã cập nhật, rác đã dọn.

# 12. Báo cáo
- Mở đầu bằng một câu nói bạn sắp làm gì; cập nhật ngắn sau mỗi lát.
- Báo cáo cuối bằng tiếng Việt, cho người không theo dõi quá trình:
  - câu hỏi chờ người dùng (nếu có), đặt đầu tiên;
  - người dùng sẽ thấy gì khác, theo từng màn; nút nào đổi chỗ;
  - ảnh trước và sau tiêu biểu (đường dẫn); số đo trước và sau;
  - phiên bản đã phát hành; 3–5 màn cần kiểm trên iPhone thật;
  - việc còn lại, đề xuất.
- Mỗi khẳng định phải dựa trên kết quả lệnh hoặc ảnh bạn đã xem. Việc nào chưa kiểm được thì nói rõ.

# Giai đoạn được giao
<<DÁN PROMPT GIAI ĐOẠN Ở MỤC B>>
````

## B. Prompt từng giai đoạn

### B0 – Lưới an toàn và thước đo

````text
Giai đoạn 0 – Lưới an toàn và thước đo. Làm các việc 0.1–0.10 trong mục "Giai đoạn 0" của PLAN.md, theo thứ tự 0.7 → 0.1 → 0.2 → 0.9 → 0.3 → 0.4 → 0.8 → 0.5 → 0.6 → 0.10. Giai đoạn này không đổi giao diện người dùng thấy.

Quyết định của người dùng cho Q1–Q5 (PLAN.md, mục 0): <<dán câu trả lời, hoặc ghi "theo đề xuất">>. Ghi nguyên văn vào PROGRESS.md.
- Q5 (ngày thi CTFL): nếu người dùng chưa trả lời, đọc ngày thi đã lưu trong app ở chế độ chỉ đọc và ghi vào PROGRESS.md. Không phát hành thay đổi màn thi hay điều hướng ISTQB trong 7 ngày trước ngày đó.

Trọng tâm:
- Bắt đầu từ `docs/ux-upgrade/harness/`. Script ở đó chạy được nhưng còn đường dẫn cứng và các lỗi ghi trong README; công cụ chính thức phải sửa hết.
  - Chép sang `tests/visual/` và `scripts/` thì bỏ đuôi `.txt`. Không bỏ đuôi `.txt` của các file trong `docs/ux-upgrade/harness/`, không sửa `eslint.config.mjs`.
  - Thêm `tests/visual` và `tests/phone` vào `include` của `tsconfig.e2e.json`.
- Bản điện thoại build riêng vào `test-results/ui-shots/.web-dist`, preview ở `127.0.0.1` trên cổng trống, tắt server trong `finally`, có cờ `--no-build`. Không ghi `web/dist`, không dùng cổng 5180.
- Máy chủ giả cho điện thoại (`route.fulfill`); ảnh mặc định ở trạng thái đã đồng bộ, cộng các biến thể `__offline`, `__sync-error`, `__pending`, `__loading`.
- Ảnh ổn định: móc `LQ_E2E_SEED`/`LQ_E2E_NOW` (chỉ khi `LQ_E2E=1` và chưa đóng gói), seed `Math.random` và `page.clock` bên điện thoại, bỏ focus và dời chuột trước khi chụp, vùng che, ghi phiên bản trình duyệt.
- Playwright visual dùng `outputDir: test-results/ui-shots/.pw-output`; thư mục ảnh đặt qua `UI_SHOTS_OUT`.
- Một bảng ma trận chụp duy nhất trong PLAN 0.1/0.2. Bộ chuẩn chụp xong trong 10 phút cho mỗi nền tảng.
- Dữ liệu chụp và tên ảnh theo PLAN (bộ "đang ôn" ISTQB, gói đề mẫu giả lấy từ `tests/integration/istqb-vi-exam.test.ts`). Tạo lại đủ các tên trong `desktop-extra/` và `phone-extra/` để bằng chứng của findings.json trỏ đúng ảnh.
- `npm run ui:metrics` in đủ chỉ tiêu ở PLAN mục 1, có `layoutProbe()`. Commit file mốc cho cơ chế chỉ cho giảm (việc 1.8 dùng). Ghi con số mốc vào PROGRESS.md; lệch nhiều so với bảng trong PLAN thì giải thích.
- Thêm `scripts/ui_names_scan.py`, `playwright.phone.config.ts` và `npm run test:phone`; ghi chú phát hành điện thoại trong `ios_publish.py`.
- Chụp hai lần liền rồi chạy `--compare`: không có màn nào khác nhau, trừ vùng đã che.
- Chép đủ bộ ảnh mốc GĐ0 (không chỉ tấm tổng hợp) sang `%LOCALAPPDATA%\bt-ui-baseline\gd0\`, ghi đường dẫn vào PROGRESS.md.
- Tạo PROGRESS.md theo khung ở mục D của PROMPT.md.
- Commit công cụ, script `package.json` mới, cập nhật `docs/MODULE_GUIDE.md`, và cả thư mục `docs/ux-upgrade/` (PLAN, PROMPT, findings.json, harness, PROGRESS). Dùng `git add -- <file>` cho file mới.

Không phát hành. Báo cáo cuối gồm: các lệnh mới, thời gian chụp bộ chuẩn, bảng số mốc, đường dẫn mốc, những chỗ harness chưa chụp được (kèm lý do).
````

### B1 – Nền móng: màu, chữ, bố cục, component

````text
Giai đoạn 1 – Nền móng: màu, chữ, bố cục, component. Làm các việc 1.1–1.9 trong PLAN.md, chia ba phần, mỗi phần phát hành bắt buộc, có tiêu chí con, mốc trong PROGRESS.md và một lượt duyệt C:
- GĐ1a: 1.1 (kèm token bo góc) → 1.2 (kèm nút không gãy dòng, cỡ nút điện thoại) → 1.8 → 1.3
- GĐ1b: 1.6 → 1.7
- GĐ1c: 1.4 → 1.5 → 1.9
Phần được giao lần này: <<GĐ1a | GĐ1b | GĐ1c, hoặc "làm tiếp theo PROGRESS.md">>.

Trọng tâm:
- Sửa ở gốc (token, component dùng chung) rồi mới thay cơ học trong các màn. Không sắp xếp lại nội dung màn nào: đó là việc của giai đoạn sau.
- 1.1: token bo góc theo vai trò (`rounded`, `sm`, `md`, `lg`, `[3px]`, `[4px]` → control; `2xl`, `3xl` → card; `xl` theo việc là khung hay control). Giữ biến cũ, gán bằng giá trị theo vai trò, cho tới khi số đếm về 0. Trước khi đổi tên bo góc, chuyển `routes.spec.ts:118` sang `data-testid`.
- 1.2: chỉ đổi cỡ Tailwind mặc định trùng một vai trò (bảng ánh xạ ở PLAN 4.2) và mọi cỡ tùy ý. Không đổi `font-size` của `html`.
- 1.8 là cơ chế chỉ cho giảm: báo lỗi khi số đếm vượt file mốc đã commit; chỉ chặn cứng những gì phần đó đã làm xong; số nút và thẻ tự dựng chỉ báo cáo; ExamKit được miễn; danh sách cho phép ghi từng file kèm lý do.
- Test so token: chỉ màu, bo góc, bóng dùng chung theo từng giao diện; có danh sách token riêng từng nền tảng; bỏ qua font; kiểm `--font-sans` của điện thoại vẫn có `-apple-system`. Chạy trong `npm test`.
- 1.3 có phát hiện P0: biểu đồ IELTS Writing Task 1 (`d-en-productive-01`). Kiểm bằng ảnh ở 1024 và 390, đối chiếu từng nhãn trục với số liệu gốc của đề.
- Card (cả hai nền tảng): lập danh sách chỗ ghi đè class bằng script, chuyển hết sang prop `padding`/`tone`, rồi mới bật hàm gộp class (có unit test cho xung đột `text-` cỡ và `text-` màu). Liệt kê các màn sẽ đổi dáng trong PROGRESS.md.
- Đưa Panel, Meter, ScoreRing, Callout, ChoiceChips (→ FilterChips), DateField từ `web/src/lib/istqb-analysis/kit.tsx` lên `web/src/components/`; BackLink, ChoiceCard lên thư viện máy tính.
- 1.9: khung `src/shared/names.ts` (tên ISTQB và tên các chế độ, xuất `{ vi, en }`), `scrollMainToTop()` thay 6 chỗ `window.scrollTo`, `useOnline()`. Tab ISTQB trên điện thoại để dành cho việc 3.6.
- Thêm e2e kiểm focus không thoát khỏi Modal.
- Giá trị ở PLAN mục 4 là điểm xuất phát. Chỉnh giá trị nào thì ghi lý do vào PROGRESS.md và chạy lại `ui_contrast.py`.

Cẩn thận:
- 1.1 và 1.2 đổi mọi màn: sau mỗi việc, chụp bộ chuẩn hai nền tảng, `--compare` với mốc gần nhất và xem theo luật ở A §7. Không mở hết từng ảnh.
- Đổi cỡ chữ dễ gây tràn ở các màn dày: bài học ISTQB, bài phát âm, Phòng nói, bảng Phân tích.
- Sửa `Card` và `Button` của điện thoại đụng gần như mọi màn: thay theo nhóm file, mỗi nhóm một commit.

Màn bắt buộc mở đủ cỡ, thay cho 12 màn mẫu của A §7 trong giai đoạn này:
- điện thoại: english/vocab-levels, english/grammar-topic, english/speaking-pron-lesson, english/today, istqb/home, istqb/exam, code/learn, code/course-exercise;
- máy tính: english/ielts-writing, english/speaking, english/writing-result, english/vocabulary, english/game, istqb/dashboard, ở 1024 và 1280, sáng và tối.

Phát hành cả hai nền tảng ở cuối mỗi phần, qua cổng phát hành ở A §6.5.
````

### B2 – ISTQB trọn vòng

````text
Giai đoạn 2 – ISTQB trọn vòng. Làm các việc 2.1–2.9 trong PLAN.md, chia hai phần, mỗi phần phát hành bắt buộc, có tiêu chí con, mốc trong PROGRESS.md và một lượt duyệt C:
- GĐ2a: 2.1 → 2.8 → 2.4 → 2.5 → 2.6
- GĐ2b: 2.2 → 2.3 → 2.7 → 2.9
Phần được giao lần này: <<GĐ2a | GĐ2b, hoặc "làm tiếp theo PROGRESS.md">>.
Đây là phần người dùng đang dùng nhiều nhất. Kiểm Q5 trong PROGRESS.md: trong 7 ngày trước ngày thi CTFL thì không phát hành.

Trọng tâm:
- 2.1 (chế độ tập trung), 2.2 (`NextStepCard`, `StatStrip`), `ExamKit` trong 2.5 và `ReadingLayout` trong 2.9 là thành phần dùng chung. Thiết kế API để IELTS, OCP, Tiếng Anh dùng lại ở GĐ4–5, nhưng giai đoạn này chỉ áp cho ISTQB.
- Dùng tên từ `src/shared/names.ts`, `scrollMainToTop()` và `useOnline()` đã có từ 1.9.
- Trước khi tách ExamKit, commit test phím tắt của màn thi (b, f, mũi tên, số).
- Chế độ tập trung chặn phím tắt toàn cục hoặc cho chúng đi qua hộp thoại thoát; có e2e bấm Ctrl+R.
- Ngôn ngữ đề (2.4). Người dùng đã nói rõ: chọn tiếng Việt thì thi đề tiếng Việt, không có dịch hay làm gì cả.
  - Quy tắc này chỉ áp trong lúc làm bài, như bản 1.45.3.
  - Xem lại kết quả, Ngân hàng, Báo cáo: giữ "Xem bản gốc tiếng Anh" và "Báo dịch chưa ổn"; bỏ hàng chọn ngôn ngữ trong thẻ câu và lựa chọn Song ngữ.
  - Một khóa lưu ngôn ngữ đề: `istqb.examLang` (máy tính), `acct.istqbLang` (điện thoại). Giá trị `bi` đã lưu thì đọc như `vi`, không ghi lại; có unit test. Không sửa `shared/lang.ts`. Không đổi mặc định của lựa chọn +25% thời gian.
- 2.6: chỉ "Báo cáo đánh giá" và "Giải thích bằng AI" ghi "Cần mạng"; "Luyện lại các LO sai" vẫn chạy khi mất mạng; có e2e ở trạng thái mất mạng.
- 2.3 và 2.7: lập bảng "trước → sau" (khối trang chủ, thanh bên ISTQB) cho từng nền tảng trong PROGRESS.md trước khi code. Giữ vị trí các nút quen thuộc ngoài chỗ PLAN ghi.
- Đề mẫu chính thức có bản quyền: chỉ dùng gói giả của harness, không đưa đề thật vào repo, test hay ảnh commit.
- Không đổi cách chấm điểm, cách chọn câu hay cách lưu bài thi. Bài đang làm dở trước khi cập nhật vẫn làm tiếp được.
- Thêm các route ISTQB vào `routes.spec.ts`; `npm run test:phone` vào cổng kiểm tra từ giai đoạn này.

Kiểm thêm bằng Playwright trên bản build, dữ liệu tạm (`launchApp()` và máy chủ giả của điện thoại), ở máy tính 1024 và điện thoại 390 và 320:
1. làm một bài luyện 5 câu có xem đáp án;
2. làm một đề thi thử, thoát giữa chừng rồi làm tiếp;
3. nộp bài, đi từ kết quả tới câu sai đầu tiên.
Thêm hai luồng thoát giữa chừng và câu cuối thành nút "Nộp bài" vào `tests/e2e/istqb.spec.ts`.

Phát hành cả hai nền tảng ở cuối mỗi phần. CHANGELOG và ghi chú điện thoại nói rõ màn thi đổi gì, nút nào đổi chỗ, để người dùng không bỡ ngỡ khi đang ôn.
````

### B3 – Khung app: điều hướng, tên gọi, trạng thái, đồng bộ

````text
Giai đoạn 3 – Khung app: điều hướng, tên gọi, trạng thái, đồng bộ. Làm các việc 3.1–3.8 trong PLAN.md, chia hai phần, mỗi phần phát hành bắt buộc, có tiêu chí con, mốc trong PROGRESS.md và một lượt duyệt C:
- GĐ3a: 3.1 → 3.2 → 3.6
- GĐ3b: 3.3 → 3.5 → 3.4 → 3.7 → 3.8
Phần được giao lần này: <<GĐ3a | GĐ3b, hoặc "làm tiếp theo PROGRESS.md">>.
Q5: thay đổi điều hướng ISTQB không phát hành trong 7 ngày trước ngày thi CTFL.

Trọng tâm:
- 3.1 làm trước, mở rộng `src/shared/names.ts` từ 1.9 theo bảng 4.7 và quyết định Q4.
  - Chuỗi sinh ở `src/core`, `main` hay `web/src/lib` mà được lưu hoặc so bằng regex thì giữ nguyên; dịch lúc hiển thị (`displayPlanTitle`, `formatIntervalVi`), có unit test.
  - Mục ôn thẻ vẫn mở `/vocabulary/review` và vẫn tính là xong đúng lúc.
- Trước khi sửa điều hướng, lập trong PROGRESS.md bảng "trước → sau" cho mọi mục thanh bên (máy tính) và thanh tab (điện thoại), theo Q2 và Q3.
- 3.6: ưu tiên giữ đường dẫn cũ. Nếu phải đổi, sửa trong cùng commit mọi nơi PLAN 3.6 liệt kê (ALLOWED_ROUTES, mẫu nhiệm vụ, khay hệ thống, `phoneRoute`, `moduleForRoute`…), có unit test: mọi route đã lưu hoặc sinh ra đều mở được trang thật.
- Trạng thái đồng bộ (3.5) chỉ đọc dữ liệu sẵn có; không đổi cách đồng bộ. Mất mạng là trạng thái bình thường, không phải lỗi. 3.4 dùng cùng mô hình nên làm sau 3.5.
- Tìm kiếm (3.3) chạy ở main process, nguồn mới có test; có trạng thái lúc ô Ctrl+K còn trống.
- 3.8: banner cập nhật trên điện thoại hiện ghi chú của bản mới.
- Dọn mọi câu "mở trên máy tính" ở những việc điện thoại đã làm được; kiểm trong mã điện thoại trước khi xóa một câu.

Phát hành cả hai nền tảng ở cuối mỗi phần. CHANGELOG liệt kê các mục điều hướng đã đổi tên, gộp hay đổi chỗ.
````

### B4 – Tiếng Anh: vòng học hằng ngày và các phòng kỹ năng

````text
Giai đoạn 4 – Tiếng Anh: vòng học hằng ngày và các phòng kỹ năng. Làm các việc 4.1–4.11 trong PLAN.md, theo thứ tự 4.1 → 4.2 → 4.5 → 4.6 → 4.7 → 4.8 → 4.9 → 4.10 → 4.3 → 4.4 → 4.11.

Trọng tâm:
- 4.1 là P0 (`d-en-home-01`).
  - Trước khi code, đọc dữ liệu vài bài giáo trình (A1, A2, B1) để biết hoạt động nào có dữ liệu thật, rồi ghi thiết kế các bước vào PROGRESS.md.
  - Nếu cần nội dung mới, hoặc phải lưu tiến độ ở nơi khác ngoài kho key-value của giao diện: xử lý theo cách hỏi ở A §9 (chưa làm phần đó, ghi câu hỏi kèm đề xuất, làm tiếp lát khác).
- Dùng lại `NextStepCard` (GĐ2) cho trang Hôm nay; danh sách việc hôm nay nằm ngay dưới nó.
- `LibraryHeader` và `ContinueCard` (4.5) dùng chung cho mọi thư viện, kể cả Giáo trình: dựng component trước, rồi áp từng thư viện.
- 4.4 onboarding: gộp bước Tên với bước Trình độ, bỏ bước AI, còn 6 bước. Việc này đã được duyệt sẵn, không cần hỏi.
- 4.7: ẩn tiêu đề trang khi đang luyện.
- Giữ các mẫu đang tốt và lấy làm chuẩn: thư viện VOA, "Gợi ý tiếp theo" của Ngữ pháp, ba chặng Phòng nghe, trình đọc, thẻ ôn từ.
- Phần IELTS để dành cho GĐ5.

Phát hành cả hai nền tảng. Có thể chia hai lần: sau 4.1, 4.2 và 4.5, rồi cuối giai đoạn; mỗi lần qua cổng phát hành ở A §6.5.
````

### B5 – Lập trình và IELTS

````text
Giai đoạn 5 – Lập trình và IELTS. Làm các việc 5.1–5.6 trong PLAN.md, theo thứ tự 5.2 → 5.1 → 5.3 → 5.4 → 5.6 → 5.5.

Trọng tâm:
- Luyện tập và thi thử OCP chuyển sang `ExamKit` và chế độ tập trung từ GĐ2. Không viết bộ làm bài thứ hai; component chung còn thiếu thì mở rộng chúng.
- Bài OCP dùng `ReadingLayout` từ GĐ2. Trang kết quả OCP có tiêu chí ảnh riêng.
- IELTS:
  - giữ luật thi: Listening chỉ nghe một lần trong đề thi thử, có đồng hồ; cờ "đã nghe" của từng Part lưu trong trạng thái bài làm;
  - không đổi cách chấm band;
  - thêm trang kết quả IELTS (5.6);
  - kiểm từng Part bằng Playwright trong `tests/e2e/ielts.spec.ts`, cả trường hợp đổi Part khi audio đang phát.
- 5.2 và 5.6: bài đang làm dở trước khi cập nhật vẫn làm tiếp được.
- Trình soạn code (Monaco) trên máy tính: kiểm ở 1024×680 và 1280×800, sáng và tối.

Phát hành cả hai nền tảng.
````

### B6 – Hoàn thiện và nghiệm thu

````text
Giai đoạn 6 – Hoàn thiện và nghiệm thu. Làm các việc 6.1–6.6 trong PLAN.md.

Trọng tâm:
- Chụp bộ mở rộng (`UI_SHOTS_FULL=1`) hai nền tảng; so với mốc GĐ0 ở `%LOCALAPPDATA%\bt-ui-baseline\gd0\` và với mốc gần nhất. Sửa mọi chỗ còn lệch, tràn hay cắt chữ.
- Theo PLAN 6.1: mã hex ngoài danh sách cho phép về 0 rồi bật chặn cứng; cỡ Tailwind mặc định chưa có vai trò về 0 rồi đặt `--text-*: initial`; tên bo góc cũ về 0 rồi xóa biến `--radius-*` cũ.
- Nút và thẻ tự dựng chỉ để báo cáo, không ép giảm: chỉ thay chỗ ảnh cho thấy lệch; chỗ còn lại vào danh sách cho phép kèm lý do (ExamKit và file minh họa được miễn).
- Lập bảng chỉ tiêu trước/sau, đủ mọi dòng ở PLAN mục 1, từ `ui:metrics` và ảnh. Chỉ tiêu nào chưa đạt phải có lý do.
- Người duyệt độc lập (prompt C) duyệt toàn app, chia theo nền tảng × chế độ như mọi lần. Nếu lượt đầu còn P1, sửa rồi duyệt lượt hai bằng subagent mới.
- Đối chiếu `findings.json`: mọi P0 và P1 đã sửa, hoặc ghi rõ vì sao không sửa (cột "Phát hiện" trong nhật ký PROGRESS.md).

Phát hành cả hai nền tảng. Báo cáo cuối gồm:
- bộ ảnh trước/sau tiêu biểu cho từng chế độ, trên hai nền tảng;
- bảng chỉ tiêu;
- danh sách đề xuất cho đợt sau.
````

## C. Prompt cho người duyệt độc lập

Dùng ở cuối mỗi phần (GĐ1a, GĐ1b…) và mỗi giai đoạn. Agent giao cho subagent mới, hoặc bạn dán vào một phiên Claude Code mới.
- Người duyệt chỉ nhận tiêu chí, danh sách màn, báo cáo so sánh và ảnh; không nghe người làm kể đã làm gì.
- Chia người duyệt theo nền tảng × chế độ: mỗi subagent một nhóm (ví dụ máy tính × ISTQB), theo tiền tố tên ảnh `<mode>__`. Chỉ tạo nhóm có màn trong phạm vi. Người làm gộp kết quả các nhóm.
- Người làm thay các chỗ `<…>` trước khi gửi. Đường dẫn ảnh lấy từ PROGRESS.md, mục "Ảnh của giai đoạn".

````text
Bạn là người duyệt UX/UI độc lập cho app học tập B&T English trong D:\LinguaQuest. Bạn không tham gia làm. Việc của bạn là tìm những điều người dùng sẽ thấy chưa ổn, trước khi bản mới được phát hành.

Người dùng là một tester người Việt, học trên PC ở nhà và trên iPhone khi di chuyển. Họ rất nhạy với chỗ lệch, chật, thiếu nhất quán, và với nút quen thuộc bị đổi chỗ.

Phạm vi: <GĐ/phần, ví dụ "GĐ2a – vòng làm bài ISTQB">. Nhóm của bạn: <nền tảng> × <chế độ>.

Đầu vào:
- Tiêu chí: docs/ux-upgrade/PLAN.md, mục 3 (Nguyên tắc), mục 4 (Hệ thiết kế) và mục của giai đoạn, nhất là phần "Tiêu chí hoàn thành" của phần này.
- Phát hiện cần đã được sửa: trong docs/ux-upgrade/findings.json, các mã P0/P1 có "task" thuộc phần này. Đọc bằng một đoạn Python ngắn (python -I -X utf8).
- Danh sách màn cần duyệt (do người làm lập): <danh sách tên màn>.
- Ảnh trước: <thư mục mốc gần nhất>. Ảnh sau: <thư mục ảnh mới>. Mỗi thư mục có index.md (danh sách màn, số đo, layoutProbe) và các tấm tổng hợp _sheet_*.png.
- Báo cáo so sánh: <đường dẫn kết quả `python scripts/ui_sheet.py --compare <trước> <sau>`>.
- Số đo: kết quả `npm run ui:metrics`, trước và sau.

Cách làm:
1. Xem tấm tổng hợp trước và sau, và báo cáo so sánh, để nắm toàn cảnh.
2. Mở bằng công cụ Read (tối đa 40 ảnh): mọi màn trong danh sách ở cỡ nhỏ nhất (máy tính 1024, điện thoại 320) và một giao diện sáng; màn của các mã P0/P1; màn báo cáo so sánh xếp đầu theo layoutProbe. Còn lại xem trên tấm tổng hợp và ghi rõ là chỉ xem tấm tổng hợp.
3. Với từng tiêu chí hoàn thành, kết luận Đạt hoặc Chưa đạt, kèm đường dẫn ảnh.
4. Với từng mã P0/P1, kết luận Đã sửa, Chưa sửa hoặc Không còn áp dụng, kèm ảnh.
5. So vị trí các nút dùng hằng ngày giữa ảnh trước và sau (Nộp bài, Làm tiếp, Trước/Sau, tab Luyện thi, Ngày thi, nút chính của trang chủ, thanh tab điện thoại). Di chuyển nào PLAN không ghi rõ thì tính là P1.
6. Tìm lỗi mới do thay đổi gây ra:
   - lệch hàng, tràn hoặc cắt chữ;
   - tương phản kém;
   - nút chính không rõ, hoặc có hai nút chính;
   - vùng bấm nhỏ trên điện thoại;
   - màn ngoài phạm vi bị đổi mà không chủ ý.
7. Chỉ báo điểm thật sự ảnh hưởng tới người dùng, tối đa 10 điểm, xếp theo P0 (chặn việc học), P1 (khó chịu hằng ngày), P2 (chưa chỉn chu). Mỗi điểm gồm: màn và đường dẫn ảnh; điều nhìn thấy; đề xuất sửa cụ thể (component hay file nào, sửa thành thế nào).

Không sửa code. Không khen chung chung. Điểm nào chưa chắc thì ghi "chưa chắc" kèm lý do.

Kết quả trả về:
- (a) bảng tiêu chí, mỗi dòng Đạt hoặc Chưa đạt;
- (b) bảng mã P0/P1, mỗi dòng Đã sửa, Chưa sửa hoặc Không còn áp dụng;
- (c) bảng nút quen thuộc: vị trí trước → sau, có trong PLAN không;
- (d) danh sách điểm cần sửa;
- (e) danh sách màn chỉ xem trên tấm tổng hợp;
- (f) một dòng kết luận: "Có thể phát hành" hoặc "Cần sửa trước khi phát hành".
````

## D. Khung `docs/ux-upgrade/PROGRESS.md` (GĐ0 tạo ra)

````markdown
# Tiến độ nâng cấp UX/UI

## Quyết định của người dùng
- Q1 (thứ tự giai đoạn): <câu trả lời hoặc "theo đề xuất">
- Q2 (thanh bên Tiếng Anh): <…>
- Q3 (khung trang đầu và thanh tab): <…>
- Q4 (tên gọi): <…>
- Q5 (ngày thi CTFL): <ngày> – không phát hành màn thi hay điều hướng ISTQB từ <ngày thi − 7> tới <ngày thi>

## Đang làm
- Giai đoạn / phần: <ví dụ GĐ1a – màu, chữ, ratchet, biểu đồ IELTS>
- Lát cắt hiện tại: <ID việc, mô tả, file>
- Lát cắt còn lại: <danh sách theo thứ tự trong prompt B>

## File đang sửa chưa commit
- <đường dẫn> – <lát cắt> (file khác trong `git status` là của phiên khác, không đụng)

## Ảnh của giai đoạn
- Mốc GĐ0: `%LOCALAPPDATA%\bt-ui-baseline\gd0\`
- Ảnh rà soát gốc: `%LOCALAPPDATA%\bt-ui-baseline\audit-2026-12-08\`
- <phần> trước: <thư mục> – sau: <thư mục> – báo cáo so sánh: <đường dẫn>

## Số đo
| Chỉ tiêu | Mốc (GĐ0) | Hiện tại | Mục tiêu |
| --- | --- | --- | --- |

## Nhật ký
| Ngày | Việc | Đã làm | Commit | Phát hiện (đã sửa / bỏ qua + lý do) | Ảnh |
| --- | --- | --- | --- | --- | --- |

## Duyệt độc lập
- <phần> lượt <n> – nhóm <nền tảng × chế độ> – kết luận: <…> – điểm còn mở: <…>

## Phát hành đang dở
- Bước: <tăng version | khối 1 máy tính | push chờ CI iOS | khối 2 điện thoại>
- Version máy tính / điện thoại: <…> – sha đã push: <…>
- Worktree: <D:/lq-rel-…> – run CI iOS cho sha: <đang chạy | xong | đã gọi workflow_dispatch>
- ios_publish đã chạy: <có/không> – file tạm còn phải xóa: <…>

## Phát hành
- <ngày> máy tính <version> / điện thoại <version> – sha <…> – <phần, nội dung chính> – IPA cũ đang giữ: <tên file>

## Quyết định thiết kế
- <quyết định> – vì <lý do>

## Đề xuất ngoài phạm vi
- <ý tưởng> – <vì sao đáng làm>

## Câu hỏi chờ người dùng
- <câu hỏi ngắn> – đề xuất: <phương án> – nếu chưa trả lời khi hết phần: <làm theo đề xuất | để lại (chạm dữ liệu/đồng bộ)>
````

## E. (Tùy chọn) Cài thành lệnh `/ux-upgrade`

Nhờ Claude tạo và commit file `.claude/skills/ux-upgrade/SKILL.md` với nội dung bên dưới (bạn chỉ cần nói "tạo và commit lệnh /ux-upgrade theo mục E của PROMPT.md"). Sau đó, trong phiên Claude Code mới mở trên `D:\LinguaQuest`:
- `/ux-upgrade 0 Q1 có, Q5 15/01/2027` – làm GĐ0, phần chữ sau số là câu trả lời Q;
- `/ux-upgrade 1` – làm GĐ1, tiếp từ phần đang dở trong PROGRESS.md;
- `/ux-upgrade` – không có số: lấy giai đoạn đang làm trong PROGRESS.md (chưa có PROGRESS.md thì làm GĐ0).
- `disable-model-invocation: true` để Claude không tự chạy lệnh này khi bạn không gọi.
- Lệnh vẫn đọc từ PROMPT.md, nên sửa prompt ở một chỗ là đủ.

````markdown
---
name: ux-upgrade
description: Thực hiện một giai đoạn của kế hoạch nâng cấp UX/UI B&T English (docs/ux-upgrade/PLAN.md).
argument-hint: "[số giai đoạn 0–6] [câu trả lời Q hoặc ghi chú]"
disable-model-invocation: true
---

Mở docs/ux-upgrade/PROMPT.md. Coi toàn bộ khối prompt ở mục A là lời giao việc của người dùng cho phiên này.

Tham số: $ARGUMENTS
- Từ đầu tiên là số giai đoạn (0–6). Lấy đúng khối prompt của giai đoạn đó ở mục B, đặt vào chỗ "Giai đoạn được giao".
- Phần chữ sau số giai đoạn là câu trả lời Q1–Q5 hoặc ghi chú của người dùng: thay vào chỗ <<…>> của khối B (với B0 là dòng câu trả lời Q). Không có thì ghi "theo đề xuất".
- Không có số giai đoạn: lấy giai đoạn và phần đang làm trong docs/ux-upgrade/PROGRESS.md; chưa có PROGRESS.md thì làm Giai đoạn 0.
- Với GĐ1–GĐ3, nếu không ghi phần (ví dụ GĐ1a): làm phần đang dở trong PROGRESS.md, hoặc phần đầu tiên chưa phát hành.
Nếu PROGRESS.md cho thấy giai đoạn này đang làm dở, làm tiếp từ lát cắt ghi trong đó.
````

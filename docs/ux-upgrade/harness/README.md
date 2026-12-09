# Bộ chụp màn hình và đo giao diện dùng trong đợt rà soát 08/12/2026

Đây là các script tạm đã dùng để chụp khoảng 490 ảnh và đo số liệu cho `PLAN.md`. Script chạy được, nhưng mới ở mức tạm: còn đường dẫn cứng và vài lỗi đã biết (liệt kê bên dưới). Giai đoạn 0 sẽ biến chúng thành công cụ chính thức của repo.

Các script TypeScript và JavaScript mang thêm đuôi `.txt` để `npm run lint` và `npm run typecheck` của repo không quét chúng. Bỏ đuôi `.txt` khi chép ra dùng.

| File | Việc | Cách chạy trong đợt rà soát |
| --- | --- | --- |
| `desktop-shots.spec.ts.txt` | Chụp mọi route của 3 chế độ: tối 1280×800 (cả trang), sáng 1280×800, tối 1024×680, các lớp phủ (bảng lệnh, phím tắt, chọn chế độ), sidebar thu gọn ở 880px, các bước onboarding. Kèm số đo từng trang: cỡ chữ đang dùng, tiêu đề, control nhỏ hơn 28px, tràn ngang | Chép vào `tests/e2e/`, build bằng `npx electron-vite build`, rồi chạy `LQ_AUDIT_OUT=<thư mục> npx playwright test tests/e2e/<file>` |
| `desktop-shots-extra.spec.ts.txt` | Các trạng thái có dữ liệu: ISTQB sau 2 bài đã nộp (trang chủ, kết quả, lịch sử, phân tích, ngân hàng câu), bài học giáo trình đúng id, hộp thoại thêm từ | Như trên |
| `phone-shots.cjs.txt` | Chụp mọi màn bản điện thoại: 390×844 @2x tối (cả trang), sáng, và 320×568 cho các màn chính. Đo vùng chạm dưới 44px | Cần một bản preview của `web/` đang chạy (đợt rà soát dùng sẵn cổng 5180 của phiên khác; công cụ chính thức nên tự mở cổng riêng), sau đó `node phone-shots.cjs <thư mục>` |
| `phone-shots-extra.cjs.txt` | Bài ISTQB đã nộp trên điện thoại, các sheet của màn thi | Như trên |
| `postprocess.py` | Cắt ảnh cả trang thành từng phần `_p1`, `_p2`…, lập `index.md` (số đo từng màn) và tấm tổng hợp `_sheet_N.png` | `python postprocess.py <thư mục> 1000` (máy tính) hoặc `1688` (điện thoại). Cần Pillow, thư viện `scripts/make_icons.py` vẫn dùng |
| `census.py` | Đếm theo từng phân hệ: nút và thẻ dùng chung so với tự dựng, cỡ chữ tùy ý, màu hex, bo góc, trạng thái rỗng, lỗi, tải | `python census.py D:/LinguaQuest` |
| `contrast.py` | Tỉ lệ tương phản WCAG cho mọi cặp token | `python contrast.py` (giá trị token đang ghi cứng trong file) |

## Cách bản điện thoại chạy được mà không cần tài khoản thật

- `addInitScript` ghi vào localStorage một cấu hình máy chủ giả (`https://preview.invalid`) và một phiên giả.
- `context.route` chặn mọi yêu cầu không phải localhost, và `serviceWorkers: 'block'`.
- Nhờ vậy không có gì rời khỏi máy. Dải vàng "Không kết nối được máy chủ" trong ảnh là trạng thái lỗi đồng bộ (máy chủ giả không trả lời), không phải mất mạng thật: trình duyệt vẫn báo đang có mạng. Ảnh mặc định của công cụ chính thức không được có dải này; mất mạng và lỗi đồng bộ chụp riêng thành `__offline` và `__sync-error`.
- Nếu Playwright chưa có Chromium thì dùng Edge: `chromium.launch({ channel: 'msedge' })`.

## Lỗi đã biết, cần sửa khi làm công cụ chính thức

- Chế độ học được lưu lại giữa các route. Sau khi ghé `/istqb` hay `/code`, mở `/` sẽ bị chuyển sang trang chủ của chế độ đó. Phải gọi `settings:update { appMode }` trước mỗi nhóm route.
- `/journey/course/a1-greetings` là id của một chương, không phải bài học, nên app hiện trang lỗi. Lấy id bài học thật từ `journey:course`, ví dụ `a1-basic-greetings`.
- ISTQB cố ý ẩn đáp án ở trang kết quả, ngân hàng câu và trang chủ khi đang có bài thi dở. Muốn chụp các trang này ở trạng thái thường thì phải nộp hết bài trước.
- Trên điện thoại, bộ chọn đáp án theo regex không bắt được phương án nào, nên bài đã nộp có 0 câu trả lời. Cần chọn đáp án bằng `data-testid`.
- `window.lq.invoke(channel, payload)` trả về `{ ok, data }`. Phải lấy `data` ra và báo lỗi khi `ok` sai.
- Ảnh chỉ được chụp khi màn hình đã đứng yên: hai ảnh liên tiếp giống hệt nhau, chờ tối đa khoảng 2 giây.

## Công cụ chính thức (Giai đoạn 0)

- Điện thoại: `npm run ui:shots:phone` (`scripts/ui-shots-phone.cjs`), build riêng vào `test-results/ui-shots/.web-dist` và preview trên cổng trống (`scripts/web-test-server.cjs`), máy chủ giả `scripts/phone-fake-cloud.cjs`, dữ liệu mẫu `scripts/phone-fixture.cjs`. Ảnh mặc định ở trạng thái đã đồng bộ; `__offline`, `__sync-error`, `__pending`, `__loading` là ảnh riêng.
- Test điện thoại: `npm run test:phone` (`playwright.phone.config.ts`, `tests/phone/`).

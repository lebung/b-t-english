# Giao việc GĐ2 – màn Hôm nay "Sân khấu" (Tiếng Anh, hai nền tảng)

Hướng đã chốt: bản mẫu A `docs/upgrade-2.0/mockups/a-san-khau.html`. Nền màu, font, bo góc đã có trong `styles.css` của hai nền tảng (`stage`, `stage-2`, `stage-ink`, `stage-muted`, `warm`, `warm-ink`, `rounded-stage`).

Lượt này dựng lại màn Hôm nay bằng **dữ liệu đang có**. Không đổi luật chọn việc, dữ liệu, điều hướng, thanh bên. Không thêm thư viện.

**Không làm, vì chưa có dữ liệu thật:** nút 10/20/40 phút (GĐ5), "Lỗi cần sửa lại" và "tình huống đã kiểm chứng" (GĐ7). Không hiện số giả hay nút chưa dùng được.

## 1. Thẻ sân khấu

Thành phần mới `StageCard`: máy tính ở `src/renderer/src/components/learning/StageCard.tsx`, điện thoại ở `web/src/components/StageCard.tsx`. Cùng props và thứ tự nội dung, để ISTQB và Lập trình dùng lại sau.

Nội dung, từ trên xuống:

1. Dòng nhỏ (`stage-muted`): "Đã xong 1/3 · khoảng 25 phút" khi có kế hoạch; không có kế hoạch thì "Việc tiếp theo".
2. Tiêu đề lớn (h2, `stage-ink`): tên việc tiếp theo.
3. Một câu vì sao, thời lượng.
4. Một nút chính, nền `warm`, chữ `warm-ink`. Tối đa hai liên kết phụ, chữ `stage-ink`.
5. Dải chặng (nền `stage-2`): các mục của kế hoạch hôm nay, tính cả mục đã xong, không tính mục bỏ qua. Mỗi chặng có số thứ tự hoặc dấu tích, tên, số phút; bấm vào mở đúng bài. Chặng hiện tại nổi rõ và có `aria-current="step"`; trạng thái không chỉ phân biệt bằng màu. Không có kế hoạch thì không có dải.

Máy tính (≥ 1024): chữ bên trái, tranh bên phải, dải chặng nằm ngang ở đáy. Số chặng thay đổi từ 1 đến 6: quá 4 thì xuống hàng, không cuộn ngang, không cắt chữ.

Điện thoại: tranh là một dải riêng ở **đầu thẻ**, cao 120–140 px, thấy rõ cảnh, không bị lớp phủ tối che. Chữ và nút nằm dưới tranh, trên nền `stage` đặc. Dải chặng xếp dọc, mỗi hàng cao ít nhất 44 px. Nút chính phải nằm trọn trong màn đầu ở 390×844 và 320×568, không bị thanh tab che (có test ở `tests/phone/today.spec.ts`); ở màn thấp thì giảm chiều cao tranh.

Chữ luôn nằm trên nền đặc, không nằm trên tranh.

## 2. Tranh cảnh

- Dùng `Backdrop` có sẵn ở chế độ `still`. Máy tính: chuyển file `src/modules/cinema/renderer/components/Backdrop.tsx` sang `src/renderer/src/components/scene/Backdrop.tsx` và sửa mọi import, để trang Hôm nay không phụ thuộc module truyện. Điện thoại dùng `web/src/screens/en/stories/Backdrop.tsx`; nếu file này được tải chậm cùng màn Truyện thì tải chậm riêng cho thẻ, không kéo cả nội dung truyện vào gói đầu.
- Luật chọn cảnh dùng chung ở `src/shared/stageScene.ts`: hàm thuần, cùng đầu vào cho cùng cảnh, theo mảng của việc và một khóa ổn định (tiêu đề hoặc mã bài). Mỗi mảng 2–3 cảnh hợp nghĩa, ví dụ nói: cafe, interview-room, hotel-lobby; nghe: train, airport; viết: office, apartment. Kiểu trả về khớp `Scene['backdrop']`. Có test `tests/unit/stage-scene.test.ts`.
- Tranh là trang trí: `aria-hidden`.

## 3. Phần còn lại của trang

- **Bỏ lặp:** danh sách "Kế hoạch hôm nay" không còn là khối riêng luôn mở. Ngay dưới thẻ có nút chữ "Sửa kế hoạch" (`aria-expanded`), mở ra `PlanList` hiện có để bỏ qua, bỏ đánh dấu xong. Đóng mặc định. Mọi thao tác PlanList đang làm được vẫn phải làm được.
- Mọi trạng thái hiện có còn nguyên: đang tải, đồng bộ lần đầu (`today-loading`), lỗi có nút thử lại, chưa thiết lập, bài đang dở ("Làm tiếp"), hết kế hoạch, chưa có kế hoạch.
- Máy tính, `src/modules/journey/renderer/pages/DashboardPage.tsx`: lời chào gọn trên một dòng, ngày và câu về chuỗi ngày ở dòng phụ. Dưới thẻ sân khấu: dải số liệu; rồi "7 ngày qua", nhiệm vụ hằng ngày, Kế hoạch 12 tuần, mẹo hôm nay, ít viền, không thẻ lồng thẻ. Không để cột trống lớn khi đã đóng PlanList.
- Điện thoại, `web/src/screens/Today.tsx`: thẻ sân khấu, "Sửa kế hoạch", dải số liệu, lối vào Kế hoạch 12 tuần.
- Chuyển động: chỉ khi mở phần sửa kế hoạch và khi một chặng xong, 180–240 ms, tắt khi người dùng chọn giảm chuyển động.

## 4. Giữ nguyên để test còn chạy

- Máy tính: `page-journey`, `journey-dashboard`, `en-next-step`, `en-next-step-action`, `en-today-stats`, `en-today-quests`, `dashboard-last7`, `dashboard-plan-estimate`, thuộc tính loại việc của thẻ.
- Điện thoại: `today-next` và `data-next`, `today-next-title`, `today-next-detail`, `today-next-action`, `today-plan`, `today-plan-count`, `today-plan-empty`, `today-stats`, `today-plan12w`, `today-loading`. Lời ở `englishNext.ts` giữ nguyên.
- Mới: `stage-legs` (dải chặng), `stage-leg` (từng chặng, có `data-status`), `plan-edit-toggle`.
- `today-plan-count` nằm trong thẻ sân khấu; `today-plan` là phần mở ra. Chỉ sửa `tests/phone/today.spec.ts` và `tests/e2e/journey.spec.ts` ở chỗ cần bấm "Sửa kế hoạch" trước, và thêm kiểm tra cho dải chặng. Không xóa hay nới kiểm tra khác.
- Mọi chữ mới có cả tiếng Việt và tiếng Anh, theo cách mỗi nền tảng đang dùng.
- Dùng tên vai trò cho cỡ chữ, bo góc, màu; `npm run ui:metrics` chặn giá trị viết cứng.

## Báo cáo

File đã sửa và lý do; bảng mảng → cảnh; test đã sửa; chỗ cần xem ảnh; điều chưa làm.

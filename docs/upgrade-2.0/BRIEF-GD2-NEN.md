# Giao việc GĐ2 – nền giao diện 2.0

Hướng đã chốt: bản mẫu A `docs/upgrade-2.0/mockups/a-san-khau.html` (lấy đúng màu ở đó cho 3 chế độ × sáng/tối). Bối cảnh: `docs/upgrade-2.0/PLAN.md` mục 4.

Lượt này chỉ đổi nền: màu, chữ, bo góc, bóng, bìa truyện. Không dựng màn Hôm nay mới, không đổi điều hướng, luật, dữ liệu, `data-testid`. Không thêm thư viện. Không gradient trang trí, kính mờ, nền kem.

## 1. Token màu – `src/renderer/src/styles.css` và `web/src/styles.css`

Token chung phải cùng giá trị ở hai file (`tests/unit/ui-tokens.test.ts` so khớp).

- Sáng: trung tính pha rất nhẹ xanh biển. Tối: xanh than thay xám `#202020`. Giữ nguyên tên token, chỉ đổi giá trị; sửa chú thích không còn đúng.
- Thêm `--stage` (mảng màu đặc), `--stage-2` (dải chặng, sậm hơn), `--stage-ink`, `--stage-muted`, `--warm`, `--warm-ink` và `--color-*` tương ứng trong `@theme inline`; có giá trị cho sáng và tối.
- Pha nền theo chế độ bằng `:root[data-mode='istqb']`, `:root[data-mode='code']` và bản sáng, ở cả hai file: `--bg`, `--layer`, `--surface-2`, `--surface-3`, `--stage`, `--stage-2`. Máy tính đặt `--accent` inline từ `src/shared/modeAccents.ts` (`src/renderer/src/lib/modes.ts`), điện thoại đặt bằng CSS; giữ cách đó và giữ khớp giá trị.
- Màu nhấn mới ở `src/shared/modeAccents.ts` và mặc định tương ứng ở CSS (`--accent`, `--info`, `--brand-*`, `--swatch-aurora`, `--chart-1`, `--cefr-*`). Màu nhấn mở khóa (ember, jade, royal, sunset) vẫn hoạt động.
- Tương phản: đọc `scripts/ui_contrast.py` để biết từng cặp và ngưỡng; tính cho 3 chế độ × 2 giao diện. Chữ ≥ 4,5:1 (kể cả `--faint` trên `--surface-3`, chữ nhấn trên nền nhấn 15%), viền control và màu biểu đồ ≥ 3:1. Mở rộng script để kiểm nền theo chế độ và nhóm stage.

## 2. Chữ

`src/shared/fonts/fonts.css` (Be Vietnam Pro 400/500/600/700) đã có. Import vào cả hai `styles.css` bằng đường dẫn tương đối, trước mọi luật khác.

- `--font-sans`, `--font-display`, `--display-font`: Be Vietnam Pro đứng đầu, sau đó giữ danh sách hệ thống hiện có (điện thoại vẫn còn `-apple-system`).
- Font này không có ký tự phiên âm. `--font-mono` (dùng cho phiên âm) giữ font hệ thống, không có Be Vietnam Pro; điện thoại đang là `var(--font-sans)` nên phải tách ra.
- Chỗ hiển thị phiên âm chưa có lớp `font-mono` thì thêm; liệt kê trong báo cáo.
- Bỏ font tiêu đề riêng của ISTQB (Bahnschrift) và Lập trình (Cascadia) ở `src/modules/{istqb,code}/renderer/index.tsx`; mã nguồn vẫn dùng font code.
- Không đổi thang cỡ chữ. Nêu các nút, tab, chip có bề rộng cố định dễ cắt chữ.

## 3. Hình khối

- `--radius-control` 10px, `--radius-card` 16px, thêm `--radius-stage` 24px ở cả hai file; `:focus-visible` bo góc cho hợp; bóng mềm hai lớp nhẹ.
- Sửa chỗ bo góc viết cứng và phần tử con vuông tràn khỏi thẻ 16px trong component dùng chung.
- `src/modules/istqb/renderer/components/TutorAnswer.tsx`: đổi `text-xs`, `text-sm`, `text-[15px]`, `rounded-md/lg/2xl` sang tên vai trò; rồi xóa các dòng "Temporary, only for … TutorAnswer.tsx" trong `src/renderer/src/styles.css`, mục của file trong `scripts/ui_allowlist.json`, và dọn `--radius-*` thừa trong `DESKTOP_ONLY` của `tests/unit/ui-tokens.test.ts`.

## 4. Bìa truyện

`src/modules/cinema/renderer/components/genre.tsx`, `pages/LibraryPage.tsx`; `web/src/screens/en/stories/genre.tsx`, `Library.tsx`. Bỏ ô biểu tượng che tranh `Backdrop`; tranh thành bìa lớn khoảng 16:9 ở đầu thẻ, cắt theo góc thẻ. Thể loại chỉ còn chữ. Truyện AI không có cảnh vẫn có bìa hợp lý. Giữ nút, testid, aria.

## 5. Test và màu viết cứng

- `tests/unit/ui-tokens.test.ts`, `tests/unit/desktop-settings.test.ts`, `tests/e2e/fonts.spec.ts` (cho phép Be Vietnam Pro; tỉ lệ > 0.9 tính cho Be Vietnam Pro + Segoe UI; chữ Việt do Be Vietnam Pro vẽ, phiên âm trong `.font-mono` do Segoe UI vẽ, không font lạ), và test, script khác ghi giá trị cũ.
- Chỉ sửa kỳ vọng là hệ quả trực tiếp. Không xóa, không skip, không nới ngưỡng tương phản.
- Màu nền viết cứng (`#202020`, `#f3f3f3`) ở `web/public/sw.js`, `web/index.html`, manifest, `src/main/index.ts`, `src/renderer/src/components/shell`: đổi theo nền mới. Không đổi luật cache.

## Báo cáo

Bảng màu từng chế độ × giao diện kèm tương phản thấp nhất; file đã sửa và lý do; test đã sửa; chỗ cần xem ảnh; điều chưa làm.

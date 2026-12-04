# B&T English cho iOS (Capacitor)

Vỏ iOS bọc bản web PWA (`web/`) bằng [Capacitor](https://capacitorjs.com/) 8. App chạy cùng mã với bản web, đọc và ghi dữ liệu đồng bộ trên Supabase. Không cần tài khoản Apple Developer trả phí.

Bấm tên chế độ trên thanh tiêu đề để đổi chế độ học, như trên máy tính:

- **Tiếng Anh**: Hôm nay, Ôn thẻ, Thống kê, Báo cáo AI, Gia sư.
- **ISTQB**: Tổng quan (mức sẵn sàng, điểm đề chuẩn, tiến độ theo chương và cấp K, LO cần ôn), Luyện thi (đề chuẩn 40 câu, luyện thích ứng, chẩn đoán, luyện riêng một LO), Bài học theo LO, Thuật ngữ (tra cứu và luyện), Lịch sử kèm xem lại từng câu.
- **Lập trình**: luyện thi Java SE 21 (1Z0-830) gồm 11 bài học, luyện theo mảng, thi thử 50 câu, lịch sử.

Đề ISTQB học và thi được bằng tiếng Việt, song ngữ hoặc tiếng Anh như thi thật (bản dịch không chính thức của B&T, nút xem bản gốc). Lần đầu vào ISTQB hoặc Lập trình, app hỏi ngày thi và số câu mỗi ngày (lưu theo tài khoản) rồi hiện thẻ Hôm nay: tiến độ so với mục tiêu, chuỗi ngày học, đếm ngược ngày thi và việc nên làm tiếp. Phản biện trải nghiệm và kế hoạch test: `docs/MOBILE_UX_REVIEW.md`.

Bài làm trên điện thoại được ghi đúng định dạng của bản máy tính (`istqb_attempts`, `lesson_attempts`, `istqb_term_answers`, `activity_log`), nên hai bên thấy chung tiến độ. Đề mẫu chính thức ISTQB, câu nhập từ ảnh và bài tập viết code chạy Java chỉ có trên máy tính.

## Lấy file cài

Mỗi lần `web/`, `mobile/`, `src/core/` hoặc `src/shared/` thay đổi trên `main`, workflow **iOS IPA** (`.github/workflows/ios.yml`) build trên máy macOS của GitHub. Có thể bấm chạy tay ở tab Actions. Workflow tạo file `BT-English-iOS.ipa` **chưa ký** và đăng ở release [`ios-latest`](https://github.com/lebung/b-t-english/releases/tag/ios-latest).

## Cài lên iPhone bằng AltStore (Apple ID miễn phí)

1. Trên Windows cài iTunes và iCloud bản tải từ Apple, rồi cài AltServer từ altstore.io và chạy bằng quyền admin.
2. Trong AltServer chọn **Install AltStore** và đăng nhập Apple ID. Trên iPhone vào **Cài đặt → Cài đặt chung → Quản lý VPN & Thiết bị** để tin cậy Apple ID. Với iOS 16 trở lên, bật **Chế độ nhà phát triển**.
3. Mở `BT-English-iOS.ipa` trên iPhone: tải từ release bằng Safari rồi **Chia sẻ → AltStore**, hoặc trong AltStore bấm **+** ở tab My Apps.
4. Apple ID miễn phí ký app có hạn **7 ngày**. AltStore tự gia hạn khi iPhone và máy chạy AltServer cùng mạng Wi-Fi. Có thể bấm **Refresh All** để gia hạn ngay. Gia hạn hay cài bản mới đè lên đều giữ dữ liệu trong app.

Sideloadly cũng cài được file `.ipa` này. Cắm iPhone vào máy tính, chọn file và Apple ID, bấm Start.

## Phát triển

```bash
npm run web:build                    # ở thư mục gốc: build web/dist
cd mobile && npm install && npx cap sync ios   # chép web/dist vào project Xcode
python -I mobile/make_assets.py      # ở thư mục gốc: tạo lại icon và màn hình chờ từ build/icon.png
```

- Project Xcode ở `ios/App/App.xcodeproj`. Plugin native được quản lý bằng Swift Package Manager (`ios/App/CapApp-SPM`), không dùng CocoaPods.
- Muốn build và chạy trực tiếp từ Xcode cần máy Mac. Trên Windows chỉ cần chạy `cap sync`, phần build do GitHub Actions làm.
- Bản cài riêng cho máy mình có thể thêm `cloud-config.json` (`{"url": "…", "anonKey": "…"}`) vào `Payload/App.app/public/` trong file `.ipa`. App sẽ tự kết nối máy chủ, bỏ qua màn "Kết nối máy chủ". File `.ipa` chưa ký nên sửa nội dung không ảnh hưởng gì: AltStore ký lại khi cài. Không đưa file này lên repo hay release công khai.
- Trong app, trang chạy ở `capacitor://localhost`. Bản web nhận ra địa chỉ này để bỏ service worker và gợi ý "Thêm vào màn hình chính".

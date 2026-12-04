# B&T English cho iOS (Capacitor)

Vỏ iOS bọc bản web PWA (`web/`) bằng [Capacitor](https://capacitorjs.com/) 8. App chạy cùng mã với bản web, đọc và ghi dữ liệu đồng bộ trên Supabase. Không cần tài khoản Apple Developer trả phí.

Bấm tên chế độ trên thanh tiêu đề để đổi chế độ học. Từ bản 1.5.0 điện thoại có đủ các mảng học như máy tính (bản 1.5.1 thêm Cài đặt → Vùng nguy hiểm: xoá quá trình học của chế độ đang dùng, xoá tài khoản):

- **Tiếng Anh**: Hôm nay (kèm bước tiếp theo của lộ trình), tab **Học** gồm Lộ trình & khoá A1–C2 (bài xếp lớp, kế hoạch 12 tuần), Phiêu lưu (bản đồ, nhiệm vụ, thành tích, thống kê chi tiết), Từ vựng (kho từ, tra từ, gói CEFR, luyện tập), Ngữ pháp, Đọc (bài theo trình độ, nhập sách EPUB/TXT), Nghe (ý chính, chép chính tả, nói đuổi), Nói (luyện nói, lộ trình phát âm, nhập vai), Viết (AI chấm, tự sửa), VOA Let's Learn English (video), Truyện tương tác, IELTS (4 kỹ năng, thi thử đủ bài), Thói quen học (AI Coach) và Báo cáo AI; Ôn thẻ; Gia sư (cuộc trò chuyện đồng bộ với máy tính, nói bằng giọng); Thống kê.
- **ISTQB**: Tổng quan, Phân tích năng lực, Báo cáo đánh giá, Gia sư ISTQB, Ngân hàng câu hỏi (duyệt, sửa đáp án, AI tạo câu, nhập từ chữ hoặc ảnh chụp), Luyện thi (đề chuẩn 40 câu, thích ứng, chẩn đoán theo LO đã chọn), Kết quả có AI giải thích sâu và câu kiểm chứng, Bài học theo LO, Thuật ngữ, Lịch sử có lọc và so sánh các bài.
- **Lập trình**: Khoá Java (bản đồ bài, bài xếp lớp sắp xếp dòng code, bài học, nhiệm vụ, gợi ý, lời giải, luyện sắp xếp dòng và tìm lỗi, hỏi gia sư AI) và luyện thi Java SE 21 (1Z0-830): 11 bài học, luyện theo mảng, thi thử 50 câu, AI giải thích câu sai, lịch sử.

Các việc AI trên điện thoại (chấm viết, nói, IELTS, giải thích, tạo bài, chuyển giọng nói thành chữ…) chạy qua Edge Function `ai` (`supabase/functions/ai`, mỗi nhóm việc ở `supabase/functions/_shared/tasks/`), dùng khoá Gemini và hạn mức ngày của máy chủ như gia sư. Server tự dựng prompt từ dữ liệu có cấu trúc, không nhận prompt thô từ app.

Đề ISTQB học và thi được bằng tiếng Việt, song ngữ hoặc tiếng Anh như thi thật (bản dịch không chính thức của B&T, nút xem bản gốc). Lần đầu vào ISTQB hoặc Lập trình, app hỏi ngày thi và số câu mỗi ngày (lưu theo tài khoản) rồi hiện thẻ Hôm nay. Phản biện trải nghiệm và kế hoạch test: `docs/MOBILE_UX_REVIEW.md`.

Bài làm trên điện thoại được ghi đúng định dạng của bản máy tính (cùng bảng và cột), nên hai bên thấy chung tiến độ. Chỉ máy tính mới có: chạy và chấm code Java bằng JUnit, đề mẫu chính thức ISTQB, LanguageTool (điện thoại dùng bảng tự kiểm tra), nhắc đọc qua Windows/Telegram. Sách nhập và câu ISTQB nhập trên điện thoại chỉ lưu trên máy đó, như trên máy tính.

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

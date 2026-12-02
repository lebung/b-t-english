# Phát hành bản mới (tự cập nhật)

Từ bản 1.6.0, B&T English **tự cập nhật**:

- App đã cài kiểm tra bản mới khoảng 15 giây sau khi mở, rồi 6 tiếng một lần.
- Thấy bản mới thì app tải ngầm, và chỉ tải phần thay đổi nhờ file `.blockmap`.
- Đầu mỗi trang hiện thanh _"Đã có bản x.y.z – Cập nhật ngay"_. Bấm nút là app lưu dữ liệu, cài đè và tự mở lại.
- Không bấm cũng được: bản đã tải sẽ tự cài khi thoát app.
- Dữ liệu học (thư mục `%APPDATA%\Lingua Quest`) luôn được giữ nguyên.

Bản cập nhật nằm ở **GitHub Releases** của repo công khai
[`lebung/b-t-english-releases`](https://github.com/lebung/b-t-english-releases). Repo này chỉ chứa
bộ cài, không có mã nguồn. Repo mã nguồn `b-t-english` có thể để Private.

> Bản **Portable** không tự cập nhật được, đây là giới hạn của electron-updater. Mục Cài đặt → Cập nhật & giới
> thiệu của bản Portable có nút "Tải bản Setup".

## Một lần duy nhất

1. **Tạo repo chứa bộ cài**
   - Vào GitHub → **New repository**, đặt tên `b-t-english-releases`, chọn **Public**.
   - Tick **Add a README file**. Repo phải có ít nhất một commit thì mới tạo được release.
2. **Tạo token chỉ có quyền ghi repo đó**
   - Vào GitHub → Settings → Developer settings → **Fine-grained tokens** → Generate new token.
   - Repository access: _Only select repositories_ → chọn `b-t-english-releases`.
   - Permissions: **Contents: Read and write**. Metadata (Read) được thêm tự động.
   - Đặt hạn (ví dụ 1 năm) rồi bấm Generate và sao chép token.
3. **Lưu token vào biến môi trường `GH_TOKEN`**
   - Không dán token vào chat, vào file hay vào git.
   - Mở PowerShell và chạy lệnh dưới. Lệnh hỏi token ở chế độ ẩn rồi lưu cho tài khoản Windows của bạn:

   ```powershell
   $t = Read-Host 'Dán GitHub token' -AsSecureString; [Environment]::SetEnvironmentVariable('GH_TOKEN', [Net.NetworkCredential]::new('', $t).Password, 'User')
   ```

   - Đóng rồi mở lại terminal (hoặc VS Code) để biến môi trường có hiệu lực.

## Mỗi lần phát hành

1. Tăng `version` trong `package.json` (ví dụ `1.6.0` → `1.6.1`) theo SemVer.
2. Thêm mục `## [1.6.1] – YYYY-MM-DD` vào đầu `CHANGELOG.md`. Nội dung mục này là phần _"Xem thay đổi"_ hiện trong
   app.
3. Chạy kiểm tra: `npm run typecheck`, `npm run lint`, `npm test`, `npm run test:e2e`.
4. Commit, rồi chạy:

   ```powershell
   npm run release
   ```

   Script `scripts/release.cjs` làm các việc sau:
   - kiểm tra token có quyền ghi vào `b-t-english-releases` và bản `v1.6.1` chưa được phát hành;
   - lấy ghi chú phát hành từ CHANGELOG;
   - build;
   - tạo release `v1.6.1` dạng nháp, tải lên `BT-English-Setup-1.6.1.exe`, `.blockmap`, `latest.yml` và bản
     Portable, rồi mới công khai. Nhờ vậy các máy đã cài không bao giờ thấy một bản phát hành thiếu file.

   Nếu bước tải lên bị lỗi mạng (bản build đã xong), chạy lại phần tải lên mà không cần build lại:

   ```powershell
   npm run release -- --skip-build
   ```

   Các máy đã cài sẽ thấy bản mới trong vòng vài giờ, hoặc ngay khi bấm **Kiểm tra cập nhật**.

### Lưu ý

- **Phiên bản phải tăng** thì app mới coi là bản mới. Không phát hành lại cùng một số phiên bản.
- Muốn thu hồi một bản lỗi: xoá release đó trên GitHub (app sẽ thấy lại bản trước đó là mới nhất), rồi phát hành
  ngay một bản có số phiên bản cao hơn để sửa. App không tự hạ phiên bản.
- `npm run dist` vẫn build bộ cài **không** đẩy lên GitHub, dùng để thử trước.
- Nhật ký của bộ cập nhật nằm trong `lingua-quest.log`, các dòng bắt đầu bằng `updater:`.

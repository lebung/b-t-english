# Nội dung chế độ Lập trình (Java)

Chế độ Lập trình dùng **giáo trình Java của Exercism** (https://github.com/exercism/java, giấy phép MIT). App không
tự viết bài; B&T English chỉ dịch phần chữ sang tiếng Việt và thêm phần chấm bài, xếp lớp, giao diện.

## Các file

| File                                                      | Là gì                                                                                                           |
| --------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| `src/modules/code/content/exercism-java.json`             | Bản nhập từ Exercism: khái niệm, sơ đồ "học trước", bài tập, file khởi đầu, test, lời giải mẫu                  |
| `src/modules/code/content/exercism-java.vi.json`          | Bản dịch tiếng Việt (bài học, nhiệm vụ, gợi ý, tên bài, tên khái niệm)                                          |
| `src/modules/code/content/exercism-java-practice.json`    | Bài luyện thêm (practice exercises): đề bài, độ khó 1–10, khái niệm cần biết, file khởi đầu, test, lời giải mẫu |
| `src/modules/code/content/exercism-java-practice.vi.json` | Bản dịch tiếng Việt của bài luyện (tên, mô tả ngắn, đề bài)                                                     |
| `src/modules/code/content/EXERCISM-LICENSE.txt`           | Giấy phép MIT của Exercism (bắt buộc giữ)                                                                       |
| `resources/java-lib/*.jar`                                | JUnit 5, AssertJ, ByteBuddy để chấm bài (tải từ Maven Central, đã đối chiếu SHA-1)                              |

## Cập nhật lên bản Exercism mới

```powershell
git clone --depth 1 https://github.com/exercism/java.git $env:TEMP\exercism-java
node scripts/import-exercism.cjs $env:TEMP\exercism-java
```

Bản dịch được ghép theo tên bài (slug), nên bài cũ giữ nguyên bản dịch. Bài mới chưa có bản dịch sẽ hiện tiếng Anh. Sau
khi nhập, chạy `npm test`:

- test kiểm tra mọi bài đều có bản dịch, cùng số nhiệm vụ, khối code và đoạn `code` giữ nguyên;
- nếu máy có JDK 17+, test chạy lời giải mẫu của **từng bài**: lời giải phải qua hết test, còn file khởi đầu thì không.
  Với bài luyện, đặt `LQ_TEST_PRACTICE_ALL=1` để chạy cả 129 bài (mất vài phút).

Một số bài luyện bị bỏ qua khi nhập (danh sách `PRACTICE_SKIP` trong script, kèm lý do): bài tái cấu trúc mà code ban
đầu đã qua hết test, bài cần thư viện app không kèm theo, và bài có lời giải mẫu không chấm được trong giới hạn thời gian.

Nhớ cập nhật mã commit trong `THIRD_PARTY_NOTICES.md`.

## Dịch

- Giữ nguyên cấu trúc Markdown, đặc biệt tiêu đề nhiệm vụ dạng `## 1. ...` (app tách nhiệm vụ theo đó).
- Không sửa code: khối code, `code` trong dòng, tên lớp/phương thức, chuỗi, số giữ nguyên từng ký tự.
- Thuật ngữ: lần đầu ghi "tiếng Việt (English)", ví dụ "lớp (class)".

## Bài luyện thêm

Bài luyện (practice exercises của Exercism) nằm dưới bản đồ khái niệm, xếp từ dễ đến khó. Mỗi bài có **một mục tiêu**:
qua hết test (test của bài luyện không chia theo nhiệm vụ). Bài mở khi người học đã nắm các khái niệm nó cần (học xong
bài khái niệm, hoặc đánh dấu biết qua bài xếp lớp). Làm xong lần đầu được `10 + 5 × độ khó` XP lập trình.

## Xếp lớp

Câu hỏi xếp lớp được **tạo tự động** từ lời giải mẫu của Exercism: mỗi khái niệm lấy một phương thức 3–8 dòng (hoặc hai
phương thức ngắn liền nhau), xáo trộn các dòng để người học xếp lại. Thuật toán chọn câu hỏi dựa trên sơ đồ "học trước":
biết một khái niệm thì coi như biết các khái niệm nền của nó; chưa biết thì coi như chưa biết các khái niệm xây trên nó.

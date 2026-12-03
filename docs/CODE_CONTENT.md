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

## Luyện chứng chỉ OCP (1Z0-830)

Phần luyện chứng chỉ Java SE 21 Developer Professional (`/code/cert`) gồm 11 chủ đề theo đề cương của kỳ thi. Mỗi
chủ đề có một bài học tiếng Việt và một bộ câu hỏi trắc nghiệm, cộng với bài thi thử 50 câu trong 120 phút (đạt từ 68%,
như kỳ thi thật). Thông tin kỳ thi nằm trong `CERT_EXAM` (`src/modules/code/shared/cert.ts`), lấy từ trang chính thức
của Oracle.

- **Nội dung:** `src/modules/code/content/java-cert.json` (`areas[]`: bài học theo thứ tự `CERT_AREAS`;
  `questions[]`). Toàn bộ bài học và câu hỏi do B&T English tự viết. Không lấy từ tài liệu có bản quyền (bài hướng dẫn
  trên dev.java thuộc bản quyền Oracle, không được phân phối lại) và không dùng câu hỏi từ đề thi thật.
- **Số câu thi thử mỗi chủ đề:** `CERT_AREAS[].mock` (tổng 50). Mỗi chủ đề phải có ít nhất gấp đôi số câu đó (có test
  kiểm tra).
- **Đáp án luôn giữ ở main:** câu luyện tập chỉ lộ đáp án sau khi bấm Kiểm tra; bài thi thử chỉ lộ đáp án sau khi nộp
  bài.
- **Gia sư AI** (`code:certExplain`, prompt `code.certExplain`) chỉ trả lời cho câu đã được làm. Prompt có kèm đáp án
  đã kiểm chứng, và dặn AI không được cãi lại đáp án đó.
- **Telegram:** lệnh `/ocp [chủ đề]` (`src/modules/code/main/certTelegram.ts`) gửi câu một đáp án kèm nút chữ cái.
  Callback `ocp:a:<id>:<lựa chọn>:<chủ đề>` chấm bằng chính `CertService.check`, còn `ocp:n:<chủ đề>` lấy câu tiếp.
- **XP lập trình:**
  - đọc xong một bài: 20 XP (một lần);
  - lần đầu làm đúng một câu luyện tập: 2 XP;
  - thi thử: 1 XP cho mỗi câu đúng, đạt thì cộng thêm 30 XP.
    Kết quả lưu trong `lesson_attempts`, module `code-cert`, nên được đồng bộ. Ngày học vẫn tính vào chuỗi ngày chung.

### Kiểm tra đáp án bằng cách chạy thật

Mỗi câu hỏi dạng code (`kind: "code"`) được biên dịch và chạy trên JDK 21:

```powershell
node scripts/verify-java-cert.cjs
```

- Script dịch bằng `javac --release 21` và chạy hai lần với locale `en_US` và múi giờ UTC, để biết kết quả thật: in ra
  gì, lỗi biên dịch, ngoại lệ nào, hay chạy quá giờ.
- Lựa chọn được đánh dấu `compileError: true` hoặc `exception: "java.lang.X"` khi kết quả là lỗi biên dịch hay ngoại lệ.
- Các chỉ số trong `answers` phải khớp **đúng** những lựa chọn trùng với kết quả thật.
- Câu khái niệm (`kind: "concept"`) chỉ được kiểm tra hình thức.
- Tham số: `--only <id>` để kiểm tra một câu, `--java <đường dẫn java>` để chọn JDK.
- Bộ test chạy script này khi đặt `LQ_TEST_JAVA_CERT=1`.

Khi thêm hoặc sửa câu hỏi:

- giải thích bằng tiếng Việt, nói rõ vì sao từng lựa chọn sai là sai;
- không lặp lựa chọn;
- chạy lại script trước khi commit.

// Java chapter 1 – "Làm quen với Java": first programs, variables, operators, Scanner input and if/else (original content).
import type { CodeChapter } from '../types'

export const JAVA_CH1: CodeChapter = {
  id: 'java-1',
  track: 'java',
  order: 1,
  title: 'Làm quen với Java',
  titleEn: 'Getting started with Java',
  exam: 'Oracle Java Foundations (1Z0-811)',
  summary:
    'Viết chương trình Java đầu tiên, dùng biến, phép tính, nhập dữ liệu từ bàn phím và ra quyết định với if/else. Cuối chương bạn tự làm một máy tính tiền điện nhỏ.',
  lessons: [
    // ------------------------------------------------------------------ 1
    {
      id: 'java-1-01-hello',
      title: 'Java là gì? Chương trình đầu tiên',
      titleEn: 'What is Java? Your first program',
      summary: 'Java chạy ở đâu, bộ khung class + main, và lệnh in ra màn hình.',
      minutes: 6,
      objective:
        'Describe the features of Java; describe the components of a basic Java program; compile and execute a Java program',
      terms: [
        { en: 'source code', vi: 'mã nguồn', note: 'Chữ bạn viết trong file .java' },
        { en: 'compiler', vi: 'trình biên dịch', note: 'javac dịch mã nguồn thành bytecode' },
        { en: 'class', vi: 'lớp', note: 'Khối chứa code, ví dụ public class Main' },
        { en: 'method', vi: 'phương thức', note: 'Một khối lệnh có tên, ví dụ main' },
        { en: 'statement', vi: 'câu lệnh', note: 'Một lệnh, kết thúc bằng dấu ;' },
      ],
      steps: [
        {
          id: 'what-is-java',
          kind: 'explain',
          title: 'Java là gì?',
          body: '**Java** là một ngôn ngữ lập trình (programming language): cách bạn ra lệnh cho máy tính bằng chữ.\n\nJava có mặt khắp nơi: ứng dụng Android, hệ thống ngân hàng, cả game Minecraft.\n\n- Bạn viết **mã nguồn (source code)** trong file `.java`.\n- Máy ảo Java (**JVM**) chạy được trên Windows, macOS hay Linux: "viết một lần, chạy mọi nơi".',
        },
        {
          id: 'first-program',
          kind: 'explain',
          title: 'Chương trình đầu tiên',
          body: 'Mọi chương trình Java đều có "bộ khung" này:\n\n- `public class Main { ... }`: cái hộp lớn chứa code, gọi là **class**.\n- `public static void main(String[] args)`: cửa vào, Java bắt đầu chạy từ đây.\n- `System.out.println("...");`: in một dòng ra màn hình.\n\nMỗi câu lệnh kết thúc bằng dấu `;`. Bấm **Run** để thử nhé!',
          code: String.raw`public class Main {
    public static void main(String[] args) {
        System.out.println("Xin chao, Java!");
        System.out.println("Minh bat dau hoc lap trinh.");
    }
}`,
          runnable: true,
        },
        {
          id: 'p-hello',
          kind: 'predict',
          prompt: 'Chương trình này in ra gì?',
          code: String.raw`public class Main {
    public static void main(String[] args) {
        System.out.println("Chao buoi sang!");
        System.out.println("Hom nay hoc Java.");
    }
}`,
          options: [
            'Chao buoi sang!\nHom nay hoc Java.',
            'Chao buoi sang! Hom nay hoc Java.',
            '"Chao buoi sang!"\n"Hom nay hoc Java."',
            'Hom nay hoc Java.\nChao buoi sang!',
          ],
          answer: 0,
          explanation:
            'Mỗi lệnh `println` in nội dung rồi xuống dòng, nên có hai dòng. Dấu ngoặc kép chỉ đánh dấu chuỗi, không được in ra.',
        },
        {
          id: 'q-main',
          kind: 'quiz',
          prompt: 'Khi bạn chạy chương trình, Java bắt đầu thực hiện từ đâu?',
          options: [
            'Từ phương thức `main`',
            'Từ dòng `public class Main {`',
            'Từ lệnh `println` cuối cùng trong file',
            'Từ một phương thức tên `start`',
          ],
          answer: [0],
          explanation:
            '`public static void main(String[] args)` là điểm bắt đầu (entry point). JVM tìm đúng phương thức này để chạy đầu tiên.',
        },
        {
          id: 'o-hello',
          kind: 'order',
          prompt: 'Sắp xếp lại các dòng để có chương trình in ra `Hello`.',
          lines: [
            'public class Main {',
            '    public static void main(String[] args) {',
            '        System.out.println("Hello");',
            '    }',
            '}',
          ],
          explanation:
            'Class bọc ngoài cùng, `main` nằm trong class, lệnh in nằm trong `main`. Mỗi dấu `{` mở ra đều cần một dấu `}` đóng lại theo đúng thứ tự.',
        },
        {
          id: 'compile-run',
          kind: 'explain',
          title: 'Từ code đến kết quả',
          body: 'Máy tính không hiểu trực tiếp chữ bạn viết. Giống như dịch một cuốn sách, Java làm 2 bước:\n\n- **Biên dịch (compile)**: công cụ `javac` kiểm tra lỗi và dịch `Main.java` thành **bytecode** (`Main.class`).\n- **Chạy (run)**: lệnh `java` nhờ JVM thực hiện bytecode.\n\nJava phân biệt chữ hoa, chữ thường: `System` đúng, `system` là lỗi.',
        },
        {
          id: 'f-println',
          kind: 'fill',
          prompt: 'Điền vào chỗ trống để chương trình in ra `Chao ban!`.',
          code: String.raw`public class Main {
    public static void main(String[] args) {
        [[0]].out.[[1]]("Chao ban!");
    }
}`,
          blanks: [
            { answers: ['System'], options: ['System', 'system', 'SYSTEM'] },
            { answers: ['println'], options: ['println', 'printline', 'Println', 'write'] },
          ],
          explanation:
            'Tên đúng là `System.out.println`, viết hoa chữ S và viết thường phần còn lại. Sai một chữ hoa/thường là chương trình không biên dịch được.',
        },
        {
          id: 'q-compile',
          kind: 'quiz',
          prompt: 'Chọn **hai** câu đúng.',
          options: [
            '`javac` biên dịch file `.java` thành bytecode (file `.class`).',
            'JVM chạy bytecode, nên cùng một chương trình có thể chạy trên nhiều hệ điều hành.',
            'Java không phân biệt chữ hoa và chữ thường.',
            'Mỗi câu lệnh Java kết thúc bằng dấu hai chấm `:`.',
          ],
          answer: [0, 1],
          explanation:
            'Biên dịch tạo ra bytecode, JVM chạy bytecode trên mọi hệ điều hành. Java phân biệt hoa/thường, và câu lệnh kết thúc bằng `;` chứ không phải `:`.',
        },
        {
          id: 'p-order',
          kind: 'predict',
          prompt: 'Để ý thứ tự các lệnh. Kết quả là gì?',
          code: String.raw`public class Main {
    public static void main(String[] args) {
        System.out.println("1. Mo may");
        System.out.println("3. Viet code");
        System.out.println("2. Mo IDE");
    }
}`,
          options: [
            '1. Mo may\n3. Viet code\n2. Mo IDE',
            '1. Mo may\n2. Mo IDE\n3. Viet code',
            '3. Viet code\n2. Mo IDE\n1. Mo may',
          ],
          answer: 0,
          explanation:
            'Java chạy các lệnh từ trên xuống dưới, đúng thứ tự bạn viết. Nó không tự sắp xếp theo con số trong chuỗi.',
        },
      ],
    },
    // ------------------------------------------------------------------ 2
    {
      id: 'java-1-02-print',
      title: 'print, println và chuỗi ký tự',
      titleEn: 'print vs println, strings and comments',
      summary: 'In trên cùng một dòng, ký tự đặc biệt \\n \\t \\" và cách viết ghi chú trong code.',
      minutes: 6,
      objective: 'Use single-line and multi-line comments in Java programs; format Strings using escape sequences',
      terms: [
        { en: 'string literal', vi: 'chuỗi ký tự viết trực tiếp', note: 'Văn bản trong dấu ngoặc kép, ví dụ "Hello"' },
        { en: 'escape sequence', vi: 'ký tự thoát', note: '\\n, \\t, \\" ...' },
        { en: 'comment', vi: 'chú thích, ghi chú', note: 'Java bỏ qua khi chạy' },
        { en: 'output', vi: 'đầu ra, kết quả in ra' },
      ],
      steps: [
        {
          id: 'print-vs-println',
          kind: 'explain',
          title: 'print hay println?',
          body: 'Hãy tưởng tượng bạn đang gõ phím:\n\n- `System.out.print(...)`: gõ chữ, **không** nhấn Enter.\n- `System.out.println(...)`: gõ chữ rồi **nhấn Enter** (xuống dòng).\n\nVì vậy nhiều lệnh `print` liên tiếp sẽ nằm trên cùng một dòng.',
          code: String.raw`public class Main {
    public static void main(String[] args) {
        System.out.print("Ga ");
        System.out.print("con ");
        System.out.println("vit");
        System.out.println("Xong!");
    }
}`,
          runnable: true,
        },
        {
          id: 'p-print',
          kind: 'predict',
          prompt: 'Chương trình in ra gì?',
          code: String.raw`public class Main {
    public static void main(String[] args) {
        System.out.print("A");
        System.out.println("B");
        System.out.print("C");
    }
}`,
          options: ['AB\nC', 'A\nB\nC', 'ABC', 'A\nBC'],
          answer: 0,
          explanation:
            '`print("A")` không xuống dòng nên `B` in ngay sau `A`. `println("B")` xuống dòng sau khi in, vì vậy `C` nằm ở dòng thứ hai.',
        },
        {
          id: 'escape',
          kind: 'explain',
          title: 'Ký tự đặc biệt trong chuỗi',
          body: 'Trong dấu ngoặc kép, dấu gạch chéo ngược `\\` báo hiệu một **ký tự thoát (escape sequence)**:\n\n- `\\n`: xuống dòng\n- `\\t`: khoảng cách tab\n- `\\"`: in ra dấu ngoặc kép\n- `\\\\`: in ra dấu `\\`',
          code: String.raw`public class Main {
    public static void main(String[] args) {
        System.out.println("Dong 1\nDong 2");
        System.out.println("Ten:\tAn");
        System.out.println("Ban ay noi \"Hi\"");
    }
}`,
          runnable: true,
        },
        {
          id: 'f-escape',
          kind: 'fill',
          prompt: 'Điền để chương trình in ra đúng: `He said "OK"`',
          code: String.raw`public class Main {
    public static void main(String[] args) {
        System.out.println("He said [[0]]OK[[1]]");
    }
}`,
          blanks: [
            { answers: ['\\"'], options: ['\\"', '"', '/"', "\\'"] },
            { answers: ['\\"'], options: ['\\"', '"', '/"', "\\'"] },
          ],
          explanation:
            'Một dấu `"` đơn lẻ sẽ kết thúc chuỗi quá sớm và gây lỗi biên dịch. Viết `\\"` để Java hiểu đó là ký tự cần in ra.',
        },
        {
          id: 'p-escape',
          kind: 'predict',
          prompt: 'Kết quả là gì?',
          code: String.raw`public class Main {
    public static void main(String[] args) {
        System.out.println("Mot\nHai");
        System.out.print("Ba");
        System.out.println("Bon");
    }
}`,
          options: ['Mot\nHai\nBaBon', 'Mot\\nHai\nBaBon', 'Mot\nHai\nBa\nBon', 'MotHai\nBaBon'],
          answer: 0,
          explanation:
            '`\\n` không được in ra mà biến thành một lần xuống dòng. `print("Ba")` không xuống dòng nên `Bon` dính ngay sau `Ba`.',
        },
        {
          id: 'comments',
          kind: 'explain',
          title: 'Ghi chú (comment)',
          body: 'Comment giống tờ giấy nhớ dán trong sách: để **người** đọc, Java bỏ qua khi chạy.\n\n- `// ...`: ghi chú một dòng.\n- `/* ... */`: ghi chú nhiều dòng.\n\nDùng comment để giải thích ý tưởng, hoặc tạm "tắt" một dòng code.',
          code: String.raw`public class Main {
    public static void main(String[] args) {
        // Dòng này là ghi chú, không được in ra
        System.out.println("Comment khong duoc in ra");
        /* Ghi chú
           nhiều dòng */
        System.out.println("Chi code moi chay");
    }
}`,
          runnable: true,
        },
        {
          id: 'p-comment',
          kind: 'predict',
          prompt: 'Những dòng nào được in ra?',
          code: String.raw`public class Main {
    public static void main(String[] args) {
        System.out.println("A");
        // System.out.println("B");
        /* System.out.println("C"); */
        System.out.println("D");
    }
}`,
          options: ['A\nD', 'A\nB\nC\nD', 'A\nC\nD', 'D'],
          answer: 0,
          explanation: 'Lệnh in `B` và `C` đã nằm trong comment nên Java bỏ qua. Chỉ `A` và `D` được chạy.',
        },
        {
          id: 'o-card',
          kind: 'order',
          prompt: 'Sắp xếp các lệnh để in ra tấm thẻ này:\n\n- `== THE HOC SINH ==`\n- `Ten: Lan`\n- `Lop: 10A`',
          lines: [
            'System.out.println("== THE HOC SINH ==");',
            'System.out.print("Ten: ");',
            'System.out.println("Lan");',
            'System.out.print("Lop: ");',
            'System.out.println("10A");',
          ],
          explanation:
            'Mỗi dòng gồm một `print` (nhãn, chưa xuống dòng) rồi một `println` (giá trị, xuống dòng). Tiêu đề dùng `println` để dòng sau bắt đầu ở dòng mới.',
        },
        {
          id: 'q-escape',
          kind: 'quiz',
          prompt: 'Câu lệnh nào biên dịch được và in ra `She said "Hi"`?',
          options: [
            '`System.out.println("She said "Hi"");`',
            '`System.out.println("She said \\"Hi\\"");`',
            '`System.out.println(\'She said "Hi"\');`',
            '`System.out.println("She said /"Hi/"");`',
          ],
          answer: [1],
          explanation:
            'Chuỗi trong Java dùng dấu ngoặc kép, và dấu ngoặc kép bên trong phải viết là `\\"`. Dấu nháy đơn chỉ dành cho một ký tự (`char`), còn `/` không phải ký tự thoát.',
        },
      ],
    },
    // ------------------------------------------------------------------ 3
    {
      id: 'java-1-03-variables',
      title: 'Biến: chiếc hộp chứa dữ liệu',
      titleEn: 'Variables: int and double',
      summary: 'Khai báo biến, gán giá trị, in biến kèm chữ, và hằng số với final.',
      minutes: 7,
      objective: 'Declare and initialize variables including a variable using final',
      terms: [
        { en: 'variable', vi: 'biến', note: 'Một ô nhớ có tên' },
        { en: 'data type', vi: 'kiểu dữ liệu', note: 'int, double, ...' },
        { en: 'declare', vi: 'khai báo' },
        { en: 'assign', vi: 'gán (giá trị)' },
        { en: 'constant', vi: 'hằng số', note: 'Khai báo với final, không đổi được' },
      ],
      steps: [
        {
          id: 'box',
          kind: 'explain',
          title: 'Biến là một chiếc hộp có nhãn',
          body: '**Biến (variable)** giống chiếc hộp dán nhãn: nhãn là tên, bên trong là giá trị.\n\n- `int age = 16;`: hộp tên `age`, chứa **số nguyên** (`int`).\n- `double height = 1.65;`: hộp chứa **số thực** có phần thập phân (`double`).\n\nKiểu dữ liệu (data type) đứng trước tên, cho Java biết hộp chứa loại gì.',
          code: String.raw`public class Main {
    public static void main(String[] args) {
        int age = 16;
        double height = 1.65;
        System.out.println(age);
        System.out.println(height);
    }
}`,
          runnable: true,
        },
        {
          id: 'p-reassign',
          kind: 'predict',
          prompt: 'Giá trị trong hộp có thể thay. Chương trình in ra gì?',
          code: String.raw`public class Main {
    public static void main(String[] args) {
        int score = 5;
        score = 8;
        System.out.println(score);
    }
}`,
          options: ['8', '5', '5\n8', '13'],
          answer: 0,
          explanation: 'Lệnh `score = 8;` thay giá trị cũ bằng giá trị mới, không cộng dồn. Khi in, hộp chỉ còn số 8.',
        },
        {
          id: 'print-with-text',
          kind: 'explain',
          title: 'In biến kèm chữ, và hằng số',
          body: 'Dùng dấu `+` để ghép chữ với biến: `"Tuoi: " + age` cho ra `Tuoi: 16`.\n\nThêm `final` phía trước để biến thành **hằng số (constant)**: gán một lần, không bao giờ đổi được. Như số ngày trong tuần, luôn là 7.',
          code: String.raw`public class Main {
    public static void main(String[] args) {
        int age = 16;
        final int DAYS_IN_WEEK = 7;
        System.out.println("Tuoi: " + age);
        System.out.println("Mot tuan co " + DAYS_IN_WEEK + " ngay");
    }
}`,
          runnable: true,
        },
        {
          id: 'f-declare',
          kind: 'fill',
          prompt: 'Chọn kiểu dữ liệu phù hợp cho từng biến.',
          code: String.raw`public class Main {
    public static void main(String[] args) {
        [[0]] apples = 12;
        [[1]] price = 2.5;
        System.out.println("Tao: " + apples);
        System.out.println("Gia: " + price);
    }
}`,
          blanks: [
            { answers: ['int'], options: ['int', 'double', 'Int', 'number'] },
            { answers: ['double'], options: ['double', 'int', 'Double', 'float64'] },
          ],
          explanation:
            '12 là số nguyên nên dùng `int`. 2.5 có phần thập phân nên phải dùng `double`; gán 2.5 vào `int` sẽ lỗi biên dịch.',
        },
        {
          id: 'p-concat',
          kind: 'predict',
          prompt: 'Chú ý dấu ngoặc kép. Kết quả là gì?',
          code: String.raw`public class Main {
    public static void main(String[] args) {
        int a = 3;
        System.out.println("a = " + a);
        System.out.println("a");
    }
}`,
          options: ['a = 3\na', 'a = 3\n3', '3 = 3\na', 'a = a\na'],
          answer: 0,
          explanation:
            'Phần trong ngoặc kép được in nguyên văn. Chỉ tên biến `a` đứng ngoài ngoặc kép mới được thay bằng giá trị 3.',
        },
        {
          id: 'fix-decl',
          kind: 'fix',
          prompt: 'Chương trình này có **2 lỗi** nên không biên dịch được. Sửa để nó in ra số táo và giá.',
          code: String.raw`public class Main {
    public static void main(String[] args) {
        int apples = 7
        int price = 4.5;
        System.out.println("So tao: " + apples);
        System.out.println("Gia: " + price);
    }
}`,
          expectedOutput: 'So tao: 7\nGia: 4.5',
          hint: 'Nhìn cuối dòng khai báo `apples`. Rồi tự hỏi: 4.5 có phải số nguyên không?',
          solution: String.raw`public class Main {
    public static void main(String[] args) {
        int apples = 7;
        double price = 4.5;
        System.out.println("So tao: " + apples);
        System.out.println("Gia: " + price);
    }
}`,
          explanation:
            'Mỗi câu lệnh cần dấu `;` ở cuối. Số 4.5 có phần thập phân nên biến phải có kiểu `double` chứ không phải `int`.',
        },
        {
          id: 'q-final',
          kind: 'quiz',
          prompt: 'Kết quả là gì?',
          code: String.raw`public class Main {
    public static void main(String[] args) {
        final int MAX = 10;
        MAX = 20;
        System.out.println(MAX);
    }
}`,
          options: ['10', '20', 'Compilation fails', 'Chương trình chạy nhưng báo lỗi khi đến dòng `MAX = 20;`'],
          answer: [2],
          explanation:
            '`MAX` là hằng số (`final`) nên không được gán lại. Java phát hiện lỗi ngay lúc biên dịch, chương trình không chạy được.',
        },
        {
          id: 'w-profile',
          kind: 'write',
          prompt:
            'Đến lượt bạn! Khai báo biến `age` kiểu `int` bằng **15** và biến `weight` kiểu `double` bằng **50.5**, rồi in ra hai dòng:\n\n- `Tuoi: 15`\n- `Can nang: 50.5`',
          starter: String.raw`public class Main {
    public static void main(String[] args) {
        // TODO: khai báo age và weight, rồi in ra hai dòng
    }
}`,
          tests: [{ output: 'Tuoi: 15\nCan nang: 50.5' }],
          hints: [
            'Cần 2 câu khai báo biến và 2 lệnh `System.out.println`.',
            'Khai báo: `int age = 15;` và `double weight = 50.5;`',
            'In: `System.out.println("Tuoi: " + age);` rồi làm tương tự cho `weight`.',
          ],
          solution: String.raw`public class Main {
    public static void main(String[] args) {
        int age = 15;
        double weight = 50.5;
        System.out.println("Tuoi: " + age);
        System.out.println("Can nang: " + weight);
    }
}`,
          explanation: 'Mỗi biến có kiểu phù hợp với giá trị của nó, rồi dấu `+` ghép nhãn chữ với giá trị khi in.',
        },
      ],
    },
    // ------------------------------------------------------------------ 4
    {
      id: 'java-1-04-operators',
      title: 'Toán tử số học',
      titleEn: 'Arithmetic operators',
      summary: 'Cộng, trừ, nhân, chia, chia lấy dư, thứ tự ưu tiên và các phép viết tắt +=, ++.',
      minutes: 7,
      objective:
        'Use basic arithmetic operators including +, -, *, /, and %; use the increment and decrement operators; use arithmetic assignment operators; describe operator precedence and the use of parentheses',
      terms: [
        { en: 'operator', vi: 'toán tử', note: '+ - * / % ...' },
        { en: 'operand', vi: 'toán hạng', note: 'Giá trị mà toán tử tác động lên' },
        { en: 'remainder', vi: 'số dư', note: 'Kết quả của phép %' },
        { en: 'precedence', vi: 'thứ tự ưu tiên' },
        { en: 'increment', vi: 'tăng thêm (thường là 1)', note: 'x++' },
      ],
      steps: [
        {
          id: 'ops',
          kind: 'explain',
          title: 'Năm phép tính cơ bản',
          body: 'Java có `+`, `-`, `*` (nhân), `/` (chia) và `%` (chia lấy dư).\n\nChia 7 cái kẹo cho 2 bạn: mỗi bạn 3 cái, dư 1. Đó chính là `7 / 2` ra `3` và `7 % 2` ra `1`.\n\n**Chú ý:** `int` chia `int` thì bỏ phần lẻ. Muốn có 3.5, cần ít nhất một số thực: `7.0 / 2`.',
          code: String.raw`public class Main {
    public static void main(String[] args) {
        System.out.println(7 + 2);
        System.out.println(7 - 2);
        System.out.println(7 * 2);
        System.out.println(7 / 2);
        System.out.println(7 % 2);
        System.out.println(7.0 / 2);
    }
}`,
          runnable: true,
        },
        {
          id: 'p-div',
          kind: 'predict',
          prompt: 'Cả hai biến đều là `int`. Kết quả là gì?',
          code: String.raw`public class Main {
    public static void main(String[] args) {
        int a = 17;
        int b = 5;
        System.out.println(a / b);
        System.out.println(a % b);
    }
}`,
          options: ['3\n2', '3.4\n2', '3\n3.4', '2\n3'],
          answer: 0,
          explanation:
            '17 chia 5 được 3, dư 2. Vì `a` và `b` đều là `int` nên `a / b` bỏ phần lẻ, ra 3 chứ không phải 3.4.',
        },
        {
          id: 'p-precedence',
          kind: 'predict',
          prompt: 'Nhân chia trước, cộng trừ sau, giống môn Toán. Kết quả là gì?',
          code: String.raw`public class Main {
    public static void main(String[] args) {
        System.out.println(2 + 3 * 4);
        System.out.println((2 + 3) * 4);
    }
}`,
          options: ['14\n20', '20\n20', '14\n14', '20\n14'],
          answer: 0,
          explanation:
            'Dòng đầu: `3 * 4 = 12` làm trước, cộng 2 được 14. Dòng hai: dấu ngoặc buộc `2 + 3` làm trước, rồi nhân 4 được 20.',
        },
        {
          id: 'shortcut',
          kind: 'explain',
          title: 'Viết tắt cho nhanh',
          body: 'Như người bấm máy đếm khách ở cửa:\n\n- `x++`: tăng 1 (giống `x = x + 1`)\n- `x--`: giảm 1\n- `x += 5`: cộng thêm 5 (giống `x = x + 5`)\n- Tương tự có `-=`, `*=`, `/=`',
          code: String.raw`public class Main {
    public static void main(String[] args) {
        int visitors = 0;
        visitors++;
        visitors++;
        visitors += 10;
        visitors--;
        System.out.println("Khach: " + visitors);
    }
}`,
          runnable: true,
        },
        {
          id: 'p-inc',
          kind: 'predict',
          prompt: 'Theo dõi giá trị của `n` qua từng dòng. Cuối cùng in ra gì?',
          code: String.raw`public class Main {
    public static void main(String[] args) {
        int n = 10;
        n += 3;
        n++;
        n *= 2;
        System.out.println(n);
    }
}`,
          options: ['28', '26', '27', '14'],
          answer: 0,
          explanation: '`n` đi qua các giá trị 10 → 13 → 14 → 28. `n *= 2` nghĩa là `n = n * 2`.',
        },
        {
          id: 'f-avg',
          kind: 'fill',
          prompt: 'Điền để chương trình tính **điểm trung bình có phần thập phân** và **số dư** khi chia 25 cho 3.',
          code: String.raw`public class Main {
    public static void main(String[] args) {
        int total = 7 + 8 + 10;
        double avg = total / [[0]];
        int left = total [[1]] 3;
        System.out.println(avg);
        System.out.println(left);
    }
}`,
          blanks: [
            { answers: ['3.0'], options: ['3', '3.0', '"3"'] },
            { answers: ['%'], options: ['%', '/', '*'] },
          ],
          explanation:
            'Nếu viết `total / 3` thì cả hai là `int`, kết quả bị cắt còn 8 rồi mới thành 8.0. Chia cho `3.0` mới giữ phần thập phân. Phép `%` cho số dư: 25 chia 3 dư 1.',
        },
        {
          id: 'fix-bill',
          kind: 'fix',
          prompt: '4 bạn đi ăn, hóa đơn 250 nghìn. Chương trình lại in `Moi nguoi: 62.0` thay vì `62.5`. Hãy sửa lỗi.',
          code: String.raw`public class Main {
    public static void main(String[] args) {
        int bill = 250;
        int people = 4;
        double each = bill / people;
        System.out.println("Moi nguoi: " + each);
    }
}`,
          expectedOutput: 'Moi nguoi: 62.5',
          hint: 'Phép chia đang là `int / int`. Đổi kiểu của một trong hai biến thành `double` thử xem.',
          solution: String.raw`public class Main {
    public static void main(String[] args) {
        double bill = 250;
        int people = 4;
        double each = bill / people;
        System.out.println("Moi nguoi: " + each);
    }
}`,
          explanation:
            'Kết quả của `int / int` bị cắt phần lẻ **trước khi** gán vào biến `double`. Khi `bill` là `double`, phép chia trở thành chia số thực và cho 62.5.',
        },
        {
          id: 'q-ops',
          kind: 'quiz',
          prompt: 'Kết quả là gì?',
          code: String.raw`public class Main {
    public static void main(String[] args) {
        int a = 10;
        int b = 3;
        System.out.println(a % b + a / b);
    }
}`,
          options: ['4', '4.33', '13', 'Compilation fails'],
          answer: [0],
          explanation: '`%` và `/` được tính trước `+`: `10 % 3 = 1`, `10 / 3 = 3` (chia nguyên). Tổng là 1 + 3 = 4.',
        },
        {
          id: 'w-seconds',
          kind: 'write',
          prompt:
            'Đổi **200 giây** ra phút và giây. Chương trình cần in đúng: `3 phut 20 giay`\n\nGợi ý: một phút có 60 giây.',
          starter: String.raw`public class Main {
    public static void main(String[] args) {
        int total = 200;
        // TODO: tính số phút và số giây còn lại, rồi in ra
    }
}`,
          tests: [{ output: '3 phut 20 giay' }],
          hints: [
            'Số phút là phần nguyên khi chia cho 60, số giây là phần dư.',
            'Dùng `total / 60` cho phút và `total % 60` cho giây.',
            '`System.out.println(minutes + " phut " + seconds + " giay");`',
          ],
          solution: String.raw`public class Main {
    public static void main(String[] args) {
        int total = 200;
        int minutes = total / 60;
        int seconds = total % 60;
        System.out.println(minutes + " phut " + seconds + " giay");
    }
}`,
          explanation: 'Chia nguyên `/` và chia lấy dư `%` luôn đi cùng nhau khi đổi đơn vị: 200 = 3 × 60 + 20.',
        },
      ],
    },
    // ------------------------------------------------------------------ 5
    {
      id: 'java-1-05-types',
      title: 'boolean, char, String và ép kiểu',
      titleEn: 'More data types and casting',
      summary: 'Đúng/sai, một ký tự, chuỗi chữ, nối chuỗi bằng + và chuyển đổi giữa int và double.',
      minutes: 7,
      objective:
        'Declare and initialize a String variable; cast a value from one data type to another including automatic and manual promotion',
      terms: [
        { en: 'boolean', vi: 'kiểu đúng/sai', note: 'Chỉ có true hoặc false' },
        { en: 'character', vi: 'ký tự', note: "Kiểu char, viết trong nháy đơn: 'A'" },
        { en: 'concatenation', vi: 'phép nối chuỗi' },
        { en: 'casting', vi: 'ép kiểu', note: '(int) 9.99' },
        { en: 'primitive type', vi: 'kiểu dữ liệu cơ bản', note: 'int, double, boolean, char, ...' },
      ],
      steps: [
        {
          id: 'more-types',
          kind: 'explain',
          title: 'Thêm ba kiểu dữ liệu',
          body: '- `boolean`: như công tắc đèn, chỉ `true` (bật) hoặc `false` (tắt).\n- `char`: **một** ký tự, viết trong dấu nháy đơn: `\'A\'`.\n- `String`: một chuỗi chữ, viết trong dấu ngoặc kép: `"Ha Noi"`. Chữ `S` viết hoa nhé!',
          code: String.raw`public class Main {
    public static void main(String[] args) {
        boolean isOpen = true;
        char grade = 'A';
        String city = "Ha Noi";
        System.out.println(isOpen);
        System.out.println(grade);
        System.out.println(city);
    }
}`,
          runnable: true,
        },
        {
          id: 'q-literals',
          kind: 'quiz',
          prompt: 'Chọn **hai** khai báo biên dịch được.',
          options: [
            "`char c = 'A';`",
            "`String s = 'Hello';`",
            '`boolean ok = "true";`',
            '`String s = "A";`',
            '`char c = "A";`',
          ],
          answer: [0, 3],
          explanation:
            '`char` dùng nháy đơn, `String` dùng ngoặc kép, kể cả khi chuỗi chỉ có một chữ. `"true"` là chuỗi, không phải giá trị `boolean`.',
        },
        {
          id: 'concat',
          kind: 'explain',
          title: 'Dấu + với chuỗi',
          body: 'Khi một bên của `+` là `String`, dấu `+` sẽ **nối chuỗi** thay vì cộng số.\n\nJava tính từ trái sang phải:\n\n- `"Tong: " + 2 + 3` → `Tong: 23` (nối từng số)\n- `"Tong: " + (2 + 3)` → `Tong: 5` (ngoặc tính trước)\n- `2 + 3 + " diem"` → `5 diem` (cộng số trước, gặp chuỗi mới nối)',
          code: String.raw`public class Main {
    public static void main(String[] args) {
        System.out.println("Tong: " + 2 + 3);
        System.out.println("Tong: " + (2 + 3));
        System.out.println(2 + 3 + " diem");
    }
}`,
          runnable: true,
        },
        {
          id: 'p-concat-order',
          kind: 'predict',
          prompt: 'Đọc từ trái sang phải thật chậm. Kết quả là gì?',
          code: String.raw`public class Main {
    public static void main(String[] args) {
        System.out.println(1 + 2 + "3" + 4 + 5);
    }
}`,
          options: ['3345', '15', '12345', '339'],
          answer: 0,
          explanation:
            '`1 + 2` là hai số nên ra 3. Gặp chuỗi `"3"` thì thành `"33"`, từ đó mọi `+` đều là nối chuỗi: `"334"`, rồi `"3345"`.',
        },
        {
          id: 'casting',
          kind: 'explain',
          title: 'Ép kiểu (casting)',
          body: 'Đổ nước từ cốc nhỏ sang cốc to thì không đổ ra ngoài: `int` sang `double` là **tự động**.\n\nNgược lại, từ cốc to sang cốc nhỏ phải tự làm, và có thể mất nước: viết `(int)` để ép `double` thành `int`. Phần thập phân bị **cắt bỏ**, không làm tròn.',
          code: String.raw`public class Main {
    public static void main(String[] args) {
        int apples = 9;
        double d = apples;     // tự động: int -> double
        int cut = (int) 9.99;  // ép kiểu: cắt phần lẻ
        System.out.println(d);
        System.out.println(cut);
    }
}`,
          runnable: true,
        },
        {
          id: 'p-cast',
          kind: 'predict',
          prompt: 'Kết quả là gì?',
          code: String.raw`public class Main {
    public static void main(String[] args) {
        double price = 7.8;
        int whole = (int) price;
        System.out.println(whole);
        System.out.println((double) 7 / 2);
    }
}`,
          options: ['7\n3.5', '8\n3.5', '7\n3.0', '7.8\n3'],
          answer: 0,
          explanation:
            '`(int) 7.8` cắt phần lẻ thành 7 (không làm tròn lên 8). `(double) 7` thành 7.0 trước khi chia, nên phép chia giữ phần thập phân: 3.5.',
        },
        {
          id: 'fix-types',
          kind: 'fix',
          prompt: 'Có **2 lỗi** khiến chương trình không biên dịch được. Tìm và sửa nhé.',
          code: String.raw`public class Main {
    public static void main(String[] args) {
        String name = 'Minh';
        int age = 15
        boolean isStudent = true;
        System.out.println("Ten: " + name);
        System.out.println("Tuoi: " + age);
        System.out.println("Hoc sinh: " + isStudent);
    }
}`,
          expectedOutput: 'Ten: Minh\nTuoi: 15\nHoc sinh: true',
          hint: 'Một chuỗi nhiều chữ dùng loại dấu nháy nào? Và cuối mỗi câu lệnh cần gì?',
          solution: String.raw`public class Main {
    public static void main(String[] args) {
        String name = "Minh";
        int age = 15;
        boolean isStudent = true;
        System.out.println("Ten: " + name);
        System.out.println("Tuoi: " + age);
        System.out.println("Hoc sinh: " + isStudent);
    }
}`,
          explanation:
            'Nháy đơn chỉ chứa được một ký tự (`char`), chuỗi phải dùng ngoặc kép. Dòng khai báo `age` thiếu dấu `;`.',
        },
        {
          id: 'f-cast',
          kind: 'fill',
          prompt: 'Điền để chương trình in ra `8 A`.',
          code: String.raw`public class Main {
    public static void main(String[] args) {
        double avg = 8.75;
        int whole = [[0]] avg;
        char grade = [[1]];
        System.out.println(whole + " " + grade);
    }
}`,
          blanks: [
            { answers: ['(int)'], options: ['(int)', '(double)', 'int', '(round)'] },
            { answers: ["'A'"], options: ["'A'", '"A"', 'A'] },
          ],
          explanation:
            "Gán `double` vào `int` phải ép kiểu bằng `(int)`, và 8.75 bị cắt thành 8. Một `char` viết trong nháy đơn: `'A'`.",
        },
        {
          id: 'q-cast',
          kind: 'quiz',
          prompt: 'Kết quả là gì?',
          code: String.raw`public class Main {
    public static void main(String[] args) {
        int a = 7;
        int b = 2;
        double r = a / b;
        System.out.println(r);
    }
}`,
          options: ['3.5', '3.0', '3', 'Compilation fails'],
          answer: [1],
          explanation:
            '`a / b` là chia nguyên nên ra 3, sau đó 3 mới được tự động đổi sang `double` thành 3.0. Biến `r` có kiểu `double` nên in ra có `.0`.',
        },
      ],
    },
    // ------------------------------------------------------------------ 6
    {
      id: 'java-1-06-scanner',
      title: 'Nhập dữ liệu với Scanner',
      titleEn: 'Reading keyboard input with Scanner',
      summary: 'Cho chương trình "lắng nghe" bàn phím: import, tạo Scanner, đọc số và chữ.',
      minutes: 8,
      objective:
        'Import other Java packages to make them accessible in your code; read input from the keyboard using the Scanner class',
      terms: [
        { en: 'input', vi: 'dữ liệu đầu vào' },
        { en: 'import', vi: 'nhập (thư viện) vào chương trình' },
        { en: 'package', vi: 'gói (nhóm các class)', note: 'Scanner nằm trong gói java.util' },
        { en: 'keyboard', vi: 'bàn phím' },
      ],
      steps: [
        {
          id: 'scanner-intro',
          kind: 'explain',
          title: 'Scanner: người ghi chép bàn phím',
          body: 'Đến giờ chương trình chỉ "nói". **Scanner** giúp nó "nghe" những gì bạn gõ. 3 bước:\n\n- `import java.util.Scanner;` ở đầu file: mượn Scanner từ gói `java.util`.\n- `Scanner sc = new Scanner(System.in);`: tạo người ghi chép.\n- `int n = sc.nextInt();`: đợi bạn gõ một số nguyên rồi Enter.',
          code: String.raw`import java.util.Scanner;

public class Main {
    public static void main(String[] args) {
        Scanner sc = new Scanner(System.in);
        System.out.print("Nhap tuoi: ");
        int age = sc.nextInt();
        System.out.println("Nam sau ban " + (age + 1) + " tuoi");
    }
}`,
        },
        {
          id: 'o-scanner',
          kind: 'order',
          prompt: 'Sắp xếp các lệnh trong `main` để đọc tuổi rồi in ra tuổi của năm sau.',
          lines: [
            'Scanner sc = new Scanner(System.in);',
            'int age = sc.nextInt();',
            'int next = age + 1;',
            'System.out.println("Nam sau: " + next);',
          ],
          explanation:
            'Phải tạo Scanner trước khi đọc, đọc xong mới tính được, tính xong mới in. Một biến phải có giá trị trước khi được dùng.',
        },
        {
          id: 'p-scanner',
          kind: 'predict',
          prompt: 'Người dùng gõ `7` rồi nhấn Enter. Chương trình in ra gì?',
          code: String.raw`import java.util.Scanner;

public class Main {
    public static void main(String[] args) {
        Scanner sc = new Scanner(System.in);
        int n = sc.nextInt();
        System.out.println(n * n);
    }
}`,
          options: ['49', '14', '77', 'n * n'],
          answer: 0,
          stdin: '7',
          explanation:
            '`nextInt()` đọc số 7 và lưu vào `n`. `n * n` là phép nhân 7 × 7 = 49; vì không nằm trong ngoặc kép nên nó được tính chứ không in nguyên văn.',
        },
        {
          id: 'next-methods',
          kind: 'explain',
          title: 'Đọc số, đọc chữ',
          body: '- `sc.nextInt()`: đọc một số nguyên.\n- `sc.nextDouble()`: đọc một số thực.\n- `sc.nextLine()`: đọc **cả dòng** chữ, kể cả dấu cách (ví dụ họ tên).\n\n**Mẹo:** nếu đọc chữ sau khi đã đọc số, hãy đọc dòng chữ **trước**, để tránh `nextLine()` nhận nhầm phần Enter còn sót lại.',
          code: String.raw`import java.util.Scanner;

public class Main {
    public static void main(String[] args) {
        Scanner sc = new Scanner(System.in);
        String name = sc.nextLine();
        double height = sc.nextDouble();
        System.out.println(name + " cao " + height + " m");
    }
}`,
        },
        {
          id: 'f-next',
          kind: 'fill',
          prompt: 'Người dùng gõ một họ tên (có dấu cách) rồi một chiều cao như `1.6`. Điền phương thức đọc phù hợp.',
          code: String.raw`import java.util.Scanner;

public class Main {
    public static void main(String[] args) {
        Scanner sc = new Scanner(System.in);
        String name = sc.[[0]]();
        double height = sc.[[1]]();
        System.out.println(name + ": " + height);
    }
}`,
          blanks: [
            { answers: ['nextLine'], options: ['nextLine', 'nextInt', 'nextString', 'readLine'] },
            { answers: ['nextDouble'], options: ['nextDouble', 'nextInt', 'nextLine', 'nextReal'] },
          ],
          explanation:
            '`nextLine()` đọc cả dòng nên giữ được họ tên có dấu cách. Chiều cao có phần thập phân nên dùng `nextDouble()`.',
        },
        {
          id: 'fix-scanner',
          kind: 'fix',
          prompt:
            'Chương trình đọc giá một món và số lượng, rồi in tổng tiền. Nó có **2 lỗi** biên dịch. Với đầu vào `25000` và `3`, kết quả phải là `Tong: 75000.0`.',
          code: String.raw`public class Main {
    public static void main(String[] args) {
        Scanner sc = new Scanner(System.in);
        int price = sc.nextDouble();
        int qty = sc.nextInt();
        System.out.println("Tong: " + price * qty);
    }
}`,
          stdin: '25000\n3\n',
          expectedOutput: 'Tong: 75000.0',
          hint: 'Java chưa biết `Scanner` ở đâu ra: cần một dòng ở đầu file. Còn `nextDouble()` trả về kiểu gì?',
          solution: String.raw`import java.util.Scanner;

public class Main {
    public static void main(String[] args) {
        Scanner sc = new Scanner(System.in);
        double price = sc.nextDouble();
        int qty = sc.nextInt();
        System.out.println("Tong: " + price * qty);
    }
}`,
          explanation:
            'Thiếu `import java.util.Scanner;` thì Java báo "cannot find symbol". `nextDouble()` trả về `double` nên không gán thẳng vào `int` được.',
        },
        {
          id: 'q-scanner',
          kind: 'quiz',
          prompt: 'Chọn **hai** câu đúng về Scanner.',
          options: [
            'Cần `import java.util.Scanner;` trước khi dùng Scanner.',
            '`nextInt()` đọc một số nguyên mà người dùng gõ vào.',
            '`nextLine()` chỉ đọc được một từ, dừng lại ở dấu cách.',
            'Scanner nằm trong gói `java.lang` nên không cần import.',
          ],
          answer: [0, 1],
          explanation:
            'Scanner thuộc gói `java.util`, không phải `java.lang`, nên phải import. `nextLine()` đọc cả dòng, kể cả dấu cách.',
        },
        {
          id: 'w-double-it',
          kind: 'write',
          prompt:
            'Đọc một số nguyên từ bàn phím, rồi in ra hai dòng: gấp đôi của nó và bình phương của nó.\n\nVí dụ nhập `6` thì in:\n\n- `Gap doi: 12`\n- `Binh phuong: 36`',
          starter: String.raw`import java.util.Scanner;

public class Main {
    public static void main(String[] args) {
        Scanner sc = new Scanner(System.in);
        // TODO: đọc một số nguyên, in gấp đôi và bình phương
    }
}`,
          tests: [
            { stdin: '6\n', output: 'Gap doi: 12\nBinh phuong: 36' },
            { stdin: '0\n', output: 'Gap doi: 0\nBinh phuong: 0' },
            { stdin: '-3\n', output: 'Gap doi: -6\nBinh phuong: 9', hidden: true },
          ],
          hints: [
            'Đọc số bằng `int n = sc.nextInt();`',
            'Gấp đôi là `n * 2`, bình phương là `n * n`.',
            '`System.out.println("Gap doi: " + (n * 2));`',
          ],
          solution: String.raw`import java.util.Scanner;

public class Main {
    public static void main(String[] args) {
        Scanner sc = new Scanner(System.in);
        int n = sc.nextInt();
        System.out.println("Gap doi: " + (n * 2));
        System.out.println("Binh phuong: " + (n * n));
    }
}`,
          explanation:
            'Đặt phép tính trong ngoặc để chắc chắn nó được tính trước khi nối vào chuỗi. Số âm nhân số âm ra số dương nên -3 bình phương là 9.',
        },
        {
          id: 'w-greet',
          kind: 'write',
          prompt:
            'Đọc **tên** (một dòng) rồi **năm sinh** (số nguyên). Giả sử năm nay là 2026, in ra lời chào và tuổi.\n\nVí dụ nhập `Lan` và `2011` thì in:\n\n- `Xin chao, Lan!`\n- `Nam 2026 ban 15 tuoi.`',
          starter: String.raw`import java.util.Scanner;

public class Main {
    public static void main(String[] args) {
        Scanner sc = new Scanner(System.in);
        // TODO: đọc tên, đọc năm sinh, tính tuổi và in ra 2 dòng
    }
}`,
          tests: [
            { stdin: 'Lan\n2011\n', output: 'Xin chao, Lan!\nNam 2026 ban 15 tuoi.' },
            { stdin: 'Minh Anh\n2010\n', output: 'Xin chao, Minh Anh!\nNam 2026 ban 16 tuoi.' },
            { stdin: 'Bao\n2026\n', output: 'Xin chao, Bao!\nNam 2026 ban 0 tuoi.', hidden: true },
          ],
          hints: [
            'Đọc tên bằng `sc.nextLine()` trước, rồi đọc năm sinh bằng `sc.nextInt()`.',
            'Tuổi là `2026 - year`.',
            '`System.out.println("Xin chao, " + name + "!");` và `System.out.println("Nam 2026 ban " + age + " tuoi.");`',
          ],
          solution: String.raw`import java.util.Scanner;

public class Main {
    public static void main(String[] args) {
        Scanner sc = new Scanner(System.in);
        String name = sc.nextLine();
        int year = sc.nextInt();
        int age = 2026 - year;
        System.out.println("Xin chao, " + name + "!");
        System.out.println("Nam 2026 ban " + age + " tuoi.");
    }
}`,
          explanation:
            'Dùng `nextLine()` cho tên để giữ được tên có dấu cách như "Minh Anh". Đọc tên trước số giúp tránh lỗi `nextLine()` nhận dòng trống.',
        },
      ],
    },
    // ------------------------------------------------------------------ 7
    {
      id: 'java-1-07-if',
      title: 'Ra quyết định với if / else',
      titleEn: 'Decision statements: if / else',
      summary: 'Toán tử so sánh, if / else if / else, và kết hợp điều kiện với && || !.',
      minutes: 8,
      objective:
        'Use the decision making statements (if-then and if-then-else); use relational operators including ==, !=, >, >=, <, and <=; use conditional operators including && and ||',
      terms: [
        { en: 'condition', vi: 'điều kiện' },
        { en: 'relational operator', vi: 'toán tử so sánh', note: '== != > >= < <=' },
        { en: 'logical operator', vi: 'toán tử logic', note: '&& (và), || (hoặc), ! (phủ định)' },
        { en: 'branch', vi: 'nhánh (rẽ nhánh)' },
      ],
      steps: [
        {
          id: 'if-intro',
          kind: 'explain',
          title: 'if: ngã rẽ của chương trình',
          body: '`if` giống ngã ba đường: điều kiện **đúng** thì đi nhánh `if`, **sai** thì đi nhánh `else`.\n\nSo sánh bằng `==`, `!=`, `>`, `<`, `>=`, `<=`. Kết quả luôn là `true` hoặc `false`.\n\n**Nhớ:** `=` là gán giá trị, `==` mới là so sánh.',
          code: String.raw`public class Main {
    public static void main(String[] args) {
        int temp = 32;
        if (temp > 30) {
            System.out.println("Nong qua, bat quat thoi!");
        } else {
            System.out.println("Troi de chiu.");
        }
    }
}`,
          runnable: true,
        },
        {
          id: 'p-if',
          kind: 'predict',
          prompt: 'Với `else if`, Java kiểm tra từ trên xuống và chỉ chạy **một** nhánh. Kết quả là gì?',
          code: String.raw`public class Main {
    public static void main(String[] args) {
        int score = 7;
        if (score >= 8) {
            System.out.println("Gioi");
        } else if (score >= 5) {
            System.out.println("Kha");
        } else {
            System.out.println("Yeu");
        }
        System.out.println("Xong");
    }
}`,
          options: ['Kha\nXong', 'Gioi\nKha\nXong', 'Kha\nYeu\nXong', 'Kha'],
          answer: 0,
          explanation:
            '7 không >= 8 nên bỏ qua "Gioi"; 7 >= 5 đúng nên in "Kha" và bỏ qua phần còn lại. Lệnh in "Xong" nằm ngoài if nên luôn chạy.',
        },
        {
          id: 'logic',
          kind: 'explain',
          title: 'Kết hợp điều kiện: && || !',
          body: 'Vào rạp phim cần **đủ tuổi VÀ có vé**:\n\n- `a && b` (và): đúng khi **cả hai** đều đúng.\n- `a || b` (hoặc): đúng khi **ít nhất một** cái đúng.\n- `!a` (không): đảo ngược, `true` thành `false`.',
          code: String.raw`public class Main {
    public static void main(String[] args) {
        int age = 16;
        boolean hasTicket = true;
        if (age >= 13 && hasTicket) {
            System.out.println("Moi ban vao rap!");
        }
        if (age < 13 || !hasTicket) {
            System.out.println("Xin loi, chua vao duoc.");
        }
    }
}`,
          runnable: true,
        },
        {
          id: 'p-logic',
          kind: 'predict',
          prompt: 'Biểu thức điều kiện cũng in ra được. Kết quả là gì?',
          code: String.raw`public class Main {
    public static void main(String[] args) {
        int x = 5;
        System.out.println(x > 3 && x < 10);
        System.out.println(x < 3 || x == 5);
        System.out.println(!(x == 5));
    }
}`,
          options: ['true\ntrue\nfalse', 'true\nfalse\nfalse', 'true\ntrue\ntrue', 'false\ntrue\nfalse'],
          answer: 0,
          explanation:
            '5 nằm giữa 3 và 10 nên dòng 1 là true. Dòng 2: `x < 3` sai nhưng `x == 5` đúng, và `||` chỉ cần một vế. Dòng 3: `x == 5` là true, `!` đảo thành false.',
        },
        {
          id: 'f-even',
          kind: 'fill',
          prompt: 'Điền để chương trình kiểm tra số chẵn hay lẻ.',
          code: String.raw`public class Main {
    public static void main(String[] args) {
        int n = 14;
        if (n [[0]] 2 [[1]] 0) {
            System.out.println("Chan");
        } else {
            System.out.println("Le");
        }
    }
}`,
          blanks: [
            { answers: ['%'], options: ['%', '/', '*'] },
            { answers: ['=='], options: ['==', '=', '!='] },
          ],
          explanation:
            'Số chẵn chia 2 dư 0, nên điều kiện là `n % 2 == 0`. Dùng `==` để so sánh; một dấu `=` là phép gán và sẽ lỗi biên dịch.',
        },
        {
          id: 'fix-if',
          kind: 'fix',
          prompt: 'Chương trình này không biên dịch được. Sửa để nó in ra `Vua du 18!`',
          code: String.raw`public class Main {
    public static void main(String[] args) {
        int age = 18;
        if (age = 18) {
            System.out.println("Vua du 18!");
        } else {
            System.out.println("Chua 18");
        }
    }
}`,
          expectedOutput: 'Vua du 18!',
          hint: 'Trong ngoặc của `if` cần một phép **so sánh** cho ra true/false, không phải phép gán.',
          solution: String.raw`public class Main {
    public static void main(String[] args) {
        int age = 18;
        if (age == 18) {
            System.out.println("Vua du 18!");
        } else {
            System.out.println("Chua 18");
        }
    }
}`,
          explanation:
            '`age = 18` là gán, kết quả là số `int`, trong khi `if` cần `boolean`. Đổi thành `age == 18` để so sánh.',
        },
        {
          id: 'q-if-braces',
          kind: 'quiz',
          prompt: 'Chú ý: không có dấu `{ }`. Kết quả là gì?',
          code: String.raw`public class Main {
    public static void main(String[] args) {
        int n = 3;
        if (n > 5)
            System.out.println("A");
            System.out.println("B");
        else
            System.out.println("C");
    }
}`,
          options: ['C', 'B\nC', 'A\nB', 'Compilation fails'],
          answer: [3],
          explanation:
            'Không có `{ }` thì `if` chỉ quản đúng một lệnh ngay sau nó. Lệnh in "B" chen vào giữa, nên `else` không còn `if` đi kèm và Java báo lỗi biên dịch. Hãy luôn dùng `{ }`.',
        },
        {
          id: 'w-weather',
          kind: 'write',
          prompt:
            'Đọc nhiệt độ (số nguyên) và in ra một từ:\n\n- dưới 15 độ: `Lanh`\n- từ 15 đến 25 độ: `Mat`\n- trên 25 độ: `Nong`',
          starter: String.raw`import java.util.Scanner;

public class Main {
    public static void main(String[] args) {
        Scanner sc = new Scanner(System.in);
        int t = sc.nextInt();
        // TODO: dùng if / else if / else để in Lanh, Mat hoặc Nong
    }
}`,
          tests: [
            { stdin: '10\n', output: 'Lanh' },
            { stdin: '20\n', output: 'Mat' },
            { stdin: '25\n', output: 'Mat', hidden: true },
            { stdin: '30\n', output: 'Nong', hidden: true },
          ],
          hints: [
            'Có 3 trường hợp nên cần `if`, `else if` và `else`.',
            'Điều kiện đầu là `t < 15`. Nếu sai, nghĩa là t >= 15, chỉ cần hỏi thêm `t <= 25`.',
            '`if (t < 15) { ... } else if (t <= 25) { ... } else { ... }`',
          ],
          solution: String.raw`import java.util.Scanner;

public class Main {
    public static void main(String[] args) {
        Scanner sc = new Scanner(System.in);
        int t = sc.nextInt();
        if (t < 15) {
            System.out.println("Lanh");
        } else if (t <= 25) {
            System.out.println("Mat");
        } else {
            System.out.println("Nong");
        }
    }
}`,
          explanation:
            'Khi đã đến `else if`, ta biết chắc `t >= 15`, nên chỉ cần kiểm tra cận trên `t <= 25`. Dùng `<=` để 25 độ vẫn là "Mat".',
        },
        {
          id: 'q-logic',
          kind: 'quiz',
          prompt: 'Cho `int x = 7;`. Chọn **hai** biểu thức có giá trị `true`.',
          options: ['`x > 5 && x < 10`', '`x == 7 || x > 100`', '`!(x > 5)`', '`x % 2 == 0`'],
          answer: [0, 1],
          explanation:
            '7 nằm giữa 5 và 10, và `x == 7` đúng nên cả vế `||` đúng. `!(x > 5)` là false vì 7 > 5; 7 là số lẻ nên `x % 2 == 0` là false.',
        },
      ],
    },
    // ------------------------------------------------------------------ 8
    {
      id: 'java-1-08-project',
      title: 'Dự án: Máy tính tiền điện',
      titleEn: 'Project: electricity bill calculator',
      summary: 'Ghép mọi thứ đã học: đọc số điện, tính tiền theo bậc, cộng thuế và in hóa đơn.',
      minutes: 8,
      objective:
        'Combine variables, arithmetic operators, keyboard input with Scanner and decision statements in a complete program',
      project: true,
      terms: [
        { en: 'requirement', vi: 'yêu cầu (của chương trình)' },
        { en: 'test case', vi: 'ca kiểm thử', note: 'Một bộ đầu vào và kết quả mong đợi' },
        { en: 'debug', vi: 'gỡ lỗi' },
        { en: 'tiered pricing', vi: 'giá theo bậc (lũy tiến)' },
      ],
      steps: [
        {
          id: 'brief',
          kind: 'explain',
          title: 'Nhiệm vụ của bạn',
          body: 'Bạn sẽ viết chương trình tính tiền điện theo **bậc** (giá giả định, cho dễ tính):\n\n- 50 kWh đầu: **2000** đồng/kWh\n- từ kWh 51 đến 100: **2500** đồng/kWh\n- từ kWh 101 trở lên: **3000** đồng/kWh\n\nLàm từng bước nhỏ: giá đơn giản trước, rồi chia bậc, cuối cùng in hóa đơn đẹp.',
        },
        {
          id: 'w-step1',
          kind: 'write',
          prompt:
            '**Bước 1.** Đọc số kWh (số nguyên). Tạm thời tính **mọi** kWh với giá 2000 đồng, rồi in ra.\n\nVí dụ nhập `30` thì in `Tien dien: 60000 dong`.',
          starter: String.raw`import java.util.Scanner;

public class Main {
    public static void main(String[] args) {
        Scanner sc = new Scanner(System.in);
        int kwh = sc.nextInt();
        // TODO: tính tiền = kwh * 2000 và in "Tien dien: ... dong"
    }
}`,
          tests: [
            { stdin: '30\n', output: 'Tien dien: 60000 dong' },
            { stdin: '50\n', output: 'Tien dien: 100000 dong' },
            { stdin: '0\n', output: 'Tien dien: 0 dong', hidden: true },
          ],
          hints: [
            'Tạo một biến `int bill` để lưu số tiền.',
            '`int bill = kwh * 2000;`',
            '`System.out.println("Tien dien: " + bill + " dong");`',
          ],
          solution: String.raw`import java.util.Scanner;

public class Main {
    public static void main(String[] args) {
        Scanner sc = new Scanner(System.in);
        int kwh = sc.nextInt();
        int bill = kwh * 2000;
        System.out.println("Tien dien: " + bill + " dong");
    }
}`,
          explanation:
            'Chạy được một phiên bản đơn giản trước rồi mới thêm chi tiết: đây là cách lập trình viên chuyên nghiệp làm việc.',
        },
        {
          id: 'q-tier',
          kind: 'quiz',
          prompt: 'Trước khi code, tính nhẩm theo bảng giá bậc: nhà dùng **120 kWh** thì tiền điện là bao nhiêu?',
          options: ['285000 dong', '360000 dong', '300000 dong', '240000 dong'],
          answer: [0],
          explanation:
            'Chia 120 kWh thành 3 phần: 50 × 2000 = 100000, 50 × 2500 = 125000, 20 × 3000 = 60000. Tổng là 285000. Lấy cả 120 nhân một giá duy nhất là sai.',
        },
        {
          id: 'tiers',
          kind: 'explain',
          title: 'Biến bảng giá thành if / else if',
          body: 'Mỗi bậc là một nhánh:\n\n- `kwh <= 50`: chỉ có bậc 1, `kwh * 2000`.\n- `kwh <= 100`: đủ 50 kWh bậc 1, phần còn lại `(kwh - 50)` tính 2500.\n- còn lại: đủ bậc 1, đủ 50 kWh bậc 2, phần `(kwh - 100)` tính 3000.\n\nĐừng quên dấu ngoặc quanh `kwh - 50`!',
        },
        {
          id: 'w-step2',
          kind: 'write',
          prompt:
            '**Bước 2.** Sửa chương trình để tính tiền **theo bậc**. Vẫn in theo mẫu `Tien dien: ... dong`.\n\nVí dụ nhập `80` thì in `Tien dien: 175000 dong`.',
          starter: String.raw`import java.util.Scanner;

public class Main {
    public static void main(String[] args) {
        Scanner sc = new Scanner(System.in);
        int kwh = sc.nextInt();
        int bill;
        // TODO: dùng if / else if / else để gán bill theo 3 bậc giá
        bill = 0;
        System.out.println("Tien dien: " + bill + " dong");
    }
}`,
          tests: [
            { stdin: '30\n', output: 'Tien dien: 60000 dong' },
            { stdin: '80\n', output: 'Tien dien: 175000 dong' },
            { stdin: '100\n', output: 'Tien dien: 225000 dong', hidden: true },
            { stdin: '120\n', output: 'Tien dien: 285000 dong', hidden: true },
          ],
          hints: [
            'Thay dòng `bill = 0;` bằng một khối `if (kwh <= 50) { ... } else if (kwh <= 100) { ... } else { ... }`.',
            'Nhánh giữa: `bill = 50 * 2000 + (kwh - 50) * 2500;`',
            'Nhánh cuối: `bill = 50 * 2000 + 50 * 2500 + (kwh - 100) * 3000;`',
          ],
          solution: String.raw`import java.util.Scanner;

public class Main {
    public static void main(String[] args) {
        Scanner sc = new Scanner(System.in);
        int kwh = sc.nextInt();
        int bill;
        if (kwh <= 50) {
            bill = kwh * 2000;
        } else if (kwh <= 100) {
            bill = 50 * 2000 + (kwh - 50) * 2500;
        } else {
            bill = 50 * 2000 + 50 * 2500 + (kwh - 100) * 3000;
        }
        System.out.println("Tien dien: " + bill + " dong");
    }
}`,
          explanation:
            'Mỗi nhánh cộng đủ tiền các bậc thấp hơn rồi tính phần vượt. Các test 100 và 120 kiểm tra đúng ranh giới giữa các bậc.',
        },
        {
          id: 'fix-tier',
          kind: 'fix',
          prompt:
            'Bạn của bạn viết bước 2 nhưng với `80` kWh lại ra số âm! Chương trình phải in `Tien dien: 175000 dong`. Tìm lỗi nhé.',
          code: String.raw`import java.util.Scanner;

public class Main {
    public static void main(String[] args) {
        Scanner sc = new Scanner(System.in);
        int kwh = sc.nextInt();
        int bill;
        if (kwh <= 50) {
            bill = kwh * 2000;
        } else if (kwh <= 100) {
            bill = 50 * 2000 + kwh - 50 * 2500;
        } else {
            bill = 50 * 2000 + 50 * 2500 + (kwh - 100) * 3000;
        }
        System.out.println("Tien dien: " + bill + " dong");
    }
}`,
          stdin: '80\n',
          expectedOutput: 'Tien dien: 175000 dong',
          hint: 'Nhìn nhánh `else if`. Phép nhân được tính trước phép trừ...',
          solution: String.raw`import java.util.Scanner;

public class Main {
    public static void main(String[] args) {
        Scanner sc = new Scanner(System.in);
        int kwh = sc.nextInt();
        int bill;
        if (kwh <= 50) {
            bill = kwh * 2000;
        } else if (kwh <= 100) {
            bill = 50 * 2000 + (kwh - 50) * 2500;
        } else {
            bill = 50 * 2000 + 50 * 2500 + (kwh - 100) * 3000;
        }
        System.out.println("Tien dien: " + bill + " dong");
    }
}`,
          explanation:
            'Không có ngoặc, Java tính `50 * 2500` trước rồi mới trừ, nên ra 100000 + 80 - 125000 = -24920. Viết `(kwh - 50) * 2500` để trừ trước, nhân sau.',
        },
        {
          id: 'f-total',
          kind: 'fill',
          prompt: 'Hóa đơn cần cộng thuế VAT 10% và cảnh báo khi dùng **nhiều hơn 200 kWh**. Điền vào chỗ trống.',
          code: String.raw`public class Main {
    public static void main(String[] args) {
        int kwh = 250;
        int bill = 675000;
        int vat = bill * 10 / 100;
        int total = bill [[0]] vat;
        System.out.println("Tong cong: " + total + " dong");
        if (kwh [[1]] 200) {
            System.out.println("Canh bao: dung nhieu dien!");
        }
    }
}`,
          blanks: [
            { answers: ['+'], options: ['+', '-', '*'] },
            { answers: ['>'], options: ['>', '<', '>=', '=='] },
          ],
          explanation:
            'Tổng cộng là tiền điện **cộng** thuế. "Nhiều hơn 200" nghĩa là `> 200`; dùng `>=` thì đúng 200 kWh cũng bị cảnh báo.',
        },
        {
          id: 'w-step3',
          kind: 'write',
          prompt:
            '**Bước 3: hóa đơn hoàn chỉnh!** Đọc **tên khách hàng** (một dòng) rồi **số kWh**. Tính tiền theo bậc, thuế VAT 10%, và in đúng mẫu. Nếu dùng **nhiều hơn 200 kWh**, in thêm dòng `Canh bao: dung nhieu dien!` ở cuối.\n\nVí dụ nhập `An` và `120`:\n\n- `Khach hang: An`\n- `So dien: 120 kWh`\n- `Tien dien: 285000 dong`\n- `Thue VAT (10%): 28500 dong`\n- `Tong cong: 313500 dong`',
          starter: String.raw`import java.util.Scanner;

public class Main {
    public static void main(String[] args) {
        Scanner sc = new Scanner(System.in);
        String name = sc.nextLine();
        int kwh = sc.nextInt();
        // TODO: tính tiền theo bậc, VAT 10%, tổng cộng; in hóa đơn và cảnh báo nếu cần
    }
}`,
          tests: [
            {
              stdin: 'An\n120\n',
              output:
                'Khach hang: An\nSo dien: 120 kWh\nTien dien: 285000 dong\nThue VAT (10%): 28500 dong\nTong cong: 313500 dong',
            },
            {
              stdin: 'Binh\n40\n',
              output:
                'Khach hang: Binh\nSo dien: 40 kWh\nTien dien: 80000 dong\nThue VAT (10%): 8000 dong\nTong cong: 88000 dong',
            },
            {
              stdin: 'Tran Thi Chi\n250\n',
              output:
                'Khach hang: Tran Thi Chi\nSo dien: 250 kWh\nTien dien: 675000 dong\nThue VAT (10%): 67500 dong\nTong cong: 742500 dong\nCanh bao: dung nhieu dien!',
              hidden: true,
            },
            {
              stdin: 'Dung\n200\n',
              output:
                'Khach hang: Dung\nSo dien: 200 kWh\nTien dien: 525000 dong\nThue VAT (10%): 52500 dong\nTong cong: 577500 dong',
              hidden: true,
            },
          ],
          hints: [
            'Chép phần tính `bill` theo bậc từ bước 2, rồi tính `vat` và `total` như bài điền chỗ trống.',
            'In 5 dòng theo mẫu bằng `println`, ví dụ `System.out.println("So dien: " + kwh + " kWh");`',
            'Cuối cùng: `if (kwh > 200) { System.out.println("Canh bao: dung nhieu dien!"); }`',
          ],
          solution: String.raw`import java.util.Scanner;

public class Main {
    public static void main(String[] args) {
        Scanner sc = new Scanner(System.in);
        String name = sc.nextLine();
        int kwh = sc.nextInt();
        int bill;
        if (kwh <= 50) {
            bill = kwh * 2000;
        } else if (kwh <= 100) {
            bill = 50 * 2000 + (kwh - 50) * 2500;
        } else {
            bill = 50 * 2000 + 50 * 2500 + (kwh - 100) * 3000;
        }
        int vat = bill * 10 / 100;
        int total = bill + vat;
        System.out.println("Khach hang: " + name);
        System.out.println("So dien: " + kwh + " kWh");
        System.out.println("Tien dien: " + bill + " dong");
        System.out.println("Thue VAT (10%): " + vat + " dong");
        System.out.println("Tong cong: " + total + " dong");
        if (kwh > 200) {
            System.out.println("Canh bao: dung nhieu dien!");
        }
    }
}`,
          explanation:
            'Chương trình dùng đủ mọi thứ của chương: Scanner đọc dữ liệu, biến và phép tính cho tiền, if / else if cho bậc giá và cảnh báo. Chúc mừng bạn đã hoàn thành chương 1!',
        },
      ],
    },
  ],
}

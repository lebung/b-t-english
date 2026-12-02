// Plain-Vietnamese explanations of the Java errors beginners meet most. Shown under the original message, so the
// learner also learns to read the real (English) one. Pure functions: used by the renderer and tested directly.
import type { CompileError, RunResult } from './types'

const COMPILE: [RegExp, (m: RegExpExecArray) => string][] = [
  [/^';' expected/, () => 'Thiếu dấu chấm phẩy ; ở cuối câu lệnh (thường là cuối dòng được báo hoặc dòng ngay trên).'],
  [/^'\)' expected/, () => 'Thiếu dấu đóng ngoặc ). Đếm lại: mỗi ( phải có một ) đi kèm.'],
  [/^'\(' expected/, () => 'Thiếu dấu mở ngoặc ( – ví dụ sau tên phương thức hoặc sau if.'],
  [
    /^'\}' expected|^reached end of file while parsing/,
    () => 'Thiếu dấu } để đóng khối lệnh. Mỗi { cần một } tương ứng.',
  ],
  [/^unclosed string literal/, () => 'Chuỗi chưa được đóng: thiếu dấu " ở cuối chuỗi.'],
  [
    /^unclosed character literal/,
    () => 'Ký tự (char) phải nằm giữa hai dấu nháy đơn, ví dụ \'A\'. Chuỗi dài hơn thì dùng nháy kép "...".',
  ],
  [
    /^cannot find symbol/,
    () =>
      'Java không biết tên này. Kiểm tra: gõ đúng chính tả chưa, đúng chữ HOA/thường chưa (System, String…), biến đã được khai báo chưa?',
  ],
  [
    /^not a statement/,
    () => 'Dòng này không phải là một câu lệnh hoàn chỉnh – có thể thiếu dấu = hoặc gõ thừa/thiếu ký tự.',
  ],
  [
    /^illegal start of expression/,
    () => 'Có ký tự đặt sai chỗ – thường do thiếu ; hoặc ) ở dòng trước, hoặc dấu { } bị lệch.',
  ],
  [
    /^class, interface, enum, or record expected/,
    () => 'Có code nằm ngoài class. Mọi lệnh phải nằm bên trong { } của class và của main.',
  ],
  [
    /^incompatible types: possible lossy conversion from (\w+) to (\w+)/,
    (m) =>
      `Không thể gán ${m[1]} vào ${m[2]} vì có thể mất dữ liệu (ví dụ mất phần thập phân). Dùng ép kiểu (${m[2]}) nếu bạn chắc chắn.`,
  ],
  [
    /^incompatible types: (\S+) cannot be converted to (\S+)/,
    (m) => `Sai kiểu dữ liệu: giá trị kiểu ${m[1]} không thể đưa vào chỗ cần kiểu ${m[2]}.`,
  ],
  [
    /^variable (\w+) might not have been initialized/,
    (m) => `Biến ${m[1]} chưa có giá trị. Hãy gán giá trị cho nó trước khi dùng.`,
  ],
  [
    /^variable (\w+) is already defined/,
    (m) => `Biến ${m[1]} đã được khai báo rồi. Chỉ ghi kiểu (int, String…) ở lần khai báo đầu tiên.`,
  ],
  [/^missing return statement/, () => 'Phương thức hứa trả về một giá trị nhưng có nhánh không có return.'],
  [
    /^bad operand types for binary operator '(.+?)'/,
    (m) =>
      `Toán tử ${m[1]} không dùng được với hai kiểu dữ liệu này (ví dụ so sánh String bằng < hoặc dùng && với số).`,
  ],
  [/^unreachable statement/, () => 'Dòng này không bao giờ được chạy tới (nằm sau return/break).'],
  [/^else without if/, () => 'Có else nhưng không có if đi trước – thường do thừa dấu ; sau if (...) hoặc thiếu { }.'],
  [
    /^<identifier> expected/,
    () => 'Java đang chờ một cái tên (tên biến, tên phương thức) ở đây – có thể lệnh đang nằm ngoài main.',
  ],
]

const RUNTIME: [RegExp, string][] = [
  [/ArithmeticException: \/ by zero/, 'Chia cho 0: phép chia số nguyên (int) cho 0 không có kết quả.'],
  [/InputMismatchException/, 'Dữ liệu nhập vào không đúng kiểu: ví dụ nextInt() nhưng lại nhập chữ hoặc số thập phân.'],
  [
    /NoSuchElementException/,
    'Chương trình chờ nhập thêm dữ liệu nhưng không còn gì để đọc. Hãy điền ô "Dữ liệu nhập".',
  ],
  [/NumberFormatException/, 'Không đổi được chuỗi này thành số (ví dụ Integer.parseInt("abc")).'],
  [
    /ArrayIndexOutOfBoundsException|StringIndexOutOfBoundsException|IndexOutOfBoundsException/,
    'Truy cập vị trí không tồn tại. Nhớ: vị trí bắt đầu từ 0 và lớn nhất là độ dài − 1.',
  ],
  [/NullPointerException/, 'Dùng một biến đang là null (chưa trỏ tới đối tượng nào).'],
  [/StackOverflowError/, 'Một phương thức gọi lại chính nó mãi không dừng.'],
  [/OutOfMemoryError/, 'Chương trình dùng quá nhiều bộ nhớ (thường do vòng lặp tạo dữ liệu không dừng).'],
]

/** Vietnamese explanation for a compiler message, or null when it is not a common one. */
export function explainCompileError(e: CompileError): string | null {
  for (const [re, fn] of COMPILE) {
    const m = re.exec(e.message)
    if (m) return fn(m)
  }
  return null
}

/** The exception name and line from a runtime stack trace, with a Vietnamese explanation when known. */
export function explainRuntimeError(stderr: string): { title: string; line: number | null; vi: string | null } | null {
  const m =
    /Exception in thread "main" ([\w.$]+)(?::\s*(.*))?/.exec(stderr) ??
    /^([\w.$]+(?:Error|Exception))(?::\s*(.*))?/m.exec(stderr)
  if (!m) return null
  const name = (m[1] ?? '').split('.').pop() ?? ''
  const line = /\(Main\.java:(\d+)\)/.exec(stderr)?.[1]
  const vi = RUNTIME.find(([re]) => re.test(stderr))?.[1] ?? null
  return { title: m[2] ? `${name}: ${m[2]}` : name, line: line ? Number(line) : null, vi }
}

/** One-line summary of a failed run for the AI explainer and the UI. */
export function describeRun(r: RunResult): string {
  if (r.compileErrors.length)
    return r.compileErrors.map((e) => `Compile error${e.line ? ` at line ${e.line}` : ''}: ${e.message}`).join('\n')
  if (r.timedOut) return 'The program did not finish within the time limit (endless loop or waiting for input?).'
  if (r.truncated) return 'The program printed too much output (endless loop?).'
  const rt = explainRuntimeError(r.stderr)
  if (rt) return `Runtime error${rt.line ? ` at line ${rt.line}` : ''}: ${rt.title}`
  if (r.exitCode !== 0) return `The program stopped with exit code ${r.exitCode}. ${r.stderr.slice(0, 400)}`
  return ''
}

/** The program reads input (so the console shows an input box). */
export const readsInput = (code: string): boolean => /\bScanner\b|System\.in\b|readLine\(/.test(code)

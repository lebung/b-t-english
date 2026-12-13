// Chữ và quy tắc hiển thị của bài OCP và câu hỏi OCP (PLAN 5.4). Không phụ thuộc React để test được bằng Node.

/** Khóa nhớ chỗ đọc của một bài OCP trong ReadingLayout (`lq.read.code/cert-lesson/<mảng>`, lưu trên máy). */
export const certLessonReadingKey = (area: string) => `code/cert-lesson/${area}`

/** Chữ của trang bài OCP. */
export const CERT_LESSON_TEXT = {
  markRead: 'Đã đọc xong',
  markReadLong: 'Tôi đã đọc xong bài này',
  done: 'Đã học xong bài này.',
  readBadge: 'Đã đọc',
  practice: (n: number) => `Luyện tập (${n} câu)`,
  barHint: 'Đọc xong thì đánh dấu để ghi tiến độ, rồi luyện câu hỏi của chủ đề này.',
  barHintDone: 'Bạn đã đọc bài này. Luyện câu hỏi để nhớ lâu hơn.',
  endTitle: 'Xong bài',
  endBody: (n: number) => `Đánh dấu đã đọc để ghi tiến độ, rồi làm ${n} câu luyện tập của chủ đề này.`,
  endBodyDone: (n: number) => `Làm ${n} câu luyện tập của chủ đề này để kiểm tra lại.`,
  prev: 'Bài trước',
  next: 'Bài tiếp theo',
} as const

/** Nguồn bài học và câu hỏi OCP bằng tiếng Việt (chuỗi gốc trong java-cert.json là tiếng Anh) – d-code-14. */
export const CERT_SOURCE_VI =
  'Nội dung các bài OCP và câu hỏi do B&T English tự soạn; mọi câu hỏi có code đã được biên dịch và chạy thử trên JDK 21.'

// Chữ cái tiếng Việt có dấu: có chữ này thì là câu văn, không phải code
const VI_LETTER = /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i

/**
 * Đáp án của câu hỏi có code là code/output (hiện chữ đơn cách) hay câu văn (chữ thường) – d-code-09.
 * Ngân hàng câu hỏi viết lời bằng tiếng Việt ("Lỗi biên dịch", "Ném ArithmeticException lúc chạy", "Không in gì"),
 * còn output chương trình không có chữ có dấu ("A B C", "Mon Wed Thu", "-3 1 -1"). Nên: có chữ có dấu là câu văn.
 */
export function looksLikeCode(text: string): boolean {
  const t = text.trim()
  return !!t && !VI_LETTER.test(t)
}

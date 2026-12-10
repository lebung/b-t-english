// Lời của hộp thoại Thoát ở chế độ tập trung (PLAN UX 2.1), chung cho máy tính và điện thoại.
// Bước 1 hỏi muốn làm gì (mặc định "Lưu và thoát"); "Hủy bài này" sang bước 2 xác nhận xóa (PLAN 2.5).
import type { Lang, Name } from './names'

const n = (vi: string, en: string): Name => ({ vi, en })

export const FOCUS_EXIT = {
  /** Tiêu đề hộp thoại. */
  title: n('Thoát bài làm', 'Leave the test'),
  /** Câu hỏi chính. */
  message: n('Bài đã được lưu. Bạn muốn làm gì?', 'Your answers are saved. What would you like to do?'),
  /** Đóng hộp thoại, làm tiếp. */
  continue: n('Tiếp tục làm bài', 'Keep going'),
  /** Mặc định: rời màn làm bài, bài giữ nguyên để làm tiếp sau. */
  saveExit: n('Lưu và thoát', 'Save and exit'),
  /** Nút nguy hiểm, mở bước xác nhận. */
  discard: n('Hủy bài này', 'Discard this test'),
  /** Bước 2: tiêu đề, lời và nút xóa. */
  discardTitle: n('Hủy bài này?', 'Discard this test?'),
  discardMessage: n(
    'Bài chưa nộp sẽ bị xóa và không tính vào kết quả.',
    'The unsubmitted test will be deleted and will not count.',
  ),
  discardConfirm: n('Xóa bài làm', 'Delete test'),
} as const satisfies Record<string, Name>

export type FocusExitText = { -readonly [K in keyof typeof FOCUS_EXIT]: string }

/** Lời hộp thoại Thoát theo ngôn ngữ giao diện. */
export function focusExitText(lang: Lang): FocusExitText {
  const out = {} as FocusExitText
  for (const k of Object.keys(FOCUS_EXIT) as (keyof typeof FOCUS_EXIT)[]) out[k] = FOCUS_EXIT[k][lang]
  return out
}

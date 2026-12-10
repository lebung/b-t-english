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

/**
 * Đang có bài làm dở mà bấm bắt đầu bài khác (PLAN UX 2.5): nút bắt đầu không bị tắt, bấm thì hỏi
 * làm tiếp bài cũ hay hủy bài cũ để bắt đầu bài này. Trang kết quả bị khóa có lối "Làm tiếp".
 */
export const RUNNING_ATTEMPT = {
  title: n('Bạn đang có bài chưa nộp', 'You have an unfinished test'),
  /** Lời giải thích; {title} là tên bài đang làm. */
  message: n(
    '"{title}" chưa nộp. Mỗi lần chỉ làm một bài: làm tiếp bài đó, hoặc hủy để bắt đầu bài mới.',
    '"{title}" is not submitted yet. One test at a time: continue it, or discard it to start the new one.',
  ),
  resume: n('Làm tiếp bài cũ', 'Continue that test'),
  replace: n('Hủy bài cũ và bắt đầu đề này', 'Discard it and start this one'),
  /** Nút ở trang kết quả đang tạm ẩn đáp án vì có bài dở. */
  resumeShort: n('Làm tiếp bài đang dở', 'Continue the unfinished test'),
} as const satisfies Record<string, Name>

export type RunningAttemptText = { -readonly [K in keyof typeof RUNNING_ATTEMPT]: string }

/** Lời hỏi khi đang có bài dở theo ngôn ngữ giao diện; title điền vào {title}. */
export function runningAttemptText(lang: Lang, title = ''): RunningAttemptText {
  const out = {} as RunningAttemptText
  for (const k of Object.keys(RUNNING_ATTEMPT) as (keyof typeof RUNNING_ATTEMPT)[])
    out[k] = RUNNING_ATTEMPT[k][lang].replace('{title}', title)
  return out
}

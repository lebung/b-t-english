// Xưởng viết (PLAN UX GĐ4 việc 4.9; d-en-productive-03, p-en-b-06), chung cho máy tính và điện thoại.
// - Dải đếm khi viết: "x/150 từ · còn mm:ss · Đã lưu" – một dòng gọn, dính ở đầu màn để bàn phím không che.
//   IELTS Viết dùng lại ở GĐ5 (chỉ có số từ tối thiểu, không có trần).
// - Trang kết quả: một thang chính /10; CEFR (và band IELTS nếu là đề IELTS) gom thành dòng phụ "Tương đương: …".
// Thuần: chỉ viết lời và chọn sắc thái; không đổi cách chấm, không đổi dữ liệu bài viết.
import type { Lang } from './names'

export type WritingSave = 'idle' | 'saving' | 'saved'
export type WritingTone = 'normal' | 'success' | 'warning' | 'danger'

export interface WritingCountInput {
  words: number
  minWords: number
  /** Trần số từ; null khi đề chỉ có số từ tối thiểu (IELTS). */
  maxWords: number | null
  /** Giây còn lại khi bấm giờ; null khi không bấm giờ (khi đó hiện thời gian đã viết). */
  remainingSec: number | null
  elapsedSec: number
  save: WritingSave
}

export interface WritingCountParts {
  words: string
  wordsTone: WritingTone
  time: string
  timeTone: WritingTone
  save: string
  /** Cả dòng, để đọc màn hình và kiểm thử. */
  line: string
  /** Tỉ lệ thanh tiến độ 0..1 và vạch tối thiểu 0..1. */
  progress: number
  mark: number
  /** Câu nhắc ngắn khi thiếu hoặc vượt số từ (chỉ khi đã bắt đầu viết). */
  hint: string | null
}

/** Giây thành m:ss. */
export function formatClock(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

export const WRITING_TEXT = {
  vi: {
    words: (w: number, min: number, max: number | null) => (max ? `${w}/${min}–${max} từ` : `${w}/${min} từ`),
    left: (clock: string) => `còn ${clock}`,
    timeUp: 'Hết giờ',
    elapsed: (clock: string) => clock,
    save: { idle: 'Tự lưu nháp', saving: 'Đang lưu…', saved: 'Đã lưu' } as Record<WritingSave, string>,
    under: (n: number) => `Viết thêm ít nhất ${n} từ.`,
    over: 'Vượt giới hạn số từ – hãy viết gọn hơn.',
    stripLabel: 'Số từ, thời gian và trạng thái lưu',
    // Trang kết quả
    selfCorrect: 'Tự sửa bài (Vòng 2)',
    selfCorrectTitle: 'Vòng 2: tự sửa bài',
    rewrite: 'Viết lại đề này',
    newFree: 'Viết bài mới',
    equivalent: 'Tương đương',
    scoreOf: '/ 10',
    levelAuto: 'Cấp độ ước lượng (tự động)',
    studyNext: 'Nên ôn tiếp',
  },
  en: {
    words: (w: number, min: number, max: number | null) => (max ? `${w}/${min}–${max} words` : `${w}/${min} words`),
    left: (clock: string) => `${clock} left`,
    timeUp: "Time's up",
    elapsed: (clock: string) => clock,
    save: { idle: 'Autosaves draft', saving: 'Saving…', saved: 'Saved' } as Record<WritingSave, string>,
    under: (n: number) => `Write at least ${n} more ${n === 1 ? 'word' : 'words'}.`,
    over: 'Over the word limit – try to be more concise.',
    stripLabel: 'Word count, time and save status',
    selfCorrect: 'Fix it yourself (Round 2)',
    selfCorrectTitle: 'Round 2: fix it yourself',
    rewrite: 'Write this prompt again',
    newFree: 'Write something new',
    equivalent: 'Equivalent',
    scoreOf: '/ 10',
    levelAuto: 'Estimated level (automatic)',
    studyNext: 'Study next',
  },
} as const

/** Lời và sắc thái cho dải đếm khi viết. */
export function writingCountParts(i: WritingCountInput, lang: Lang = 'vi'): WritingCountParts {
  const T = WRITING_TEXT[lang]
  const max = i.maxWords && i.maxWords > 0 ? i.maxWords : null
  const min = Math.max(0, i.minWords)
  const under = i.words < min
  const over = max !== null && i.words > max
  const wordsTone: WritingTone = i.words === 0 ? 'normal' : under || over ? 'warning' : 'success'
  let time: string
  let timeTone: WritingTone = 'normal'
  if (i.remainingSec !== null) {
    time = i.remainingSec > 0 ? T.left(formatClock(i.remainingSec)) : T.timeUp
    timeTone = i.remainingSec <= 0 ? 'danger' : i.remainingSec <= 300 ? 'warning' : 'normal'
  } else time = T.elapsed(formatClock(i.elapsedSec))
  const save = T.save[i.save]
  const words = T.words(i.words, min, max)
  // Thanh tiến độ: có trần thì đo tới trần (vạch ở mức tối thiểu); không có trần thì đo tới mức tối thiểu
  const scale = max ?? Math.max(1, min)
  const progress = Math.min(1, Math.max(0, i.words / scale))
  const mark = max ? Math.min(1, min / max) : 1
  const hint = i.words > 0 && under ? T.under(min - i.words) : over ? T.over : null
  return { words, wordsTone, time, timeTone, save, line: `${words} · ${time} · ${save}`, progress, mark, hint }
}

/** Đề IELTS (Task 2) mới báo band; đề khác chỉ báo CEFR. */
export const showsIeltsBand = (taskType: string): boolean => taskType === 'essay' || taskType.startsWith('ielts')

/** Dòng phụ dưới điểm /10: "Tương đương: A2 · IELTS ≈ 4.5" (band chỉ khi là đề IELTS và có ước lượng). */
export function writingLevelLine(
  cefr: string | null | undefined,
  band: number | null | undefined,
  taskType: string,
  lang: Lang = 'vi',
): string | null {
  const parts: string[] = []
  if (cefr) parts.push(cefr)
  if (band !== null && band !== undefined && Number.isFinite(band) && showsIeltsBand(taskType))
    parts.push(`IELTS ≈ ${band.toFixed(1)}`)
  return parts.length ? `${WRITING_TEXT[lang].equivalent}: ${parts.join(' · ')}` : null
}

/** Nút cuối trang kết quả: có đề thì viết lại đúng đề đó, viết tự do thì mở bài mới. */
export const rewriteLabel = (hasPrompt: boolean, lang: Lang = 'vi'): string =>
  hasPrompt ? WRITING_TEXT[lang].rewrite : WRITING_TEXT[lang].newFree

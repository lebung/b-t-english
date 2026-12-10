// Phần không có React của Bài học ISTQB (PLAN 2.9): khóa nhớ chỗ đọc, chữ của trang bài học, thuật ngữ có trong bài,
// và luật chọn bài "Học tiếp" ở trang Bài học.
import { lastReading, type ReadingPos } from '@/components/learning/reading'
import type { GlossaryEntry } from '../shared/types'
import type { LessonListItem, LessonView } from '../shared/views'
import { learnStatusOf } from './components/kit'

/** Khóa nhớ chỗ đọc của một bài học ISTQB (ReadingLayout). */
export const lessonReadingKey = (lo: string) => `istqb/lesson/${lo}`

/** Chữ của trang bài học và trang Bài học. */
export const LESSON_TEXT = {
  practiceWhy: 'Đọc xong phần này? Làm 3–4 câu mới về LO này khi kiến thức còn mới.',
  selfCheckBody: (n: number) =>
    `3–4 câu bạn chưa làm của LO này, lấy từ ngân hàng câu hỏi (${n} câu luyện tập). Kết quả tính vào mức nắm LO.`,
  selfCheckStart: 'Làm câu tự kiểm tra',
  offlineNote: 'Đang ngoại tuyến: chỉ dùng câu có sẵn trên máy.',
  terms: (chapter: number, n: number) => `Thuật ngữ chương ${chapter} · ${n} thuật ngữ`,
  termsInLesson: (n: number) => `${n} thuật ngữ có trong bài này, xếp lên đầu`,
  inLesson: 'Trong bài',
  continueTitle: (title: string) => `Đọc tiếp: ${title}`,
  nextTitle: (title: string) => `Học tiếp: ${title}`,
  continueWhy: (section: string, pct: number) =>
    `Lần trước bạn đọc tới ${section ? `“${section}”` : 'giữa bài'} (${pct}%).`,
  reviewWhy: 'LO này đang ở mức cần ôn lại – đọc lại bài rồi làm câu tự kiểm tra.',
  learningWhy: 'Bạn đã làm vài câu của LO này, cần thêm bằng chứng để nắm chắc.',
  newWhy: 'Bài tiếp theo bạn chưa học, theo thứ tự syllabus.',
  allDone: 'Bạn đã nắm mọi LO. Ôn lại bài bất kỳ hoặc làm đề thi thử.',
  eyebrow: { continue: 'Đọc dở', review: 'Nên ôn lại', learning: 'Củng cố', new: 'Bài kế tiếp' },
  continueAction: 'Đọc tiếp',
  nextAction: 'Học bài này',
  searchLabel: 'Tìm bài học',
  searchPlaceholder: 'Tìm theo mã LO hoặc tên bài',
  noMatch: (q: string) => `Không có bài nào khớp “${q}”.`,
} as const

/** Thuật ngữ có nhắc tới trong bài (tên tiếng Anh xuất hiện trong bài): đưa lên đầu danh sách. */
export function termsInLesson(terms: GlossaryEntry[], lesson: LessonView['lesson']): Set<string> {
  if (!lesson) return new Set()
  const text = [lesson.summaryVi, lesson.bodyVi, ...lesson.trapsVi, ...lesson.confuseVi.map((c) => `${c.a} ${c.b}`)]
    .join('\n')
    .toLowerCase()
  return new Set(terms.filter((t) => text.includes(t.name.toLowerCase())).map((t) => t.slug))
}

/** Bài gợi ý ở đầu trang Bài học. */
export type NextLesson =
  | { kind: 'continue'; lesson: LessonListItem; pos: ReadingPos }
  | { kind: 'review' | 'learning' | 'new'; lesson: LessonListItem }
  | null

/**
 * Chọn bài "Học tiếp": bài đọc dở gần nhất (chưa tới cuối) → LO cần ôn lại đầu tiên → bài đầu tiên chưa học
 * → LO đang học đầu tiên. Danh sách theo thứ tự syllabus. `last` là bài đọc gần nhất (lastReading('istqb')).
 */
export function pickNextLesson(
  lessons: LessonListItem[],
  last: { key: string; pos: ReadingPos } | null = lastReading('istqb'),
): NextLesson {
  if (last && !last.pos.done) {
    const lesson = lessons.find((l) => lessonReadingKey(l.lo) === last.key)
    if (lesson && learnStatusOf(lesson.band) !== 'mastered') return { kind: 'continue', lesson, pos: last.pos }
  }
  for (const kind of ['review', 'new', 'learning'] as const) {
    const lesson = lessons.find((l) => learnStatusOf(l.band) === kind)
    if (lesson) return { kind, lesson }
  }
  return null
}

/** Lọc bài theo ô tìm nhanh: mã LO, tên tiếng Việt, câu tóm tắt (không phân biệt hoa thường, bỏ dấu). */
export function matchLesson(l: Pick<LessonListItem, 'lo' | 'titleVi' | 'summaryVi'>, q: string): boolean {
  const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase()
  const needle = norm(q.trim())
  if (!needle) return true
  return [l.lo, l.titleVi, l.summaryVi].some((x) => norm(x).includes(needle))
}

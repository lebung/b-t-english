// Tuần đọc từ 14 ngày gần nhất (hàm thuần, dùng chung)
import type { BookDay, BookGoal } from '../contract'

export interface BookWeek {
  from: string
  to: string
  days: BookDay[]
  chapters: number
  words: number
  minutes: number
  daysRead: number
  goalDays: number
  bestDay: BookDay | null
  prevWords: number
}

const sum = (days: BookDay[], f: (d: BookDay) => number) => days.reduce((a, d) => a + f(d), 0)

// 7 ngày gần nhất so với 7 ngày trước đó
export function readingWeek(days: BookDay[]): BookWeek {
  const cur = days.slice(-7)
  const prev = days.slice(0, Math.max(0, days.length - 7))
  const best = cur.reduce<BookDay | null>((b, d) => (d.words > 0 && (!b || d.words > b.words) ? d : b), null)
  return {
    from: cur[0]?.date ?? '',
    to: cur.at(-1)?.date ?? '',
    days: cur,
    chapters: sum(cur, (d) => d.chapters),
    words: sum(cur, (d) => d.words),
    minutes: sum(cur, (d) => d.minutes),
    daysRead: cur.filter((d) => d.chapters > 0).length,
    goalDays: cur.filter((d) => d.met).length,
    bestDay: best,
    prevWords: sum(prev, (d) => d.words),
  }
}

// Nhãn mục tiêu bằng tiếng Việt
export const goalLabel = (g: BookGoal) => (g.kind === 'minutes' ? `${g.value} phút` : `${g.value} chương`)

// Tiến độ ngày so với mục tiêu, 0..1
export const goalProgress = (g: BookGoal, d: Pick<BookDay, 'minutes' | 'chapters'>) =>
  Math.min(1, (g.kind === 'minutes' ? d.minutes : d.chapters) / Math.max(1, g.value))

// The reading week from the stats' last 14 days (pure: shared by the main process, the renderer and the tests).
import type { BookDay, BookGoal } from '../contract'

export interface BookWeek {
  from: string
  to: string
  days: BookDay[]
  chapters: number
  words: number
  minutes: number
  /** Days with at least one counted chapter. */
  daysRead: number
  /** Days that reached the daily goal. */
  goalDays: number
  bestDay: BookDay | null
  /** Words of the 7 days before, to compare. */
  prevWords: number
}

const sum = (days: BookDay[], f: (d: BookDay) => number) => days.reduce((a, d) => a + f(d), 0)

/** The last 7 of the 14 days (oldest first), compared with the 7 before. */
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

/** "15 phút" / "2 chương" – the goal in Vietnamese. */
export const goalLabel = (g: BookGoal) => (g.kind === 'minutes' ? `${g.value} phút` : `${g.value} chương`)

/** Progress of a day towards the goal, 0..1. */
export const goalProgress = (g: BookGoal, d: Pick<BookDay, 'minutes' | 'chapters'>) =>
  Math.min(1, (g.kind === 'minutes' ? d.minutes : d.chapters) / Math.max(1, g.value))

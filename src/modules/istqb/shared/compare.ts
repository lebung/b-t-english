// So một bài vừa nộp với bài cùng loại ngay trước đó, để người học thấy mình tiến hay lùi
// Dùng được cho bản ghi đầy đủ (maxScore) lẫn bản tóm tắt lịch sử của desktop (max)
interface Scored {
  id: string
  mode: string
  score: number
  submittedAt: string | null
  maxScore?: number
  max?: number
}

const pctOf = (a: Scored) => Math.round((a.score / Math.max(1, a.maxScore ?? a.max ?? 0)) * 100)

export function previousOf<T extends Scored>(a: T, done: T[]): T | null {
  if (!a.submittedAt) return null
  let best: T | null = null
  for (const x of done) {
    if (x.id === a.id || x.mode !== a.mode || !x.submittedAt || x.submittedAt >= a.submittedAt) continue
    if (!best || x.submittedAt > best.submittedAt!) best = x
  }
  return best
}

export interface Comparison {
  before: number
  now: number
  delta: number
  tone: 'up' | 'down' | 'same'
  text: string
}

export function compareWithPrevious<T extends Scored>(a: T, done: T[]): Comparison | null {
  const prev = previousOf(a, done)
  if (!prev) return null
  const before = pctOf(prev)
  const now = pctOf(a)
  const delta = now - before
  const kind = a.mode === 'standard' ? 'đề chuẩn' : 'bài cùng loại'
  const text =
    delta > 0
      ? `Tăng ${delta} điểm % so với ${kind} trước (${before}% → ${now}%). Tiếp tục nhé!`
      : delta < 0
        ? `Giảm ${-delta} điểm % so với ${kind} trước (${before}% → ${now}%). Xem lại câu sai bên dưới.`
        : `Bằng ${kind} trước (${now}%).`
  return { before, now, delta, tone: delta > 0 ? 'up' : delta < 0 ? 'down' : 'same', text }
}

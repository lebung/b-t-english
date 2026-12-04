// Động lực học hằng ngày theo từng tài khoản: số câu đã luyện hôm nay, chuỗi ngày học liên tiếp
// Không import lib/istqb ở đây: file này nằm trong gói khởi động (App), còn lib/istqb kéo theo cả ngân hàng câu ISTQB
import type { SyncCache } from './sync'

// Ngày theo lịch máy (yyyy-mm-dd) của một mốc thời gian
export const localDay = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

const dayOf = (iso: unknown): string | null => {
  if (typeof iso !== 'string' || !iso) return null
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? null : localDay(d)
}

interface AttemptLite {
  status?: unknown
  submittedAt?: unknown
  items?: { given?: unknown[] }[]
}

// Bài thi ISTQB trong cột data (chuỗi JSON hoặc đã parse), chỉ các trường cần đếm
function attemptOf(v: unknown): AttemptLite | null {
  try {
    const a: unknown = typeof v === 'string' ? JSON.parse(v) : v
    return a && typeof a === 'object' ? (a as AttemptLite) : null
  } catch {
    return null
  }
}

// Số câu ISTQB đã làm theo ngày: câu có trả lời trong bài đã nộp + câu luyện thuật ngữ
export function istqbAnsweredByDay(cache: SyncCache | null): Map<string, number> {
  const out = new Map<string, number>()
  const add = (day: string | null, n: number) => day && n > 0 && out.set(day, (out.get(day) ?? 0) + n)
  for (const r of Object.values(cache?.rows.istqb_attempts ?? {})) {
    if (r.deleted) continue
    const a = attemptOf(r.data.data)
    if (!a || a.status !== 'submitted' || !Array.isArray(a.items)) continue
    add(dayOf(a.submittedAt), a.items.filter((it) => Array.isArray(it?.given) && it.given.length > 0).length)
  }
  for (const r of Object.values(cache?.rows.istqb_term_answers ?? {})) if (!r.deleted) add(dayOf(r.data.created_at), 1)
  return out
}

// Số câu Java đã làm theo ngày: câu luyện + số câu của bài thi thử
export function certAnsweredByDay(cache: SyncCache | null): Map<string, number> {
  const out = new Map<string, number>()
  for (const r of Object.values(cache?.rows.lesson_attempts ?? {})) {
    if (r.deleted || r.data.module !== 'code-cert') continue
    const ref = String(r.data.content_ref ?? '')
    const day = dayOf(r.data.created_at)
    if (!day) continue
    let n = 0
    if (ref.startsWith('q:')) n = 1
    else if (ref.startsWith('mock:')) {
      try {
        const d = JSON.parse(String(r.data.details ?? '{}')) as { total?: number }
        n = Number(d.total) || 0
      } catch {
        n = 0
      }
    }
    if (n) out.set(day, (out.get(day) ?? 0) + n)
  }
  return out
}

// Những ngày có học (bất kỳ chế độ nào) theo nhật ký hoạt động đã đồng bộ
export function studyDays(cache: SyncCache | null): Set<string> {
  const days = new Set<string>()
  for (const r of Object.values(cache?.rows.activity_log ?? {})) {
    if (r.deleted) continue
    const d =
      typeof r.data.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(r.data.date)
        ? r.data.date
        : dayOf(r.data.created_at)
    if (d) days.add(d)
  }
  return days
}

// Chuỗi ngày học liên tiếp tính tới hôm nay; hôm nay chưa học thì vẫn giữ chuỗi tới hôm qua
export function streakOf(days: Set<string>, now: Date): { days: number; todayDone: boolean } {
  const cur = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const todayDone = days.has(localDay(cur))
  if (!todayDone) cur.setDate(cur.getDate() - 1)
  let n = 0
  while (days.has(localDay(cur))) {
    n++
    cur.setDate(cur.getDate() - 1)
  }
  return { days: n, todayDone }
}

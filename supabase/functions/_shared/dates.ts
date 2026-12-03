// Hàm lịch cho server: runtime chạy UTC nhưng ngày học theo múi giờ người học, nên luôn truyền IANA zone
// Khoá ngày dạng YYYY-MM-DD, cộng trừ ngày tính theo UTC nên không lệch múi giờ

export const DEFAULT_TIMEZONE = 'Asia/Ho_Chi_Minh'

const pad = (n: number) => String(n).padStart(2, '0')

const formatters = new Map<string, Intl.DateTimeFormat>()

// Runtime có biết múi giờ IANA này không
export function validTimeZone(tz: string | null | undefined): tz is string {
  if (!tz) return false
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz })
    return true
  } catch {
    return false
  }
}

// Bộ định dạng Intl theo múi giờ, có cache
function formatter(tz: string): Intl.DateTimeFormat {
  let f = formatters.get(tz)
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone: tz,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    })
    formatters.set(tz, f)
  }
  return f
}

export interface ZonedParts {
  year: number
  month: number
  day: number
  hour: number
  minute: number
  second: number
}

// Các trường giờ treo tường của một thời điểm trong múi giờ
export function zonedParts(d: Date, tz: string): ZonedParts {
  const out: Record<string, number> = {}
  for (const p of formatter(tz).formatToParts(d)) if (p.type !== 'literal') out[p.type] = Number(p.value)
  return {
    year: out.year ?? 1970,
    month: out.month ?? 1,
    day: out.day ?? 1,
    hour: (out.hour ?? 0) % 24,
    minute: out.minute ?? 0,
    second: out.second ?? 0,
  }
}

// Ngày lịch của một thời điểm trong múi giờ
export function dateKeyIn(d: Date, tz: string): string {
  const p = zonedParts(d, tz)
  return `${p.year}-${pad(p.month)}-${pad(p.day)}`
}

// Giờ 0..23 của một mốc ISO trong múi giờ
export function hourIn(iso: string | Date, tz: string): number {
  return zonedParts(typeof iso === 'string' ? new Date(iso) : iso, tz).hour
}

// Độ lệch múi giờ so với UTC tại thời điểm đó, tính bằng ms
export function tzOffsetMs(d: Date, tz: string): number {
  const p = zonedParts(d, tz)
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second)
  return asUtc - Math.floor(d.getTime() / 1000) * 1000
}

// Thời điểm đồng hồ ở tz chỉ đúng dateKey và giờ HH:MM
export function zonedTime(dateKey: string, time: string, tz: string): Date {
  const [y, m, d] = dateKey.split('-').map(Number)
  const [h, min] = time.split(':').map(Number)
  const guess = Date.UTC(y ?? 1970, (m ?? 1) - 1, d ?? 1, h ?? 0, min ?? 0)
  let t = guess - tzOffsetMs(new Date(guess), tz)
  // Tính lại một lần quanh thời điểm chuyển giờ mùa hè
  const second = guess - tzOffsetMs(new Date(t), tz)
  if (second !== t) t = second
  return new Date(t)
}

// Khoá ngày thành Date UTC
function keyToUtc(key: string): Date {
  const [y, m, d] = key.split('-').map(Number)
  return new Date(Date.UTC(y ?? 1970, (m ?? 1) - 1, d ?? 1))
}

// Date UTC thành khoá ngày
function utcToKey(d: Date): string {
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`
}

// Cộng days ngày vào khoá
export function addDays(key: string, days: number): string {
  const d = keyToUtc(key)
  d.setUTCDate(d.getUTCDate() + days)
  return utcToKey(d)
}

// Số ngày a trừ b
export function diffDays(a: string, b: string): number {
  return Math.round((keyToUtc(a).getTime() - keyToUtc(b).getTime()) / 86_400_000)
}

// Thứ trong tuần: 0 = Chủ nhật … 6 = thứ Bảy
export function weekdayOf(key: string): number {
  return keyToUtc(key).getUTCDay()
}

// Ngày đầu tháng, lệch monthOffset tháng
export function monthStart(key: string, monthOffset = 0): string {
  const d = keyToUtc(key)
  return utcToKey(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + monthOffset, 1)))
}

// Ngày cuối của tháng chứa key
export function monthEnd(key: string): string {
  const d = keyToUtc(key)
  return utcToKey(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)))
}

// Ngày dom của tháng chứa key, lệch monthOffset tháng
export function dayOfMonth(key: string, monthOffset: number, dom: number): string {
  const d = keyToUtc(key)
  return utcToKey(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + monthOffset, dom)))
}

// Khoá tuần ISO-8601, ví dụ 2026-W45
export function isoWeekKey(key: string): string {
  const date = keyToUtc(key)
  const day = date.getUTCDay() || 7
  date.setUTCDate(date.getUTCDate() + 4 - day)
  const yearStart = new Date(Date.UTC(date.getUTCFullYear(), 0, 1))
  const week = Math.ceil(((date.getTime() - yearStart.getTime()) / 86_400_000 + 1) / 7)
  return `${date.getUTCFullYear()}-W${pad(week)}`
}

// Thứ Hai của tuần chứa key
export function weekStart(key: string): string {
  const day = weekdayOf(key) || 7
  return addDays(key, 1 - day)
}

// Băm FNV-1a thành số không dấu
export function hashString(s: string): number {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

// Chuỗi ngày: port computeStreak của src/core/game.ts
export interface StreakInfo {
  current: number
  longest: number
  activeToday: boolean
}

// Chuỗi liên tiếp dài nhất, mỗi 7 ngày được nghỉ một ngày
function longestStreak(days: string[]): number {
  const sorted = [...new Set(days)].sort()
  let best = 0
  let run = 0
  let lastRest: string | null = null
  for (let i = 0; i < sorted.length; i++) {
    const day = sorted[i] as string
    const prev = sorted[i - 1]
    if (!prev) run = 1
    else {
      const gap = diffDays(day, prev)
      if (gap === 1) run++
      else if (gap === 2 && (lastRest === null || diffDays(day, lastRest) > 7)) {
        run++
        lastRest = addDays(prev, 1)
      } else {
        run = 1
        lastRest = null
      }
    }
    best = Math.max(best, run)
  }
  return best
}

// Chuỗi ngày có ngày nghỉ được tha, cùng luật với desktop
export function computeStreak(activeDays: string[], today: string): StreakInfo {
  const set = new Set(activeDays)
  const activeToday = set.has(today)
  let cursor = activeToday ? today : addDays(today, -1)
  let current = 0
  let lastRest: string | null = null
  const earliest = activeDays.length ? activeDays.reduce((a, b) => (a < b ? a : b)) : today
  while (cursor >= earliest) {
    if (set.has(cursor)) {
      current++
      cursor = addDays(cursor, -1)
      continue
    }
    const prev = addDays(cursor, -1)
    const pendingToday = !activeToday && cursor === addDays(today, -1)
    const canRest =
      set.has(prev) && (current > 0 || pendingToday) && (lastRest === null || diffDays(lastRest, cursor) >= 7)
    if (!canRest) break
    lastRest = cursor
    cursor = prev
  }
  return { current, longest: Math.max(longestStreak(activeDays), current), activeToday }
}

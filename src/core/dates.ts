// Tiện ích ngày theo lịch địa phương, không theo UTC

const pad = (n: number) => String(n).padStart(2, '0')

// Khóa ngày YYYY-MM-DD theo giờ địa phương (ngày học tính theo nửa đêm của người học)
export function localDateKey(d: Date = new Date()): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

// Đổi khóa ngày về Date lúc 0h địa phương
export function parseDateKey(key: string): Date {
  const [y, m, d] = key.split('-').map(Number)
  return new Date(y ?? 1970, (m ?? 1) - 1, d ?? 1)
}

// Cộng/trừ số ngày vào khóa ngày
export function addDays(key: string, days: number): string {
  const d = parseDateKey(key)
  d.setDate(d.getDate() + days)
  return localDateKey(d)
}

// Chênh lệch ngày giữa hai khóa; làm tròn để chịu được đổi giờ DST
export function diffDays(a: string, b: string): number {
  return Math.round((parseDateKey(a).getTime() - parseDateKey(b).getTime()) / 86_400_000)
}

// Khóa tuần ISO-8601 (vd 2026-W45), tuần bắt đầu từ thứ Hai
export function isoWeekKey(d: Date = new Date()): string {
  const date = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()))
  const day = date.getUTCDay() || 7
  date.setUTCDate(date.getUTCDate() + 4 - day)
  const yearStart = new Date(Date.UTC(date.getUTCFullYear(), 0, 1))
  const week = Math.ceil(((date.getTime() - yearStart.getTime()) / 86_400_000 + 1) / 7)
  return `${date.getUTCFullYear()}-W${pad(week)}`
}

// Khóa ngày của thứ Hai trong tuần chứa ngày đó
export function weekStart(key: string): string {
  const d = parseDateKey(key)
  const day = d.getDay() || 7
  return addDays(key, 1 - day)
}

// Băm FNV-1a 32 bit, tất định, dùng làm hạt giống cho lựa chọn theo ngày
export function hashString(s: string): number {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

// Bộ sinh số ngẫu nhiên mulberry32 để nhiệm vụ/kế hoạch ngày ổn định trong ngày
export function seededRandom(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

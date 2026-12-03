// Lập lịch thuần: lịch mặc định, giờ đến hạn, bù lịch và chống gửi trùng
import { addDays, isoWeekKey, localDateKey, parseDateKey } from '@core/dates'
import type { CoachPeriod, ScheduleConfig, ScheduleKind, ScheduleMap } from '../types'

export const SCHEDULE_KINDS: ScheduleKind[] = [
  'morningBrief',
  'eveningReminder',
  'dailyReport',
  'weeklyReport',
  'monthlyReport',
]

// Lịch mặc định cho từng loại tin
export function defaultSchedules(eveningTime = '20:00'): ScheduleMap {
  const both = { app: true, telegram: true }
  return {
    morningBrief: { enabled: true, time: '07:00', channels: both },
    eveningReminder: { enabled: true, time: eveningTime, channels: both },
    dailyReport: { enabled: true, time: '21:30', channels: { app: false, telegram: true } },
    weeklyReport: { enabled: true, time: '20:00', weekday: 0, channels: both },
    monthlyReport: { enabled: true, time: '09:00', dayOfMonth: 1, channels: both },
  }
}

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/

// Trộn JSON đã lưu (có thể thiếu/hỏng) lên mặc định
export function parseSchedules(raw: string | null, defaults: ScheduleMap): ScheduleMap {
  let stored: Partial<Record<ScheduleKind, Partial<ScheduleConfig>>> = {}
  try {
    stored = raw ? (JSON.parse(raw) as typeof stored) : {}
  } catch {
    stored = {}
  }
  const out = { ...defaults }
  for (const kind of SCHEDULE_KINDS) out[kind] = mergeSchedule(defaults[kind], stored?.[kind])
  return out
}

// Trộn một phần cấu hình lên lịch nền, kẹp giá trị hợp lệ
export function mergeSchedule(base: ScheduleConfig, patch: Partial<ScheduleConfig> | undefined): ScheduleConfig {
  if (!patch || typeof patch !== 'object') return base
  const next: ScheduleConfig = {
    enabled: typeof patch.enabled === 'boolean' ? patch.enabled : base.enabled,
    time: typeof patch.time === 'string' && TIME.test(patch.time) ? patch.time : base.time,
    channels: {
      app: typeof patch.channels?.app === 'boolean' ? patch.channels.app : base.channels.app,
      telegram: typeof patch.channels?.telegram === 'boolean' ? patch.channels.telegram : base.channels.telegram,
    },
  }
  const valid = (v: unknown, lo: number, hi: number): v is number =>
    typeof v === 'number' && Number.isInteger(v) && v >= lo && v <= hi
  const weekday = valid(patch.weekday, 0, 6) ? patch.weekday : base.weekday
  if (weekday !== undefined) next.weekday = weekday
  const dom = valid(patch.dayOfMonth, 1, 28) ? patch.dayOfMonth : base.dayOfMonth
  if (dom !== undefined) next.dayOfMonth = dom
  return next
}

// Ngày + giờ "HH:MM" thành Date
const at = (dateKey: string, time: string): Date => {
  const d = parseDateKey(dateKey)
  const [h, m] = time.split(':').map(Number)
  d.setHours(h ?? 0, m ?? 0, 0, 0)
  return d
}

// Kỳ báo cáo và khoá của một lần lịch
export function reportTarget(kind: ScheduleKind, occurrence: Date): { period: CoachPeriod; ref: string } | null {
  const day = localDateKey(occurrence)
  if (kind === 'dailyReport') return { period: 'day', ref: day }
  if (kind === 'weeklyReport') {
    // Gửi cuối tuần: tuần đang kết thúc; ngày khác: tuần trước đã trọn
    const wd = occurrence.getDay()
    return { period: 'week', ref: wd === 0 || wd === 6 ? day : addDays(day, -7) }
  }
  if (kind === 'monthlyReport') {
    const prev = new Date(occurrence.getFullYear(), occurrence.getMonth() - 1, 1)
    return { period: 'month', ref: localDateKey(prev) }
  }
  return null
}

// Một lần chạy của lịch
export interface Occurrence {
  kind: ScheduleKind
  at: Date
  key: string
  until: Date
}

// Lần lịch gần nhất không muộn hơn now
export function lastOccurrence(kind: ScheduleKind, cfg: ScheduleConfig, now: Date): Occurrence | null {
  const today = localDateKey(now)
  if (kind === 'morningBrief' || kind === 'eveningReminder' || kind === 'dailyReport') {
    const t = at(today, cfg.time)
    if (t > now) return null
    // Chỉ bù trong cùng ngày
    return { kind, at: t, key: today, until: at(addDays(today, 1), '00:00') }
  }
  if (kind === 'weeklyReport') {
    const weekday = cfg.weekday ?? 0
    for (let back = 0; back < 8; back++) {
      const day = addDays(today, -back)
      if (parseDateKey(day).getDay() !== weekday) continue
      const t = at(day, cfg.time)
      if (t > now) continue
      const target = reportTarget(kind, t)
      // Bù đến hết ngày hôm sau
      return { kind, at: t, key: isoWeekKey(parseDateKey(target?.ref ?? day)), until: at(addDays(day, 2), '00:00') }
    }
    return null
  }
  const dom = cfg.dayOfMonth ?? 1
  for (let back = 0; back < 2; back++) {
    const first = new Date(now.getFullYear(), now.getMonth() - back, dom)
    const t = at(localDateKey(first), cfg.time)
    if (t > now) continue
    const target = reportTarget(kind, t)
    // Bù trong vòng ba ngày
    return { kind, at: t, key: (target?.ref ?? '').slice(0, 7), until: at(addDays(localDateKey(first), 3), '00:00') }
  }
  return null
}

// Lịch đến hạn; catchUp là bị trễ quá 5 phút
export interface DueSchedule extends Occurrence {
  catchUp: boolean
}

// Thời điểm bắt đầu gần đúng của khoá lần gửi gần nhất, NaN nếu không đọc được
function keyTime(key: string): number {
  const week = /^(\d{4})-W(\d{2})$/.exec(key)
  if (week) return new Date(Number(week[1]), 0, 4 + (Number(week[2]) - 1) * 7).getTime()
  if (/^\d{4}-\d{2}$/.test(key)) return parseDateKey(`${key}-01`).getTime()
  if (/^\d{4}-\d{2}-\d{2}$/.test(key)) return parseDateKey(key).getTime()
  return Number.NaN
}

// Khoá cuối hơi vượt trước: đồng hồ lùi nên khoá này đã xử lý
function sentLater(key: string, last: string | undefined): boolean {
  if (!last) return false
  const gap = keyTime(last) - keyTime(key)
  // Khoá quá xa tương lai do đồng hồ sai đã sửa: bỏ qua
  return gap > 0 && gap <= 31 * 86_400_000
}

// Các lịch phải chạy ngay (đã bật, còn trong hạn bù, chưa gửi)
export function dueSchedules(
  now: Date,
  schedules: ScheduleMap,
  lastSent: Partial<Record<ScheduleKind, string>>,
): DueSchedule[] {
  const out: DueSchedule[] = []
  if (Number.isNaN(now.getTime())) return out
  for (const kind of SCHEDULE_KINDS) {
    const cfg = schedules[kind]
    if (!cfg?.enabled || (!cfg.channels.app && !cfg.channels.telegram)) continue
    const occ = lastOccurrence(kind, cfg, now)
    if (!occ || now >= occ.until || lastSent[kind] === occ.key || sentLater(occ.key, lastSent[kind])) continue
    out.push({ ...occ, catchUp: now.getTime() - occ.at.getTime() > 5 * 60_000 })
  }
  return out
}

// Giờ chạy kế tiếp của mỗi lịch đang bật
export function nextRuns(now: Date, schedules: ScheduleMap): { kind: ScheduleKind; at: string }[] {
  const out: { kind: ScheduleKind; at: string }[] = []
  for (const kind of SCHEDULE_KINDS) {
    const cfg = schedules[kind]
    if (!cfg.enabled) continue
    const today = localDateKey(now)
    for (let ahead = 0; ahead < 62; ahead++) {
      const day = addDays(today, ahead)
      const d = parseDateKey(day)
      if (kind === 'weeklyReport' && d.getDay() !== (cfg.weekday ?? 0)) continue
      if (kind === 'monthlyReport' && d.getDate() !== (cfg.dayOfMonth ?? 1)) continue
      const t = at(day, cfg.time)
      if (t <= now) continue
      out.push({ kind, at: t.toISOString() })
      break
    }
  }
  return out.sort((a, b) => (a.at < b.at ? -1 : 1))
}

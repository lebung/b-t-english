// Dựng các dòng tiến độ giống desktop ghi (progress.record): activity_log + xp_events, lesson_attempts
// Khoá dòng tạo trên điện thoại là 'web:<uuid>' (bảng loại device), desktop nhập như dòng của máy khác
import { localDateKey } from '@core/dates'
import type { PushRow } from './sync'

export const newKey = () => `web:${crypto.randomUUID()}`

// Một dòng đẩy lên
export function rowOf(tbl: string, key: string, data: Record<string, unknown>, now: Date, deleted = false): PushRow {
  return { tbl, row_key: key, data, deleted, client_updated_at: now.toISOString() }
}

export interface ActivityInput {
  module: string
  action: string
  title: string
  ref?: string | null
  /** Kỹ năng tiếng Anh: vocabulary, grammar, reading, listening, speaking, writing… (null nếu không có). */
  skill?: string | null
  minutes?: number
  xp?: number
  score?: number | null
}

// Ghi nhận một hoạt động: activity_log (tính streak, phút học) và xp_events khi có XP
export function activityRows(a: ActivityInput, now: Date, uuid: () => string = newKey): PushRow[] {
  const at = now.toISOString()
  const date = localDateKey(now)
  const xp = Math.max(0, Math.round(a.xp ?? 0))
  const rows: PushRow[] = [
    rowOf(
      'activity_log',
      uuid(),
      {
        module: a.module,
        action: a.action,
        title: a.title.slice(0, 200),
        ref: a.ref ?? null,
        skill: a.skill ?? null,
        minutes: Math.max(1, Math.min(180, Math.round(a.minutes ?? 5))),
        xp,
        date,
        created_at: at,
        score: a.score ?? null,
        source: 'web',
      },
      now,
    ),
  ]
  if (xp > 0)
    rows.push(
      rowOf(
        'xp_events',
        uuid(),
        { amount: xp, source: a.action, skill: a.skill ?? null, ref: a.ref ?? null, date, created_at: at },
        now,
      ),
    )
  return rows
}

export interface AttemptInput {
  module: string
  contentRef: string
  title: string
  score?: number | null
  durationSec?: number
  details?: unknown
  lessonKey?: string | null
}

// Một lần làm bài (lesson_attempts) như desktop
export function attemptRow(a: AttemptInput, now: Date, uuid: () => string = newKey): PushRow {
  const at = now.toISOString()
  return rowOf(
    'lesson_attempts',
    uuid(),
    {
      module: a.module,
      content_ref: a.contentRef,
      title: a.title.slice(0, 200),
      score: a.score ?? null,
      duration_sec: Math.max(0, Math.round(a.durationSec ?? 0)),
      details: a.details === undefined ? null : JSON.stringify(a.details),
      created_at: at,
      ...(a.lessonKey ? { lesson_key: a.lessonKey } : {}),
    },
    now,
  )
}

// Phút học từ số giây (ít nhất 1)
export const minutesOf = (seconds: number) => Math.max(1, Math.round(seconds / 60))

// Giá trị cột JSON: desktop có thể gửi chuỗi JSON hoặc đã parse
export function jsonCol<T = unknown>(v: unknown, fallback: T): T {
  if (v == null) return fallback
  if (typeof v !== 'string') return v as T
  try {
    return JSON.parse(v) as T
  } catch {
    return fallback
  }
}

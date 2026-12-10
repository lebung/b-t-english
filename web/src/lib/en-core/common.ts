// Phần dùng chung của nhóm en-core (từ vựng, ngữ pháp, đọc): đọc cache, dựng dòng tiến độ như desktop
// activity_log giữ số phút lẻ (desktop ghi 0.3 phút cho một từ lưu), skill_levels và learner_mistakes theo khóa tự nhiên
import { CEFR_LEVELS, type Cefr } from '@shared/content'
import type { ActivityType } from '@shared/types'
import { SELF_LEVEL_TO_CEFR } from '@core/cefr'
import { xpForActivity } from '@core/game'
import { activityRows, jsonCol, newKey, rowOf } from '../progress'
import { nextUpdatedAt } from '../review'
import type { PushRow, SyncCache } from '../sync'

export type Skill = 'vocabulary' | 'grammar' | 'reading' | 'listening' | 'writing' | 'speaking'

// Các dòng chưa xóa của một bảng, dạng [khóa, dữ liệu thô]
export function rowsOf(cache: SyncCache | null, tbl: string): [string, Record<string, unknown>][] {
  const out: [string, Record<string, unknown>][] = []
  for (const [key, r] of Object.entries(cache?.rows[tbl] ?? {})) if (!r.deleted) out.push([key, r.data])
  return out
}

// Dữ liệu thô và mốc cập nhật của một dòng
export function rowAt(cache: SyncCache | null, tbl: string, key: string) {
  const r = cache?.rows[tbl]?.[key]
  return r && !r.deleted ? { data: r.data, updatedAt: r.client_updated_at } : null
}

export const s = (v: unknown, fallback = ''): string =>
  typeof v === 'string' ? v : typeof v === 'number' ? String(v) : fallback
export const n = (v: unknown, fallback = 0): number => {
  const x = typeof v === 'number' ? v : Number(v)
  return Number.isFinite(x) ? x : fallback
}
export const nn = (v: unknown): number | null => (v === null || v === undefined || v === '' ? null : n(v, 0))
export const strList = (v: unknown): string[] => {
  const a = jsonCol<unknown>(v, [])
  return Array.isArray(a) ? a.filter((x): x is string => typeof x === 'string') : []
}
export const isCefr = (v: unknown): v is Cefr => CEFR_LEVELS.includes(v as Cefr)

// Dòng sửa một bản ghi đã có: giữ cột lạ, client_updated_at mới hơn bản cũ
export function updateRow(
  cache: SyncCache | null,
  tbl: string,
  key: string,
  patch: Record<string, unknown>,
  now: Date,
  deleted = false,
): PushRow {
  const cur = rowAt(cache, tbl, key)
  return {
    tbl,
    row_key: key,
    data: { ...(cur?.data ?? {}), ...patch },
    deleted,
    client_updated_at: nextUpdatedAt(now, cur?.updatedAt),
  }
}

export interface Activity {
  type: ActivityType
  module: string
  skill: Skill | null
  title: string
  ref?: string | null
  minutes: number
  score?: number
  /** Bỏ qua XP (desktop truyền xpOverride, ví dụ nhập hàng loạt). */
  xp?: number
}

// Ghi nhận như progress.record của desktop: XP theo luật chung, phút giữ số lẻ
export function activity(a: Activity, now: Date, uuid: () => string = newKey): PushRow[] {
  const xp = a.xp ?? xpForActivity(a.type, { score: a.score, minutes: a.minutes })
  const rows = activityRows(
    {
      module: a.module,
      action: a.type,
      title: a.title,
      ref: a.ref ?? null,
      skill: a.skill,
      minutes: a.minutes,
      xp,
      score: a.score ?? null,
    },
    now,
    uuid,
  )
  const first = rows[0]
  if (first) first.data.minutes = Math.max(0, Math.round(a.minutes * 100) / 100)
  return rows
}

export interface SkillLevelView {
  skill: Skill
  cefr: Cefr
  score: number
}

// Trình độ một kỹ năng – nguồn duy nhất của điện thoại (PLAN UX 4.3, p-en-a-13; en-media và en-produce dùng lại hàm
// này). Quy tắc như LearnerService.skillLevels của desktop: dòng skill_levels, chưa có thì theo mức tự đánh giá
// (chưa có mức tự đánh giá thì như desktop coi là beginner → A1). Điểm kẹp 0..100.
export function skillLevel(cache: SyncCache | null, skill: Skill): SkillLevelView {
  const row = rowAt(cache, 'skill_levels', skill)?.data
  if (row && isCefr(row.cefr)) return { skill, cefr: row.cefr, score: Math.min(100, Math.max(0, n(row.score))) }
  const self = s(rowAt(cache, 'user_profile', 'singleton')?.data.self_reported_level)
  const fallback = (SELF_LEVEL_TO_CEFR as Record<string, Cefr>)[self] ?? 'A1'
  return { skill, cefr: fallback, score: 0 }
}

// Cộng điểm kỹ năng (addSkillProgress): đủ 100 thì lên bậc kế
export function skillProgress(
  cache: SyncCache | null,
  skill: Skill,
  delta: number,
  now: Date,
): { row: PushRow; level: SkillLevelView } {
  const cur = skillLevel(cache, skill)
  let score = cur.score + delta
  let cefr = cur.cefr
  if (score >= 100 && cefr !== 'C2') {
    cefr = CEFR_LEVELS[CEFR_LEVELS.indexOf(cefr) + 1] as Cefr
    score -= 100
  }
  score = Math.min(100, Math.max(0, score))
  const row = updateRow(
    cache,
    'skill_levels',
    skill,
    { skill, cefr, score, source: 'progress', estimated: 1, updated_at: now.toISOString() },
    now,
  )
  return { row, level: { skill, cefr, score } }
}

export interface Mistake {
  category: string
  pattern: string
  example?: string
  correction?: string
}

export const mistakeKey = (m: Pick<Mistake, 'category' | 'pattern'>) =>
  `${m.category}:${m.pattern}`.toLowerCase().replace(/\s+/g, ' ').trim().slice(0, 200)

// Ghi lỗi (recordMistake): gộp các lỗi cùng mẫu, đếm thêm vào dòng đã có
export function mistakeRows(cache: SyncCache | null, list: Mistake[], now: Date): PushRow[] {
  const byKey = new Map<string, PushRow>()
  for (const m of list) {
    if (!m.pattern.trim()) continue
    const key = mistakeKey(m)
    const prev = byKey.get(key)
    const base = prev ? prev.data : (rowAt(cache, 'learner_mistakes', key)?.data ?? null)
    const data = {
      ...(base ?? {}),
      category: m.category.slice(0, 40),
      pattern: m.pattern.slice(0, 200),
      pattern_key: key,
      example: (m.example ?? '').slice(0, 300),
      correction: (m.correction ?? '').slice(0, 300),
      count: base ? n(base.count, 1) + 1 : 1,
      last_seen_at: now.toISOString(),
    }
    byKey.set(key, updateRow(cache, 'learner_mistakes', key, data, now))
  }
  return [...byKey.values()]
}

export interface MistakeView {
  category: string
  pattern: string
  example: string
  correction: string
  count: number
  lastSeenAt: string
}

// Lỗi hay gặp nhất trước, cùng số lần thì lỗi mới hơn trước
export function mistakes(cache: SyncCache | null, limit = 100): MistakeView[] {
  return rowsOf(cache, 'learner_mistakes')
    .map(([, d]) => ({
      category: s(d.category),
      pattern: s(d.pattern),
      example: s(d.example),
      correction: s(d.correction),
      count: n(d.count, 1),
      lastSeenAt: s(d.last_seen_at),
    }))
    .sort((a, b) => b.count - a.count || b.lastSeenAt.localeCompare(a.lastSeenAt))
    .slice(0, limit)
}

// Bỏ dấu, chữ thường để tìm kiếm
export const norm = (t: string) => t.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd')

export { jsonCol, newKey, rowOf }

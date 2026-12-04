// Hồ sơ kỹ năng dùng chung cho Viết/Nói/IELTS trên điện thoại: trình độ từng kỹ năng (skill_levels),
// cộng tiến độ kỹ năng như desktop (learner.addSkillProgress) và bộ nhớ lỗi (learner_mistakes)
import { rowOf } from '../progress'
import { rawRow, type PushRow, type SyncCache } from '../sync'

export const CEFR_LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'] as const
export type Cefr = (typeof CEFR_LEVELS)[number]
export type Skill = 'vocabulary' | 'grammar' | 'reading' | 'listening' | 'writing' | 'speaking'

const SELF_LEVEL: Record<string, Cefr> = {
  beginner: 'A1',
  elementary: 'A2',
  intermediate: 'B1',
  upper: 'B2',
  advanced: 'C1',
}

export const asCefr = (v: unknown): Cefr | null => (CEFR_LEVELS.includes(v as Cefr) ? (v as Cefr) : null)

// CEFR tổng của hồ sơ (overall_cefr, không có thì suy từ mức tự đánh giá)
export function overallCefr(cache: SyncCache | null): Cefr {
  const p = cache ? rawRow(cache, 'user_profile', 'singleton') : null
  return asCefr(p?.overall_cefr) ?? SELF_LEVEL[String(p?.self_reported_level ?? '')] ?? 'B1'
}

// Trình độ và điểm 0..100 của một kỹ năng
export function skillLevel(cache: SyncCache | null, skill: Skill): { cefr: Cefr; score: number } {
  const r = cache ? rawRow(cache, 'skill_levels', skill) : null
  const cefr = asCefr(r?.cefr)
  const score = Number(r?.score)
  return cefr
    ? { cefr, score: Number.isFinite(score) ? Math.min(100, Math.max(0, score)) : 0 }
    : { cefr: overallCefr(cache), score: 0 }
}

// Cộng tiến độ kỹ năng: đủ 100 điểm thì lên một bậc CEFR (như desktop)
export function skillProgressRow(cache: SyncCache | null, skill: Skill, delta: number, now: Date): PushRow {
  const cur = skillLevel(cache, skill)
  let score = cur.score + delta
  let cefr = cur.cefr
  if (score >= 100 && cefr !== 'C2') {
    cefr = CEFR_LEVELS[CEFR_LEVELS.indexOf(cefr) + 1] as Cefr
    score -= 100
  }
  const old = cache ? rawRow(cache, 'skill_levels', skill) : null
  return rowOf(
    'skill_levels',
    skill,
    {
      ...(old ?? {}),
      skill,
      cefr,
      score: Math.round(Math.min(100, Math.max(0, score)) * 10) / 10,
      source: 'progress',
      estimated: 1,
      updated_at: now.toISOString(),
    },
    now,
  )
}

export interface MistakeInput {
  category: string
  pattern: string
  example?: string
  correction?: string
}

// Khoá tự nhiên của lỗi như desktop: "category:pattern" viết thường
export const mistakeKey = (category: string, pattern: string) =>
  `${category}:${pattern}`.toLowerCase().replace(/\s+/g, ' ').trim().slice(0, 200)

// Dòng learner_mistakes: cộng dồn số lần nếu đã có
export function mistakeRows(cache: SyncCache | null, list: MistakeInput[], now: Date): PushRow[] {
  const out = new Map<string, PushRow>()
  for (const m of list) {
    if (!m.pattern.trim()) continue
    const key = mistakeKey(m.category, m.pattern)
    const prev = out.get(key)?.data ?? (cache ? rawRow(cache, 'learner_mistakes', key) : null)
    const count = Number(prev?.count)
    out.set(
      key,
      rowOf(
        'learner_mistakes',
        key,
        {
          category: m.category.slice(0, 40),
          pattern: m.pattern.slice(0, 200),
          pattern_key: key,
          example: (m.example ?? '').slice(0, 300),
          correction: (m.correction ?? '').slice(0, 300),
          count: (Number.isFinite(count) && count > 0 ? count : 0) + 1,
          last_seen_at: now.toISOString(),
        },
        now,
      ),
    )
  }
  return [...out.values()]
}

// Lỗi hay lặp nhất dạng "category: pattern (×n)" để gửi vào prompt
export function recurringMistakes(cache: SyncCache | null, limit = 6): string[] {
  const rows = Object.values(cache?.rows.learner_mistakes ?? {})
    .filter((r) => !r.deleted)
    .map((r) => r.data)
  return rows
    .map((d) => ({
      c: String(d.category ?? ''),
      p: String(d.pattern ?? ''),
      n: Number(d.count) || 1,
      at: String(d.last_seen_at ?? ''),
    }))
    .filter((m) => m.p)
    .sort((a, b) => b.n - a.n || b.at.localeCompare(a.at))
    .slice(0, limit)
    .map((m) => `${m.c}: ${m.p} (×${m.n})`)
}

// Mục tiêu IELTS trong hồ sơ
export function targetIelts(cache: SyncCache | null): number | null {
  const p = cache ? rawRow(cache, 'user_profile', 'singleton') : null
  const v = p?.target_ielts
  const n = v == null || v === '' ? NaN : Number(v)
  return Number.isFinite(n) ? n : null
}

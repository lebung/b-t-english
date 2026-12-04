// Phần dùng chung của VOA, truyện tương tác và phòng nghe trên điện thoại: ghi nhận hoạt động như progress.record,
// lưu từ vào kho (vocabulary + review_schedules như vocabHub), yêu thích (favorites), tiến độ kỹ năng (skill_levels)
import { SELF_LEVEL_TO_CEFR } from '@core/cefr'
import { xpForActivity } from '@core/game'
import { newCard } from '@core/srs'
import { CEFR_LEVELS, type Cefr } from '@shared/content'
import type { ActivityType, Skill } from '@shared/types'
import { activityRows, jsonCol, newKey } from '../progress'
import { rawRow, type PushRow, type SyncCache } from '../sync'

// Mốc client_updated_at luôn mới hơn bản đang có (LWW giữ bản mới hơn)
export function stampAfter(now: Date, previous?: string | null): string {
  const prev = previous ? Date.parse(previous) : NaN
  return new Date(Number.isFinite(prev) && prev >= now.getTime() ? prev + 1 : now.getTime()).toISOString()
}

// Mốc của dòng đang có trong cache
export const updatedAtOf = (cache: SyncCache | null, tbl: string, key: string): string | null =>
  cache?.rows[tbl]?.[key]?.client_updated_at ?? null

// Một dòng đẩy lên với mốc mới hơn bản đang có
export function upsertRow(
  cache: SyncCache | null,
  tbl: string,
  key: string,
  data: Record<string, unknown>,
  now: Date,
  deleted = false,
): PushRow {
  return { tbl, row_key: key, data, deleted, client_updated_at: stampAfter(now, updatedAtOf(cache, tbl, key)) }
}

export interface LearningEvent {
  type: ActivityType
  module: string
  skill: Skill | null
  minutes: number
  score?: number
  ref: string
  title: string
}

// Như ProgressService.record: XP theo loại hoạt động (thưởng theo điểm), activity_log + xp_events
export function recordRows(ev: LearningEvent, now: Date, uuid: () => string = newKey): { rows: PushRow[]; xp: number } {
  const xp = xpForActivity(ev.type, { score: ev.score, minutes: ev.minutes })
  const rows = activityRows(
    {
      module: ev.module,
      action: ev.type,
      title: ev.title,
      ref: ev.ref,
      skill: ev.skill,
      minutes: ev.minutes,
      xp,
      score: ev.score ?? null,
    },
    now,
    uuid,
  )
  // Desktop ghi số phút lẻ (0.3 phút cho một từ, 1.5 phút cho một cảnh): giữ đúng như vậy
  const log = rows[0]
  if (log) log.data.minutes = Math.max(0, Math.round(ev.minutes * 10) / 10)
  return { rows, xp }
}

const isCefr = (v: unknown): v is Cefr => typeof v === 'string' && (CEFR_LEVELS as readonly string[]).includes(v)

// Trình độ một kỹ năng: skill_levels, không có thì mức tự đánh giá trong hồ sơ (như learner.skillLevels)
export function skillLevel(cache: SyncCache | null, skill: Skill): { cefr: Cefr; score: number } {
  const row = cache ? rawRow(cache, 'skill_levels', skill) : null
  if (row && isCefr(row.cefr)) return { cefr: row.cefr, score: Number(row.score) || 0 }
  const profile = cache ? rawRow(cache, 'user_profile', 'singleton') : null
  const self = String(profile?.self_reported_level ?? '') as keyof typeof SELF_LEVEL_TO_CEFR
  const overall = profile?.overall_cefr
  return { cefr: SELF_LEVEL_TO_CEFR[self] ?? (isCefr(overall) ? overall : 'A2'), score: 0 }
}

// Như learner.addSkillProgress: cộng điểm trong bậc, đủ 100 thì lên bậc kế
export function skillProgressRows(cache: SyncCache | null, skill: Skill, delta: number, now: Date): PushRow[] {
  const cur = skillLevel(cache, skill)
  let score = cur.score + delta
  let cefr = cur.cefr
  if (score >= 100 && cefr !== 'C2') {
    cefr = CEFR_LEVELS[CEFR_LEVELS.indexOf(cefr) + 1] as Cefr
    score -= 100
  }
  const prev = cache ? rawRow(cache, 'skill_levels', skill) : null
  return [
    upsertRow(
      cache,
      'skill_levels',
      skill,
      {
        ...(prev ?? {}),
        skill,
        cefr,
        score: Math.min(100, Math.max(0, Math.round(score * 10) / 10)),
        source: 'progress',
        estimated: 1,
        updated_at: now.toISOString(),
      },
      now,
    ),
  ]
}

// ——— Kho từ ———
export const wordKey = (w: string) => w.trim().toLowerCase().replace(/\s+/g, ' ')

export interface WordSeed {
  word: string
  ipa?: string
  pos?: string
  meaningVi?: string
  meaningEn?: string
  examples?: string[]
  context?: string
  cefr?: Cefr | null
  topic?: string
  sourceModule: string
  sourceRef: string
}

// Từ đã có trong kho chưa
export const hasWord = (cache: SyncCache | null, word: string): boolean =>
  !!cache && !!rawRow(cache, 'vocabulary', wordKey(word))

const uniq = (xs: string[]) => [...new Set(xs.map((x) => x.trim()).filter(Boolean))]
const fill = (cur: unknown, next: string | undefined) => (typeof cur === 'string' && cur ? cur : (next ?? ''))

/**
 * Lưu từ như vocabHub: từ mới thêm dòng vocabulary + lịch ôn mới; từ đã có chỉ điền chỗ trống và gộp ví dụ.
 * mode 'import' (VOA lưu cả bài) không cộng XP; mode 'save' (lưu từng từ) ghi word_saved +2 XP cho mỗi từ mới.
 */
export function saveWordsRows(
  cache: SyncCache | null,
  seeds: WordSeed[],
  now: Date,
  mode: 'import' | 'save',
  uuid: () => string = newKey,
): { rows: PushRow[]; added: number; merged: number; xp: number } {
  const ts = now.toISOString()
  const rows: PushRow[] = []
  const seen = new Set<string>()
  let added = 0
  let merged = 0
  let xp = 0
  for (const s of seeds) {
    const word = s.word.trim().slice(0, 80)
    if (!word) continue
    const key = wordKey(word)
    if (seen.has(key)) {
      merged++
      continue
    }
    seen.add(key)
    const existing = cache ? rawRow(cache, 'vocabulary', key) : null
    if (existing) {
      merged++
      rows.push(
        upsertRow(
          cache,
          'vocabulary',
          key,
          {
            ...existing,
            ipa: fill(existing.ipa, s.ipa),
            pos: fill(existing.pos, s.pos),
            meaning_vi: fill(existing.meaning_vi, s.meaningVi),
            meaning_en: fill(existing.meaning_en, s.meaningEn),
            examples: JSON.stringify(
              uniq([...jsonCol<string[]>(existing.examples, []), ...(s.examples ?? [])]).slice(0, 8),
            ),
            ...(mode === 'save' ? { context: fill(existing.context, s.context?.slice(0, 500)) } : {}),
            updated_at: ts,
          },
          now,
        ),
      )
      continue
    }
    added++
    rows.push(
      upsertRow(
        cache,
        'vocabulary',
        key,
        {
          word,
          word_key: key,
          ipa: s.ipa ?? '',
          pos: s.pos ?? '',
          meaning_vi: s.meaningVi ?? '',
          meaning_en: s.meaningEn ?? '',
          examples: JSON.stringify(uniq(s.examples ?? []).slice(0, 8)),
          context: mode === 'save' ? (s.context ?? '').slice(0, 500) : '',
          source_module: s.sourceModule,
          source_ref: s.sourceRef,
          collocations: '[]',
          idioms: '[]',
          phrasal_verbs: '[]',
          cefr: s.cefr ?? null,
          topic: (s.topic ?? '').slice(0, 60),
          notes: '',
          is_favorite: 0,
          created_at: ts,
          updated_at: ts,
        },
        now,
      ),
    )
    const card = newCard(now)
    rows.push(
      upsertRow(
        cache,
        'review_schedules',
        key,
        {
          word_key: key,
          state: card.state,
          due_at: card.dueAt,
          stability: card.stability,
          difficulty: card.difficulty,
          reps: card.reps,
          lapses: card.lapses,
          scheduled_days: card.scheduledDays,
          last_review_at: card.lastReviewAt,
          learning_steps: card.learningSteps ?? 0,
        },
        now,
      ),
    )
    if (mode === 'save') {
      const r = recordRows(
        {
          type: 'word_saved',
          module: s.sourceModule,
          skill: 'vocabulary',
          ref: key,
          title: word,
          minutes: 0.3,
        },
        now,
        uuid,
      )
      rows.push(...r.rows)
      xp += r.xp
    }
  }
  return { rows, added, merged, xp }
}

// ——— Yêu thích (favorites: khoá kind:ref) ———
export const favoriteKey = (kind: string, ref: string) => `${kind}:${ref}`

export const isFavorite = (cache: SyncCache | null, kind: string, ref: string): boolean =>
  !!cache && !!rawRow(cache, 'favorites', favoriteKey(kind, ref))

// Các ref đã yêu thích của một loại
export function favoriteRefs(cache: SyncCache | null, kind: string): Set<string> {
  const out = new Set<string>()
  for (const [key, r] of Object.entries(cache?.rows.favorites ?? {})) {
    if (r.deleted) continue
    const k = String(r.data.kind ?? key.split(':')[0])
    if (k === kind) out.add(String(r.data.ref ?? key.slice(kind.length + 1)))
  }
  return out
}

// Bật/tắt yêu thích như settings.toggleFavorite
export function toggleFavoriteRows(
  cache: SyncCache | null,
  kind: string,
  ref: string,
  title: string,
  now: Date,
): { rows: PushRow[]; favorite: boolean } {
  const key = favoriteKey(kind, ref)
  const existing = cache ? rawRow(cache, 'favorites', key) : null
  if (existing) return { rows: [upsertRow(cache, 'favorites', key, existing, now, true)], favorite: false }
  return {
    rows: [
      upsertRow(cache, 'favorites', key, { kind, ref, title: title.slice(0, 200), created_at: now.toISOString() }, now),
    ],
    favorite: true,
  }
}

// Định dạng phút:giây
export function formatDuration(sec: number): string {
  const s = Math.max(0, Math.round(sec))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

export const pct = (v: number | null | undefined) => (v === null || v === undefined ? '—' : `${Math.round(v * 100)}%`)

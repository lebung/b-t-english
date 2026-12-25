import { grammarAnswer } from '@shared/evidence'
import { evidenceRows, withMistakes } from '../evidence'
// Vương quốc ngữ pháp trên điện thoại: độ thành thạo, gợi ý, chấm drill như GrammarService của desktop
// Ghi lesson_attempts, learner_mistakes, skill_levels, activity_log/xp_events giống hệt desktop
import { cefrIndex } from '@core/cefr'
import { CEFR_LEVELS, type Cefr, type GrammarTopic } from '@shared/content'
import grammarJson from '@content/grammar.json'
import { checkAnswer, fillGap, type GrammarExercise } from '@modules/grammar/contract'
import { attemptRow } from '../progress'
import type { PushRow, SyncCache } from '../sync'
import {
  activity,
  jsonCol,
  mistakes,
  n,
  newKey,
  rowsOf,
  s,
  skillLevel,
  skillProgress,
  type SkillLevelView,
} from './common'

export const MASTERY_THRESHOLD = 0.8

export const TOPICS: GrammarTopic[] = (grammarJson as unknown as GrammarTopic[]).map((t) => ({
  ...t,
  exercises: t.exercises.map((e) => ({ ...e, options: e.options ?? [] })),
}))

export const topicById = (id: string) => TOPICS.find((t) => t.id === id) ?? null

export const CASTLE_NAMES: Record<Cefr, string> = {
  A1: 'Thành Nền Móng',
  A2: 'Tháp Thời Gian',
  B1: 'Lâu đài Kết Nối',
  B2: 'Thành trì Chính Xác',
  C1: 'Cung điện Đỉnh Cao',
  C2: 'Vương miện Bậc Thầy',
}

export type TopicStatus = 'new' | 'learning' | 'mastered'

export interface TopicCard {
  id: string
  title: string
  cefr: Cefr
  summaryEn: string
  exerciseCount: number
  mastery: number
  attempts: number
  lastScore: number | null
  lastAt: string | null
  mistakeCount: number
  status: TopicStatus
}

export interface Attempt {
  ref: string
  score: number | null
  correct: number
  total: number
  createdAt: string
}

export interface RecurringMistake {
  pattern: string
  example: string
  correction: string
  count: number
  topicId: string | null
}

export interface Recommendation {
  topicId: string
  title: string
  cefr: Cefr
  reason: 'mistakes' | 'level' | 'next-level' | 'review'
  text: string
}

const statusOf = (mastery: number, attempts: number): TopicStatus =>
  mastery >= MASTERY_THRESHOLD ? 'mastered' : attempts > 0 ? 'learning' : 'new'

const normText = (t: string) =>
  t
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9 ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

// Ánh xạ mẫu lỗi đã ghi sang chủ điểm (chép matchTopic của desktop)
export function matchTopic(pattern: string, topics: GrammarTopic[] = TOPICS): GrammarTopic | null {
  const p = normText(pattern)
  if (!p) return null
  const exact = topics.find((t) => normText(t.title) === p)
  if (exact) return exact
  let best: { topic: GrammarTopic; score: number } | null = null
  for (const t of topics) {
    const key = t.id.replace(/^gr-/, '').replace(/-/g, ' ')
    const words = key.split(' ').filter((w) => w.length > 2)
    if (!words.length) continue
    if (p.includes(key)) return t
    const hits = words.filter((w) => p.includes(w)).length
    const score = hits / words.length
    if (score >= 0.99 && (!best || score > best.score)) best = { topic: t, score }
  }
  return best?.topic ?? null
}

// Mọi lần làm drill ngữ pháp, cũ trước
export function grammarAttempts(cache: SyncCache | null): Attempt[] {
  return rowsOf(cache, 'lesson_attempts')
    .filter(([, d]) => d.module === 'grammar' && s(d.content_ref))
    .map(([, d]) => {
      const det = jsonCol<Record<string, unknown>>(d.details, {})
      return {
        ref: s(d.content_ref),
        score: d.score === null || d.score === undefined ? null : n(d.score),
        correct: n(det?.correct),
        total: n(det?.total),
        createdAt: s(d.created_at),
      }
    })
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
}

export function recurringMistakes(cache: SyncCache | null): RecurringMistake[] {
  return mistakes(cache, 100)
    .filter((m) => m.category === 'grammar')
    .map((m) => ({ ...m, topicId: matchTopic(m.pattern)?.id ?? null }))
}

// Thẻ chủ điểm kèm độ thành thạo (điểm drill tốt nhất)
export function topicCards(cache: SyncCache | null): TopicCard[] {
  const byTopic = new Map<string, Attempt[]>()
  for (const a of grammarAttempts(cache)) byTopic.set(a.ref, [...(byTopic.get(a.ref) ?? []), a])
  const mistakeCounts = new Map<string, number>()
  for (const m of recurringMistakes(cache))
    if (m.topicId) mistakeCounts.set(m.topicId, (mistakeCounts.get(m.topicId) ?? 0) + m.count)
  return TOPICS.map((t) => {
    const rows = byTopic.get(t.id) ?? []
    const mastery = rows.reduce((b, r) => Math.max(b, r.score ?? 0), 0)
    const last = rows[rows.length - 1]
    return {
      id: t.id,
      title: t.title,
      cefr: t.cefr,
      summaryEn: t.summaryEn,
      exerciseCount: t.exercises.length,
      mastery,
      attempts: rows.length,
      lastScore: last?.score ?? null,
      lastAt: last?.createdAt ?? null,
      mistakeCount: mistakeCounts.get(t.id) ?? 0,
      status: statusOf(mastery, rows.length),
    }
  })
}

// Chủ điểm nên học tiếp: lỗi lặp trước, rồi chủ điểm chưa thạo trong trình độ (GrammarService.recommend)
export function recommend(cards: TopicCard[], level: Cefr): Recommendation | null {
  const lvl = cefrIndex(level)
  const open = cards.filter((c) => c.status !== 'mastered')
  const make = (c: TopicCard, reason: Recommendation['reason']): Recommendation => {
    const texts: Record<Recommendation['reason'], string> = {
      mistakes: `Bạn hay mắc lỗi ở chủ điểm này (${c.mistakeCount} lần). Cùng sửa dứt điểm nhé.`,
      level: `Ngữ pháp cốt lõi ở trình độ của bạn (${level}) mà bạn chưa thành thạo.`,
      'next-level': `Bạn đã chinh phục trình độ hiện tại – hãy tiến lên ${c.cefr}.`,
      review: 'Ôn nhanh để giữ kiến thức luôn vững.',
    }
    return { topicId: c.id, title: c.title, cefr: c.cefr, reason, text: texts[reason] }
  }
  const withMistakes = open
    .filter((c) => c.mistakeCount > 0 && cefrIndex(c.cefr) <= lvl + 1)
    .sort((a, b) => b.mistakeCount - a.mistakeCount || cefrIndex(a.cefr) - cefrIndex(b.cefr))
  if (withMistakes[0]) return make(withMistakes[0], 'mistakes')
  const atLevel = open.filter((c) => cefrIndex(c.cefr) <= lvl)
  const started = atLevel.find((c) => c.status === 'learning')
  if (started) return make(started, 'level')
  if (atLevel[0]) return make(atLevel[0], 'level')
  const above = [...open].sort((a, b) => cefrIndex(a.cefr) - cefrIndex(b.cefr))[0]
  if (above) return make(above, 'next-level')
  const stalest = [...cards].sort((a, b) => (a.lastAt ?? '').localeCompare(b.lastAt ?? ''))[0]
  return stalest ? make(stalest, 'review') : null
}

export interface Castle {
  cefr: Cefr
  name: string
  topics: TopicCard[]
  mastered: number
  aboveLevel: boolean
}

export interface Overview {
  level: SkillLevelView
  castles: Castle[]
  recommended: Recommendation | null
  totals: { topics: number; mastered: number; attempts: number; exercises: number }
  recurringMistakes: RecurringMistake[]
}

export function overview(cache: SyncCache | null): Overview {
  const cards = topicCards(cache)
  const level = skillLevel(cache, 'grammar')
  const castles = CEFR_LEVELS.flatMap((cefr) => {
    const topics = cards.filter((c) => c.cefr === cefr)
    if (!topics.length) return []
    return [
      {
        cefr,
        name: CASTLE_NAMES[cefr],
        topics,
        mastered: topics.filter((t) => t.status === 'mastered').length,
        aboveLevel: cefrIndex(cefr) > cefrIndex(level.cefr),
      },
    ]
  })
  return {
    level,
    castles,
    recommended: recommend(cards, level.cefr),
    totals: {
      topics: cards.length,
      mastered: cards.filter((c) => c.status === 'mastered').length,
      attempts: cards.reduce((a, c) => a + c.attempts, 0),
      exercises: cards.reduce((a, c) => a + c.exerciseCount, 0),
    },
    recurringMistakes: recurringMistakes(cache).slice(0, 6),
  }
}

// Chủ điểm kế tiếp chưa thạo (sau chủ điểm hiện tại)
export function nextTopic(cards: TopicCard[], id: string): TopicCard | null {
  const idx = TOPICS.findIndex((t) => t.id === id)
  const after = TOPICS.slice(idx + 1)
  const pick = after.find((t) => cards.find((c) => c.id === t.id)?.status !== 'mastered') ?? after[0]
  return pick ? (cards.find((c) => c.id === pick.id) ?? null) : null
}

export interface DrillAnswer {
  exercise: GrammarExercise
  given: string
}

export interface SubmitResult {
  rows: PushRow[]
  score: number
  correct: number
  total: number
  previousMastery: number
  mastery: number
  masteredNow: boolean
  xp: number
  skill: SkillLevelView
  mistakesRecorded: number
}

// Chấm một lượt drill và dựng các dòng như GrammarService.submit
export function submitRows(
  cache: SyncCache | null,
  topic: GrammarTopic,
  answers: DrillAnswer[],
  durationSecIn: number,
  now: Date,
  uuid: () => string = newKey,
): SubmitResult {
  const wrong = answers.filter((a) => !checkAnswer(a.exercise, a.given))
  const total = answers.length
  const correct = total - wrong.length
  const score = total ? correct / total : 0
  const previousMastery = topicCards(cache).find((c) => c.id === topic.id)?.mastery ?? 0
  const durationSec = Math.round(Math.min(4 * 3600, Math.max(0, durationSecIn)))
  const rows: PushRow[] = [
    attemptRow(
      {
        module: 'grammar',
        contentRef: topic.id,
        title: topic.title,
        score,
        durationSec,
        details: { correct, total, wrong: wrong.map((w) => w.exercise.id) },
      },
      now,
      uuid,
    ),
  ]
  const recorded = wrong.slice(0, 10)
  rows.push(
    ...evidenceRows(
      cache,
      answers.filter((a) => !recorded.includes(a)).map((a) => grammarAnswer(topic.id, a.exercise, !wrong.includes(a))),
      now,
      rows[0]!.row_key,
    ),
    ...withMistakes(
      cache,
      recorded.map((w) => ({
        draft: grammarAnswer(topic.id, w.exercise, false),
        category: 'grammar',
        pattern: topic.title,
        example: `${w.exercise.prompt} → ${w.given || '(blank)'}`,
        correction: w.exercise.type === 'gap' ? fillGap(w.exercise.prompt, w.exercise.answer) : w.exercise.answer,
      })),
      now,
      rows[0]!.row_key + ':mistake',
    ),
  )
  const minutes = Math.max(1, Math.min(30, durationSec ? durationSec / 60 : total * 0.4))
  const act = activity(
    { type: 'grammar_done', module: 'grammar', skill: 'grammar', minutes, score, ref: topic.id, title: topic.title },
    now,
    uuid,
  )
  rows.push(...act)
  const delta = total < 3 ? 0.5 : Math.min(3, Math.max(0.5, 0.5 + 2.5 * score * Math.min(1, total / 6)))
  const skill = skillProgress(cache, 'grammar', Math.round(delta * 10) / 10, now)
  rows.push(skill.row)
  const mastery = Math.max(previousMastery, score)
  return {
    rows,
    score,
    correct,
    total,
    previousMastery,
    mastery,
    masteredNow: previousMastery < MASTERY_THRESHOLD && mastery >= MASTERY_THRESHOLD,
    xp: n(act[1]?.data.amount),
    skill: skill.level,
    mistakesRecorded: recorded.length,
  }
}

// Bài tập AI (grammar.exercises) thành bài drill có id riêng như desktop
export function aiExercises(
  topicId: string,
  list: { type: 'mcq' | 'gap'; prompt: string; options: string[]; answer: string; explanation: string }[],
  now: Date,
): GrammarExercise[] {
  const stamp = now.getTime().toString(36)
  return list.map((e, i) => ({
    id: `ai-${topicId}-${stamp}-${i + 1}`,
    type: e.type,
    prompt: e.prompt,
    options: e.type === 'mcq' ? e.options : [],
    answer: e.answer,
    explanation: e.explanation,
  }))
}

// Lỗi ngữ pháp gần nhất để AI nhắm vào (như prompt desktop)
export function mistakeHints(cache: SyncCache | null): string[] {
  return recurringMistakes(cache)
    .slice(0, 3)
    .map((m) => `${m.pattern}${m.correction ? ` (e.g. ${m.correction})` : ''}`)
}

export { checkAnswer, fillGap, type GrammarExercise }

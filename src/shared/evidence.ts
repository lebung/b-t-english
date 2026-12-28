import { hashString } from '../core/dates'
import type { AppMode } from './types'

export type Method = 'listen' | 'read' | 'speak' | 'write' | 'choose' | 'type' | 'review' | 'test'
export type Basis = 'answer' | 'junit' | 'measurement' | 'ai' | 'self'
export interface Evidence {
  id: string
  at: string
  mode: AppMode
  skill: string
  method: Method
  source: string
  ref: string
  target: string
  outcome: 'correct' | 'wrong' | 'partial' | 'practiced'
  score?: number | null
  basis: Basis
  novel: boolean
  mistake?: string | null
  baseline?: number | null
}
export type Draft = Omit<Evidence, 'id' | 'at' | 'novel'>
export type EvidenceState = 'verified' | 'reinforce' | 'stuck' | 'practiced'

export function answer(
  source: string,
  skill: string,
  method: Method,
  ref: string,
  target: string,
  score: number | null,
  basis: Basis = 'answer',
  mode: AppMode = 'english',
): Draft {
  const outcome = score === null ? 'practiced' : score === 1 ? 'correct' : score === 0 ? 'wrong' : 'partial'
  return { source, skill, method, ref, target, score, basis, mode, outcome }
}

const objective = (e: Evidence) => e.basis === 'answer' || e.basis === 'junit' || e.basis === 'measurement'
const failed = (e: Evidence) => e.outcome === 'wrong' || e.outcome === 'partial'
function groups(events: readonly Evidence[], now = Infinity) {
  const byTarget = new Map<string, Evidence[]>()
  const ids = new Set<string>()
  for (const e of events) {
    if (ids.has(e.id) || !(Date.parse(e.at) <= now)) continue
    ids.add(e.id)
    const list = byTarget.get(e.target) ?? []
    list.push(e)
    byTarget.set(e.target, list)
  }
  for (const list of byTarget.values())
    list.sort((a, b) => Date.parse(a.at) - Date.parse(b.at) || a.id.localeCompare(b.id))
  return byTarget
}

// Chỉ câu khác, đúng khách quan và muộn hơn mới gỡ lỗi.
function unresolved(list: Evidence[]) {
  const open: Evidence[] = []
  let latest: Evidence | undefined
  let other: Evidence | undefined
  for (let i = list.length - 1; i >= 0; i--) {
    const e = list[i]!
    if (e.outcome === 'correct' && objective(e)) {
      if (!latest) latest = e
      else if (latest.ref !== e.ref && !other) other = e
    }
    if (failed(e)) {
      const fix = latest?.ref === e.ref ? other : latest
      if (!fix || Date.parse(fix.at) <= Date.parse(e.at)) open.push(e)
    }
  }
  return open.reverse()
}

export function openMistakes(events: readonly Evidence[]): Evidence[] {
  return [...groups(events).values()].flatMap(unresolved)
}

export function evidenceState(events: readonly Evidence[], now: Date): Map<string, EvidenceState> {
  const result = new Map<string, EvidenceState>()
  for (const [target, list] of groups(events, now.getTime())) {
    const after = Date.parse(list[0]!.at) + 86_400_000
    const open = unresolved(list)
    const correct = list.filter((e) => e.outcome === 'correct' && objective(e))
    const seen = new Set<string>()
    const verified = list.some((e) => {
      const first = !seen.has(e.ref)
      seen.add(e.ref)
      return first && e.novel && objective(e) && e.outcome === 'correct' && Date.parse(e.at) >= after
    })
    result.set(
      target,
      open.length > 1
        ? 'stuck'
        : open.length
          ? 'reinforce'
          : verified
            ? 'verified'
            : correct.length
              ? 'reinforce'
              : 'practiced',
    )
  }
  return result
}

// Mẫu AI có thể chứa cả câu người học viết. Chỉ dùng mã để nối với sổ lỗi.
export const patternKey = (category: string, pattern: string) =>
  `${category}:${pattern}`.toLowerCase().replace(/\s+/g, ' ').trim().slice(0, 200)
export const patternId = (key: string) =>
  'mistake:' + hashString(key).toString(36) + '-' + hashString([...key].reverse().join('')).toString(36)

export function grammarAnswer(topic: string, exercise: { id: string; type: string }, correct: boolean): Draft {
  return answer(
    'grammar',
    'grammar',
    exercise.type === 'mcq' ? 'choose' : 'type',
    topic + ':' + exercise.id,
    'grammar:' + topic,
    Number(correct),
    exercise.id.startsWith('ai-') ? 'ai' : 'answer',
  )
}
// Dùng chung mã câu giữa bài học và chặng kiểm tra.
export function lessonCheckRef(lesson: string, id: string) {
  return { skill: 'reading', ref: lesson + ':check:' + id, target: 'course:' + lesson + ':reading' }
}

export function courseAnswer(
  lesson: string,
  step: string,
  item: number | string,
  audio: boolean,
  correct: boolean | null,
): Draft {
  if (typeof item === 'string') {
    const { skill, ref, target } = lessonCheckRef(lesson, item)
    return answer(
      'course',
      skill,
      'choose',
      ref,
      target,
      correct === null ? null : Number(correct),
      correct === null ? 'self' : 'answer',
    )
  }
  const method =
    step === 'listen'
      ? audio
        ? 'listen'
        : 'read'
      : step === 'speak'
        ? 'speak'
        : step === 'learn' || step === 'words'
          ? 'read'
          : 'choose'
  const skill =
    method === 'listen'
      ? 'listening'
      : method === 'read'
        ? 'reading'
        : method === 'speak'
          ? 'speaking'
          : step === 'build'
            ? 'grammar'
            : 'vocabulary'
  return answer(
    'course',
    skill,
    method,
    [lesson, step, method, item].join(':'),
    'course:' + lesson + ':' + skill,
    correct === null ? null : Number(correct),
    correct === null ? 'self' : 'answer',
  )
}
export function unitAnswers(unit: string, results: { id: string; correct: boolean }[]): Draft[] {
  return results.map((q) => {
    const skill = q.id.startsWith('g-') ? 'grammar' : 'vocabulary'
    return answer('checkpoint', skill, 'choose', q.id, 'unit:' + unit + ':' + skill, Number(q.correct))
  })
}

export function comprehension(
  source: 'reading' | 'cinema',
  id: string,
  correct: boolean[],
  choice?: { quality: 'great' | 'ok' | 'awkward' } | null,
): Draft[] {
  const basis = id.startsWith('ai-') ? 'ai' : 'answer'
  const skill = source === 'reading' ? 'reading' : 'listening'
  const items = correct.map((ok, i) =>
    answer(source, skill, source === 'reading' ? 'read' : 'choose', id + ':' + i, source + ':' + id, Number(ok), basis),
  )
  if (choice)
    items.push(
      answer(
        source,
        skill,
        'choose',
        id + ':choice',
        source + ':' + id,
        choice.quality === 'great' ? 1 : choice.quality === 'ok' ? 0.6 : 0,
        basis,
      ),
    )
  return items
}
export function production(
  skill: 'writing' | 'speaking',
  prompt: string | null,
  basis: Basis,
  score: number | null,
): Draft {
  const ref = prompt || 'free'
  return {
    ...answer(skill, skill, skill === 'writing' ? 'write' : 'speak', ref, skill + ':' + ref, null, basis),
    score,
  }
}

// Người học xóa một lỗi khỏi danh sách: nhật ký chỉ thêm nên ghi một mốc, các lượt trước mốc không đếm nữa
export const MISTAKE_RESET = 'mistake-reset'
export function mistakeReset(key: string): Draft {
  const id = patternId(key)
  return { ...answer(MISTAKE_RESET, 'writing', 'write', id, id, null, 'self'), mistake: id }
}

export interface MistakeStats {
  total: number
  baseline: number
}
export function mistakeTotal(stats: MistakeStats, count: number) {
  return Math.max(count, stats.baseline + stats.total)
}

// Tổng gửi đi đôi khi đã gồm sự kiện máy này chưa kịp kéo.
export function mistakeDraft(
  key: string,
  stats: MistakeStats,
  count: number,
  projected: number,
  original?: Draft,
): Draft {
  const mistake = patternId(key)
  return {
    ...(original ?? answer('correction', 'writing', 'write', crypto.randomUUID(), mistake, 0, 'ai')),
    mistake,
    baseline: Math.max(stats.baseline, count - projected),
  }
}

export function stamp(draft: Draft, id: string, at: string, novel: boolean) {
  return { ...draft, id, at, novel: Number(novel) }
}

export function bookQuiz(id: string, idx: number, correct: boolean[]) {
  const target = 'book:' + hashString(id)
  return correct.map((value, i) =>
    answer('book', 'reading', 'read', target + ':' + idx + ':' + i, target, Number(value), 'ai'),
  )
}

export function retelling(id: string, score: number): Draft {
  const ref = id.startsWith('book:') ? 'book:' + hashString(id) : id
  return { ...answer('retell', 'reading', 'write', ref, 'reading:' + ref, null, 'ai'), score }
}

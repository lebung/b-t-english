import { answer, MISTAKE_RESET, mistakeTotal, patternId, stableHash, type Evidence } from '@shared/evidence'
import type { MasteryDetail, MasteryOverview, MasteryTopic, Mistake, RetryQuiz } from '@shared/mastery'
import { addDays, hashString, localDateKey, parseDateKey } from './dates'
import { questionInfo, questionKey, questions, topicOf } from './masteryTopics'
import { questionById, quizItem, type Question } from './questionBank'

export interface MistakeNote {
  pattern_key: string
  pattern: string
  example: string
  correction: string
  count: number
  last_seen_at: string
}

type Attempt = { e: Evidence; fresh: boolean }
type Group = {
  topic: MasteryTopic
  after: number
  attempts: Attempt[]
  recent: boolean[]
  fresh: boolean[]
  errors: Set<string>
}
type ErrorEntry = { e: Evidence; group: Group; times: number; time: number }

const order = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0)
const priority = { stuck: 0, reinforce: 1, verified: 2, practiced: 3 }
const success = (xs: boolean[]) => xs.filter(Boolean).length / xs.length
const verified = (xs: boolean[]) => xs.length >= 3 && success(xs) >= 0.8

function finish({ topic: t, recent, fresh, after, errors }: Group, now: Date) {
  t.openMistakes = errors.size
  if (!t.answered) return
  if (errors.size >= 2 && success(recent) < 0.6) t.state = 'stuck'
  else if (verified(fresh)) {
    t.state = 'verified'
    t.need = null
    return
  } else t.state = 'reinforce'
  if (errors.size) t.need = { kind: 'fix', count: errors.size }
  else if (now.getTime() < after) t.need = { kind: 'wait', date: localDateKey(new Date(after)) }
  else {
    let count = 0
    for (let next = fresh; !verified(next); next = [...next, true].slice(-5)) count++
    t.need = { kind: 'fresh', count }
  }
}

function normalize(e: Evidence): Evidence {
  if (e.score != null && !Number.isFinite(e.score)) return { ...e, outcome: 'practiced' }
  // Chép chính tả lệch một hai chữ vẫn là nghe được câu.
  if (e.target === 'listening:dictation' && e.outcome === 'partial' && e.score! >= 0.8)
    return { ...e, outcome: 'correct' }
  if (e.basis !== 'measurement') return e
  if (e.target !== 'listening:shadow' || e.score == null || e.score < 0 || e.score > 1)
    return { ...e, outcome: 'practiced' }
  return { ...e, outcome: e.score >= 0.8 ? 'correct' : 'wrong' }
}

// Đề thi và bài xếp lớp cố ý hỏi quá sức, thẻ từ quên đã có lịch ôn riêng: không thành lỗi cần sửa.
const notMistake = new Set(['placement', 'ielts', 'review'])

function alternatives({ group, e }: ErrorEntry, seen: Set<string>, limit: number) {
  const items: Question[] = []
  for (const q of questions(group.topic.id, seen)) {
    if (questionKey(q.ref) === questionKey(e.ref)) continue
    items.push(q)
    if (items.length === limit) break
  }
  return items
}

function aiMistakes(events: Evidence[], notes: MistakeNote[], fixed: Set<string>, since: number, now: number) {
  const patterns = new Map<string, { last: Evidence; total: number; baseline: number }>()
  const resets = new Map<string, number>()
  const feedback: number[] = []
  for (const e of events) {
    const key = e.mistake ?? e.target
    if (e.source === MISTAKE_RESET) resets.set(key, Date.parse(e.at))
    if (e.basis === 'ai' && (e.source === 'writing' || e.source === 'speaking') && !key.startsWith('mistake:'))
      feedback.push(Date.parse(e.at))
  }
  for (const e of events) {
    const key = e.mistake ?? e.target
    if (!/^mistake:[a-z0-9]{1,7}-[a-z0-9]{1,7}$/.test(key) || Date.parse(e.at) <= (resets.get(key) ?? -Infinity))
      continue
    const prev = patterns.get(key)
    patterns.set(key, {
      last: e,
      total: (prev?.total ?? 0) + 1,
      baseline: Math.max(prev?.baseline ?? 0, e.baseline ?? 0),
    })
  }
  const ledger = new Map(notes.map((n) => [patternId(n.pattern_key), n]))
  const open = new Map<string, Mistake>()
  for (const id of new Set([...ledger.keys(), ...patterns.keys()])) {
    const stats = patterns.get(id)
    const last = stats?.last
    // Sổ lỗi ngữ pháp cũng chứa kết quả trắc nghiệm đã tính trong nhóm.
    if (last && !last.target.startsWith('mistake:')) continue
    const note = ledger.get(id)
    const at = Date.parse(note?.last_seen_at ?? '')
    const live = at <= now && at > (resets.get(id) ?? -Infinity) ? note : undefined
    const lastAt = last && (!live || Date.parse(last.at) >= at) ? last.at : live?.last_seen_at
    if (!lastAt) continue
    const time = Date.parse(lastAt)
    let lo = 0,
      hi = feedback.length
    while (lo < hi) {
      const mid = (lo + hi) >>> 1
      if (feedback[mid]! <= time) lo = mid + 1
      else hi = mid
    }
    const cleanSince = feedback.length - lo
    if (cleanSince >= 3) {
      if (feedback[lo + 2]! >= since) fixed.add(id)
      continue
    }
    const skill = last?.skill === 'speaking' ? 'speaking' : 'writing'
    open.set(id, {
      id,
      skill,
      topicId: null,
      title: live?.pattern ? { en: live.pattern, vi: live.pattern } : { en: 'AI feedback', vi: 'Nhận xét AI' },
      prompt: live?.example || null,
      correction: live?.correction || null,
      explain: null,
      source: 'ai',
      times: mistakeTotal(stats ?? { total: 0, baseline: 0 }, Number(live?.count) || 0),
      lastAt,
      cleanSince,
      cleanNeeded: 3,
      retry: false,
      to: last?.source === 'tutor' ? '/tutor' : '/' + skill,
    })
  }
  return open
}

export function mastery(
  input: readonly Evidence[],
  now: Date,
  notes: MistakeNote[] = [],
  route: (to: string) => string = (to) => to,
) {
  const since = now.getTime() - 7 * 86400000
  const groups = new Map<string, Group>()
  const seen = new Set<string>()
  const ids = new Set<string>()
  const errors = new Map<string, ErrorEntry>()
  const byTarget = new Map<string, Set<string>>()
  const fixed = new Set<string>()
  const ai: Evidence[] = []
  const retries = new Map<string, number>()
  const timeline = []
  for (const e of input) {
    if (e.mode !== 'english' || typeof e.ref !== 'string' || !e.ref || typeof e.target !== 'string' || !e.id) continue
    const time = Date.parse(e.at)
    if (time <= now.getTime()) timeline.push({ e: normalize(e), time })
  }
  timeline.sort((a, b) => a.time - b.time || order(a.e.id, b.e.id) || order(a.e.outcome, b.e.outcome))
  for (const { e, time } of timeline) {
    if (ids.has(e.id)) continue
    ids.add(e.id)
    if (e.mistake || e.target.startsWith('mistake:') || e.basis === 'ai') ai.push(e)
    const t = topicOf(e)
    if (!t) continue
    let group = groups.get(t.id)
    if (!group) {
      group = {
        topic: {
          ...t,
          state: 'practiced',
          need: { kind: 'objective' },
          lastAt: e.at,
          answered: 0,
          correct: 0,
          openMistakes: 0,
        },
        after: parseDateKey(addDays(localDateKey(new Date(time)), 1)).getTime(),
        recent: [],
        fresh: [],
        attempts: [],
        errors: new Set(),
      }
      groups.set(t.id, group)
    }
    const { topic, recent, fresh } = group
    topic.lastAt = e.at
    topic.to = t.to && route(t.to)
    const key = questionKey(e.ref)
    const first = !seen.has(key) && e.novel === true
    seen.add(key)
    group.attempts.push({ e, fresh: first })
    const objective = (e.basis === 'answer' || e.basis === 'measurement') && e.outcome !== 'practiced'
    const correct = e.outcome === 'correct'
    if (objective) {
      topic.answered++
      topic.correct += Number(correct)
      recent.push(correct)
      if (recent.length > 5) recent.shift()
      if (first && time >= group.after) {
        fresh.push(correct)
        if (fresh.length > 5) fresh.shift()
      }
    }
    const retry = e.source === 'retry' ? e.id.split(':')[1] : undefined
    if (retry) {
      retries.set(retry, (retries.get(retry) ?? 0) + 1)
      ids.add(e.id.split(':', 4).join(':'))
    }
    if (objective && correct) {
      const close = (id: string) => {
        const error = errors.get(id)
        if (!error || error.time >= time || questionKey(error.e.ref) === key) return
        if (error.e.target !== e.target && error.group !== group) return
        error.group.errors.delete(id)
        byTarget.get(error.e.target)?.delete(id)
        errors.delete(id)
        if (time >= since) fixed.add(id)
      }
      byTarget.get(e.target)?.forEach(close)
      if (retry) close(retry)
    } else if (objective && !notMistake.has(e.source) && (e.outcome === 'wrong' || (e.score ?? 0) < 0.6)) {
      const id = 'err-' + stableHash(JSON.stringify([e.target, e.ref]))
      const times = (errors.get(id)?.times ?? 0) + 1
      errors.set(id, { e, group, times, time })
      group.errors.add(id)
      const list = byTarget.get(e.target) ?? new Set<string>()
      list.add(id)
      byTarget.set(e.target, list)
    }
  }
  for (const [id, g] of groups) {
    // Mới chỉ gặp trong bài xếp lớp thì chưa phải chủ đề đang học.
    if (g.attempts.every(({ e }) => e.source === 'placement')) groups.delete(id)
    else finish(g, now)
  }
  const topics = [...groups.values()]
    .map((g) => g.topic)
    .sort((a, b) => priority[a.state] - priority[b.state] || order(b.lastAt, a.lastAt) || order(a.id, b.id))
  const aiOpen = aiMistakes(ai, notes, fixed, since, now.getTime())
  const mistake = (id: string): Mistake => {
    const note = aiOpen.get(id)
    if (note) return note
    const entry = errors.get(id)!
    const {
      e,
      group: { topic },
      times,
    } = entry
    const to = topicOf(e)!.to
    return {
      id,
      skill: topic.skill,
      topicId: topic.id,
      title: topic.title,
      ...questionInfo(e),
      source: 'answer',
      times,
      lastAt: e.at,
      cleanSince: 0,
      cleanNeeded: 0,
      retry: alternatives(entry, seen, 1).length > 0,
      to: to && route(to),
    }
  }
  const sorted = (keys: Iterable<string>, limit = 20) =>
    [...keys]
      .sort((a, b) => {
        const x = errors.get(a) ?? aiOpen.get(a)!
        const y = errors.get(b) ?? aiOpen.get(b)!
        return y.times - x.times || order('e' in y ? y.e.at : y.lastAt, 'e' in x ? x.e.at : x.lastAt) || order(a, b)
      })
      .slice(0, limit)
      .map(mistake)

  function retry(id: string): RetryQuiz | null {
    const entry = errors.get(id)
    if (!entry) return null
    const items = alternatives(entry, seen, 3).map(quizItem)
    if (!items.length) return null
    const token = hashString(entry.e.id + ':' + (retries.get(id) ?? 0)).toString(36)
    const run = [token, ...items.map((q) => q.id)].join(',')
    return { run, items, mistake: mistake(id) }
  }
  function retryAnswer(id: string, run: string, item: string, choice: number) {
    const prefix = 'retry:' + id + ':' + run + ':'
    const eventId = prefix + item
    const items = run.split(',').slice(1)
    if (!items.includes(item) || ids.has(eventId)) return null
    // Câu đầu có thể đã gỡ lỗi. Cho phép hoàn tất đúng bộ câu đã bắt đầu.
    if (!items.some((q) => ids.has(prefix + q)) && retry(id)?.run !== run) return null
    const q = questionById(item)
    if (!q || !Number.isInteger(choice) || !q.options[choice]) return null
    const draft = answer('retry', q.skill, 'choose', q.ref, q.target, Number(q.answer === choice))
    // Hai máy ngoại tuyến có thể nộp cùng câu ở hai thời điểm với kết quả khác nhau.
    const suffix = now.getTime().toString(36) + '-' + draft.outcome
    return { id: eventId + ':' + suffix, draft, novel: !seen.has(questionKey(q.ref)) }
  }
  function detail(id: string): MasteryDetail | null {
    const g = groups.get(id)
    if (!g) return null
    return {
      topic: g.topic,
      mistakes: sorted(g.errors),
      attempts: g.attempts
        .slice(-30)
        .reverse()
        .map(({ e, fresh }) => ({
          id: e.id,
          at: e.at,
          outcome: e.outcome,
          basis: e.basis === 'junit' ? 'answer' : e.basis,
          fresh,
          prompt: questionInfo(e).prompt,
        })),
    }
  }
  function overview(): MasteryOverview {
    // Lỗi sửa được ngay đứng trước, vẫn chừa chỗ cho nhận xét của AI.
    const answers = sorted(errors.keys(), 20 - Math.min(5, aiOpen.size))
    return {
      topics,
      mistakes: [...answers, ...sorted(aiOpen.keys(), 20 - answers.length)],
      fixedThisWeek: fixed.size,
    }
  }
  return { overview, detail, retry, retryAnswer, topics, seen, canDismiss: (id: string) => aiOpen.has(id) }
}

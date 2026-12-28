import { answer, type Evidence } from '@shared/evidence'
import type { SessionLeg, SessionCheck } from '@shared/session'
import { hashString, parseDateKey } from './dates'
import { mastery } from './mastery'
import { questions, questionKey, topicOf } from './masteryTopics'
import { byLesson, lessons, questionById, quizItem, wordQuestion, type Question } from './questionBank'

const source = 'session-check'

export function checkHistory(date: string, events: Evidence[]) {
  const prefix = source + ':' + date + ':'
  const today = events
    .filter((e) => e.mode === 'english' && e.source === source && e.id.startsWith(prefix))
    .sort((a, b) => a.at.localeCompare(b.at) || a.id.localeCompare(b.id))
  const start = parseDateKey(date).getTime()
  // Lượt trong ngày không đảo câu, kể cả lúc vừa làm xong bài đọc.
  const past = events.filter((e) => e.mode === 'english' && Date.parse(e.at) < start)
  return {
    today,
    past,
    events,
    started: today.length > 0,
    skipped: today.some((e) => e.basis === 'self' && e.ref === 'skip'),
  }
}
export type CheckHistory = ReturnType<typeof checkHistory>

function candidates(date: string, legs: SessionLeg[], past: Evidence[]) {
  const pool = new Map<string, Question>()
  const include = (items: Question[]) => items.forEach((q) => pool.set(q.id, q))
  for (const { module, contentRef } of legs) {
    if (!contentRef) continue
    include(byLesson.get(contentRef) ?? [])
    if (module === 'journey') {
      const lesson = lessons.find((l) => l.id === contentRef)
      for (const w of lesson?.vocabulary ?? []) include(wordQuestion(w))
    }
  }
  const { topics, seen } = mastery(past, parseDateKey(date))
  const waiting = new Set(topics.filter((t) => t.state !== 'verified').map((t) => t.id))
  const rank = (q: Question) => (seen.has(questionKey(q.ref)) ? 2 : waiting.has(topicOf(q)?.id ?? '') ? 0 : 1)
  for (const t of topics) {
    if (!waiting.has(t.id)) continue
    if (t.openMistakes && t.to?.startsWith('/journey/course/')) include(byLesson.get(t.to.split('/').at(-1)!) ?? [])
    let count = [...pool.values()].filter((q) => rank(q) === 0).length
    if (count >= 3) break
    for (const q of questions(t.id, seen)) {
      if (rank(q) === 2 && pool.size >= 5) break
      if (pool.has(q.id)) continue
      pool.set(q.id, q)
      if (rank(q) === 0 && ++count >= 5) break
    }
    if (count >= 3) break
  }
  return [...pool.values()]
    .sort((a, b) => rank(a) - rank(b) || hashString(date + a.id) - hashString(date + b.id) || a.id.localeCompare(b.id))
    .slice(0, 5)
}

// Mã câu ngắn trong sự kiện đầu giữ nguyên bộ câu qua đổi phút, kể cả trên máy khác.
export function checkForDay(date: string, legs: SessionLeg[], history: CheckHistory, enabled: boolean): SessionCheck {
  const result: SessionCheck = { date, items: [], answers: {} }
  if (!enabled) return result
  const first = history.today[0]
  let items: Question[]
  if (first) {
    const ids = first.id.split(':')[2]?.split(',') ?? []
    if (new Set(ids).size !== ids.length || ids.length > 5) return result
    items = ids.flatMap((id) => questionById(id) ?? [])
  } else items = candidates(date, legs, history.past)
  if (items.length < 3 || items.length > 5) return result
  for (const q of items) {
    const id = date + ':' + q.id
    result.items.push({ ...quizItem(q), id, target: q.target })
    const e = history.today.find((e) => e.ref === q.ref && e.target === q.target && e.basis === 'answer')
    if (e) {
      const choice = Number(e.id.split(':')[4])
      result.answers[id] =
        e.outcome === 'correct' ? q.answer : Number.isInteger(choice) && q.options[choice] ? choice : -1
    }
  }
  return result
}

export function checkEvent(check: SessionCheck, history: CheckHistory, id: string, choice?: number) {
  if (!check.items.length || check.items.every((q) => check.answers[q.id] !== undefined)) return null
  const ids = check.items.map((q) => q.id.split(':')[1]).join(',')
  const prefix = [source, check.date, ids].join(':') + ':'
  // Đã bỏ qua mà mở lại thì vẫn trả lời được; trả lời đủ câu là xong
  if (id === 'check' && choice === undefined)
    return history.skipped
      ? null
      : {
          id: prefix + 'skip',
          draft: answer(source, 'review', 'choose', 'skip', 'session:' + check.date, null, 'self'),
          novel: false,
        }
  const item = check.items.find((q) => q.id === id)
  if (
    !item ||
    choice === undefined ||
    !Number.isInteger(choice) ||
    !item.options[choice] ||
    check.answers[id] !== undefined
  )
    return null
  const q = questionById(id.split(':')[1]!)!
  const draft = answer(source, q.skill, 'choose', q.ref, q.target, Number(choice === q.answer))
  return {
    id: prefix + q.id + ':' + draft.outcome,
    draft,
    novel: !history.events.some((e) => e.mode === 'english' && questionKey(e.ref) === questionKey(q.ref)),
  }
}

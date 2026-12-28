import type { PlanLesson } from '@shared/types'
import {
  CHECK_MINUTES,
  sessionLegKind,
  sessionTopic,
  type LearningSession,
  type SessionLeg,
  type SessionMinutes,
} from '@shared/session'
import { reviewGoalMet } from './roadmap'
import { checkForDay, type CheckHistory } from './sessionCheck'

type Activity = { module: string; action: string; ref: string }
export function lessonDone(
  module: string,
  ref: string | null,
  title: string,
  activity: Activity[],
  due: number,
  attempts: Set<string>,
) {
  if (module === 'vocabulary') {
    const count = (action: string) => activity.filter((a) => a.action === action).length
    return /review/i.test(title) ? reviewGoalMet(title, count('review_done'), due) : count('word_saved') >= 10
  }
  if (!ref) return false
  if (module === 'journey' || module === 'voa') return attempts.has(module + ':' + ref)
  return activity.some((a) => a.module === module && a.ref === ref)
}

type Row = Pick<PlanLesson, 'title' | 'estimatedMinutes' | 'status' | 'contentRef'> & {
  key: string
  module: string
  route: string
}

// Kế hoạch cũ hoặc từ máy khác có thể dài hơn mức trên máy này. Chỉ lọc khi xem.
export function sessionView(date: string, minutes: SessionMinutes, rows: Row[], history: CheckHistory) {
  const order = ['review', 'input', 'output']
  const legs: SessionLeg[] = []
  let left = minutes - rows.reduce((n, r) => n + (r.status === 'todo' ? 0 : r.estimatedMinutes), 0)
  if (history.started) left -= CHECK_MINUTES
  for (const row of rows) {
    const kind = sessionLegKind(row.module)
    if (!kind) continue
    if (row.status === 'todo') {
      if (row.estimatedMinutes > left) continue
      left -= row.estimatedMinutes
    }
    legs.push({
      key: row.key,
      kind,
      module: row.module as PlanLesson['module'],
      contentRef: row.contentRef,
      title: row.title,
      route: row.route,
      minutes: row.estimatedMinutes,
      status: row.status,
    })
  }
  legs.sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind))
  const topic = legs.filter((l) => l.kind !== 'review').map((l) => sessionTopic(l.contentRef))
  const check = checkForDay(date, legs, history, history.started || left >= CHECK_MINUTES)
  if (check.items.length) {
    const done = check.items.every((q) => check.answers[q.id] !== undefined)
    legs.push({
      key: 'check',
      kind: 'check',
      module: null,
      contentRef: null,
      title: 'Check',
      route: '/session/check',
      minutes: CHECK_MINUTES,
      status: done ? 'done' : history.skipped ? 'skipped' : 'todo',
    })
  }
  const session: LearningSession = {
    date,
    minutes,
    legs,
    topic: topic.length > 1 && topic.every((t) => t === topic[0]) ? topic[0]! : null,
    current: legs.findIndex((l) => l.status === 'todo'),
    minutesLeft: legs.reduce((sum, l) => sum + (l.status === 'todo' ? l.minutes : 0), 0),
  }
  return { session, check }
}

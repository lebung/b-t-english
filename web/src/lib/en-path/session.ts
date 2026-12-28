// Buổi học ngoại tuyến. Chỉ trả thay đổi cho commit(), không tự ghi khi xem.
import reading from '@content/reading.json'
import listening from '@content/listening.json'
import grammar from '@content/grammar.json'
import cinema from '@content/cinema.json'
import writing from '@content/writing-prompts.json'
import speaking from '@content/speaking-prompts.json'
import syllabus from '@content/packs/sprigo-en-syllabus/syllabus.json'
import voa from '@content/packs/voa-lle/lessons.json'
import { localDateKey } from '@core/dates'
import { libraryItems } from '@core/roadmap'
import { sessionView } from '@core/session'
import { checkEvent, checkHistory } from '@core/sessionCheck'
import type { SyllabusPack } from '@shared/packs'
import type { LearningSession, SessionCheck, SessionMinutes } from '@shared/session'
import { stamp } from '@shared/evidence'
import { applyRows, emptyCache, LOCAL_MINUTES, type PushRow, type SyncCache } from '../sync'
import { rowOf } from '../progress'
import { readEvidence } from '../evidence'
import { buildDeck, countDue } from '../review'
import { autoCompleteRows, lessonChange, minutesOf, planItems } from './journey'
import { createPlanRows } from './journeyCore'

const content = {
  library: libraryItems({ reading, listening, grammar, cinema, writing, speaking }),
  syllabus: syllabus as SyllabusPack,
  voa: voa.lessons,
}

function state(cache: SyncCache | null, now: Date, selected?: SessionMinutes) {
  const date = localDateKey(now)
  const minutes = selected ?? minutesOf(cache, date)
  const base = cache ?? emptyCache('')
  const due = countDue(buildDeck(base, now), now)
  const done = autoCompleteRows(base, now, due)
  const updated = applyRows(base, done)
  const changes = createPlanRows(updated, content, due, now, selected)
  const next = applyRows(updated, changes)
  const rows = planItems(next, date)
  const history = checkHistory(date, readEvidence(base))
  return { ...sessionView(date, minutes, rows, history), history, next, changes: [...done, ...changes] }
}

// Nếu chưa chọn phút, chốt đúng kế hoạch đang xem trước khi bài làm đổi lịch sử.
export function withSessionProgress(cache: SyncCache, rows: PushRow[], now: Date) {
  if (
    rows.some((r) => r.tbl === 'lessons') ||
    !rows.some(
      (r) =>
        !r.deleted &&
        ((r.tbl === 'activity_log' &&
          ['journey', 'voa', 'grammar', 'reading', 'listening', 'cinema', 'speaking', 'writing', 'vocabulary'].includes(
            String(r.data.module),
          )) ||
          r.tbl === 'writing_submissions' ||
          r.tbl === 'speaking_sessions' ||
          (r.tbl === 'lesson_attempts' && ['journey', 'voa', 'grammar'].includes(String(r.data.module)))),
    )
  )
    return rows
  const initial = createPlanRows(cache, content, countDue(buildDeck(cache, now), now), now)
  const next = applyRows(cache, [...initial, ...rows])
  const done = autoCompleteRows(next, now, countDue(buildDeck(next, now), now))
  return [...rows, ...initial.filter((r) => !done.some((d) => d.row_key === r.row_key)), ...done]
}

export function sessionOf(cache: SyncCache | null, now: Date): LearningSession {
  return state(cache, now).session
}

export function sessionMinutesRows(cache: SyncCache | null, minutes: SessionMinutes, now: Date): PushRow[] {
  const date = localDateKey(now)
  const { changes } = state(cache, now, minutes)
  if (cache?.sessionMinutes?.date !== date || cache.sessionMinutes.minutes !== minutes)
    changes.push(rowOf(LOCAL_MINUTES, date, { minutes }, now))
  return changes
}

function eventRows(view: ReturnType<typeof state>, id: string, now: Date, choice?: number) {
  const e = checkEvent(view.check, view.history, id, choice)
  if (!e) return []
  const data = stamp(e.draft, e.id, now.toISOString(), e.novel)
  return [...view.changes, rowOf('evidence_events', e.id, data, now)]
}

/** Bỏ qua một chặng; `undo` đưa chặng đã bỏ qua về chưa học để làm lại. */
export function sessionSkipRows(cache: SyncCache | null, key: string, now: Date, undo = false): PushRow[] {
  const view = state(cache, now)
  if (!view.session.legs.some((l) => l.key === key && l.status === (undo ? 'skipped' : 'todo'))) return []
  // Kiểm tra đã bỏ qua vẫn trả lời được, không cần đổi trạng thái
  if (undo && key === 'check') return []
  if (key === 'check') return eventRows(view, key, now)
  const data = view.next.rows.lessons?.[key]?.data
  if (!data) return []
  return [
    ...view.changes.filter((r) => r.row_key !== key),
    lessonChange(cache, key, { ...data, status: undo ? 'todo' : 'skipped', completed_at: null }, now),
  ]
}

export function sessionCheckOf(cache: SyncCache | null, now: Date): SessionCheck {
  return state(cache, now).check
}

export function sessionCheckAnswerRows(cache: SyncCache | null, id: string, choice: number, now: Date): PushRow[] {
  return eventRows(state(cache, now), id, now, choice)
}

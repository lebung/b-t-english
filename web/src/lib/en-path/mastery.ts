import { mastery, type MistakeNote } from '@core/mastery'
import { mistakeResetById, patternId, stamp } from '@shared/evidence'
import { evidenceRows, readEvidence } from '../evidence'
import { rowOf } from '../progress'
import type { PushRow, SyncCache } from '../sync'
import { liveRows, phoneRoute } from './journey'

function view(cache: SyncCache | null, now: Date) {
  const notes = liveRows(cache, 'learner_mistakes').map(
    ({ key, data }) => ({ ...data, pattern_key: key }) as MistakeNote,
  )
  return mastery(cache ? readEvidence(cache) : [], now, notes, phoneRoute)
}

export const masteryOf = (cache: SyncCache | null, now: Date) => view(cache, now).overview()
export const masteryTopicOf = (cache: SyncCache | null, id: string, now: Date) => view(cache, now).detail(id)
export const retryOf = (cache: SyncCache | null, id: string, now: Date) => view(cache, now).retry(id)

export function retryAnswerRows(
  cache: SyncCache | null,
  id: string,
  run: string,
  item: string,
  choice: number,
  now: Date,
): PushRow[] {
  const e = view(cache, now).retryAnswer(id, run, item, choice)
  return e ? [rowOf('evidence_events', e.id, stamp(e.draft, e.id, now.toISOString(), e.novel), now)] : []
}

export function mistakeDismissRows(cache: SyncCache | null, id: string, now: Date): PushRow[] {
  if (!view(cache, now).canDismiss(id)) return []
  const rows = evidenceRows(cache, [mistakeResetById(id)], now)
  const note = liveRows(cache, 'learner_mistakes').find((n) => patternId(n.key) === id)
  if (note) rows.push(rowOf('learner_mistakes', note.key, note.data, now, true))
  return rows
}

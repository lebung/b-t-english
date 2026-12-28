import { expect, it } from 'vitest'
import { makeApp } from '../../helpers/kernel'
import { grammarAnswer, patternId, patternKey } from '@shared/evidence'
import type { MasteryOverview, RetryQuiz } from '@shared/mastery'
import { recordEvidence } from '../../../src/main/kernel/learner/evidence'
import { applyRows, emptyCache } from '../../../web/src/lib/sync'
import {
  masteryOf,
  masteryTopicOf,
  mistakeDismissRows,
  retryOf,
  retryAnswerRows,
} from '../../../web/src/lib/en-path/mastery'

it('Sửa lại đồng nhất qua IPC và cache, không ghi lựa chọn, chống gửi lặp và không tăng XP', async () => {
  const now = new Date(2026, 11, 2, 10)
  const { call, kernel } = await makeApp({ now: () => now })
  const { sync, db } = kernel
  sync.setState('active', 1)
  const overview = () => call<MasteryOverview>('journey:mastery')
  expect(await overview()).toEqual(masteryOf(null, now))
  const draft = grammarAnswer('gr-to-be', { id: 'gr-to-be-e3', type: 'mcq' }, false)
  kernel.learner.recordMistake({ category: 'grammar', pattern: 'test grammar' }, draft)
  let c = applyRows(emptyCache('user'), sync.buildPushRows().rows)
  const view = await overview()
  expect(view).toEqual(masteryOf(c, now))
  expect(view.mistakes).toHaveLength(1)
  const { id, topicId, prompt } = view.mistakes[0]!
  expect(await call('journey:masteryTopic', { id: topicId })).toEqual(masteryTopicOf(c, topicId!, now))
  expect(await call('journey:mistakeDismiss', { id })).toBe(false)
  expect(mistakeDismissRows(c, id, now)).toEqual([])
  const quiz = await call<RetryQuiz>('journey:retry', { id })
  expect(quiz).toEqual(retryOf(c, id, now))
  expect(quiz.items).toHaveLength(2)
  expect(quiz.items.every((q) => q.prompt !== prompt)).toBe(true)
  const { run } = quiz
  const first = quiz.items[0]!
  expect(await call('journey:retryAnswer', { id, run: 'fake', item: first.id, choice: 0 })).toBe(false)
  expect(retryAnswerRows(c, id, run, first.id, 99, now)).toEqual([])
  for (const q of quiz.items) {
    now.setSeconds(now.getSeconds() + 1)
    const input = { id, run, item: q.id, choice: q.answer }
    const rows = retryAnswerRows(c, id, run, q.id, q.answer, now)
    expect(rows).toHaveLength(1)
    expect(rows[0]?.tbl).toBe('evidence_events')
    expect(rows[0]?.data).not.toHaveProperty('choice')
    expect(rows[0]?.data).not.toHaveProperty('answer')
    expect(JSON.stringify(rows)).not.toContain(q.prompt)
    expect(await call('journey:retryAnswer', input)).toBe(true)
    expect(await call('journey:retryAnswer', { ...input, choice: 0 })).toBe(false)
    c = applyRows(c, rows)
    expect(retryAnswerRows(c, id, run, q.id, 0, now)).toEqual([])
    expect(await overview()).toEqual(masteryOf(c, now))
    expect((await overview()).mistakes).toEqual([])
  }
  expect(await call('journey:retry', { id })).toBeNull()
  expect(db.value("SELECT COUNT(*) FROM evidence_events WHERE source='retry'")).toBe(2)
  expect(kernel.progress.totalXp()).toBe(0)
})

it('ngoại tuyến hai máy nộp hai câu khác nhau, đồng bộ hai chiều, xóa AI bằng mốc reset', async () => {
  const now = new Date(2026, 11, 2, 10)
  const { call, kernel } = await makeApp({ now: () => now })
  const { sync, db } = kernel
  sync.setState('active', 1)
  recordEvidence(db, now.toISOString(), grammarAnswer('gr-to-be', { id: 'gr-to-be-e1', type: 'gap' }, false))
  const note = { category: 'grammar', pattern: 'private sentence', example: 'private', correction: 'private' }
  kernel.learner.recordMistake(note)
  let c = applyRows(emptyCache('user'), sync.buildPushRows().rows)
  const id = masteryOf(c, now).mistakes.find((m) => m.source === 'answer')!.id
  const ai = patternId(patternKey(note.category, note.pattern))
  const quiz = retryOf(c, id, now)!
  const [a, b] = quiz.items
  now.setDate(3)
  await call('journey:retryAnswer', { id, run: quiz.run, item: a!.id, choice: a!.answer })
  const rows = retryAnswerRows(c, id, quiz.run, b!.id, b!.answer, now)
  const dismiss = mistakeDismissRows(c, ai, now)
  expect(dismiss.find((r) => r.tbl === 'evidence_events')?.data.source).toBe('mistake-reset')
  expect(JSON.stringify(dismiss.filter((r) => r.tbl === 'evidence_events'))).not.toContain('private')
  c = applyRows(c, [...rows, ...dismiss])
  c = applyRows(c, sync.buildPushRows().rows)
  sync.apply(
    [...rows, ...dismiss].map((r, i) => ({ ...r, seq: i + 1, device_id: 'phone' })),
    rows.length + dismiss.length,
  )
  expect(await call('journey:mastery')).toEqual(masteryOf(c, now))
  expect(masteryOf(c, now)).toMatchObject({ topics: [{ answered: 3 }], mistakes: [], fixedThisWeek: 1 })
  now.setDate(4)
  kernel.learner.recordMistake(note)
  expect(await call('journey:mistakeDismiss', { id: ai })).toBe(true)
  expect(await call('journey:mistakeDismiss', { id: ai })).toBe(false)
  expect(db.value('SELECT COUNT(*) FROM learner_mistakes')).toBe(0)
})

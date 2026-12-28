import { expect, it } from 'vitest'
import { makeApp } from '../../helpers/kernel'
import { legMatchesPath, sessionStats } from '@shared/sessionUi'
import { CEFR_LEVELS } from '@shared/content'
import { SKILLS } from '@shared/types'
import { SESSION_MINUTES, type LearningSession, type SessionCheck, normalizeSessionMinutes } from '@shared/session'
import { applyRows, emptyCache, enqueue, type PushRow } from '../../../web/src/lib/sync'
import { rowOf } from '../../../web/src/lib/progress'
import { profileRow, skillLevelRows, planItems } from '../../../web/src/lib/en-path/journey'
import {
  sessionCheckAnswerRows,
  sessionCheckOf,
  sessionMinutesRows,
  sessionOf,
  sessionSkipRows,
  withSessionProgress,
} from '../../../web/src/lib/en-path/session'
import { answer, courseAnswer, stamp } from '@shared/evidence'
import { checkEvent, checkForDay, checkHistory } from '@core/sessionCheck'
import type { CourseLessonDetail } from '@modules/journey/contract'

const today = () => new Date(2026, 11, 5, 9)
const date = '2026-12-05'
const key = '2026-12-05:journey:a1-basic-greetings'
const comparable = (s: LearningSession) => s.legs.map((l) => [l.key, l.minutes, l.status, l.kind])

it('dùng lại mã câu và mục tiêu của bài khi kiểm tra, kể cả lỗi cũ và khi mở lại', async () => {
  const { call, kernel } = await makeApp({ now: today })
  const id = 'a2-some-any'
  const { checks } = await call<CourseLessonDetail>('journey:courseLesson', { id })
  expect(checks).toHaveLength(2)
  const q = checks[0]!
  const input = { id, run: crypto.randomUUID(), step: 'quiz', item: q.id, correct: false }
  expect(await call('journey:courseAnswer', { ...input, id: 'a1-basic-greetings' })).toBe(false)
  expect(await call('journey:courseAnswer', input)).toBe(true)
  expect(await call('journey:courseAnswer', input)).toBe(false)
  const draft = courseAnswer(id, 'quiz', q.id, false, false)
  expect(kernel.db.all('SELECT ref,target,outcome FROM evidence_events')).toEqual([
    { ref: draft.ref, target: draft.target, outcome: 'wrong' },
  ])
  const leg = {
    key: id,
    kind: 'input',
    module: 'journey',
    contentRef: id,
    title: id,
    minutes: 5,
    status: 'done',
    route: '',
  } as const
  const other = { ...leg, key: 'other', contentRef: 'a2-much-many' }
  const event = { ...draft, id: 'before', at: today().toISOString(), novel: true }
  const history = checkHistory(date, [event])
  const check = checkForDay(date, [leg, other], history, true)
  expect(check.items).toHaveLength(4)
  const item = check.items.find((x) => x.prompt === q.prompt)!
  expect(item).toMatchObject({
    target: draft.target,
    answer: q.answerIndex,
    explain: { vi: q.explanationVi, en: q.explanationEn },
  })
  const picked = checkEvent(check, history, item.id, item.answer)!
  expect(picked).toMatchObject({ novel: false, draft: { ref: draft.ref, target: draft.target, outcome: 'correct' } })
  const saved = { ...picked.draft, id: picked.id, at: event.at, novel: picked.novel }
  expect(checkForDay(date, [], checkHistory(date, [event, saved]), true)).toEqual({
    ...check,
    answers: { [item.id]: item.answer },
  })
  const retry = checkForDay('2026-12-06', [other], checkHistory('2026-12-06', [event]), true)
  expect(retry.items.at(-1)?.prompt).toBe(q.prompt)
})

it('theo phút gần nhất, cùng bài và ngân sách mọi bậc trên hai máy', async () => {
  expect([5, 15, 30, 60].map(normalizeSessionMinutes)).toEqual([10, 20, 40, 40])
  const now = today()
  const { call, kernel } = await makeApp({ now: () => now })
  kernel.vocab.save({ word: 'train', sourceModule: 'manual', meaningVi: 'tàu' })
  for (const cefr of CEFR_LEVELS) {
    now.setDate(now.getDate() + 1)
    const levels = SKILLS.map((skill) => ({ skill, cefr, score: 0, estimated: true, source: 'self' as const }))
    for (const level of levels) kernel.learner.setSkillLevel(level)
    let c = emptyCache('user')
    c = applyRows(c, [
      ...skillLevelRows(c, levels, now),
      rowOf('vocabulary', 'train', { word: 'train', word_key: 'train' }, now),
    ])
    for (const minutes of SESSION_MINUTES) {
      const desktop = await call<LearningSession>('journey:sessionMinutes', { minutes })
      c = applyRows(c, sessionMinutesRows(c, minutes, now))
      const phone = sessionOf(c, now)
      expect(comparable(phone)).toEqual(comparable(desktop))
      expect(phone.minutesLeft).toBeLessThanOrEqual(minutes)
      expect(phone.minutesLeft).toBe(phone.legs.reduce((n, l) => n + l.minutes, 0))
      expect(phone.legs[0]?.kind).toBe('review')
      expect(sessionCheckOf(c, now)).toEqual(await call('journey:sessionCheck'))
    }
  }
})

it('giữ dòng đã xong, thêm lại sau dấu xóa và kéo trễ cả khi đồng hồ đứng yên', async () => {
  const now = today()
  const {
    call,
    kernel: { db, sync },
  } = await makeApp({ now: () => now })
  sync.setState('active', 1)
  const set = (minutes: number) => call<LearningSession>('journey:sessionMinutes', { minutes })
  const initial = await set(40)
  const output = initial.legs.find((l) => l.kind === 'output')!
  expect(output).toBeDefined()
  db.run("UPDATE lessons SET status='done',completed_at=? WHERE content_ref=?", [now.toISOString(), output.contentRef])
  const id = db.value("SELECT id FROM lessons WHERE status='done'")
  expect((await set(10)).legs.find((l) => l.key === output.key)?.status).toBe('done')
  const del = sync.buildPushRows().rows.find((r) => r.row_key === key)!
  expect(del.deleted).toBe(true)
  db.run('DELETE FROM sync_outbox')
  const back = await set(40)
  const live = sync.buildPushRows().rows.find((r) => r.row_key === key)!
  expect(live.deleted).toBe(false)
  expect(live.client_updated_at > del.client_updated_at).toBe(true)
  db.run('DELETE FROM sync_outbox')
  sync.apply([{ ...del, seq: 1, device_id: 'other' }], 1)
  expect(await call('journey:session')).toEqual(back)
  expect(db.value("SELECT id FROM lessons WHERE status='done'")).toBe(id)
  expect(db.value('SELECT COUNT(*) FROM lessons')).toBe(back.legs.filter((l) => l.kind !== 'check').length)
  expect(sync.buildPushRows().rows).toEqual([])

  let c = emptyCache('user')
  let queue: PushRow[] = []
  const apply = (rows: PushRow[]) => {
    queue = enqueue(queue, rows)
    c = applyRows(c, rows)
  }
  apply(sessionMinutesRows(c, 40, now))
  const row = c.rows.lessons![output.key]!
  apply([{ ...row, data: { ...row.data, status: 'done' } }])
  apply(sessionMinutesRows(c, 10, now))
  const old = queue.find((r) => r.row_key === key)!
  expect(old.deleted).toBe(true)
  apply(sessionMinutesRows(c, 40, now))
  expect(queue.filter((r) => r.row_key === key)).toMatchObject([{ deleted: false }])
  expect(queue.every((r) => r.tbl === 'lessons')).toBe(true)
  c = applyRows(c, [old])
  expect(comparable(sessionOf(c, now))).toEqual(comparable(back))
  expect(planItems(c, date)).toHaveLength(back.legs.filter((l) => l.kind !== 'check').length)
  expect(sessionMinutesRows(c, 40, now)).toEqual([])
})

it('câu không đổi sau khi trả lời, ngoại tuyến, đồng bộ, đổi phút và qua nửa đêm', async () => {
  const now = today()
  const { kernel, call } = await makeApp({ now: () => now })
  const { db, sync } = kernel
  sync.setState('active', 1)
  await call('learner:updateProfile', { dailyMinutes: 15 })
  const first = await call<LearningSession>('journey:session')
  expect(first.minutes).toBe(20)
  const count = db.value('SELECT COUNT(*) FROM sync_outbox')
  expect(await call('journey:session')).toEqual(first)
  const check = await call<SessionCheck>('journey:sessionCheck')
  expect(check.items.length).toBeGreaterThanOrEqual(3)
  expect(check.items.length).toBeLessThanOrEqual(5)
  expect(db.value('SELECT COUNT(*) FROM sync_outbox')).toBe(count)
  const [q, q2] = check.items
  const pick = { id: q!.id, choice: q!.answer }
  await call('journey:sessionCheckAnswer', pick)
  await call('journey:sessionCheckAnswer', { ...pick, choice: (pick.choice + 1) % 4 })
  expect(db.value('SELECT COUNT(*) FROM evidence_events')).toBe(1)
  expect(db.value('SELECT basis FROM evidence_events')).toBe('answer')
  const saved = await call<SessionCheck>('journey:sessionCheck')
  expect(saved.items).toEqual(check.items)
  expect(saved.answers).toEqual({ [pick.id]: pick.choice })
  let phone = applyRows(emptyCache('user'), sync.buildPushRows().rows)
  expect(sessionCheckOf(phone, now)).toEqual(saved)
  expect(sessionCheckAnswerRows(phone, pick.id, 0, now)).toEqual([])
  expect(sessionCheckAnswerRows(phone, q2!.id, 99, now)).toEqual([])
  const rows = sessionCheckAnswerRows(phone, q2!.id, 0, now)
  expect(rows).toHaveLength(1)
  phone = applyRows(phone, rows)
  sync.apply(
    rows.map((r, i) => ({ ...r, seq: i + 1, device_id: 'phone' })),
    1,
  )
  expect(await call('journey:sessionCheck')).toEqual(sessionCheckOf(phone, now))
  await call('journey:sessionMinutes', { minutes: 10 })
  expect(await call('journey:sessionCheck')).toEqual(sessionCheckOf(phone, now))
  for (const item of check.items.slice(2)) await call('journey:sessionCheckAnswer', { id: item.id, choice: 0 })
  expect((await call<LearningSession>('journey:session')).legs.at(-1)?.status).toBe('done')
  expect(kernel.learner.profile().dailyMinutes).toBe(15)
  expect(kernel.progress.totalXp()).toBe(0)
  now.setDate(now.getDate() + 1)
  expect((await call<LearningSession>('journey:session')).minutes).toBe(20)
  expect((await call<SessionCheck>('journey:sessionCheck')).answers).toEqual({})
  expect(sessionCheckOf(phone, now).answers).toEqual({})
  expect(sessionCheckAnswerRows(phone, pick.id, 0, now)).toEqual([])
})

it('kế hoạch 1.47, bỏ qua và luyện viết không AI không cộng XP lần hai', async () => {
  const now = today()
  const { kernel, call } = await makeApp({ now: () => now, mockAi: false })
  const db = kernel.db
  const prompt = 'wp-sentence-about-me'
  db.run(
    "INSERT INTO lessons(date,module,title,content_ref,estimated_minutes) VALUES (?,'writing','About me',?,12),(?,'reading','Reading','rd-a1-new-neighbour',6)",
    [date, prompt, date],
  )
  const session = () => call<LearningSession>('journey:session')
  expect((await session()).legs.map((l) => l.kind)).toEqual(['input', 'output', 'check'])
  await call('writing:submit', { promptId: prompt, text: 'My name is Lan. I live in Hue.', minutes: 3, analyze: false })
  const xp = kernel.progress.totalXp()
  const after = await session()
  expect(after.legs[1]?.status).toBe('done')
  await call('journey:sessionSkip', { key: after.legs[0]!.key })
  const skipped = await call<LearningSession>('journey:sessionSkip', { key: 'check' })
  expect(skipped.current).toBe(-1)
  expect(skipped.minutesLeft).toBe(0)
  expect(skipped.legs.at(-1)?.status).toBe('skipped')
  expect(await session()).toEqual(skipped)
  expect(db.value("SELECT basis FROM evidence_events WHERE source='session-check'")).toBe('self')
  expect(kernel.progress.totalXp()).toBe(xp)
  expect((await call<LearningSession>('journey:sessionMinutes', { minutes: 10 })).legs).toEqual(skipped.legs)
})

it('điện thoại giữ giờ riêng, bỏ qua không lặp, chỉ dùng lỗi mở và đáp án thật', () => {
  const now = today()
  let c = emptyCache('u')
  c = applyRows(c, [profileRow(c, { dailyMinutes: 5 }, now)])
  expect(sessionOf(c, now).minutes).toBe(10)
  expect(sessionOf(c, now).legs.some((l) => l.kind === 'review')).toBe(false)
  const rows = sessionMinutesRows(c, 40, now)
  const other = applyRows(c, enqueue([], rows))
  c = applyRows(c, rows)
  expect(sessionOf(c, now).minutes).toBe(40)
  expect(sessionOf(other, now).minutes).toBe(10)
  c = applyRows(c, sessionSkipRows(c, key, now))
  c = applyRows(c, sessionSkipRows(c, 'check', now))
  expect(sessionOf(c, now).legs.at(-1)?.status).toBe('skipped')
  expect(sessionSkipRows(c, 'check', now)).toEqual([])
  const wrong = stamp(
    answer('grammar', 'grammar', 'choose', 'gr-to-be:gr-to-be-e3', 'grammar:gr-to-be', 0),
    'err',
    new Date(2026, 11, 3).toISOString(),
    true,
  )
  const old = rowOf(
    'lessons',
    date + ':writing:free',
    { date, title: 'Free', module: 'writing', content_ref: 'free', estimated_minutes: 10 },
    now,
  )
  const legacy = applyRows(emptyCache('u'), [old])
  expect(sessionCheckOf(legacy, now).items).toEqual([])
  const check = sessionCheckOf(applyRows(legacy, [rowOf('evidence_events', 'err', wrong, now)]), now)
  expect(check.items.length).toBeGreaterThanOrEqual(3)
  expect(check.items.every((q) => q.target === 'grammar:gr-to-be' && q.options[q.answer] && q.explain.vi)).toBe(true)
})

it('học ngay không chọn phút vẫn giữ chặng đã làm trên điện thoại', () => {
  const now = today()
  const cache = emptyCache('user')
  const preview = sessionOf(cache, now)
  expect(cache.rows).toEqual({})
  const leg = preview.legs.find((l) => l.kind === 'output')!
  const submission = rowOf(
    leg.module === 'writing' ? 'writing_submissions' : 'speaking_sessions',
    'phone:1',
    { prompt_id: leg.contentRef, created_at: now.toISOString() },
    now,
  )
  const changes = withSessionProgress(cache, [submission], now)
  const after = sessionOf(applyRows(cache, changes), now)
  expect(after.legs.map((l) => l.key)).toEqual(preview.legs.map((l) => l.key))
  expect(after.legs.find((l) => l.key === leg.key)?.status).toBe('done')
  expect(changes.some((r) => r.tbl === 'xp_events')).toBe(false)
})

it('câu nghĩa của từ: lựa chọn gọn, khác nhau, đúng một đáp án', () => {
  const now = today()
  const c = applyRows(emptyCache('u'), sessionMinutesRows(emptyCache('u'), 20, now))
  const { items } = sessionCheckOf(c, now)
  expect(items.length).toBeGreaterThanOrEqual(3)
  for (const q of items) {
    expect(new Set(q.options).size).toBe(q.options.length)
    expect(q.options[q.answer]).toBeTruthy()
    if (q.target.startsWith('word:')) expect(q.options.join(' ')).not.toMatch(/[()]/)
  }
})

it('bỏ qua kiểm tra rồi mở lại: trả lời đủ câu thì tính là xong', () => {
  const now = today()
  let c = applyRows(emptyCache('u'), sessionMinutesRows(emptyCache('u'), 20, now))
  c = applyRows(c, sessionSkipRows(c, 'check', now))
  const status = () => sessionOf(c, now).legs.find((l) => l.kind === 'check')?.status
  expect(status()).toBe('skipped')
  for (const q of sessionCheckOf(c, now).items) c = applyRows(c, sessionCheckAnswerRows(c, q.id, 0, now))
  expect(status()).toBe('done')
})

it('thanh buổi học không bám theo khi đổi sang đề viết khác', () => {
  const leg = '/writing/write?prompt=a'
  expect(legMatchesPath('/writing/write', leg, '?prompt=a&from=session')).toBe(true)
  expect(legMatchesPath('/writing/write', leg, '')).toBe(true)
  expect(legMatchesPath('/writing/write', leg, '?prompt=b')).toBe(false)
})

it('mở lại chặng đã bỏ qua thì về chưa học và ghi nhận khi làm xong', async () => {
  const now = today()
  let c = applyRows(emptyCache('u'), sessionMinutesRows(emptyCache('u'), 20, now))
  const leg = sessionOf(c, now).legs.find((l) => l.kind === 'output')!
  const status = () => sessionOf(c, now).legs.find((l) => l.key === leg.key)?.status
  c = applyRows(c, sessionSkipRows(c, leg.key, now))
  expect(status()).toBe('skipped')
  c = applyRows(c, sessionSkipRows(c, leg.key, now, true))
  expect(status()).toBe('todo')
  expect(sessionSkipRows(c, leg.key, now, true)).toEqual([])
  for (const l of sessionOf(c, now).legs) c = applyRows(c, sessionSkipRows(c, l.key, now))
  expect(sessionStats(sessionOf(c, now))).toMatchObject({ isDone: true, allSkipped: true, doneCount: 0 })

  const { call, kernel } = await makeApp({ now: today })
  kernel.db.run(
    "INSERT INTO lessons(date,module,title,content_ref,estimated_minutes) VALUES (?,'reading','Reading','rd-a1-new-neighbour',6)",
    [date],
  )
  const first = (await call<LearningSession>('journey:session')).legs[0]!
  const at = (s: LearningSession) => s.legs.find((l) => l.key === first.key)?.status
  expect(at(await call('journey:sessionSkip', { key: first.key }))).toBe('skipped')
  expect(at(await call('journey:sessionSkip', { key: first.key, undo: true }))).toBe('todo')
})

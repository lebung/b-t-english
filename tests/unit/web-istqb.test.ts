import { describe, expect, it } from 'vitest'
import { BUNDLED, SYLLABUS } from '../../src/modules/istqb/main/content'
import { isCorrect } from '../../src/modules/istqb/shared/analysis'
import { CERT_AREAS, CERT_EXAM } from '../../src/modules/code/shared/cert'
import {
  BANK,
  certOverview,
  certRows,
  certState,
  checkRows,
  markReadRows,
  pickMock,
  pickPractice,
  submitMockRows,
} from '../../web/src/lib/cert'
import {
  buildTermQuiz,
  GLOSSARY,
  maskTerm,
  termAnswerRow,
  terminologyAccuracy,
  termStats,
} from '../../web/src/lib/glossary'
import {
  answerItem,
  attemptsFromCache,
  examIdOf,
  minutesFor,
  questionsFromCache,
  STANDARD_TEMPLATE,
  startAttempt,
  StartError,
  submitAttempt,
  timeUp,
} from '../../web/src/lib/istqb'
import { applyRows, emptyCache, type SyncCache } from '../../web/src/lib/sync'

const seq = () => {
  let n = 0
  return () => `id-${++n}`
}
const rng = () => 0.42

describe('web ISTQB – building exams like the desktop app', () => {
  it('assembles a standard exam that follows the official blueprint', async () => {
    const a = await startAttempt({
      mode: 'standard',
      nonNative: false,
      attempts: [],
      questions: questionsFromCache(null),
      now: new Date('2026-12-04T08:00:00Z'),
      uuid: seq(),
      rng,
    })
    expect(a.items).toHaveLength(SYLLABUS.exam.questions)
    expect(a.config.minutes).toBe(SYLLABUS.exam.minutes)
    expect(a.config.passScore).toBe(SYLLABUS.exam.passScore)
    expect(a.templateVersion).toBe(STANDARD_TEMPLATE)
    expect(a.status).toBe('in_progress')
    expect(a.instant).toBe(false)
    // Mỗi nhóm blueprint đủ số câu của nó
    for (const g of SYLLABUS.blueprint)
      expect(a.items.filter((it) => g.los.includes(it.lo) && it.k === g.k).length).toBeGreaterThanOrEqual(g.questions)
    expect(a.items.every((it) => !it.official && it.given.length === 0)).toBe(true)
    expect(a.examId).toMatch(/^[0-9a-f]{16}$/)
    expect(await examIdOf(a.items)).toBe(a.examId)
  })

  it('gives non-native candidates 25% more time and sizes adaptive practice', async () => {
    const qs = questionsFromCache(null)
    const std = await startAttempt({
      mode: 'standard',
      nonNative: true,
      attempts: [],
      questions: qs,
      now: new Date(),
      uuid: seq(),
      rng,
    })
    expect(std.config.minutes).toBe(SYLLABUS.exam.minutesNonNative)
    const ad = await startAttempt({
      mode: 'adaptive',
      nonNative: false,
      size: 10,
      attempts: [],
      questions: qs,
      now: new Date(),
      uuid: seq(),
      rng,
      instant: true,
    })
    expect(ad.items).toHaveLength(10)
    expect(ad.instant).toBe(true)
    expect(ad.config.minutes).toBe(
      minutesFor(
        ad.items.map((i) => i.k),
        false,
      ),
    )
    expect(ad.config.passScore).toBe(Math.ceil(10 * 0.65))
    const focus = await startAttempt({
      mode: 'adaptive',
      nonNative: false,
      size: 5,
      attempts: [],
      questions: qs,
      now: new Date(),
      uuid: seq(),
      rng,
      focusLos: ['FL-4.2.2'],
    })
    expect(focus.items.every((it) => it.lo === 'FL-4.2.2')).toBe(true)
    expect(focus.config.focusLos).toEqual(['FL-4.2.2'])
  })

  it('refuses a diagnostic before any attempt was submitted', async () => {
    await expect(
      startAttempt({
        mode: 'diagnostic',
        nonNative: false,
        attempts: [],
        questions: questionsFromCache(null),
        now: new Date(),
        uuid: seq(),
        rng,
      }),
    ).rejects.toBeInstanceOf(StartError)
  })

  it('records answers like the desktop (first answer, changes, marks) and submits rows the desktop can import', async () => {
    const t0 = new Date('2026-12-04T08:00:00Z')
    let a = await startAttempt({
      mode: 'adaptive',
      nonNative: false,
      size: 5,
      attempts: [],
      questions: questionsFromCache(null),
      now: t0,
      uuid: seq(),
      rng,
    })
    const at = (s: number) => new Date(t0.getTime() + s * 1000)
    const first = a.items[0]!
    const wrong = first.options.find((o) => !first.correct.includes(o.key))!.key
    a = answerItem(a, { index: 0, given: [wrong], marked: false, timeSec: 12, elapsedSec: 12, now: at(12) })
    a = answerItem(a, { index: 0, given: first.correct, marked: true, timeSec: 30, elapsedSec: 30, now: at(30) })
    expect(a.items[0]!.firstGiven).toEqual([wrong])
    expect(a.items[0]!.changes).toBe(1)
    expect(a.items[0]!.marked).toBe(true)
    expect(a.items[0]!.answeredAtSec).toBe(30)
    // Không cho chọn quá số phương án
    const before = a
    a = answerItem(a, {
      index: 1,
      given: a.items[1]!.options.map((o) => o.key),
      marked: false,
      timeSec: 1,
      elapsedSec: 31,
      now: at(31),
    })
    expect(a).toBe(before)
    // Đồng hồ không vượt thời gian thực
    a = answerItem(a, { index: 2, given: [], marked: false, timeSec: 5, elapsedSec: 9999, now: at(40) })
    expect(a.durationSec).toBeLessThanOrEqual(45)

    const { record, rows } = submitAttempt({ ...a, instant: true }, 60, at(60), seq())
    expect(record.status).toBe('submitted')
    expect(record.score).toBe(record.items.filter(isCorrect).length)
    expect(record.score).toBeGreaterThanOrEqual(1)
    expect(record).not.toHaveProperty('instant')
    expect(rows.map((r) => r.tbl)).toEqual(['istqb_attempts', 'lesson_attempts', 'activity_log'])
    const attemptRow = rows[0]!
    expect(attemptRow.row_key).toBe(record.id)
    expect(attemptRow.data).toMatchObject({
      id: record.id,
      mode: 'adaptive',
      status: 'submitted',
      score: record.score,
      max_score: 5,
      passed: record.passed ? 1 : 0,
    })
    expect(JSON.parse(String(attemptRow.data.data))).toEqual(record)
    expect(rows[1]!.data).toMatchObject({ module: 'istqb', content_ref: `attempt:${record.id}` })
    expect(rows[2]!.data).toMatchObject({ module: 'istqb', action: 'istqb_exam', xp: 0, date: '2026-12-04' })
    expect(rows[1]!.row_key).toMatch(/^web:/)

    // Bài vừa nộp đọc lại được từ cache như bài của desktop
    const cache = applyRows(emptyCache('u'), rows)
    const back = attemptsFromCache(cache)
    expect(back).toHaveLength(1)
    expect(back[0]!.id).toBe(record.id)
    expect(timeUp(record, record.config.minutes * 60 + 31)).toBe(true)
  })

  it('reads desktop-made questions and their latest status from the synced tables', () => {
    const bundled = BUNDLED[0]!
    const mine = { ...bundled, id: 'ai-1', version: 2, source: 'ai-generated' as const }
    let cache: SyncCache = emptyCache('u')
    cache = applyRows(cache, [
      {
        tbl: 'istqb_questions',
        row_key: 'ai-1#2',
        data: { id: 'ai-1', version: 2, data: JSON.stringify(mine) },
        deleted: false,
        client_updated_at: '2026-12-01T00:00:00Z',
      },
      {
        tbl: 'istqb_question_events',
        row_key: 'd:1',
        data: { qid: bundled.id, qversion: bundled.version, status: 'flagged', created_at: '2026-12-02T00:00:00Z' },
        deleted: false,
        client_updated_at: '2026-12-02T00:00:00Z',
      },
    ])
    const qs = questionsFromCache(cache)
    expect(qs.find((q) => q.id === 'ai-1')?.version).toBe(2)
    expect(qs.find((q) => q.id === bundled.id)?.status).toBe('flagged')
  })
})

describe('web Java certification – same records as the desktop app', () => {
  it('builds a 50-question mock split by area', () => {
    const qs = pickMock(rng)
    expect(qs).toHaveLength(CERT_EXAM.questions)
    expect(new Set(qs.map((q) => q.id)).size).toBe(CERT_EXAM.questions)
    for (const a of CERT_AREAS)
      expect(qs.filter((q) => q.area === a.id).length).toBeGreaterThanOrEqual(Math.min(a.mock, 1))
  })

  it('tracks lessons, practice answers and mocks through lesson_attempts rows', () => {
    const now = new Date('2026-12-04T09:00:00Z')
    const uuid = seq()
    let cache = emptyCache('u')
    let state = certState(certRows(cache))
    const lesson = markReadRows(state, 'values', 120, now, uuid)
    expect(lesson.map((r) => r.tbl)).toEqual(['lesson_attempts', 'activity_log'])
    cache = applyRows(cache, lesson)
    state = certState(certRows(cache))
    expect(state.read.has('values')).toBe(true)
    expect(markReadRows(state, 'values', 10, now, uuid)).toEqual([])

    const q = BANK.questions.find((x) => x.area === 'values')!
    const right = checkRows(state, q, q.answers, now, uuid)
    expect(right.correct).toBe(true)
    expect(right.xp).toBe(2)
    expect(JSON.parse(String(right.rows[0]!.data.details))).toEqual({ correct: true, given: q.answers, xp: 2 })
    cache = applyRows(cache, right.rows)
    state = certState(certRows(cache))
    // XP câu đúng chỉ một lần
    expect(checkRows(state, q, q.answers, now, uuid).xp).toBe(0)
    expect(pickPractice(state, 'values', 50, rng)[0]!.id).not.toBe(q.id)

    const mockQs = pickMock(rng)
    const answers = Object.fromEntries(mockQs.map((x) => [x.id, x.answers]))
    const out = submitMockRows('m1', mockQs, answers, 3000, now, uuid)
    expect(out.percent).toBe(100)
    expect(out.passed).toBe(true)
    expect(out.xp).toBe(CERT_EXAM.questions + 30)
    cache = applyRows(cache, out.rows)
    const ov = certOverview(certState(certRows(cache)))
    expect(ov.mocks).toHaveLength(1)
    expect(ov.mocks[0]).toMatchObject({ percent: 100, passed: true, correct: 50, total: 50, key: out.rows[0]!.row_key })
    expect(ov.areas.find((a) => a.id === 'values')!.lessonRead).toBe(true)
  })
})

describe('web ISTQB glossary practice', () => {
  it('hides the term inside its own definition and records answers', () => {
    const t = GLOSSARY.terms.find((x) => x.slug === 'coverage')!
    expect(maskTerm(t.definition, t)).not.toMatch(/\bcoverage\b/i)
    const quiz = buildTermQuiz(new Map(), { count: 5, chapter: 4 }, rng)
    expect(quiz).toHaveLength(5)
    for (const q of quiz) {
      expect(q.options).toHaveLength(4)
      expect(q.options.some((o) => o.slug === q.slug)).toBe(true)
    }
    const q = quiz[0]!
    const wrong = q.options.find((o) => o.slug !== q.slug)!.slug
    const row = termAnswerRow(q, wrong, new Date('2026-12-04T00:00:00Z'), seq())
    expect(row.data).toMatchObject({ slug: q.slug, chosen: wrong, correct: 0 })
    const stats = termStats(applyRows(emptyCache('u'), [row]))
    expect(stats.get(q.slug)).toEqual({ answered: 1, correct: 0, lastWrong: true })
    expect(terminologyAccuracy(stats).weakest[0]?.slug).toBe(q.slug)
    // Thuật ngữ sai lần trước được hỏi lại trước
    expect(buildTermQuiz(stats, { count: 1, slugs: [q.slug, quiz[1]!.slug] }, rng)[0]!.slug).toBe(q.slug)
  })
})

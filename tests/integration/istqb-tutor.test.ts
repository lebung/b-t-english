// ISTQB tutor (grounded answers with sources, threads kept), the verification question of an AI explanation (scored
// and stored append-only), stored explanations reused on the review, the review snapshot inside each attempt,
// readiness (LO coverage, next actions), exam behaviour across attempts and the dashboard filters.
import { describe, expect, it } from 'vitest'
import { runModuleMigrations } from '../../src/main/db/migrations'
import { BUNDLED } from '../../src/modules/istqb/main/content'
import { ISTQB_MIGRATIONS } from '../../src/modules/istqb/main/migrations'
import { IstqbService } from '../../src/modules/istqb/main/service'
import { losFor, termsIn, TutorService } from '../../src/modules/istqb/main/tutor'
import type { ExamView } from '../../src/modules/istqb/shared/types'
import { makeKernel } from '../helpers/kernel'

const KEY = new Map(BUNDLED.map((q) => [q.stem, q.answer]))

async function setup(start = '2026-12-02T08:00:00Z') {
  let t = new Date(start).getTime()
  const { kernel } = await makeKernel({ now: () => new Date(t) })
  runModuleMigrations(kernel.db, 'istqb', ISTQB_MIGRATIONS)
  let seed = 0
  const svc = new IstqbService(kernel, () => ((seed = (seed * 9301 + 49297) % 233280), seed / 233280))
  const tutor = new TutorService(kernel, (a, i) => svc.reviewedQuestion(a, i))
  const tick = (sec: number) => (t += sec * 1000)
  return { kernel, svc, tutor, tick }
}

/** Answers the first `correct` questions right, skips every 7th of the rest, answers the others wrong. */
function take(svc: IstqbService, tick: (s: number) => void, view: ExamView, correct: number) {
  let elapsed = 0
  view.questions.forEach((q, i) => {
    tick(30)
    elapsed += 30
    const key = KEY.get(q.stem) ?? ['a']
    const wrong = q.options.map((o) => o.key).filter((k) => !key.includes(k))
    const given = i < correct ? key : i % 7 === 0 ? [] : wrong.slice(0, q.select)
    svc.answer({ attemptId: view.attemptId, index: i, given, marked: false, timeSec: 30, elapsedSec: elapsed })
  })
  return svc.submit({ attemptId: view.attemptId, elapsedSec: elapsed })
}

describe('ISTQB tutor', () => {
  it('finds the glossary terms and Learning Objectives a question is about', () => {
    expect(termsIn('What is boundary value analysis?').map((t) => t.name)).toContain('boundary value analysis')
    expect(termsIn('phân tích giá trị biên là gì').length).toBeGreaterThan(0)
    expect(losFor('giải thích FL-4.2.2 giúp mình', [])).toEqual(['FL-4.2.2'])
    expect(losFor('use boundary value analysis to derive test cases', termsIn('boundary value analysis'))).toContain(
      'FL-4.2.2',
    )
  })

  it('answers from the syllabus, lessons and glossary, cites its sources and keeps the thread', async () => {
    const { tutor } = await setup()
    const v = await tutor.ask({ text: 'Boundary value analysis là gì, cho ví dụ?' })
    expect(v.messages.map((m) => m.role)).toEqual(['user', 'tutor'])
    const a = v.messages[1]!
    expect(a.refs).toContain('FL-4.2.2')
    expect(a.terms).toContain('boundary value analysis')
    expect(a.text).toMatch(/ISTQB Glossary/)
    expect(a.source).toBe('rules')
    const v2 = await tutor.ask({ thread: v.thread, text: 'Còn FL-4.2.1 thì sao?' })
    expect(v2.thread).toBe(v.thread)
    expect(v2.messages).toHaveLength(4)
    expect(v2.messages[3]!.refs).toContain('FL-4.2.1')
    expect(tutor.threads()).toEqual([expect.objectContaining({ thread: v.thread, messages: 4 })])
    // a question the material does not cover is said to be out of scope, not guessed
    const out = await tutor.ask({ text: 'xyz qwerty' })
    expect(out.messages[1]!.text).toMatch(/chưa tìm thấy/)
  })

  it('explains a submitted question with its key, and refuses before submission', async () => {
    const { svc, tutor, tick } = await setup()
    const view = svc.start({ mode: 'adaptive', nonNative: false, size: 5 })
    await expect(tutor.ask({ text: 'Vì sao?', attemptId: view.attemptId, index: 0 })).rejects.toThrow(/Nộp bài/)
    const r = take(svc, tick, view, 0)
    const v = await tutor.ask({ text: 'Vì sao mình sai câu này?', attemptId: r.summary.id, index: 1 })
    const ans = v.messages[1]!
    expect(ans.text).toContain(`đáp án đúng là **${r.items[1]!.correct.map((c) => c.toUpperCase()).join(', ')}**`)
    expect(ans.refs[0]).toBe(r.items[1]!.lo)
  })
})

describe('ISTQB review of a submitted attempt', () => {
  it('reuses the stored explanation and scores its verification question as append-only evidence', async () => {
    const { svc, kernel, tick } = await setup()
    const r = take(svc, tick, svc.start({ mode: 'adaptive', nonNative: false, size: 5 }), 1)
    expect(r.items[2]!.explainReportId).toBeNull()
    const e = await svc.explain({ attemptId: r.summary.id, index: 2 })
    const again = svc.result(r.summary.id)
    expect(again.items[2]!.explainReportId).toBe(e.id)
    const check = (e.data as { check: { answer: string[]; options: { key: string }[] } }).check
    const wrongKey = check.options.find((o) => !check.answer.includes(o.key))!.key
    const res = svc.checkAnswer({ reportId: e.id, key: wrongKey })
    expect(res).toMatchObject({ correct: false, answer: check.answer })
    expect(svc.result(r.summary.id).items[2]!.check).toEqual({ chosen: wrongKey, correct: false })
    expect(() => svc.checkAnswer({ reportId: e.id, key: 'e' })).toThrow(/không hợp lệ/)
    expect(() => kernel.db.run('DELETE FROM istqb_check_answers')).toThrow(/append-only/)
  })

  it('keeps the review material of each question inside the attempt', async () => {
    const { svc, tick } = await setup()
    const r = take(svc, tick, svc.start({ mode: 'adaptive', nonNative: false, size: 5 }), 5)
    const rec = (
      svc as unknown as { attempt(id: string): { items: { explanation?: unknown; syllabusRef?: string }[] } }
    ).attempt(r.summary.id)
    expect(rec.items.every((it) => it.explanation !== undefined && typeof it.syllabusRef === 'string')).toBe(true)
  })
})

describe('ISTQB readiness, behaviour and dashboard filters', () => {
  it('reports LO coverage and the next actions, and tracks exam behaviour across attempts', async () => {
    const { svc, tick } = await setup()
    take(svc, tick, svc.start({ mode: 'standard', nonNative: false }), 12)
    const d = svc.dashboard({})
    expect(d.readiness.coverage.total).toBe(64)
    expect(d.readiness.coverage.answered).toBeGreaterThan(20)
    expect(d.readiness.risks.join(' ')).toMatch(/LO chưa được kiểm tra/)
    expect(d.readiness.actions.length).toBeGreaterThan(0)
    expect(d.readiness.actions.join(' ')).toMatch(/đề chuẩn 40 câu/)
    expect(d.behaviour).toMatchObject({ attempts: 1, avgTimeSec: 30 })
    expect(d.behaviour.skipped).toBeGreaterThan(0)
    expect(d.topics.length).toBeGreaterThan(10)
  })

  it('filters by the local calendar day and by the latest N attempts', async () => {
    // 2026-12-02 23:30 UTC is already 2026-12-03 in Vietnam (UTC+7) but not in UTC
    const { svc, tick } = await setup('2026-12-02T20:00:00Z')
    take(svc, tick, svc.start({ mode: 'adaptive', nonNative: false, size: 5 }), 3)
    take(svc, tick, svc.start({ mode: 'adaptive', nonNative: false, size: 5 }), 4)
    expect(svc.dashboard({}).stats.attempts).toBe(2)
    expect(svc.dashboard({ last: 1 }).stats.attempts).toBe(1)
    const day = new Date('2026-12-02T20:10:00Z')
    const local = `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`
    expect(svc.dashboard({ from: local, to: local }).stats.attempts).toBe(2)
  })
})

describe('ISTQB review while an exam is running', () => {
  it('hides the keys and explanations of earlier attempts until the running exam is submitted', async () => {
    const { svc, tutor, tick } = await setup()
    const r = take(svc, tick, svc.start({ mode: 'adaptive', nonNative: false, size: 5 }), 2)
    const e = await svc.explain({ attemptId: r.summary.id, index: 3 })
    const running = svc.start({ mode: 'adaptive', nonNative: false, size: 5 })
    expect(() => svc.result(r.summary.id)).toThrow(/tạm ẩn/)
    expect(() => svc.reportGet(e.id)).toThrow(/tạm ẩn/)
    await expect(svc.explain({ attemptId: r.summary.id, index: 4 })).rejects.toThrow(/tạm ẩn/)
    await expect(tutor.ask({ text: 'Vì sao?', attemptId: r.summary.id, index: 0 })).rejects.toThrow(/tạm ẩn/)
    take(svc, tick, running, 5)
    expect(svc.result(r.summary.id).items).toHaveLength(5)
  })
})

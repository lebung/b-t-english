// ISTQB mode: CTFL v4.0.1 exam simulator with immutable attempt history, a comparison engine with comparability
// checks, strict (non-flattering) assessment reports stored as audited versions, and an AI question pipeline that
// never replaces an answer key silently. Runs with the deterministic mock AI.
import { describe, expect, it, vi } from 'vitest'
import { runModuleMigrations } from '../../src/main/db/migrations'
import type { Kernel } from '../../src/main/kernel'
import { BUNDLED, SYLLABUS } from '../../src/modules/istqb/main/content'
import { ISTQB_MIGRATIONS } from '../../src/modules/istqb/main/migrations'
import { checkAssessment, FLATTERY, mockAssessment, type AssessInput } from '../../src/modules/istqb/main/prompts'
import { IstqbService } from '../../src/modules/istqb/main/service'
import type { AssessmentReport } from '../../src/modules/istqb/shared/views'
import type { ExamView } from '../../src/modules/istqb/shared/types'
import { makeKernel } from '../helpers/kernel'

const KEY = new Map(BUNDLED.map((q) => [q.stem, q.answer]))
const wrong = (v: ExamView['questions'][number]) => {
  const key = KEY.get(v.stem)!
  return v.options
    .filter((o) => !key.includes(o.key))
    .slice(0, v.select)
    .map((o) => o.key)
}

async function setup() {
  let t = new Date('2026-12-02T08:00:00Z').getTime()
  const { kernel } = await makeKernel({ now: () => new Date(t) })
  runModuleMigrations(kernel.db, 'istqb', ISTQB_MIGRATIONS) // no-op once the module is registered
  let seed = 0
  const svc = new IstqbService(kernel, () => ((seed = (seed * 9301 + 49297) % 233280), seed / 233280))
  const tick = (sec: number) => (t += sec * 1000)
  return { kernel, svc, tick }
}

/** Answers `correct` questions right (the rest wrong), spending 40 s per question. */
function takeExam(svc: IstqbService, tick: (s: number) => void, view: ExamView, correct: number) {
  let elapsed = 0
  view.questions.forEach((q, i) => {
    tick(40)
    elapsed += 40
    svc.answer({
      attemptId: view.attemptId,
      index: i,
      given: i < correct ? KEY.get(q.stem)! : wrong(q),
      marked: false,
      timeSec: 40,
      elapsedSec: elapsed,
    })
  })
  return svc.submit({ attemptId: view.attemptId, elapsedSec: elapsed })
}

const raises = (k: Kernel, sql: string, params: (string | number)[] = []) =>
  expect(() => k.db.run(sql, params)).toThrow(/immutable|append-only/)

describe('ISTQB – exam simulator', () => {
  it('overview: official structure, a bank that fills the blueprint, no readiness without evidence', async () => {
    const { svc } = await setup()
    const o = svc.overview()
    expect(o.exam).toEqual({ questions: 40, passScore: 26, minutes: 60, minutesNonNative: 75 })
    expect(o.chapters.map((c) => c.los)).toEqual(
      [16, 12, 10, 14, 10, 2].map((_, i) => SYLLABUS.los.filter((l) => l.chapter === i + 1).length),
    )
    expect(o.bank.approved).toBe(BUNDLED.length)
    expect(o.bank.official).toBe(0)
    expect(o.standardMissing).toEqual([])
    expect(o.readiness).toMatchObject({ level: 'not_ready', confidence: 'insufficient' })
  })

  it('a standard exam follows the blueprint and never sends answer keys before submission', async () => {
    const { svc } = await setup()
    const v = svc.start({ mode: 'standard', nonNative: true })
    expect(v.questions).toHaveLength(40)
    expect(v.minutes).toBe(75)
    expect(v.passScore).toBe(26)
    for (const g of SYLLABUS.blueprint)
      expect(v.questions.filter((q) => g.los.includes(q.lo))).toHaveLength(g.questions)
    const json = JSON.stringify(v)
    expect(json).not.toMatch(/"(correct|answer|misconceptions|explanation)"/)
    expect(v.questions.every((q) => /không phải câu hỏi chính thức/.test(q.originLabel))).toBe(true)
    expect(() => svc.start({ mode: 'standard', nonNative: false })).toThrow(/chưa nộp/)
    expect(svc.exam(v.attemptId).questions).toHaveLength(40)
  })

  it('records answer changes, time and skips; scores like the real exam (26/40 to pass)', async () => {
    const { svc, tick } = await setup()
    const v = svc.start({ mode: 'standard', nonNative: false })
    const q0 = v.questions[0]!
    tick(30)
    svc.answer({ attemptId: v.attemptId, index: 0, given: wrong(q0), marked: true, timeSec: 30, elapsedSec: 30 })
    tick(30)
    svc.answer({
      attemptId: v.attemptId,
      index: 0,
      given: KEY.get(q0.stem)!,
      marked: false,
      timeSec: 60,
      elapsedSec: 60,
    })
    for (let i = 1; i < 26; i++) {
      tick(40)
      svc.answer({
        attemptId: v.attemptId,
        index: i,
        given: KEY.get(v.questions[i]!.stem)!,
        marked: false,
        timeSec: 40,
        elapsedSec: 60 + i * 40,
      })
    }
    const r = svc.submit({ attemptId: v.attemptId, elapsedSec: 60 + 25 * 40 })
    expect(r.summary).toMatchObject({ score: 26, max: 40, passed: true, skipped: 14 })
    expect(r.items[0]).toMatchObject({ ok: true, changes: 1, firstGiven: wrong(q0), timeSec: 60 })
    expect(r.behaviour.changedWrongToCorrect).toBe(1)
    expect(r.items[30]).toMatchObject({ skipped: true, ok: false })
    expect(r.items.every((i) => i.explanation && i.correct.length === i.select)).toBe(true)
    expect(r.chapters.reduce((s, c) => s + c.answered, 0)).toBe(40)
  })

  it('a submitted attempt is immutable (DB triggers), and an unsubmitted one can be discarded', async () => {
    const { kernel, svc, tick } = await setup()
    const v = svc.start({ mode: 'standard', nonNative: false })
    takeExam(svc, tick, v, 20)
    expect(() =>
      svc.answer({ attemptId: v.attemptId, index: 0, given: ['a'], marked: false, timeSec: 1, elapsedSec: 1 }),
    ).toThrow(/đã nộp/)
    expect(() => svc.submit({ attemptId: v.attemptId, elapsedSec: 10 })).toThrow(/đã nộp/)
    raises(kernel, 'UPDATE istqb_attempts SET score = 40 WHERE id = ?', [v.attemptId])
    raises(kernel, 'DELETE FROM istqb_attempts WHERE id = ?', [v.attemptId])
    expect(svc.result(v.attemptId).summary.score).toBe(20)
    expect(() => svc.discard(v.attemptId)).toThrow()
    const w = svc.start({ mode: 'adaptive', nonNative: false, size: 10 })
    expect(svc.discard(w.attemptId)).toBeNull()
    // synced summary row carries no question text; the day counts for the streak
    const row = kernel.db.get<{ details: string }>("SELECT details FROM lesson_attempts WHERE module = 'istqb'")!
    expect(JSON.parse(row.details)).toMatchObject({ mode: 'standard', score: 20, max: 40, passed: false })
    expect(row.details).not.toMatch(/stem|options/)
    expect(kernel.db.value("SELECT COUNT(*) FROM activity_log WHERE module = 'istqb'")).toBe(1)
  })

  it('never trusts a renderer clock ahead of the wall clock; rejects answers after the time limit', async () => {
    const { svc, tick } = await setup()
    const v = svc.start({ mode: 'adaptive', nonNative: false, size: 5 })
    tick(10)
    svc.answer({ attemptId: v.attemptId, index: 0, given: ['a'], marked: false, timeSec: 9999, elapsedSec: 9999 })
    expect(svc.exam(v.attemptId).elapsedSec).toBeLessThanOrEqual(15)
    tick(v.minutes * 60 + 60)
    expect(() =>
      svc.answer({
        attemptId: v.attemptId,
        index: 1,
        given: ['a'],
        marked: false,
        timeSec: 5,
        elapsedSec: v.minutes * 60 + 70,
      }),
    ).toThrow(/hết giờ/i)
    const r = svc.submit({ attemptId: v.attemptId, elapsedSec: v.minutes * 60 + 70 })
    expect(r.summary.durationSec).toBeLessThanOrEqual(v.minutes * 60 + 30)
  })
})

describe('ISTQB – history, comparison, diagnostics', () => {
  it('filters history and compares two standard mock exams as comparable', async () => {
    const { svc, tick } = await setup()
    const a = takeExam(svc, tick, svc.start({ mode: 'standard', nonNative: false }), 20)
    tick(86400)
    const b = takeExam(svc, tick, svc.start({ mode: 'standard', nonNative: false }), 30)
    expect(svc.history().map((h) => h.score)).toEqual([30, 20])
    expect(svc.history({ passed: true }).map((h) => h.score)).toEqual([30])
    const c = svc.compare([b.summary.id, a.summary.id])
    expect(c.attempts.map((x) => x.score)).toEqual([20, 30])
    expect(c.pairs[0]!.result.limitations.filter((l) => !/lặp lại/.test(l))).toEqual([])
    expect(c.loChanges.length).toBeGreaterThan(0)
  })

  it('a diagnostic uses only questions never answered before and is not comparable with a mock exam', async () => {
    const { svc, tick } = await setup()
    const a = takeExam(svc, tick, svc.start({ mode: 'standard', nonNative: false }), 10)
    const seen = new Set(a.items.map((i) => i.qid))
    const focus = a.weakLos.slice(0, 3).map((w) => w.lo)
    const d = svc.start({ mode: 'diagnostic', nonNative: false, focusLos: focus })
    expect(d.questions.every((q) => focus.includes(q.lo))).toBe(true)
    const r = takeExam(svc, tick, d, d.questions.length)
    expect(r.items.every((i) => !seen.has(i.qid) && i.seenBefore === 0)).toBe(true)
    const c = svc.compare([a.summary.id, r.summary.id])
    expect(c.pairs[0]!.result.comparable).toBe(false)
    expect(c.pairs[0]!.result.limitations.join(' ')).toMatch(/diagnostic/)
  })

  it('the dashboard keeps one strong exam from claiming mastery', async () => {
    const { svc, tick } = await setup()
    takeExam(svc, tick, svc.start({ mode: 'standard', nonNative: false }), 40)
    const d = svc.dashboard()
    expect(d.los.filter((l) => l.answered).every((l) => l.shownBand !== 'potential' && l.shownBand !== 'strong')).toBe(
      true,
    )
    expect(d.readiness.confidence).toBe('low')
    expect(d.bands).toHaveLength(6)
  })

  it('filters history by date and score; the dashboard has standard-exam stats, filters, trends and gaps', async () => {
    const { svc, tick } = await setup()
    for (const n of [15, 20, 25, 30]) {
      takeExam(svc, tick, svc.start({ mode: 'standard', nonNative: false }), n)
      tick(86400)
    }
    expect(svc.history({ minPct: 60 }).map((h) => h.score)).toEqual([30, 25])
    expect(svc.history({ maxPct: 50 }).map((h) => h.score)).toEqual([20, 15])
    expect(svc.history({ from: '2026-12-04' }).map((h) => h.score)).toEqual([30, 25])
    expect(svc.history({ to: '2026-12-02' }).map((h) => h.score)).toEqual([15])

    const d = svc.dashboard()
    expect(d.stats).toMatchObject({
      attempts: 4,
      standardAttempts: 4,
      avgPct: 56,
      bestPct: 75,
      firstPct: 38,
      latestPct: 75,
      passRate: 25,
      improvementPerExam: 12.5,
      confidence: 'moderate',
    })
    expect(d.trend).toHaveLength(4)
    expect(d.loTrend.length).toBeGreaterThan(0)
    expect(d.critical.length).toBeGreaterThan(0)
    for (const c of d.critical) expect(c.answered >= 2 && (c.recurring || c.pct < 65)).toBe(true)

    const f = svc.dashboard({ from: '2026-12-04' })
    expect(f.stats.standardAttempts).toBe(2)
    expect(f.trend.map((t) => t.score)).toEqual([25, 30])
    // a filter can never hide a bad exam from the readiness verdict
    expect(f.readiness).toEqual(d.readiness)
    expect(svc.dashboard({ mode: 'diagnostic' }).stats).toMatchObject({
      attempts: 0,
      avgPct: null,
      confidence: 'insufficient',
    })
  })

  it('a diagnostic tops up an exhausted LO with new reviewed questions aimed at the recorded mistakes', async () => {
    const { kernel, svc, tick } = await setup()
    const perLo = new Map<string, number>()
    for (const q of BUNDLED) perLo.set(q.lo, (perLo.get(q.lo) ?? 0) + 1)
    const lo = [...perLo.entries()].filter(([, n]) => n <= 4).sort((a, b) => a[1] - b[1])[0]![0]
    // answer every question of that LO wrongly, so nothing unseen is left and misconceptions are recorded
    takeExam(svc, tick, svc.start({ mode: 'diagnostic', nonNative: false, focusLos: [lo] }), 0)
    expect(() => svc.start({ mode: 'diagnostic', nonNative: false, focusLos: [lo] })).toThrow(/Không đủ câu hỏi mới/)

    const run = vi.spyOn(kernel.ai, 'run')
    const prep = await svc.prepareDiagnostic({ focusLos: [lo] })
    expect(prep.focusLos).toEqual([lo])
    expect(prep.generated).toBe(3)
    expect(prep.unseen[0]!.lo).toBe(lo)
    expect(prep.unseen[0]!.count).toBeGreaterThanOrEqual(3)
    const gen = run.mock.calls.find(([spec]) => spec.id === 'istqb.generate')!
    const input = gen[1] as { target: { misconceptions: string[]; wrongStems: string[] } }
    expect(input.target.wrongStems.length).toBeGreaterThan(0)
    expect(input.target.misconceptions.length).toBeGreaterThan(0)

    const v = svc.start({ mode: 'diagnostic', nonNative: false, focusLos: [lo] })
    expect(v.questions.length).toBeGreaterThanOrEqual(3)
    expect(v.questions.every((q) => q.lo === lo)).toBe(true)
    // the exam screen shows one neutral practice label; the new questions are the mock-generated ones
    expect(v.questions.filter((q) => q.stem.startsWith('[Mock')).length).toBe(3)
    // a single focus LO aims at 4 unseen questions: one more is generated, after that nothing
    svc.discard(v.attemptId)
    expect((await svc.prepareDiagnostic({ focusLos: [lo] })).generated).toBe(1)
    run.mockClear()
    expect((await svc.prepareDiagnostic({ focusLos: [lo] })).generated).toBe(0)
    expect(run).not.toHaveBeenCalled()
  })
})

describe('ISTQB – strict assessment reports', () => {
  it('stores every report as a new audited version and never overwrites one', async () => {
    const { kernel, svc, tick } = await setup()
    const a = takeExam(svc, tick, svc.start({ mode: 'standard', nonNative: false }), 24)
    const r1 = await svc.report({ kind: 'attempt', attemptIds: [a.summary.id] })
    const r2 = await svc.report({ kind: 'attempt', attemptIds: [a.summary.id] })
    expect([r1.version, r2.version]).toEqual([1, 2])
    expect(r1).toMatchObject({
      syllabusVersion: '4.0.1',
      promptId: 'istqb.assess',
      promptVersion: 1,
      criteriaVersion: 'assessment-criteria-1',
    })
    expect(r1.provider).toBeTruthy()
    expect(r1.attemptIds).toEqual([a.summary.id])
    expect(r1.questionIds).toHaveLength(40)
    expect(svc.reportGet(r1.id).createdAt).toBe(r1.createdAt)
    raises(kernel, "UPDATE istqb_reports SET data = '{}' WHERE id = ?", [r1.id])
    raises(kernel, 'DELETE FROM istqb_reports WHERE id = ?', [r1.id])
    const data = r1.data as AssessmentReport
    expect(FLATTERY.test(JSON.stringify(data))).toBe(false)
    expect(data.strengths).toEqual([]) // one exam never validates a strength
    expect(['low', 'insufficient']).toContain(data.confidence)
    expect(svc.reports().map((x) => x.version)).toEqual([2, 1])
    const g = await svc.report({ kind: 'readiness', attemptIds: [] })
    expect(g.subject).toBe('all')
  })

  it('the report check rejects praise, unvalidated strengths, unknown LOs and a changed confidence', () => {
    const input: AssessInput = {
      kind: 'attempt',
      evidence: {
        confidence: 'low',
        validatedLos: [],
        weakLos: [{ lo: 'FL-4.2.2', answered: 4, correct: 1, band: 'critical', recurring: true }],
        patterns: [{ kind: 'calculation_error', count: 1, sessions: 1, strength: 'hypothesis', los: ['FL-4.2.2'] }],
        limitations: ['Chỉ có 1 bài.'],
        readiness: null,
        facts: ['Bài 1: 24/40.'],
      },
      los: { 'FL-4.2.2': 'Apply boundary value analysis' },
    }
    const ok = mockAssessment(input)
    expect(checkAssessment(input, ok)).toBeNull()
    expect(checkAssessment(input, { ...ok, summaryVi: 'Bạn làm xuất sắc, chắc chắn đỗ!' })).toMatch(/praise/)
    expect(checkAssessment(input, { ...ok, strengths: [{ lo: 'FL-4.2.2', evidenceVi: 'x' }] })).toMatch(/not validated/)
    expect(checkAssessment(input, { ...ok, summaryVi: 'Yếu ở FL-1.1.1.' })).toMatch(/not in the evidence/)
    expect(checkAssessment(input, { ...ok, confidence: 'high' })).toMatch(/confidence/)
    expect(
      checkAssessment(input, {
        ...ok,
        patterns: [{ kind: 'calculation_error', evidenceVi: 'x', strength: 'confirmed' }],
      }),
    ).toMatch(/strength/)
    expect(checkAssessment(input, { ...ok, limitationsVi: [] })).toMatch(/limitation/)
  })

  it('explains a reviewed question with a new verification question, stored as a report', async () => {
    const { svc, tick } = await setup()
    const a = takeExam(svc, tick, svc.start({ mode: 'adaptive', nonNative: false, size: 5 }), 2)
    const e = await svc.explain({ attemptId: a.summary.id, index: 4 })
    expect(e.kind).toBe('explanation')
    expect(e.questionIds).toEqual([`${a.items[4]!.qid}@${a.items[4]!.qversion}`])
    const data = e.data as { check: { stem: string; answer: string[] } }
    expect(data.check.stem).not.toBe(a.items[4]!.stem)
  })
})

describe('ISTQB – question pipeline', () => {
  it('keeps the source key when the AI reviewer disagrees, and flags the question instead', async () => {
    const { svc } = await setup()
    // mock reviewer always answers the first option; the source key is b
    const res = await svc.importQuestions({ text: 'Which of the following is a typical test objective?\nAnswer: b' })
    expect(res.added).toHaveLength(1)
    const q = res.added[0]!
    expect(q).toMatchObject({ source: 'image-import', official: false, answer: ['b'], status: 'flagged' })
    expect(q.review?.conflict).toBe(true)
    expect(q.review?.independentAnswer).toEqual(['a'])
    expect(q.note).toMatch(/giữ nguyên/)
  })

  it('a question without a key waits for the learner, and a chosen key becomes a new version', async () => {
    const { svc } = await setup()
    const { added } = await svc.importQuestions({ text: 'Which of the following is a typical test objective?' })
    const q = added[0]!
    expect(q).toMatchObject({ answer: [], status: 'needs_review' })
    expect(() => svc.setStatus({ id: q.id, version: 1, status: 'approved' })).toThrow(/chưa có đáp án/)
    const v2 = svc.setStatus({ id: q.id, version: 1, status: 'approved', answer: ['b'] })
    expect(v2).toMatchObject({ version: 2, answer: ['b'], status: 'approved' })
    expect(svc.bank({ status: 'approved' }).find((x) => x.id === q.id)!.version).toBe(2)
    // duplicates are not imported twice
    expect(
      (await svc.importQuestions({ text: 'Which of the following is a typical test objective?' })).skipped[0],
    ).toMatch(/trùng/)
  })

  it('official sample questions are private, classified by the official LO map, and kept out of practice exams', async () => {
    const { svc } = await setup()
    const { added } = await svc.importQuestions({
      text: 'Which of the following is a typical test objective?\nAnswer: a',
      sample: { set: 'A', firstNumber: 3 },
    })
    const q = added[0]!
    expect(q).toMatchObject({ source: 'sample-import', official: true, status: 'approved' })
    expect(q.lo).toBe(SYLLABUS.sampleExamLos.A!.find((s) => s.number === 1)!.lo) // the text says question 1
    expect(q.originLabel).toMatch(/Sample Exam A/)
    expect(svc.overview().sampleSets).toEqual([{ set: 'A', questions: 1 }])
    const std = svc.start({ mode: 'standard', nonNative: false })
    expect(std.questions.some((x) => x.official)).toBe(false)
    svc.discard(std.attemptId)
    const s = svc.start({ mode: 'sample', nonNative: false, sampleSet: 'A' })
    expect(s.questions).toHaveLength(1)
    expect(s.questions[0]!.official).toBe(true)
  })

  it('AI-generated questions are labelled, reviewed and usable only after the review passes', async () => {
    const { svc } = await setup()
    const { added } = await svc.generate({ lo: 'FL-4.2.2', count: 2 })
    expect(added.length).toBeGreaterThanOrEqual(1)
    for (const q of added) {
      expect(q.originLabel).toMatch(/do AI tạo.*không phải câu hỏi chính thức/)
      expect(q.review?.stages).toHaveLength(11)
      expect(q.status).toBe('approved')
      expect(q.explanation?.optionsVi.a).toMatch(/^Đúng/)
    }
  })
})

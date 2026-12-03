// ISTQB learning-gap and comparison reports (prompt v2, assessment-criteria-2): the full report structure from the
// rule-based fallback (no AI key), the strict validator that keeps the AI from inventing LOs or changing computed
// numbers and trends, and old stored reports that still read as they were.
import { describe, expect, it, vi } from 'vitest'
import { BUNDLED, LO_BY_ID, SYLLABUS } from '../../src/modules/istqb/main/content'
import {
  AssessmentSchema,
  checkAssessment,
  FLATTERY,
  mockAssessment,
  type AssessInput,
  type AssessmentOutput,
} from '../../src/modules/istqb/main/prompts'
import { GlossaryService } from '../../src/modules/istqb/main/glossary'
import { IstqbService } from '../../src/modules/istqb/main/service'
import type { AssessEvidence, ComparisonEvidence } from '../../src/modules/istqb/shared/report'
import type { ExamView } from '../../src/modules/istqb/shared/types'
import type { AssessmentReport } from '../../src/modules/istqb/shared/views'
import { makeKernel } from '../helpers/kernel'

const KEY = new Map(BUNDLED.map((q) => [q.stem, q.answer]))
const wrong = (v: ExamView['questions'][number]) => {
  const key = KEY.get(v.stem)!
  return v.options
    .filter((o) => !key.includes(o.key))
    .slice(0, v.select)
    .map((o) => o.key)
}

/** No AI key: every report goes through the rule-based wording, exactly as for a learner without a key. */
async function setup() {
  let t = new Date('2026-12-02T08:00:00Z').getTime()
  const { kernel } = await makeKernel({ mockAi: false, now: () => new Date(t) })
  let seed = 0
  const svc = new IstqbService(kernel, () => ((seed = (seed * 9301 + 49297) % 233280), seed / 233280))
  const tick = (sec: number) => (t += sec * 1000)
  return { kernel, svc, tick }
}

/** Answers the first `correct` questions right and the rest wrong; the last 8 answers come late (time pressure). */
function takeExam(svc: IstqbService, tick: (s: number) => void, view: ExamView, correct: number) {
  let elapsed = 0
  const n = view.questions.length
  view.questions.forEach((q, i) => {
    // the learner lingers before the last 8 questions, which are then answered in the final 15% of the time
    const sec = i === n - 8 ? Math.round(view.minutes * 60 * 0.88) - elapsed : i > n - 8 ? 20 : 50
    tick(sec)
    elapsed += sec
    svc.answer({
      attemptId: view.attemptId,
      index: i,
      given: i < correct ? KEY.get(q.stem)! : wrong(q),
      marked: false,
      timeSec: Math.min(sec, 90),
      elapsedSec: elapsed,
    })
  })
  return svc.submit({ attemptId: view.attemptId, elapsedSec: elapsed })
}

const ALL_LOS = Object.fromEntries(SYLLABUS.los.map((l) => [l.id, l.text]))
const ALL_SECTIONS = Object.fromEntries(SYLLABUS.los.map((l) => [l.id, l.section]))

/** Checks a stored report the way the AI gateway checks an AI answer: schema first, then the strict validator. */
function valid(kind: AssessInput['kind'], evidence: unknown, data: unknown) {
  const parsed = AssessmentSchema.safeParse(data)
  expect(parsed.success, JSON.stringify(parsed.error?.issues?.slice(0, 3))).toBe(true)
  const input: AssessInput = { kind, evidence: evidence as AssessEvidence, los: ALL_LOS, loSections: ALL_SECTIONS }
  expect(checkAssessment(input, parsed.data!)).toBeNull()
}

describe('ISTQB reports – learning gap report without an AI key', () => {
  it('has the full structure: overall, critical gaps, improvement analysis and a study plan', async () => {
    const { kernel, svc, tick } = await setup()
    const run = vi.spyOn(kernel.ai, 'run')
    for (const n of [14, 18, 22, 26, 30, 34]) {
      takeExam(svc, tick, svc.start({ mode: 'standard', nonNative: false }), n)
      tick(86400)
    }
    const r = await svc.report({ kind: 'gaps', attemptIds: [] })
    expect(run).toHaveBeenCalled() // the AI was tried; without a key the rules wrote the report
    expect(r).toMatchObject({
      provider: 'rules',
      model: 'deterministic',
      promptVersion: 2,
      criteriaVersion: 'assessment-criteria-2',
    })
    const ev = r.evidence as AssessEvidence
    const d = r.data as AssessmentReport
    valid('gaps', ev, d)
    expect(FLATTERY.test(JSON.stringify(d))).toBe(false)

    // overall: computed readiness and trend, Vietnamese labels only
    expect(d.overall).toMatchObject({ readiness: svc.dashboard().readiness.level, scoreTrend: 'improving' })
    expect(ev.trend).toMatchObject({ standardAttempts: 6, firstPct: 35, latestPct: 85, improvementPerExam: 10 })
    expect(d.overall!.scoreTrendVi).toMatch(/lần đầu 35%, gần nhất 85%/)
    expect(d.overall!.masteryVi).toMatch(/Ước lượng hiện tại/)
    expect(d.overall!.masteryVi).toMatch(/Chưa luyện thuật ngữ/)
    expect(d.readinessVi).not.toMatch(/not_ready|borderline|approaching|likely_ready|Mức sẵn sàng:/)
    expect(d.readinessVi.startsWith(ev.readiness!.levelVi)).toBe(true)

    // critical weaknesses carry chapter, topic (section), LO, evidence, mistakes, misconception and a correction
    expect(d.weaknesses.length).toBeGreaterThan(0)
    for (const w of d.weaknesses) {
      const lo = LO_BY_ID.get(w.lo)!
      expect(w.chapter).toBe(lo.chapter)
      expect(w.section).toBe(lo.section)
      expect(w.mistakes).toBeGreaterThan(0)
      expect(w.evidenceVi).toMatch(/Đúng \d+\/\d+ câu/)
      expect(w.correctionVi).toBeTruthy()
    }
    expect(d.weaknesses.some((w) => w.misconception)).toBe(true)
    for (const w of ev.weakLos.filter((x) => x.recurring)) expect(d.weaknesses.map((x) => x.lo)).toContain(w.lo)

    // improvement analysis: the latest three exams against the three before
    expect(ev.changeBasis).toBe('3 bài gần nhất với 3 bài trước đó')
    expect(ev.loChanges.length).toBeGreaterThan(0)
    const listed = [...d.improvement!.improved, ...d.improvement!.unchanged, ...d.improvement!.regressed]
    expect(listed.map((i) => i.lo).sort()).toEqual(ev.loChanges.map((c) => c.lo).sort())
    expect(d.improvement!.summaryVi).toMatch(/Điểm yếu trước đây|Không có LO nào dưới 65%/)

    // the study plan: what, why, syllabus section, practice, verification, when to reassess
    expect(d.recommendations.length).toBeGreaterThanOrEqual(2)
    for (const rec of d.recommendations) {
      expect(rec.actionVi && rec.whyVi && rec.practiceVi && rec.verifyVi && rec.reassessVi).toBeTruthy()
      if (rec.los.length) expect(rec.los.map((lo) => ALL_SECTIONS[lo])).toContain(rec.sectionRef)
    }
    expect(d.recommendations[0]!.los).toEqual([d.weaknesses[0]!.lo])
    expect(d.comparison).toBeNull()
  })

  it('an attempt report compares the attempt with the earlier ones and uses terminology accuracy', async () => {
    const { kernel, svc, tick } = await setup()
    takeExam(svc, tick, svc.start({ mode: 'standard', nonNative: false }), 12)
    tick(86400)
    const b = takeExam(svc, tick, svc.start({ mode: 'standard', nonNative: false }), 30)
    const gloss = new GlossaryService(kernel, () => 0.5)
    for (const q of gloss.quiz({ count: 6 })) gloss.answer({ qid: q.qid, optionId: q.options[0]!.id })
    const r = await svc.report({ kind: 'attempt', attemptIds: [b.summary.id] })
    const ev = r.evidence as AssessEvidence
    const d = r.data as AssessmentReport
    valid('attempt', ev, d)
    expect(ev.changeBasis).toBe('bài này với 1 bài trước đó')
    expect(ev.terminology).toMatchObject({ answered: 6 })
    expect(d.overall!.masteryVi).toMatch(/Thuật ngữ: đúng \d+\/6 lượt luyện/)
    expect(d.overall!.readiness).toBeNull()
    expect(d.readinessVi).toMatch(/không đánh giá mức sẵn sàng/)
  })
})

describe('ISTQB reports – comparison report', () => {
  it('feeds chapter, K-level and LO changes, behaviour and memory signal, and words all of them', async () => {
    const { kernel, svc, tick } = await setup()
    const run = vi.spyOn(kernel.ai, 'run')
    const a = takeExam(svc, tick, svc.start({ mode: 'standard', nonNative: false }), 16)
    tick(86400)
    const b = takeExam(svc, tick, svc.start({ mode: 'standard', nonNative: false }), 30)
    const r = await svc.report({ kind: 'comparison', attemptIds: [b.summary.id, a.summary.id] })
    const input = run.mock.calls.at(-1)![1] as AssessInput
    const ce = input.evidence.comparison as ComparisonEvidence
    expect(ce.chapters.map((c) => c.key)).toEqual(['1', '2', '3', '4', '5', '6'])
    expect(ce.kLevels.map((k) => k.key)).toEqual(['K1', 'K2', 'K3'])
    expect(ce.scoreDeltaPct).toBe(35)
    expect(ce.attempts).toHaveLength(2)
    expect(ce.attempts[1]).toMatchObject({ pct: 75, lateAnswered: 8 })
    expect(ce.attempts[1]!.avgTimeSec).toBeGreaterThan(0)
    expect(['improved', 'improved_unverified']).toContain(ce.verdict)
    // every LO the comparison mentions has its text and section for the AI and the validator
    for (const x of [...ce.repeated, ...ce.newlyCorrect, ...ce.newlyWrong])
      expect(input.loSections[x.lo]).toBe(LO_BY_ID.get(x.lo)!.section)

    const d = r.data as AssessmentReport
    valid('comparison', r.evidence, d)
    expect(checkAssessment(input, AssessmentSchema.parse(d))).toBeNull()
    const c = d.comparison!
    expect(c.verdict).toBe(ce.verdict)
    expect(c.repeatedMistakes.map((x) => x.lo)).toEqual(ce.repeated.map((x) => x.lo))
    expect(c.newKnowledge.map((x) => [x.lo, x.validated])).toEqual(ce.newlyCorrect.map((x) => [x.lo, x.validated]))
    expect(c.realImprovementVi.length + c.noImprovementVi.length + c.regressionVi.length).toBeGreaterThan(0)
    expect(c.timePressureVi).toMatch(/15% thời gian cuối/)
    expect(c.memorisationVi).toBeTruthy()
    expect(c.summaryVi).toMatch(/40% → 75%/)

    // the on-screen comparison shows behaviour and the memory signal per attempt
    const view = svc.compare([a.summary.id, b.summary.id])
    expect(view.behaviour).toHaveLength(2)
    expect(view.memory.map((m) => m.id)).toEqual([a.summary.id, b.summary.id])
  })
})

// ---------- the strict validator ----------
const CMP: ComparisonEvidence = {
  comparable: true,
  verdict: 'improved',
  scoreDeltaPct: 10,
  attempts: [1, 2].map((n) => ({
    id: `a${n}`,
    mode: 'standard',
    date: `2026-12-0${n}T08:00:00Z`,
    score: 20 + n * 4,
    max: 40,
    pct: 50 + n * 10,
    durationSec: 3000,
    avgTimeSec: 75,
    avgTimeCorrectSec: 70,
    avgTimeWrongSec: 80,
    changed: 2,
    changedCorrectToWrong: 1,
    changedWrongToCorrect: 1,
    skipped: 0,
    lateAnswered: 6,
    lateCorrectPct: 50,
    earlyCorrectPct: 65,
    fastWrong: 0,
    repeated: 0,
    repeatPct: null,
    newPct: 60,
    possibleMemorisation: false,
  })),
  chapters: [1, 2, 3, 4, 5, 6].map((c) => ({
    key: String(c),
    before: 50,
    after: c === 4 ? 30 : 70,
    delta: c === 4 ? -20 : 20,
  })),
  kLevels: ['K1', 'K2', 'K3'].map((k) => ({ key: k, before: 60, after: 60, delta: 0 })),
  repeated: [{ lo: 'FL-4.2.2', before: { answered: 1, correct: 0 }, after: { answered: 1, correct: 0 } }],
  newlyCorrect: [
    { lo: 'FL-4.2.1', before: { answered: 1, correct: 0 }, after: { answered: 1, correct: 1 }, validated: true },
  ],
  newlyWrong: [{ lo: 'FL-2.1.1', before: { answered: 1, correct: 1 }, after: { answered: 1, correct: 0 } }],
  unresolved: ['FL-4.2.2'],
  patterns: [],
}

function fixture(kind: AssessInput['kind'] = 'gaps'): AssessInput {
  const evidence: AssessEvidence = {
    confidence: 'moderate',
    validatedLos: [],
    weakLos: [
      {
        lo: 'FL-4.2.2',
        answered: 6,
        correct: 2,
        band: 'critical',
        recurring: true,
        chapter: 4,
        section: '4.2',
        sectionTitle: 'Black-box Test Techniques',
        k: 3,
        mistakes: 4,
        misconception: 'technique_misapplied',
        misconceptionCount: 3,
        unseenAnswered: 4,
        unseenCorrect: 1,
      },
      {
        lo: 'FL-1.1.1',
        answered: 3,
        correct: 2,
        band: 'weak',
        recurring: false,
        chapter: 1,
        section: '1.1',
        sectionTitle: 'What is Testing?',
        k: 1,
        mistakes: 1,
        misconception: null,
        misconceptionCount: 0,
        unseenAnswered: 3,
        unseenCorrect: 2,
      },
    ],
    patterns: [{ kind: 'technique_misapplied', count: 3, sessions: 2, strength: 'confirmed', los: ['FL-4.2.2'] }],
    limitations: ['Mới có 2 đề chuẩn.'],
    readiness:
      kind === 'comparison'
        ? null
        : { level: 'not_ready', levelVi: 'Chưa sẵn sàng', confidence: 'moderate', risks: ['Chương 4 dưới ngưỡng.'] },
    facts: ['Đề chuẩn 1: 24/40 (60%).', 'Đề chuẩn 2: 28/40 (70%).'],
    trend: {
      direction: 'improving',
      standardAttempts: 2,
      firstPct: 60,
      latestPct: 70,
      avgPct: 65,
      bestPct: 70,
      improvementPerExam: 10,
      confidence: 'low',
    },
    mastery: { answered: 80, correct: 52, pct: 65, band: 'basic', losTested: 40, losTotal: 64 },
    loChanges: [
      {
        lo: 'FL-2.1.1',
        before: { answered: 2, correct: 2 },
        after: { answered: 2, correct: 0 },
        trend: 'regressed',
        validated: false,
        wasWeak: false,
      },
      {
        lo: 'FL-4.2.1',
        before: { answered: 2, correct: 0 },
        after: { answered: 2, correct: 2 },
        trend: 'improved',
        validated: true,
        wasWeak: true,
      },
      {
        lo: 'FL-3.1.1',
        before: { answered: 2, correct: 1 },
        after: { answered: 2, correct: 1 },
        trend: 'unchanged',
        validated: false,
        wasWeak: true,
      },
    ],
    changeBasis: 'bài gần nhất với 1 bài trước đó',
    terminology: {
      answered: 20,
      correct: 11,
      pct: 55,
      termsPractised: 12,
      confidence: 'moderate',
      weakest: ['test basis'],
    },
    comparison: kind === 'comparison' ? CMP : null,
  }
  const los = ['FL-4.2.2', 'FL-1.1.1', 'FL-2.1.1', 'FL-4.2.1', 'FL-3.1.1']
  return {
    kind,
    evidence,
    los: Object.fromEntries(los.map((lo) => [lo, ALL_LOS[lo]!])),
    loSections: Object.fromEntries(los.map((lo) => [lo, ALL_SECTIONS[lo]!])),
  }
}

describe('ISTQB reports – strict validator', () => {
  const input = fixture()
  const ok = mockAssessment(input)
  const w0 = ok.weaknesses.find((w) => w.lo === 'FL-4.2.2')!
  const withWeak = (patch: Partial<AssessmentOutput['weaknesses'][number]>): AssessmentOutput => ({
    ...ok,
    weaknesses: ok.weaknesses.map((w) => (w.lo === 'FL-4.2.2' ? { ...w, ...patch } : w)),
  })

  it('accepts the rule-based report, which follows the schema and states every section', () => {
    expect(AssessmentSchema.safeParse(ok).success).toBe(true)
    expect(checkAssessment(input, ok)).toBeNull()
    expect(ok.overall).toMatchObject({ readiness: 'not_ready', scoreTrend: 'improving' })
    expect(ok.readinessVi).toMatch(/^Chưa sẵn sàng \(/)
    expect(w0).toMatchObject({ chapter: 4, section: '4.2', mistakes: 4, misconception: 'technique_misapplied' })
    expect(w0.correctionVi).toMatch(/kỹ thuật/)
    expect(ok.improvement.improved).toEqual([expect.objectContaining({ lo: 'FL-4.2.1', validated: true })])
    expect(ok.improvement.regressed.map((i) => i.lo)).toEqual(['FL-2.1.1'])
    expect(ok.improvement.summaryVi).toMatch(/Điểm yếu trước đây: 1\/2 LO đã cải thiện/)
    expect(ok.overall.masteryVi).toMatch(/Thuật ngữ: đúng 11\/20/)
    expect(ok.recommendations[0]).toMatchObject({ los: ['FL-4.2.2'], sectionRef: '4.2' })
    // a weak terminology score adds a terminology drill to the plan
    expect(ok.recommendations.some((r) => /thuật ngữ/.test(r.actionVi))).toBe(true)
  })

  it('rejects praise, unvalidated strengths, unknown LOs and a changed confidence (as before)', () => {
    expect(checkAssessment(input, { ...ok, summaryVi: 'Bạn làm xuất sắc, chắc chắn đỗ!' })).toMatch(/praise/)
    expect(checkAssessment(input, { ...ok, strengths: [{ lo: 'FL-4.2.2', evidenceVi: 'x' }] })).toMatch(/not validated/)
    expect(checkAssessment(input, { ...ok, summaryVi: 'Yếu ở FL-6.1.1.' })).toMatch(/not in the evidence/)
    expect(checkAssessment(input, { ...ok, confidence: 'high' })).toMatch(/confidence/)
    expect(
      checkAssessment(input, {
        ...ok,
        patterns: [{ kind: 'technique_misapplied', evidenceVi: 'x', strength: 'hypothesis' }],
      }),
    ).toMatch(/strength/)
    expect(checkAssessment(input, { ...ok, limitationsVi: [] })).toMatch(/limitation/)
    // a negated promise is a caveat, a promise is not
    expect(FLATTERY.test('Có khả năng sẵn sàng (không đảm bảo đỗ)')).toBe(false)
    expect(FLATTERY.test('Bạn sẽ đảm bảo đỗ')).toBe(true)
  })

  it('rejects invented LOs anywhere in the new sections', () => {
    const invented = { lo: 'FL-6.1.1', validated: false, noteVi: 'x' }
    expect(checkAssessment(input, { ...ok, weaknesses: [...ok.weaknesses, { ...w0, lo: 'FL-6.1.1' }] })).toMatch(
      /FL-6.1.1/,
    )
    // a known LO that is not weak in the evidence is no weakness either
    expect(checkAssessment(input, { ...ok, weaknesses: [...ok.weaknesses, { ...w0, lo: 'FL-3.1.1' }] })).toMatch(
      /not a weak LO/,
    )
    expect(checkAssessment(input, { ...ok, improvement: { ...ok.improvement, unchanged: [invented] } })).toMatch(
      /not in the evidence/,
    )
    expect(
      checkAssessment(input, {
        ...ok,
        recommendations: [{ ...ok.recommendations[0]!, los: ['FL-6.1.1'] }],
      }),
    ).toMatch(/not in the evidence/)
  })

  it('rejects changed numbers, labels and trends', () => {
    expect(checkAssessment(input, { ...ok, overall: { ...ok.overall, scoreTrend: 'declining' } })).toMatch(/trend/)
    expect(checkAssessment(input, { ...ok, overall: { ...ok.overall, readiness: 'approaching' } })).toMatch(/readiness/)
    expect(checkAssessment(input, withWeak({ mistakes: 1 }))).toMatch(/4 mistakes/)
    expect(checkAssessment(input, withWeak({ section: '4.3' }))).toMatch(/section 4.2/)
    expect(checkAssessment(input, withWeak({ misconception: 'calculation_error' }))).toMatch(/misconception/)
    // a regressed LO may not be called unchanged, and may not be left out
    const moved = {
      ...ok.improvement,
      regressed: [],
      unchanged: [...ok.improvement.unchanged, ...ok.improvement.regressed],
    }
    expect(checkAssessment(input, { ...ok, improvement: moved })).toMatch(/FL-2.1.1 is not unchanged/)
    expect(checkAssessment(input, { ...ok, improvement: { ...ok.improvement, regressed: [] } })).toMatch(
      /regressed FL-2.1.1 is missing/,
    )
    // an improvement only from repeated questions may not be called validated
    const flipped = { ...ok.improvement, improved: ok.improvement.improved.map((i) => ({ ...i, validated: false })) }
    expect(checkAssessment(input, { ...ok, improvement: flipped })).toMatch(/validated=true/)
    // a repeated mistake may not be hidden
    expect(checkAssessment(input, { ...ok, weaknesses: ok.weaknesses.filter((w) => w.lo !== 'FL-4.2.2') })).toMatch(
      /recurring weakness FL-4.2.2 is missing/,
    )
    // the study plan points at the syllabus section of its own LO
    expect(
      checkAssessment(input, { ...ok, recommendations: [{ ...ok.recommendations[0]!, sectionRef: '1.1' }] }),
    ).toMatch(/section/)
    expect(checkAssessment(input, { ...ok, comparison: mockAssessment(fixture('comparison')).comparison })).toMatch(
      /only a comparison report/,
    )
  })

  it('keeps the comparison verdict, repeated mistakes and newly acquired knowledge as computed', () => {
    const cin = fixture('comparison')
    const cok = mockAssessment(cin)
    expect(AssessmentSchema.safeParse(cok).success).toBe(true)
    expect(checkAssessment(cin, cok)).toBeNull()
    const c = cok.comparison!
    expect(c.verdict).toBe('improved')
    expect(c.regressionVi.join(' ')).toMatch(/Chương 4: 50% → 30%/)
    expect(c.regressionVi.join(' ')).toMatch(/FL-2\.1\.1/)
    expect(c.realImprovementVi.join(' ')).toMatch(/Chương 1: 50% → 70%/)
    expect(c.timePressureVi).toMatch(/50% \(6 câu\) so với 65%/)
    expect(checkAssessment(cin, { ...cok, comparison: { ...c, verdict: 'unchanged' } })).toMatch(/verdict/)
    expect(checkAssessment(cin, { ...cok, comparison: { ...c, repeatedMistakes: [] } })).toMatch(
      /repeated mistake FL-4.2.2 is missing/,
    )
    expect(
      checkAssessment(cin, {
        ...cok,
        comparison: { ...c, newKnowledge: c.newKnowledge.map((x) => ({ ...x, validated: false })) },
      }),
    ).toMatch(/validated=true/)
    expect(
      checkAssessment(cin, {
        ...cok,
        comparison: { ...c, newKnowledge: [{ lo: 'FL-4.2.2', evidenceVi: 'x', validated: true }] },
      }),
    ).toMatch(/not newly correct/)
    expect(
      checkAssessment(cin, { ...cok, comparison: { ...c, unresolved: [{ lo: 'FL-1.1.1', evidenceVi: 'x' }] } }),
    ).toMatch(/not an unresolved/)
    expect(checkAssessment(cin, { ...cok, comparison: null })).toMatch(/comparison section is missing/)
  })
})

describe('ISTQB reports – stored reports from before v2', () => {
  it('still read and list unchanged, and a new report becomes a new version beside them', async () => {
    const { kernel, svc, tick } = await setup()
    const a = takeExam(svc, tick, svc.start({ mode: 'standard', nonNative: false }), 20)
    const old = {
      summaryVi: 'Đề chuẩn: 20/40.',
      strengths: [],
      weaknesses: [{ lo: 'FL-4.2.2', evidenceVi: '1/4 câu đúng.', severity: 'critical' }],
      patterns: [],
      recommendations: [{ actionVi: 'Làm bài chẩn đoán.', los: ['FL-4.2.2'], whyVi: 'Cần kiểm chứng.' }],
      readinessVi: 'Mức sẵn sàng: not_ready.',
      confidence: 'low',
      limitationsVi: ['Dữ liệu còn ít.'],
    }
    kernel.db.run(
      `INSERT INTO istqb_reports(kind, subject, version, attempt_ids, question_ids, syllabus_version, scoring_version,
         criteria_version, provider, model, prompt_id, prompt_version, evidence, data, created_at)
       VALUES ('attempt', ?, 1, ?, '[]', '4.0.1', 'ctfl-4.0.1/scoring-1', 'assessment-criteria-1', 'rules',
         'deterministic', 'istqb.assess', 1, ?, ?, '2026-12-01T08:00:00.000Z')`,
      [
        a.summary.id,
        JSON.stringify([a.summary.id]),
        JSON.stringify({ confidence: 'low', validatedLos: [], weakLos: [], patterns: [], limitations: [] }),
        JSON.stringify(old),
      ],
    )
    const [listed] = svc.reports()
    expect(listed).toMatchObject({ version: 1, summary: 'Đề chuẩn: 20/40.' })
    const v1 = svc.reportGet(listed!.id)
    expect(v1).toMatchObject({ promptVersion: 1, criteriaVersion: 'assessment-criteria-1' })
    const d1 = v1.data as AssessmentReport
    expect(d1.overall).toBeUndefined()
    expect(d1.improvement).toBeUndefined()
    expect(d1.weaknesses[0]!.chapter).toBeUndefined()

    const v2 = await svc.report({ kind: 'attempt', attemptIds: [a.summary.id] })
    expect(v2).toMatchObject({ version: 2, promptVersion: 2, criteriaVersion: 'assessment-criteria-2' })
    expect(svc.reportGet(listed!.id).data).toEqual(old)
    expect(svc.reports().map((r) => r.version)).toEqual([2, 1])
  })
})

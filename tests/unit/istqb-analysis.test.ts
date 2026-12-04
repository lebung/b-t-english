import { describe, expect, it } from 'vitest'
import syllabusJson from '../../src/modules/istqb/content/ctfl-syllabus.json'
import {
  assembleAdaptive,
  assembleStandard,
  bandOf,
  behaviourOf,
  bySection,
  compareLo,
  comparability,
  confidenceOf,
  errorPatterns,
  loChanges,
  masteryByLo,
  memorySignal,
  readinessOf,
  scoreItems,
  seeded,
  similarity,
  type BankEntry,
} from '../../src/modules/istqb/shared/analysis'
import type { AttemptItem, AttemptRecord, KLevel, Question, Syllabus } from '../../src/modules/istqb/shared/types'

const syllabus = syllabusJson as unknown as Syllabus
// Mức K của một LO
const loK = (lo: string) => syllabus.los.find((l) => l.id === lo)!.k

let seq = 0
// Một câu đã trả lời của LO đó
function item(lo: string, ok: boolean, extra: Partial<AttemptItem> = {}): AttemptItem {
  const k = loK(lo)
  return {
    qid: `q${++seq}`,
    qversion: 1,
    lo,
    chapter: Number(lo.split('-')[1]!.split('.')[0]),
    k,
    select: 1,
    stem: 'Which statement is correct?',
    options: ['a', 'b', 'c', 'd'].map((key) => ({ key, text: key })),
    correct: ['a'],
    source: 'bundled',
    official: false,
    misconceptions: { b: 'concept_confusion', c: 'definition_confusion', d: 'wording_misread' },
    seenBefore: 0,
    given: ok ? ['a'] : ['b'],
    firstGiven: ok ? ['a'] : ['b'],
    changes: 0,
    timeSec: 60,
    marked: false,
    answeredAtSec: 600,
    ...extra,
  }
}

let aseq = 0
// Một lượt làm bài từ các câu đã trả lời
function attempt(items: AttemptItem[], extra: Partial<AttemptRecord> = {}): AttemptRecord {
  const { score, max } = scoreItems(items)
  const n = ++aseq
  return {
    id: `att-${n}`,
    userId: 'u',
    mode: 'standard',
    examId: 'e',
    templateVersion: 'ctfl-4.0.1/tables-1.21',
    syllabusVersion: '4.0.1',
    scoringVersion: 'ctfl-4.0.1/scoring-1',
    config: { questions: items.length, minutes: 60, passScore: 26, nonNative: false, focusLos: [], title: 't' },
    status: 'submitted',
    startedAt: `2026-11-${String(n).padStart(2, '0')}T08:00:00Z`,
    submittedAt: `2026-11-${String(n).padStart(2, '0')}T09:00:00Z`,
    durationSec: 3000,
    score,
    maxScore: max,
    passed: score >= Math.ceil(max * 0.65),
    items,
    ...extra,
  }
}

// Đề đầy đủ 40 câu theo blueprint, đúng `correct` câu
function fullExam(correct: number, extra: Partial<AttemptRecord> = {}, seen = 0) {
  const los = syllabus.blueprint.flatMap((g) => Array.from({ length: g.questions }, (_, i) => g.los[i % g.los.length]!))
  return attempt(
    los.map((lo, i) => item(lo, i < correct, { seenBefore: seen })),
    extra,
  )
}

describe('syllabus extract', () => {
  it('has the official CTFL structure', () => {
    expect(syllabus.los).toHaveLength(64)
    expect(syllabus.blueprint.reduce((s, g) => s + g.questions, 0)).toBe(40)
    expect(syllabus.exam).toMatchObject({ questions: 40, passScore: 26, minutes: 60, minutesNonNative: 75 })
    const k = (n: KLevel) => syllabus.blueprint.filter((g) => g.k === n).reduce((s, g) => s + g.questions, 0)
    expect([k(1), k(2), k(3)]).toEqual([8, 24, 8])
  })
})

describe('mastery bands', () => {
  it('maps percentages to the configured thresholds', () => {
    expect([0, 49, 50, 64, 65, 74, 75, 84, 85, 94, 95, 100].map(bandOf)).toEqual([
      'critical',
      'critical',
      'weak',
      'weak',
      'basic',
      'basic',
      'good',
      'good',
      'strong',
      'strong',
      'potential',
      'potential',
    ])
  })

  it('caps a perfect score with little evidence at "good"', () => {
    const a = attempt([item('FL-1.1.1', true), item('FL-1.1.1', true)])
    const m = masteryByLo([a], syllabus.los).find((x) => x.lo === 'FL-1.1.1')!
    expect(m.pct).toBe(100)
    expect(m.band).toBe('potential')
    expect(m.shownBand).toBe('good')
    expect(m.gated).toBe(true)
    expect(m.confidence).toBe('insufficient')
  })

  it('allows strong/potential only after several sessions with unseen questions and no recurring error', () => {
    const as = [1, 2, 3].map(() => attempt([item('FL-4.2.1', true), item('FL-4.2.1', true)]))
    const m = masteryByLo(as, syllabus.los).find((x) => x.lo === 'FL-4.2.1')!
    expect(m.sessions).toBe(3)
    expect(m.shownBand).toBe('potential')
    expect(m.gated).toBe(false)
  })

  it('does not count repeated questions as unseen evidence', () => {
    const as = [1, 2, 3].map(() =>
      attempt([item('FL-4.2.1', true, { seenBefore: 2 }), item('FL-4.2.1', true, { seenBefore: 1 })]),
    )
    const m = masteryByLo(as, syllabus.los).find((x) => x.lo === 'FL-4.2.1')!
    expect(m.unseenAnswered).toBe(0)
    expect(m.gated).toBe(true)
  })

  it('flags an error repeated in two sessions', () => {
    const as = [attempt([item('FL-5.1.4', false)]), attempt([item('FL-5.1.4', false)])]
    const m = masteryByLo(as, syllabus.los).find((x) => x.lo === 'FL-5.1.4')!
    expect(m.recurringError).toBe(true)
    expect(m.misconceptions.concept_confusion).toBe(2)
  })

  it('ignores in-progress attempts', () => {
    const a = attempt([item('FL-1.1.1', false)], { status: 'in_progress' })
    expect(masteryByLo([a], syllabus.los).find((x) => x.lo === 'FL-1.1.1')!.answered).toBe(0)
  })

  it('confidence grows with answers and sessions', () => {
    expect(confidenceOf(2, 1)).toBe('insufficient')
    expect(confidenceOf(5, 3)).toBe('low')
    expect(confidenceOf(8, 2)).toBe('moderate')
    expect(confidenceOf(20, 4)).toBe('high')
  })
})

describe('behaviour and error patterns', () => {
  it('measures answer changes, skips, guessing and late answers', () => {
    const a = attempt([
      item('FL-4.2.1', false, { firstGiven: ['a'], changes: 1 }),
      item('FL-4.2.2', true, { firstGiven: ['c'], given: ['a'], changes: 2 }),
      item('FL-4.2.3', false, { given: [], firstGiven: null }),
      item('FL-1.4.1', false, { timeSec: 8 }),
      item('FL-1.4.2', true, { answeredAtSec: 3500 }),
    ])
    const b = behaviourOf(a)
    expect(b.changedCorrectToWrong).toBe(1)
    expect(b.changedWrongToCorrect).toBe(1)
    expect(b.skipped).toBe(1)
    expect(b.fastWrong).toBe(1)
    expect(b.pressure.lateAnswered).toBe(1)
  })

  it('rates a pattern seen in several sessions as confirmed, a single one as a hypothesis', () => {
    const as = [1, 2, 3].map(() => attempt([item('FL-4.2.2', false, { given: ['d'] })]))
    const p = errorPatterns(as).find((x) => x.kind === 'wording_misread')!
    expect(p.strength).toBe('confirmed')
    const once = errorPatterns([attempt([item('FL-4.2.2', false, { given: ['c'] })])]).find(
      (x) => x.kind === 'definition_confusion',
    )!
    expect(once.strength).toBe('hypothesis')
  })

  it('detects a missed NOT in a negative stem', () => {
    const a = attempt([item('FL-1.2.1', false, { stem: 'Which of the following is NOT a test objective?' })])
    expect(errorPatterns([a]).some((p) => p.kind === 'negative_keyword_missed')).toBe(true)
  })
})

describe('comparison', () => {
  it('treats two standard blueprint exams as comparable', () => {
    const c = comparability(fullExam(24), fullExam(30))
    expect(c.comparable).toBe(true)
    expect(c.limitations).toEqual([])
  })

  it('lists the limitations of comparing a diagnostic with a standard exam', () => {
    const diag = attempt([item('FL-4.2.1', true), item('FL-4.2.2', false)], { mode: 'diagnostic' })
    const c = comparability(fullExam(30), diag)
    expect(c.comparable).toBe(false)
    expect(c.limitations.join(' ')).toMatch(/chẩn đoán/)
    expect(c.limitations.join(' ')).not.toMatch(/standard|diagnostic/)
    expect(c.limitations.join(' ')).toMatch(/Số câu khác nhau/)
  })

  it('flags a different estimated difficulty, and makes no claim for attempts without a difficulty snapshot', () => {
    const tag = (e: ReturnType<typeof fullExam>, d: 'easy' | 'medium' | 'hard') =>
      attempt(e.items.map((i) => ({ ...i, difficulty: d })))
    const hard = comparability(tag(fullExam(24), 'medium'), tag(fullExam(30), 'easy'))
    expect(hard.comparable).toBe(false)
    expect(hard.limitations.join(' ')).toContain('Độ khó ước tính khác nhau (trung bình 2.0 và 1.0')
    expect(comparability(tag(fullExam(24), 'medium'), tag(fullExam(30), 'medium')).comparable).toBe(true)
    expect(comparability(fullExam(24), tag(fullExam(30), 'hard')).comparable).toBe(true)
  })

  it('warns when the score may come from repeated questions', () => {
    const a = fullExam(20)
    const b = attempt(a.items.map((i) => ({ ...i, seenBefore: 1, given: i.correct })))
    expect(comparability(a, b).limitations.join(' ')).toMatch(/nhớ câu/)
    expect(
      memorySignal(attempt([...b.items.slice(0, 10), ...a.items.slice(30).map((i) => ({ ...i, given: ['b'] }))]))
        .possibleMemorisation,
    ).toBe(true)
  })

  it('needs at least two answers on both sides to call a trend', () => {
    const before = attempt([item('FL-4.2.1', false), item('FL-4.2.1', false), item('FL-1.1.1', false)])
    const after = attempt([item('FL-4.2.1', true), item('FL-4.2.1', true), item('FL-1.1.1', true)])
    const ch = loChanges([before], [after], syllabus.los)
    expect(ch.find((c) => c.lo === 'FL-4.2.1')!.trend).toBe('improved')
    expect(ch.find((c) => c.lo === 'FL-4.2.1')!.validatedWithNewQuestions).toBe(true)
    expect(ch.find((c) => c.lo === 'FL-1.1.1')!.trend).toBe('insufficient')
  })
})

describe('readiness', () => {
  it('is not assessable without a standard exam', () => {
    const r = readinessOf([attempt([item('FL-1.1.1', true)], { mode: 'diagnostic' })], syllabus.los)
    expect(r.level).toBe('not_ready')
    expect(r.confidence).toBe('insufficient')
  })

  it('treats a score just above the pass mark as borderline', () => {
    const r = readinessOf([fullExam(27)], syllabus.los)
    expect(r.level).toBe('borderline')
    expect(r.confidence).toBe('low')
  })

  it('never reports readiness from one strong exam with high confidence, and never promises a pass', () => {
    // Một đề 40 câu phủ tối đa 40 trong 64 LO: không bao giờ vượt "approaching"
    const one = readinessOf([fullExam(38)], syllabus.los)
    expect(one.level).toBe('approaching')
    expect(one.confidence).toBe('low')
    expect(one.risks.join(' ')).toMatch(/LO chưa được kiểm tra/)
    // Khi mọi LO đều được trả lời (vd luyện thích ứng) thì đề mạnh đó có thể là likely ready
    const all = attempt(
      syllabus.los.map((l) => item(l.id, true)),
      { mode: 'adaptive' },
    )
    const covered = readinessOf([all, fullExam(38)], syllabus.los)
    expect(covered.coverage).toEqual({ answered: 64, total: 64 })
    expect(covered.level).toBe('likely_ready')
    expect(covered.confidence).toBe('low')
    const three = readinessOf([fullExam(36), fullExam(37), fullExam(38)], syllabus.los)
    expect(three.confidence).toBe('high')
    expect(JSON.stringify(three)).not.toMatch(/chắc chắn đỗ|đảm bảo đỗ|guarantee/i)
  })

  it('downgrades when the good score comes from repeated questions only', () => {
    const r = readinessOf([fullExam(38, {}, 2), fullExam(38, {}, 2), fullExam(38, {}, 2)], syllabus.los)
    expect(r.evidence.join(' ')).not.toMatch(/chưa từng gặp/)
    expect(r.level).toBe('approaching')
    expect(r.risks.join(' ')).toMatch(/câu đã gặp/)
  })
})

describe('exam assembly', () => {
  const q = (lo: string, n: number): Question => ({
    id: `${lo}-${n}`,
    version: 1,
    source: 'bundled',
    official: false,
    originLabel: 'test',
    provenance: {},
    private: false,
    syllabusVersion: '4.0.1',
    lo,
    chapter: Number(lo.split('-')[1]!.split('.')[0]),
    k: loK(lo),
    select: 1,
    difficulty: 'medium',
    stem: `Question ${lo} ${n}`,
    options: [],
    answer: ['a'],
    syllabusRef: lo.slice(3),
    explanation: null,
    status: 'approved',
    review: null,
    createdAt: '2026-12-02',
  })
  const bank: BankEntry[] = syllabus.los.flatMap((l) =>
    [1, 2, 3].map((n) => ({ q: q(l.id, n), exposure: n === 1 ? 3 : 0 })),
  )

  it('builds a standard exam that follows the blueprint exactly', () => {
    const { questions, missing } = assembleStandard(syllabus.blueprint, bank, seeded(7))
    expect(missing).toEqual([])
    expect(questions).toHaveLength(40)
    for (const g of syllabus.blueprint) expect(questions.filter((x) => g.los.includes(x.lo))).toHaveLength(g.questions)
    expect(questions.filter((x) => x.k === 3)).toHaveLength(8)
    expect(new Set(questions.map((x) => x.id)).size).toBe(40)
    expect(questions.filter((x) => x.id.endsWith('-1')).length).toBeLessThan(5)
    // Như đề thật: câu theo thứ tự giáo trình
    const order = questions.map((x) => x.lo)
    expect(order).toEqual(order.slice().sort(compareLo))
  })

  it('follows the official group rules on every seed', () => {
    const k3 = ['FL-4.2.1', 'FL-4.2.2', 'FL-4.2.3', 'FL-4.2.4', 'FL-4.5.3', 'FL-5.1.4', 'FL-5.1.5', 'FL-5.5.1']
    const always = ['FL-1.3.1', 'FL-1.5.2', 'FL-2.1.2', 'FL-2.1.3', 'FL-4.1.1', 'FL-5.1.7', 'FL-5.4.1', 'FL-6.1.1']
    for (let seed = 1; seed <= 60; seed++) {
      const los = assembleStandard(syllabus.blueprint, bank, seeded(seed)).questions.map((x) => x.lo)
      // Nhóm ít câu hơn LO: mỗi câu một LO khác nhau
      for (const g of syllabus.blueprint) {
        const inG = los.filter((lo) => g.los.includes(lo))
        if (g.questions <= g.los.length) expect(new Set(inG).size).toBe(inG.length)
      }
      for (const lo of k3) expect(los.filter((x) => x === lo)).toHaveLength(1)
      for (const lo of always) expect(los).toContain(lo)
      // Chương 5 theo bảng v1.21: đúng một câu 5.2.2–5.2.4
      expect(los.filter((x) => /^FL-5\.2\.[234]$/.test(x))).toHaveLength(1)
    }
  })

  it('reports blueprint groups the bank cannot fill', () => {
    const small = bank.filter((b) => b.q.lo !== 'FL-6.2.1')
    expect(assembleStandard(syllabus.blueprint, small, seeded(1)).missing).toEqual([
      { group: ['FL-6.2.1'], need: 1, have: 0 },
    ])
  })

  it('is reproducible for the same seed', () => {
    const a = assembleStandard(syllabus.blueprint, bank, seeded(42)).questions.map((x) => x.id)
    const b = assembleStandard(syllabus.blueprint, bank, seeded(42)).questions.map((x) => x.id)
    expect(a).toEqual(b)
  })

  it('weights an adaptive exam towards weak Learning Objectives', () => {
    const as = [1, 2].map(() =>
      attempt([item('FL-4.2.1', false), item('FL-4.2.1', false), item('FL-1.1.1', true), item('FL-1.1.1', true)]),
    )
    const m = masteryByLo(as, syllabus.los)
    const qs = assembleAdaptive(m, bank, 20, seeded(3))
    expect(qs).toHaveLength(20)
    expect(qs.filter((x) => x.lo === 'FL-4.2.1').length).toBeGreaterThan(qs.filter((x) => x.lo === 'FL-1.1.1').length)
    const focused = assembleAdaptive(m, bank, 6, seeded(3), ['FL-4.2.1', 'FL-4.2.2'])
    expect(focused.every((x) => ['FL-4.2.1', 'FL-4.2.2'].includes(x.lo))).toBe(true)
  })

  // Số câu của các LO khớp `pick` mà đề thích ứng lấy, cộng qua 30 seed
  const countOver = (pick: (lo: string) => boolean, run: (seed: number) => Question[]) =>
    Array.from({ length: 30 }, (_, s) => run(s + 1).filter((x) => pick(x.lo)).length).reduce((a, b) => a + b, 0)

  it('brings back Learning Objectives not practised for a while', () => {
    const now = new Date('2026-12-02T08:00:00Z')
    const old = attempt([item('FL-1.1.1', true), item('FL-1.1.1', true)], { submittedAt: '2026-11-01T09:00:00Z' })
    const fresh = attempt([item('FL-2.1.1', true), item('FL-2.1.1', true)], { submittedAt: '2026-12-01T09:00:00Z' })
    const m = masteryByLo([old, fresh], syllabus.los)
    const run = (seed: number) => assembleAdaptive(m, bank, 40, seeded(seed), [], { now })
    expect(countOver((lo) => lo === 'FL-1.1.1', run)).toBeGreaterThan(countOver((lo) => lo === 'FL-2.1.1', run))
  })

  it('adds questions from chapters practised far less than the exam weighs them', () => {
    const share: Record<number, number> = {}
    for (const g of syllabus.blueprint) share[g.chapter] = (share[g.chapter] ?? 0) + g.questions / 40
    // 30 câu trải trên chương 1, 2, 3, 5, 6 (sai hai lần: yếu, lặp lại); chương 4 chưa luyện
    const los = ['FL-1.1.1', 'FL-2.1.1', 'FL-3.1.1', 'FL-5.1.1', 'FL-6.1.1']
    const as = [1, 2].map(() => attempt(los.flatMap((lo) => [item(lo, false), item(lo, false), item(lo, true)])))
    const m = masteryByLo(as, syllabus.los)
    const ch4 = (lo: string) => lo.startsWith('FL-4.')
    const plain = countOver(ch4, (s) => assembleAdaptive(m, bank, 20, seeded(s)))
    const weighted = countOver(ch4, (s) => assembleAdaptive(m, bank, 20, seeded(s), [], { chapterShare: share }))
    expect(weighted).toBeGreaterThan(plain)
  })

  it('picks a difficulty that suits the current level of the LO', () => {
    const lo = 'FL-4.2.1'
    const levels = ['easy', 'medium', 'hard'] as const
    const graded: BankEntry[] = levels.flatMap((d) =>
      [1, 2, 3].map((n) => ({ q: { ...q(lo, n), id: `${lo}-${d}-${n}`, difficulty: d }, exposure: 0 })),
    )
    const masteryFor = (ok: boolean) =>
      masteryByLo(
        [1, 2].map(() => attempt([item(lo, ok), item(lo, ok), item(lo, ok)])),
        syllabus.los,
      )
    const hard = (m: ReturnType<typeof masteryByLo>) =>
      Array.from({ length: 40 }, (_, s) =>
        assembleAdaptive(m, graded, 6, seeded(s + 1), [lo]).filter((x) => x.difficulty === 'hard'),
      ).flat().length
    expect(hard(masteryFor(false))).toBeLessThan(hard(masteryFor(true)))
  })
})

describe('results per syllabus section (topic)', () => {
  it('pools the LOs of a section and caps a high rate without strong evidence', () => {
    const a = attempt([item('FL-4.2.1', true), item('FL-4.2.2', true), item('FL-4.2.3', true), item('FL-1.1.1', false)])
    const topics = bySection([a], syllabus.los)
    expect(topics.map((t) => t.key)).toEqual([...new Set(syllabus.los.map((l) => l.section))])
    const t42 = topics.find((t) => t.key === '4.2')!
    expect(t42).toMatchObject({ answered: 3, correct: 3, pct: 100, band: 'potential', shownBand: 'good' })
    expect(t42.los).toContain('FL-4.2.1')
    expect(topics.find((t) => t.key === '1.1')).toMatchObject({ answered: 1, correct: 0, shownBand: 'critical' })
    expect(topics.find((t) => t.key === '6.1')).toMatchObject({ answered: 0 })
  })
})

describe('duplicate detection', () => {
  it('scores near-identical stems high and unrelated stems low', () => {
    const a =
      'Which test technique is most suitable for testing the boundaries of an input field accepting ages from 18 to 65?'
    const b =
      'Which test technique is most suitable for testing the boundaries of an input field that accepts ages from 18 to 65?'
    expect(similarity(a, b)).toBeGreaterThan(0.6)
    expect(similarity(a, 'What is the main purpose of a retrospective in an agile team?')).toBeLessThan(0.1)
  })
})

describe('adaptive exams and the learner K-level results', () => {
  it('gives more questions to the K-level the learner keeps getting wrong', () => {
    const bankK: BankEntry[] = syllabus.los.flatMap((l) =>
      [1, 2].map((n) => ({
        q: {
          id: `${l.id}-${n}`,
          version: 1,
          source: 'bundled',
          official: false,
          originLabel: 't',
          provenance: {},
          private: false,
          syllabusVersion: '4.0.1',
          lo: l.id,
          chapter: l.chapter,
          k: l.k,
          select: 1,
          difficulty: 'medium',
          stem: `Q ${l.id} ${n}`,
          options: [],
          answer: ['a'],
          syllabusRef: l.section,
          explanation: null,
          status: 'approved',
          review: null,
          createdAt: '2026-12-02',
        } as Question,
        exposure: 0,
      })),
    )
    const as = [
      attempt(syllabus.los.map((l) => item(l.id, l.k !== 1))),
      attempt(syllabus.los.map((l) => item(l.id, l.k !== 1))),
    ]
    const m = masteryByLo(as, syllabus.los)
    const k1 = Array.from({ length: 20 }, (_, s) => assembleAdaptive(m, bankK, 20, seeded(s + 1)))
      .flat()
      .filter((q) => q.k === 1).length
    const share = syllabus.los.filter((l) => l.k === 1).length / syllabus.los.length
    expect(k1 / 400).toBeGreaterThan(share)
  })
})

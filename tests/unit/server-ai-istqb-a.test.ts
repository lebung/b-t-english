// Việc AI istqb.assess của máy chủ: kiểm tra đầu vào, prompt desktop, kiểm tra kết quả theo bằng chứng, vòng sửa
import { describe, expect, it } from 'vitest'
import { InvalidOutput } from '../../supabase/functions/_shared/gemini'
import {
  assessPrompt,
  checkAssessment,
  parseAssessInput,
  readAssessment,
} from '../../supabase/functions/_shared/tasks/istqb-a'
import { AI_TASKS } from '../../supabase/functions/_shared/tasks/index'
import { BadInput } from '../../supabase/functions/_shared/tasks/types'
import { FakeAi } from '../helpers/fakeEdge'

// Bằng chứng như điện thoại tính (evidenceFor) cho báo cáo lỗ hổng
const INPUT = {
  kind: 'gaps',
  evidence: {
    confidence: 'low',
    validatedLos: [],
    weakLos: [
      {
        lo: 'FL-4.2.1',
        answered: 4,
        correct: 1,
        band: 'critical',
        recurring: true,
        chapter: 4,
        section: '4.2',
        sectionTitle: 'Black-Box Test Techniques',
        k: 3,
        mistakes: 3,
        misconception: 'technique_misapplied',
        misconceptionCount: 2,
        unseenAnswered: 2,
        unseenCorrect: 0,
      },
    ],
    patterns: [{ kind: 'technique_misapplied', count: 3, sessions: 2, strength: 'confirmed', los: ['FL-4.2.1'] }],
    limitations: ['Bài thích ứng/chẩn đoán cố ý tập trung vào điểm yếu.'],
    readiness: { level: 'not_ready', levelVi: 'Chưa sẵn sàng', confidence: 'low', risks: ['Mới có 1 đề chuẩn.'] },
    facts: ['Đề chuẩn: 20/40 (50%).'],
    trend: {
      direction: 'insufficient',
      standardAttempts: 1,
      firstPct: 50,
      latestPct: 50,
      avgPct: 50,
      bestPct: 50,
      improvementPerExam: null,
      confidence: 'insufficient',
    },
    mastery: { answered: 40, correct: 20, pct: 50, band: 'weak', losTested: 20, losTotal: 64 },
    loChanges: [
      {
        lo: 'FL-1.1.1',
        before: { answered: 2, correct: 0 },
        after: { answered: 2, correct: 2 },
        trend: 'improved',
        validated: true,
        wasWeak: true,
      },
    ],
    changeBasis: 'bài gần nhất với 1 bài trước đó',
    terminology: null,
    comparison: null,
  },
  los: { 'FL-4.2.1': 'Use equivalence partitioning', 'FL-1.1.1': 'Identify typical test objectives' },
  loSections: { 'FL-4.2.1': '4.2', 'FL-1.1.1': '1.1' },
}

// Báo cáo đúng theo bằng chứng
const GOOD = {
  summaryVi: 'Đề chuẩn: 20/40 (50%). Lỗ hổng cần xử lý trước: FL-4.2.1 (1/4).',
  overall: {
    readiness: 'not_ready',
    scoreTrend: 'insufficient',
    scoreTrendVi: 'Mới có 1 đề chuẩn 40 câu (cần ít nhất 2).',
    masteryVi: 'Đúng 20/40 câu (50%), đã kiểm tra 20/64 LO. Chưa luyện thuật ngữ.',
  },
  strengths: [],
  weaknesses: [
    {
      lo: 'FL-4.2.1',
      evidenceVi: 'Đúng 1/4 câu, sai 3 câu; sai lặp lại ở 2 phiên.',
      severity: 'critical',
      chapter: 4,
      section: '4.2',
      mistakes: 3,
      misconception: 'technique_misapplied',
      correctionVi: 'Làm lại từng bước của kỹ thuật trên giấy.',
    },
  ],
  patterns: [{ kind: 'technique_misapplied', evidenceVi: '3 lần trong 2 phiên.', strength: 'confirmed' }],
  improvement: {
    summaryVi: '1 LO tiến bộ (đã kiểm chứng bằng câu mới).',
    improved: [{ lo: 'FL-1.1.1', validated: true, noteVi: '0/2 → 2/2, đã kiểm chứng bằng câu mới.' }],
    unchanged: [],
    regressed: [],
  },
  comparison: null,
  recommendations: [
    {
      actionVi: 'Ôn FL-4.2.1 – mục 4.2.',
      los: ['FL-4.2.1'],
      whyVi: 'Đúng 1/4 câu.',
      sectionRef: '4.2',
      practiceVi: 'Làm bài chẩn đoán FL-4.2.1 với 4–6 câu mới.',
      verifyVi: 'Đúng ít nhất 3/4 câu mới.',
      reassessVi: 'Làm lại sau 1–2 ngày.',
    },
  ],
  readinessVi: 'Chưa sẵn sàng (độ tin cậy thấp).',
  confidence: 'low',
  limitationsVi: ['Bài thích ứng/chẩn đoán cố ý tập trung vào điểm yếu.'],
}

const task = AI_TASKS['istqb.assess']!

describe('ai task istqb.assess', () => {
  it('is registered and validates structured input only', () => {
    expect(task).toBeDefined()
    expect(() => task.parse({ kind: 'prompt', evidence: INPUT.evidence })).toThrow(BadInput)
    expect(() => task.parse({ kind: 'gaps' })).toThrow(BadInput)
    expect(() => task.parse({ kind: 'gaps', evidence: { ...INPUT.evidence, confidence: 'sure' } })).toThrow(BadInput)
    expect(() => task.parse({ ...INPUT, evidence: { ...INPUT.evidence, facts: ['x'.repeat(70_000)] } })).toThrow(
      BadInput,
    )
    const parsed = parseAssessInput({ ...INPUT, los: { ...INPUT.los, 'not an lo': 'x' } })
    expect(parsed.los['not an lo']).toBeUndefined()
    expect(parsed.evidence.weakLos[0]).toMatchObject({ lo: 'FL-4.2.1', recurring: true, mistakes: 3 })
    const p = assessPrompt(parsed)
    expect(p.system).toContain('strict, evidence-based ISTQB CTFL assessor')
    expect(p.messages[0]!.content).toContain('Report type: gaps')
    expect(p.messages[0]!.content).toContain('FL-4.2.1')
  })

  it('accepts a report that follows the evidence', async () => {
    const ai = new FakeAi().push(GOOD)
    const out = (await task.run({ ai, now: new Date() }, task.parse(INPUT))) as {
      report: { confidence: string; weaknesses: unknown[] }
      provider: string
      model: string
    }
    expect(out).toMatchObject({ provider: 'gemini', model: 'gemini' })
    expect(out.report.confidence).toBe('low')
    expect(out.report.weaknesses).toHaveLength(1)
    expect(ai.inputs).toHaveLength(1)
    expect(ai.inputs[0]).toMatchObject({ json: true, maxOutputTokens: 7000, temperature: 0.2 })
  })

  it('asks the model to fix a report that praises or changes computed values', async () => {
    const ai = new FakeAi().push({ ...GOOD, summaryVi: `Tuyệt vời! ${GOOD.summaryVi}` }, GOOD)
    await task.run({ ai, now: new Date() }, task.parse(INPUT))
    expect(ai.inputs).toHaveLength(2)
    expect(ai.inputs[1]!.messages.at(-1)!.content).toContain('praise')

    const parsed = parseAssessInput(INPUT)
    expect(checkAssessment(parsed, readAssessment(GOOD))).toBeNull()
    expect(checkAssessment(parsed, readAssessment({ ...GOOD, confidence: 'high' }))).toMatch(/confidence/)
    expect(checkAssessment(parsed, readAssessment({ ...GOOD, weaknesses: [] }))).toMatch(/recurring weakness/)
    expect(
      checkAssessment(parsed, readAssessment({ ...GOOD, strengths: [{ lo: 'FL-1.1.1', evidenceVi: 'Đúng hết.' }] })),
    ).toMatch(/not validated/)
    expect(checkAssessment(parsed, readAssessment({ ...GOOD, summaryVi: 'FL-6.1.1 là điểm yếu.' }))).toMatch(
      /FL-6\.1\.1/,
    )
    expect(() => readAssessment({ ...GOOD, overall: undefined })).toThrow(InvalidOutput)
    expect(() => readAssessment({ ...GOOD, recommendations: [] })).toThrow(InvalidOutput)
  })

  it('fails after one unsuccessful repair so the phone falls back to the rule-based wording', async () => {
    const ai = new FakeAi().push('{}', '{"summaryVi":""}')
    await expect(task.run({ ai, now: new Date() }, task.parse(INPUT))).rejects.toThrow()
    expect(ai.inputs).toHaveLength(2)
  })
})

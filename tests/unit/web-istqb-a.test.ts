// Phân tích ISTQB trên điện thoại (nhóm istqb-a): lịch sử có lọc, so sánh, dashboard, trang chủ, trạng thái học,
// bằng chứng báo cáo, lời theo luật, dòng istqb_reports đúng cột desktop và luồng tạo báo cáo (AI / dự phòng)
import { describe, expect, it } from 'vitest'
import { SYLLABUS } from '../../src/modules/istqb/main/content'
import type { AttemptRecord } from '../../src/modules/istqb/shared/types'
import { terminologyAccuracy } from '../../web/src/lib/glossary'
import { questionsFromCache, startAttempt, submitAttempt, type StartMode } from '../../web/src/lib/istqb'
import { mockAssessment } from '../../web/src/lib/istqb-analysis/assess'
import { evidenceFor } from '../../web/src/lib/istqb-analysis/evidence'
import {
  AssessmentSchema,
  checkAnswerRow,
  generateReport,
  newReportHref,
  nextVersion,
  reportHref,
  reportKey,
  reportRow,
  reportsFromCache,
  ReportError,
  selectForReport,
} from '../../web/src/lib/istqb-analysis/reports'
import {
  compareAttempts,
  CompareError,
  countByStatus,
  dashboardOf,
  deltaVsPrevious,
  diagnoseHref,
  firstVsLatest,
  historyOf,
  homeOverview,
  learnStatusOf,
  togglePick,
} from '../../web/src/lib/istqb-analysis/views'
import { applyRows, emptyCache, type PushRow, type SyncCache } from '../../web/src/lib/sync'

const seq = (p = 'id') => {
  let n = 0
  return () => `${p}-${++n}`
}
const QS = questionsFromCache(null)
const NO_TERMS = terminologyAccuracy(new Map())

// Một bài đã nộp: trả lời đúng theo tỉ lệ (theo vị trí câu), nộp vào ngày cho trước
async function done(mode: StartMode, day: string, rightPct: number, id: string, prior: AttemptRecord[] = []) {
  const now = new Date(`${day}T08:00:00Z`)
  const a = await startAttempt({
    mode,
    nonNative: false,
    size: 20,
    attempts: prior,
    questions: QS,
    now,
    uuid: () => id,
    rng: () => 0.3,
  })
  const n = a.items.length
  const items = a.items.map((it, i) => ({
    ...it,
    given:
      i < Math.round((n * rightPct) / 100) ? it.correct : [it.options.find((o) => !it.correct.includes(o.key))!.key],
    firstGiven: it.correct,
    timeSec: 30,
    answeredAtSec: (i + 1) * 30,
  }))
  const end = new Date(now.getTime() + n * 30_000)
  return submitAttempt({ ...a, items, durationSec: n * 30 }, n * 30, end, seq(`${id}-row`)).record
}

async function history() {
  const a1 = await done('standard', '2026-11-01', 50, 'a1')
  const a2 = await done('adaptive', '2026-11-05', 60, 'a2', [a1])
  const a3 = await done('standard', '2026-11-10', 70, 'a3', [a1, a2])
  const a4 = await done('standard', '2026-11-20', 80, 'a4', [a1, a2, a3])
  return [a1, a2, a3, a4]
}

const cacheWith = (rows: PushRow[]): SyncCache =>
  applyRows(
    emptyCache('user'),
    rows.map((r, i) => ({ ...r, seq: i + 1 })),
  )

describe('web ISTQB analysis – history, comparison, dashboard', () => {
  it('filters history like the desktop and computes change vs the previous attempt of the same mode', async () => {
    const all = await history()
    const list = historyOf(all)
    expect(list.map((s) => s.id)).toEqual(['a4', 'a3', 'a2', 'a1'])
    expect(deltaVsPrevious(list, 0)).toBe(list[0]!.pct - list[1]!.pct)
    expect(deltaVsPrevious(list, 2)).toBeNull()
    expect(historyOf(all, { mode: 'standard' }).map((s) => s.id)).toEqual(['a4', 'a3', 'a1'])
    expect(historyOf(all, { passed: true }).every((s) => s.passed)).toBe(true)
    expect(historyOf(all, { from: '2026-11-06', to: '2026-11-15' }).map((s) => s.id)).toEqual(['a3'])
    expect(historyOf(all, { minPct: 75 }).map((s) => s.id)).toEqual(['a4'])
    expect(historyOf(all, { maxPct: 55 }).map((s) => s.id)).toEqual(['a1'])
    expect(firstVsLatest(list)).toEqual(['a1', 'a4'])
  })

  it('compares attempts first vs last, with patterns, LO changes and behaviour', async () => {
    const all = await history()
    expect(() => compareAttempts(all, ['a1'])).toThrow(CompareError)
    const cmp = compareAttempts(all, ['a4', 'a1'])
    expect(cmp.attempts.map((a) => a.id)).toEqual(['a1', 'a4'])
    expect(cmp.pairs).toHaveLength(1)
    expect(cmp.behaviour.map((b) => b.id)).toEqual(['a1', 'a4'])
    expect(cmp.memory).toHaveLength(2)
    for (const p of cmp.patterns) expect(['resolved', 'persistent', 'new', 'improving']).toContain(p.status)
  })

  it('builds the dashboard with filters while readiness always uses the whole history', async () => {
    const all = await history()
    const full = dashboardOf(all, {}, NO_TERMS)
    expect(full.stats.attempts).toBe(4)
    expect(full.stats.standardAttempts).toBe(3)
    expect(full.trend.map((t) => t.id)).toEqual(['a1', 'a2', 'a3', 'a4'])
    expect(full.loTrend.length).toBeGreaterThan(0)
    expect(full.topics.length).toBeGreaterThan(0)
    expect(full.los).toHaveLength(SYLLABUS.los.length)
    const last2 = dashboardOf(all, { last: 2 }, NO_TERMS)
    expect(last2.stats.attempts).toBe(2)
    expect(last2.readiness).toEqual(full.readiness)
    expect(dashboardOf(all, { mode: 'adaptive' }, NO_TERMS).stats.attempts).toBe(1)
    for (const c of full.critical) expect(c.answered).toBeGreaterThanOrEqual(2)
  })

  it('links diagnostics to the practice screen and caps the pick at 8 LOs', () => {
    let p: string[] = []
    for (let i = 1; i <= 10; i++) p = togglePick(p, `FL-1.1.${i}`)
    expect(p).toHaveLength(8)
    expect(togglePick(p, 'FL-1.1.1')).not.toContain('FL-1.1.1')
    expect(diagnoseHref(['FL-4.2.1', 'FL-1.1.1'])).toBe('/istqb/practice?diag=FL-4.2.1,FL-1.1.1')
  })

  it('summarises the home page: bank, recent attempts, previous standard exam, priority chapters', async () => {
    const all = await history()
    const ov = homeOverview(all, QS)
    expect(ov.recent[0]!.id).toBe('a4')
    expect(ov.latestStd!.id).toBe('a4')
    expect(ov.prevStd!.id).toBe('a3')
    expect(ov.bank.practice).toBe(ov.bank.approved - ov.bank.official)
    expect(ov.standardMissing).toBe(0)
    expect(ov.priority.length).toBeLessThanOrEqual(2)
    for (const c of ov.priority) expect(c.pct).toBeLessThan(65)
  })

  it('maps mastery bands to learning status like the desktop roadmap', () => {
    expect(learnStatusOf(null)).toBe('new')
    expect(learnStatusOf('critical')).toBe('review')
    expect(learnStatusOf('weak')).toBe('review')
    expect(learnStatusOf('basic')).toBe('learning')
    expect(learnStatusOf('good')).toBe('learning')
    expect(learnStatusOf('strong')).toBe('mastered')
    expect(learnStatusOf('potential')).toBe('mastered')
    expect(countByStatus(['new', 'new', 'review'])).toEqual({ mastered: 0, learning: 0, review: 1, new: 2 })
  })
})

describe('web ISTQB reports – evidence, rule-based wording, rows', () => {
  it('computes evidence for each kind and writes a valid rule-based report', async () => {
    const all = await history()
    for (const kind of ['gaps', 'readiness'] as const) {
      const input = evidenceFor(kind, [], all, NO_TERMS)
      expect(input.evidence.readiness).not.toBeNull()
      const out = mockAssessment(input)
      expect(AssessmentSchema.safeParse(out).success).toBe(true)
      expect(out.confidence).toBe(input.evidence.confidence)
      expect(out.comparison).toBeNull()
    }
    const cmp = evidenceFor('comparison', [all[0]!, all[3]!], all, NO_TERMS)
    expect(cmp.evidence.comparison?.attempts).toHaveLength(2)
    expect(cmp.evidence.changeBasis).toBe('bài đầu với bài cuối được chọn')
    const out = mockAssessment(cmp)
    expect(out.comparison?.verdict).toBe(cmp.evidence.comparison!.verdict)
    expect(AssessmentSchema.safeParse(out).success).toBe(true)
    const one = evidenceFor('attempt', [all[3]!], all, NO_TERMS)
    expect(one.evidence.confidence).not.toBe('high')
    expect(one.evidence.changeBasis).toBe('bài này với 3 bài trước đó')
    // Mọi LO nhắc tới đều có nội dung
    for (const lo of Object.keys(one.los)) expect(one.loSections[lo]).toMatch(/^\d\.\d$/)
  })

  it('validates the selection like the desktop', async () => {
    const all = await history()
    expect(() => selectForReport('attempt', ['a1', 'a2'], all)).toThrow(ReportError)
    expect(() => selectForReport('comparison', ['a1'], all)).toThrow(ReportError)
    expect(() => selectForReport('gaps', [], [])).toThrow(ReportError)
    expect(() => selectForReport('attempt', ['missing'], all)).toThrow(ReportError)
    expect(selectForReport('comparison', ['a4', 'a1'], all).attempts.map((a) => a.id)).toEqual(['a1', 'a4'])
  })

  it('writes istqb_reports rows in the desktop column format with max+1 versions', () => {
    const now = new Date('2026-12-04T03:00:00Z')
    const base = {
      kind: 'gaps' as const,
      subject: 'all',
      attemptIds: ['a1'],
      questionIds: ['q@1'],
      provider: 'rules',
      model: 'deterministic',
      promptId: 'istqb.assess',
      promptVersion: 2,
      evidence: { x: 1 },
      data: { summaryVi: 'Tóm tắt' },
    }
    const desktop = reportRow({ ...base, version: 3 }, now)
    expect(desktop.row_key).toBe('gaps:all:3')
    expect(desktop.row_key).toBe(reportKey('gaps', 'all', 3))
    expect(Object.keys(desktop.data).sort()).toEqual(
      [
        'kind',
        'subject',
        'version',
        'attempt_ids',
        'question_ids',
        'syllabus_version',
        'scoring_version',
        'criteria_version',
        'provider',
        'model',
        'prompt_id',
        'prompt_version',
        'evidence',
        'data',
        'created_at',
      ].sort(),
    )
    expect(typeof desktop.data.data).toBe('string')
    expect(JSON.parse(String(desktop.data.attempt_ids))).toEqual(['a1'])
    const cache = cacheWith([desktop])
    expect(nextVersion(cache, 'gaps', 'all')).toBe(4)
    expect(nextVersion(cache, 'readiness', 'all')).toBe(1)
    const [r] = reportsFromCache(cache)
    expect(r).toMatchObject({ key: 'gaps:all:3', kind: 'gaps', version: 3, summary: 'Tóm tắt', provider: 'rules' })
    expect(r!.evidence).toEqual({ x: 1 })
    expect(reportHref('comparison:a,b:1')).toBe('/istqb/reports/r/comparison%3Aa%2Cb%3A1')
    expect(newReportHref('comparison', ['a', 'b'])).toBe('/istqb/reports/new?kind=comparison&ids=a,b')
    const check = checkAnswerRow(r!, { chosen: 'b', correct: true, itemIndex: 2, lo: 'FL-1.1.1' }, now, () => 'u')
    expect(check).toMatchObject({ tbl: 'istqb_check_answers', row_key: 'web:u' })
    expect(check.data).toMatchObject({ report_key: 'gaps:all:3', chosen: 'b', correct: 1, item_index: 2 })
  })

  it('uses the AI wording when the server answers, otherwise the rule-based report', async () => {
    const all = await history()
    const input = evidenceFor('gaps', [], all, NO_TERMS)
    const report = mockAssessment(input)
    const calls: unknown[] = []
    const ok = {
      invoke: async <T>(_name: string, body: unknown) => {
        calls.push(body)
        return { result: { report, provider: 'gemini', model: 'gemini-x' }, usage: { used: 1, limit: 100 } } as T
      },
    }
    const base = {
      kind: 'gaps' as const,
      ids: [],
      attempts: all,
      cache: null,
      terminology: NO_TERMS,
      now: new Date('2026-12-04T03:00:00Z'),
      errorText: () => 'lỗi AI',
    }
    const ai = await generateReport({ ...base, client: ok })
    expect(ai.fallback).toBeNull()
    expect(ai.key).toBe('gaps:all:1')
    expect(ai.row.data).toMatchObject({ provider: 'gemini', model: 'gemini-x', prompt_id: 'istqb.assess' })
    expect((calls[0] as { kind: string }).kind).toBe('istqb.assess')
    const failing = {
      invoke: async () => {
        throw new Error('down')
      },
    }
    const rules = await generateReport({ ...base, client: failing, cache: cacheWith([ai.row]) })
    expect(rules.fallback).toBe('lỗi AI')
    expect(rules.key).toBe('gaps:all:2')
    expect(rules.row.data).toMatchObject({ provider: 'rules', model: 'deterministic' })
    expect(JSON.parse(String(rules.row.data.attempt_ids))).toEqual(['a1', 'a2', 'a3', 'a4'])
  })
})

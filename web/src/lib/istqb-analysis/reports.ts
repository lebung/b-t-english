// Báo cáo đánh giá ISTQB trên điện thoại: đọc bảng istqb_reports đã đồng bộ, tạo báo cáo mới (AI máy chủ, lỗi thì
// dùng lời theo luật như desktop) và ghi dòng đúng định dạng cột desktop. Khoá tự nhiên kind:subject:version.
import { z } from 'zod'
import { SYLLABUS } from '@modules/istqb/main/content'
import { CRITERIA_VERSION, SCORING_VERSION } from '@modules/istqb/shared/analysis'
import { MISCONCEPTIONS, type AttemptRecord } from '@modules/istqb/shared/types'
import type { AssessmentReport, ExplanationReport, ReportKind, TerminologyAccuracy } from '@modules/istqb/shared/views'
import { askAi, type Invoker } from '../ai'
import { jsonCol } from '../progress'
import type { PushRow, SyncCache } from '../sync'
import { mockAssessment, type AssessmentOutput } from './assess'
import { evidenceFor, type AssessInput, type AssessKind } from './evidence'

export const REPORTS = 'istqb_reports'
export const CHECK_ANSWERS = 'istqb_check_answers'
// Prompt desktop tương ứng (ghi vào dấu vết kiểm toán)
export const ASSESS_PROMPT = { id: 'istqb.assess', version: 2 }

export const KIND_VI: Record<ReportKind, string> = {
  attempt: 'Đánh giá một bài',
  comparison: 'So sánh nhiều bài',
  gaps: 'Lỗ hổng kiến thức',
  readiness: 'Mức sẵn sàng thi',
  explanation: 'Giải thích câu hỏi',
}

// Một báo cáo đã lưu (desktop hay điện thoại), khoá là row_key đồng bộ
export interface StoredReport {
  key: string
  kind: ReportKind
  subject: string
  version: number
  attemptIds: string[]
  questionIds: string[]
  syllabusVersion: string
  scoringVersion: string
  criteriaVersion: string
  provider: string
  model: string
  promptId: string
  promptVersion: number
  createdAt: string
  evidence: unknown
  data: AssessmentReport | ExplanationReport
  summary: string
}

const KINDS: ReportKind[] = ['attempt', 'comparison', 'gaps', 'readiness', 'explanation']

// Khoá tự nhiên của một báo cáo, giống desktop syncTables
export const reportKey = (kind: string, subject: string, version: number) => `${kind}:${subject}:${version}`

// Đọc mọi báo cáo từ cache, mới nhất trước
export function reportsFromCache(cache: SyncCache | null): StoredReport[] {
  const out: StoredReport[] = []
  for (const [key, r] of Object.entries(cache?.rows[REPORTS] ?? {})) {
    if (r.deleted) continue
    const d = r.data
    const kind = String(d.kind ?? '') as ReportKind
    if (!KINDS.includes(kind)) continue
    const data = jsonCol<Record<string, unknown> | null>(d.data, null)
    if (!data || typeof data !== 'object') continue
    out.push({
      key,
      kind,
      subject: String(d.subject ?? ''),
      version: Number(d.version) || 0,
      attemptIds: jsonCol<string[]>(d.attempt_ids, []),
      questionIds: jsonCol<string[]>(d.question_ids, []),
      syllabusVersion: String(d.syllabus_version ?? ''),
      scoringVersion: String(d.scoring_version ?? ''),
      criteriaVersion: String(d.criteria_version ?? ''),
      provider: String(d.provider ?? ''),
      model: String(d.model ?? ''),
      promptId: String(d.prompt_id ?? ''),
      promptVersion: Number(d.prompt_version) || 0,
      createdAt: String(d.created_at ?? r.client_updated_at ?? ''),
      evidence: jsonCol<unknown>(d.evidence, null),
      data: data as unknown as AssessmentReport | ExplanationReport,
      summary: String(
        (data as { summaryVi?: unknown }).summaryVi ?? (data as { conceptVi?: unknown }).conceptVi ?? '',
      ).slice(0, 200),
    })
  }
  return out.sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.version - a.version)
}

// Phiên bản kế tiếp cho kind+subject: lớn nhất trong cache + 1 (tránh trùng với bản desktop đã đồng bộ)
export function nextVersion(cache: SyncCache | null, kind: string, subject: string): number {
  let max = 0
  for (const r of Object.values(cache?.rows[REPORTS] ?? {})) {
    if (r.data.kind === kind && String(r.data.subject) === subject) max = Math.max(max, Number(r.data.version) || 0)
  }
  return max + 1
}

// Chủ thể của báo cáo: "all" cho lỗ hổng/sẵn sàng, danh sách id bài cho bài đơn/so sánh (như desktop)
export const subjectOf = (kind: AssessKind, attempts: AttemptRecord[]) =>
  kind === 'gaps' || kind === 'readiness' ? 'all' : attempts.map((a) => a.id).join(',')

// Dòng istqb_reports theo đúng cột desktop (cột JSON ghi dạng chuỗi)
export function reportRow(
  r: {
    kind: ReportKind
    subject: string
    version: number
    attemptIds: string[]
    questionIds: string[]
    provider: string
    model: string
    promptId: string
    promptVersion: number
    evidence: unknown
    data: unknown
  },
  now: Date,
): PushRow {
  const at = now.toISOString()
  return {
    tbl: REPORTS,
    row_key: reportKey(r.kind, r.subject, r.version),
    data: {
      kind: r.kind,
      subject: r.subject,
      version: r.version,
      attempt_ids: JSON.stringify(r.attemptIds),
      question_ids: JSON.stringify(r.questionIds),
      syllabus_version: SYLLABUS.source.version,
      scoring_version: SCORING_VERSION,
      criteria_version: CRITERIA_VERSION,
      provider: r.provider,
      model: r.model,
      prompt_id: r.promptId,
      prompt_version: r.promptVersion,
      evidence: JSON.stringify(r.evidence),
      data: JSON.stringify(r.data),
      created_at: at,
    },
    deleted: false,
    client_updated_at: at,
  }
}

// Câu trả lời câu kiểm tra của báo cáo giải thích (bảng istqb_check_answers, tham chiếu báo cáo qua report_key)
export function checkAnswerRow(
  r: Pick<StoredReport, 'key' | 'subject' | 'attemptIds'>,
  input: { chosen: string; correct: boolean; itemIndex: number; lo: string },
  now: Date,
  uuid: () => string,
): PushRow {
  const at = now.toISOString()
  return {
    tbl: CHECK_ANSWERS,
    row_key: `web:${uuid()}`,
    data: {
      report_key: r.key,
      attempt_id: r.attemptIds[0] ?? '',
      item_index: input.itemIndex,
      lo: input.lo,
      chosen: input.chosen,
      correct: input.correct ? 1 : 0,
      created_at: at,
    },
    deleted: false,
    client_updated_at: at,
  }
}

export class ReportError extends Error {}

// Kiểm tra lựa chọn bài trước khi tạo báo cáo (như desktop report)
export function selectForReport(
  kind: AssessKind,
  ids: string[],
  all: AttemptRecord[],
): { attempts: AttemptRecord[]; all: AttemptRecord[] } {
  const done = all
    .filter((a) => a.status === 'submitted')
    .sort((a, b) => (a.submittedAt ?? '').localeCompare(b.submittedAt ?? ''))
  const byId = new Map(all.map((a) => [a.id, a]))
  const attempts = [...new Set(ids)].map((id) => byId.get(id))
  if (attempts.some((a) => !a)) throw new ReportError('Không tìm thấy bài đã chọn – có thể chưa đồng bộ xong.')
  const list = attempts as AttemptRecord[]
  if (list.some((a) => a.status !== 'submitted')) throw new ReportError('Chỉ đánh giá được bài đã nộp.')
  if (kind === 'attempt' && list.length !== 1) throw new ReportError('Chọn đúng một bài.')
  if (kind === 'comparison' && list.length < 2) throw new ReportError('Chọn ít nhất 2 bài để so sánh.')
  if ((kind === 'gaps' || kind === 'readiness') && !done.length) throw new ReportError('Chưa có bài nào đã nộp.')
  list.sort((a, b) => (a.submittedAt ?? '').localeCompare(b.submittedAt ?? ''))
  return { attempts: list, all: done }
}

// Kết quả AI máy chủ cho việc istqb.assess (đã được máy chủ kiểm tra theo bằng chứng)
const Lo = z.string().max(12)
const T = z.string().min(1).max(1600)
const Change = z.object({ lo: Lo, validated: z.boolean(), noteVi: T })
export const AssessmentSchema = z.object({
  summaryVi: T,
  overall: z.object({
    readiness: z.enum(['not_ready', 'borderline', 'approaching', 'likely_ready']).nullable(),
    scoreTrend: z.enum(['improving', 'flat', 'declining', 'insufficient']),
    scoreTrendVi: T,
    masteryVi: T,
  }),
  strengths: z.array(z.object({ lo: Lo, evidenceVi: T })).max(10),
  weaknesses: z
    .array(
      z.object({
        lo: Lo,
        evidenceVi: T,
        severity: z.enum(['critical', 'high', 'medium']),
        chapter: z.number().int().min(1).max(6),
        section: z.string().max(8),
        mistakes: z.number().int().min(0),
        misconception: z.enum(MISCONCEPTIONS).nullable(),
        correctionVi: T,
      }),
    )
    .max(15),
  patterns: z
    .array(
      z.object({ kind: z.string().max(40), evidenceVi: T, strength: z.enum(['confirmed', 'probable', 'hypothesis']) }),
    )
    .max(10),
  improvement: z.object({
    summaryVi: T,
    improved: z.array(Change).max(24),
    unchanged: z.array(Change).max(24),
    regressed: z.array(Change).max(24),
  }),
  comparison: z
    .object({
      verdict: z.enum(['improved', 'improved_unverified', 'unchanged', 'regressed']),
      summaryVi: T,
      realImprovementVi: z.array(T).max(8),
      noImprovementVi: z.array(T).max(8),
      regressionVi: z.array(T).max(8),
      repeatedMistakes: z.array(z.object({ lo: Lo, evidenceVi: T })).max(12),
      newKnowledge: z.array(z.object({ lo: Lo, evidenceVi: T, validated: z.boolean() })).max(12),
      unresolved: z.array(z.object({ lo: Lo, evidenceVi: T })).max(12),
      memorisationVi: T,
      timePressureVi: T,
    })
    .nullable(),
  recommendations: z
    .array(
      z.object({
        actionVi: T,
        los: z.array(Lo).max(8),
        whyVi: T,
        sectionRef: z.string().max(8),
        practiceVi: T,
        verifyVi: T,
        reassessVi: T,
      }),
    )
    .min(1)
    .max(8),
  readinessVi: T,
  confidence: z.enum(['insufficient', 'low', 'moderate', 'high']),
  limitationsVi: z.array(T).max(8),
})
const AssessResult = z.object({ report: AssessmentSchema, provider: z.string().max(40), model: z.string().max(80) })

export interface GeneratedReport {
  row: PushRow
  key: string
  /** Lý do dùng lời theo luật (AI lỗi/hết lượt), null khi AI viết. */
  fallback: string | null
}

// Tạo một báo cáo: tính bằng chứng, nhờ AI máy chủ viết lời, AI lỗi thì dùng lời theo luật (như desktop)
export async function generateReport(input: {
  client: Invoker | null
  kind: AssessKind
  ids: string[]
  attempts: AttemptRecord[]
  cache: SyncCache | null
  terminology: TerminologyAccuracy
  now: Date
  errorText: (e: unknown) => string
}): Promise<GeneratedReport> {
  const { attempts, all } = selectForReport(input.kind, input.ids, input.attempts)
  const assess: AssessInput = evidenceFor(input.kind, attempts, all, input.terminology)
  let data: AssessmentOutput
  let provider = 'rules'
  let model = 'deterministic'
  let fallback: string | null = null
  try {
    if (!input.client) throw new Error('Chưa đăng nhập máy chủ.')
    const res = await askAi(input.client, 'istqb.assess', assess, AssessResult)
    data = res.report as AssessmentOutput
    provider = res.provider
    model = res.model
  } catch (e) {
    fallback = input.errorText(e)
    data = mockAssessment(assess)
  }
  const used = input.kind === 'gaps' || input.kind === 'readiness' ? all : attempts
  const subject = subjectOf(input.kind, attempts)
  const row = reportRow(
    {
      kind: input.kind,
      subject,
      version: nextVersion(input.cache, input.kind, subject),
      attemptIds: used.map((a) => a.id),
      questionIds: [...new Set(used.flatMap((a) => a.items.map((i) => `${i.qid}@${i.qversion}`)))],
      provider,
      model,
      promptId: ASSESS_PROMPT.id,
      promptVersion: ASSESS_PROMPT.version,
      evidence: assess.evidence,
      data,
    },
    input.now,
  )
  return { row, key: row.row_key, fallback }
}

// Đường dẫn chi tiết / tạo báo cáo
export const reportHref = (key: string) => `/istqb/reports/r/${encodeURIComponent(key)}`
export const newReportHref = (kind: AssessKind, ids: string[] = []) =>
  `/istqb/reports/new?kind=${kind}${ids.length ? `&ids=${ids.map(encodeURIComponent).join(',')}` : ''}`

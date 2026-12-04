// Giải thích sâu (AI) cho câu đã nộp và câu kiểm chứng mới, lưu như desktop:
// báo cáo kind 'explanation' ở bảng istqb_reports (khoá kind:subject:version), câu trả lời kiểm chứng ở istqb_check_answers
import { CRITERIA_VERSION, isCorrect, SCORING_VERSION } from '@modules/istqb/shared/analysis'
import type { AttemptItem, AttemptRecord } from '@modules/istqb/shared/types'
import type { ExplanationReport } from '@modules/istqb/shared/views'
import { jsonCol } from '../progress'
import type { PushRow, SyncCache } from '../sync'
import { aiQuestion, isPrivateQuestion, loInfo, SYL_VERSION } from './bank'
import { ExplainTaskSchema } from './schemas'
import { emptyWrites, type Ask, type Clock, type Writes } from './types'

export const REPORTS_TABLE = 'istqb_reports'
export const CHECKS_TABLE = 'istqb_check_answers'
const qkey = (id: string, version: number) => `${id}@${version}`

export interface StoredReport {
  key: string
  kind: string
  subject: string
  version: number
  attemptIds: string[]
  provider: string
  model: string
  createdAt: string
  data: unknown
}

// Mọi báo cáo đã đồng bộ (khoá kind:subject:version)
export function reportsFromCache(cache: SyncCache | null): StoredReport[] {
  const out: StoredReport[] = []
  for (const [key, r] of Object.entries(cache?.rows[REPORTS_TABLE] ?? {})) {
    if (r.deleted) continue
    const d = r.data
    if (typeof d.kind !== 'string' || typeof d.subject !== 'string') continue
    out.push({
      key,
      kind: d.kind,
      subject: d.subject,
      version: Number(d.version) || 1,
      attemptIds: jsonCol<unknown[]>(d.attempt_ids, []).filter((x): x is string => typeof x === 'string'),
      provider: String(d.provider ?? ''),
      model: String(d.model ?? ''),
      createdAt: String(d.created_at ?? ''),
      data: jsonCol<unknown>(d.data, null),
    })
  }
  return out
}

export interface CheckRecord {
  chosen: string
  correct: boolean
}

// Giải thích và câu trả lời kiểm chứng mới nhất mỗi câu của một bài (dùng lại thay vì gọi AI)
export function explainedItems(cache: SyncCache | null, attemptId: string) {
  const byKey = new Map<string, { key: string; version: number; data: ExplanationReport }>()
  for (const r of reportsFromCache(cache)) {
    if (r.kind !== 'explanation' || !r.attemptIds.includes(attemptId)) continue
    const cur = byKey.get(r.subject)
    if (!cur || r.version > cur.version)
      byKey.set(r.subject, { key: r.key, version: r.version, data: r.data as ExplanationReport })
  }
  const checks = new Map<number, CheckRecord>()
  const rows = Object.values(cache?.rows[CHECKS_TABLE] ?? {})
    .filter((r) => !r.deleted && r.data.attempt_id === attemptId)
    .map((r) => r.data)
    .sort((a, b) => String(a.created_at ?? '').localeCompare(String(b.created_at ?? '')))
  for (const c of rows)
    checks.set(Number(c.item_index), { chosen: String(c.chosen ?? ''), correct: c.correct === 1 || c.correct === true })
  return { byKey, checks }
}

export const itemSubject = (it: Pick<AttemptItem, 'qid' | 'qversion'>) => qkey(it.qid, it.qversion)

// Phiên bản kế tiếp của báo cáo cùng loại và chủ đề
export function nextReportVersion(cache: SyncCache | null, kind: string, subject: string): number {
  return (
    reportsFromCache(cache)
      .filter((r) => r.kind === kind && r.subject === subject)
      .reduce((m, r) => Math.max(m, r.version), 0) + 1
  )
}

// Dòng báo cáo giải thích đúng cột desktop
export function explanationReportRow(
  input: {
    attempt: AttemptRecord
    item: AttemptItem
    version: number
    provider: string
    model: string
    data: ExplanationReport
  },
  at: Date,
): PushRow {
  const subject = itemSubject(input.item)
  const iso = at.toISOString()
  return {
    tbl: REPORTS_TABLE,
    row_key: `explanation:${subject}:${input.version}`,
    data: {
      kind: 'explanation',
      subject,
      version: input.version,
      attempt_ids: JSON.stringify([input.attempt.id]),
      question_ids: JSON.stringify([subject]),
      syllabus_version: SYL_VERSION,
      scoring_version: SCORING_VERSION,
      criteria_version: CRITERIA_VERSION,
      provider: input.provider,
      model: input.model,
      prompt_id: 'istqb.explain',
      prompt_version: 1,
      evidence: JSON.stringify({ given: input.item.given, correct: input.item.correct }),
      data: JSON.stringify(input.data),
      created_at: iso,
    },
    deleted: false,
    client_updated_at: iso,
  }
}

// Nhờ AI giải thích một câu đã nộp; nghi ngờ đáp án thì chỉ gắn cờ câu (như desktop explain)
export async function runExplain(
  ask: Ask,
  input: { cache: SyncCache | null; attempt: AttemptRecord; index: number; syllabusRef?: string },
  clock: Clock,
  newKey: () => string,
): Promise<{ writes: Writes; reportKey: string; data: ExplanationReport }> {
  const a = input.attempt
  if (a.status !== 'submitted') throw new Error('Nộp bài trước khi xem giải thích.')
  const it = a.items[input.index]
  if (!it) throw new Error('Không có câu này.')
  if ((it as AttemptItem & { hidden?: boolean }).hidden)
    throw new Error('Nội dung câu này chỉ lưu trên máy đã nhập nó.')
  const res = await ask(
    'istqb.explain',
    {
      ...aiQuestion({
        stem: it.stem,
        options: it.options,
        select: it.select,
        lo: it.lo,
        syllabusRef: input.syllabusRef ?? it.syllabusRef ?? it.lo.slice(3),
      }),
      answer: it.correct,
      given: it.given,
      lo: loInfo(it.lo),
    },
    ExplainTaskSchema,
  )
  const { provider, model, ...data } = res
  const at = clock()
  const w = emptyWrites()
  const version = nextReportVersion(input.cache, 'explanation', itemSubject(it))
  const row = explanationReportRow({ attempt: a, item: it, version, provider, model, data }, at)
  w.rows.push(row)
  // Nghi ngờ đáp án không bao giờ tự xử lý: chỉ gắn cờ cho người học kiểm tra
  if (/^CẦN KIỂM TRA/i.test(data.misconceptionVi.trim())) {
    const ev = {
      qid: it.qid,
      qversion: it.qversion,
      status: 'flagged' as const,
      actor: 'ai-explain',
      note: data.misconceptionVi.slice(0, 400),
      review: null,
      created_at: at.toISOString(),
    }
    if (isPrivateQuestion({ id: it.qid, source: it.source, private: false })) w.localEvents.push(ev)
    else
      w.rows.push({
        tbl: 'istqb_question_events',
        row_key: newKey(),
        data: { ...ev },
        deleted: false,
        client_updated_at: ev.created_at,
      })
  }
  return { writes: w, reportKey: row.row_key, data }
}

// Câu trả lời cho câu kiểm chứng MỚI: bằng chứng chỉ thêm (report_key thay report_id như quy ước đồng bộ)
export function checkAnswerRow(
  input: { reportKey: string; attemptId: string; index: number; lo: string; chosen: string; correct: boolean },
  at: Date,
  key: string,
): PushRow {
  const iso = at.toISOString()
  return {
    tbl: CHECKS_TABLE,
    row_key: key,
    data: {
      report_key: input.reportKey,
      attempt_id: input.attemptId,
      item_index: input.index,
      lo: input.lo,
      chosen: input.chosen,
      correct: input.correct ? 1 : 0,
      created_at: iso,
    },
    deleted: false,
    client_updated_at: iso,
  }
}

// LO làm sai trong bài, yếu nhất trước (như desktop result.weakLos)
export function weakLosOf(a: AttemptRecord, loText: (lo: string) => string) {
  const perLo = new Map<string, { answered: number; correct: number }>()
  for (const it of a.items) {
    const e = perLo.get(it.lo) ?? { answered: 0, correct: 0 }
    e.answered++
    if (isCorrect(it)) e.correct++
    perLo.set(it.lo, e)
  }
  return [...perLo.entries()]
    .filter(([, e]) => e.correct < e.answered)
    .map(([lo, e]) => ({ lo, text: loText(lo), ...e }))
    .sort((x, y) => x.correct / x.answered - y.correct / y.answered)
}

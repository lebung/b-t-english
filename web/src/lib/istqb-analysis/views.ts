// Số liệu phân tích ISTQB trên điện thoại: dashboard, lịch sử có lọc, so sánh bài, trang chủ, trạng thái học.
// Port từ desktop IstqbService (dashboard, history, compare, overview), chỉ dựa trên shared/analysis nên số liệu khớp desktop
import { localDateKey } from '@core/dates'
import { LO_BY_ID, SYLLABUS } from '@modules/istqb/main/content'
import {
  assembleStandard,
  behaviourAcross,
  behaviourOf,
  breakdown,
  bySection,
  comparability,
  CONFIDENCE_VI,
  errorPatterns,
  historyStats,
  loChanges,
  MASTERY_BANDS,
  masteryByLo,
  memorySignal,
  readinessOf,
  seeded,
  summarize,
  type AttemptSummary,
  type MasteryBand,
} from '@modules/istqb/shared/analysis'
import type { AttemptRecord, ExamMode, Misconception, Question } from '@modules/istqb/shared/types'
import type {
  ComparisonView,
  DashboardFilter,
  DashboardView,
  HistoryFilter,
  TerminologyAccuracy,
} from '@modules/istqb/shared/views'

// Ngày địa phương (YYYY-MM-DD) của một mốc ISO, cho bộ lọc theo ngày
export const localDay = (iso: string | null) => (iso ? localDateKey(new Date(iso)) : '')

// Nội dung tiếng Anh của LO
export const loText = (lo: string) => LO_BY_ID.get(lo)?.text ?? ''

// Bài đã nộp theo thời điểm nộp
const submittedSorted = (attempts: AttemptRecord[]) =>
  attempts
    .filter((a) => a.status === 'submitted')
    .sort((a, b) => (a.submittedAt ?? '').localeCompare(b.submittedAt ?? ''))

// Lịch sử có lọc, mới nhất trước (như desktop history)
export function historyOf(attempts: AttemptRecord[], filter: HistoryFilter = {}): AttemptSummary[] {
  return submittedSorted(attempts)
    .filter(
      (a) =>
        (!filter.mode || a.mode === filter.mode) &&
        (filter.passed === undefined || a.passed === filter.passed) &&
        (!filter.from || localDay(a.submittedAt) >= filter.from) &&
        (!filter.to || localDay(a.submittedAt) <= filter.to) &&
        (!filter.chapter || a.items.some((i) => i.chapter === filter.chapter)),
    )
    .map(summarize)
    .filter(
      (s) =>
        (filter.minPct === undefined || s.pct >= filter.minPct) &&
        (filter.maxPct === undefined || s.pct <= filter.maxPct),
    )
    .reverse()
}

// Chênh lệch điểm % so với bài trước cùng loại trong danh sách mới nhất trước; null nếu là bài đầu
export function deltaVsPrevious(list: AttemptSummary[], index: number): number | null {
  const a = list[index]
  if (!a) return null
  const prev = list.slice(index + 1).find((x) => x.mode === a.mode)
  return prev ? a.pct - prev.pct : null
}

// Cặp "lần đầu với lần gần nhất": hai đề chuẩn nếu có, nếu không thì hai bài bất kỳ (danh sách mới nhất trước)
export function firstVsLatest(list: AttemptSummary[]): [string, string] | null {
  const std = list.filter((a) => a.mode === 'standard')
  const pool = std.length >= 2 ? std : list
  return pool.length >= 2 ? [pool[pool.length - 1]!.id, pool[0]!.id] : null
}

export class CompareError extends Error {}

// So sánh nhiều bài đã nộp (như desktop compare)
export function compareAttempts(all: AttemptRecord[], ids: string[]): ComparisonView {
  const byId = new Map(all.map((a) => [a.id, a]))
  const as = [...new Set(ids)].map((id) => byId.get(id)).filter((a): a is AttemptRecord => !!a)
  if (as.some((a) => a.status !== 'submitted')) throw new CompareError('Chỉ so sánh được các bài đã nộp.')
  if (as.length < 2) throw new CompareError('Chọn ít nhất 2 bài để so sánh.')
  as.sort((a, b) => (a.submittedAt ?? '').localeCompare(b.submittedAt ?? ''))
  const first = as[0]!
  const last = as[as.length - 1]!
  const before = errorPatterns([first])
  const after = errorPatterns([last])
  const kinds = [...new Set([...before, ...after].map((p) => p.kind))]
  return {
    attempts: as.map(summarize),
    pairs: as.slice(1).map((b) => ({ a: first.id, b: b.id, result: comparability(first, b) })),
    loChanges: loChanges([first], [last], SYLLABUS.los),
    patterns: kinds.map((kind) => {
      const b = before.find((p) => p.kind === kind)?.count ?? 0
      const a = after.find((p) => p.kind === kind)?.count ?? 0
      return {
        kind,
        before: b,
        after: a,
        status: b && !a ? 'resolved' : !b && a ? 'new' : a < b ? 'improving' : 'persistent',
      }
    }),
    behaviour: as.map((a) => ({ id: a.id, behaviour: behaviourOf(a) })),
    memory: as.map((a) => ({ id: a.id, ...memorySignal(a) })),
  }
}

// Mục syllabus → tên
const SECTION_TITLE = new Map(SYLLABUS.chapters.flatMap((c) => c.sections.map((s) => [s.id, s.title] as const)))
export const sectionTitle = (id: string) => SECTION_TITLE.get(id) ?? ''

// Số liệu dashboard theo bộ lọc (như desktop dashboard); terminology tính từ lịch sử luyện thuật ngữ
export function dashboardOf(
  attempts: AttemptRecord[],
  filter: DashboardFilter,
  terminology: TerminologyAccuracy,
): DashboardView {
  const all = submittedSorted(attempts)
  const inRange = all.filter(
    (a) =>
      (!filter.mode || a.mode === filter.mode) &&
      (!filter.from || localDay(a.submittedAt) >= filter.from) &&
      (!filter.to || localDay(a.submittedAt) <= filter.to),
  )
  const done = filter.last ? inRange.slice(-filter.last) : inRange
  const { chapters, kLevels } = breakdown(done)
  const los = masteryByLo(done, SYLLABUS.los)
  const topics = bySection(done, SYLLABUS.los).map((t) => ({ ...t, title: SECTION_TITLE.get(t.key) ?? t.key }))
  // Xu hướng LO: ba bài gần nhất so với mọi bài trước đó
  const recent = done.slice(-3)
  const earlier = done.slice(0, -3)
  const loTrend = earlier.length
    ? loChanges(earlier, recent, SYLLABUS.los)
        .filter((c) => c.trend !== 'insufficient' || c.after.answered)
        .map((c) => ({ ...c, text: loText(c.lo) }))
    : []
  const topMisconception = (m: (typeof los)[number]) =>
    (Object.entries(m.misconceptions) as [Misconception, number][]).sort((a, b) => b[1] - a[1])[0]?.[0] ?? null
  const critical = los
    .filter((m) => m.answered >= 2 && (m.recurringError || m.band === 'critical' || m.band === 'weak'))
    .sort((a, b) => Number(b.recurringError) - Number(a.recurringError) || a.pct - b.pct || b.answered - a.answered)
    .slice(0, 8)
    .map((m) => ({
      lo: m.lo,
      text: loText(m.lo),
      pct: m.pct,
      answered: m.answered,
      recurring: m.recurringError,
      misconception: topMisconception(m),
    }))
  return {
    filter,
    stats: historyStats(done),
    loTrend,
    critical,
    terminology,
    los: los.map((m) => ({ ...m, text: loText(m.lo) })),
    chapters,
    topics,
    kLevels,
    patterns: errorPatterns(done),
    behaviour: behaviourAcross(done),
    trend: done.map(summarize),
    // Mức sẵn sàng luôn xét toàn bộ lịch sử: bộ lọc không được che bài thi tệ
    readiness: readinessOf(all, SYLLABUS.los, SYLLABUS.exam.passPercent),
    bands: MASTERY_BANDS.map((b) => ({ band: b.band, min: b.min, vi: b.vi })),
    confidenceVi: CONFIDENCE_VI,
  }
}

// Đường dẫn bắt đầu bài chẩn đoán trên các LO đã chọn (màn Luyện tập đọc tham số diag);
// src=result: mở từ nút "Luyện lại các LO sai" của trang kết quả (thẻ mang tên đó)
export const diagnoseHref = (los: string[], src?: 'result') =>
  `/istqb/practice?diag=${los.slice(0, 8).map(encodeURIComponent).join(',')}${src ? `&src=${src}` : ''}`

// Chọn/bỏ một LO để chẩn đoán, tối đa 8
export const togglePick = (picked: string[], lo: string, max = 8) =>
  picked.includes(lo) ? picked.filter((x) => x !== lo) : [...picked, lo].slice(0, max)

// Tổng quan trang chủ (phần desktop overview): ngân hàng câu, bài gần đây, chương nên ưu tiên
export interface HomeOverview {
  bank: { approved: number; official: number; pendingReview: number; flagged: number; practice: number }
  standardMissing: number
  recent: AttemptSummary[]
  latestStd: AttemptSummary | null
  prevStd: AttemptSummary | null
  chapters: { n: number; title: string; los: number; questions: number; pct: number | null; answered: number }[]
  priority: { n: number; pct: number }[]
}

export function homeOverview(done: AttemptRecord[], questions: Question[], recentN = 8): HomeOverview {
  const sorted = submittedSorted(done)
  const approved = questions.filter((q) => q.status === 'approved')
  const { chapters } = breakdown(sorted)
  const recent = sorted.slice(-recentN).reverse().map(summarize)
  const std = sorted
    .filter((a) => a.mode === 'standard')
    .reverse()
    .map(summarize)
  const rows = SYLLABUS.chapters.map((c) => {
    const s = chapters.find((x) => x.key === String(c.n))
    return {
      n: c.n,
      title: c.title,
      los: SYLLABUS.los.filter((l) => l.chapter === c.n).length,
      questions: approved.filter((q) => q.chapter === c.n).length,
      pct: s && s.answered ? s.pct : null,
      answered: s?.answered ?? 0,
    }
  })
  const official = approved.filter((q) => q.official).length
  return {
    bank: {
      approved: approved.length,
      official,
      practice: approved.length - official,
      pendingReview: questions.filter((q) => q.status === 'needs_review').length,
      flagged: questions.filter((q) => q.status === 'flagged').length,
    },
    standardMissing: assembleStandard(
      SYLLABUS.blueprint,
      approved.filter((q) => !q.official).map((q) => ({ q, exposure: 0 })),
      seeded(1),
    ).missing.length,
    recent,
    latestStd: std[0] ?? null,
    prevStd: std[1] ?? null,
    chapters: rows,
    // Chương yếu nhất dưới ngưỡng đạt, tối đa 2 (như desktop)
    priority: rows
      .filter((c) => c.pct !== null && c.pct < SYLLABUS.exam.passPercent)
      .sort((a, b) => (a.pct ?? 0) - (b.pct ?? 0) || a.n - b.n)
      .slice(0, 2)
      .map((c) => ({ n: c.n, pct: c.pct! })),
  }
}

// Trạng thái học của một LO, suy từ mức nắm vững đang hiển thị (desktop kit.learnStatusOf)
export type LearnStatus = 'review' | 'learning' | 'mastered' | 'new'
export const learnStatusOf = (band: MasteryBand | string | null | undefined): LearnStatus =>
  !band
    ? 'new'
    : band === 'critical' || band === 'weak'
      ? 'review'
      : band === 'strong' || band === 'potential'
        ? 'mastered'
        : 'learning'
export const LEARN_ORDER: LearnStatus[] = ['mastered', 'learning', 'review', 'new']
export const LEARN_STATUS_VI: Record<LearnStatus, { vi: string; hint: string }> = {
  review: { vi: 'Cần ôn lại', hint: 'Sai nhiều – nên học lại bài và làm câu mới' },
  learning: { vi: 'Đang học', hint: 'Đã làm, đúng một phần – cần thêm bằng chứng' },
  mastered: { vi: 'Đã nắm', hint: 'Vững qua nhiều phiên và câu mới' },
  new: { vi: 'Chưa bắt đầu', hint: 'Chưa làm câu nào thuộc LO này' },
}

// Đếm số LO theo trạng thái
export function countByStatus(statuses: LearnStatus[]): Record<LearnStatus, number> {
  const out: Record<LearnStatus, number> = { mastered: 0, learning: 0, review: 0, new: 0 }
  for (const s of statuses) out[s]++
  return out
}

// Tên tiếng Việt các kiểu bài (dùng trong bộ lọc)
export const MODE_OPTIONS: { value: ExamMode; label: string }[] = [
  { value: 'standard', label: 'Đề chuẩn 40 câu' },
  { value: 'adaptive', label: 'Luyện thích ứng' },
  { value: 'diagnostic', label: 'Chẩn đoán' },
  { value: 'sample', label: 'Đề mẫu chính thức' },
]

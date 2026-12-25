// Mô phỏng thi CTFL v4.0.1 và đánh giá nghiêm: đáp án ở main tới khi nộp, bài nộp bất biến
import crypto from 'node:crypto'
import { localDateKey } from '@core/dates'
import type { Kernel } from '../../../main/kernel'
import { UserError } from '../../../main/kernel/errors'
import {
  CRITERIA_VERSION,
  MASTERY_BANDS,
  SCORING_VERSION,
  CONFIDENCE_VI,
  READINESS_VI,
  assembleAdaptive,
  assembleStandard,
  bandOf,
  behaviourOf,
  behaviourAcross,
  breakdown,
  bySection,
  comparability,
  confidenceOf,
  errorPatterns,
  historyStats,
  isCorrect,
  isSkipped,
  loChanges,
  masteryByLo,
  memorySignal,
  readinessOf,
  sameSet,
  scoreItems,
  seeded,
  shuffle,
  similarity,
  langSplit,
  summarize,
  type AttemptSummary,
  type BankEntry,
  type Confidence,
} from '../shared/analysis'
import {
  comparisonVerdict,
  loShifts,
  scoreTrendOf,
  type AssessEvidence,
  type ComparisonEvidence,
  type LoChangeEvidence,
  type WeakLoEvidence,
} from '../shared/report'
import type {
  AnswerBy,
  AttemptItem,
  AttemptRecord,
  ExamQuestionView,
  ExamView,
  KLevel,
  Misconception,
  Question,
  QualityReview,
  QuestionExplanation,
  QuestionStatus,
} from '../shared/types'
import { DIFFICULTY_VI, QUALITY_STAGE_VI } from '../shared/types'
import type {
  AssessmentReport,
  AttemptResultView,
  BankQuestionView,
  ComparisonView,
  DashboardFilter,
  DashboardView,
  DiagnosticPrep,
  DisputeResult,
  CheckAnswerResult,
  ExplanationReport,
  HistoryFilter,
  LessonListItem,
  LessonView,
  ImportResult,
  IstqbOverview,
  ReportKind,
  ReportListItem,
  ReportView,
  ReviewItem,
  StartExamInput,
} from '../shared/views'
import { translatedOnly, VI_EXAM_TITLE } from '../shared/lang'
import { BUNDLED, CHAPTER_TITLE, LESSON_ORIGIN, LESSONS, LO_BY_ID, SYLLABUS } from './content'
import { GLOSSARY, terminologyAccuracy } from './glossary'
import {
  QUALITY_STAGES,
  istqbAnnotatePrompt,
  istqbAssessPrompt,
  istqbExplainPrompt,
  istqbDisputePrompt,
  istqbExtractPrompt,
  istqbGeneratePrompt,
  istqbReviewPrompt,
  istqbSolvePrompt,
  mockAssessment,
  type AssessInput,
} from './prompts'
import { markPack, packQuestions, pendingPacks } from './packs'
import { questionThread, type ReviewedQuestion } from './tutor'

export const ISTQB_MODULE = 'istqb'
const SYL_VERSION = SYLLABUS.source.version
const STANDARD_TEMPLATE = `ctfl-${SYL_VERSION}/tables-${SYLLABUS.exam.tablesVersion}`
// Số giây ân hạn sau giờ làm bài (đồng hồ chậm, cú nhấp cuối)
const GRACE_SEC = 30
// Tỷ lệ mỗi chương trong đề chuẩn theo blueprint chính thức (để phát hiện chương ít được thi)
const CHAPTER_SHARE: Record<number, number> = {}
for (const g of SYLLABUS.blueprint)
  CHAPTER_SHARE[g.chapter] = (CHAPTER_SHARE[g.chapter] ?? 0) + g.questions / SYLLABUS.exam.questions

interface AttemptRow {
  id: string
  status: string
  data: string
}
interface QuestionRow {
  id: string
  version: number
  data: string
}
interface EventRow {
  qid: string
  qversion: number
  status: QuestionStatus
  note: string
  review: string | null
  actor: string
}
interface ReportRow {
  id: number
  kind: ReportKind
  subject: string
  version: number
  attempt_ids: string
  question_ids: string
  syllabus_version: string
  scoring_version: string
  criteria_version: string
  provider: string
  model: string
  prompt_id: string
  prompt_version: number
  evidence: string
  data: string
  created_at: string
}

// Khóa duy nhất của một phiên bản câu hỏi
const qkey = (id: string, version: number) => `${id}@${version}`
// Một phiên bản câu hỏi kèm phần nhật ký sự kiện bổ sung (ghi chú mới nhất, đã xác nhận chưa)
type Versioned = Question & { note: string; humanReviewed: boolean }
// Phần được lưu của một phiên bản (trường suy từ sự kiện không ghi vào phiên bản mới)
const stripLocal = (q: Versioned): Question => {
  const { note: _note, humanReviewed: _human, ...rest } = q
  return rest
}
// Ngày địa phương (YYYY-MM-DD) của một mốc ISO, cho bộ lọc theo ngày
const localDay = (iso: string | null) => (iso ? localDateKey(new Date(iso)) : '')
const parse = <T>(s: string | null | undefined, fallback: T): T => {
  try {
    return s ? (JSON.parse(s) as T) : fallback
  } catch {
    return fallback
  }
}
// Thông tin chương và mục của một LO
// Kết quả phản biện trước khi ghi vào hội thoại của câu
export interface DisputeOutcome extends Omit<DisputeResult, 'discussion'> {
  reply: string
  provider: string
  model: string
}

// Ai đặt đáp án; câu cũ chưa ghi thì suy theo nguồn
const answerByOf = (q: Question): AnswerBy | null =>
  !q.answer.length ? null : (q.answerBy ?? (q.source === 'ai-generated' ? 'ai' : 'source'))

const loInfo = (lo: string) => {
  const l = LO_BY_ID.get(lo)
  return { id: lo, k: l?.k ?? 2, text: l?.text ?? '' }
}
// LO giữ chỗ cho id LO không có trong giáo trình: cùng mục, rồi cùng chương, rồi LO đầu
const nearestLo = (id: string) => {
  const [chapter, section] = id.replace(/^FL-/, '').split('.')
  return (
    SYLLABUS.los.find((l) => l.id.startsWith(`FL-${chapter}.${section}.`)) ??
    SYLLABUS.los.find((l) => l.id.startsWith(`FL-${chapter}.`)) ??
    SYLLABUS.los[0]!
  ).id
}
// Số phút làm bài theo mức K (thêm 25% nếu không phải người bản ngữ)
export const minutesFor = (ks: KLevel[], nonNative: boolean) => {
  const per = SYLLABUS.exam.minutesPerK
  const base = ks.reduce((s, k) => s + (k === 3 ? per.K3 : k === 2 ? per.K2 : per.K1), 0)
  return Math.max(1, Math.ceil(nonNative ? base * 1.25 : base))
}

// Dịch vụ thi ISTQB: ngân hàng câu, bài thi, báo cáo, nhập và sinh câu bằng AI
export class IstqbService {
  constructor(
    private readonly k: Kernel,
    private readonly rng: () => number = Math.random,
  ) {}

  // Ngân hàng câu hỏi
  private events(): Map<string, EventRow[]> {
    const map = new Map<string, EventRow[]>()
    for (const e of this.k.db.all<EventRow>(
      'SELECT qid, qversion, status, note, review, actor FROM istqb_question_events ORDER BY seq',
    )) {
      const key = qkey(e.qid, e.qversion)
      map.set(key, [...(map.get(key) ?? []), e])
    }
    return map
  }

  // Mọi phiên bản của mọi câu, kèm trạng thái và rà soát mới nhất
  private allVersions(): Versioned[] {
    const events = this.events()
    const local = this.k.db
      .all<QuestionRow>('SELECT id, version, data FROM istqb_questions ORDER BY created_at, id, version')
      .map((r) => parse<Question | null>(r.data, null))
      .filter((q): q is Question => !!q)
    return [...BUNDLED, ...local].map((q) => {
      const ev = events.get(qkey(q.id, q.version)) ?? []
      const last = ev[ev.length - 1]
      const lastReview = [...ev].reverse().find((e) => e.review)
      return {
        ...q,
        status: last ? last.status : q.status,
        review: lastReview ? parse<QualityReview | null>(lastReview.review, null) : q.review,
        note: last?.note ?? '',
        // Người học đã duyệt đúng phiên bản này ít nhất một lần (sự kiện 'user' chỉ thêm)
        humanReviewed: ev.some((e) => e.actor === 'user' && e.status === 'approved'),
      }
    })
  }

  // Phiên bản mới nhất của mỗi câu
  private questions(): Versioned[] {
    const latest = new Map<string, Versioned>()
    for (const q of this.allVersions()) {
      const cur = latest.get(q.id)
      if (!cur || q.version > cur.version) latest.set(q.id, q)
    }
    return [...latest.values()]
  }

  // Tìm câu hỏi cho Ctrl+K (PLAN 3.3): phiên bản mới nhất, khớp mã câu, LO hoặc đề; chỉ trả mã, LO, trạng thái
  // và đề (không đáp án), tối đa `max` câu
  searchQuestions(
    match: (...fields: string[]) => boolean,
    max: number,
  ): { id: string; lo: string; status: QuestionStatus; stem: string }[] {
    const out: { id: string; lo: string; status: QuestionStatus; stem: string }[] = []
    for (const q of this.questions()) {
      if (out.length >= max) break
      if (match(q.id, q.lo, q.stem)) out.push({ id: q.id, lo: q.lo, status: q.status, stem: q.stem })
    }
    return out
  }

  // Các câu mà câu mới có thể trùng: câu bị từ chối không chặn việc nhập lại
  private activeQuestions(): Versioned[] {
    return this.questions().filter((q) => q.status !== 'rejected')
  }

  // Tìm một phiên bản câu hỏi cụ thể
  private findVersion(id: string, version: number) {
    return this.allVersions().find((q) => q.id === id && q.version === version) ?? null
  }

  // Khi đang thi, ngân hàng không lộ đáp án, giải thích hay chi tiết rà soát
  private keysHidden(): boolean {
    return !!this.inProgress()
  }

  // Dạng ngân hàng của câu hỏi, ẩn đáp án khi đang thi
  private bankView(q: Versioned, hidden = this.keysHidden()): BankQuestionView {
    const humanReviewed = q.humanReviewed || !!q.review?.humanReviewed
    return {
      id: q.id,
      version: q.version,
      source: q.source,
      official: q.official,
      originLabel: q.originLabel,
      lo: q.lo,
      chapter: q.chapter,
      k: q.k,
      select: q.select,
      difficulty: q.review?.difficulty?.level ?? q.difficulty,
      status: q.status,
      stem: q.stem,
      options: q.options,
      answer: hidden ? [] : q.answer,
      syllabusRef: q.syllabusRef,
      explanation: hidden ? null : q.explanation,
      review: hidden ? null : q.review,
      note: hidden ? '' : q.note,
      createdAt: q.createdAt,
      aiOnly: q.status === 'approved' && q.source !== 'bundled' && !humanReviewed,
      humanReviewed,
      keysHidden: hidden,
      answerBy: hidden ? null : answerByOf(q),
      thread: questionThread(q.id),
    }
  }

  bank(filter: { status?: QuestionStatus; source?: string } = {}): BankQuestionView[] {
    const hidden = this.keysHidden()
    return this.questions()
      .filter((q) => (!filter.status || q.status === filter.status) && (!filter.source || q.source === filter.source))
      .sort((a, b) => a.lo.localeCompare(b.lo, 'en', { numeric: true }) || a.id.localeCompare(b.id))
      .map((q) => this.bankView(q, hidden))
  }

  private addEvent(
    id: string,
    version: number,
    status: QuestionStatus,
    actor: string,
    note: string,
    review: QualityReview | null = null,
  ) {
    this.k.db.run(
      `INSERT INTO istqb_question_events(qid, qversion, status, actor, note, review, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        version,
        status,
        actor,
        note.slice(0, 500),
        review ? JSON.stringify(review) : null,
        this.k.now().toISOString(),
      ],
    )
  }

  // Thêm câu hỏi mới và ghi sự kiện đầu tiên
  private insertQuestion(q: Question) {
    this.k.db.run(
      `INSERT INTO istqb_questions(id, version, source, official, lo, data, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [q.id, q.version, q.source, q.official ? 1 : 0, q.lo, JSON.stringify(q), q.createdAt],
    )
  }

  // Quyết định của người học về câu hỏi; đổi đáp án tạo phiên bản MỚI, không thay thầm lặng
  setStatus(input: {
    id: string
    version: number
    status: QuestionStatus
    note?: string
    answer?: string[]
  }): BankQuestionView {
    const q = this.findVersion(input.id, input.version)
    if (!q) throw new UserError('not_found', 'Không tìm thấy câu hỏi này.')
    const note = input.note?.trim() ?? ''
    const answer = input.answer ? [...new Set(input.answer)].sort() : null
    if (answer && !sameSet(answer, q.answer)) {
      if (q.source === 'bundled')
        throw new UserError('bundled_key', 'Không sửa đáp án câu có sẵn; hãy đánh dấu "cần kiểm tra" kèm ghi chú.')
      if (answer.length !== q.select || answer.some((a) => !q.options.some((o) => o.key === a)))
        throw new UserError('bad_key', `Cần chọn đúng ${q.select} phương án.`)
      const next: Question = {
        ...stripLocal(q),
        version: q.version + 1,
        answer,
        answerBy: 'learner',
        // Giải thích cũ ứng với đáp án cũ; "Kiểm tra lại (AI)" sẽ viết bản mới
        explanation: null,
        status: input.status,
        createdAt: this.k.now().toISOString(),
      }
      this.insertQuestion(next)
      this.addEvent(
        next.id,
        next.version,
        input.status,
        'user',
        note || `Đáp án do người học xác nhận: ${answer.join(', ')} (trước đó: ${q.answer.join(', ') || 'chưa có'}).`,
      )
      return this.bankView(this.findVersion(next.id, next.version)!)
    }
    if (input.status === 'approved' && !q.answer.length)
      throw new UserError('no_key', 'Câu này chưa có đáp án – hãy chọn đáp án trước khi duyệt.')
    const review =
      input.status === 'approved' && q.review
        ? { ...q.review, approvedBy: 'human' as const, humanReviewed: true }
        : null
    this.addEvent(q.id, q.version, input.status, 'user', note, review)
    return this.bankView(this.findVersion(q.id, q.version)!)
  }

  // Số lần mỗi câu đã được trả lời trong các bài đã nộp
  private exposure(attempts: AttemptRecord[]): Map<string, number> {
    const m = new Map<string, number>()
    for (const a of attempts)
      if (a.status === 'submitted') for (const it of a.items) m.set(it.qid, (m.get(it.qid) ?? 0) + 1)
    return m
  }

  // Bài thi
  private attempts(): AttemptRecord[] {
    return this.k.db
      .all<AttemptRow>('SELECT id, status, data FROM istqb_attempts ORDER BY started_at, id')
      .map((r) => parse<AttemptRecord | null>(r.data, null))
      .filter((a): a is AttemptRecord => !!a)
  }

  // Các bài đã nộp, mới nhất trước
  private submitted(): AttemptRecord[] {
    return this.attempts()
      .filter((a) => a.status === 'submitted')
      .sort((a, b) => (a.submittedAt ?? '').localeCompare(b.submittedAt ?? ''))
  }

  // Đọc một bài theo id, lỗi nếu không có
  private attempt(id: string): AttemptRecord {
    const row = this.k.db.get<AttemptRow>('SELECT id, status, data FROM istqb_attempts WHERE id = ?', [id])
    const a = parse<AttemptRecord | null>(row?.data, null)
    if (!a) throw new UserError('not_found', 'Không tìm thấy bài thi này.')
    return a
  }

  // Lưu bài đang làm
  private saveInProgress(a: AttemptRecord) {
    const res = this.k.db.run(`UPDATE istqb_attempts SET data = ? WHERE id = ? AND status = 'in_progress'`, [
      JSON.stringify(a),
      a.id,
    ])
    if (!res.changes) throw new UserError('submitted', 'Bài thi đã nộp, không thể thay đổi.')
  }

  // Khi đang thi, đáp án các lần trước vẫn ẩn để bằng chứng "đã gặp" còn trung thực
  private guardReview() {
    if (this.inProgress())
      throw new UserError(
        'exam_running',
        'Đang có bài thi chưa nộp – đáp án và giải thích của các bài cũ tạm ẩn. Nộp hoặc hủy bài đó rồi xem lại.',
      )
  }

  // Bài đang làm dở nếu có
  private inProgress(): AttemptRecord | null {
    return this.attempts().find((a) => a.status === 'in_progress') ?? null
  }

  // Tổng quan trang chủ: thông tin kỳ thi, ngân hàng, mức sẵn sàng
  overview(): IstqbOverview {
    const all = this.attempts()
    const done = all.filter((a) => a.status === 'submitted')
    const qs = this.questions()
    const approved = qs.filter((q) => q.status === 'approved')
    const { chapters } = breakdown(done)
    const sets = new Map<string, number>()
    for (const q of approved) {
      const set = q.official ? String((q.provenance as { sampleSet?: string }).sampleSet ?? '') : ''
      if (set) sets.set(set, (sets.get(set) ?? 0) + 1)
    }
    const running = all.find((a) => a.status === 'in_progress')
    return {
      syllabus: {
        name: SYLLABUS.source.name,
        version: SYL_VERSION,
        date: SYLLABUS.source.date,
        copyright: SYLLABUS.source.copyright,
      },
      exam: {
        questions: SYLLABUS.exam.questions,
        passScore: SYLLABUS.exam.passScore,
        minutes: SYLLABUS.exam.minutes,
        minutesNonNative: SYLLABUS.exam.minutesNonNative,
      },
      chapters: SYLLABUS.chapters.map((c) => {
        const stat = chapters.find((x) => x.key === String(c.n))
        return {
          n: c.n,
          title: c.title,
          los: SYLLABUS.los.filter((l) => l.chapter === c.n).length,
          questions: approved.filter((q) => q.chapter === c.n).length,
          stat: stat && stat.answered ? stat : null,
        }
      }),
      bank: {
        approved: approved.length,
        official: approved.filter((q) => q.official).length,
        pendingReview: qs.filter((q) => q.status === 'needs_review').length,
        flagged: qs.filter((q) => q.status === 'flagged').length,
      },
      standardMissing: assembleStandard(
        SYLLABUS.blueprint,
        approved.filter((q) => !q.official).map((q) => ({ q, exposure: 0 })),
        seeded(1),
      ).missing,
      sampleSets: [...sets.entries()]
        .map(([set, questions]) => ({ set, questions }))
        .sort((a, b) => a.set.localeCompare(b.set)),
      inProgress: running
        ? { attemptId: running.id, mode: running.mode, title: running.config.title, startedAt: running.startedAt }
        : null,
      recent: done.slice(-5).reverse().map(summarize),
      readiness: readinessOf(done, SYLLABUS.los, SYLLABUS.exam.passPercent),
      attempts: done.length,
      langSplit: langSplit(done),
    }
  }

  // Dựng đề theo chế độ và tạo bài thi mới
  start(input: StartExamInput): ExamView {
    if (this.inProgress())
      throw new UserError('in_progress', 'Bạn đang có một bài thi chưa nộp – hãy làm tiếp hoặc hủy bài đó trước.')
    const done = this.submitted()
    const exposure = this.exposure(done)
    // Đề mẫu chính thức chỉ dùng ở chế độ "sample", không lọt vào điểm
    const approved = this.questions().filter((q) => q.status === 'approved')
    const practice: BankEntry[] = approved
      .filter((q) => !q.official)
      .map((q) => ({ q, exposure: exposure.get(q.id) ?? 0 }))
    const rng = seeded(Math.floor(this.rng() * 2 ** 31))
    // Ngôn ngữ thi chọn trước (đề mẫu chính thức luôn là bản gốc); thi tiếng Việt không cộng thêm giờ
    // Đề mẫu chính thức: theo ngôn ngữ của bản đã nhập (bản tiếng Việt: 60 phút, không cộng giờ)
    const sampleVi =
      input.mode === 'sample' &&
      approved.some((q) => q.official && (q.provenance as { sampleSet?: string }).sampleSet === input.sampleSet) &&
      approved
        .filter((q) => q.official && (q.provenance as { sampleSet?: string }).sampleSet === input.sampleSet)
        .every((q) => (q.provenance as { lang?: string }).lang === 'vi')
    const examLang =
      input.mode === 'sample'
        ? sampleVi
          ? ('vi' as const)
          : undefined
        : input.examLang === 'vi'
          ? ('vi' as const)
          : undefined
    const nonNative = examLang ? false : input.nonNative
    let picked: Question[]
    let title: string
    let template: string
    let focusLos: string[] = []
    let minutes: number
    let passScore: number
    switch (input.mode) {
      case 'standard': {
        // Thi bằng tiếng Việt: ưu tiên câu có bản dịch; nhóm nào thiếu thì ghép từ cả ngân hàng
        const vi = examLang === 'vi'
        let res = assembleStandard(SYLLABUS.blueprint, vi ? translatedOnly(practice) : practice, rng)
        if (vi && res.missing.length) res = assembleStandard(SYLLABUS.blueprint, practice, rng)
        if (res.missing.length)
          throw new UserError(
            'bank_incomplete',
            `Ngân hàng câu hỏi chưa đủ để ghép đề chuẩn (thiếu câu cho ${res.missing.map((m) => m.group.join('/')).join('; ')}).`,
          )
        picked = res.questions
        title = vi ? VI_EXAM_TITLE : 'Đề thi thử chuẩn CTFL v4.0.1 (40 câu)'
        template = STANDARD_TEMPLATE
        // Kỳ thi bản tiếng Việt là tiếng mẹ đẻ: không được thêm 25% thời gian
        minutes = nonNative ? SYLLABUS.exam.minutesNonNative : SYLLABUS.exam.minutes
        passScore = SYLLABUS.exam.passScore
        break
      }
      case 'adaptive': {
        const size = Math.max(5, Math.min(40, input.size ?? 20))
        picked = assembleAdaptive(masteryByLo(done, SYLLABUS.los), practice, size, rng, input.focusLos ?? [], {
          now: this.k.now(),
          chapterShare: CHAPTER_SHARE,
        })
        title = `Bài luyện thích ứng (${picked.length} câu, ưu tiên điểm yếu – không phải đề thi thử)`
        template = 'adaptive-1'
        focusLos = input.focusLos ?? []
        minutes = minutesFor(
          picked.map((q) => q.k),
          nonNative,
        )
        passScore = Math.ceil(picked.length * 0.65)
        break
      }
      case 'diagnostic': {
        focusLos = (input.focusLos?.length ? input.focusLos : this.weakLos(done))
          .filter((lo) => LO_BY_ID.has(lo))
          .slice(0, 8)
        if (!focusLos.length)
          throw new UserError('no_focus', 'Chưa có Learning Objective yếu nào để chẩn đoán – hãy làm một đề trước.')
        // Bằng chứng chẩn đoán phải từ câu chưa từng làm
        const unseen = practice.filter((b) => b.exposure === 0 && focusLos.includes(b.q.lo))
        const perLo = diagnosticPerLo(focusLos.length)
        picked = []
        for (const lo of focusLos)
          picked.push(
            ...unseen
              .filter((b) => b.q.lo === lo)
              .slice(0, perLo)
              .map((b) => b.q),
          )
        if (picked.length < 3)
          throw new UserError(
            'no_unseen',
            'Không đủ câu hỏi mới (chưa từng làm) cho các LO này, và AI chưa tạo được câu mới qua kiểm tra chất lượng. Thử lại sau hoặc tạo câu trong mục Ngân hàng câu hỏi.',
          )
        // Đã chọn theo từng LO (chỉ câu chưa gặp); giữ hết, chỉ trộn thứ tự
        picked = shuffle(picked, rng)
        title = `Bài chẩn đoán: ${focusLos.join(', ')} (chỉ câu mới)`
        template = 'diagnostic-1'
        minutes = minutesFor(
          picked.map((q) => q.k),
          nonNative,
        )
        passScore = Math.ceil(picked.length * 0.65)
        break
      }
      case 'sample': {
        const set = input.sampleSet ?? ''
        picked = approved
          .filter((q) => q.official && (q.provenance as { sampleSet?: string }).sampleSet === set)
          .sort(
            (a, b) =>
              Number((a.provenance as { number?: number }).number ?? 0) -
              Number((b.provenance as { number?: number }).number ?? 0),
          )
        if (!picked.length) throw new UserError('no_sample', 'Chưa nhập câu hỏi nào của đề mẫu này.')
        title = `Đề mẫu chính thức ISTQB ${set}${sampleVi ? ' tiếng Việt' : ''} (${picked.length} câu)`
        template = `sample-${set}`
        minutes =
          picked.length === 40
            ? nonNative
              ? SYLLABUS.exam.minutesNonNative
              : SYLLABUS.exam.minutes
            : minutesFor(
                picked.map((q) => q.k),
                nonNative,
              )
        passScore = picked.length === 40 ? SYLLABUS.exam.passScore : Math.ceil(picked.length * 0.65)
        break
      }
      default:
        throw new UserError('bad_mode', 'Loại bài không hợp lệ.')
    }
    const now = this.k.now().toISOString()
    const items: AttemptItem[] = picked.map((q) => ({
      qid: q.id,
      qversion: q.version,
      lo: q.lo,
      chapter: q.chapter,
      k: q.k,
      select: q.select,
      stem: q.stem,
      options: q.options,
      correct: q.answer,
      source: q.source,
      official: q.official,
      misconceptions: q.explanation?.misconceptions ?? {},
      seenBefore: exposure.get(q.id) ?? 0,
      given: [],
      firstGiven: null,
      changes: 0,
      timeSec: 0,
      marked: false,
      answeredAtSec: null,
      difficulty: q.difficulty,
      syllabusRef: q.syllabusRef,
      originLabel: q.originLabel,
      explanation: q.explanation ?? null,
    }))
    const a: AttemptRecord = {
      id: crypto.randomUUID(),
      userId: 'local',
      mode: input.mode,
      examId: crypto
        .createHash('sha256')
        .update(items.map((i) => qkey(i.qid, i.qversion)).join(','))
        .digest('hex')
        .slice(0, 16),
      templateVersion: template,
      syllabusVersion: SYL_VERSION,
      scoringVersion: SCORING_VERSION,
      config: {
        questions: items.length,
        minutes,
        passScore,
        nonNative: examLang ? false : input.nonNative,
        focusLos,
        title,
        ...(examLang ? { examLang } : {}),
      },
      status: 'in_progress',
      startedAt: now,
      submittedAt: null,
      durationSec: 0,
      score: 0,
      maxScore: items.length,
      passed: false,
      items,
    }
    this.k.db.run(
      `INSERT INTO istqb_attempts(id, mode, status, started_at, syllabus_version, template_version, scoring_version, max_score, data)
       VALUES (?, ?, 'in_progress', ?, ?, ?, ?, ?, ?)`,
      [a.id, a.mode, now, a.syllabusVersion, a.templateVersion, a.scoringVersion, a.maxScore, JSON.stringify(a)],
    )
    return this.view(a)
  }

  // LO yếu nhất để nhắm tới trong chẩn đoán
  private weakLos(done: AttemptRecord[]): string[] {
    return masteryByLo(done, SYLLABUS.los)
      .filter(
        (m) => m.answered > 0 && (m.recurringError || m.band === 'critical' || m.band === 'weak' || m.band === 'basic'),
      )
      .sort((a, b) => a.pct - b.pct || b.answered - a.answered)
      .slice(0, 5)
      .map((m) => m.lo)
  }

  // Dạng bài thi gửi cho renderer, không có đáp án
  private view(a: AttemptRecord): ExamView {
    const questions: ExamQuestionView[] = a.items.map((it, index) => ({
      index,
      stem: it.stem,
      options: it.options,
      select: it.select,
      lo: it.lo,
      k: it.k,
      official: it.official,
      originLabel: it.official
        ? 'Câu hỏi chính thức ISTQB (đề mẫu đã nhập)'
        : 'Câu luyện tập – không phải câu hỏi chính thức của ISTQB',
      given: it.given,
      marked: it.marked,
      timeSec: it.timeSec,
    }))
    return {
      attemptId: a.id,
      mode: a.mode,
      title: a.config.title,
      startedAt: a.startedAt,
      minutes: a.config.minutes,
      elapsedSec: a.durationSec,
      passScore: a.config.passScore,
      questions,
      ...(a.config.examLang ? { examLang: a.config.examLang } : {}),
    }
  }

  // Bài thi đang làm hoặc xem lại
  exam(attemptId: string): ExamView {
    const a = this.attempt(attemptId)
    if (a.status !== 'in_progress') throw new UserError('submitted', 'Bài thi này đã nộp.')
    return this.view(a)
  }

  // Lưu một câu trả lời kèm thời gian; đếm số lần đổi, giữ đáp án đầu
  answer(input: {
    attemptId: string
    index: number
    given: string[]
    marked: boolean
    timeSec: number
    elapsedSec: number
  }): null {
    const a = this.attempt(input.attemptId)
    if (a.status !== 'in_progress') throw new UserError('submitted', 'Bài thi đã nộp, không thể thay đổi.')
    const it = a.items[input.index]
    if (!it) throw new UserError('not_found', 'Không có câu này.')
    const elapsed = this.clampElapsed(a, input.elapsedSec)
    if (elapsed > a.config.minutes * 60 + GRACE_SEC) throw new UserError('time_up', 'Đã hết giờ – bài sẽ được nộp.')
    const given = [...new Set(input.given)].filter((g) => it.options.some((o) => o.key === g)).sort()
    if (given.length > it.select) throw new UserError('too_many', `Câu này chỉ chọn ${it.select} phương án.`)
    if (!sameSet(given, it.given)) {
      if (given.length) {
        if (it.firstGiven === null) it.firstGiven = given
        else it.changes++
        it.answeredAtSec = elapsed
      } else if (it.given.length) it.changes++
      it.given = given
    }
    it.marked = input.marked
    it.timeSec = Math.max(it.timeSec, Math.min(Math.round(input.timeSec), elapsed))
    a.durationSec = Math.max(a.durationSec, elapsed)
    this.saveInProgress(a)
    return null
  }

  // Đồng hồ của renderer, không vượt quá thời gian thực từ lúc bắt đầu (cộng chút dung sai)
  private clampElapsed(a: AttemptRecord, elapsedSec: number) {
    const wall = (this.k.now().getTime() - new Date(a.startedAt).getTime()) / 1000
    return Math.max(0, Math.round(Math.min(elapsedSec, wall + 5)))
  }

  // Bỏ một bài đang làm dở
  discard(attemptId: string): null {
    const res = this.k.db.run(`DELETE FROM istqb_attempts WHERE id = ? AND status = 'in_progress'`, [attemptId])
    if (!res.changes) throw new UserError('submitted', 'Chỉ hủy được bài chưa nộp.')
    return null
  }

  submit(input: { attemptId: string; elapsedSec: number }): AttemptResultView {
    const a = this.attempt(input.attemptId)
    if (a.status !== 'in_progress') throw new UserError('submitted', 'Bài thi này đã nộp.')
    const { score, max } = scoreItems(a.items)
    const now = this.k.now()
    const done: AttemptRecord = {
      ...a,
      status: 'submitted',
      submittedAt: now.toISOString(),
      durationSec: Math.min(
        Math.max(a.durationSec, this.clampElapsed(a, input.elapsedSec)),
        a.config.minutes * 60 + GRACE_SEC,
      ),
      score,
      maxScore: max,
      passed: score >= a.config.passScore,
    }
    this.k.db.transaction(() => {
      this.k.db.run(
        `UPDATE istqb_attempts SET status = 'submitted', submitted_at = ?, score = ?, max_score = ?, passed = ?, data = ?
         WHERE id = ? AND status = 'in_progress'`,
        [done.submittedAt, score, max, done.passed ? 1 : 0, JSON.stringify(done), done.id],
      )
      // Tóm tắt đồng bộ (không có nội dung câu hỏi: đề mẫu chỉ ở trên máy)
      this.k.db.run(
        `INSERT INTO lesson_attempts(module, content_ref, title, score, duration_sec, details, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          ISTQB_MODULE,
          `attempt:${done.id}`,
          done.config.title.slice(0, 200),
          max ? score / max : 0,
          done.durationSec,
          JSON.stringify({ mode: done.mode, score, max, passed: done.passed, syllabus: done.syllabusVersion }),
          done.submittedAt,
        ],
      )
      // Ngày này tính vào streak chung (không có XP tiếng Anh)
      this.k.db.run(
        `INSERT INTO activity_log(module, action, title, ref, skill, minutes, xp, date, created_at, score)
         VALUES (?, 'istqb_exam', ?, ?, NULL, ?, 0, ?, ?, ?)`,
        [
          ISTQB_MODULE,
          done.config.title.slice(0, 200),
          done.id,
          Math.max(1, Math.min(180, Math.round(done.durationSec / 60))),
          localDateKey(now),
          done.submittedAt,
          max ? score / max : 0,
        ],
      )
    })
    return this.result(done.id)
  }

  // Kết quả bài đã nộp kèm xem lại từng câu
  result(attemptId: string): AttemptResultView {
    const a = this.attempt(attemptId)
    if (a.status !== 'submitted') throw new UserError('not_submitted', 'Bài thi chưa nộp.')
    this.guardReview()
    const versions = new Map(this.allVersions().map((q) => [qkey(q.id, q.version), q]))
    const latest = new Map(this.questions().map((q) => [q.id, q]))
    const explained = this.explainedItems(a)
    const items: ReviewItem[] = a.items.map((it, index) => {
      const q = versions.get(qkey(it.qid, it.qversion))
      const ok = isCorrect(it)
      const tag = ok ? null : (it.given.map((g) => it.misconceptions[g]).find(Boolean) ?? null)
      return {
        index,
        qid: it.qid,
        qversion: it.qversion,
        lo: it.lo,
        loText: loInfo(it.lo).text,
        chapter: it.chapter,
        k: it.k,
        select: it.select,
        stem: it.stem,
        options: it.options,
        correct: it.correct,
        given: it.given,
        firstGiven: it.firstGiven,
        changes: it.changes,
        ok,
        skipped: isSkipped(it),
        marked: it.marked,
        timeSec: it.timeSec,
        seenBefore: it.seenBefore,
        official: it.official,
        originLabel: it.originLabel ?? q?.originLabel ?? (it.official ? 'Câu hỏi chính thức ISTQB' : 'Câu luyện tập'),
        syllabusRef: it.syllabusRef ?? q?.syllabusRef ?? it.lo.slice(3),
        explanation: it.explanation !== undefined ? it.explanation : (q?.explanation ?? null),
        misconception: tag,
        flagged: (latest.get(it.qid)?.status ?? 'approved') === 'flagged',
        explainReportId: explained.byKey.get(qkey(it.qid, it.qversion)) ?? null,
        check: explained.checks.get(index) ?? null,
      }
    })
    const { chapters, kLevels } = breakdown([a])
    const perLo = new Map<string, { answered: number; correct: number }>()
    for (const it of a.items) {
      const e = perLo.get(it.lo) ?? { answered: 0, correct: 0 }
      e.answered++
      if (isCorrect(it)) e.correct++
      perLo.set(it.lo, e)
    }
    return {
      summary: summarize(a),
      title: a.config.title,
      mode: a.mode,
      passScore: a.config.passScore,
      minutes: a.config.minutes,
      nonNative: a.config.nonNative,
      syllabusVersion: a.syllabusVersion,
      templateVersion: a.templateVersion,
      scoringVersion: a.scoringVersion,
      startedAt: a.startedAt,
      chapters,
      kLevels,
      behaviour: behaviourOf(a),
      memory: memorySignal(a),
      weakLos: [...perLo.entries()]
        .filter(([, e]) => e.correct < e.answered)
        .map(([lo, e]) => ({ lo, text: loInfo(lo).text, ...e }))
        .sort((x, y) => x.correct / x.answered - y.correct / y.answered),
      items,
    }
  }

  // Danh sách bài đã nộp theo bộ lọc
  history(filter: HistoryFilter = {}): AttemptSummary[] {
    return this.submitted()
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

  // So sánh nhiều bài đã nộp
  compare(ids: string[]): ComparisonView {
    const as = [...new Set(ids)].map((id) => this.attempt(id))
    if (as.some((a) => a.status !== 'submitted'))
      throw new UserError('not_submitted', 'Chỉ so sánh được các bài đã nộp.')
    if (as.length < 2) throw new UserError('too_few', 'Chọn ít nhất 2 bài để so sánh.')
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

  // Số liệu dashboard theo bộ lọc
  dashboard(filter: DashboardFilter = {}): DashboardView {
    const all = this.submitted()
    const inRange = all.filter(
      (a) =>
        (!filter.mode || a.mode === filter.mode) &&
        (!filter.from || localDay(a.submittedAt) >= filter.from) &&
        (!filter.to || localDay(a.submittedAt) <= filter.to),
    )
    const done = filter.last ? inRange.slice(-filter.last) : inRange
    const { chapters, kLevels } = breakdown(done)
    const los = masteryByLo(done, SYLLABUS.los)
    const sectionTitle = new Map(SYLLABUS.chapters.flatMap((c) => c.sections.map((s) => [s.id, s.title] as const)))
    const topics = bySection(done, SYLLABUS.los).map((t) => ({ ...t, title: sectionTitle.get(t.key) ?? t.key }))
    // Xu hướng LO: ba bài gần nhất so với mọi bài trước đó
    const recent = done.slice(-3)
    const earlier = done.slice(0, -3)
    const loTrend = earlier.length
      ? loChanges(earlier, recent, SYLLABUS.los)
          .filter((c) => c.trend !== 'insufficient' || c.after.answered)
          .map((c) => ({ ...c, text: loInfo(c.lo).text }))
      : []
    const topMisconception = (m: (typeof los)[number]) =>
      (Object.entries(m.misconceptions) as [Misconception, number][]).sort((a, b) => b[1] - a[1])[0]?.[0] ?? null
    const critical = los
      .filter((m) => m.answered >= 2 && (m.recurringError || m.band === 'critical' || m.band === 'weak'))
      .sort((a, b) => Number(b.recurringError) - Number(a.recurringError) || a.pct - b.pct || b.answered - a.answered)
      .slice(0, 8)
      .map((m) => ({
        lo: m.lo,
        text: loInfo(m.lo).text,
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
      terminology: terminologyAccuracy(this.k),
      los: los.map((m) => ({ ...m, text: loInfo(m.lo).text })),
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

  // Bài học theo Learning Objective
  lessons(): LessonListItem[] {
    const mastery = new Map(masteryByLo(this.submitted(), SYLLABUS.los).map((m) => [m.lo, m]))
    return SYLLABUS.los.map((l) => {
      const lesson = LESSONS[l.id]
      const m = mastery.get(l.id)
      return {
        lo: l.id,
        chapter: l.chapter,
        k: l.k,
        loText: l.text,
        titleVi: lesson?.titleVi ?? l.text,
        summaryVi: lesson?.summaryVi ?? '',
        origin: lesson?.origin ?? null,
        band: m?.answered ? m.shownBand : null,
        answered: m?.answered ?? 0,
      }
    })
  }

  // Một bài học theo LO kèm mức nắm vững
  lesson(lo: string): LessonView {
    const info = LO_BY_ID.get(lo)
    if (!info) throw new UserError('not_found', 'Không có Learning Objective này.')
    const i = SYLLABUS.los.findIndex((l) => l.id === lo)
    const lesson = LESSONS[lo] ?? null
    const m = masteryByLo(this.submitted(), [info])[0]
    return {
      lo,
      chapter: info.chapter,
      chapterTitle: CHAPTER_TITLE.get(info.chapter) ?? '',
      k: info.k,
      loText: info.text,
      lesson,
      originLabel: lesson ? LESSON_ORIGIN[lesson.origin] : '',
      mastery: m?.answered ? m : null,
      terms: GLOSSARY.terms.filter((t) => t.chapters.includes(info.chapter)),
      practiceQuestions: this.questions().filter((q) => q.lo === lo && q.status === 'approved' && !q.official).length,
      prev: SYLLABUS.los[i - 1]?.id ?? null,
      next: SYLLABUS.los[i + 1]?.id ?? null,
    }
  }

  // Mọi điều báo cáo được phép nói, tính tại đây
  private evidenceFor(
    kind: Exclude<ReportKind, 'explanation'>,
    attempts: AttemptRecord[],
    all: AttemptRecord[],
  ): AssessInput {
    const scope = kind === 'gaps' || kind === 'readiness' ? all : attempts
    const mastery = masteryByLo(scope, SYLLABUS.los)
    const answered = mastery.reduce((s, m) => s + m.answered, 0)
    const correct = mastery.reduce((s, m) => s + m.correct, 0)
    const sessions = new Set(scope.map((a) => a.id)).size
    const limitations: string[] = []
    let readiness: AssessEvidence['readiness'] = null
    let readinessConfidence: Confidence | null = null
    const facts: string[] = []
    for (const a of attempts.length ? attempts : scope.slice(-3)) {
      const s = summarize(a)
      facts.push(
        `${a.config.title}: ${s.score}/${s.max} (${s.pct}%, ngưỡng ${a.config.passScore}), ${s.skipped} câu bỏ trống, ${a.submittedAt?.slice(0, 10)}.`,
      )
    }
    if (kind === 'comparison' && attempts.length >= 2)
      for (const b of attempts.slice(1)) limitations.push(...comparability(attempts[0]!, b).limitations)
    if (kind === 'readiness' || kind === 'gaps') {
      const r = readinessOf(all, SYLLABUS.los, SYLLABUS.exam.passPercent)
      readiness = { level: r.level, levelVi: READINESS_VI[r.level], confidence: r.confidence, risks: r.risks }
      readinessConfidence = r.confidence
      facts.push(...r.evidence)
    }
    if (attempts.some((a) => a.mode !== 'standard'))
      limitations.push(
        'Bài thích ứng/chẩn đoán cố ý tập trung vào điểm yếu – điểm không phản ánh trực tiếp kết quả thi thật.',
      )
    if (attempts.some((a) => memorySignal(a).possibleMemorisation))
      limitations.push('Có dấu hiệu nhớ câu: câu đã gặp đúng nhiều hơn rõ rệt so với câu mới.')
    let confidence = confidenceOf(answered, sessions)
    if (kind === 'readiness' && readinessConfidence) confidence = readinessConfidence
    if (kind === 'attempt' && confidence === 'high') confidence = 'moderate'

    const sectionTitle = new Map(SYLLABUS.chapters.flatMap((c) => c.sections.map((s) => [s.id, s.title] as const)))
    const weakLos: WeakLoEvidence[] = mastery
      .filter(
        (m) => m.answered > 0 && (m.band === 'critical' || m.band === 'weak' || m.band === 'basic' || m.recurringError),
      )
      // Lỗi lặp lại lên trước để giới hạn số lượng không bỏ mất lỗi lặp
      .sort((a, b) => Number(b.recurringError) - Number(a.recurringError) || a.pct - b.pct)
      .slice(0, 12)
      .map((m) => {
        const section = LO_BY_ID.get(m.lo)?.section ?? ''
        const top = (Object.entries(m.misconceptions) as [Misconception, number][]).sort((x, y) => y[1] - x[1])[0]
        return {
          lo: m.lo,
          answered: m.answered,
          correct: m.correct,
          band: m.band,
          recurring: m.recurringError,
          chapter: m.chapter,
          section,
          sectionTitle: sectionTitle.get(section) ?? '',
          k: m.k,
          mistakes: m.answered - m.correct,
          misconception: top?.[0] ?? null,
          misconceptionCount: top?.[1] ?? 0,
          unseenAnswered: m.unseenAnswered,
          unseenCorrect: m.unseenCorrect,
        }
      })
    const validatedLos = mastery
      .filter((m) => !m.gated && (m.shownBand === 'strong' || m.shownBand === 'potential'))
      .map((m) => m.lo)
    const patterns = errorPatterns(scope)
      .slice(0, 8)
      .map((p) => ({
        kind: p.kind,
        count: p.count,
        sessions: p.sessions,
        strength: p.strength,
        los: p.los.slice(0, 6),
      }))

    // Xu hướng điểm của các đề thi thử chuẩn (với một bài: tới bài đó)
    const last = attempts[attempts.length - 1]
    const trendScope =
      kind === 'comparison'
        ? attempts
        : kind === 'attempt' && last
          ? all.filter((a) => (a.submittedAt ?? '') <= (last.submittedAt ?? ''))
          : all
    const stats = historyStats(trendScope)
    const trend: AssessEvidence['trend'] = {
      direction: scoreTrendOf(stats),
      standardAttempts: stats.standardAttempts,
      firstPct: stats.firstPct,
      latestPct: stats.latestPct,
      avgPct: stats.avgPct,
      bestPct: stats.bestPct,
      improvementPerExam: stats.improvementPerExam,
      confidence: stats.confidence,
    }

    // Ước lượng nắm vững gộp; tỷ lệ gộp cao bị chặn như các cổng LO
    const pooledPct = answered ? Math.round((correct / answered) * 100) : null
    let band = pooledPct === null ? null : bandOf(pooledPct)
    if ((band === 'strong' || band === 'potential') && (confidence !== 'high' || !validatedLos.length)) band = 'good'

    // Thay đổi LO: giai đoạn đầu so với giai đoạn sau ("điểm yếu cũ đã khá hơn chưa?")
    let older: AttemptRecord[] = []
    let newer: AttemptRecord[] = []
    let changeBasis: string
    if (kind === 'attempt' && last) {
      older = all.filter((a) => a.id !== last.id && (a.submittedAt ?? '') < (last.submittedAt ?? ''))
      newer = [last]
      changeBasis = older.length ? `bài này với ${older.length} bài trước đó` : 'chưa có bài trước để so sánh'
    } else if (kind === 'comparison') {
      older = attempts.slice(0, 1)
      newer = attempts.slice(-1)
      changeBasis = 'bài đầu với bài cuối được chọn'
    } else {
      // Nửa sau của lịch sử (tối đa 3 bài mới nhất) so với mọi bài trước đó
      const n = Math.min(3, Math.floor(all.length / 2))
      older = n ? all.slice(0, -n) : []
      newer = n ? all.slice(-n) : []
      changeBasis = n
        ? `${n === 1 ? 'bài gần nhất' : `${n} bài gần nhất`} với ${older.length} bài trước đó`
        : 'chưa có bài trước để so sánh'
    }
    const trendOrder = { regressed: 0, improved: 1, unchanged: 2 } as const
    const changes: LoChangeEvidence[] = (older.length && newer.length ? loChanges(older, newer, SYLLABUS.los) : [])
      .flatMap((c) =>
        c.trend === 'improved' || c.trend === 'unchanged' || c.trend === 'regressed'
          ? [
              {
                lo: c.lo,
                before: c.before,
                after: c.after,
                trend: c.trend,
                validated: c.validatedWithNewQuestions,
                wasWeak: c.before.answered > 0 && c.before.correct / c.before.answered < 0.65,
              },
            ]
          : [],
      )
      .sort((a, b) => trendOrder[a.trend] - trendOrder[b.trend])
      .slice(0, 24)

    const term = terminologyAccuracy(this.k)
    const terminology: AssessEvidence['terminology'] = term.answered
      ? {
          answered: term.answered,
          correct: term.correct,
          pct: term.pct,
          termsPractised: term.termsPractised,
          confidence: term.confidence,
          weakest: term.weakest.slice(0, 5).map((w) => w.name),
        }
      : null

    let comparison: ComparisonEvidence | null = null
    if (kind === 'comparison' && attempts.length >= 2 && last) {
      const first = attempts[0]!
      const sf = summarize(first)
      const sl = summarize(last)
      const pair = comparability(first, last)
      const shifts = loShifts(first, last)
      const delta = (a: number | null | undefined, b: number | null | undefined) =>
        a === null || a === undefined || b === null || b === undefined ? null : b - a
      const row = (key: string, a: number | null | undefined, b: number | null | undefined) => ({
        key,
        before: a ?? null,
        after: b ?? null,
        delta: delta(a, b),
      })
      comparison = {
        comparable: pair.comparable,
        verdict: comparisonVerdict(sl.pct - sf.pct, pair.comparable, memorySignal(last).possibleMemorisation),
        scoreDeltaPct: sl.pct - sf.pct,
        attempts: attempts.map((a) => {
          const s = summarize(a)
          const b = behaviourOf(a)
          const mem = memorySignal(a)
          return {
            id: a.id,
            mode: a.mode,
            date: a.submittedAt,
            score: s.score,
            max: s.max,
            pct: s.pct,
            durationSec: s.durationSec,
            avgTimeSec: b.avgTimeSec,
            avgTimeCorrectSec: b.avgTimeCorrectSec,
            avgTimeWrongSec: b.avgTimeWrongSec,
            changed: b.changed,
            changedCorrectToWrong: b.changedCorrectToWrong,
            changedWrongToCorrect: b.changedWrongToCorrect,
            skipped: b.skipped,
            lateAnswered: b.pressure.lateAnswered,
            lateCorrectPct: b.pressure.lateCorrectPct,
            earlyCorrectPct: b.pressure.earlyCorrectPct,
            fastWrong: b.fastWrong,
            repeated: mem.repeated,
            repeatPct: mem.repeatPct,
            newPct: mem.newPct,
            possibleMemorisation: mem.possibleMemorisation,
          }
        }),
        chapters: [1, 2, 3, 4, 5, 6].map((c) => row(String(c), sf.chapters[String(c)], sl.chapters[String(c)])),
        kLevels: ['K1', 'K2', 'K3'].map((k) => row(k, sf.kLevels[k], sl.kLevels[k])),
        repeated: shifts.repeated.slice(0, 12),
        newlyCorrect: shifts.newlyCorrect.slice(0, 12),
        newlyWrong: shifts.newlyWrong.slice(0, 12),
        unresolved: weakLos
          .filter((w) => last.items.some((i) => i.lo === w.lo && !isSkipped(i) && !isCorrect(i)))
          .map((w) => w.lo)
          .slice(0, 12),
        patterns: this.compare(attempts.map((a) => a.id)).patterns,
      }
    }

    const mentioned = new Set([
      ...weakLos.map((w) => w.lo),
      ...validatedLos,
      ...patterns.flatMap((p) => p.los),
      ...changes.map((c) => c.lo),
      ...(comparison
        ? [...comparison.repeated, ...comparison.newlyCorrect, ...comparison.newlyWrong].map((x) => x.lo)
        : []),
    ])
    return {
      kind,
      evidence: {
        confidence,
        validatedLos,
        weakLos,
        patterns,
        limitations: [...new Set(limitations)].slice(0, 8),
        readiness,
        facts,
        trend,
        mastery: {
          answered,
          correct,
          pct: pooledPct,
          band,
          losTested: mastery.filter((m) => m.answered > 0).length,
          losTotal: SYLLABUS.los.length,
        },
        loChanges: changes,
        changeBasis,
        terminology,
        comparison,
      },
      los: Object.fromEntries([...mentioned].map((lo) => [lo, loInfo(lo).text])),
      loSections: Object.fromEntries([...mentioned].map((lo) => [lo, LO_BY_ID.get(lo)?.section ?? ''])),
    }
  }

  private storeReport(r: {
    kind: ReportKind
    subject: string
    attemptIds: string[]
    questionIds: string[]
    provider: string
    model: string
    promptId: string
    promptVersion: number
    evidence: unknown
    data: unknown
  }): ReportView {
    const version =
      Number(
        this.k.db.value('SELECT COALESCE(MAX(version), 0) FROM istqb_reports WHERE kind = ? AND subject = ?', [
          r.kind,
          r.subject,
        ]) ?? 0,
      ) + 1
    const res = this.k.db.run(
      `INSERT INTO istqb_reports(kind, subject, version, attempt_ids, question_ids, syllabus_version, scoring_version, criteria_version,
         provider, model, prompt_id, prompt_version, evidence, data, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        r.kind,
        r.subject,
        version,
        JSON.stringify(r.attemptIds),
        JSON.stringify(r.questionIds),
        SYL_VERSION,
        SCORING_VERSION,
        CRITERIA_VERSION,
        r.provider,
        r.model,
        r.promptId,
        r.promptVersion,
        JSON.stringify(r.evidence),
        JSON.stringify(r.data),
        this.k.now().toISOString(),
      ],
    )
    return this.reportGet(res.lastInsertRowid)
  }

  // Báo cáo đánh giá nghiêm; không có khóa AI thì dùng lời theo luật (có gắn nhãn)
  async report(input: { kind: Exclude<ReportKind, 'explanation'>; attemptIds: string[] }): Promise<ReportView> {
    const all = this.submitted()
    const attempts = [...new Set(input.attemptIds)].map((id) => this.attempt(id))
    if (attempts.some((a) => a.status !== 'submitted'))
      throw new UserError('not_submitted', 'Chỉ đánh giá được bài đã nộp.')
    if (input.kind === 'attempt' && attempts.length !== 1) throw new UserError('bad_input', 'Chọn đúng một bài.')
    if (input.kind === 'comparison' && attempts.length < 2)
      throw new UserError('too_few', 'Chọn ít nhất 2 bài để so sánh.')
    if ((input.kind === 'gaps' || input.kind === 'readiness') && !all.length)
      throw new UserError('no_data', 'Chưa có bài nào đã nộp.')
    attempts.sort((a, b) => (a.submittedAt ?? '').localeCompare(b.submittedAt ?? ''))
    const assess = this.evidenceFor(input.kind, attempts, all)
    let data: AssessmentReport
    let provider = 'rules'
    let model = 'deterministic'
    try {
      const res = await this.k.ai.run(istqbAssessPrompt, assess)
      data = res.data
      provider = res.provider
      model = res.model
    } catch (err) {
      this.k.log.warn(`istqb report: AI unavailable, rule-based wording used (${String(err).slice(0, 200)})`)
      data = mockAssessment(assess)
    }
    const used = input.kind === 'gaps' || input.kind === 'readiness' ? all : attempts
    return this.storeReport({
      kind: input.kind,
      subject: input.kind === 'gaps' || input.kind === 'readiness' ? 'all' : attempts.map((a) => a.id).join(','),
      attemptIds: used.map((a) => a.id),
      questionIds: [...new Set(used.flatMap((a) => a.items.map((i) => qkey(i.qid, i.qversion))))],
      provider,
      model,
      promptId: istqbAssessPrompt.id,
      promptVersion: istqbAssessPrompt.version,
      evidence: assess.evidence,
      data,
    })
  }

  // Giải thích AI cho một câu đã xem lại, kèm câu kiểm tra MỚI; cần khóa AI
  async explain(input: { attemptId: string; index: number }): Promise<ReportView> {
    const a = this.attempt(input.attemptId)
    if (a.status !== 'submitted') throw new UserError('not_submitted', 'Nộp bài trước khi xem giải thích.')
    this.guardReview()
    const it = a.items[input.index]
    if (!it) throw new UserError('not_found', 'Không có câu này.')
    const q = this.findVersion(it.qid, it.qversion)
    const res = await this.k.ai.run(istqbExplainPrompt, {
      stem: it.stem,
      options: it.options,
      answer: it.correct,
      given: it.given,
      lo: loInfo(it.lo),
      syllabusRef: q?.syllabusRef ?? it.lo.slice(3),
    })
    const data: ExplanationReport = res.data
    // Nghi ngờ đáp án không bao giờ tự xử lý: chỉ gắn cờ cho người học kiểm tra
    if (/^CẦN KIỂM TRA/i.test(data.misconceptionVi.trim()))
      this.addEvent(it.qid, it.qversion, 'flagged', 'ai-explain', data.misconceptionVi.slice(0, 400))
    return this.storeReport({
      kind: 'explanation',
      subject: qkey(it.qid, it.qversion),
      attemptIds: [a.id],
      questionIds: [qkey(it.qid, it.qversion)],
      provider: res.provider,
      model: res.model,
      promptId: istqbExplainPrompt.id,
      promptVersion: istqbExplainPrompt.version,
      evidence: { given: it.given, correct: it.correct },
      data,
    })
  }

  // Một câu trong ngân hàng cho gia sư (đáp án ẩn khi đang thi)
  bankQuestion(id: string, version: number): ReviewedQuestion {
    if (this.keysHidden())
      throw new UserError('exam_running', 'Đang có bài thi dở – đáp án tạm ẩn. Hãy nộp hoặc hủy bài đó trước.')
    const q = this.findVersion(id, version)
    if (!q) throw new UserError('not_found', 'Không tìm thấy câu hỏi này.')
    return {
      lo: q.lo,
      stem: q.stem,
      options: q.options,
      correct: q.answer,
      given: [],
      syllabusRef: q.syllabusRef,
      explanation: q.explanation,
      keyBy: answerByOf(q),
    }
  }

  // Người học phản biện đáp án: AI xét trung lập; chỉ đổi đáp án AI giải hoặc người học chọn,
  // đáp án in trong nguồn không bao giờ tự đổi mà chỉ gắn cờ
  async dispute(input: { id: string; version: number; answer: string[]; reason: string }): Promise<DisputeOutcome> {
    if (this.keysHidden())
      throw new UserError('exam_running', 'Đang có bài thi dở – đáp án tạm ẩn. Hãy nộp hoặc hủy bài đó trước.')
    const q = this.findVersion(input.id, input.version)
    if (!q) throw new UserError('not_found', 'Không tìm thấy câu hỏi này.')
    const keyBy = answerByOf(q)
    if (!keyBy) throw new UserError('no_key', 'Câu này chưa có đáp án – hãy chọn đáp án rồi duyệt.')
    const proposed = [...new Set(input.answer)].sort()
    if (proposed.length !== q.select || proposed.some((a) => !q.options.some((o) => o.key === a)))
      throw new UserError('bad_key', `Cần chọn đúng ${q.select} phương án.`)
    if (sameSet(proposed, q.answer))
      throw new UserError('same_key', 'Đáp án bạn chọn trùng đáp án hiện tại – hãy dùng "Hỏi gia sư" để hỏi thêm.')
    const res = await this.k.ai.run(istqbDisputePrompt, {
      stem: q.stem,
      options: q.options,
      select: q.select,
      key: q.answer,
      keyBy,
      proposed,
      reason: input.reason.trim(),
      lo: loInfo(q.lo),
      syllabusRef: q.syllabusRef,
    })
    const by = `${res.provider}/${res.model}`
    let changed = false
    let flagged = false
    let latest = q
    if (res.data.verdict === 'change') {
      const editable = keyBy !== 'source' && q.source !== 'bundled' && !q.official
      if (editable) {
        const next: Question = {
          ...stripLocal(q),
          version: q.version + 1,
          answer: proposed,
          answerBy: 'learner',
          explanation: null,
          status: 'approved',
          createdAt: this.k.now().toISOString(),
        }
        try {
          next.explanation = await this.annotate(next)
        } catch (err) {
          this.k.log.warn(`istqb dispute: explanation not written (${String(err).slice(0, 200)})`)
        }
        this.insertQuestion(next)
        this.addEvent(
          next.id,
          next.version,
          'approved',
          'user',
          `Đổi đáp án theo phản biện của bạn: ${q.answer.join(', ')} → ${proposed.join(', ')}; AI (${by}) đồng ý.`,
        )
        latest = this.findVersion(next.id, next.version)!
        changed = true
      } else {
        this.addEvent(
          q.id,
          q.version,
          'flagged',
          'dispute',
          `Phản biện: bạn chọn ${proposed.join(', ')}, AI (${by}) đồng ý rằng đáp án ${q.answer.join(', ')} có thể sai. Đáp án ${q.source === 'bundled' ? 'của câu có sẵn' : 'in trong nguồn'} không tự đổi – hãy đối chiếu tài liệu gốc.`,
        )
        latest = this.findVersion(q.id, q.version)!
        flagged = true
      }
    }
    return {
      verdict: res.data.verdict,
      correctAnswer: res.data.correctAnswer,
      changed,
      flagged,
      question: this.bankView(latest),
      reply: res.data.replyVi,
      provider: res.provider,
      model: res.model,
    }
  }

  // Một câu đã nộp cho gia sư (đáp án chỉ có sau khi nộp bài)
  reviewedQuestion(attemptId: string, index: number): ReviewedQuestion {
    const a = this.attempt(attemptId)
    if (a.status !== 'submitted') throw new UserError('not_submitted', 'Nộp bài trước khi hỏi gia sư về câu này.')
    this.guardReview()
    const it = a.items[index]
    if (!it) throw new UserError('not_found', 'Không có câu này.')
    const q = this.findVersion(it.qid, it.qversion)
    return {
      lo: it.lo,
      stem: it.stem,
      options: it.options,
      correct: it.correct,
      given: it.given,
      syllabusRef: it.syllabusRef ?? q?.syllabusRef ?? it.lo.slice(3),
      explanation: it.explanation !== undefined ? it.explanation : (q?.explanation ?? null),
    }
  }

  // Chấm câu trả lời cho câu kiểm tra MỚI và lưu làm bằng chứng chỉ thêm
  checkAnswer(input: { reportId: number; key: string }): CheckAnswerResult {
    const row = this.k.db.get<ReportRow>('SELECT * FROM istqb_reports WHERE id = ?', [input.reportId])
    if (!row || row.kind !== 'explanation') throw new UserError('not_found', 'Không tìm thấy câu kiểm chứng.')
    this.guardReview()
    const data = JSON.parse(row.data) as ExplanationReport
    if (!data.check.options.some((o) => o.key === input.key))
      throw new UserError('bad_option', 'Phương án không hợp lệ.')
    const attemptId = (JSON.parse(row.attempt_ids) as string[])[0] ?? ''
    const a = this.attempt(attemptId)
    const index = a.items.findIndex((it) => qkey(it.qid, it.qversion) === row.subject)
    const correct = data.check.answer.includes(input.key)
    this.k.db.run(
      `INSERT INTO istqb_check_answers(report_id, attempt_id, item_index, lo, chosen, correct, created_at,novel)
       VALUES (?, ?, ?, ?, ?, ?, ?,NOT EXISTS(SELECT 1 FROM istqb_check_answers WHERE report_id=?))`,
      [
        row.id,
        attemptId,
        index,
        a.items[index]?.lo ?? '',
        input.key,
        correct ? 1 : 0,
        this.k.now().toISOString(),
        row.id,
      ],
    )
    return { correct, answer: data.check.answer, explanationVi: data.check.explanationVi }
  }

  // Giải thích và câu trả lời kiểm tra mới nhất mỗi câu của một bài (dùng lại thay vì gọi AI)
  private explainedItems(a: AttemptRecord) {
    const reports = this.k.db.all<{ id: number; subject: string; attempt_ids: string }>(
      `SELECT id, subject, attempt_ids FROM istqb_reports WHERE kind = 'explanation' ORDER BY id`,
    )
    const byKey = new Map<string, number>()
    for (const r of reports) if ((JSON.parse(r.attempt_ids) as string[]).includes(a.id)) byKey.set(r.subject, r.id)
    const checks = new Map<number, { chosen: string; correct: boolean }>()
    for (const c of this.k.db.all<{ item_index: number; chosen: string; correct: number }>(
      'SELECT item_index, chosen, correct FROM istqb_check_answers WHERE attempt_id = ? ORDER BY seq',
      [a.id],
    ))
      checks.set(c.item_index, { chosen: c.chosen, correct: !!c.correct })
    return { byKey, checks }
  }

  // Danh sách báo cáo đã lưu
  reports(filter: { kind?: ReportKind } = {}): ReportListItem[] {
    return this.k.db
      .all<ReportRow>(
        `SELECT * FROM istqb_reports ${filter.kind ? 'WHERE kind = ?' : ''} ORDER BY id DESC LIMIT 200`,
        filter.kind ? [filter.kind] : [],
      )
      .map((r) => ({
        id: r.id,
        kind: r.kind,
        subject: r.subject,
        version: r.version,
        createdAt: r.created_at,
        provider: r.provider,
        model: r.model,
        summary: String(
          parse<{ summaryVi?: string; conceptVi?: string }>(r.data, {}).summaryVi ??
            parse<{ conceptVi?: string }>(r.data, {}).conceptVi ??
            '',
        ).slice(0, 200),
      }))
  }

  // Một báo cáo đã lưu kèm dấu vết kiểm toán
  reportGet(id: number): ReportView {
    const r = this.k.db.get<ReportRow>('SELECT * FROM istqb_reports WHERE id = ?', [id])
    if (!r) throw new UserError('not_found', 'Không tìm thấy báo cáo này.')
    if (r.kind === 'explanation') this.guardReview()
    return {
      id: r.id,
      kind: r.kind,
      subject: r.subject,
      version: r.version,
      attemptIds: parse<string[]>(r.attempt_ids, []),
      questionIds: parse<string[]>(r.question_ids, []),
      syllabusVersion: r.syllabus_version,
      scoringVersion: r.scoring_version,
      criteriaVersion: r.criteria_version,
      provider: r.provider,
      model: r.model,
      promptId: r.prompt_id,
      promptVersion: r.prompt_version,
      createdAt: r.created_at,
      evidence: parse<unknown>(r.evidence, null),
      data: parse<AssessmentReport>(r.data, {} as AssessmentReport),
    }
  }

  // Rà soát chất lượng (§9): reviewer trả lời không thấy đáp án, lệch thì gắn cờ
  private async review(
    q: Question,
    pool: Question[],
  ): Promise<{ review: QualityReview; status: QuestionStatus; note: string; difficulty: Question['difficulty'] }> {
    const res = await this.k.ai.run(istqbReviewPrompt, {
      stem: q.stem,
      options: q.options,
      select: q.select,
      lo: loInfo(q.lo),
      syllabusRef: q.syllabusRef,
    })
    const conflict = q.answer.length > 0 && !sameSet(res.data.independentAnswer, q.answer)
    const dup = this.duplicateOf(
      q.stem,
      q.options,
      pool.filter((p) => p.id !== q.id),
    )
    const stages = [
      ...res.data.stages,
      {
        stage: 'answer_key',
        ok: q.answer.length > 0 && !conflict,
        note: !q.answer.length
          ? `Chưa có đáp án; AI tự giải: ${res.data.independentAnswer.join(', ')}.`
          : conflict
            ? `AI tự giải ra ${res.data.independentAnswer.join(', ')}, khác đáp án ${q.answer.join(', ')}.`
            : '',
      },
      {
        stage: 'duplicate_check',
        ok: !dup,
        note: dup
          ? `Giống câu ${dup.id} đã có trong ngân hàng (độ giống ≥ 75%).`
          : 'Không trùng câu nào đang dùng trong ngân hàng.',
      },
      {
        stage: 'difficulty',
        ok: true,
        note: `${DIFFICULTY_VI[res.data.difficulty]}: ${res.data.difficultyReasonVi}`,
      },
    ]
    const failed = stages.filter((s) => !s.ok)
    const status: QuestionStatus = conflict ? 'flagged' : failed.length ? 'needs_review' : 'approved'
    const review: QualityReview = {
      at: this.k.now().toISOString(),
      stages,
      independentAnswer: res.data.independentAnswer,
      conflict,
      provider: res.provider,
      model: res.model,
      promptVersion: istqbReviewPrompt.version,
      difficulty: { level: res.data.difficulty, reason: res.data.difficultyReasonVi },
      approvedBy: status === 'approved' ? 'ai' : null,
      humanReviewed: false,
    }
    const note = conflict
      ? `Đáp án cần kiểm tra: AI tự giải ra ${res.data.independentAnswer.join(', ')}, khác đáp án ${q.answer.join(', ')}. Đáp án gốc được giữ nguyên.`
      : failed
          .map((s) => `${QUALITY_STAGE_VI[s.stage] ?? s.stage}: ${s.note}`)
          .join(' | ')
          .slice(0, 500)
    return { review, status, note, difficulty: res.data.difficulty }
  }

  // AI viết giải thích tiếng Việt và thẻ hiểu lầm cho các lựa chọn sai của câu đã có đáp án
  private async annotate(q: Question): Promise<QuestionExplanation> {
    const res = await this.k.ai.run(istqbAnnotatePrompt, {
      stem: q.stem,
      options: q.options,
      answer: q.answer,
      lo: loInfo(q.lo),
      syllabusRef: q.syllabusRef,
    })
    const wrong = new Set(q.options.filter((o) => !q.answer.includes(o.key)).map((o) => o.key))
    return {
      conceptVi: res.data.conceptVi,
      explanationVi: res.data.explanationVi,
      optionsVi: res.data.optionsVi,
      misconceptions: Object.fromEntries(Object.entries(res.data.misconceptions).filter(([k]) => wrong.has(k))),
      exampleVi: res.data.exampleVi,
      writtenBy: `Giải thích do AI viết (${res.provider}/${res.model}), chưa có người kiểm`,
    }
  }

  // Chạy lại rà soát một phiên bản câu hỏi (sự kiện review mới)
  async reviewQuestion(input: { id: string; version: number }): Promise<BankQuestionView> {
    if (this.keysHidden())
      throw new UserError(
        'exam_running',
        'Đang có bài thi dở – đáp án tạm ẩn. Hãy nộp hoặc hủy bài đó trước khi kiểm tra lại câu hỏi.',
      )
    const q = this.findVersion(input.id, input.version)
    if (!q) throw new UserError('not_found', 'Không tìm thấy câu hỏi này.')
    const r = await this.review(q, this.activeQuestions())
    // Rà soát không bao giờ duyệt câu người học đã từ chối
    const status: QuestionStatus =
      q.status === 'rejected' ? 'rejected' : q.status === 'flagged' && r.status === 'approved' ? 'flagged' : r.status
    // Rà soát AI mới không hủy xác nhận của người học cho cùng đáp án
    if (status === 'approved' && (q.humanReviewed || q.review?.humanReviewed))
      r.review = { ...r.review, approvedBy: 'human', humanReviewed: true }
    this.addEvent(q.id, q.version, status, 'ai-review', r.note, r.review)
    const latest = Math.max(
      ...this.allVersions()
        .filter((x) => x.id === q.id)
        .map((x) => x.version),
    )
    if (
      q.source === 'bundled' ||
      q.version !== latest ||
      !q.answer.length ||
      q.explanation ||
      r.review.conflict ||
      status === 'rejected'
    )
      return this.bankView(this.findVersion(q.id, q.version)!)
    let explanation: QuestionExplanation
    try {
      explanation = await this.annotate(q)
    } catch (err) {
      this.k.log.warn(`istqb review: explanation not written (${String(err).slice(0, 200)})`)
      return this.bankView(this.findVersion(q.id, q.version)!)
    }
    const next: Question = {
      ...stripLocal(q),
      version: q.version + 1,
      difficulty: r.difficulty,
      explanation,
      status,
      review: r.review,
      createdAt: this.k.now().toISOString(),
    }
    this.insertQuestion(next)
    this.addEvent(
      next.id,
      next.version,
      status,
      'ai-review',
      [r.note, 'Phiên bản mới: thêm giải thích do AI viết; đáp án giữ nguyên.'].filter(Boolean).join(' '),
      r.review,
    )
    return this.bankView(this.findVersion(next.id, next.version)!)
  }

  // Câu trong ngân hàng trùng với đề và lựa chọn đã cho, hoặc null
  private duplicateOf(stem: string, options: { text: string }[], pool: Question[]): Question | null {
    const text = `${stem} ${options.map((o) => o.text).join(' ')}`
    return pool.find((p) => similarity(text, `${p.stem} ${p.options.map((o) => o.text).join(' ')}`) >= 0.75) ?? null
  }

  // Nhập câu từ ảnh chụp hoặc văn bản dán; đáp án in sẵn được giữ, AI không tự bịa
  // Nhập các gói đề mẫu đặt trong thư mục dữ liệu (lúc khởi động); câu đã có thì bỏ qua
  importPacks(): { added: number; skipped: number; failed: string[] } {
    let added = 0
    let skipped = 0
    const failed: string[] = []
    for (const { file, pack, error } of pendingPacks(this.k.paths.userData)) {
      if (!pack) {
        failed.push(`${file}: ${error}`)
        markPack(file, false)
        continue
      }
      try {
        const qs = packQuestions(pack, this.k.now().toISOString(), SYL_VERSION)
        const have = new Set(this.allVersions().map((q) => q.id))
        this.k.db.transaction(() => {
          for (const q of qs) {
            if (have.has(q.id)) skipped++
            else {
              this.insertQuestion(q)
              added++
            }
          }
        })
        markPack(file, true)
      } catch (e) {
        failed.push(`${file}: ${String(e).slice(0, 200)}`)
        markPack(file, false)
      }
    }
    if (added || failed.length)
      this.k.log.info(`istqb: packs added ${added}, skipped ${skipped}, failed ${failed.length} ${failed.join('; ')}`)
    return { added, skipped, failed }
  }

  async importQuestions(input: {
    text?: string
    image?: { base64: string; mimeType: string }
    sample?: { set: string; firstNumber?: number }
  }): Promise<ImportResult> {
    if (!input.text?.trim() && !input.image) throw new UserError('empty', 'Hãy chọn ảnh hoặc dán nội dung câu hỏi.')
    const res = await this.k.ai.run(istqbExtractPrompt, {
      text: input.text?.trim() || null,
      image: input.image
        ? { data: new Uint8Array(Buffer.from(input.image.base64, 'base64')), mimeType: input.image.mimeType }
        : null,
      los: SYLLABUS.los.map((l) => ({ id: l.id, k: l.k, text: l.text })),
    })
    const existing: Question[] = this.activeQuestions()
    const added: BankQuestionView[] = []
    const skipped: string[] = []
    const now = this.k.now().toISOString()
    let n = 0
    for (const x of res.data.questions) {
      n++
      if (!x.readable) {
        skipped.push(`Câu ${x.number ?? n}: ảnh/chữ bị cắt hoặc khó đọc – không nhập để tránh sai nội dung.`)
        continue
      }
      const dup = this.duplicateOf(x.stem, x.options, existing)
      if (dup) {
        skipped.push(`Câu ${x.number ?? n}: trùng với câu ${dup.id} đã có.`)
        continue
      }
      const number = Number(x.number ?? '') || (input.sample?.firstNumber ? input.sample.firstNumber + n - 1 : n)
      const sampleLo = input.sample
        ? SYLLABUS.sampleExamLos[input.sample.set]?.find((s) => s.number === number)?.lo
        : undefined
      const unknownLo = !sampleLo && !LO_BY_ID.has(x.lo)
      const lo = sampleLo ?? (unknownLo ? nearestLo(x.lo) : x.lo)
      const loNote = unknownLo
        ? `LO do AI phân loại (${x.lo}) không có trong syllabus CTFL v${SYL_VERSION} – tạm xếp vào ${lo}, cần kiểm tra trước khi dùng.`
        : ''
      const info = LO_BY_ID.get(lo)!
      const official = !!input.sample
      const draft: Question = {
        id: `${official ? `sample-${input.sample!.set}-${number}` : 'img'}-${crypto.randomUUID().slice(0, 8)}`,
        version: 1,
        source: official ? 'sample-import' : 'image-import',
        official,
        originLabel: official
          ? `ISTQB CTFL v4.0 Sample Exam ${input.sample!.set} – câu ${number} (© ISTQB®, nhập từ tài liệu trên máy này)`
          : `Nhập từ ${input.image ? 'ảnh chụp' : 'văn bản'} của bạn (${now.slice(0, 10)})`,
        provenance: {
          ...(official ? { sampleSet: input.sample!.set, number } : {}),
          extractedBy: `${res.provider}/${res.model}`,
          ...(unknownLo ? { aiLo: x.lo } : {}),
        },
        private: true,
        syllabusVersion: SYL_VERSION,
        lo,
        chapter: info.chapter,
        k: info.k,
        select: x.select,
        difficulty: 'medium',
        stem: x.stem,
        options: x.options,
        answer: x.sourceAnswer ? [...x.sourceAnswer].sort() : [],
        answerBy: x.sourceAnswer ? 'source' : undefined,
        syllabusRef: info.section,
        explanation: null,
        status: 'needs_review',
        review: null,
        createdAt: now,
      }
      let status: QuestionStatus = 'needs_review'
      let note = ''
      // Nguồn không in đáp án: AI tự giải, sau đó lượt rà soát giải lại độc lập để đối chiếu
      if (!draft.answer.length) {
        try {
          const solved = await this.k.ai.run(istqbSolvePrompt, {
            stem: draft.stem,
            options: draft.options,
            select: draft.select,
            lo: loInfo(draft.lo),
            syllabusRef: draft.syllabusRef,
          })
          draft.answer = [...solved.data.answer].sort()
          draft.answerBy = 'ai'
          draft.provenance = {
            ...draft.provenance,
            answeredBy: `${solved.provider}/${solved.model}`,
            answerConfidence: solved.data.confidence,
          }
          note = `Nguồn không có đáp án – AI (${solved.provider}/${solved.model}) giải ra ${draft.answer.join(', ')}${solved.data.confidence === 'low' ? ', độ tin cậy thấp' : ''}. Bạn có thể phản biện nếu thấy sai.`
        } catch (err) {
          note = `Nguồn không có đáp án và AI chưa giải được (${String(err).slice(0, 120)}) – hãy chọn đáp án đúng trước khi duyệt.`
        }
      }
      let review: QualityReview | null = null
      let difficulty = draft.difficulty
      let explanation: QuestionExplanation | null = null
      try {
        const r = await this.review(draft, existing)
        difficulty = r.difficulty
        status = draft.answer.length ? r.status : 'needs_review'
        const lowConfidence = draft.answerBy === 'ai' && draft.provenance.answerConfidence === 'low'
        if (lowConfidence && status === 'approved') status = 'needs_review'
        if (draft.answerBy === 'ai' && r.review.conflict)
          note = `Nguồn không có đáp án – hai lượt AI giải độc lập cho hai đáp án khác nhau (${draft.answer.join(', ')} và ${r.review.independentAnswer?.join(', ') ?? '?'}). Hãy chọn đáp án đúng, hoặc phản biện để AI xét lại.`
        else note = [note, r.note].filter(Boolean).join(' ')
        const extraction = {
          stage: 'content_extraction',
          ok: true,
          note: `Chép nguyên văn bởi ${res.provider}/${res.model}; nội dung đọc rõ.`,
        }
        const classification = {
          stage: 'lo_classification',
          ok: !unknownLo,
          note: unknownLo ? loNote : sampleLo ? 'Theo bảng LO chính thức của đề mẫu.' : `AI xếp vào ${lo}.`,
        }
        review = {
          ...r.review,
          stages: [extraction, classification, ...r.review.stages],
          approvedBy: status === 'approved' ? 'ai' : null,
        }
        // Đáp án nguồn luôn được giải thích (kể cả khi AI rà soát không đồng ý, câu vẫn bị gắn cờ);
        // đáp án AI giải chỉ được giải thích khi lượt rà soát độc lập cho cùng kết quả
        if (draft.answer.length && (draft.answerBy === 'source' || !r.review.conflict))
          explanation = await this.annotate(draft)
      } catch (err) {
        note = [note, `Chưa kiểm tra chất lượng xong (AI lỗi: ${String(err).slice(0, 120)}).`].filter(Boolean).join(' ')
      }
      if (unknownLo) {
        if (status === 'approved') status = 'needs_review'
        if (review) review = { ...review, approvedBy: null }
        note = [loNote, note].filter(Boolean).join(' ')
      }
      const q: Question = { ...draft, difficulty, explanation }
      this.insertQuestion(q)
      existing.push(q)
      this.addEvent(q.id, q.version, status, 'import', note, review)
      added.push(this.bankView(this.findVersion(q.id, q.version)!))
    }
    return { added, skipped }
  }

  // Bảo đảm mỗi LO trọng tâm đủ câu chưa làm cho chẩn đoán trung thực
  // offline (PLAN 2.6): không gọi AI; thiếu câu thì ghi "Còn N câu mới; cần mạng để tạo thêm."
  async prepareDiagnostic(input: { focusLos: string[]; offline?: boolean }): Promise<DiagnosticPrep> {
    const done = this.submitted()
    const focusLos = (input.focusLos.length ? input.focusLos : this.weakLos(done))
      .filter((lo) => LO_BY_ID.has(lo))
      .slice(0, 8)
    if (!focusLos.length)
      throw new UserError('no_focus', 'Chưa có Learning Objective yếu nào để chẩn đoán – hãy làm một đề trước.')
    const perLo = diagnosticPerLo(focusLos.length)
    const unseenCount = (lo: string) => {
      const exposure = this.exposure(done)
      return this.questions().filter(
        (q) => q.status === 'approved' && !q.official && q.lo === lo && !(exposure.get(q.id) ?? 0),
      ).length
    }
    const mastery = masteryByLo(done, SYLLABUS.los)
    const notes: string[] = []
    let generated = 0
    let calls = 0
    if (input.offline) {
      const counts = focusLos.map((lo) => unseenCount(lo))
      const usable = counts.reduce((sum, n) => sum + Math.min(n, perLo), 0)
      if (counts.some((n) => n < perLo)) notes.push(`Còn ${usable} câu mới; cần mạng để tạo thêm.`)
      return { focusLos, unseen: focusLos.map((lo, i) => ({ lo, count: counts[i]! })), generated: 0, notes }
    }
    for (const lo of focusLos) {
      const have = unseenCount(lo)
      if (have >= perLo) continue
      // Gọi AI chậm: mỗi lần chẩn đoán bổ sung tối đa ba LO
      if (calls >= 3) {
        notes.push(`${lo}: còn ${have} câu mới, sẽ tạo thêm ở lần chẩn đoán sau.`)
        continue
      }
      calls++
      const m = mastery.find((x) => x.lo === lo)
      const misconceptions = (Object.entries(m?.misconceptions ?? {}) as [Misconception, number][])
        .sort((a, b) => b[1] - a[1])
        .map(([tag]) => tag)
      const wrongStems = done
        .flatMap((a) => a.items)
        .filter((i) => i.lo === lo && !isCorrect(i) && !isSkipped(i))
        .map((i) => i.stem)
        .slice(-5)
      try {
        const r = await this.generate({ lo, count: Math.min(3, perLo - have), target: { misconceptions, wrongStems } })
        const ok = r.added.filter((q) => q.status === 'approved').length
        generated += ok
        if (r.added.length > ok)
          notes.push(`${lo}: ${r.added.length - ok} câu AI tạo chưa qua kiểm tra chất lượng nên chưa được dùng.`)
      } catch (err) {
        notes.push(`${lo}: chưa tạo được câu mới (${err instanceof UserError ? err.message : 'AI lỗi'}).`)
      }
    }
    return { focusLos, unseen: focusLos.map((lo) => ({ lo, count: unseenCount(lo) })), generated, notes }
  }

  async generate(input: {
    lo: string
    count: number
    target?: { misconceptions: string[]; wrongStems: string[] }
  }): Promise<ImportResult> {
    const info = LO_BY_ID.get(input.lo)
    if (!info) throw new UserError('not_found', 'Không có Learning Objective này.')
    const all = this.questions()
    // Câu bị từ chối không bao giờ tính là trùng
    const existing: Question[] = all.filter((q) => q.status !== 'rejected')
    const chapter = SYLLABUS.chapters.find((c) => c.n === info.chapter)
    const res = await this.k.ai.run(istqbGeneratePrompt, {
      lo: loInfo(info.id),
      chapterTitle: CHAPTER_TITLE.get(info.chapter) ?? '',
      keywords: chapter?.keywords ?? [],
      count: Math.max(1, Math.min(5, input.count)),
      existing: all
        .filter((q) => q.lo === info.id)
        .map((q) => q.stem)
        .slice(0, 15),
      ...(input.target ? { target: input.target } : {}),
    })
    const now = this.k.now().toISOString()
    const added: BankQuestionView[] = []
    const skipped: string[] = []
    for (const g of res.data.questions) {
      const dup = this.duplicateOf(g.stem, g.options, existing)
      if (dup) {
        skipped.push(`Bỏ một câu trùng với ${dup.id}.`)
        continue
      }
      const draft: Question = {
        id: `gen-${info.id.slice(3)}-${crypto.randomUUID().slice(0, 8)}`,
        version: 1,
        source: 'ai-generated',
        official: false,
        originLabel: `Câu luyện tập do AI tạo (${res.provider}/${res.model}, ${now.slice(0, 10)}) – không phải câu hỏi chính thức của ISTQB`,
        provenance: {
          provider: res.provider,
          model: res.model,
          promptId: istqbGeneratePrompt.id,
          promptVersion: istqbGeneratePrompt.version,
          generatorDifficulty: g.difficulty,
        },
        private: false,
        syllabusVersion: SYL_VERSION,
        lo: info.id,
        chapter: info.chapter,
        k: info.k,
        select: g.answer.length,
        difficulty: g.difficulty,
        stem: g.stem,
        options: g.options,
        answer: [...g.answer].sort(),
        syllabusRef: g.syllabusRef || info.section,
        explanation: {
          conceptVi: g.conceptVi,
          explanationVi: g.explanationVi,
          optionsVi: g.optionsVi,
          misconceptions: g.misconceptions,
          exampleVi: g.exampleVi,
          writtenBy: `Giải thích do AI viết (${res.provider}/${res.model}), chưa có người kiểm`,
        },
        status: 'needs_review',
        review: null,
        createdAt: now,
      }
      let status: QuestionStatus = 'needs_review'
      let note = ''
      let review: QualityReview | null = null
      let difficulty = draft.difficulty
      try {
        // Ước lượng độ khó của reviewer (giai đoạn 9) thắng nhãn của bộ sinh
        ;({ review, status, note, difficulty } = await this.review(draft, existing))
      } catch (err) {
        note = `Chưa kiểm tra chất lượng (AI lỗi: ${String(err).slice(0, 120)}).`
      }
      const q: Question = { ...draft, difficulty }
      this.insertQuestion(q)
      existing.push(q)
      this.addEvent(q.id, q.version, status, 'generate', note, review)
      added.push(this.bankView(this.findVersion(q.id, q.version)!))
    }
    return { added, skipped }
  }
}

// Số câu mỗi LO trọng tâm trong chẩn đoán (khoảng 20 câu, 2–4 câu mỗi LO)
export function diagnosticPerLo(focusCount: number): number {
  return Math.max(2, Math.min(4, Math.floor(20 / Math.max(1, focusCount))))
}

export { QUALITY_STAGES }

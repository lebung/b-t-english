// Mode ISTQB trên điện thoại: đọc bài thi đã đồng bộ, dựng đề và chấm giống hệt desktop (src/modules/istqb/main/service.ts)
// Bài đã nộp được đẩy lên dưới dạng dòng istqb_attempts cùng định dạng, nên desktop thấy như bài làm trên máy
import { type QuestionLang, translatedOnly, VI_EXAM_TITLE } from '@modules/istqb/shared/lang'
import { localDateKey } from '@core/dates'
import { BUNDLED, LO_BY_ID, SYLLABUS } from '@modules/istqb/main/content'
import {
  assembleAdaptive,
  assembleStandard,
  masteryByLo,
  sameSet,
  scoreItems,
  SCORING_VERSION,
  seeded,
  shuffle,
  type BankEntry,
} from '@modules/istqb/shared/analysis'
import type {
  AttemptItem,
  AttemptRecord,
  ExamMode,
  KLevel,
  Question,
  QuestionStatus,
} from '@modules/istqb/shared/types'
import type { PushRow, SyncCache } from './sync'

export const ISTQB_MODULE = 'istqb'
export const SYL_VERSION = SYLLABUS.source.version
export const STANDARD_TEMPLATE = `ctfl-${SYL_VERSION}/tables-${SYLLABUS.exam.tablesVersion}`
// Số giây ân hạn sau giờ làm bài (như desktop)
export const GRACE_SEC = 30
// Tỷ lệ mỗi chương trong đề chuẩn theo blueprint
export const CHAPTER_SHARE: Record<number, number> = {}
for (const g of SYLLABUS.blueprint)
  CHAPTER_SHARE[g.chapter] = (CHAPTER_SHARE[g.chapter] ?? 0) + g.questions / SYLLABUS.exam.questions

export const qkey = (id: string, version: number) => `${id}@${version}`

// Số phút làm bài theo mức K (thêm 25% nếu không phải người bản ngữ)
export const minutesFor = (ks: KLevel[], nonNative: boolean) => {
  const per = SYLLABUS.exam.minutesPerK
  const base = ks.reduce((s, k) => s + (k === 3 ? per.K3 : k === 2 ? per.K2 : per.K1), 0)
  return Math.max(1, Math.ceil(nonNative ? base * 1.25 : base))
}

// Số câu mỗi LO trong bài chẩn đoán
export const diagnosticPerLo = (focusCount: number) =>
  Math.max(2, Math.min(4, Math.floor(20 / Math.max(1, focusCount))))

const parse = <T>(v: unknown, fallback: T): T => {
  if (v && typeof v === 'object') return v as T
  if (typeof v !== 'string') return fallback
  try {
    return JSON.parse(v) as T
  } catch {
    return fallback
  }
}

const isAttempt = (a: unknown): a is AttemptRecord => {
  const x = a as Partial<AttemptRecord> | null
  return !!x && typeof x.id === 'string' && Array.isArray(x.items) && typeof x.status === 'string' && !!x.config
}

// Mọi bài thi đã đồng bộ (desktop và điện thoại), theo thời điểm bắt đầu
export function attemptsFromCache(cache: SyncCache | null): AttemptRecord[] {
  const out: AttemptRecord[] = []
  for (const r of Object.values(cache?.rows.istqb_attempts ?? {})) {
    if (r.deleted) continue
    const a = parse<unknown>(r.data.data, null)
    if (isAttempt(a)) out.push(a)
  }
  return out.sort((a, b) => a.startedAt.localeCompare(b.startedAt) || a.id.localeCompare(b.id))
}

// Bài đã nộp, theo thời điểm nộp
export const submittedOf = (attempts: AttemptRecord[]) =>
  attempts
    .filter((a) => a.status === 'submitted')
    .sort((a, b) => (a.submittedAt ?? '').localeCompare(b.submittedAt ?? ''))

// Số lần mỗi câu đã được làm trong các bài đã nộp
export function exposureOf(attempts: AttemptRecord[]): Map<string, number> {
  const m = new Map<string, number>()
  for (const a of attempts)
    if (a.status === 'submitted') for (const it of a.items) m.set(it.qid, (m.get(it.qid) ?? 0) + 1)
  return m
}

interface EventRow {
  qid: string
  qversion: number
  status: QuestionStatus
  created_at: string
}

// Câu nhập riêng (ảnh, văn bản, đề mẫu): nội dung chỉ lưu trên máy đã nhập
export const PRIVATE_SOURCES = ['image-import', 'sample-import']
export const HIDDEN_TEXT = 'Nội dung câu này chỉ lưu trên máy đã nhập nó.'
const privateItem = (it: Pick<AttemptItem, 'official' | 'source'>) => it.official || PRIVATE_SOURCES.includes(it.source)

// Bản bài thi đẩy lên tài khoản: che đề và phương án của câu nhập riêng (như desktop redactAttempt)
export function redactAttempt(a: AttemptRecord): AttemptRecord {
  if (!a.items.some(privateItem)) return a
  return {
    ...a,
    items: a.items.map((it) =>
      privateItem(it)
        ? ({
            ...it,
            stem: HIDDEN_TEXT,
            options: it.options.map((o) => ({ key: o.key, text: '…' })),
            misconceptions: {},
            explanation: null,
            hidden: true,
          } as AttemptItem)
        : it,
    ),
  }
}

// Ngân hàng câu hỏi: câu đóng gói + câu đã đồng bộ (cả đề mẫu chính thức đã nhập) + câu nhập riêng trên máy,
// trạng thái theo sự kiện mới nhất, bản mới nhất mỗi câu
export function questionsFromCache(
  cache: SyncCache | null,
  local: { questions: Question[]; events: EventRow[] } = { questions: [], events: [] },
): Question[] {
  const synced: Question[] = []
  for (const r of Object.values(cache?.rows.istqb_questions ?? {})) {
    if (r.deleted) continue
    const q = parse<Question | null>(r.data.data, null)
    if (q && typeof q.id === 'string' && Array.isArray(q.options)) synced.push(q)
  }
  const events = [
    ...Object.values(cache?.rows.istqb_question_events ?? {})
      .filter((r) => !r.deleted)
      .map((r) => r.data as unknown as EventRow),
    ...local.events,
  ]
    .filter((e) => typeof e.qid === 'string' && typeof e.status === 'string')
    .sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)))
  const status = new Map<string, QuestionStatus>()
  for (const e of events) status.set(qkey(e.qid, Number(e.qversion)), e.status)
  const latest = new Map<string, Question>()
  for (const q of [...BUNDLED, ...synced, ...local.questions]) {
    const v = { ...q, status: status.get(qkey(q.id, q.version)) ?? q.status }
    const cur = latest.get(q.id)
    if (!cur || v.version > cur.version) latest.set(q.id, v)
  }
  return [...latest.values()]
}

// LO yếu nhất để chẩn đoán (như desktop)
export function weakLos(done: AttemptRecord[]): string[] {
  return masteryByLo(done, SYLLABUS.los)
    .filter(
      (m) => m.answered > 0 && (m.recurringError || m.band === 'critical' || m.band === 'weak' || m.band === 'basic'),
    )
    .sort((a, b) => a.pct - b.pct || b.answered - a.answered)
    .slice(0, 5)
    .map((m) => m.lo)
}

export type StartMode = Extract<ExamMode, 'standard' | 'adaptive' | 'diagnostic' | 'sample'>

export interface StartInput {
  mode: StartMode
  nonNative: boolean
  size?: number
  attempts: AttemptRecord[]
  questions: Question[]
  now: Date
  uuid: () => string
  rng?: () => number
  /** Luyện có xem đáp án ngay sau từng câu (chỉ luyện thích ứng và chẩn đoán). */
  instant?: boolean
  /** Ngôn ngữ hiển thị đề lúc làm (chỉ lưu trên máy, không ảnh hưởng chấm điểm) */
  lang?: QuestionLang
  /** LO cần dồn vào (luyện thích ứng từ trang bài học). */
  focusLos?: string[]
  /** Đề thi thử tiếng Việt: chỉ hiện tiếng Việt, 60 phút (chỉ đề chuẩn) */
  examLang?: 'vi'
  /** Bộ đề mẫu chính thức (chế độ sample) */
  sampleSet?: string
}

export class StartError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message)
  }
}

// Mã đề: 16 ký tự đầu SHA-256 của danh sách id@version (như desktop)
export async function examIdOf(items: Pick<AttemptItem, 'qid' | 'qversion'>[]): Promise<string> {
  const bytes = new TextEncoder().encode(items.map((i) => qkey(i.qid, i.qversion)).join(','))
  const hash = await crypto.subtle.digest('SHA-256', bytes)
  return [...new Uint8Array(hash)]
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
    .slice(0, 16)
}

// Bài thi đang làm trên điện thoại có thêm cờ luyện xem đáp án ngay (không lưu vào bài đã nộp)
export type LocalAttempt = AttemptRecord & { instant?: boolean; resumedAt?: string; lang?: QuestionLang }

// Dựng đề theo chế độ, giống desktop IstqbService.start
export async function startAttempt(input: StartInput): Promise<LocalAttempt> {
  const done = submittedOf(input.attempts)
  const exposure = exposureOf(done)
  const practice: BankEntry[] = input.questions
    .filter((q) => q.status === 'approved' && !q.official)
    .map((q) => ({ q, exposure: exposure.get(q.id) ?? 0 }))
  const rng = seeded(Math.floor((input.rng ?? Math.random)() * 2 ** 31))
  // Ngôn ngữ thi chọn trước (đề mẫu chính thức luôn là bản gốc); thi tiếng Việt không cộng thêm giờ
  // Đề mẫu chính thức theo ngôn ngữ của bản đã nhập (bản tiếng Việt: 60 phút, không cộng giờ)
  const sampleQs =
    input.mode === 'sample'
      ? input.questions
          .filter(
            (q) =>
              q.official &&
              q.status === 'approved' &&
              (q.provenance as { sampleSet?: string }).sampleSet === input.sampleSet,
          )
          .sort(
            (a, b) =>
              Number((a.provenance as { number?: number }).number ?? 0) -
              Number((b.provenance as { number?: number }).number ?? 0),
          )
      : []
  const sampleVi = sampleQs.length > 0 && sampleQs.every((q) => (q.provenance as { lang?: string }).lang === 'vi')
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
      if (res.missing.length) throw new StartError('bank_incomplete', 'Ngân hàng câu hỏi chưa đủ để ghép đề chuẩn.')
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
      focusLos = (input.focusLos ?? []).filter((lo) => LO_BY_ID.has(lo))
      picked = assembleAdaptive(masteryByLo(done, SYLLABUS.los), practice, size, rng, focusLos, {
        now: input.now,
        chapterShare: CHAPTER_SHARE,
      })
      title = `Bài luyện thích ứng (${picked.length} câu, ưu tiên điểm yếu – không phải đề thi thử)`
      template = 'adaptive-1'
      minutes = minutesFor(
        picked.map((q) => q.k),
        nonNative,
      )
      passScore = Math.ceil(picked.length * 0.65)
      break
    }
    case 'diagnostic': {
      // LO chọn sẵn (từ trang kết quả, bài học, dashboard) hoặc các LO yếu nhất
      focusLos = (input.focusLos?.length ? input.focusLos : weakLos(done)).filter((lo) => LO_BY_ID.has(lo)).slice(0, 8)
      if (!focusLos.length)
        throw new StartError('no_focus', 'Chưa có Learning Objective yếu nào để chẩn đoán – hãy làm một đề trước.')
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
        throw new StartError(
          'no_unseen',
          'Không đủ câu hỏi mới (chưa từng làm) cho các LO này, và AI chưa tạo được câu mới qua kiểm tra chất lượng. Thử lại sau hoặc tạo câu trong mục Ngân hàng câu hỏi.',
        )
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
      if (!sampleQs.length) throw new StartError('no_sample', 'Chưa có câu nào của đề mẫu này trên tài khoản.')
      picked = sampleQs
      title = `Đề mẫu chính thức ISTQB ${input.sampleSet}${sampleVi ? ' tiếng Việt' : ''} (${picked.length} câu)`
      template = `sample-${input.sampleSet}`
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
  }
  if (!picked.length) throw new StartError('empty', 'Không có câu hỏi phù hợp.')
  const now = input.now.toISOString()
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
  return {
    id: input.uuid(),
    userId: 'local',
    mode: input.mode,
    examId: await examIdOf(items),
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
    instant: (input.mode === 'adaptive' || input.mode === 'diagnostic') && !!input.instant,
    lang: examLang ?? input.lang ?? 'vi',
  }
}

// Đồng hồ bài: không vượt thời gian thực từ lúc bắt đầu (cộng chút dung sai)
export function clampElapsed(a: AttemptRecord, elapsedSec: number, now: Date) {
  const wall = (now.getTime() - new Date(a.startedAt).getTime()) / 1000
  return Math.max(0, Math.round(Math.min(elapsedSec, wall + 5)))
}

export const timeUp = (a: AttemptRecord, elapsedSec: number) => elapsedSec > a.config.minutes * 60 + GRACE_SEC

// Lưu một câu trả lời: đếm số lần đổi, giữ đáp án đầu (như desktop IstqbService.answer)
export function answerItem(
  a: LocalAttempt,
  input: { index: number; given: string[]; marked: boolean; timeSec: number; elapsedSec: number; now: Date },
): LocalAttempt {
  const items = a.items.slice()
  const old = items[input.index]
  if (!old || a.status !== 'in_progress') return a
  const it: AttemptItem = { ...old }
  const elapsed = clampElapsed(a, input.elapsedSec, input.now)
  const given = [...new Set(input.given)].filter((g) => it.options.some((o) => o.key === g)).sort()
  if (given.length > it.select) return a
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
  items[input.index] = it
  return { ...a, items, durationSec: Math.max(a.durationSec, elapsed) }
}

const row = (tbl: string, row_key: string, data: Record<string, unknown>, at: string): PushRow => ({
  tbl,
  row_key,
  data,
  deleted: false,
  client_updated_at: at,
})

// Nộp bài: chấm điểm, khoá bài và tạo các dòng đồng bộ (bài thi, tóm tắt, nhật ký hoạt động)
export function submitAttempt(
  a: LocalAttempt,
  elapsedSec: number,
  now: Date,
  uuid: () => string,
): { record: AttemptRecord; rows: PushRow[] } {
  const { instant: _instant, resumedAt: _resumed, lang: _lang, ...base } = a
  const { score, max } = scoreItems(base.items)
  const submittedAt = now.toISOString()
  const record: AttemptRecord = {
    ...base,
    status: 'submitted',
    submittedAt,
    durationSec: Math.min(
      Math.max(base.durationSec, clampElapsed(base, elapsedSec, now)),
      base.config.minutes * 60 + GRACE_SEC,
    ),
    score,
    maxScore: max,
    passed: score >= base.config.passScore,
  }
  const minutes = Math.max(1, Math.min(180, Math.round(record.durationSec / 60)))
  const ratio = max ? score / max : 0
  return {
    record,
    rows: [
      row(
        'istqb_attempts',
        record.id,
        {
          id: record.id,
          mode: record.mode,
          status: 'submitted',
          started_at: record.startedAt,
          submitted_at: submittedAt,
          syllabus_version: record.syllabusVersion,
          template_version: record.templateVersion,
          scoring_version: record.scoringVersion,
          score,
          max_score: max,
          passed: record.passed ? 1 : 0,
          data: JSON.stringify(record),
        },
        submittedAt,
      ),
      row(
        'lesson_attempts',
        `web:${uuid()}`,
        {
          module: ISTQB_MODULE,
          content_ref: `attempt:${record.id}`,
          title: record.config.title.slice(0, 200),
          score: ratio,
          duration_sec: record.durationSec,
          details: JSON.stringify({
            mode: record.mode,
            score,
            max,
            passed: record.passed,
            syllabus: record.syllabusVersion,
          }),
          created_at: submittedAt,
        },
        submittedAt,
      ),
      row(
        'activity_log',
        `web:${uuid()}`,
        {
          module: ISTQB_MODULE,
          action: 'istqb_exam',
          title: record.config.title.slice(0, 200),
          ref: record.id,
          skill: null,
          minutes,
          xp: 0,
          date: localDateKey(now),
          created_at: submittedAt,
          score: ratio,
          source: 'web',
        },
        submittedAt,
      ),
    ],
  }
}

// Chuỗi thời gian mm:ss hoặc h:mm:ss
export function clock(sec: number): string {
  const s = Math.max(0, Math.floor(sec))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const pad = (n: number) => String(n).padStart(2, '0')
  return h ? `${h}:${pad(m)}:${pad(s % 60)}` : `${pad(m)}:${pad(s % 60)}`
}

export const MODE_VI: Record<ExamMode, string> = {
  standard: 'Đề chuẩn',
  adaptive: 'Luyện thích ứng',
  diagnostic: 'Chẩn đoán',
  sample: 'Đề mẫu chính thức',
}
// Tên loại bài, tách đề thi tiếng Việt khỏi đề chuẩn
export const modeLabel = (a: { mode: string; examLang?: string; config?: { examLang?: string } }) =>
  a.mode === 'standard' && (a.examLang ?? a.config?.examLang) === 'vi'
    ? 'Đề tiếng Việt'
    : (MODE_VI[a.mode as ExamMode] ?? a.mode)

// Người học báo một câu dịch chưa ổn: ghi một dòng đồng bộ để người duyệt nội dung xem lại
// (lọc sync_rows theo tbl = 'istqb_translation_reports'). Bản máy tính bỏ qua bảng này.
export const TRANSLATION_REPORTS = 'istqb_translation_reports'
export const TRANSLATION_ISSUES = [
  { value: 'meaning', label: 'Sai hoặc lệch nghĩa' },
  { value: 'hint', label: 'Lộ hoặc gợi ý đáp án' },
  { value: 'unclear', label: 'Khó hiểu, đọc gượng' },
  { value: 'term', label: 'Dịch sai thuật ngữ' },
] as const
export type TranslationIssue = (typeof TRANSLATION_ISSUES)[number]['value']

export function translationReportRow(
  input: { qid: string; hash: string; issue: TranslationIssue; note: string },
  now: Date,
  uuid: () => string,
): PushRow {
  const at = now.toISOString()
  return {
    tbl: TRANSLATION_REPORTS,
    row_key: `web:${uuid()}`,
    data: {
      qid: input.qid,
      hash: input.hash,
      issue: input.issue,
      note: input.note.trim().slice(0, 500),
      created_at: at,
    },
    deleted: false,
    client_updated_at: at,
  }
}

// Ngân hàng câu hỏi ISTQB trên điện thoại, cùng quy tắc với desktop IstqbService:
// phiên bản câu bất biến (sửa đáp án = phiên bản mới, khoá id#version), trạng thái theo sự kiện chỉ thêm,
// rà soát chất lượng 10 bước + đáp án + trùng lặp + độ khó, câu nhập riêng chỉ lưu trên máy
import { CHAPTER_TITLE, BUNDLED, LO_BY_ID, SYLLABUS } from '@modules/istqb/main/content'
import { isCorrect, isSkipped, masteryByLo, sameSet, similarity } from '@modules/istqb/shared/analysis'
import {
  DIFFICULTY_VI,
  QUALITY_STAGE_VI,
  type AnswerBy,
  type AttemptRecord,
  type Misconception,
  type QualityReview,
  type Question,
  type QuestionExplanation,
  type QuestionStatus,
} from '@modules/istqb/shared/types'
import { jsonCol } from '../progress'
import type { PushRow, SyncCache } from '../sync'
import {
  AnnotationSchema,
  DisputeTaskSchema,
  ExtractTaskSchema,
  GenerateTaskSchema,
  ReviewTaskSchema,
  SolveTaskSchema,
  type AnnotationOut,
  type ReviewOut,
} from './schemas'
import { questionThread, tutorRow, type ReviewedQuestion } from './tutor'
import { emptyWrites, mergeWrites, PracticeError, type Ask, type Clock, type EventRow, type Writes } from './types'

export const QUESTIONS_TABLE = 'istqb_questions'
export const EVENTS_TABLE = 'istqb_question_events'
export const SYL_VERSION = SYLLABUS.source.version

const qkey = (id: string, version: number) => `${id}@${version}`

export const STATUS_VI: Record<QuestionStatus, string> = {
  needs_review: 'Chờ duyệt',
  flagged: 'Gắn cờ',
  approved: 'Đã duyệt',
  rejected: 'Đã loại',
}
export const SOURCE_VI: Record<string, string> = {
  bundled: 'Câu B&T',
  'ai-generated': 'AI tạo',
  'image-import': 'Nhập từ ảnh/văn bản',
  'sample-import': 'Đề mẫu chính thức',
  manual: 'Tự nhập',
}
export const VERDICT_VI = {
  keep: 'AI giữ đáp án hiện tại.',
  change: 'AI đồng ý với bạn.',
  unclear: 'AI cho rằng câu này mơ hồ – cả hai cách hiểu đều có lý.',
} as const

/** Câu nhập riêng (ảnh, văn bản, đề mẫu): chỉ lưu trên máy đã nhập, như desktop. */
export const isPrivateQuestion = (q: Pick<Question, 'private' | 'source' | 'id'>) =>
  q.private || q.source === 'image-import' || q.source === 'sample-import' || /^(img|sample)-/.test(q.id)

/** Phần chỉ lưu trên máy (theo tài khoản). */
export interface LocalBank {
  questions: Question[]
  events: EventRow[]
}

// Một phiên bản câu kèm phần suy từ sự kiện (ghi chú mới nhất, người học đã duyệt chưa)
export type Versioned = Question & { note: string; humanReviewed: boolean }

const parseQ = (v: unknown): Question | null => {
  const q = jsonCol<Question | null>(v, null)
  return q && typeof q.id === 'string' && Array.isArray(q.options) && typeof q.version === 'number' ? q : null
}

// Câu desktop/điện thoại tạo đã đồng bộ (mọi phiên bản)
export function syncedQuestions(cache: SyncCache | null): Question[] {
  const out: Question[] = []
  for (const r of Object.values(cache?.rows[QUESTIONS_TABLE] ?? {})) {
    if (r.deleted) continue
    const q = parseQ(r.data.data)
    if (q && !isPrivateQuestion(q) && !q.official) out.push(q)
  }
  return out
}

// Sự kiện trạng thái đã đồng bộ
export function syncedEvents(cache: SyncCache | null): EventRow[] {
  const out: EventRow[] = []
  for (const r of Object.values(cache?.rows[EVENTS_TABLE] ?? {})) {
    if (r.deleted) continue
    const d = r.data
    if (typeof d.qid !== 'string' || typeof d.status !== 'string') continue
    out.push({
      qid: d.qid,
      qversion: Number(d.qversion),
      status: d.status as QuestionStatus,
      actor: String(d.actor ?? ''),
      note: String(d.note ?? ''),
      review: d.review == null ? null : typeof d.review === 'string' ? d.review : JSON.stringify(d.review),
      created_at: String(d.created_at ?? ''),
    })
  }
  return out
}

// Mọi phiên bản của mọi câu kèm trạng thái và rà soát mới nhất (như desktop allVersions)
export function bankVersions(cache: SyncCache | null, local: LocalBank = { questions: [], events: [] }): Versioned[] {
  const events = [...syncedEvents(cache), ...local.events].sort((a, b) => a.created_at.localeCompare(b.created_at))
  const byQ = new Map<string, EventRow[]>()
  for (const e of events) {
    const k = qkey(e.qid, e.qversion)
    const list = byQ.get(k)
    if (list) list.push(e)
    else byQ.set(k, [e])
  }
  const seen = new Set<string>()
  const out: Versioned[] = []
  for (const q of [...BUNDLED, ...syncedQuestions(cache), ...local.questions]) {
    const k = qkey(q.id, q.version)
    if (seen.has(k)) continue
    seen.add(k)
    const ev = byQ.get(k) ?? []
    const last = ev[ev.length - 1]
    const lastReview = [...ev].reverse().find((e) => e.review)
    out.push({
      ...q,
      status: last ? last.status : q.status,
      review: lastReview ? jsonCol<QualityReview | null>(lastReview.review, null) : q.review,
      note: last?.note ?? '',
      humanReviewed: ev.some((e) => e.actor === 'user' && e.status === 'approved'),
    })
  }
  return out
}

// Phiên bản mới nhất của mỗi câu
export function latestQuestions(versions: Versioned[]): Versioned[] {
  const latest = new Map<string, Versioned>()
  for (const q of versions) {
    const cur = latest.get(q.id)
    if (!cur || q.version > cur.version) latest.set(q.id, q)
  }
  return [...latest.values()]
}

// Thứ tự trong ngân hàng: theo LO rồi mã câu
export const bankOrder = (a: Question, b: Question) =>
  a.lo.localeCompare(b.lo, 'en', { numeric: true }) || a.id.localeCompare(b.id)

// Ai đặt đáp án; câu cũ chưa ghi thì suy theo nguồn
export const answerByOf = (q: Question): AnswerBy | null =>
  !q.answer.length ? null : (q.answerBy ?? (q.source === 'ai-generated' ? 'ai' : 'source'))

export const humanReviewedOf = (q: Versioned) => q.humanReviewed || !!q.review?.humanReviewed
// Câu đã duyệt mà chỉ có AI kiểm (§9): một lần AI rà soát không phải bằng chứng
export const aiOnlyOf = (q: Versioned) => q.status === 'approved' && q.source !== 'bundled' && !humanReviewedOf(q)
export const difficultyOf = (q: Question) => q.review?.difficulty?.level ?? q.difficulty

export const loInfo = (lo: string) => {
  const l = LO_BY_ID.get(lo)
  return { id: lo, k: l?.k ?? 2, text: l?.text ?? '' }
}

// LO giữ chỗ cho id LO không có trong giáo trình: cùng mục, rồi cùng chương, rồi LO đầu
export const nearestLo = (id: string) => {
  const [chapter, section] = id.replace(/^FL-/, '').split('.')
  return (
    SYLLABUS.los.find((l) => l.id.startsWith(`FL-${chapter}.${section}.`)) ??
    SYLLABUS.los.find((l) => l.id.startsWith(`FL-${chapter}.`)) ??
    SYLLABUS.los[0]!
  ).id
}

// Câu trùng (độ giống ≥ 75%) với đề và lựa chọn đã cho
export function duplicateOf(stem: string, options: { text: string }[], pool: Question[]): Question | null {
  const text = `${stem} ${options.map((o) => o.text).join(' ')}`
  return pool.find((p) => similarity(text, `${p.stem} ${p.options.map((o) => o.text).join(' ')}`) >= 0.75) ?? null
}

// Câu bank cho gia sư (đáp án ẩn khi đang thi)
export function reviewedOfBank(q: Question): ReviewedQuestion {
  return {
    kind: 'bank',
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

// Dòng đồng bộ
export function questionRow(q: Question): PushRow {
  return {
    tbl: QUESTIONS_TABLE,
    row_key: `${q.id}#${q.version}`,
    data: {
      id: q.id,
      version: q.version,
      source: q.source,
      official: q.official ? 1 : 0,
      lo: q.lo,
      data: JSON.stringify(q),
      created_at: q.createdAt,
    },
    deleted: false,
    client_updated_at: q.createdAt,
  }
}

export function eventRow(e: EventRow, key: string): PushRow {
  return { tbl: EVENTS_TABLE, row_key: key, data: { ...e }, deleted: false, client_updated_at: e.created_at }
}

// Ghi câu mới (riêng tư thì vào kho trên máy)
function insertQuestion(w: Writes, q: Question) {
  if (isPrivateQuestion(q)) w.localQuestions.push(q)
  else w.rows.push(questionRow(q))
}

// Ghi một sự kiện trạng thái
function addEvent(
  w: Writes,
  q: Pick<Question, 'id' | 'version' | 'private' | 'source'>,
  e: { status: QuestionStatus; actor: string; note: string; review?: QualityReview | null },
  at: Date,
  newKey: () => string,
) {
  const ev: EventRow = {
    qid: q.id,
    qversion: q.version,
    status: e.status,
    actor: e.actor,
    note: e.note.slice(0, 500),
    review: e.review ? JSON.stringify(e.review) : null,
    created_at: at.toISOString(),
  }
  if (isPrivateQuestion(q)) w.localEvents.push(ev)
  else w.rows.push(eventRow(ev, newKey()))
}

// Phần được lưu của một phiên bản (trường suy từ sự kiện không ghi vào phiên bản mới)
const stripLocal = (q: Versioned): Question => {
  const { note: _note, humanReviewed: _human, ...rest } = q
  return rest
}

const hiddenError = () =>
  new PracticeError('exam_running', 'Đang có bài thi dở – đáp án tạm ẩn. Hãy nộp hoặc hủy bài đó trước.')

// Quyết định của người học: đổi đáp án tạo phiên bản MỚI, không thay thầm lặng (như desktop setStatus)
export function setStatusWrites(
  q: Versioned,
  input: { status: QuestionStatus; note?: string; answer?: string[] },
  at: Date,
  newKey: () => string,
): Writes {
  const w = emptyWrites()
  const note = input.note?.trim() ?? ''
  const answer = input.answer ? [...new Set(input.answer)].sort() : null
  if (answer && !sameSet(answer, q.answer)) {
    if (q.source === 'bundled')
      throw new PracticeError('bundled_key', 'Không sửa đáp án câu có sẵn; hãy đánh dấu "cần kiểm tra" kèm ghi chú.')
    if (answer.length !== q.select || answer.some((a) => !q.options.some((o) => o.key === a)))
      throw new PracticeError('bad_key', `Cần chọn đúng ${q.select} phương án.`)
    const next: Question = {
      ...stripLocal(q),
      version: q.version + 1,
      answer,
      answerBy: 'learner',
      // Giải thích cũ ứng với đáp án cũ; "Kiểm tra lại (AI)" sẽ viết bản mới
      explanation: null,
      status: input.status,
      createdAt: at.toISOString(),
    }
    insertQuestion(w, next)
    addEvent(
      w,
      next,
      {
        status: input.status,
        actor: 'user',
        note:
          note || `Đáp án do người học xác nhận: ${answer.join(', ')} (trước đó: ${q.answer.join(', ') || 'chưa có'}).`,
      },
      at,
      newKey,
    )
    return w
  }
  if (input.status === 'approved' && !q.answer.length)
    throw new PracticeError('no_key', 'Câu này chưa có đáp án – hãy chọn đáp án trước khi duyệt.')
  const review =
    input.status === 'approved' && q.review ? { ...q.review, approvedBy: 'human' as const, humanReviewed: true } : null
  addEvent(w, q, { status: input.status, actor: 'user', note, review }, at, newKey)
  return w
}

// Ghép kết quả rà soát AI với các bước app tự kiểm (đáp án, trùng lặp, độ khó) như desktop review()
export function composeReview(
  q: Question,
  out: ReviewOut,
  pool: Question[],
  at: Date,
  meta: { provider: string; model: string },
): { review: QualityReview; status: QuestionStatus; note: string; difficulty: Question['difficulty'] } {
  const conflict = q.answer.length > 0 && !sameSet(out.independentAnswer, q.answer)
  const dup = duplicateOf(
    q.stem,
    q.options,
    pool.filter((p) => p.id !== q.id),
  )
  const stages = [
    ...out.stages,
    {
      stage: 'answer_key',
      ok: q.answer.length > 0 && !conflict,
      note: !q.answer.length
        ? `Chưa có đáp án; AI tự giải: ${out.independentAnswer.join(', ')}.`
        : conflict
          ? `AI tự giải ra ${out.independentAnswer.join(', ')}, khác đáp án ${q.answer.join(', ')}.`
          : '',
    },
    {
      stage: 'duplicate_check',
      ok: !dup,
      note: dup
        ? `Giống câu ${dup.id} đã có trong ngân hàng (độ giống ≥ 75%).`
        : 'Không trùng câu nào đang dùng trong ngân hàng.',
    },
    { stage: 'difficulty', ok: true, note: `${DIFFICULTY_VI[out.difficulty]}: ${out.difficultyReasonVi}` },
  ]
  const failed = stages.filter((s) => !s.ok)
  const status: QuestionStatus = conflict ? 'flagged' : failed.length ? 'needs_review' : 'approved'
  const review: QualityReview = {
    at: at.toISOString(),
    stages,
    independentAnswer: out.independentAnswer,
    conflict,
    provider: meta.provider,
    model: meta.model,
    promptVersion: 2,
    difficulty: { level: out.difficulty, reason: out.difficultyReasonVi },
    approvedBy: status === 'approved' ? 'ai' : null,
    humanReviewed: false,
  }
  const note = conflict
    ? `Đáp án cần kiểm tra: AI tự giải ra ${out.independentAnswer.join(', ')}, khác đáp án ${q.answer.join(', ')}. Đáp án gốc được giữ nguyên.`
    : failed
        .map((s) => `${QUALITY_STAGE_VI[s.stage] ?? s.stage}: ${s.note}`)
        .join(' | ')
        .slice(0, 500)
  return { review, status, note, difficulty: out.difficulty }
}

// Giải thích AI cho câu đã có đáp án (chỉ giữ thẻ hiểu lầm của phương án sai)
export function explanationOf(
  ann: AnnotationOut,
  q: Pick<Question, 'options' | 'answer'>,
  meta: { provider: string; model: string },
): QuestionExplanation {
  const wrong = new Set(q.options.filter((o) => !q.answer.includes(o.key)).map((o) => o.key))
  return {
    conceptVi: ann.conceptVi,
    explanationVi: ann.explanationVi,
    optionsVi: ann.optionsVi,
    misconceptions: Object.fromEntries(Object.entries(ann.misconceptions).filter(([k]) => wrong.has(k))) as Record<
      string,
      Misconception
    >,
    exampleVi: ann.exampleVi,
    writtenBy: `Giải thích do AI viết (${meta.provider}/${meta.model}), chưa có người kiểm`,
  }
}

// Đầu vào câu hỏi gửi máy chủ
export const aiQuestion = (q: Pick<Question, 'stem' | 'options' | 'select' | 'lo' | 'syllabusRef'>) => ({
  stem: q.stem.slice(0, 4000),
  options: q.options.map((o) => ({ key: o.key, text: o.text.slice(0, 1000) })),
  select: q.select,
  lo: loInfo(q.lo),
  syllabusRef: q.syllabusRef.slice(0, 12),
})

const active = (versions: Versioned[]) => latestQuestions(versions).filter((q) => q.status !== 'rejected')

// Chạy lại rà soát AI một phiên bản (sự kiện review mới; thêm giải thích thì tạo phiên bản mới) – như desktop reviewQuestion
export async function runReviewQuestion(
  ask: Ask,
  input: { q: Versioned; versions: Versioned[]; hidden: boolean },
  clock: Clock,
  newKey: () => string,
): Promise<Writes> {
  if (input.hidden) throw hiddenError()
  const q = input.q
  const latest = Math.max(...input.versions.filter((x) => x.id === q.id).map((x) => x.version), q.version)
  const canExplain =
    q.source !== 'bundled' && q.version === latest && q.answer.length > 0 && !q.explanation && q.status !== 'rejected'
  const res = await ask(
    'istqb.review',
    { ...aiQuestion(q), answer: q.answer, annotate: canExplain ? 'agree' : 'never' },
    ReviewTaskSchema,
  )
  const at = clock()
  const r = composeReview(q, res.review, active(input.versions), at, res)
  // Rà soát không bao giờ duyệt câu người học đã từ chối
  const status: QuestionStatus =
    q.status === 'rejected' ? 'rejected' : q.status === 'flagged' && r.status === 'approved' ? 'flagged' : r.status
  // Rà soát AI mới không hủy xác nhận của người học cho cùng đáp án
  if (status === 'approved' && humanReviewedOf(q)) r.review = { ...r.review, approvedBy: 'human', humanReviewed: true }
  const w = emptyWrites()
  addEvent(w, q, { status, actor: 'ai-review', note: r.note, review: r.review }, at, newKey)
  if (!canExplain || r.review.conflict || status === 'rejected' || !res.annotation) return w
  const next: Question = {
    ...stripLocal(q),
    version: q.version + 1,
    difficulty: r.difficulty,
    explanation: explanationOf(res.annotation, q, res),
    status,
    review: r.review,
    createdAt: at.toISOString(),
  }
  insertQuestion(w, next)
  addEvent(
    w,
    next,
    {
      status,
      actor: 'ai-review',
      note: [r.note, 'Phiên bản mới: thêm giải thích do AI viết; đáp án giữ nguyên.'].filter(Boolean).join(' '),
      review: r.review,
    },
    at,
    newKey,
  )
  return w
}

/** Một câu vừa thêm (để báo kết quả). */
export interface AddedQuestion {
  id: string
  version: number
  lo: string
  status: QuestionStatus
}
export interface AddResult {
  writes: Writes
  added: AddedQuestion[]
  skipped: string[]
}

// Tạo câu luyện tập bằng AI cho một LO; mỗi câu được rà soát độc lập (như desktop generate)
export async function runGenerate(
  ask: Ask,
  input: {
    lo: string
    count: number
    versions: Versioned[]
    target?: { misconceptions: string[]; wrongStems: string[] }
  },
  clock: Clock,
  newKey: () => string,
  uuid: () => string,
): Promise<AddResult> {
  const info = LO_BY_ID.get(input.lo)
  if (!info) throw new PracticeError('not_found', 'Không có Learning Objective này.')
  const all = latestQuestions(input.versions)
  // Câu bị từ chối không bao giờ tính là trùng
  const existing: Question[] = all.filter((q) => q.status !== 'rejected')
  const chapter = SYLLABUS.chapters.find((c) => c.n === info.chapter)
  const res = await ask(
    'istqb.generate',
    {
      lo: loInfo(info.id),
      chapterTitle: CHAPTER_TITLE.get(info.chapter) ?? '',
      keywords: (chapter?.keywords ?? []).slice(0, 40),
      count: Math.max(1, Math.min(5, input.count)),
      existing: all
        .filter((q) => q.lo === info.id)
        .map((q) => q.stem.slice(0, 400))
        .slice(0, 15),
      target: input.target ?? null,
      review: true,
    },
    GenerateTaskSchema,
  )
  const at = clock()
  const now = at.toISOString()
  const w = emptyWrites()
  const added: AddedQuestion[] = []
  const skipped: string[] = []
  res.questions.forEach((g, n) => {
    const dup = duplicateOf(g.stem, g.options, existing)
    if (dup) {
      skipped.push(`Bỏ một câu trùng với ${dup.id}.`)
      return
    }
    const meta = { provider: res.provider, model: res.model }
    const draft: Question = {
      id: `gen-${info.id.slice(3)}-${uuid().slice(0, 8)}`,
      version: 1,
      source: 'ai-generated',
      official: false,
      originLabel: `Câu luyện tập do AI tạo (${meta.provider}/${meta.model}, ${now.slice(0, 10)}) – không phải câu hỏi chính thức của ISTQB`,
      provenance: {
        provider: meta.provider,
        model: meta.model,
        promptId: 'istqb.generate',
        promptVersion: 2,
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
        writtenBy: `Giải thích do AI viết (${meta.provider}/${meta.model}), chưa có người kiểm`,
      },
      status: 'needs_review',
      review: null,
      createdAt: now,
    }
    let status: QuestionStatus = 'needs_review'
    let note = 'Chưa kiểm tra chất lượng (AI lỗi khi rà soát).'
    let review: QualityReview | null = null
    let difficulty = draft.difficulty
    const raw = res.reviews[n]
    if (raw) ({ review, status, note, difficulty } = composeReview(draft, raw, existing, at, meta))
    const q: Question = { ...draft, difficulty }
    insertQuestion(w, q)
    existing.push(q)
    addEvent(w, q, { status, actor: 'generate', note, review }, at, newKey)
    added.push({ id: q.id, version: q.version, lo: q.lo, status })
  })
  return { writes: w, added, skipped }
}

/** Ảnh gửi máy chủ (đã thu nhỏ). */
export interface ImportImage {
  base64: string
  mimeType: string
}

// Nhập câu từ ảnh chụp hoặc văn bản dán (như desktop importQuestions): đáp án in sẵn được giữ, AI không tự bịa;
// nguồn không có đáp án thì AI giải, một lượt khác rà soát độc lập để đối chiếu. Câu nhập chỉ lưu trên máy này.
export async function runImport(
  ask: Ask,
  input: {
    text?: string
    image?: ImportImage | null
    versions: Versioned[]
    onProgress?: (done: number, total: number) => void
  },
  clock: Clock,
  newKey: () => string,
  uuid: () => string,
): Promise<AddResult> {
  const text = input.text?.trim() ?? ''
  if (!text && !input.image) throw new PracticeError('empty', 'Hãy chọn ảnh hoặc dán nội dung câu hỏi.')
  const res = await ask(
    'istqb.extract',
    {
      text: text.slice(0, 20_000),
      image: input.image ? { data: input.image.base64, mimeType: input.image.mimeType } : null,
      los: SYLLABUS.los.map((l) => ({ id: l.id, k: l.k, text: l.text })),
    },
    ExtractTaskSchema,
  )
  const existing: Question[] = active(input.versions)
  const w = emptyWrites()
  const added: AddedQuestion[] = []
  const skipped: string[] = []
  const at0 = clock()
  const day = at0.toISOString().slice(0, 10)
  let n = 0
  input.onProgress?.(0, res.questions.length)
  for (const x of res.questions) {
    n++
    if (!x.readable) {
      skipped.push(`Câu ${x.number ?? n}: ảnh/chữ bị cắt hoặc khó đọc – không nhập để tránh sai nội dung.`)
      continue
    }
    const dup = duplicateOf(x.stem, x.options, existing)
    if (dup) {
      skipped.push(`Câu ${x.number ?? n}: trùng với câu ${dup.id} đã có.`)
      continue
    }
    const unknownLo = !LO_BY_ID.has(x.lo)
    const lo = unknownLo ? nearestLo(x.lo) : x.lo
    const loNote = unknownLo
      ? `LO do AI phân loại (${x.lo}) không có trong syllabus CTFL v${SYL_VERSION} – tạm xếp vào ${lo}, cần kiểm tra trước khi dùng.`
      : ''
    const info = LO_BY_ID.get(lo)!
    const now = clock().toISOString()
    const draft: Question = {
      id: `img-${uuid().slice(0, 8)}`,
      version: 1,
      source: 'image-import',
      official: false,
      originLabel: `Nhập từ ${input.image ? 'ảnh chụp' : 'văn bản'} của bạn (${day})`,
      provenance: { extractedBy: `${res.provider}/${res.model}`, ...(unknownLo ? { aiLo: x.lo } : {}) },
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
      ...(x.sourceAnswer ? { answerBy: 'source' as const } : {}),
      syllabusRef: info.section,
      explanation: null,
      status: 'needs_review',
      review: null,
      createdAt: now,
    }
    let status: QuestionStatus = 'needs_review'
    let note = ''
    if (!draft.answer.length) {
      try {
        const solved = await ask('istqb.solve', aiQuestion(draft), SolveTaskSchema)
        draft.answer = [...solved.answer].sort()
        draft.answerBy = 'ai'
        draft.provenance = {
          ...draft.provenance,
          answeredBy: `${solved.provider}/${solved.model}`,
          answerConfidence: solved.confidence,
        }
        note = `Nguồn không có đáp án – AI (${solved.provider}/${solved.model}) giải ra ${draft.answer.join(', ')}${solved.confidence === 'low' ? ', độ tin cậy thấp' : ''}. Bạn có thể phản biện nếu thấy sai.`
      } catch (e) {
        note = `Nguồn không có đáp án và AI chưa giải được (${String(e instanceof Error ? e.message : e).slice(0, 120)}) – hãy chọn đáp án đúng trước khi duyệt.`
      }
    }
    let review: QualityReview | null = null
    let difficulty = draft.difficulty
    let explanation: QuestionExplanation | null = null
    try {
      const r = await ask(
        'istqb.review',
        {
          ...aiQuestion(draft),
          answer: draft.answer,
          // Đáp án nguồn luôn được giải thích; đáp án AI giải chỉ khi lượt rà soát độc lập cho cùng kết quả
          annotate: !draft.answer.length ? 'never' : draft.answerBy === 'source' ? 'always' : 'agree',
        },
        ReviewTaskSchema,
      )
      const c = composeReview(draft, r.review, existing, clock(), r)
      difficulty = c.difficulty
      status = draft.answer.length ? c.status : 'needs_review'
      const lowConfidence = draft.answerBy === 'ai' && draft.provenance.answerConfidence === 'low'
      if (lowConfidence && status === 'approved') status = 'needs_review'
      if (draft.answerBy === 'ai' && c.review.conflict)
        note = `Nguồn không có đáp án – hai lượt AI giải độc lập cho hai đáp án khác nhau (${draft.answer.join(', ')} và ${c.review.independentAnswer?.join(', ') ?? '?'}). Hãy chọn đáp án đúng, hoặc phản biện để AI xét lại.`
      else note = [note, c.note].filter(Boolean).join(' ')
      review = {
        ...c.review,
        stages: [
          {
            stage: 'content_extraction',
            ok: true,
            note: `Chép nguyên văn bởi ${res.provider}/${res.model}; nội dung đọc rõ.`,
          },
          { stage: 'lo_classification', ok: !unknownLo, note: unknownLo ? loNote : `AI xếp vào ${lo}.` },
          ...c.review.stages,
        ],
        approvedBy: status === 'approved' ? 'ai' : null,
      }
      if (r.annotation) explanation = explanationOf(r.annotation, draft, r)
    } catch (e) {
      note = [
        note,
        `Chưa kiểm tra chất lượng xong (AI lỗi: ${String(e instanceof Error ? e.message : e).slice(0, 120)}).`,
      ]
        .filter(Boolean)
        .join(' ')
    }
    if (unknownLo) {
      if (status === 'approved') status = 'needs_review'
      if (review) review = { ...review, approvedBy: null }
      note = [loNote, note].filter(Boolean).join(' ')
    }
    const q: Question = { ...draft, difficulty, explanation }
    insertQuestion(w, q)
    existing.push(q)
    addEvent(w, q, { status, actor: 'import', note, review }, clock(), newKey)
    added.push({ id: q.id, version: q.version, lo: q.lo, status })
    input.onProgress?.(n, res.questions.length)
  }
  return { writes: w, added, skipped }
}

export interface DisputeOutcome {
  writes: Writes
  verdict: 'keep' | 'change' | 'unclear'
  correctAnswer: string[]
  changed: boolean
  flagged: boolean
  /** Phiên bản câu sau phản biện. */
  version: number
}

// Người học phản biện đáp án: AI xét trung lập; chỉ đổi đáp án AI giải hoặc người học chọn,
// đáp án in trong nguồn không bao giờ tự đổi mà chỉ gắn cờ. Lượt phản biện ghi vào hội thoại của câu.
export async function runDispute(
  ask: Ask,
  input: { q: Versioned; answer: string[]; reason: string; hidden: boolean },
  clock: Clock,
  newKey: () => string,
): Promise<DisputeOutcome> {
  if (input.hidden) throw hiddenError()
  const q = input.q
  const keyBy = answerByOf(q)
  if (!keyBy) throw new PracticeError('no_key', 'Câu này chưa có đáp án – hãy chọn đáp án rồi duyệt.')
  const proposed = [...new Set(input.answer)].sort()
  if (proposed.length !== q.select || proposed.some((a) => !q.options.some((o) => o.key === a)))
    throw new PracticeError('bad_key', `Cần chọn đúng ${q.select} phương án.`)
  if (sameSet(proposed, q.answer))
    throw new PracticeError('same_key', 'Đáp án bạn chọn trùng đáp án hiện tại – hãy dùng "Hỏi gia sư" để hỏi thêm.')
  const reason = input.reason.trim()
  const editable = keyBy !== 'source' && q.source !== 'bundled' && !q.official
  const res = await ask(
    'istqb.dispute',
    { ...aiQuestion(q), key: q.answer, keyBy, proposed, reason: reason.slice(0, 1500), annotateOnChange: editable },
    DisputeTaskSchema,
  )
  const at = clock()
  const by = `${res.provider}/${res.model}`
  const w = emptyWrites()
  let changed = false
  let flagged = false
  let version = q.version
  if (res.verdict === 'change') {
    if (editable) {
      const next: Question = {
        ...stripLocal(q),
        version: q.version + 1,
        answer: proposed,
        answerBy: 'learner',
        explanation: null,
        status: 'approved',
        createdAt: at.toISOString(),
      }
      if (res.annotation) {
        const ann = AnnotationSchema.safeParse(res.annotation)
        if (ann.success) next.explanation = explanationOf(ann.data, next, res)
      }
      insertQuestion(w, next)
      addEvent(
        w,
        next,
        {
          status: 'approved',
          actor: 'user',
          note: `Đổi đáp án theo phản biện của bạn: ${q.answer.join(', ')} → ${proposed.join(', ')}; AI (${by}) đồng ý.`,
        },
        at,
        newKey,
      )
      changed = true
      version = next.version
    } else {
      addEvent(
        w,
        q,
        {
          status: 'flagged',
          actor: 'dispute',
          note: `Phản biện: bạn chọn ${proposed.join(', ')}, AI (${by}) đồng ý rằng đáp án ${q.answer.join(', ')} có thể sai. Đáp án ${q.source === 'bundled' ? 'của câu có sẵn' : 'in trong nguồn'} không tự đổi – hãy đối chiếu tài liệu gốc.`,
        },
        at,
        newKey,
      )
      flagged = true
    }
  }
  // Lượt phản biện vào hội thoại riêng của câu (như desktop logDispute)
  const thread = questionThread(q.id)
  const msgs = [
    tutorRow(
      {
        thread,
        role: 'user',
        text: `Phản biện: đáp án đúng là ${proposed.join(', ')}. ${reason}`,
        lo: q.lo,
        source: 'rules',
        context: { questionId: q.id, version: q.version, dispute: true },
      },
      at,
      newKey(),
    ),
    tutorRow(
      { thread, role: 'tutor', text: res.replyVi, lo: q.lo, source: 'ai', provider: res.provider, model: res.model },
      at,
      newKey(),
    ),
  ]
  if (isPrivateQuestion(q)) w.localTutor.push(...msgs)
  else w.rows.push(...msgs)
  return { writes: w, verdict: res.verdict, correctAnswer: res.correctAnswer, changed, flagged, version }
}

// Chuẩn bị chẩn đoán trung thực: mỗi LO trọng tâm cần đủ câu chưa làm; thiếu thì AI tạo thêm (như desktop prepareDiagnostic)
export function unseenCount(lo: string, versions: Versioned[], done: AttemptRecord[]): number {
  const exposure = new Map<string, number>()
  for (const a of done) for (const it of a.items) exposure.set(it.qid, (exposure.get(it.qid) ?? 0) + 1)
  return latestQuestions(versions).filter(
    (q) => q.status === 'approved' && !q.official && q.lo === lo && !(exposure.get(q.id) ?? 0),
  ).length
}

export const diagnosticPerLo = (focusCount: number) =>
  Math.max(2, Math.min(4, Math.floor(20 / Math.max(1, focusCount))))

export interface DiagnosticPrep {
  writes: Writes
  generated: number
  notes: string[]
  /** Lần gọi AI cuối báo lỗi (để hiện lời nhắn thân thiện). */
  aiError: unknown
}

export async function prepareDiagnostic(
  ask: Ask,
  input: { focusLos: string[]; versions: Versioned[]; done: AttemptRecord[] },
  clock: Clock,
  newKey: () => string,
  uuid: () => string,
): Promise<DiagnosticPrep> {
  const focusLos = input.focusLos.filter((lo) => LO_BY_ID.has(lo)).slice(0, 8)
  const perLo = diagnosticPerLo(focusLos.length)
  const mastery = masteryByLo(input.done, SYLLABUS.los)
  let writes = emptyWrites()
  let versions = input.versions
  const notes: string[] = []
  let generated = 0
  let calls = 0
  let aiError: unknown = null
  for (const lo of focusLos) {
    const have = unseenCount(lo, versions, input.done)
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
    const wrongStems = input.done
      .flatMap((a) => a.items)
      .filter((i) => i.lo === lo && !isCorrect(i) && !isSkipped(i) && !i.official)
      .map((i) => i.stem.slice(0, 400))
      .slice(-5)
    try {
      const r = await runGenerate(
        ask,
        { lo, count: Math.min(3, perLo - have), versions, target: { misconceptions, wrongStems } },
        clock,
        newKey,
        uuid,
      )
      writes = mergeWrites(writes, r.writes)
      // Câu mới vào danh sách để lần sau không trùng và đếm đúng
      versions = [
        ...versions,
        ...r.added.map((a) => {
          const row = r.writes.rows.find((x) => x.tbl === QUESTIONS_TABLE && x.row_key === `${a.id}#${a.version}`)
          const q = parseQ(row?.data.data)!
          return { ...q, status: a.status, note: '', humanReviewed: false }
        }),
      ]
      const ok = r.added.filter((q) => q.status === 'approved').length
      generated += ok
      if (r.added.length > ok)
        notes.push(`${lo}: ${r.added.length - ok} câu AI tạo chưa qua kiểm tra chất lượng nên chưa được dùng.`)
    } catch (e) {
      aiError = e
      notes.push(`${lo}: chưa tạo được câu mới.`)
    }
  }
  return { writes, generated, notes, aiError }
}

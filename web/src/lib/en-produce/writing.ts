import { answer, production, patternId, patternKey } from '@shared/evidence'
import { evidenceRows } from '../evidence'
// Logic thuần của Xưởng viết trên điện thoại, theo src/modules/writing/main/service.ts:
// đọc bài nộp (writing_submissions), danh mục + gợi ý đề, dựng dòng nộp/phân tích/tự sửa, XP và tiến độ kỹ năng
import { z } from 'zod'
import { xpForActivity } from '@core/game'
import { textMetrics } from '@core/text'
import type { WritingPrompt } from '@shared/content'
import type { TextMetrics, WritingFeedback } from '@shared/types'
import { activityRows, jsonCol, newKey, rowOf } from '../progress'
import type { PushRow, SyncCache } from '../sync'
import { CEFR_LEVELS, mistakeRows, skillProgressRow, type Cefr } from './learner'
import {
  averageScore,
  buildChecklist,
  checkFixes,
  markErrors,
  wordDiff,
  type CheckItem,
  type DiffOp,
  type MarkedSegment,
} from './writing-text'

export type { CheckItem, DiffOp, MarkedSegment }
export const WRITING_TABLE = 'writing_submissions'
/** Giới hạn ký tự như contract writing:submit. */
export const MAX_CHARS = 12000

export type TaskType = WritingPrompt['taskType']

export interface WritingPromptInfo extends WritingPrompt {
  attempts: number
  /** Điểm AI tốt nhất 0..10, hoặc null. */
  bestScore: number | null
}

export interface Submission {
  key: string
  promptId: string | null
  taskType: string
  promptText: string
  originalText: string
  selfCorrectedText: string | null
  feedback: WritingFeedback | null
  metrics: TextMetrics
  provider: string | null
  createdAt: string
  /** Dòng gốc (giữ cột lạ khi sửa). */
  raw: Record<string, unknown>
}

// ——— Đọc dữ liệu ———

const asStr = (v: unknown, fallback = '') => (typeof v === 'string' ? v : v == null ? fallback : String(v))

// Đổi dòng đồng bộ thành bài nộp; dòng hỏng (thiếu bài) trả null
export function parseSubmission(key: string, d: Record<string, unknown>): Submission | null {
  const text = asStr(d.original_text)
  if (!text) return null
  const fb = jsonCol<WritingFeedback | null>(d.feedback, null)
  const metrics = jsonCol<TextMetrics | null>(d.metrics, null)
  return {
    key,
    promptId: d.prompt_id ? asStr(d.prompt_id) : null,
    taskType: asStr(d.task_type, 'free') || 'free',
    promptText: asStr(d.prompt_text),
    originalText: text,
    selfCorrectedText: d.self_corrected_text == null ? null : asStr(d.self_corrected_text),
    feedback: fb && typeof fb === 'object' && fb.scores ? fb : null,
    metrics: metrics && typeof metrics.words === 'number' ? metrics : textMetrics(text),
    provider: d.provider ? asStr(d.provider) : null,
    createdAt: asStr(d.created_at),
    raw: d,
  }
}

// Mọi bài nộp, mới nhất trước
export function submissions(cache: SyncCache | null): Submission[] {
  const out: Submission[] = []
  for (const [key, r] of Object.entries(cache?.rows[WRITING_TABLE] ?? {})) {
    if (r.deleted) continue
    const s = parseSubmission(key, r.data)
    if (s) out.push(s)
  }
  return out.sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.key.localeCompare(a.key))
}

export const scoreOf = (s: Submission): number | null => (s.feedback ? averageScore(s.feedback.scores) : null)

// ——— Danh mục và gợi ý ———

// Số lần làm và điểm tốt nhất theo đề
export function promptStats(subs: Submission[]): Map<string, { attempts: number; best: number | null }> {
  const stats = new Map<string, { attempts: number; best: number | null }>()
  for (const s of subs) {
    if (!s.promptId) continue
    const cur = stats.get(s.promptId) ?? { attempts: 0, best: null }
    cur.attempts++
    const sc = scoreOf(s)
    if (sc !== null) cur.best = Math.max(cur.best ?? 0, sc)
    stats.set(s.promptId, cur)
  }
  return stats
}

// Danh mục đề kèm thống kê
export function catalog(prompts: WritingPrompt[], subs: Submission[]): WritingPromptInfo[] {
  const stats = promptStats(subs)
  return prompts.map((p) => ({
    ...p,
    attempts: stats.get(p.id)?.attempts ?? 0,
    bestScore: stats.get(p.id)?.best ?? null,
  }))
}

// Ba đề gợi ý theo trình độ viết: đúng trình độ, trên một bậc, dưới một bậc; đề đã làm xếp sau
export function recommend(prompts: WritingPromptInfo[], level: Cefr): string[] {
  const li = CEFR_LEVELS.indexOf(level)
  return prompts
    .filter((p) => p.taskType !== 'free')
    .map((p, i) => {
      const d = CEFR_LEVELS.indexOf(p.cefr) - li
      const tier = (d === 0 ? 0 : d === 1 ? 1 : d === -1 ? 2 : 5) + (p.attempts ? 10 : 0)
      return { id: p.id, tier, i }
    })
    .filter((x) => x.tier < 5 || (x.tier >= 10 && x.tier < 13))
    .sort((a, b) => a.tier - b.tier || a.i - b.i)
    .slice(0, 3)
    .map((x) => x.id)
}

// Lọc đề theo dạng, cấp, từ khóa
export function filterPrompts(
  prompts: WritingPromptInfo[],
  f: { type: TaskType | 'all'; level: Cefr | 'all'; query: string },
): WritingPromptInfo[] {
  const q = f.query.trim().toLowerCase()
  return prompts.filter(
    (p) =>
      (f.type === 'all' || p.taskType === f.type) &&
      (f.level === 'all' || p.cefr === f.level) &&
      (!q || `${p.title} ${p.instructions} ${p.instructionsVi}`.toLowerCase().includes(q)),
  )
}

// ——— Nháp ———

export interface Draft {
  text: string
  topic: string
  taskType: TaskType
  savedAt: string
}

// Nháp riêng theo tài khoản và đề
export const draftKey = (userId: string | null, promptId: string | null) =>
  `lq.writing.draft.${userId ?? 'anon'}.${promptId ?? 'free'}`

// ——— Phản hồi AI ———

const Score = z.number().min(0).max(10)
export const FeedbackOutputSchema = z.object({
  correctedText: z.string().min(1),
  overallComment: z.string().min(1),
  cefrEstimate: z.enum(CEFR_LEVELS),
  ieltsBandEstimate: z.number().min(0).max(9).nullable().catch(null),
  scores: z.object({
    grammar: Score,
    spelling: Score,
    vocabulary: Score,
    sentenceStructure: Score,
    clarity: Score,
    coherence: Score,
    naturalness: Score,
    toneRegister: Score,
  }),
  errors: z
    .array(
      z.object({
        original: z.string().min(1),
        correction: z.string(),
        category: z.enum(['grammar', 'spelling', 'vocabulary', 'punctuation', 'structure', 'register', 'coherence']),
        explanationVi: z.string(),
        rule: z.string().default(''),
      }),
    )
    .default([]),
  naturalAlternatives: z.array(z.object({ original: z.string(), better: z.string(), why: z.string() })).default([]),
  studyTopics: z.array(z.string()).default([]),
  newVocabulary: z
    .array(z.object({ word: z.string(), meaningVi: z.string(), example: z.string().default('') }))
    .default([]),
})
export type FeedbackOutput = z.output<typeof FeedbackOutputSchema>

export const RecheckSchema = z.object({
  comment: z.string(),
  score: z.number().min(0).max(10),
  remainingIssues: z
    .array(z.object({ original: z.string(), correction: z.string(), explanationVi: z.string() }))
    .default([]),
})
export type RecheckOutput = z.output<typeof RecheckSchema>

// Bỏ trường `rule` nội bộ để object lưu khớp WritingFeedback của desktop
export function toWritingFeedback(out: FeedbackOutput): WritingFeedback {
  return {
    ...out,
    errors: out.errors.map(({ original, correction, category, explanationVi }) => ({
      original,
      correction,
      category,
      explanationVi,
    })),
  }
}

// Đầu vào việc 'writing.feedback' cho một bài
export function feedbackInput(s: Submission, prompt: WritingPrompt | null, level: Cefr, mistakes: string[]) {
  return {
    text: s.originalText,
    taskType: s.taskType,
    promptTitle: prompt?.title ?? '',
    instructions: s.promptText,
    promptCefr: prompt?.cefr ?? null,
    minWords: prompt?.minWords ?? null,
    maxWords: prompt?.maxWords ?? null,
    level,
    mistakes,
  }
}

// Lỗi AI vào bộ nhớ lỗi (tối đa 10 như desktop)
export const mistakesOf = (out: FeedbackOutput) =>
  out.errors.slice(0, 10).map((e) => ({
    category: e.category,
    pattern: e.rule.trim() || `${e.original.trim()} → ${e.correction.trim()}`,
    example: e.original,
    correction: e.correction,
  }))

// ——— Dựng dòng ———

// Mốc luôn sau bản đang có để LWW giữ bản mới
function after(now: Date, prev?: string | null): string {
  const p = prev ? Date.parse(prev) : NaN
  return new Date(Number.isFinite(p) && p >= now.getTime() ? p + 1 : now.getTime()).toISOString()
}

// Dòng cập nhật một bài nộp (giữ cột cũ)
export function updateRow(
  cache: SyncCache | null,
  key: string,
  data: Record<string, unknown>,
  now: Date,
  deleted = false,
): PushRow {
  const prev = cache?.rows[WRITING_TABLE]?.[key]
  return { tbl: WRITING_TABLE, row_key: key, data, deleted, client_updated_at: after(now, prev?.client_updated_at) }
}

export interface NewSubmission {
  prompt: WritingPrompt | null
  taskType: string
  topic: string
  text: string
}

// Dòng bài nộp mới, cột như bảng SQLite của desktop
export function newSubmissionRow(input: NewSubmission, now: Date, key = newKey()): { key: string; row: PushRow } {
  const text = input.text.replace(/\r\n/g, '\n').trim()
  const metrics = textMetrics(text)
  const taskType = input.prompt?.taskType ?? input.taskType
  const promptText = input.prompt ? input.prompt.instructions : input.topic.trim()
  return {
    key,
    row: rowOf(
      WRITING_TABLE,
      key,
      {
        prompt_id: input.prompt?.id ?? null,
        task_type: taskType,
        prompt_text: promptText,
        original_text: text,
        self_corrected_text: null,
        feedback: null,
        metrics: JSON.stringify(metrics),
        provider: null,
        created_at: now.toISOString(),
      },
      now,
    ),
  }
}

// 0.5..3: theo điểm AI (nhân độ khó) nếu có, không thì theo độ dài so với mục tiêu (như desktop)
export function progressDelta(prompt: WritingPrompt | null, words: number, score: number | null, level: Cefr): number {
  const min = prompt?.minWords ?? 30
  const lengthFactor = Math.min(1, words / Math.max(1, min))
  if (score === null) return Math.round((0.5 + 0.5 * lengthFactor) * 10) / 10
  const d = prompt ? CEFR_LEVELS.indexOf(prompt.cefr) - CEFR_LEVELS.indexOf(level) : 0
  const challenge = d >= 1 ? 1.2 : d === 0 ? 1 : d === -1 ? 0.7 : 0.4
  return (
    Math.round(Math.min(3, Math.max(0.5, (0.5 + 2.5 * (score / 10)) * challenge * (0.5 + 0.5 * lengthFactor))) * 10) /
    10
  )
}

// Phút viết: từ đồng hồ nếu có, không thì ước theo số từ (15 từ/phút)
export function writingMinutes(elapsedSec: number, words: number): number {
  const m = elapsedSec > 0 ? Math.min(600, Math.max(0.5, elapsedSec / 60)) : 0
  return m > 0 ? m : Math.min(60, Math.max(1, words / 15))
}

// Ghi nhận bài nộp như progress.record + addSkillProgress của desktop
export function submitProgressRows(
  cache: SyncCache | null,
  a: {
    key: string
    prompt: WritingPrompt | null
    words: number
    score: number | null
    minutes: number
    level: Cefr
  },
  now: Date,
): { rows: PushRow[]; xp: number } {
  const xp = xpForActivity('writing_submitted', a.score !== null ? { score: a.score / 10 } : {})
  return {
    xp,
    rows: [
      ...activityRows(
        {
          module: 'writing',
          action: 'writing_submitted',
          title: a.prompt?.title ?? 'Free writing',
          ref: a.key,
          skill: 'writing',
          minutes: a.minutes,
          xp,
          score: a.score !== null ? a.score / 10 : null,
        },
        now,
      ),
      skillProgressRow(cache, 'writing', progressDelta(a.prompt, a.words, a.score, a.level), now),
    ],
  }
}

// Dòng gắn phản hồi AI vào bài đã lưu, kèm bộ nhớ lỗi
export function feedbackRows(cache: SyncCache | null, s: Submission, out: FeedbackOutput, now: Date): PushRow[] {
  const saved = updateRow(
    cache,
    s.key,
    { ...s.raw, feedback: JSON.stringify(toWritingFeedback(out)), provider: 'gemini' },
    now,
  )
  // Nhận xét lại cùng một bài: chỉ thay nhận xét, không đếm lỗi lần nữa (như desktop)
  if (s.raw.feedback) return [saved]
  return [
    saved,
    ...evidenceRows(
      cache,
      [production('writing', s.promptId, 'ai', averageScore(out.scores))],
      now,
      s.key + ':feedback',
    ),
    ...mistakeRows(
      cache,
      mistakesOf(out).map((m) => ({
        ...m,
        draft: answer(
          'writing-error',
          'writing',
          'write',
          s.promptId ?? 'free',
          patternId(patternKey(m.category, m.pattern)),
          0,
          'ai',
        ),
      })),
      now,
      s.key + ':errors',
    ),
  ]
}

// Dòng lưu bản tự sửa; lần đầu sửa được ≥ 50% lỗi thì cộng 0.5 tiến độ viết
export function selfCorrectRows(
  cache: SyncCache | null,
  s: Submission,
  revisedText: string,
  now: Date,
): { rows: PushRow[]; fixed: number[]; remaining: number[]; revised: string } {
  const revised = revisedText.replace(/\r\n/g, '\n').trim()
  const errors = s.feedback?.errors ?? []
  const { fixed, remaining } = checkFixes(errors, revised)
  const rows = [updateRow(cache, s.key, { ...s.raw, self_corrected_text: revised }, now)]
  if (s.selfCorrectedText === null && errors.length && fixed.length / errors.length >= 0.5)
    rows.push(skillProgressRow(cache, 'writing', 0.5, now))
  return { rows, fixed, remaining, revised }
}

// Dòng xóa bài nộp
export const deleteRow = (cache: SyncCache | null, s: Submission, now: Date): PushRow =>
  updateRow(cache, s.key, s.raw, now, true)

// ——— Trang kết quả ———

export interface SubmissionView {
  score: number | null
  diff: DiffOp[] | null
  marked: MarkedSegment[] | null
  revisionDiff: DiffOp[] | null
  fixes: { fixed: number[]; remaining: number[] } | null
  checklist: CheckItem[]
}

// Mọi thứ trang kết quả cần (như WritingService.view)
export function buildView(s: Submission, prompt: WritingPrompt | null): SubmissionView {
  const fb = s.feedback
  const errors = fb?.errors ?? []
  const revised = s.selfCorrectedText
  return {
    score: fb ? averageScore(fb.scores) : null,
    diff: fb ? wordDiff(s.originalText, fb.correctedText) : null,
    marked: fb ? markErrors(s.originalText, errors) : null,
    revisionDiff: revised !== null ? wordDiff(s.originalText, revised) : null,
    fixes: revised !== null && fb ? checkFixes(errors, revised) : null,
    checklist: liveChecklist(s.originalText, s.taskType, prompt, s.metrics),
  }
}

// Checklist offline cho văn bản bất kỳ (thay LanguageTool trên điện thoại)
export function liveChecklist(
  text: string,
  taskType: string,
  prompt: WritingPrompt | null,
  metrics: TextMetrics = textMetrics(text),
): CheckItem[] {
  return buildChecklist(
    text,
    { taskType, minWords: prompt?.minWords ?? 1, maxWords: prompt?.maxWords ?? 2000, hints: prompt?.hints ?? [] },
    metrics,
  )
}

// Tiêu đề hiển thị của bài nộp (viết tự do: tên tiếng Việt như máy tính; chỉ hiển thị, nhật ký hoạt động giữ nguyên)
export const submissionTitle = (s: Submission, prompt: WritingPrompt | null) =>
  prompt?.title ?? (s.promptText ? s.promptText.slice(0, 60) : 'Viết tự do')

// Thống kê lịch sử
export function historyStats(subs: Submission[]) {
  const scores = subs.map(scoreOf).filter((x): x is number => x !== null)
  const bands = subs.map((s) => s.feedback?.ieltsBandEstimate ?? null).filter((b): b is number => b !== null)
  return {
    total: subs.length,
    words: subs.reduce((n, s) => n + s.metrics.words, 0),
    avg: scores.length ? Math.round((scores.reduce((a, b) => a + b, 0) / scores.length) * 10) / 10 : null,
    bestBand: bands.length ? Math.max(...bands) : null,
  }
}

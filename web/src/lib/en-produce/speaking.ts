import { answer, production, patternId, patternKey } from '@shared/evidence'
import { evidenceRows } from '../evidence'
// Logic Phòng nói trên điện thoại, chép theo desktop (src/modules/speaking/main/service.ts):
// đề có sẵn + kịch bản Cadence, phiên nói (speaking_sessions), XP/kỹ năng, lộ trình phát âm (lesson_attempts)
// Chỉ các màn speaking (lazy) import file này vì nó kéo gói nội dung phát âm (~150 KB)
import { z } from 'zod'
import speakingPromptsJson from '@content/speaking-prompts.json'
import { SpeakingPromptSchema, type Cefr, type SpeakingPrompt } from '@shared/content'
import type { ConversationScenario, PhonemeEntry, PronunciationPack } from '@shared/packs'
import type { SpeakingFeedback, SpeakingMeasured } from '@shared/types'
import { alignIpa, type PhonemeAlignment } from '@core/phonemes'
import { xpForActivity } from '@core/game'
import { activityRows, attemptRow, jsonCol, newKey, rowOf } from '../progress'
import type { PushRow, SyncCache } from '../sync'
import type { RecordingAnalysis } from './audio'
import { mistakeRows, skillLevel, skillProgressRow } from './learner'
import {
  attributionOf,
  creditedSpeakingSeconds,
  loadPronunciationPack,
  measureSpeaking,
  samePhoneme,
  sessionScore,
  type PackAttribution,
  type PronLessonSummary,
  type PronModuleView,
  type PronWordView,
  type ScenarioInfo,
} from './speaking-core'
import { theoryHtmlToBlocks, type TheoryBlock } from './speaking-theory'

export const CADENCE_PREFIX = 'cadence-'
export const EXAM_PASS_SCORE = 0.7

export type SpeakingMode =
  'shadowing' | 'repeat' | 'roleplay' | 'real-world' | 'challenge' | 'ielts' | 'scenario' | 'pronunciation' | 'free'

export type PromptKind = SpeakingPrompt['kind'] | 'scenario'

/** Đề luyện nói hiển thị (đề có sẵn hoặc kịch bản Cadence) kèm thống kê. */
export interface PromptItem extends SpeakingPrompt {
  source: 'builtin' | 'cadence'
  scenario: ScenarioInfo | null
  attempts: number
  bestScore: number | null
  lastAt: string | null
}

export const KIND_LABEL: Record<PromptKind, string> = {
  shadowing: 'Nói đuổi',
  repeat: 'Nghe & nhắc lại',
  roleplay: 'Nhập vai',
  'real-world': 'Tình huống thực tế',
  challenge: 'Thử thách',
  ielts: 'IELTS',
  scenario: 'Kịch bản hội thoại',
}

export const MODE_LABEL: Record<string, string> = {
  ...KIND_LABEL,
  pronunciation: 'Phát âm',
  free: 'Nói tự do',
}

export const kindOf = (p: Pick<PromptItem, 'source' | 'kind'>): PromptKind =>
  p.source === 'cadence' ? 'scenario' : p.kind

// ─────────────── Nội dung ───────────────

let builtinCache: SpeakingPrompt[] | null = null

// Đề có sẵn đã kiểm tra (bỏ đề hỏng thay vì làm sập màn hình)
export function builtinPrompts(): SpeakingPrompt[] {
  if (!builtinCache)
    builtinCache = (speakingPromptsJson as unknown[]).flatMap((raw) => {
      const p = SpeakingPromptSchema.safeParse(raw)
      return p.success ? [p.data] : []
    })
  return builtinCache
}

// Gói phát âm Cadence (null khi hỏng)
export const pronPack = (): PronunciationPack | null => loadPronunciationPack().pack

// Đổi kịch bản Cadence thành đề nói (như desktop scenarioToPrompt)
export function scenarioToPrompt(s: ConversationScenario): Omit<PromptItem, 'attempts' | 'bestScore' | 'lastAt'> {
  return {
    id: `${CADENCE_PREFIX}${s.id}`,
    kind: 'roleplay',
    cefr: s.cefr,
    title: s.title,
    instructionsVi:
      'Hội thoại theo kịch bản (Cadence): nghe câu của người đối thoại, đọc gợi ý rồi trả lời bằng giọng nói. Câu trả lời được so với câu mẫu – gõ được khi không dùng AI.',
    sentences: s.turns.map((t) => t.expectedResponse),
    aiRole: 'conversation coach',
    openingLine: s.turns[0]?.coachMessage,
    cueCard: [],
    durationSec: Math.min(600, Math.max(15, s.estimatedMinutes * 60)),
    source: 'cadence',
    scenario: {
      level: s.level,
      topic: s.topic,
      summary: s.summary,
      scenario: s.scenario,
      focus: s.focus,
      passScore: s.passScore,
      estimatedMinutes: s.estimatedMinutes,
      turns: s.turns,
    },
  }
}

// Mọi đề: có sẵn trước, kịch bản Cadence theo thứ tự sau
export function basePrompts(): Omit<PromptItem, 'attempts' | 'bestScore' | 'lastAt'>[] {
  const builtin = builtinPrompts().map((p) => ({ ...p, source: 'builtin' as const, scenario: null }))
  const pack = pronPack()
  const cadence = pack ? [...pack.conversations].sort((a, b) => a.order - b.order).map(scenarioToPrompt) : []
  return [...builtin, ...cadence]
}

// ─────────────── Phiên nói ───────────────

/** Một phiên nói đọc từ cache (dòng speaking_sessions của mọi máy). */
export interface SessionView {
  key: string
  mode: string
  promptId: string | null
  prompt: string
  transcript: string
  measured: SpeakingMeasured
  feedback: SpeakingFeedback | null
  provider: string | null
  createdAt: string
}

export const EMPTY_MEASURED: SpeakingMeasured = {
  durationSec: 0,
  speakingSec: 0,
  wordsPerMinute: null,
  pauseCount: 0,
  longestPauseSec: 0,
  wordAccuracy: null,
  matchedWords: null,
  missingWords: [],
  extraWords: [],
}

// Đổi dữ liệu dòng thành phiên (cột JSON có thể là chuỗi hoặc object)
export function toSession(key: string, d: Record<string, unknown>): SessionView {
  const fb = jsonCol<SpeakingFeedback | null>(d.feedback, null)
  return {
    key,
    mode: String(d.mode ?? 'free'),
    promptId: typeof d.prompt_id === 'string' && d.prompt_id ? d.prompt_id : null,
    prompt: String(d.prompt ?? ''),
    transcript: String(d.transcript ?? ''),
    measured: { ...EMPTY_MEASURED, ...jsonCol<Partial<SpeakingMeasured>>(d.measured, {}) },
    feedback: fb && typeof fb === 'object' && fb.pronunciation ? fb : null,
    provider: typeof d.provider === 'string' ? d.provider : null,
    createdAt: String(d.created_at ?? ''),
  }
}

// Mọi phiên, mới nhất trước
export function sessionsOf(cache: SyncCache | null): SessionView[] {
  return Object.entries(cache?.rows.speaking_sessions ?? {})
    .filter(([, r]) => !r.deleted)
    .map(([key, r]) => toSession(key, r.data))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
}

// Thống kê lượt làm và điểm tốt nhất theo đề
export function promptStats(
  sessions: SessionView[],
): Map<string, { attempts: number; best: number | null; last: string }> {
  const map = new Map<string, { attempts: number; best: number | null; last: string }>()
  for (const s of [...sessions].sort((a, b) => a.createdAt.localeCompare(b.createdAt))) {
    if (!s.promptId) continue
    const score = sessionScore(s.measured, s.feedback)
    const cur = map.get(s.promptId) ?? { attempts: 0, best: null, last: s.createdAt }
    cur.attempts++
    cur.last = s.createdAt
    if (score !== null) cur.best = Math.max(cur.best ?? 0, score)
    map.set(s.promptId, cur)
  }
  return map
}

// Danh sách đề kèm thống kê
export function promptItems(cache: SyncCache | null): PromptItem[] {
  const stats = promptStats(sessionsOf(cache))
  return basePrompts().map((p) => {
    const s = stats.get(p.id)
    return { ...p, attempts: s?.attempts ?? 0, bestScore: s?.best ?? null, lastAt: s?.last ?? null }
  })
}

export interface SubmitInput {
  mode: SpeakingMode
  promptId: string | null
  prompt: string
  target?: string | null
  transcript: string | null
  analysis: RecordingAnalysis
  title: string
}

export interface SubmitResult {
  rows: PushRow[]
  session: SessionView
  score: number | null
  speakingSeconds: number
  xp: number
}

const round1 = (v: number) => Math.round(v * 10) / 10

// Dòng lưu một phiên nói + hoạt động/XP + tiến độ kỹ năng (như desktop submit)
export function buildSubmit(
  cache: SyncCache | null,
  input: SubmitInput,
  now: Date,
  key: string = newKey(),
): SubmitResult {
  const transcript = input.transcript?.trim() ? input.transcript.trim() : null
  const measured = measureSpeaking(input.analysis, transcript, input.target?.trim() || null)
  const at = now.toISOString()
  const data = {
    mode: input.mode,
    prompt_id: input.promptId ?? null,
    prompt: input.prompt.slice(0, 4000),
    transcript: transcript ?? '',
    measured: JSON.stringify(measured),
    feedback: null,
    provider: null,
    created_at: at,
  }
  const speakingSeconds = creditedSpeakingSeconds(measured, transcript)
  const score = sessionScore(measured, null)
  const minutes = Math.max(0.2, round1(Math.max(measured.durationSec, 10) / 60))
  const xp = xpForActivity('speaking_done', { minutes, ...(score !== null ? { score } : {}) })
  const timeFactor = Math.min(1, speakingSeconds / 45)
  const delta = Math.min(3, Math.max(0.5, 0.5 + timeFactor * (1 + (score ?? 0.6) * 1.5)))
  const rows: PushRow[] = [
    rowOf('speaking_sessions', key, data, now),
    ...evidenceRows(cache, [production('speaking', input.promptId ?? input.mode, 'measurement', score)], now, key),
    ...activityRows(
      {
        module: 'speaking',
        action: 'speaking_done',
        title: input.title,
        ref: input.promptId ?? input.mode,
        skill: 'speaking',
        minutes,
        xp,
        score,
      },
      now,
    ),
    skillProgressRow(cache, 'speaking', round1(delta), now),
  ]
  return { rows, session: toSession(key, data), score, speakingSeconds, xp }
}

// ─────────────── Phản hồi AI ───────────────

const Score = z.number().min(0).max(10)
const CefrZ = z.enum(['A1', 'A2', 'B1', 'B2', 'C1', 'C2'])
export const FeedbackOutSchema = z.object({
  pronunciation: z.object({ score: Score, notes: z.array(z.string()) }),
  fluency: z.object({ score: Score, notes: z.array(z.string()) }),
  grammar: z.object({
    score: Score,
    corrections: z.array(z.object({ original: z.string(), better: z.string(), explanationVi: z.string() })),
  }),
  vocabulary: z.object({ score: Score, suggestions: z.array(z.string()) }),
  naturalVersion: z.string(),
  encouragement: z.string(),
  cefrEstimate: CefrZ,
  mistakePatterns: z
    .array(z.object({ category: z.string(), pattern: z.string(), example: z.string(), correction: z.string() }))
    .default([]),
})
export type FeedbackOut = z.output<typeof FeedbackOutSchema>

export const RoleplayOutSchema = z.object({
  reply: z.string().min(1),
  correction: z.object({ original: z.string(), better: z.string(), explanationVi: z.string() }).nullable(),
  hintVi: z.string(),
  done: z.boolean(),
})
export type RoleplayOut = z.output<typeof RoleplayOutSchema>

export const PhonemeOutSchema = z.object({
  heardIpa: z.string().min(1),
  confidence: z.enum(['low', 'medium', 'high']),
  tipVi: z.string(),
})
export type PhonemeOut = z.output<typeof PhonemeOutSchema>

// Câu mẫu dùng khi xin nhận xét: shadowing/repeat là câu đã nói, kịch bản là các câu mẫu
export function feedbackTarget(s: SessionView, prompt: Pick<PromptItem, 'sentences'> | null): string | null {
  if (s.mode === 'shadowing' || s.mode === 'repeat') return s.prompt || prompt?.sentences.join(' ') || null
  if (s.mode === 'scenario' && prompt) return prompt.sentences.join(' ')
  return null
}

// Dữ liệu gửi việc AI 'speaking.feedback'
export function feedbackInput(cache: SyncCache | null, s: SessionView, prompt: PromptItem | null) {
  const level: Cefr = prompt?.cefr ?? skillLevel(cache, 'speaking').cefr
  return {
    mode: s.mode,
    prompt: s.prompt,
    target: feedbackTarget(s, prompt),
    transcript: s.transcript,
    measured: s.measured,
    level,
  }
}

// Lưu nhận xét AI vào phiên (bỏ mistakePatterns như desktop) và ghi lỗi lặp vào bộ nhớ lỗi
export function feedbackRows(
  cache: SyncCache | null,
  s: SessionView,
  out: FeedbackOut,
  now: Date,
): { rows: PushRow[]; session: SessionView } {
  const { mistakePatterns, ...feedback } = out
  const old = cache?.rows.speaking_sessions?.[s.key]?.data ?? {
    mode: s.mode,
    prompt_id: s.promptId,
    prompt: s.prompt,
    transcript: s.transcript,
    measured: JSON.stringify(s.measured),
    created_at: s.createdAt,
  }
  const data = { ...old, feedback: JSON.stringify(feedback), provider: 'gemini' }
  // Nhận xét lại cùng một phiên: chỉ thay nhận xét, không đếm lỗi lần nữa
  const again = !!old.feedback
  const mistakes = mistakePatterns
    .filter((p) => ['grammar', 'vocabulary', 'pronunciation'].includes(p.category))
    .slice(0, 3)
  return {
    rows: [
      rowOf('speaking_sessions', s.key, data, now),
      ...evidenceRows(
        cache,
        again ? [] : [production('speaking', s.promptId ?? s.mode, 'ai', sessionScore(s.measured, feedback))],
        now,
        s.key + ':feedback',
      ),
      ...mistakeRows(
        cache,
        (again ? [] : mistakes).map((m) => ({
          ...m,
          draft: answer(
            'speaking-error',
            'speaking',
            'speak',
            s.promptId ?? s.mode,
            patternId(patternKey(m.category, m.pattern)),
            0,
            'ai',
          ),
        })),
        now,
        s.key + ':errors',
      ),
    ],
    session: { ...s, feedback, provider: 'gemini' },
  }
}

// ─────────────── Lộ trình phát âm ───────────────

// Thống kê bài phát âm từ lesson_attempts (module speaking)
export function lessonStats(cache: SyncCache | null): Map<string, { attempts: number; best: number }> {
  const map = new Map<string, { attempts: number; best: number }>()
  for (const r of Object.values(cache?.rows.lesson_attempts ?? {})) {
    if (r.deleted || r.data.module !== 'speaking') continue
    const ref = r.data.content_ref
    if (typeof ref !== 'string' || !ref) continue
    const score = Number(r.data.score)
    const cur = map.get(ref) ?? { attempts: 0, best: 0 }
    cur.attempts++
    if (Number.isFinite(score)) cur.best = Math.max(cur.best, score)
    map.set(ref, cur)
  }
  return map
}

type PackLesson = PronunciationPack['modules'][number]['lessons'][number]

function lessonSummary(l: PackLesson, stats: Map<string, { attempts: number; best: number }>): PronLessonSummary {
  const s = stats.get(l.id)
  const best = s ? s.best : null
  return {
    id: l.id,
    title: l.title,
    type: l.type,
    order: l.order,
    wordCount: l.words.length,
    attempts: s?.attempts ?? 0,
    bestScore: best,
    completed: !!s && (l.type !== 'exam' || (best ?? 0) >= EXAM_PASS_SCORE),
  }
}

// Các bài theo thứ tự học
export function orderedLessons(pack: PronunciationPack) {
  return [...pack.modules]
    .sort((a, b) => a.order - b.order)
    .flatMap((m) => [...m.lessons].sort((a, b) => a.order - b.order).map((l) => ({ module: m, lesson: l })))
}

export interface PronOverviewView {
  attribution: PackAttribution
  modules: PronModuleView[]
  phonemes: PhonemeEntry[]
  categories: Record<string, string>
  nextLessonId: string | null
}

// Tổng quan lộ trình phát âm
export function pronOverview(pack: PronunciationPack, cache: SyncCache | null): PronOverviewView {
  const stats = lessonStats(cache)
  const modules: PronModuleView[] = [...pack.modules]
    .sort((a, b) => a.order - b.order)
    .map((m) => {
      const lessons = [...m.lessons].sort((a, b) => a.order - b.order).map((l) => lessonSummary(l, stats))
      return {
        id: m.id,
        order: m.order,
        title: m.title,
        description: m.description,
        phonemeFocus: m.phonemeFocus,
        focusSymbols: m.focusSymbols,
        lessons,
        completedLessons: lessons.filter((l) => l.completed).length,
      }
    })
  const next = modules.flatMap((m) => m.lessons).find((l) => !l.completed)
  return {
    attribution: attributionOf(pack),
    modules,
    phonemes: pack.phonemes,
    categories: pack.targets.categories,
    nextLessonId: next?.id ?? null,
  }
}

export interface PronLessonDetail {
  module: { id: string; title: string; order: number; focusSymbols: string[]; phonemeFocus: string[] }
  lesson: PronLessonSummary
  theory: TheoryBlock[]
  words: PronWordView[]
  focusPhonemes: PhonemeEntry[]
  prevLessonId: string | null
  nextLessonId: string | null
  passScore: number
  attribution: PackAttribution
}

// Chi tiết một bài (null khi không có)
export function pronLesson(pack: PronunciationPack, cache: SyncCache | null, id: string): PronLessonDetail | null {
  const ordered = orderedLessons(pack)
  const idx = ordered.findIndex((x) => x.lesson.id === id)
  const found = ordered[idx]
  if (!found) return null
  const { module: m, lesson } = found
  const targetByWord = new Map(pack.targets.words.map((w) => [w.word.toLowerCase(), w]))
  const focus = new Set([...m.focusSymbols, ...m.phonemeFocus])
  return {
    module: { id: m.id, title: m.title, order: m.order, focusSymbols: m.focusSymbols, phonemeFocus: m.phonemeFocus },
    lesson: lessonSummary(lesson, lessonStats(cache)),
    theory: lesson.theoryHtml ? theoryHtmlToBlocks(lesson.theoryHtml) : [],
    words: lesson.words.map((w) => {
      const t = targetByWord.get(w.word.toLowerCase())
      return {
        ...w,
        focusPhoneme: t?.focusPhoneme ?? w.phonemes.find((p) => focus.has(p)) ?? null,
        cue: t?.cue ?? null,
      }
    }),
    focusPhonemes: pack.phonemes.filter((p) => focus.has(p.symbol) || focus.has(p.ipa)),
    prevLessonId: ordered[idx - 1]?.lesson.id ?? null,
    nextLessonId: ordered[idx + 1]?.lesson.id ?? null,
    passScore: EXAM_PASS_SCORE,
    attribution: attributionOf(pack),
  }
}

export interface PronEstimate {
  word: string
  targetIpa: string
  heardIpa: string
  transcript: string
  alignment: PhonemeAlignment
  score: number
  confidence: 'low' | 'medium' | 'high'
  tipVi: string
}

// Căn âm AI ước lượng với âm mẫu, du di khác biệt giọng (như desktop pronEstimate)
export function estimateFrom(word: string, ipa: string, transcript: string, out: PhonemeOut): PronEstimate {
  const alignment = alignIpa(ipa, out.heardIpa, { isSame: samePhoneme })
  return {
    word,
    targetIpa: ipa,
    heardIpa: out.heardIpa,
    transcript,
    alignment,
    score: Math.round(alignment.accuracy * 100) / 100,
    confidence: out.confidence,
    tipVi: out.tipVi,
  }
}

export interface PronCompleteInput {
  lessonId: string
  score: number
  durationSec: number
  speakingSec: number
  words?: { word: string; score: number; method: 'ai' | 'self' }[]
}

// Dòng ghi hoàn thành bài phát âm + XP + kỹ năng (như desktop pronComplete)
export function buildPronComplete(
  pack: PronunciationPack,
  cache: SyncCache | null,
  input: PronCompleteInput,
  now: Date,
): { rows: PushRow[]; passed: boolean; bestScore: number; xp: number; score: number } | null {
  const found = orderedLessons(pack).find((x) => x.lesson.id === input.lessonId)
  if (!found) return null
  const { lesson, module: m } = found
  const score = lesson.type === 'theory' ? 1 : Math.round(input.score * 100) / 100
  const durationSec = Math.min(7200, Math.max(0, input.durationSec))
  const speakingSec = Math.min(7200, Math.max(0, input.speakingSec))
  const passed = lesson.type !== 'exam' || score >= EXAM_PASS_SCORE
  const minutes = Math.min(30, Math.max(0.5, round1(Math.max(durationSec, 30) / 60)))
  const xp = xpForActivity('speaking_done', { minutes, score })
  const delta =
    lesson.type === 'theory' ? 0.5 : Math.min(3, 0.5 + score * 1.5 + (lesson.type === 'exam' && passed ? 1 : 0))
  const rows: PushRow[] = [
    attemptRow(
      {
        module: 'speaking',
        contentRef: lesson.id,
        title: `${m.title} · ${lesson.title}`,
        score,
        durationSec,
        details: { kind: 'pronunciation', type: lesson.type, words: input.words ?? [], speakingSec },
      },
      now,
    ),
    ...activityRows(
      {
        module: 'speaking',
        action: 'speaking_done',
        title: `Pronunciation · ${lesson.title}`,
        ref: lesson.id,
        skill: 'speaking',
        minutes,
        xp,
        score,
      },
      now,
    ),
    skillProgressRow(cache, 'speaking', round1(delta), now),
  ]
  const prevBest = lessonStats(cache).get(lesson.id)?.best ?? 0
  return { rows, passed, bestScore: Math.max(prevBest, score), xp, score }
}

// Điểm trung bình cả bài luyện từ: từ bỏ qua tính 0
export function drillAverage(scores: (number | undefined)[]): number {
  if (!scores.length) return 0
  return scores.reduce<number>((s, v) => s + (v ?? 0), 0) / scores.length
}

// Thời gian chuẩn bị cue card: IELTS Part 2 một phút, Part 3 15 giây, còn lại 20 giây
export function prepSeconds(p: Pick<SpeakingPrompt, 'kind' | 'title'>): number {
  if (p.kind === 'ielts') return /part 3/i.test(p.title) ? 15 : 60
  return 20
}

// Tóm tắt lịch sử: số phiên, phút nói, tốc độ trung bình
export function historySummary(sessions: SessionView[]) {
  const totalSec = sessions.reduce((s, x) => s + x.measured.speakingSec, 0)
  const wpm = sessions.map((s) => s.measured.wordsPerMinute).filter((v): v is number => v !== null)
  return {
    count: sessions.length,
    minutes: Math.round(totalSec / 60),
    avgWpm: wpm.length ? Math.round(wpm.reduce((a, b) => a + b, 0) / wpm.length) : null,
  }
}

// IELTS thi thử trên điện thoại: phần thuần chép từ desktop (src/modules/ielts/main/index.ts) – dựng đề,
// chấm Listening/Reading theo đáp án, gộp kết quả Writing/Speaking của AI, tổng quan band và dòng lưu
// lesson_attempts + activity_log/xp_events cùng định dạng desktop đọc được
import {
  checkAnswer,
  criteriaBand,
  listeningBand,
  overallBand,
  readingBand,
  writingBand,
  type IeltsFormat,
  type IeltsSkill,
  type WordLimit,
} from '@core/ielts'
import { xpForActivity } from '@core/game'
import type {
  AttemptCard,
  ChartSpec,
  CriterionResult,
  IeltsGroup,
  IeltsLayout,
  IeltsOption,
  ListeningPartView,
  MockResultCard,
  MockTestCard,
  ReadingPassageView,
  ReviewItem,
  SectionResult,
  SectionView,
  SpeakingSetView,
  WritingTaskResult,
  WritingTaskView,
} from './ielts-types'
import { activityRows, attemptRow, jsonCol, newKey } from '../progress'
import type { PushRow, SyncCache } from '../sync'

export type {
  AttemptCard,
  ChartSpec,
  CriterionResult,
  IeltsFormat,
  IeltsGroup,
  IeltsOption,
  IeltsSkill,
  ListeningPartView,
  MockResultCard,
  MockTestCard,
  ReadingPassageView,
  ReviewItem,
  SectionResult,
  SectionView,
  SpeakingSetView,
  WritingTaskResult,
  WritingTaskView,
}

export const IELTS_MODULE = 'ielts'
export const IELTS_CREDIT =
  'Đề luyện: BandReady Core (github.com/Luxshan2000/ielts-prep), CC0 – nội dung tự soạn theo format IELTS, không phải đề thi chính thức. B&T English không liên kết với British Council, IDP hay Cambridge. Điểm band là ước lượng.'

// Câu hỏi trong gói đề (có đáp án)
export interface Q {
  n: number
  prompt: string
  options: IeltsOption[] | null
  answers: string[]
  explanation: string
  evidence: string
  paragraphs: string[]
  cueLine?: number | null
}
// Nhóm câu hỏi trong gói đề
export interface G {
  id: string
  type: string
  instructions: string
  wordLimit: WordLimit | null
  allowReuse: boolean
  options: IeltsOption[] | null
  layout: IeltsLayout | null
  questions: Q[]
}
export interface ReadingTest {
  id: string
  format: IeltsFormat
  title: string
  passages: {
    id: string
    title: string
    wordCount: number
    texts: { id: string; heading: string | null; paragraphs: { id: string; text: string }[] }[]
    groups: G[]
  }[]
}
export interface ListeningTest {
  id: string
  title: string
  parts: (Omit<ListeningPartView, 'groups'> & { scenario: string; groups: G[] })[]
}
export interface WritingPrompt {
  id: string
  task: 'ac1' | 'gt1' | 'task2'
  genre: string | null
  difficulty: number
  prompt: string
  chart: ChartSpec | null
  bullets: string[] | null
}
export type SpeakingSet = SpeakingSetView

/** Cả gói đề (đọc lười từ JSON ~1.8 MB). */
export interface IeltsPack {
  listening: ListeningTest[]
  reading: ReadingTest[]
  writing: WritingPrompt[]
  speaking: SpeakingSet[]
}

let packPromise: Promise<IeltsPack> | null = null

// Nạp gói đề bằng import động (chỉ màn IELTS gọi), cache cho các lần sau
export function loadPack(): Promise<IeltsPack> {
  packPromise ??= Promise.all([
    import('@content/packs/ielts-bandready/listening.json'),
    import('@content/packs/ielts-bandready/reading.json'),
    import('@content/packs/ielts-bandready/writing.json'),
    import('@content/packs/ielts-bandready/speaking.json'),
  ])
    .then(([l, r, w, s]) => ({
      listening: (l.default as unknown as { tests: ListeningTest[] }).tests,
      reading: (r.default as unknown as { tests: ReadingTest[] }).tests,
      writing: (w.default as unknown as { prompts: WritingPrompt[] }).prompts,
      speaking: (s.default as unknown as { sets: SpeakingSet[] }).sets,
    }))
    .catch((e: unknown) => {
      packPromise = null
      throw e
    })
  return packPromise
}

export const SKILLS: IeltsSkill[] = ['listening', 'reading', 'writing', 'speaking']
export const MINUTES = { listening: 30, reading: 60, writing: 60, speaking: 14 } as const
export const TASK_MIN = { ac1: 150, gt1: 150, task2: 250 } as const
export const SKILL_ACTIVITY = {
  listening: 'listening_done',
  reading: 'reading_done',
  writing: 'writing_submitted',
  speaking: 'speaking_done',
} as const

const byFormat = (p: IeltsPack, f: IeltsFormat) => p.reading.filter((t) => t.format === f)
export const task1Of = (p: IeltsPack, f: IeltsFormat) =>
  p.writing.filter((w) => w.task === (f === 'academic' ? 'ac1' : 'gt1'))
export const task2Of = (p: IeltsPack) => p.writing.filter((w) => w.task === 'task2')

// Đề thi thử đầy đủ: Academic n dùng listening n, reading n, Task 1/2 thứ n, speaking set n
export function mocksFor(p: IeltsPack, format: IeltsFormat) {
  const reading = byFormat(p, format)
  const t1 = task1Of(p, format)
  const t2 = task2Of(p)
  const offset = format === 'academic' ? 0 : 10
  const count = Math.min(reading.length, p.listening.length)
  return Array.from({ length: count }, (_, i) => ({
    n: i + 1,
    format,
    listening: p.listening[i]!,
    reading: reading[i]!,
    task1: t1[(i + offset) % t1.length]!,
    task2: t2[(i + offset) % t2.length]!,
    speaking: p.speaking[(i + offset) % p.speaking.length]!,
  }))
}

// Bỏ đáp án khỏi nhóm câu hỏi khi làm bài
export const stripGroup = (g: G): IeltsGroup => ({
  id: g.id,
  type: g.type,
  instructions: g.instructions,
  wordLimit: g.wordLimit,
  allowReuse: g.allowReuse,
  options: g.options,
  layout: g.layout,
  questions: g.questions.map((q) => ({ n: q.n, prompt: q.prompt, options: q.options })),
})

// Dữ liệu Task 1 Academic bằng lời (thí sinh nhìn thấy) cho prompt giám khảo
export function chartToText(c: ChartSpec | null): string {
  if (!c) return ''
  const x = c as Record<string, unknown> & {
    unit?: string
    x_axis?: { categories?: string[] }
    series?: { name: string; values: number[] }[]
    rows?: unknown[][]
    steps?: { label: string }[]
    snapshots?: { label: string; features: { label: string }[] }[]
    panels?: ChartSpec[]
  }
  const lines = [`${c.kind}: ${c.title ?? ''}${x.unit ? ` (${x.unit})` : ''}`]
  if (x.series && x.x_axis?.categories) {
    const cats = x.x_axis.categories
    for (const s of x.series) lines.push(`${s.name}: ${cats.map((k, i) => `${k} ${s.values[i]}`).join('; ')}`)
  }
  if (x.rows) for (const r of x.rows) lines.push(r.join(' | '))
  if (x.steps) lines.push(x.steps.map((s, i) => `${i + 1}. ${s.label}`).join('\n'))
  if (x.snapshots) for (const s of x.snapshots) lines.push(`${s.label}: ${s.features.map((f) => f.label).join(', ')}`)
  if (x.panels) for (const p of x.panels) lines.push(chartToText(p))
  return lines.join('\n')
}

// Đếm từ như desktop
export const countWords = (s: string) => s.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length

// Dòng tiêu đề của đề, cắt ngắn
export const firstLine = (s: string) => {
  const line = s.split('\n').find((l) => l.trim() && !/^write about the following/i.test(l)) ?? s
  return line.length > 110 ? `${line.slice(0, 107)}…` : line
}

// Đổi giây sang phút trong khoảng 1..180
export const minutesOf = (sec: number, fallback: number) => Math.max(1, Math.min(180, Math.round(sec / 60) || fallback))

// Đề viết dạng hiển thị
const writingView = (w: WritingPrompt): WritingTaskView => ({
  id: w.id,
  task: w.task,
  prompt: w.prompt,
  chart: w.chart,
  bullets: w.bullets,
  minWords: TASK_MIN[w.task],
  minutes: w.task === 'task2' ? 40 : 20,
})

/** Lỗi đề không tồn tại hoặc ghép sai. */
export class IeltsError extends Error {}

const find = <T extends { id: string }>(list: T[], id: string, what: string): T => {
  const t = list.find((x) => x.id === id)
  if (!t) throw new IeltsError(`Không tìm thấy ${what} này.`)
  return t
}

// Một phần thi để làm, không kèm đáp án
export function sectionView(
  p: IeltsPack,
  input: { skill: IeltsSkill; id: string; format: IeltsFormat; task2?: string },
): SectionView {
  switch (input.skill) {
    case 'listening': {
      const t = find(p.listening, input.id, 'bài Listening')
      return {
        skill: 'listening',
        id: t.id,
        title: t.title,
        minutes: MINUTES.listening,
        parts: t.parts.map((x) => ({
          id: x.id,
          part: x.part,
          title: x.title,
          speakers: x.speakers,
          lines: x.lines,
          groups: x.groups.map(stripGroup),
        })),
      }
    }
    case 'reading': {
      const t = find(p.reading, input.id, 'bài Reading')
      return {
        skill: 'reading',
        id: t.id,
        title: t.title,
        format: t.format,
        minutes: MINUTES.reading,
        passages: t.passages.map((x): ReadingPassageView => ({
          id: x.id,
          title: x.title,
          words: x.wordCount,
          texts: x.texts,
          groups: x.groups.map(stripGroup),
        })),
      }
    }
    case 'writing': {
      const first = find(p.writing, input.id, 'đề Writing')
      const tasks = [first]
      if (input.task2) {
        const t2 = find(p.writing, input.task2, 'đề Writing')
        if (t2.task !== 'task2' || first.task === 'task2')
          throw new IeltsError('Bài Writing cần một đề Task 1 và một đề Task 2.')
        tasks.push(t2)
      }
      const format: IeltsFormat = first.task === 'gt1' ? 'general' : first.task === 'ac1' ? 'academic' : input.format
      return {
        skill: 'writing',
        id: tasks.map((t) => t.id).join('+'),
        title:
          tasks.length > 1 ? 'Writing Task 1 + Task 2' : first.task === 'task2' ? 'Writing Task 2' : 'Writing Task 1',
        format,
        minutes: tasks.length > 1 ? MINUTES.writing : first.task === 'task2' ? 40 : 20,
        tasks: tasks.map(writingView),
      }
    }
    case 'speaking': {
      const s = find(p.speaking, input.id, 'bộ đề Speaking')
      return { skill: 'speaking', id: s.id, title: s.title, minutes: MINUTES.speaking, set: s }
    }
  }
}

/** Kết quả chưa lưu (chưa có id, thưởng, thời điểm). */
export type Draft = Omit<SectionResult, 'attemptId' | 'reward' | 'createdAt'>

// Chấm Listening/Reading theo đáp án và quy đổi band; score là tỉ lệ đúng 0..1
export function gradeObjective(
  p: IeltsPack,
  input: { skill: 'listening' | 'reading'; id: string; answers: Record<string, string>; mockId: string | null },
): { draft: Draft; score: number } {
  const groups: { g: G; where: (q: Q) => string }[] = []
  let title: string
  let format: IeltsFormat = 'academic'
  if (input.skill === 'listening') {
    const t = find(p.listening, input.id, 'bài Listening')
    title = t.title
    for (const part of t.parts)
      for (const g of part.groups)
        groups.push({
          g,
          where: (q) => {
            const line = q.cueLine != null ? part.lines[q.cueLine] : undefined
            return line ? `Part ${part.part}: “${line.text}”` : `Part ${part.part}`
          },
        })
  } else {
    const t = find(p.reading, input.id, 'bài Reading')
    title = t.title
    format = t.format
    t.passages.forEach((ps, i) =>
      ps.groups.forEach((g) =>
        groups.push({
          g,
          where: (q) => `Passage ${i + 1}${q.paragraphs.length ? `, paragraph ${q.paragraphs.join(', ')}` : ''}`,
        }),
      ),
    )
  }
  const review: ReviewItem[] = []
  for (const { g, where } of groups)
    for (const q of g.questions) {
      const given = (input.answers[String(q.n)] ?? '').trim().slice(0, 120)
      const choice = !!(q.options ?? g.options)
      review.push({
        n: q.n,
        given,
        correct: checkAnswer(given, q.answers, choice ? null : g.wordLimit),
        answers: q.answers,
        explanation: q.explanation,
        evidence: q.evidence,
        where: where(q),
      })
    }
  review.sort((a, b) => a.n - b.n)
  const raw = review.filter((r) => r.correct).length
  const outOf = review.length
  const band = input.skill === 'listening' ? listeningBand(raw, outOf) : readingBand(raw, format, outOf)
  return {
    draft: {
      skill: input.skill,
      testId: input.id,
      title,
      band,
      raw,
      outOf,
      review,
      writing: null,
      speaking: null,
      note: 'Band quy đổi từ bảng điểm trung bình IDP công bố; ngưỡng thật thay đổi chút ít giữa các đề nên đây là ước lượng.',
      mockId: input.mockId,
    },
    score: outOf ? raw / outOf : 0,
  }
}

interface Criterion {
  band: number
  commentVi: string
}

/** Kết quả 'ielts.writing' của server. */
export interface AiWritingTask {
  task: 'ac1' | 'gt1' | 'task2'
  achievement: Criterion
  coherence: Criterion
  lexical: Criterion
  grammar: Criterion
  strengthsVi: string
  improveVi: string
  upgrades: { original: string; better: string; whyVi: string }[]
}

// Đầu vào 'ielts.writing': đề, dữ liệu biểu đồ/ý thư bằng chữ, bài làm
export function writingAiInput(tasks: { w: WritingTaskView; text: string }[]) {
  return {
    tasks: tasks.map(({ w, text }) => ({
      task: w.task,
      prompt: w.prompt.slice(0, 2500),
      data: (w.chart ? chartToText(w.chart) : w.bullets ? w.bullets.map((b) => `- ${b}`).join('\n') : '').slice(
        0,
        4000,
      ),
      text: text.slice(0, w.task === 'task2' ? 16_000 : 12_000),
    })),
  }
}

// Gộp kết quả AI hai bài viết thành kết quả phần Writing như desktop
export function writingDraft(
  tasks: { w: WritingTaskView; text: string }[],
  out: AiWritingTask[],
  mockId: string | null,
): { draft: Draft; score: number } {
  const results: WritingTaskResult[] = tasks.map(({ w, text }) => {
    const o = out.find((t) => t.task === w.task) ?? out[0]!
    const words = countWords(text)
    const criteria: CriterionResult[] = [
      {
        key: w.task === 'task2' ? 'TR' : 'TA',
        name: w.task === 'task2' ? 'Task Response' : 'Task Achievement',
        ...o.achievement,
      },
      { key: 'CC', name: 'Coherence & Cohesion', ...o.coherence },
      { key: 'LR', name: 'Lexical Resource', ...o.lexical },
      { key: 'GRA', name: 'Grammatical Range & Accuracy', ...o.grammar },
    ]
    // Bài trống hoặc gần trống là band 0–1 bất kể model nói gì
    const b = criteriaBand(criteria.map((c) => c.band))
    return {
      task: w.task,
      words,
      minWords: TASK_MIN[w.task],
      band: words <= 20 ? Math.min(1, b) : b,
      criteria,
      strengthsVi: o.strengthsVi,
      improveVi: o.improveVi,
      upgrades: o.upgrades,
    }
  })
  const t1 = results.find((r) => r.task !== 'task2')
  const t2 = results.find((r) => r.task === 'task2')
  const band = t1 && t2 ? writingBand(t1.band, t2.band) : (results[0]?.band ?? 0)
  return {
    draft: {
      skill: 'writing',
      testId: tasks.map((t) => t.w.id).join('+'),
      title: t1 && t2 ? 'Writing Task 1 + Task 2' : t2 ? 'Writing Task 2' : 'Writing Task 1',
      band,
      raw: null,
      outOf: null,
      review: [],
      writing: results,
      speaking: null,
      note: 'AI chấm theo 4 tiêu chí (gemini); Task 2 tính gấp đôi Task 1. Đây là ước lượng, không phải điểm thi thật.',
      mockId,
    },
    score: band / 9,
  }
}

/** Một câu trả lời Speaking đã ghi. */
export interface SpokenAnswer {
  part: 1 | 2 | 3
  question: string
  transcript: string
  durationSec: number
  speakingSec: number
  pauseCount: number
  longestPauseSec: number
}

/** Kết quả 'ielts.speaking' của server. */
export interface AiSpeaking {
  fluency: Criterion
  lexical: Criterion
  grammar: Criterion
  pronunciation: Criterion
  strengthsVi: string
  improveVi: string
}

// Gộp kết quả AI phần Speaking; không nói được từ nào thì band 0
export function speakingDraft(
  set: { id: string; title: string },
  answers: SpokenAnswer[],
  d: AiSpeaking,
  mockId: string | null,
): { draft: Draft; score: number; speakingSec: number } {
  const criteria: CriterionResult[] = [
    { key: 'FC', name: 'Fluency & Coherence', ...d.fluency },
    { key: 'LR', name: 'Lexical Resource', ...d.lexical },
    { key: 'GRA', name: 'Grammatical Range & Accuracy', ...d.grammar },
    { key: 'P', name: 'Pronunciation', ...d.pronunciation },
  ]
  const transcriptWords = answers.reduce((n, a) => n + countWords(a.transcript), 0)
  const band = transcriptWords === 0 ? 0 : criteriaBand(criteria.map((c) => c.band))
  return {
    draft: {
      skill: 'speaking',
      testId: set.id,
      title: `Speaking: ${set.title}`,
      band,
      raw: null,
      outOf: null,
      review: [],
      writing: null,
      speaking: { criteria, strengthsVi: d.strengthsVi, improveVi: d.improveVi, transcriptWords },
      note: 'AI chấm từ bản ghi chữ và nhịp nói đo được (gemini); phát âm chỉ ước lượng vì AI không nghe trực tiếp.',
      mockId,
    },
    score: band / 9,
    speakingSec: answers.reduce((n, a) => n + a.speakingSec, 0),
  }
}

// Dòng lưu một phần thi: lesson_attempts (details = {result}) + activity_log/xp_events như desktop save()
export function saveRows(
  draft: Draft,
  seconds: number,
  score: number,
  now: Date,
  uuid: () => string = newKey,
): { key: string; result: SectionResult; rows: PushRow[] } {
  const minutes = minutesOf(seconds, MINUTES[draft.skill])
  const result: SectionResult = { ...draft, attemptId: 0, reward: null, createdAt: now.toISOString() }
  const attempt = attemptRow(
    {
      module: IELTS_MODULE,
      contentRef: `${draft.skill}:${draft.testId}`,
      title: draft.title,
      score: draft.band,
      durationSec: seconds,
      details: { result },
    },
    now,
    uuid,
  )
  const action = SKILL_ACTIVITY[draft.skill]
  const s = Math.max(0, Math.min(1, score))
  const activity = activityRows(
    {
      module: IELTS_MODULE,
      action,
      title: `IELTS ${draft.title}`,
      ref: `ielts:${draft.skill}:${draft.testId}`,
      skill: draft.skill,
      minutes,
      xp: xpForActivity(action, { score: s, minutes }),
      score: s,
    },
    now,
    uuid,
  )
  return { key: attempt.row_key, result, rows: [attempt, ...activity] }
}

/** Lần làm đã lưu (thẻ lịch sử, id là khoá dòng). */
export interface Attempt extends Omit<AttemptCard, 'id'> {
  key: string
}

/** Kết quả thi thử đủ bốn kỹ năng. */
export type MockResult = MockResultCard

// Đọc snapshot kết quả từ cột details
export function storedResult(details: unknown): SectionResult | null {
  const d = jsonCol<{ result?: SectionResult } | null>(details, null)
  const r = d?.result
  return r && typeof r === 'object' && typeof r.band === 'number' && SKILLS.includes(r.skill) ? r : null
}

// Mọi lần làm IELTS trong cache, cũ trước
export function attemptsOf(cache: SyncCache | null): Attempt[] {
  const out: Attempt[] = []
  for (const [key, row] of Object.entries(cache?.rows.lesson_attempts ?? {})) {
    if (row.deleted || row.data.module !== IELTS_MODULE) continue
    const x = storedResult(row.data.details)
    if (!x) continue
    out.push({
      key,
      skill: x.skill,
      testId: x.testId,
      title: x.title,
      band: x.band,
      raw: x.raw,
      outOf: x.outOf,
      mockId: x.mockId,
      createdAt: String(row.data.created_at ?? x.createdAt ?? ''),
    })
  }
  return out.sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.key.localeCompare(b.key))
}

// Kết quả đã lưu theo khoá dòng
export function resultOf(cache: SyncCache | null, key: string): SectionResult | null {
  const row = cache?.rows.lesson_attempts?.[key]
  if (!row || row.deleted || row.data.module !== IELTS_MODULE) return null
  const r = storedResult(row.data.details)
  return r ? { ...r, createdAt: String(row.data.created_at ?? r.createdAt) } : null
}

// Tách id lượt mock "ma3-k2x9q1zt" thành định dạng và số đề
export function parseRunId(id: string | null | undefined): { format: IeltsFormat; n: number } | null {
  const m = id ? /^m(a|g)(\d+)-/.exec(id) : null
  return m ? { format: m[1] === 'g' ? 'general' : 'academic', n: Number(m[2]) } : null
}

// Id lượt mock mới
export function makeRunId(format: IeltsFormat, n: number, rand = Math.random): string {
  const r = rand().toString(36).slice(2, 10).padEnd(8, '0')
  return `m${format === 'general' ? 'g' : 'a'}${n}-${r}`
}

export interface Overview {
  latest: Record<IeltsSkill, number | null>
  estimate: number | null
  results: MockResult[]
  attempts: Attempt[]
}

// Tổng quan: band mới nhất mỗi kỹ năng, ước lượng tổng, các lượt thi thử đủ 4 kỹ năng (mới trước)
export function overviewOf(attempts: Attempt[]): Overview {
  const latest: Record<IeltsSkill, number | null> = { listening: null, reading: null, writing: null, speaking: null }
  for (const a of attempts) latest[a.skill] = a.band
  const estimate = Object.values(latest).every((b) => b !== null)
    ? overallBand(latest as Record<IeltsSkill, number>)
    : null
  const byMock = new Map<string, Attempt[]>()
  for (const a of attempts) if (a.mockId) byMock.set(a.mockId, [...(byMock.get(a.mockId) ?? []), a])
  const results: MockResult[] = []
  for (const [mockId, list] of byMock) {
    const bands = {} as Record<IeltsSkill, number>
    for (const a of list) bands[a.skill] = a.band
    if (SKILLS.some((s) => bands[s] === undefined)) continue
    const run = parseRunId(mockId)
    results.push({
      mockId,
      n: run?.n ?? null,
      format: run?.format ?? 'academic',
      bands,
      overall: overallBand(bands),
      finishedAt: list[list.length - 1]!.createdAt,
    })
  }
  results.sort((a, b) => b.finishedAt.localeCompare(a.finishedAt))
  return { latest, estimate, results, attempts: [...attempts].reverse() }
}

// Thẻ đề thi thử kèm band tổng gần nhất
export function mockCards(p: IeltsPack, format: IeltsFormat, results: MockResult[]): MockTestCard[] {
  return mocksFor(p, format).map((m) => ({
    n: m.n,
    format,
    listening: m.listening.title,
    reading: m.reading.title,
    task1: m.task1.id,
    task2: m.task2.id,
    speaking: m.speaking.title,
    lastOverall: results.find((r) => r.n === m.n && r.format === format)?.overall ?? null,
  }))
}

// Đường làm một phần của đề thi thử
export function mockSectionPath(
  m: { listening: string; reading: string; task1: string; task2: string; speaking: string },
  skill: IeltsSkill,
  runId: string,
): string {
  if (skill === 'writing') return `/ielts/test/writing/${m.task1}?task2=${m.task2}&mock=${runId}`
  const id = skill === 'listening' ? m.listening : skill === 'reading' ? m.reading : m.speaking
  return `/ielts/test/${skill}/${id}?mock=${runId}`
}

/** Một bước của bài nói. */
export interface SpeakingStep {
  part: 1 | 2 | 3
  question: string
  bullets?: string[]
  maxSeconds: number
}

// Các câu hỏi của bài nói: Part 1 tối đa 9 câu, thẻ Part 2 + 1 câu hỏi thêm, Part 3 tối đa 6 câu
export function speakingSteps(s: SpeakingSetView): SpeakingStep[] {
  const p1 = s.part1.flatMap((t) => t.questions).slice(0, 9)
  const p3 = s.part3.flatMap((t) => t.questions).slice(0, 6)
  return [
    ...p1.map((q) => ({ part: 1 as const, question: q, maxSeconds: 60 })),
    { part: 2 as const, question: s.part2.topic, bullets: s.part2.bullets, maxSeconds: 120 },
    ...s.part2.followUp.slice(0, 1).map((q) => ({ part: 2 as const, question: q, maxSeconds: 40 })),
    ...p3.map((q) => ({ part: 3 as const, question: q, maxSeconds: 90 })),
  ]
}

// Gợi ý dạng "ONE WORD AND/OR A NUMBER" từ giới hạn từ
export function limitText(limit: WordLimit | null): string | null {
  if (!limit) return null
  const n = ['', 'ONE', 'TWO', 'THREE', 'FOUR'][limit.words] ?? String(limit.words)
  const en = `Write NO MORE THAN ${n} WORD${limit.words > 1 ? 'S' : ''}${limit.numbers ? ' AND/OR A NUMBER' : ''} for each answer.`
  return `${en} (Tối đa ${limit.words} từ${limit.numbers ? ', có thể thêm một số' : ''} – quá số từ là sai.)`
}

// Band một chữ số thập phân
export const fmtBand = (b: number | null | undefined) => (b === null || b === undefined ? '–' : b.toFixed(1))

// Sắc thái band so với mục tiêu
export const bandTone = (band: number | null, target: number | null): 'success' | 'warning' | 'danger' | 'neutral' =>
  band === null ? 'neutral' : band >= (target ?? 6.5) ? 'success' : band >= (target ?? 6.5) - 1 ? 'warning' : 'danger'

// Định dạng giây thành m:ss hoặc h:mm:ss
export function examClock(sec: number): string {
  const s = Math.max(0, Math.round(sec))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const pad = (v: number) => String(v).padStart(2, '0')
  return h ? `${h}:${pad(m)}:${pad(s % 60)}` : `${m}:${pad(s % 60)}`
}

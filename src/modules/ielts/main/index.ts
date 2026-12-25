import { attemptDetails } from '../../../main/kernel/learner/evidence'
// Đề IELTS thi thử từ bộ BandReady (CC0): chấm bằng đáp án ở main, Writing/Speaking do AI chấm
import listeningJson from '@content/packs/ielts-bandready/listening.json'
import metaJson from '@content/packs/ielts-bandready/pack.json'
import readingJson from '@content/packs/ielts-bandready/reading.json'
import speakingJson from '@content/packs/ielts-bandready/speaking.json'
import writingJson from '@content/packs/ielts-bandready/writing.json'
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
import type { Kernel } from '../../../main/kernel'
import { UserError } from '../../../main/ipc/router'
import type { ModuleMain } from '../../types.main'
import type {
  AttemptCard,
  ChartSpec,
  CriterionResult,
  IeltsGroup,
  IeltsLayout,
  IeltsOption,
  IeltsOverview,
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
} from '../contract'
import { ieltsSpeakingPrompt, ieltsWritingPrompt, type SpeakingAnswerInput } from './prompts'

export const IELTS_MODULE = 'ielts'
export const IELTS_CREDIT =
  'Đề luyện: BandReady Core (github.com/Luxshan2000/ielts-prep), CC0 – nội dung tự soạn theo format IELTS, không phải đề thi chính thức. B&T English không liên kết với British Council, IDP hay Cambridge. Điểm band là ước lượng.'

// Câu hỏi trong gói đề
interface Q {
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
interface G {
  id: string
  type: string
  instructions: string
  wordLimit: WordLimit | null
  allowReuse: boolean
  options: IeltsOption[] | null
  layout: IeltsLayout | null
  questions: Q[]
}
// Bài đọc trong gói đề
interface ReadingTest {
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
// Bài nghe trong gói đề
interface ListeningTest {
  id: string
  title: string
  parts: (Omit<ListeningPartView, 'groups'> & { scenario: string; groups: G[] })[]
}
// Đề viết trong gói đề
interface WritingPrompt {
  id: string
  task: 'ac1' | 'gt1' | 'task2'
  genre: string | null
  difficulty: number
  prompt: string
  chart: ChartSpec | null
  bullets: string[] | null
  models: { band: number | null; label: string; words: number | null; text: string }[]
}
type SpeakingSet = SpeakingSetView

const READING = (readingJson as unknown as { tests: ReadingTest[] }).tests
const LISTENING = (listeningJson as unknown as { tests: ListeningTest[] }).tests
const WRITING = (writingJson as unknown as { prompts: WritingPrompt[] }).prompts
const SPEAKING = (speakingJson as unknown as { sets: SpeakingSet[] }).sets
export const IELTS_PACK = metaJson as { commit: string; license: string }

const MINUTES = { listening: 30, reading: 60, writing: 60, speaking: 14 } as const
const TASK_MIN = { ac1: 150, gt1: 150, task2: 250 } as const
const SKILL_ACTIVITY = {
  listening: 'listening_done',
  reading: 'reading_done',
  writing: 'writing_submitted',
  speaking: 'speaking_done',
} as const

const byFormat = (f: IeltsFormat) => READING.filter((t) => t.format === f)
const task1Of = (f: IeltsFormat) => WRITING.filter((w) => w.task === (f === 'academic' ? 'ac1' : 'gt1'))
const TASK2 = WRITING.filter((w) => w.task === 'task2')

// Đề thi thử đầy đủ: Academic n dùng listening n, reading n, Task 1/2 thứ n, speaking set n
export function mocksFor(format: IeltsFormat) {
  const reading = byFormat(format)
  const t1 = task1Of(format)
  const offset = format === 'academic' ? 0 : 10
  const count = Math.min(reading.length, LISTENING.length)
  return Array.from({ length: count }, (_, i) => ({
    n: i + 1,
    format,
    listening: LISTENING[i]!,
    reading: reading[i]!,
    task1: t1[(i + offset) % t1.length]!,
    task2: TASK2[(i + offset) % TASK2.length]!,
    speaking: SPEAKING[(i + offset) % SPEAKING.length]!,
  }))
}

// Bỏ đáp án khỏi nhóm câu hỏi trước khi gửi renderer
const stripGroup = (g: G): IeltsGroup => ({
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

// Đếm từ
const countWords = (s: string) => s.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length
// Đổi giây sang phút trong khoảng 1..180
const minutesOf = (sec: number, fallback: number) => Math.max(1, Math.min(180, Math.round(sec / 60) || fallback))

// Snapshot kết quả lưu trong lesson_attempts
interface Stored {
  result: SectionResult
}

// Dịch vụ IELTS thi thử
export class IeltsService {
  constructor(private readonly k: Kernel) {}

  // Định dạng đang chọn (Academic hoặc General Training)
  format(): IeltsFormat {
    return this.k.settings.getFlag('ielts.format') === 'general' ? 'general' : 'academic'
  }

  // Đổi định dạng và trả tổng quan mới
  setFormat(format: IeltsFormat): IeltsOverview {
    this.k.settings.setFlag('ielts.format', format)
    return this.overview()
  }

  // Các lần làm đã lưu của module
  private rows(): { id: number; content_ref: string; details: string | null; created_at: string }[] {
    return this.k.db.all(
      'SELECT id, content_ref, details, created_at FROM lesson_attempts WHERE module = ? ORDER BY created_at, id',
      [IELTS_MODULE],
    )
  }

  // Đọc snapshot từ details
  private stored(details: string | null): Stored | null {
    try {
      const d = details ? (JSON.parse(details) as Stored) : null
      return d?.result ? d : null
    } catch {
      return null
    }
  }

  // Tổng quan: band, đề thi thử, luyện từng phần, lịch sử
  overview(): IeltsOverview {
    const format = this.format()
    const attempts: AttemptCard[] = []
    for (const r of this.rows()) {
      const s = this.stored(r.details)
      if (!s) continue
      const x = s.result
      attempts.push({
        id: r.id,
        skill: x.skill,
        testId: x.testId,
        title: x.title,
        band: x.band,
        raw: x.raw,
        outOf: x.outOf,
        mockId: x.mockId,
        createdAt: r.created_at,
      })
    }
    const latest: Record<IeltsSkill, number | null> = { listening: null, reading: null, writing: null, speaking: null }
    for (const a of attempts) latest[a.skill] = a.band
    const all = Object.values(latest)
    const estimate = all.every((b) => b !== null) ? overallBand(latest as Record<IeltsSkill, number>) : null

    // Đề thi thử đủ: bốn kỹ năng nộp cùng mock id
    const byMock = new Map<string, AttemptCard[]>()
    for (const a of attempts) if (a.mockId) byMock.set(a.mockId, [...(byMock.get(a.mockId) ?? []), a])
    const results: MockResultCard[] = []
    for (const [mockId, list] of byMock) {
      const bands = {} as Record<IeltsSkill, number>
      for (const a of list) bands[a.skill] = a.band
      if ((['listening', 'reading', 'writing', 'speaking'] as const).some((s) => bands[s] === undefined)) continue
      const m = /^m(a|g)(\d+)-/.exec(mockId)
      results.push({
        mockId,
        n: m ? Number(m[2]) : null,
        format: m?.[1] === 'g' ? 'general' : 'academic',
        bands,
        overall: overallBand(bands),
        finishedAt: list[list.length - 1]!.createdAt,
      })
    }
    const mocks: MockTestCard[] = mocksFor(format).map((m) => ({
      n: m.n,
      format,
      listening: m.listening.title,
      reading: m.reading.title,
      task1: m.task1.id,
      task2: m.task2.id,
      speaking: m.speaking.title,
      lastOverall: [...results].reverse().find((r) => r.n === m.n && r.format === format)?.overall ?? null,
    }))
    return {
      target: this.k.learner.profile().targetIelts ?? null,
      format,
      latest,
      estimate,
      mocks,
      results: results.reverse(),
      attempts: attempts.reverse(),
      practice: {
        listening: LISTENING.map((t) => ({ id: t.id, title: t.title })),
        reading: READING.map((t) => ({ id: t.id, title: t.title, format: t.format })),
        writing: WRITING.map((w) => ({ id: w.id, task: w.task, title: firstLine(w.prompt) })),
        speaking: SPEAKING.map((s) => ({ id: s.id, title: s.title })),
      },
      aiAvailable: this.k.ai.isAvailable(),
      credit: IELTS_CREDIT,
    }
  }

  // Lấy bài nghe theo id
  private listeningOrThrow(id: string) {
    const t = LISTENING.find((x) => x.id === id)
    if (!t) throw new UserError('not_found', 'Không tìm thấy bài Listening này.')
    return t
  }
  // Lấy bài đọc theo id
  private readingOrThrow(id: string) {
    const t = READING.find((x) => x.id === id)
    if (!t) throw new UserError('not_found', 'Không tìm thấy bài Reading này.')
    return t
  }
  // Lấy đề viết theo id
  private writingOrThrow(id: string) {
    const w = WRITING.find((x) => x.id === id)
    if (!w) throw new UserError('not_found', 'Không tìm thấy đề Writing này.')
    return w
  }
  // Lấy bộ đề nói theo id
  private speakingOrThrow(id: string) {
    const s = SPEAKING.find((x) => x.id === id)
    if (!s) throw new UserError('not_found', 'Không tìm thấy bộ đề Speaking này.')
    return s
  }

  // Đề viết dạng hiển thị cho renderer
  private writingView(w: WritingPrompt): WritingTaskView {
    return {
      id: w.id,
      task: w.task,
      prompt: w.prompt,
      chart: w.chart,
      bullets: w.bullets,
      minWords: TASK_MIN[w.task],
      minutes: w.task === 'task2' ? 40 : 20,
    }
  }

  // Một phần thi để làm, không kèm đáp án
  section(input: { skill: IeltsSkill; id: string; format: IeltsFormat; task2?: string }): SectionView {
    switch (input.skill) {
      case 'listening': {
        const t = this.listeningOrThrow(input.id)
        return {
          skill: 'listening',
          id: t.id,
          title: t.title,
          minutes: MINUTES.listening,
          parts: t.parts.map((p) => ({
            id: p.id,
            part: p.part,
            title: p.title,
            speakers: p.speakers,
            lines: p.lines,
            groups: p.groups.map(stripGroup),
          })),
        }
      }
      case 'reading': {
        const t = this.readingOrThrow(input.id)
        return {
          skill: 'reading',
          id: t.id,
          title: t.title,
          format: t.format,
          minutes: MINUTES.reading,
          passages: t.passages.map((p): ReadingPassageView => ({
            id: p.id,
            title: p.title,
            words: p.wordCount,
            texts: p.texts,
            groups: p.groups.map(stripGroup),
          })),
        }
      }
      case 'writing': {
        const first = this.writingOrThrow(input.id)
        const tasks = [first]
        if (input.task2) {
          const t2 = this.writingOrThrow(input.task2)
          if (t2.task !== 'task2' || first.task === 'task2')
            throw new UserError('bad_input', 'Bài Writing cần một đề Task 1 và một đề Task 2.')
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
          tasks: tasks.map((t) => this.writingView(t)),
        }
      }
      case 'speaking': {
        const s = this.speakingOrThrow(input.id)
        return { skill: 'speaking', id: s.id, title: s.title, minutes: MINUTES.speaking, set: s }
      }
    }
  }

  // Chấm Listening/Reading theo đáp án và quy đổi band
  submitObjective(input: {
    skill: 'listening' | 'reading'
    id: string
    answers: Record<string, string>
    seconds: number
    mockId: string | null
  }): SectionResult {
    const groups: { g: G; where: (q: Q) => string }[] = []
    let title: string
    let format: IeltsFormat = 'academic'
    if (input.skill === 'listening') {
      const t = this.listeningOrThrow(input.id)
      title = t.title
      for (const p of t.parts)
        for (const g of p.groups)
          groups.push({
            g,
            where: (q) => {
              const line = q.cueLine != null ? p.lines[q.cueLine] : undefined
              return line ? `Part ${p.part}: “${line.text}”` : `Part ${p.part}`
            },
          })
    } else {
      const t = this.readingOrThrow(input.id)
      title = t.title
      format = t.format
      t.passages.forEach((p, i) =>
        p.groups.forEach((g) =>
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
        const given = (input.answers[String(q.n)] ?? '').trim()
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
    return this.save(
      {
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
      input.seconds,
      outOf ? raw / outOf : 0,
    )
  }

  // Chấm hai bài Writing bằng AI
  async submitWriting(input: {
    format: IeltsFormat
    task1: { id: string; text: string }
    task2: { id: string; text: string }
    seconds: number
    mockId: string | null
  }): Promise<SectionResult> {
    if (!this.k.ai.isAvailable())
      throw new UserError(
        'ai_missing',
        'Chấm Writing cần AI (Gemini hoặc OpenAI). Vào Cài đặt → AI để thêm key, bài viết của bạn vẫn được giữ trên trang.',
      )
    const t1 = this.writingOrThrow(input.task1.id)
    const t2 = this.writingOrThrow(input.task2.id)
    if (t1.task === 'task2' || t2.task !== 'task2')
      throw new UserError('bad_input', 'Bài Writing cần một đề Task 1 và một đề Task 2.')
    const tasks = [
      { w: t1, text: input.task1.text },
      { w: t2, text: input.task2.text },
    ]
    const res = await this.k.ai.run(ieltsWritingPrompt, {
      tasks: tasks.map(({ w, text }) => ({
        task: w.task,
        prompt: w.prompt,
        data: w.chart ? chartToText(w.chart) : w.bullets ? w.bullets.map((b) => `- ${b}`).join('\n') : '',
        text,
        words: countWords(text),
      })),
    })
    const results: WritingTaskResult[] = tasks.map(({ w, text }) => {
      const out = res.data.tasks.find((t) => t.task === w.task) ?? res.data.tasks[0]!
      const words = countWords(text)
      const criteria: CriterionResult[] = [
        {
          key: w.task === 'task2' ? 'TR' : 'TA',
          name: w.task === 'task2' ? 'Task Response' : 'Task Achievement',
          ...out.achievement,
        },
        { key: 'CC', name: 'Coherence & Cohesion', ...out.coherence },
        { key: 'LR', name: 'Lexical Resource', ...out.lexical },
        { key: 'GRA', name: 'Grammatical Range & Accuracy', ...out.grammar },
      ]
      // Bài trống hoặc gần trống là band 0–1 bất kể model nói gì
      const band =
        words <= 20 ? Math.min(1, criteriaBand(criteria.map((c) => c.band))) : criteriaBand(criteria.map((c) => c.band))
      return {
        task: w.task,
        words,
        minWords: TASK_MIN[w.task],
        band,
        criteria,
        strengthsVi: out.strengthsVi,
        improveVi: out.improveVi,
        upgrades: out.upgrades,
      }
    })
    const band = writingBand(results[0]!.band, results[1]!.band)
    return this.save(
      {
        skill: 'writing',
        testId: `${t1.id}+${t2.id}`,
        title: 'Writing Task 1 + Task 2',
        band,
        raw: null,
        outOf: null,
        review: [],
        writing: results,
        speaking: null,
        note: `AI chấm theo 4 tiêu chí (${res.provider}); Task 2 tính gấp đôi Task 1. Đây là ước lượng, không phải điểm thi thật.`,
        mockId: input.mockId,
      },
      input.seconds,
      band / 9,
    )
  }

  // Chấm bài Speaking bằng AI từ bản ghi và độ trôi chảy
  async submitSpeaking(input: {
    id: string
    answers: SpeakingAnswerInput[]
    seconds: number
    mockId: string | null
  }): Promise<SectionResult> {
    const s = this.speakingOrThrow(input.id)
    if (!this.k.ai.isAvailable())
      throw new UserError(
        'ai_missing',
        'Chấm Speaking cần AI (Gemini hoặc OpenAI) để chuyển giọng nói thành chữ và chấm.',
      )
    const res = await this.k.ai.run(ieltsSpeakingPrompt, { answers: input.answers })
    const d = res.data
    const criteria: CriterionResult[] = [
      { key: 'FC', name: 'Fluency & Coherence', ...d.fluency },
      { key: 'LR', name: 'Lexical Resource', ...d.lexical },
      { key: 'GRA', name: 'Grammatical Range & Accuracy', ...d.grammar },
      { key: 'P', name: 'Pronunciation', ...d.pronunciation },
    ]
    const transcriptWords = input.answers.reduce((n, a) => n + countWords(a.transcript), 0)
    const band = transcriptWords === 0 ? 0 : criteriaBand(criteria.map((c) => c.band))
    return this.save(
      {
        skill: 'speaking',
        testId: s.id,
        title: `Speaking: ${s.title}`,
        band,
        raw: null,
        outOf: null,
        review: [],
        writing: null,
        speaking: { criteria, strengthsVi: d.strengthsVi, improveVi: d.improveVi, transcriptWords },
        note: `AI chấm từ bản ghi chữ và nhịp nói đo được (${res.provider}); phát âm chỉ ước lượng vì AI không nghe trực tiếp.`,
        mockId: input.mockId,
      },
      input.seconds,
      band / 9,
      input.answers.reduce((n, a) => n + a.speakingSec, 0),
    )
  }

  // Lưu snapshot kết quả và ghi hoạt động (XP, streak)
  private save(
    r: Omit<SectionResult, 'attemptId' | 'reward' | 'createdAt'>,
    seconds: number,
    score: number,
    speakingSeconds?: number,
  ): SectionResult {
    if (r.mockId) {
      const prior = this.rows().find((row) => {
        const prev = this.stored(row.details)?.result
        return prev?.mockId === r.mockId && prev?.skill === r.skill
      })
      if (prior) return this.result(prior.id)
    }
    return this.k.db.transaction(() => {
      const now = this.k.now().toISOString()
      const minutes = minutesOf(seconds, MINUTES[r.skill])
      const result: SectionResult = { ...r, attemptId: 0, reward: null, createdAt: now }
      const id = this.k.db.run(
        `INSERT INTO lesson_attempts(module, content_ref, title, score, duration_sec, details, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [IELTS_MODULE, `${r.skill}:${r.testId}`, r.title, r.band, Math.round(seconds), '{}', now],
      ).lastInsertRowid
      result.attemptId = id
      const reward = this.k.progress.record({
        type: SKILL_ACTIVITY[r.skill],
        module: IELTS_MODULE,
        skill: r.skill,
        minutes,
        score: Math.max(0, Math.min(1, score)),
        ref: `ielts:${r.skill}:${r.testId}`,
        title: `IELTS ${r.title}`,
        ...(speakingSeconds !== undefined ? { speakingSeconds } : {}),
      })
      result.reward = reward
      this.k.db.run('UPDATE lesson_attempts SET details = ? WHERE id = ?', [
        attemptDetails(this.k.db, IELTS_MODULE, `${r.skill}:${r.testId}`, {
          result: { ...result, reward: null },
        } satisfies Stored),
        id,
      ])
      return result
    })
  }

  // Đọc lại kết quả đã lưu
  result(attemptId: number): SectionResult {
    const row = this.k.db.get<{ details: string | null }>(
      'SELECT details FROM lesson_attempts WHERE id = ? AND module = ?',
      [attemptId, IELTS_MODULE],
    )
    const s = row ? this.stored(row.details) : null
    if (!s) throw new UserError('not_found', 'Không tìm thấy kết quả này.')
    return s.result
  }
}

// Dòng tiêu đề của đề, cắt ngắn
const firstLine = (s: string) => {
  const line = s.split('\n').find((l) => l.trim() && !/^write about the following/i.test(l)) ?? s
  return line.length > 110 ? `${line.slice(0, 107)}…` : line
}

export const ieltsMain: ModuleMain = {
  id: 'ielts',
  // Đăng ký các handler IPC 'ielts:*'
  register(router, kernel) {
    const svc = new IeltsService(kernel)
    router.handle('ielts:overview', () => svc.overview())
    router.handle('ielts:section', (input) => svc.section(input))
    router.handle('ielts:submitObjective', (input) => svc.submitObjective(input))
    router.handle('ielts:submitWriting', (input) => svc.submitWriting(input))
    router.handle('ielts:submitSpeaking', (input) => svc.submitSpeaking(input))
    router.handle('ielts:result', ({ attemptId }) => svc.result(attemptId))
    router.handle('ielts:setFormat', ({ format }) => svc.setFormat(format))
  },
}

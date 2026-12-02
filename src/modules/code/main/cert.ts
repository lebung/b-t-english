// Java certification prep (1Z0-830): lessons per topic area, practice by area with instant feedback, and timed
// 50-question mock exams. Answer keys stay in main until a question or a mock is submitted. Attempts go to
// lesson_attempts (module 'code-cert', synced) and earn programming XP; the day counts for the shared streak.
import crypto from 'node:crypto'
import { shuffled } from '@core/shuffle'
import { localDateKey } from '@core/dates'
import type { Kernel } from '../../../main/kernel'
import { UserError } from '../../../main/ipc/router'
import bankJson from '../content/java-cert.json'
import type { CodeExplanation } from '../shared/types'
import { certExplainPrompt } from './prompts'
import {
  CERT_AREAS,
  CERT_EXAM,
  type CertAreaCard,
  type CertAreaId,
  type CertBank,
  type CertChecked,
  type CertLessonView,
  type CertMockCard,
  type CertMockResult,
  type CertMockView,
  type CertOverview,
  type CertQuestion,
  type CertQuestionView,
} from '../shared/cert'

export const CERT_MODULE = 'code-cert'
export const CERT_XP = { lesson: 20, firstCorrect: 2, mockPerCorrect: 1, mockPassed: 30 }

const BANK = bankJson as unknown as CertBank
const BY_ID = new Map(BANK.questions.map((q) => [q.id, q]))

interface Row {
  id: number
  content_ref: string
  details: string | null
  duration_sec: number
  created_at: string
}

const parse = <T>(s: string | null, fallback: T): T => {
  try {
    return s ? (JSON.parse(s) as T) : fallback
  } catch {
    return fallback
  }
}

const sameSet = (a: number[], b: number[]) => a.length === b.length && [...a].sort().join() === [...b].sort().join()

export function questionView(q: CertQuestion): CertQuestionView {
  return {
    id: q.id,
    area: q.area,
    objective: q.objective,
    difficulty: q.difficulty,
    question: q.question,
    code: q.code ?? null,
    options: q.options.map((o) => o.text),
    choose: q.answers.length,
  }
}

export class CertService {
  constructor(
    private readonly k: Kernel,
    private readonly rng: () => number = Math.random,
  ) {}

  private rows(): Row[] {
    return this.k.db.all<Row>(
      'SELECT id, content_ref, details, duration_sec, created_at FROM lesson_attempts WHERE module = ? ORDER BY created_at, id',
      [CERT_MODULE],
    )
  }

  /** Lessons read, the latest result per question, ever-correct questions and mock rows. */
  private state() {
    const read = new Set<string>()
    const latest = new Map<string, boolean>()
    const everCorrect = new Set<string>()
    const mocks: Row[] = []
    let xp = 0
    for (const r of this.rows()) {
      const d = parse<{ xp?: number; correct?: boolean; results?: Record<string, boolean> }>(r.details, {})
      xp += Number(d.xp ?? 0)
      if (r.content_ref.startsWith('lesson:')) read.add(r.content_ref.slice(7))
      else if (r.content_ref.startsWith('q:')) {
        const id = r.content_ref.slice(2)
        latest.set(id, !!d.correct)
        if (d.correct) everCorrect.add(id)
      } else if (r.content_ref.startsWith('mock:')) {
        mocks.push(r)
        for (const [id, ok] of Object.entries(d.results ?? {})) {
          latest.set(id, ok)
          if (ok) everCorrect.add(id)
        }
      }
    }
    return { read, latest, everCorrect, mocks, xp }
  }

  /** Programming XP earned in the certification section (added to the programming level). */
  xp(): number {
    return this.state().xp
  }

  private area(id: string) {
    const a = CERT_AREAS.find((x) => x.id === id)
    if (!a) throw new UserError('not_found', 'Không tìm thấy chủ đề này.')
    return a
  }

  overview(): CertOverview {
    const s = this.state()
    const areas: CertAreaCard[] = CERT_AREAS.map((a) => {
      const qs = BANK.questions.filter((q) => q.area === a.id)
      const answered = qs.filter((q) => s.latest.has(q.id))
      const correct = answered.filter((q) => s.latest.get(q.id)).length
      return {
        id: a.id,
        title: a.title,
        titleEn: a.titleEn,
        questions: qs.length,
        lessonRead: s.read.has(a.id),
        answered: answered.length,
        correct,
        accuracy: answered.length ? correct / answered.length : null,
      }
    })
    const mocks: CertMockCard[] = s.mocks
      .map((r) => {
        const d = parse<{ percent?: number; passed?: boolean; correct?: number; total?: number }>(r.details, {})
        return {
          attemptId: r.id,
          percent: d.percent ?? 0,
          passed: !!d.passed,
          correct: d.correct ?? 0,
          total: d.total ?? 0,
          seconds: r.duration_sec,
          createdAt: r.created_at,
        }
      })
      .reverse()
    return {
      exam: CERT_EXAM,
      areas,
      totalQuestions: BANK.questions.length,
      mocks,
      mastered: s.everCorrect.size,
      source: BANK.source,
    }
  }

  lesson(areaId: string): CertLessonView {
    const a = this.area(areaId)
    const content = BANK.areas.find((x) => x.id === a.id)
    if (!content) throw new UserError('not_found', 'Bài học của chủ đề này chưa có.')
    const i = CERT_AREAS.indexOf(a)
    const near = (x: (typeof CERT_AREAS)[number] | undefined) => (x ? { id: x.id, title: x.title } : null)
    return {
      area: a.id,
      title: content.lesson.title,
      titleEn: content.lesson.titleEn,
      md: content.lesson.md,
      read: this.state().read.has(a.id),
      questions: BANK.questions.filter((q) => q.area === a.id).length,
      prev: near(CERT_AREAS[i - 1]),
      next: near(CERT_AREAS[i + 1]),
    }
  }

  /** Marks a lesson as read (XP once). */
  markRead(areaId: string, seconds: number): { lesson: CertLessonView; xp: number } {
    const a = this.area(areaId)
    if (this.state().read.has(a.id)) return { lesson: this.lesson(a.id), xp: 0 }
    const xp = CERT_XP.lesson
    this.insert(`lesson:${a.id}`, `OCP: ${a.titleEn}`, null, seconds, { xp })
    this.logActivity(`Java OCP: ${a.titleEn}`, `lesson:${a.id}`, seconds)
    return { lesson: this.lesson(a.id), xp }
  }

  /**
   * Practice questions for an area (or all areas): questions never answered first, then those answered wrongly
   * last time, then the rest – each group shuffled.
   */
  practice(areaId: string | null, count: number): CertQuestionView[] {
    if (areaId) this.area(areaId)
    const s = this.state()
    const pool = BANK.questions.filter((q) => !areaId || q.area === areaId)
    const fresh = pool.filter((q) => !s.latest.has(q.id))
    const wrong = pool.filter((q) => s.latest.get(q.id) === false)
    const right = pool.filter((q) => s.latest.get(q.id) === true)
    return [...shuffled(fresh, this.rng), ...shuffled(wrong, this.rng), ...shuffled(right, this.rng)]
      .slice(0, Math.max(1, Math.min(50, count)))
      .map(questionView)
  }

  /** One question as shown before answering (no key), or null. */
  view(id: string): CertQuestionView | null {
    const q = BY_ID.get(id)
    return q ? questionView(q) : null
  }

  /** Checks one practice answer and records it. */
  check(id: string, given: number[]): CertChecked & { xp: number; aiAvailable: boolean } {
    const q = BY_ID.get(id)
    if (!q) throw new UserError('not_found', 'Không tìm thấy câu hỏi này.')
    const clean = [...new Set(given)].filter((i) => i >= 0 && i < q.options.length)
    const correct = sameSet(clean, q.answers)
    const s = this.state()
    const xp = correct && !s.everCorrect.has(id) ? CERT_XP.firstCorrect : 0
    this.insert(`q:${id}`, `OCP: ${q.objective}`, correct ? 1 : 0, 0, { correct, given: clean, xp })
    return {
      id,
      correct,
      given: clean,
      answers: q.answers,
      explanation: q.explanation,
      xp,
      aiAvailable: this.k.ai.isAvailable(),
    }
  }

  /**
   * AI tutor for a missed question: why the pick is wrong and the trap behind it. Only for a question already
   * answered (practice or mock), so it never gives a key away before the learner has tried.
   */
  async explain(id: string, given: number[]): Promise<CodeExplanation> {
    const q = BY_ID.get(id)
    if (!q) throw new UserError('not_found', 'Không tìm thấy câu hỏi này.')
    if (!this.state().latest.has(id)) throw new UserError('invalid', 'Hãy trả lời câu này trước khi hỏi gia sư AI.')
    const letter = (i: number) => String.fromCharCode(65 + i)
    const picked = [...new Set(given)].filter((i) => i >= 0 && i < q.options.length)
    const res = await this.k.ai.run(certExplainPrompt, {
      objective: q.objective,
      question: q.question,
      code: q.code ?? null,
      options: q.options.map((o, i) => `${letter(i)}. ${o.text}${q.answers.includes(i) ? ' (đúng)' : ''}`),
      given: picked.length ? picked.map(letter).join(', ') : '(không chọn)',
      explanation: q.explanation,
    })
    return { ...res.data, provider: res.provider }
  }

  /** A 50-question mock exam spread over the areas like the real exam, harder questions mixed in. */
  startMock(): CertMockView {
    const picked: CertQuestion[] = []
    for (const a of CERT_AREAS) {
      const pool = shuffled(
        BANK.questions.filter((q) => q.area === a.id),
        this.rng,
      )
      picked.push(...pool.slice(0, a.mock))
    }
    // top up from any area when an area has fewer questions than its share
    if (picked.length < CERT_EXAM.questions) {
      const rest = shuffled(
        BANK.questions.filter((q) => !picked.includes(q)),
        this.rng,
      )
      picked.push(...rest.slice(0, CERT_EXAM.questions - picked.length))
    }
    return {
      mockId: crypto.randomUUID(),
      minutes: CERT_EXAM.minutes,
      questions: shuffled(picked, this.rng).map(questionView),
    }
  }

  submitMock(mockId: string, ids: string[], answers: Record<string, number[]>, seconds: number): CertMockResult {
    const qs = [...new Set(ids)].map((id) => BY_ID.get(id)).filter((q): q is CertQuestion => !!q)
    if (!qs.length) throw new UserError('invalid', 'Bài thi không có câu hỏi hợp lệ.')
    const prior = this.state()
    if (prior.mocks.some((r) => r.content_ref === `mock:${mockId}`))
      throw new UserError('invalid', 'Bài thi này đã được nộp.')
    const results: Record<string, boolean> = {}
    const review = qs.map((q) => {
      const given = [...new Set(answers[q.id] ?? [])].filter((i) => i >= 0 && i < q.options.length)
      const correct = sameSet(given, q.answers)
      results[q.id] = correct
      return {
        ...questionView(q),
        correct,
        given,
        answers: q.answers,
        explanation: q.explanation,
        optionsFull: q.options,
      }
    })
    const correct = review.filter((r) => r.correct).length
    const percent = Math.round((correct / qs.length) * 100)
    const passed = percent >= CERT_EXAM.passPercent
    const xp = correct * CERT_XP.mockPerCorrect + (passed ? CERT_XP.mockPassed : 0)
    const attemptId = this.insert(`mock:${mockId}`, `OCP mock exam ${CERT_EXAM.code}`, correct / qs.length, seconds, {
      mockId,
      ids: qs.map((q) => q.id),
      given: Object.fromEntries(review.map((r) => [r.id, r.given])),
      results,
      correct,
      total: qs.length,
      percent,
      passed,
      xp,
    })
    this.logActivity(`Java OCP mock: ${percent}%`, `mock:${mockId}`, seconds)
    return this.mockResult(attemptId, xp)
  }

  /** A finished mock exam with its review. */
  mockResult(attemptId: number, xp?: number): CertMockResult {
    const r = this.k.db.get<Row>(
      'SELECT id, content_ref, details, duration_sec, created_at FROM lesson_attempts WHERE id = ? AND module = ?',
      [attemptId, CERT_MODULE],
    )
    if (!r || !r.content_ref.startsWith('mock:')) throw new UserError('not_found', 'Không tìm thấy bài thi này.')
    const d = parse<{
      ids?: string[]
      given?: Record<string, number[]>
      percent?: number
      passed?: boolean
      xp?: number
    }>(r.details, {})
    const qs = (d.ids ?? []).map((id) => BY_ID.get(id)).filter((q): q is CertQuestion => !!q)
    const review = qs.map((q) => {
      const given = d.given?.[q.id] ?? []
      return {
        ...questionView(q),
        correct: sameSet(given, q.answers),
        given,
        answers: q.answers,
        explanation: q.explanation,
        optionsFull: q.options,
      }
    })
    const correct = review.filter((x) => x.correct).length
    const byArea = CERT_AREAS.map((a) => {
      const inArea = review.filter((x) => x.area === a.id)
      return { id: a.id, title: a.title, correct: inArea.filter((x) => x.correct).length, total: inArea.length }
    }).filter((a) => a.total > 0)
    const percent = d.percent ?? (review.length ? Math.round((correct / review.length) * 100) : 0)
    return {
      attemptId: r.id,
      percent,
      passed: d.passed ?? percent >= CERT_EXAM.passPercent,
      correct,
      total: review.length,
      seconds: r.duration_sec,
      byArea,
      review,
      xp: xp ?? d.xp ?? 0,
      createdAt: r.created_at,
      aiAvailable: this.k.ai.isAvailable(),
    }
  }

  private insert(ref: string, title: string, score: number | null, seconds: number, details: object): number {
    const res = this.k.db.run(
      `INSERT INTO lesson_attempts(module, content_ref, title, score, duration_sec, details, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        CERT_MODULE,
        ref,
        title.slice(0, 200),
        score,
        Math.max(0, Math.round(seconds)),
        JSON.stringify(details),
        this.k.now().toISOString(),
      ],
    )
    return res.lastInsertRowid
  }

  /** The day counts for the streak shared with English (no English XP). */
  private logActivity(title: string, ref: string, seconds: number) {
    const now = this.k.now()
    const minutes = Math.max(1, Math.min(180, Math.round(seconds / 60) || 5))
    this.k.db.run(
      `INSERT INTO activity_log(module, action, title, ref, skill, minutes, xp, date, created_at, score)
       VALUES ('code', 'code_cert', ?, ?, NULL, ?, 0, ?, ?, 1)`,
      [title.slice(0, 200), ref, minutes, localDateKey(now), now.toISOString()],
    )
  }
}

export type { CertAreaId }

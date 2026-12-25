// Thuật ngữ ISTQB (CTFL v4.0.1, định nghĩa tiếng Anh giữ nguyên, CC BY 4.0) và bài luyện thuật ngữ
import crypto from 'node:crypto'
import type { Kernel } from '../../../main/kernel'
import { UserError } from '../../../main/kernel/errors'
import glossaryJson from '../content/glossary.json'
import type { Confidence } from '../shared/analysis'
import type { GlossaryEntry, GlossaryFile } from '../shared/types'
import type {
  GlossaryView,
  TermAnswerResult,
  TermDirection,
  TerminologyAccuracy,
  TermQuizQuestion,
  TermStat,
} from '../shared/views'

// Dữ liệu Glossary đóng gói
export const GLOSSARY = glossaryJson as unknown as GlossaryFile
export const TERM_BY_SLUG = new Map(GLOSSARY.terms.map((t) => [t.slug, t]))

interface AnswerRow {
  slug: string
  correct: number
}

// Thống kê trả lời từng thuật ngữ từ lịch sử luyện
export function termStats(k: Kernel): Map<string, TermStat> {
  const m = new Map<string, TermStat>()
  for (const r of k.db.all<AnswerRow>('SELECT slug, correct FROM istqb_term_answers ORDER BY seq')) {
    const s = m.get(r.slug) ?? { answered: 0, correct: 0, lastWrong: false }
    s.answered++
    if (r.correct) s.correct++
    s.lastWrong = !r.correct
    m.set(r.slug, s)
  }
  return m
}

// Ngưỡng bằng chứng: vài bài luyện chưa nói được gì về cả 97 thuật ngữ
export function termConfidence(answered: number, terms: number): Confidence {
  if (answered < 10) return 'insufficient'
  if (answered < 30 || terms < 15) return 'low'
  if (answered < 80 || terms < 40) return 'moderate'
  return 'high'
}

// Độ chính xác thuật ngữ tổng hợp kèm bằng chứng
export function terminologyAccuracy(k: Kernel): TerminologyAccuracy {
  const stats = termStats(k)
  let answered = 0
  let correct = 0
  for (const s of stats.values()) {
    answered += s.answered
    correct += s.correct
  }
  return {
    answered,
    correct,
    pct: answered ? Math.round((correct / answered) * 100) : null,
    termsPractised: stats.size,
    confidence: termConfidence(answered, stats.size),
    weakest: [...stats.entries()]
      .map(([slug, s]) => ({
        slug,
        name: TERM_BY_SLUG.get(slug)?.name ?? slug,
        wrong: s.answered - s.correct,
        answered: s.answered,
      }))
      .filter((x) => x.wrong > 0)
      .sort((a, b) => b.wrong / b.answered - a.wrong / a.answered || b.wrong - a.wrong)
      .slice(0, 8),
  }
}

// Che thuật ngữ trong chính định nghĩa để bài luyện không lộ đáp án
export function maskTerm(text: string, t: GlossaryEntry): string {
  let out = text
  for (const w of [t.name, t.abbreviation].filter((x) => x && x.length > 1))
    out = out.replace(new RegExp(`\\b${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'gi'), '___')
  return out
}

interface Pending {
  slug: string
  direction: TermDirection
  correctOptionId: string
  options: Map<string, string>
}

// Dịch vụ Glossary: danh sách thuật ngữ và bài luyện thuật ngữ
export class GlossaryService {
  // Câu luyện chưa trả lời trong phiên app này (có giới hạn)
  private readonly pending = new Map<string, Pending>()

  constructor(
    private readonly k: Kernel,
    private readonly rng: () => number = Math.random,
  ) {}

  // Toàn bộ thuật ngữ kèm độ chính xác hiện tại
  glossary(): GlossaryView {
    const stats = termStats(this.k)
    return {
      glossaryVersion: GLOSSARY.glossaryVersion,
      source: GLOSSARY.source,
      licence: GLOSSARY.licence,
      licenceUrl: GLOSSARY.licenceUrl,
      retrieved: GLOSSARY.retrieved,
      terms: GLOSSARY.terms.map((t) => ({
        ...t,
        stat: stats.get(t.slug) ?? { answered: 0, correct: 0, lastWrong: false },
      })),
      accuracy: terminologyAccuracy(this.k),
    }
  }

  // Xáo trộn ngẫu nhiên một mảng
  private shuffle<T>(xs: T[]): T[] {
    const a = [...xs]
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(this.rng() * (i + 1))
      ;[a[i], a[j]] = [a[j]!, a[i]!]
    }
    return a
  }

  // Bài luyện gồm count thuật ngữ: sai lần trước, chưa luyện, rồi phần còn lại
  quiz(input: { count: number; chapter?: number; slugs?: string[] }): TermQuizQuestion[] {
    const stats = termStats(this.k)
    let pool = GLOSSARY.terms.filter((t) => !input.chapter || t.chapters.includes(input.chapter))
    if (input.slugs?.length) pool = pool.filter((t) => input.slugs!.includes(t.slug))
    if (!pool.length) throw new UserError('not_found', 'Không có thuật ngữ nào khớp bộ lọc.')
    const rank = (t: GlossaryEntry) => {
      const s = stats.get(t.slug)
      if (s?.lastWrong) return 0
      if (!s) return 1
      return 2 + s.correct / s.answered
    }
    const picked = this.shuffle(pool)
      .sort((a, b) => rank(a) - rank(b))
      .slice(0, Math.max(1, Math.min(20, input.count)))
    if (this.pending.size > 400) this.pending.clear()
    return this.shuffle(picked).map((t) => {
      const direction: TermDirection = this.rng() < 0.5 ? 'def2term' : 'term2def'
      const near = t.confusedWith.map((c) => TERM_BY_SLUG.get(c.slug)).filter((x): x is GlossaryEntry => !!x)
      const sameChapter = this.shuffle(
        GLOSSARY.terms.filter((o) => o.slug !== t.slug && o.chapters.some((c) => t.chapters.includes(c))),
      )
      const others = this.shuffle(GLOSSARY.terms.filter((o) => o.slug !== t.slug))
      const distractors: GlossaryEntry[] = []
      for (const d of [...near, ...sameChapter, ...others])
        if (distractors.length < 3 && d.slug !== t.slug && !distractors.some((x) => x.slug === d.slug))
          distractors.push(d)
      const choices = this.shuffle([t, ...distractors])
      const options = choices.map((c) => ({
        id: crypto.randomUUID().slice(0, 8),
        slug: c.slug,
        text: direction === 'def2term' ? c.name : maskTerm(c.definition, c),
      }))
      const qid = crypto.randomUUID()
      this.pending.set(qid, {
        slug: t.slug,
        direction,
        correctOptionId: options.find((o) => o.slug === t.slug)!.id,
        options: new Map(options.map((o) => [o.id, o.slug])),
      })
      return {
        qid,
        direction,
        prompt: direction === 'def2term' ? maskTerm(t.definition, t) : t.name,
        options: options.map((o) => ({ id: o.id, text: o.text })),
      }
    })
  }

  answer(input: { qid: string; optionId: string }): TermAnswerResult {
    const p = this.pending.get(input.qid)
    if (!p) throw new UserError('expired', 'Câu này đã hết hạn – hãy bắt đầu lượt luyện mới.')
    const chosen = p.options.get(input.optionId)
    if (!chosen) throw new UserError('bad_option', 'Phương án không hợp lệ.')
    this.pending.delete(input.qid)
    const correct = input.optionId === p.correctOptionId
    this.k.db.run(
      'INSERT INTO istqb_term_answers (slug, direction, chosen, correct, created_at,novel) VALUES (?, ?, ?, ?, ?, NOT EXISTS(SELECT 1 FROM istqb_term_answers WHERE slug=? AND direction=?))',
      [p.slug, p.direction, chosen, correct ? 1 : 0, this.k.now().toISOString(), p.slug, p.direction],
    )
    return { correct, correctOptionId: p.correctOptionId, term: TERM_BY_SLUG.get(p.slug)! }
  }
}

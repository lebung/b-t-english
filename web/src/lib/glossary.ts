// Thuật ngữ ISTQB trên điện thoại: tra cứu và luyện thuật ngữ như desktop (src/modules/istqb/main/glossary.ts)
// Câu trả lời ghi thành dòng istqb_term_answers, nên thống kê thuật ngữ chung giữa các máy
import glossaryJson from '@modules/istqb/content/glossary.json'
import type { Confidence } from '@modules/istqb/shared/analysis'
import type { GlossaryEntry, GlossaryFile } from '@modules/istqb/shared/types'
import type { TermDirection, TerminologyAccuracy, TermStat } from '@modules/istqb/shared/views'
import type { PushRow, SyncCache } from './sync'

export const GLOSSARY = glossaryJson as unknown as GlossaryFile
export const TERM_BY_SLUG = new Map(GLOSSARY.terms.map((t) => [t.slug, t]))

// Thống kê trả lời từng thuật ngữ từ lịch sử luyện (mọi máy)
export function termStats(cache: SyncCache | null): Map<string, TermStat> {
  const rows = Object.values(cache?.rows.istqb_term_answers ?? {})
    .filter((r) => !r.deleted && typeof r.data.slug === 'string')
    .map((r) => ({
      slug: String(r.data.slug),
      correct: Number(r.data.correct) === 1 || r.data.correct === true,
      at: String(r.data.created_at ?? ''),
    }))
    .sort((a, b) => a.at.localeCompare(b.at))
  const m = new Map<string, TermStat>()
  for (const r of rows) {
    const s = m.get(r.slug) ?? { answered: 0, correct: 0, lastWrong: false }
    s.answered++
    if (r.correct) s.correct++
    s.lastWrong = !r.correct
    m.set(r.slug, s)
  }
  return m
}

// Ngưỡng bằng chứng như desktop
export function termConfidence(answered: number, terms: number): Confidence {
  if (answered < 10) return 'insufficient'
  if (answered < 30 || terms < 15) return 'low'
  if (answered < 80 || terms < 40) return 'moderate'
  return 'high'
}

// Độ chính xác thuật ngữ tổng hợp
export function terminologyAccuracy(stats: Map<string, TermStat>): TerminologyAccuracy {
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

export interface TermQuestion {
  slug: string
  direction: TermDirection
  prompt: string
  options: { slug: string; text: string }[]
}

const shuffle = <T>(xs: T[], rng: () => number): T[] => {
  const a = [...xs]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    ;[a[i], a[j]] = [a[j]!, a[i]!]
  }
  return a
}

// Bài luyện: thuật ngữ sai lần trước, chưa luyện, rồi phần còn lại; nhiễu ưu tiên thuật ngữ dễ nhầm, cùng chương
export function buildTermQuiz(
  stats: Map<string, TermStat>,
  opts: { count: number; chapter?: number | null; slugs?: string[] },
  rng: () => number = Math.random,
): TermQuestion[] {
  let pool = GLOSSARY.terms.filter((t) => !opts.chapter || t.chapters.includes(opts.chapter))
  if (opts.slugs?.length) pool = pool.filter((t) => opts.slugs!.includes(t.slug))
  const rank = (t: GlossaryEntry) => {
    const s = stats.get(t.slug)
    if (s?.lastWrong) return 0
    if (!s) return 1
    return 2 + s.correct / s.answered
  }
  const picked = shuffle(pool, rng)
    .sort((a, b) => rank(a) - rank(b))
    .slice(0, Math.max(1, Math.min(20, opts.count)))
  return shuffle(picked, rng).map((t) => {
    const direction: TermDirection = rng() < 0.5 ? 'def2term' : 'term2def'
    const near = t.confusedWith.map((c) => TERM_BY_SLUG.get(c.slug)).filter((x): x is GlossaryEntry => !!x)
    const sameChapter = shuffle(
      GLOSSARY.terms.filter((o) => o.slug !== t.slug && o.chapters.some((c) => t.chapters.includes(c))),
      rng,
    )
    const others = shuffle(
      GLOSSARY.terms.filter((o) => o.slug !== t.slug),
      rng,
    )
    const distractors: GlossaryEntry[] = []
    for (const d of [...near, ...sameChapter, ...others])
      if (distractors.length < 3 && d.slug !== t.slug && !distractors.some((x) => x.slug === d.slug))
        distractors.push(d)
    return {
      slug: t.slug,
      direction,
      prompt: direction === 'def2term' ? maskTerm(t.definition, t) : t.name,
      options: shuffle([t, ...distractors], rng).map((c) => ({
        slug: c.slug,
        text: direction === 'def2term' ? c.name : maskTerm(c.definition, c),
      })),
    }
  })
}

// Dòng đồng bộ cho một câu trả lời thuật ngữ
export function termAnswerRow(q: TermQuestion, chosen: string, now: Date, uuid: () => string): PushRow {
  const at = now.toISOString()
  return {
    tbl: 'istqb_term_answers',
    row_key: `web:${uuid()}`,
    data: { slug: q.slug, direction: q.direction, chosen, correct: chosen === q.slug ? 1 : 0, created_at: at },
    deleted: false,
    client_updated_at: at,
  }
}

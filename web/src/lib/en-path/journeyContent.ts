// Nội dung lớn của lộ trình (đề xếp lớp, giáo trình Sprigo, thư viện bài): chỉ tải khi màn journey cần
// Chỉ các màn trong screens/en/journey import file này (tách chunk riêng, không vào bundle chính)
import type { AssessmentItem, Cefr } from '@shared/content'
import { AssessmentItemSchema, CEFR_LEVELS } from '@shared/content'
import type { CefrWord, SyllabusPack } from '@shared/packs'
import { SyllabusPackSchema } from '@shared/packs'
import { vocabularyItems } from '@core/vocabItems'
import { countWords } from '@core/text'
import type { LibraryItem } from '@core/roadmap'

const def = <T>(m: unknown): T => ((m as { default?: unknown }).default ?? m) as T

// Mỗi bộ tải một lần cho cả phiên; lỗi (mạng) thì lần sau thử lại
function once<T>(load: () => Promise<T>): () => Promise<T> {
  let p: Promise<T> | null = null
  return () => {
    if (!p)
      p = load().catch((e: unknown) => {
        p = null
        throw e
      })
    return p
  }
}

// Gói từ CEFR (nghĩa Việt, ví dụ), dễ và thường gặp trước như ContentRegistry.cefrWords
export interface CefrIndex {
  words: CefrWord[]
  lookup(word: string): CefrWord | null
}

export const loadCefrWords = once(async (): Promise<CefrIndex> => {
  const m = def<{ words?: unknown }>(await import('@content/packs/cefr-vocab/words.json'))
  const words = (Array.isArray(m.words) ? m.words : []).filter(
    (w): w is CefrWord =>
      !!w &&
      typeof (w as CefrWord).w === 'string' &&
      CEFR_LEVELS.includes((w as CefrWord).cefr) &&
      Array.isArray((w as CefrWord).vi) &&
      Array.isArray((w as CefrWord).pos),
  )
  const index = new Map<string, CefrWord>()
  for (const w of words)
    for (const k of [w.w, ...(w.variants ?? [])]) if (!index.has(k.toLowerCase())) index.set(k.toLowerCase(), w)
  return { words, lookup: (word) => index.get(word.trim().toLowerCase()) ?? null }
})

// Câu xếp lớp đi kèm (assessment.json), bỏ câu sai schema
export const loadAssessmentItems = once(async (): Promise<AssessmentItem[]> => {
  const list = def<unknown[]>(await import('@content/assessment.json'))
  return (Array.isArray(list) ? list : []).flatMap((x) => {
    const p = AssessmentItemSchema.safeParse(x)
    return p.success ? [p.data] : []
  })
})

// Ngân hàng câu xếp lớp đầy đủ: câu đi kèm + câu từ vựng sinh từ danh sách CEFR (như desktop)
export const loadAssessmentBank = once(async (): Promise<AssessmentItem[]> => {
  const [items, cefr] = await Promise.all([loadAssessmentItems(), loadCefrWords()])
  return [...items, ...vocabularyItems(cefr.words)]
})

export interface CourseContent {
  syllabus: SyllabusPack
  meta: { source: string; license: string }
}

// Giáo trình Sprigo A1–C2
export const loadSyllabus = once(async (): Promise<CourseContent> => {
  const [s, m] = await Promise.all([
    import('@content/packs/sprigo-en-syllabus/syllabus.json'),
    import('@content/packs/sprigo-en-syllabus/pack.json'),
  ])
  const parsed = SyllabusPackSchema.safeParse(def(s))
  if (!parsed.success) throw new Error('Dữ liệu khóa học bị lỗi. Hãy cập nhật ứng dụng.')
  const meta = def<{ source?: string; license?: string }>(m)
  return {
    syllabus: parsed.data,
    meta: { source: meta.source ?? 'https://github.com/ozerozdas/sprigo', license: meta.license ?? 'MIT' },
  }
})

export interface GrammarTopicLite {
  id: string
  title: string
  cefr: Cefr
  summaryEn?: string
}

export interface WordEntry {
  word: string
  ipa: string
  pos: string
  meaningVi: string
  meaningEn: string
  example: string
  cefr: Cefr | null
}

type Glossary = {
  word?: string
  ipa?: string
  pos?: string
  meaningVi?: string
  meaningEn?: string
  example?: string
  cefr?: string
}
type Raw = Record<string, unknown>

const asCefr = (v: unknown): Cefr | null => ((CEFR_LEVELS as readonly unknown[]).includes(v) ? (v as Cefr) : null)
const list = (v: unknown): Raw[] => (Array.isArray(v) ? (v as Raw[]).filter((x) => !!x && typeof x === 'object') : [])

export interface Library {
  /** Ứng viên cho kế hoạch ngày (như PlanService.library). */
  items: LibraryItem[]
  grammar: GrammarTopicLite[]
  /** Tra từ như ContentRegistry.lookup: từ điển → glossary bài đọc/nghe → gói CEFR. */
  lookup(word: string): WordEntry | null
  /** Bài VOA theo thứ tự của gói. */
  voa: { id: string; title: string }[]
}

const entryOf = (g: Glossary, cefr: Cefr | null): WordEntry => ({
  word: String(g.word ?? ''),
  ipa: String(g.ipa ?? ''),
  pos: String(g.pos ?? ''),
  meaningVi: String(g.meaningVi ?? ''),
  meaningEn: String(g.meaningEn ?? ''),
  example: String(g.example ?? ''),
  cefr: asCefr(g.cefr) ?? cefr,
})

// Thư viện nội dung đi kèm: bài đọc, nghe, ngữ pháp, truyện, đề viết/nói, từ điển, VOA
export const loadLibrary = once(async (): Promise<Library> => {
  const [reading, listening, grammar, cinema, writing, speaking, dictionary, voa, cefr] = await Promise.all([
    import('@content/reading.json').then((m) => list(def(m))),
    import('@content/listening.json').then((m) => list(def(m))),
    import('@content/grammar.json').then((m) => list(def(m))),
    import('@content/cinema.json').then((m) => list(def(m))),
    import('@content/writing-prompts.json').then((m) => list(def(m))),
    import('@content/speaking-prompts.json').then((m) => list(def(m))),
    import('@content/dictionary.json').then((m) => list(def(m))),
    import('@content/packs/voa-lle/lessons.json').then((m) => list(def<{ lessons?: unknown }>(m).lessons)),
    loadCefrWords(),
  ])
  const items: LibraryItem[] = []
  const add = (module: LibraryItem['module'], x: Raw, minutes: number) => {
    const c = asCefr(x.cefr)
    if (typeof x.id === 'string' && typeof x.title === 'string' && c)
      items.push({ module, ref: x.id, title: x.title, cefr: c, minutes })
  }
  for (const p of reading)
    add('reading', p, Math.min(15, Math.max(6, Math.round(countWords(String(p.body ?? '')) / 60) + 4)))
  for (const t of listening) add('listening', t, 10)
  for (const g of grammar) add('grammar', g, 12)
  for (const st of cinema) add('cinema', st, 15)
  for (const w of writing) add('writing', w, Number(w.maxWords) > 150 ? 20 : 12)
  for (const sp of speaking)
    add('speaking', sp, Math.min(15, Math.max(6, Math.round(Number(sp.durationSec ?? 60) / 60) * 3)))

  const dict = new Map<string, WordEntry>()
  for (const d of dictionary) {
    const k = String(d.word ?? '').toLowerCase()
    if (k && !dict.has(k)) dict.set(k, entryOf(d as Glossary, null))
  }
  const glossary = new Map<string, WordEntry>()
  for (const p of reading)
    for (const g of list(p.glossary)) {
      const k = String(g.word ?? '').toLowerCase()
      if (k && !glossary.has(k)) glossary.set(k, entryOf(g as Glossary, null))
    }
  for (const t of listening)
    for (const g of list(t.keyVocabulary)) {
      const k = String(g.word ?? '').toLowerCase()
      if (k && !glossary.has(k)) glossary.set(k, entryOf(g as Glossary, null))
    }
  const lookup = (word: string): WordEntry | null => {
    const key = word.trim().toLowerCase()
    if (!key) return null
    const hit = dict.get(key) ?? glossary.get(key)
    if (hit) return hit
    const c = cefr.lookup(key)
    if (c && c.vi.length)
      return {
        word: c.w,
        ipa: c.ipa ?? '',
        pos: c.pos.join(', '),
        meaningVi: c.vi.join('; '),
        meaningEn: '',
        example: c.ex?.[0]?.en ?? '',
        cefr: c.cefr,
      }
    return null
  }
  return {
    items,
    grammar: grammar.flatMap((g) => {
      const c = asCefr(g.cefr)
      return typeof g.id === 'string' && typeof g.title === 'string' && c
        ? [{ id: g.id, title: g.title, cefr: c, summaryEn: typeof g.summaryEn === 'string' ? g.summaryEn : undefined }]
        : []
    }),
    lookup,
    voa: voa.filter((l) => typeof l.id === 'string').map((l) => ({ id: String(l.id), title: String(l.title ?? l.id) })),
  }
})

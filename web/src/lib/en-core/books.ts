// Sách riêng trên điện thoại (bản trình duyệt của reading/main/bookService.ts)
// Sách, chương và bài AI nằm trong IndexedDB riêng 'lq-en-core' (không đồng bộ, như bảng reading_books của desktop);
// tiến độ chung (activity_log, xp_events, skill_levels, vocabulary, reading_highlights) vẫn ghi vào bảng đồng bộ.
import { addDays, localDateKey } from '@core/dates'
import { cleanInline, readingWpm, textMetrics } from '@core/text'
import type { Cefr, Question } from '@shared/content'
import type { CefrWord } from '@shared/packs'
import { slugify } from '@modules/reading/main/lib'
import { hardWords } from '@modules/reading/main/bookWords'
import {
  BOOK_GOAL_DEFAULT,
  BOOK_GOAL_MAX,
  bookPassageId,
  splitParagraphs,
  type BookDay,
  type BookGoal,
  type BookNote,
  type BookNotebook,
  type BookSavedWord,
  type BookSearchHit,
  type BookSearchResult,
  type BookStats,
  type BookSummary,
  type BookWord,
} from '@modules/reading/contract'
import type { PushRow, SyncCache } from '../sync'
import { activity, n, newKey, rowsOf, s, skillProgress, strList, type SkillLevelView } from './common'
import type { StoredPassage } from './reading'
import { highlightsOf } from './reading'
import { saveWordRows } from './vocab'
import type { ParsedBook } from './bookParse'

export const MAX_BOOKS = 40
export const MAX_COUNTED_WPM = 600
export const MAX_SEARCH_HITS = 60

export interface BookRecord {
  id: string
  title: string
  author: string
  language: string
  format: 'epub' | 'txt'
  cefr: Cefr
  words: number
  chapters: number
  truncated: boolean
  lastChapter: number
  lastOpenedAt: string | null
  createdAt: string
}

export interface ChapterRecord {
  bookId: string
  idx: number
  title: string
  words: number
  completedAt: string | null
  seconds: number | null
  wpm: number | null
  quizCorrect: number | null
  quizTotal: number | null
  position: number | null
}

export interface BodyRecord {
  bookId: string
  idx: number
  body: string
  quiz: Question[] | null
}

// ---------- IndexedDB ----------

const DB_NAME = 'lq-en-core'
let dbPromise: Promise<IDBDatabase> | null = null

function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise
  dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('Trình duyệt không hỗ trợ lưu sách trên máy.'))
      return
    }
    const req = indexedDB.open(DB_NAME, 1)
    req.onupgradeneeded = () => {
      const db = req.result
      if (!db.objectStoreNames.contains('books')) db.createObjectStore('books', { keyPath: 'id' })
      if (!db.objectStoreNames.contains('chapters')) db.createObjectStore('chapters', { keyPath: ['bookId', 'idx'] })
      if (!db.objectStoreNames.contains('bodies')) db.createObjectStore('bodies', { keyPath: ['bookId', 'idx'] })
      if (!db.objectStoreNames.contains('passages')) db.createObjectStore('passages', { keyPath: 'id' })
      if (!db.objectStoreNames.contains('kv')) db.createObjectStore('kv')
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error ?? new Error('Không mở được kho sách trên máy.'))
  }).catch((e: unknown) => {
    dbPromise = null
    throw e
  })
  return dbPromise
}

type Store = 'books' | 'chapters' | 'bodies' | 'passages' | 'kv'

const done = <T>(req: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error ?? new Error('Lỗi kho sách'))
  })

async function tx<T>(stores: Store[], mode: IDBTransactionMode, fn: (t: IDBTransaction) => Promise<T> | T): Promise<T> {
  const db = await openDb()
  const t = db.transaction(stores, mode)
  const finished = new Promise<void>((resolve, reject) => {
    t.oncomplete = () => resolve()
    t.onerror = () => reject(t.error ?? new Error('Lỗi kho sách'))
    t.onabort = () => reject(t.error ?? new Error('Lưu sách bị huỷ (có thể máy hết dung lượng).'))
  })
  const out = await fn(t)
  await finished
  return out
}

const bookRange = (id: string) => IDBKeyRange.bound([id, 0], [id, Number.MAX_SAFE_INTEGER])

export const bookDb = {
  books: () => tx(['books'], 'readonly', (t) => done(t.objectStore('books').getAll() as IDBRequest<BookRecord[]>)),
  book: (id: string) =>
    tx(['books'], 'readonly', (t) => done(t.objectStore('books').get(id) as IDBRequest<BookRecord | undefined>)),
  chapters: (id?: string) =>
    tx(['chapters'], 'readonly', (t) =>
      done(t.objectStore('chapters').getAll(id ? bookRange(id) : undefined) as IDBRequest<ChapterRecord[]>),
    ),
  bodies: (id: string) =>
    tx(['bodies'], 'readonly', (t) => done(t.objectStore('bodies').getAll(bookRange(id)) as IDBRequest<BodyRecord[]>)),
  body: (id: string, idx: number) =>
    tx(['bodies'], 'readonly', (t) =>
      done(t.objectStore('bodies').get([id, idx]) as IDBRequest<BodyRecord | undefined>),
    ),
  putBook: (b: BookRecord) => tx(['books'], 'readwrite', (t) => void t.objectStore('books').put(b)),
  putChapter: (c: ChapterRecord) => tx(['chapters'], 'readwrite', (t) => void t.objectStore('chapters').put(c)),
  putBody: (b: BodyRecord) => tx(['bodies'], 'readwrite', (t) => void t.objectStore('bodies').put(b)),
  // Thêm sách cùng mọi chương trong một giao dịch
  add: (book: BookRecord, chapters: ChapterRecord[], bodies: BodyRecord[]) =>
    tx(['books', 'chapters', 'bodies'], 'readwrite', (t) => {
      t.objectStore('books').put(book)
      for (const c of chapters) t.objectStore('chapters').put(c)
      for (const b of bodies) t.objectStore('bodies').put(b)
    }),
  remove: (id: string) =>
    tx(['books', 'chapters', 'bodies'], 'readwrite', (t) => {
      t.objectStore('books').delete(id)
      t.objectStore('chapters').delete(bookRange(id))
      t.objectStore('bodies').delete(bookRange(id))
    }),
  passages: () =>
    tx(['passages'], 'readonly', async (t) =>
      ((await done(t.objectStore('passages').getAll())) as (StoredPassage & { id: string })[]).map((p) => ({
        passage: p.passage,
        createdAt: p.createdAt,
      })),
    ),
  putPassage: (p: StoredPassage) =>
    tx(['passages'], 'readwrite', (t) => void t.objectStore('passages').put({ id: p.passage.id, ...p })),
  deletePassage: (id: string) => tx(['passages'], 'readwrite', (t) => void t.objectStore('passages').delete(id)),
  goal: () => tx(['kv'], 'readonly', async (t) => toGoal(await done(t.objectStore('kv').get('reading.dailyGoal')))),
  setGoal: (g: BookGoal) =>
    tx(['kv'], 'readwrite', (t) => void t.objectStore('kv').put({ kind: g.kind, value: g.value }, 'reading.dailyGoal')),
}

// Mục tiêu hợp lệ hoặc mặc định
export function toGoal(raw: unknown): BookGoal {
  if (raw && typeof raw === 'object') {
    const o = raw as Record<string, unknown>
    const kind = o.kind === 'chapters' ? 'chapters' : o.kind === 'minutes' ? 'minutes' : null
    const value = Number(o.value)
    if (kind && Number.isInteger(value) && value >= 1 && value <= BOOK_GOAL_MAX[kind]) return { kind, value }
  }
  return { ...BOOK_GOAL_DEFAULT }
}

// ---------- nhập sách ----------

// Bản ghi sách mới từ kết quả phân tích (BookService.import); trùng tên + số từ thì báo đã có
export function newBookRecords(
  parsed: ParsedBook,
  existing: BookRecord[],
  now: Date,
): { book: BookRecord; chapters: ChapterRecord[]; bodies: BodyRecord[] } {
  if (existing.length >= MAX_BOOKS)
    throw new Error(`Thư viện đã có ${MAX_BOOKS} cuốn. Hãy xóa bớt sách đã đọc xong rồi nhập tiếp.`)
  const title = cleanInline(parsed.title, 200) || 'Untitled book'
  const author = cleanInline(parsed.author, 200)
  const words = parsed.chapters.reduce((a, c) => a + c.words, 0)
  if (existing.some((b) => b.title === title && b.words === words))
    throw new Error('Sách này đã có trong thư viện của bạn.')
  // ước lượng trình độ từ giữa sách (phần đầu/cuối không điển hình)
  const mid = Math.floor(parsed.chapters.length / 2)
  let sample = ''
  for (let i = mid; i < parsed.chapters.length && sample.length < 20_000; i++)
    sample += `${parsed.chapters[i]?.body}\n\n`
  for (let i = mid - 1; i >= 0 && sample.length < 20_000; i--) sample += `${parsed.chapters[i]?.body}\n\n`
  const cefr = textMetrics(sample.slice(0, 20_000)).heuristicCefr
  const base = `bk-${slugify(title, 40) || 'book'}`
  const ids = new Set(existing.map((b) => b.id))
  let id = base
  for (let k = 2; ids.has(id); k++) id = `${base}-${k}`
  const book: BookRecord = {
    id,
    title,
    author,
    language: parsed.language,
    format: parsed.format,
    cefr,
    words,
    chapters: parsed.chapters.length,
    truncated: parsed.truncated,
    lastChapter: 0,
    lastOpenedAt: null,
    createdAt: now.toISOString(),
  }
  const chapters = parsed.chapters.map((c, idx) => ({
    bookId: id,
    idx,
    title: cleanInline(c.title, 200) || `Chapter ${idx + 1}`,
    words: c.words,
    completedAt: null,
    seconds: null,
    wpm: null,
    quizCorrect: null,
    quizTotal: null,
    position: null,
  }))
  const bodies = parsed.chapters.map((c, idx) => ({ bookId: id, idx, body: c.body, quiz: null }))
  return { book, chapters, bodies }
}

// ---------- tóm tắt, thống kê ----------

export function summarizeBook(b: BookRecord, chapters: ChapterRecord[]): BookSummary {
  const mine = chapters.filter((c) => c.bookId === b.id && c.completedAt)
  return {
    id: b.id,
    title: b.title,
    author: b.author,
    language: b.language,
    format: b.format,
    cefr: b.cefr,
    words: b.words,
    chapters: b.chapters,
    chaptersDone: mine.length,
    wordsRead: mine.reduce((a, c) => a + c.words, 0),
    truncated: b.truncated,
    lastChapter: b.lastChapter,
    lastOpenedAt: b.lastOpenedAt,
    createdAt: b.createdAt,
  }
}

// Sách mới mở trước
export const sortBooks = (books: BookSummary[]) =>
  [...books].sort(
    (a, b) => (b.lastOpenedAt ?? b.createdAt).localeCompare(a.lastOpenedAt ?? a.createdAt) || a.id.localeCompare(b.id),
  )

// Thống kê đọc: tổng, tuần này, 14 ngày, mục tiêu, chuỗi (BookService.stats)
export function bookStats(books: BookRecord[], chapters: ChapterRecord[], goal: BookGoal, now: Date): BookStats {
  const read = chapters.filter((c) => c.completedAt)
  const finished = books.filter(
    (b) => b.chapters > 0 && chapters.filter((c) => c.bookId === b.id && c.completedAt).length >= b.chapters,
  ).length
  const seconds = read.reduce((a, c) => a + (c.seconds ?? 0), 0)
  const timedWords = read.reduce((a, c) => a + ((c.seconds ?? 0) > 0 ? c.words : 0), 0)
  const since = new Date(now.getTime() - 7 * 86_400_000).toISOString()
  const week = read.filter((c) => (c.completedAt ?? '') >= since)
  const quizzed = chapters.filter((c) => c.quizTotal !== null)
  const perDay = new Map<string, { words: number; chapters: number; seconds: number }>()
  for (const c of read) {
    const key = localDateKey(new Date(c.completedAt as string))
    const d = perDay.get(key) ?? { words: 0, chapters: 0, seconds: 0 }
    d.words += c.words
    d.chapters += 1
    d.seconds += c.seconds ?? 0
    perDay.set(key, d)
  }
  const today = localDateKey(now)
  const days: BookDay[] = Array.from({ length: 14 }, (_, i) => {
    const date = addDays(today, i - 13)
    const d = perDay.get(date) ?? { words: 0, chapters: 0, seconds: 0 }
    const minutes = Math.round(d.seconds / 60)
    const met = (goal.kind === 'minutes' ? minutes : d.chapters) >= goal.value
    return { date, words: d.words, chapters: d.chapters, minutes, met }
  })
  const readToday = perDay.has(today)
  let streak = 0
  for (let d = readToday ? today : addDays(today, -1); perDay.has(d); d = addDays(d, -1)) streak++
  return {
    books: books.length,
    booksFinished: finished,
    chaptersRead: read.length,
    wordsRead: read.reduce((a, c) => a + c.words, 0),
    minutes: Math.round(seconds / 60),
    averageWpm: seconds > 0 ? Math.round((timedWords / seconds) * 60) : null,
    chaptersThisWeek: week.length,
    wordsThisWeek: week.reduce((a, c) => a + c.words, 0),
    quizCorrect: quizzed.reduce((a, c) => a + (c.quizCorrect ?? 0), 0),
    quizTotal: quizzed.reduce((a, c) => a + (c.quizTotal ?? 0), 0),
    days,
    goal,
    goalMet: days.at(-1)?.met ?? false,
    streak,
    readToday,
  }
}

// ---------- hoàn thành chương, quiz ----------

export interface ChapterDone {
  rows: PushRow[]
  chapter: ChapterRecord
  book: BookRecord
  seconds: number
  wpm: number
  firstTime: boolean
  tooFast: boolean
  xp: number
  next: number | null
}

// Hoàn thành chương (BookService.complete): XP và kỹ năng chỉ lần đầu và khi không đọc lướt
export function completeChapter(
  cache: SyncCache | null,
  book: BookRecord,
  chapter: ChapterRecord,
  secondsIn: number,
  now: Date,
  uuid: () => string = newKey,
): ChapterDone {
  const seconds = Math.max(1, Math.round(secondsIn))
  const wpm = readingWpm(chapter.words, seconds)
  const firstTime = chapter.completedAt === null
  const tooFast = wpm > MAX_COUNTED_WPM
  const next = chapter.idx + 1 < book.chapters ? chapter.idx + 1 : null
  const nowIso = now.toISOString()
  const rows: PushRow[] = []
  let c = { ...chapter }
  let xp = 0
  if (firstTime && !tooFast) {
    c = { ...c, completedAt: nowIso, seconds, wpm }
    const act = activity(
      {
        type: 'reading_done',
        module: 'reading',
        skill: 'reading',
        minutes: Math.round((seconds / 60) * 10) / 10,
        ref: bookPassageId(book.id, chapter.idx),
        title: `${book.title} – ${chapter.title}`.slice(0, 200),
      },
      now,
      uuid,
    )
    rows.push(...act)
    xp = n(act[1]?.data.amount)
    rows.push(skillProgress(cache, 'reading', Math.round(Math.min(1.5, 0.3 + chapter.words / 3000) * 10) / 10, now).row)
  } else if (!firstTime && !tooFast && (c.wpm === null || wpm > c.wpm)) c = { ...c, seconds, wpm }
  if (!tooFast) c.position = null
  return {
    rows,
    chapter: c,
    book: { ...book, lastChapter: next ?? chapter.idx, lastOpenedAt: nowIso },
    seconds,
    wpm,
    firstTime,
    tooFast,
    xp,
    next,
  }
}

// Câu hỏi AI (reading.chapterQuiz) thành câu hỏi lưu cùng chương
export function chapterQuestions(
  bookId: string,
  idx: number,
  list: { prompt: string; options: string[]; answerIndex: number; explanationVi: string }[],
): Question[] {
  return list.map((q, i) => ({
    id: `${bookPassageId(bookId, idx)}-q${i + 1}`,
    type: 'mcq',
    prompt: q.prompt,
    options: q.options,
    answerIndex: q.answerIndex,
    explanation: q.explanationVi,
  }))
}

export interface QuizChecked {
  rows: PushRow[]
  chapter: ChapterRecord
  correct: boolean[]
  score: number
  total: number
  firstTime: boolean
  skill: SkillLevelView | null
}

// Chấm quiz chương; chỉ lần đầu mới tăng kỹ năng (BookService.checkQuiz)
export function checkChapterQuiz(
  cache: SyncCache | null,
  chapter: ChapterRecord,
  questions: Question[],
  answers: number[],
  now: Date,
): QuizChecked {
  const correct = questions.map((q, i) => answers[i] === q.answerIndex)
  const score = correct.filter(Boolean).length
  const total = questions.length
  const firstTime = chapter.quizTotal === null
  const rows: PushRow[] = []
  let skill: SkillLevelView | null = null
  if (firstTime && total > 0) {
    const p = skillProgress(cache, 'reading', Math.round((0.3 + (1.2 * score) / total) * 10) / 10, now)
    rows.push(p.row)
    skill = p.level
  }
  return {
    rows,
    chapter: { ...chapter, quizCorrect: score, quizTotal: total },
    correct,
    score,
    total,
    firstTime,
    skill,
  }
}

// Từ khó của chương lưu vào kho từ kèm câu chứa từ (BookService.saveHardWords)
export function hardWordRows(
  cache: SyncCache | null,
  bookId: string,
  idx: number,
  text: string,
  words: BookWord[],
  now: Date,
  uuid: () => string = newKey,
): { rows: PushRow[]; saved: number; total: number } {
  const rows: PushRow[] = []
  let saved = 0
  const sentences = text.replace(/\s+/g, ' ').split(/(?<=[.!?…])\s+/)
  for (const w of words) {
    const form = w.form.replace(/[^a-z'’-]/gi, '')
    const sentence = form ? sentences.find((x) => new RegExp(`\\b${form}\\b`, 'i').test(x)) : undefined
    const res = saveWordRows(
      cache,
      {
        word: w.word,
        ipa: w.ipa ?? undefined,
        pos: w.pos ?? undefined,
        meaningVi: w.vi.join('; '),
        examples: sentence ? [sentence.slice(0, 300)] : [],
        sourceModule: 'reading',
        sourceRef: bookPassageId(bookId, idx),
        cefr: w.cefr,
      },
      now,
      uuid,
    )
    rows.push(...res.rows)
    if (res.created) saved++
  }
  return { rows, saved, total: words.length }
}

// Từ khó (cao hơn trình độ) bằng gói CEFR
export const chapterHardWords = (
  body: string,
  lookup: (w: string) => CefrWord | null,
  level: Cefr,
  limit = 12,
): BookWord[] => hardWords(body, lookup, level, limit)

// Đoạn kẹp sách hợp lệ (savePosition): 0 = từ đầu → null
export const clampPosition = (body: string, para: number) => {
  const last = Math.max(0, splitParagraphs(body).length - 1)
  return Math.min(Math.max(0, Math.round(para)), last) || null
}

// ---------- tìm kiếm, sổ tay ----------

const collapse = (t: string) => t.replace(/\s+/g, ' ').trim()
const isLetter = (ch: string | undefined) => !!ch && /[\p{L}\p{N}]/u.test(ch)

function matchesAt(lower: string, needle: string): number[] {
  const out: number[] = []
  for (let at = lower.indexOf(needle); at >= 0; at = lower.indexOf(needle, at + needle.length))
    if (!isLetter(needle[0]) || !isLetter(lower[at - 1])) out.push(at)
  return out
}

function snippet(text: string, at: number, len: number): Pick<BookSearchHit, 'before' | 'match' | 'after'> {
  const SNIPPET = 70
  let start = Math.max(0, at - SNIPPET)
  if (start > 0) {
    const sp = text.indexOf(' ', start)
    start = sp >= 0 && sp < at ? sp + 1 : start
  }
  let end = Math.min(text.length, at + len + SNIPPET)
  if (end < text.length) {
    const sp = text.lastIndexOf(' ', end)
    end = sp > at + len ? sp : end
  }
  return {
    before: (start > 0 ? '…' : '') + text.slice(start, at),
    match: text.slice(at, at + len),
    after: text.slice(at + len, end) + (end < text.length ? '…' : ''),
  }
}

// Tìm từ/cụm trong cả sách (khớp đầu từ, tối đa 60 kết quả)
export function searchBook(chapters: { idx: number; title: string; body: string }[], query: string): BookSearchResult {
  const q = collapse(query)
  const needle = q.toLowerCase()
  const hits: BookSearchHit[] = []
  let total = 0
  let inChapters = 0
  if (needle.length < 2) return { query: q, hits, total, chapters: 0 }
  for (const c of [...chapters].sort((a, b) => a.idx - b.idx)) {
    let found = false
    splitParagraphs(c.body).forEach((p, para) => {
      const text = collapse(p)
      const lower = text.toLowerCase()
      const shown = lower.length === text.length ? text : lower
      for (const at of matchesAt(lower, needle)) {
        total++
        found = true
        if (hits.length < MAX_SEARCH_HITS)
          hits.push({ idx: c.idx, chapterTitle: c.title, para, ...snippet(shown, at, needle.length) })
      }
    })
    if (found) inChapters++
  }
  return { query: q, hits, total, chapters: inChapters }
}

// Sổ tay sách: highlight/ghi chú theo chương và từ đã lưu từ sách (BookService.notebook)
export function bookNotebook(
  cache: SyncCache | null,
  book: BookSummary,
  chapters: { idx: number; title: string; body: string }[],
  now: Date,
): BookNotebook {
  const byIdx = new Map(chapters.map((c) => [c.idx, c]))
  const prefix = `book:${book.id}:`
  const idxOf = (ref: string) => {
    const rest = ref.slice(prefix.length)
    return ref.startsWith(prefix) && /^\d+$/.test(rest) && byIdx.has(Number(rest)) ? Number(rest) : -1
  }
  const paragraphs = new Map<number, string[]>()
  const paraOf = (idx: number, text: string) => {
    if (!paragraphs.has(idx))
      paragraphs.set(
        idx,
        splitParagraphs(byIdx.get(idx)?.body ?? '').map((p) => collapse(p).toLowerCase()),
      )
    const head = collapse(text).toLowerCase().slice(0, 60)
    return Math.max(0, paragraphs.get(idx)?.findIndex((p) => p.includes(head)) ?? 0)
  }
  const notes: (BookNote & { key: string })[] = highlightsOf(cache, undefined, prefix)
    .flatMap((h, i) => {
      const idx = idxOf(h.passageId)
      if (idx < 0) return []
      return [
        {
          id: i,
          key: h.key,
          passageId: h.passageId,
          text: h.text,
          note: h.note,
          color: h.color,
          createdAt: h.createdAt,
          idx,
          chapterTitle: byIdx.get(idx)?.title ?? '',
          para: paraOf(idx, h.text),
        },
      ]
    })
    .sort((a, b) => a.idx - b.idx || a.para - b.para || a.id - b.id)
  const nowIso = now.toISOString()
  const words: (BookSavedWord & { key: string })[] = rowsOf(cache, 'vocabulary')
    .filter(([, d]) => d.source_module === 'reading' && s(d.source_ref).startsWith(prefix))
    .flatMap(([key, d], i) => {
      const idx = idxOf(s(d.source_ref))
      if (idx < 0) return []
      const r = cache?.rows.review_schedules?.[key]
      const sched = r && !r.deleted ? r.data : null
      return [
        {
          id: i,
          key,
          word: s(d.word, key),
          ipa: s(d.ipa),
          meaningVi: s(d.meaning_vi),
          example: strList(d.examples)[0] ?? '',
          idx,
          chapterTitle: byIdx.get(idx)?.title ?? '',
          state: (['new', 'learning', 'review', 'relearning'].includes(s(sched?.state))
            ? s(sched?.state)
            : 'new') as BookSavedWord['state'],
          dueAt: s(sched?.due_at, nowIso),
        },
      ]
    })
    .sort((a, b) => a.idx - b.idx || a.word.localeCompare(b.word))
  return { book, notes, words, wordsDue: words.filter((w) => w.dueAt <= nowIso).length }
}

// Số từ của sách đến hạn ôn
export function bookWordsDue(cache: SyncCache | null, bookId: string, now: Date): number {
  const prefix = `book:${bookId}:`
  const nowIso = now.toISOString()
  return rowsOf(cache, 'vocabulary').filter(([key, d]) => {
    if (d.source_module !== 'reading' || !s(d.source_ref).startsWith(prefix)) return false
    const r = cache?.rows.review_schedules?.[key]
    return !!r && !r.deleted && s(r.data.due_at) <= nowIso
  }).length
}

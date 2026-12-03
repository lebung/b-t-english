// The learner's own books: import (EPUB / .txt → plain text chapters), table of contents, chapter reading with
// per-chapter progress. Finishing a chapter the first time is a normal reading activity (XP, streak, quests).
import { addDays, localDateKey } from '@core/dates'
import { cleanInline, readingWpm, textMetrics } from '@core/text'
import type { Cefr, Question } from '@shared/content'
import type { SkillLevel } from '@shared/types'
import type { Kernel } from '../../../main/kernel'
import { UserError } from '../../../main/kernel/errors'
import { escapeHtml } from '../../../main/kernel/telegram/format'
import {
  BOOK_GOAL_DEFAULT,
  BOOK_GOAL_MAX,
  BOOK_REMINDER_DEFAULT,
  bookPassageId,
  type BookChapterInfo,
  type BookChapterResult,
  type BookChapterView,
  type BookGoal,
  type BookNote,
  type BookNotebook,
  type BookSavedWord,
  type BookSearchHit,
  type BookSearchResult,
  type BookPhonePage,
  type BookQuiz,
  type BookQuizResult,
  type BookReminder,
  type BookStats,
  type BookSummary,
  type BookView,
  type HighlightColor,
  type ReadingHighlight,
} from '../contract'
import { pageOfParagraph, pagesOf, paragraphOfPage, parseBook, readerParagraphs } from './books'
import { readingWeek } from '../shared/week'
import { weekHtml } from './bookWeek'
import { hardWords } from './bookWords'
import { chapterQuizPrompt, ChapterQuizSchema } from './prompts'
import { slugify } from './lib'

interface BookRow {
  id: string
  title: string
  author: string
  language: string
  format: 'epub' | 'txt'
  cefr: Cefr
  words: number
  chapters: number
  truncated: number
  last_chapter: number
  last_opened_at: string | null
  created_at: string
}

interface ChapterRow {
  idx: number
  title: string
  words: number
  completed_at: string | null
  wpm: number | null
  quiz_correct: number | null
  quiz_total: number | null
  position: number | null
}

const CHAPTER_COLS = 'idx, title, words, completed_at, wpm, quiz_correct, quiz_total, position'

/** Books kept on this PC at most (each can be a few MB of text in the database). */
export const MAX_BOOKS = 40
/** Faster than this nobody reads with understanding: the chapter is not counted. */
export const MAX_COUNTED_WPM = 600

const GOAL_FLAG = 'reading.dailyGoal'
const WEEKLY_SENT_FLAG = 'reading.weeklySummary.lastSent'
const REMINDER_FLAG = 'reading.streakReminder'
const REMINDER_SENT_FLAG = 'reading.streakReminder.lastSent'

/** What the evening reading nudge does now (pure, for the scheduler and tests). */
export function reminderAction(
  cfg: { enabled: boolean; time: string },
  lastSent: string | null,
  now: Date,
  stats: { streak: number; readToday: boolean },
): 'off' | 'not_yet' | 'already' | 'skip' | 'send' {
  if (!cfg.enabled) return 'off'
  if (lastSent === localDateKey(now)) return 'already'
  const [h = 21, m = 0] = cfg.time.split(':').map(Number)
  if (now.getHours() * 60 + now.getMinutes() < h * 60 + m) return 'not_yet'
  return stats.streak > 0 && !stats.readToday ? 'send' : 'skip'
}

/** Search hits returned at most (the total still counts every match). */
export const MAX_SEARCH_HITS = 60
const SNIPPET = 70

/** Text around a match, cut at word boundaries, with an ellipsis where it was cut. */
function snippet(text: string, at: number, len: number): Pick<BookSearchHit, 'before' | 'match' | 'after'> {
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

const collapse = (t: string) => t.replace(/\s+/g, ' ').trim()
const isLetter = (ch: string | undefined) => !!ch && /[\p{L}\p{N}]/u.test(ch)

/** Start offsets of `needle` (lower case) in `lower` where a word starts ("run" finds "running", not "rerun"). */
function matchesAt(lower: string, needle: string): number[] {
  const out: number[] = []
  for (let at = lower.indexOf(needle); at >= 0; at = lower.indexOf(needle, at + needle.length)) {
    if (!isLetter(needle[0]) || !isLetter(lower[at - 1])) out.push(at)
  }
  return out
}

const toChapter = (r: ChapterRow): BookChapterInfo => ({
  idx: Number(r.idx),
  title: r.title,
  words: Number(r.words),
  completedAt: r.completed_at,
  wpm: r.wpm === null ? null : Number(r.wpm),
  quizCorrect: r.quiz_correct === null ? null : Number(r.quiz_correct),
  quizTotal: r.quiz_total === null ? null : Number(r.quiz_total),
  position: r.position === null || r.position === undefined ? null : Number(r.position),
})

export class BookService {
  constructor(
    private readonly k: Kernel,
    private readonly highlightsOf: (passageId: string) => ReadingHighlight[],
    private readonly readingLevel: () => Cefr,
  ) {}

  private progress(id?: string) {
    const rows = this.k.db.all<{ book_id: string; done: number; read: number }>(
      `SELECT book_id, COUNT(completed_at) AS done,
         COALESCE(SUM(CASE WHEN completed_at IS NOT NULL THEN words ELSE 0 END), 0) AS read
       FROM reading_book_chapters ${id ? 'WHERE book_id = ?' : ''} GROUP BY book_id`,
      id ? [id] : [],
    )
    return new Map(rows.map((r) => [r.book_id, { done: Number(r.done), read: Number(r.read) }]))
  }

  private summarize(r: BookRow, p = this.progress(r.id)): BookSummary {
    const s = p.get(r.id)
    return {
      id: r.id,
      title: r.title,
      author: r.author,
      language: r.language,
      format: r.format,
      cefr: r.cefr,
      words: Number(r.words),
      chapters: Number(r.chapters),
      chaptersDone: s?.done ?? 0,
      wordsRead: s?.read ?? 0,
      truncated: !!r.truncated,
      lastChapter: Number(r.last_chapter),
      lastOpenedAt: r.last_opened_at,
      createdAt: r.created_at,
    }
  }

  private row(id: string): BookRow {
    const r = this.k.db.get<BookRow>('SELECT * FROM reading_books WHERE id = ?', [id])
    if (!r) throw new UserError('not_found', 'Không tìm thấy sách này.')
    return r
  }

  list(): BookSummary[] {
    const p = this.progress()
    return this.k.db
      .all<BookRow>('SELECT * FROM reading_books ORDER BY COALESCE(last_opened_at, created_at) DESC, id')
      .map((r) => this.summarize(r, p))
  }

  stats(): BookStats {
    const n = (v: unknown) => Number(v ?? 0)
    const books = this.k.db.get<{ books: number; finished: number }>(
      `SELECT COUNT(*) AS books,
         COALESCE(SUM(CASE WHEN b.chapters > 0 AND (SELECT COUNT(completed_at) FROM reading_book_chapters c
           WHERE c.book_id = b.id) >= b.chapters THEN 1 ELSE 0 END), 0) AS finished
       FROM reading_books b`,
    )
    const read = this.k.db.get<{ chapters: number; words: number; seconds: number; timedWords: number }>(
      `SELECT COUNT(*) AS chapters, COALESCE(SUM(words), 0) AS words, COALESCE(SUM(seconds), 0) AS seconds,
         COALESCE(SUM(CASE WHEN seconds > 0 THEN words ELSE 0 END), 0) AS timedWords
       FROM reading_book_chapters WHERE completed_at IS NOT NULL`,
    )
    const since = new Date(this.k.now().getTime() - 7 * 86_400_000).toISOString()
    const week = this.k.db.get<{ chapters: number; words: number }>(
      `SELECT COUNT(*) AS chapters, COALESCE(SUM(words), 0) AS words
       FROM reading_book_chapters WHERE completed_at IS NOT NULL AND completed_at >= ?`,
      [since],
    )
    const quiz = this.k.db.get<{ correct: number; total: number }>(
      `SELECT COALESCE(SUM(quiz_correct), 0) AS correct, COALESCE(SUM(quiz_total), 0) AS total
       FROM reading_book_chapters WHERE quiz_total IS NOT NULL`,
    )
    const seconds = n(read?.seconds)
    // per local day (completed_at is UTC): the last 14 days for the chart, all days for the streak
    const perDay = new Map<string, { words: number; chapters: number; seconds: number }>()
    for (const r of this.k.db.all<{ completed_at: string; words: number; seconds: number | null }>(
      'SELECT completed_at, words, seconds FROM reading_book_chapters WHERE completed_at IS NOT NULL',
    )) {
      const key = localDateKey(new Date(r.completed_at))
      const d = perDay.get(key) ?? { words: 0, chapters: 0, seconds: 0 }
      d.words += n(r.words)
      d.chapters += 1
      d.seconds += n(r.seconds)
      perDay.set(key, d)
    }
    const goal = this.goal()
    const today = localDateKey(this.k.now())
    const days = Array.from({ length: 14 }, (_, i) => {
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
      books: n(books?.books),
      booksFinished: n(books?.finished),
      chaptersRead: n(read?.chapters),
      wordsRead: n(read?.words),
      minutes: Math.round(seconds / 60),
      averageWpm: seconds > 0 ? Math.round((n(read?.timedWords) / seconds) * 60) : null,
      chaptersThisWeek: n(week?.chapters),
      wordsThisWeek: n(week?.words),
      quizCorrect: n(quiz?.correct),
      quizTotal: n(quiz?.total),
      days,
      goal,
      goalMet: days.at(-1)?.met ?? false,
      streak,
      readToday,
    }
  }

  // ---------- the daily goal ----------
  goal(): BookGoal {
    try {
      const raw: unknown = JSON.parse(this.k.settings.getFlag(GOAL_FLAG) ?? 'null')
      if (raw && typeof raw === 'object') {
        const o = raw as Record<string, unknown>
        const kind = o.kind === 'chapters' ? 'chapters' : o.kind === 'minutes' ? 'minutes' : null
        const value = Number(o.value)
        if (kind && Number.isInteger(value) && value >= 1 && value <= BOOK_GOAL_MAX[kind]) return { kind, value }
      }
    } catch {
      // a damaged flag falls back to the default goal
    }
    return { ...BOOK_GOAL_DEFAULT }
  }

  setGoal(goal: BookGoal): BookGoal {
    this.k.settings.setFlag(GOAL_FLAG, JSON.stringify({ kind: goal.kind, value: goal.value }))
    return this.goal()
  }

  /** Remembers the paragraph being read in the app (clamped to the chapter). */
  savePosition(id: string, idx: number, para: number): { ok: true } {
    const c = this.k.db.get<{ body: string }>('SELECT body FROM reading_book_chapters WHERE book_id = ? AND idx = ?', [
      id,
      idx,
    ])
    if (!c) throw new UserError('not_found', 'Không tìm thấy chương này.')
    const last = Math.max(0, readerParagraphs(c.body).length - 1)
    this.k.db.run('UPDATE reading_book_chapters SET position = ? WHERE book_id = ? AND idx = ?', [
      Math.min(para, last) || null,
      id,
      idx,
    ])
    return { ok: true }
  }

  /** The phone page to continue a chapter with: where the learner stopped (app or phone), else the first. */
  phoneResumePage(handle: number, idx: number): number {
    const b = this.phoneBook(handle)
    const c = b
      ? this.k.db.get<{ body: string; position: number | null }>(
          'SELECT body, position FROM reading_book_chapters WHERE book_id = ? AND idx = ?',
          [b.row.id, idx],
        )
      : undefined
    return c && c.position ? pageOfParagraph(c.body, Number(c.position)) : 0
  }

  // ---------- notebook and search ----------
  /** Highlights and notes of every chapter (in reading order) and the words saved to the vocabulary from the book. */
  notebook(id: string): BookNotebook {
    const book = this.summarize(this.row(id))
    const chapters = new Map(
      this.k.db
        .all<{ idx: number; title: string; body: string }>(
          'SELECT idx, title, body FROM reading_book_chapters WHERE book_id = ? ORDER BY idx',
          [id],
        )
        .map((c) => [Number(c.idx), c] as const),
    )
    const prefix = `book:${id}:`
    const idxOf = (ref: string) => {
      const rest = ref.slice(prefix.length)
      return ref.startsWith(prefix) && /^\d+$/.test(rest) && chapters.has(Number(rest)) ? Number(rest) : -1
    }
    const paragraphs = new Map<number, string[]>()
    const paraOf = (idx: number, text: string) => {
      if (!paragraphs.has(idx))
        paragraphs.set(
          idx,
          readerParagraphs(chapters.get(idx)?.body ?? '').map((p) => collapse(p).toLowerCase()),
        )
      const head = collapse(text).toLowerCase().slice(0, 60)
      return Math.max(0, paragraphs.get(idx)?.findIndex((p) => p.includes(head)) ?? 0)
    }
    const notes: BookNote[] = this.k.db
      .all<{ id: number; passage_id: string; text: string; note: string; color: HighlightColor; created_at: string }>(
        'SELECT id, passage_id, text, note, color, created_at FROM reading_highlights WHERE substr(passage_id, 1, ?) = ? ORDER BY id LIMIT 2000',
        [prefix.length, prefix],
      )
      .flatMap((r) => {
        const idx = idxOf(r.passage_id)
        if (idx < 0) return []
        return [
          {
            id: Number(r.id),
            passageId: r.passage_id,
            text: r.text,
            note: r.note,
            color: r.color,
            createdAt: r.created_at,
            idx,
            chapterTitle: chapters.get(idx)?.title ?? '',
            para: paraOf(idx, r.text),
          },
        ]
      })
      .sort((a, b) => a.idx - b.idx || a.para - b.para || a.id - b.id)
    const now = this.k.now().toISOString()
    const words: BookSavedWord[] = this.k.db
      .all<{
        id: number
        word: string
        ipa: string
        meaning_vi: string
        examples: string
        source_ref: string
        state: BookSavedWord['state']
        due_at: string
      }>(
        `SELECT v.id, v.word, v.ipa, v.meaning_vi, v.examples, v.source_ref, r.state, r.due_at
         FROM vocabulary v JOIN review_schedules r ON r.vocab_id = v.id
         WHERE v.source_module = 'reading' AND substr(v.source_ref, 1, ?) = ? LIMIT 2000`,
        [prefix.length, prefix],
      )
      .flatMap((r) => {
        const idx = idxOf(r.source_ref)
        if (idx < 0) return []
        let example = ''
        try {
          const list: unknown = JSON.parse(r.examples)
          if (Array.isArray(list) && typeof list[0] === 'string') example = list[0]
        } catch {
          // a damaged examples column only loses the example
        }
        return [
          {
            id: Number(r.id),
            word: r.word,
            ipa: r.ipa,
            meaningVi: r.meaning_vi,
            example,
            idx,
            chapterTitle: chapters.get(idx)?.title ?? '',
            state: r.state,
            dueAt: r.due_at,
          },
        ]
      })
      .sort((a, b) => a.idx - b.idx || a.word.localeCompare(b.word))
    return { book, notes, words, wordsDue: words.filter((w) => w.dueAt <= now).length }
  }

  /** Every place a word or phrase occurs in the book (case-insensitive, at the start of a word). */
  search(id: string, query: string): BookSearchResult {
    this.row(id)
    const q = collapse(query)
    const needle = q.toLowerCase()
    const chapters = this.k.db.all<{ idx: number; title: string; body: string }>(
      'SELECT idx, title, body FROM reading_book_chapters WHERE book_id = ? ORDER BY idx',
      [id],
    )
    const hits: BookSearchHit[] = []
    let total = 0
    let inChapters = 0
    for (const c of chapters) {
      let found = false
      readerParagraphs(c.body).forEach((p, para) => {
        const text = collapse(p)
        const lower = text.toLowerCase()
        // lower-casing can change the length of a few rare letters: then show the lower-case text
        const shown = lower.length === text.length ? text : lower
        for (const at of matchesAt(lower, needle)) {
          total++
          found = true
          if (hits.length < MAX_SEARCH_HITS)
            hits.push({ idx: Number(c.idx), chapterTitle: c.title, para, ...snippet(shown, at, needle.length) })
        }
      })
      if (found) inChapters++
    }
    return { query: q, hits, total, chapters: inChapters }
  }

  /** The phone page of a chapter that holds this paragraph. */
  phonePageOf(handle: number, idx: number, para: number): number {
    const b = this.phoneBook(handle)
    const c = b
      ? this.k.db.get<{ body: string }>('SELECT body FROM reading_book_chapters WHERE book_id = ? AND idx = ?', [
          b.row.id,
          idx,
        ])
      : undefined
    return c ? pageOfParagraph(c.body, para) : 0
  }

  import(name: string, base64: string): BookSummary {
    const count = Number(this.k.db.value('SELECT COUNT(*) FROM reading_books') ?? 0)
    if (count >= MAX_BOOKS)
      throw new UserError('book_limit', `Thư viện đã có ${MAX_BOOKS} cuốn. Hãy xóa bớt sách đã đọc xong rồi nhập tiếp.`)
    const book = parseBook(name, Buffer.from(base64, 'base64'))
    const title = cleanInline(book.title, 200) || 'Untitled book'
    const author = cleanInline(book.author, 200)
    const words = book.chapters.reduce((a, c) => a + c.words, 0)
    const dup = this.k.db.get<{ id: string }>('SELECT id FROM reading_books WHERE title = ? AND words = ?', [
      title,
      words,
    ])
    if (dup) throw new UserError('book_exists', 'Sách này đã có trong thư viện của bạn.')

    // level estimate from the middle of the book (front matter and endings are untypical)
    const mid = Math.floor(book.chapters.length / 2)
    let sample = ''
    for (let i = mid; i < book.chapters.length && sample.length < 20_000; i++) sample += `${book.chapters[i]?.body}\n\n`
    for (let i = mid - 1; i >= 0 && sample.length < 20_000; i--) sample += `${book.chapters[i]?.body}\n\n`
    const cefr = textMetrics(sample.slice(0, 20_000)).heuristicCefr

    const nowIso = this.k.now().toISOString()
    const id = this.k.db.uniqueId('reading_books', `bk-${slugify(title, 40) || 'book'}`)
    this.k.db.transaction(() => {
      this.k.db.run(
        `INSERT INTO reading_books(id, title, author, language, format, cefr, words, chapters, truncated, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          id,
          title,
          author,
          book.language,
          book.format,
          cefr,
          words,
          book.chapters.length,
          book.truncated ? 1 : 0,
          nowIso,
        ],
      )
      book.chapters.forEach((c, idx) =>
        this.k.db.run('INSERT INTO reading_book_chapters(book_id, idx, title, body, words) VALUES (?, ?, ?, ?, ?)', [
          id,
          idx,
          cleanInline(c.title, 200) || `Chapter ${idx + 1}`,
          c.body,
          c.words,
        ]),
      )
    })
    this.k.log.info(`reading: imported book ${id} (${book.format}, ${book.chapters.length} chapters, ${words} words)`)
    return this.summarize(this.row(id))
  }

  view(id: string): BookView {
    const r = this.row(id)
    const chapters = this.k.db
      .all<ChapterRow>(`SELECT ${CHAPTER_COLS} FROM reading_book_chapters WHERE book_id = ? ORDER BY idx`, [id])
      .map(toChapter)
    const wordsDue = Number(
      this.k.db.value(
        `SELECT COUNT(*) FROM vocabulary v JOIN review_schedules r ON r.vocab_id = v.id
         WHERE v.source_module = 'reading' AND substr(v.source_ref, 1, ?) = ? AND r.due_at <= ?`,
        [`book:${id}:`.length, `book:${id}:`, this.k.now().toISOString()],
      ) ?? 0,
    )
    return { book: this.summarize(r), chapters, wordsDue }
  }

  // ---------- the evening nudge that keeps the reading streak ----------
  reminder(): BookReminder {
    let cfg: { enabled: boolean; time: string; weekly: boolean } = { ...BOOK_REMINDER_DEFAULT }
    try {
      const raw: unknown = JSON.parse(this.k.settings.getFlag(REMINDER_FLAG) ?? 'null')
      if (raw && typeof raw === 'object') {
        const o = raw as Record<string, unknown>
        cfg = {
          enabled: typeof o.enabled === 'boolean' ? o.enabled : cfg.enabled,
          time: typeof o.time === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(o.time) ? o.time : cfg.time,
          weekly: typeof o.weekly === 'boolean' ? o.weekly : cfg.weekly,
        }
      }
    } catch {
      // a damaged flag falls back to the defaults
    }
    return { ...cfg, telegram: this.k.telegram.isConnected(), lastSent: this.k.settings.getFlag(REMINDER_SENT_FLAG) }
  }

  setReminder(enabled: boolean, time?: string, weekly?: boolean): BookReminder {
    const cur = this.reminder()
    this.k.settings.setFlag(
      REMINDER_FLAG,
      JSON.stringify({ enabled, time: time ?? cur.time, weekly: weekly ?? cur.weekly }),
    )
    return this.reminder()
  }

  /**
   * Sunday evening (from 20:00, once a week): a summary of the reading week on Telegram (and Windows), when the
   * weekly summary is on and something was read in the last two weeks.
   */
  async weeklyTick(): Promise<'off' | 'not_yet' | 'already' | 'skip' | 'send'> {
    const now = this.k.now()
    const cfg = this.reminder()
    if (!cfg.weekly) return 'off'
    if (now.getDay() !== 0 || now.getHours() < 20) return 'not_yet'
    const today = localDateKey(now)
    if (this.k.settings.getFlag(WEEKLY_SENT_FLAG) === today) return 'already'
    this.k.settings.setFlag(WEEKLY_SENT_FLAG, today)
    const stats = this.stats()
    const week = readingWeek(stats.days)
    if (!week.words && !week.prevWords) return 'skip'
    const last = this.phoneBook()
    await this.k.telegram.send({
      html: weekHtml(week, stats.goal, stats.streak),
      buttons: last ? [[{ text: '📖 Đọc tiếp', data: `bk:o:${last.handle}` }]] : undefined,
    })
    if (this.k.settings.get().notificationsEnabled) {
      try {
        this.k.notify(
          'B&T English – Tuần đọc sách',
          `Tuần này: ${week.chapters} chương, ${week.words.toLocaleString('vi-VN')} từ, đạt mục tiêu ${week.goalDays}/7 ngày.`,
          '/reading',
        )
      } catch (err) {
        this.k.log.warn(`reading weekly notify failed: ${String(err)}`)
      }
    }
    return 'send'
  }

  /**
   * Run every minute by the app: once a day, after the reminder time, when a reading streak is running and no
   * chapter was finished today, nudges on Telegram (with a "continue" button) and in Windows. The day is marked
   * before sending, so a failure never sends twice.
   */
  async reminderTick(): Promise<'off' | 'not_yet' | 'already' | 'skip' | 'send'> {
    const now = this.k.now()
    const cfg = this.reminder()
    const pre = reminderAction(cfg, cfg.lastSent, now, { streak: 1, readToday: false })
    if (pre !== 'send') return pre
    const stats = this.stats()
    const action = reminderAction(cfg, cfg.lastSent, now, stats)
    this.k.settings.setFlag(REMINDER_SENT_FLAG, localDateKey(now))
    if (action !== 'send') return action
    const last = this.phoneBook()
    const text = `Chuỗi ${stats.streak} ngày đọc sách sẽ đứt nếu hôm nay bạn chưa đọc xong một chương${last ? ` – đọc tiếp "${last.row.title}" nhé` : ''}.`
    await this.k.telegram.send({
      html: `🔥 <b>Giữ chuỗi đọc sách</b>${String.fromCharCode(10)}${escapeHtml(text)}`,
      buttons: last ? [[{ text: '📖 Đọc tiếp', data: `bk:o:${last.handle}` }]] : undefined,
    })
    if (this.k.settings.get().notificationsEnabled) {
      try {
        this.k.notify(
          'B&T English – Đọc sách',
          text,
          last ? `/reading/book/${encodeURIComponent(last.row.id)}` : '/reading',
        )
      } catch (err) {
        this.k.log.warn(`reading reminder notify failed: ${String(err)}`)
      }
    }
    return 'send'
  }

  chapter(id: string, idx: number): BookChapterView {
    const r = this.row(id)
    const c = this.k.db.get<ChapterRow & { body: string }>(
      `SELECT ${CHAPTER_COLS}, body FROM reading_book_chapters WHERE book_id = ? AND idx = ?`,
      [id, idx],
    )
    if (!c) throw new UserError('not_found', 'Không tìm thấy chương này.')
    this.k.db.run('UPDATE reading_books SET last_chapter = ?, last_opened_at = ? WHERE id = ?', [
      idx,
      this.k.now().toISOString(),
      id,
    ])
    const total = Number(r.chapters)
    return {
      book: this.summarize({ ...r, last_chapter: idx }),
      chapter: { ...toChapter(c), body: c.body },
      prev: idx > 0 ? idx - 1 : null,
      next: idx + 1 < total ? idx + 1 : null,
      highlights: this.highlightsOf(bookPassageId(id, idx)),
      hardWords: hardWords(c.body, (w) => this.k.content.cefrWord(w), this.readingLevel()),
      aiAvailable: this.k.ai.isAvailable(),
    }
  }

  complete(id: string, idx: number, secondsIn: number): BookChapterResult {
    const r = this.row(id)
    const c = this.k.db.get<ChapterRow>(
      `SELECT ${CHAPTER_COLS} FROM reading_book_chapters WHERE book_id = ? AND idx = ?`,
      [id, idx],
    )
    if (!c) throw new UserError('not_found', 'Không tìm thấy chương này.')
    const seconds = Math.max(1, Math.round(secondsIn))
    const words = Number(c.words)
    const wpm = readingWpm(words, seconds)
    const firstTime = c.completed_at === null
    const tooFast = wpm > MAX_COUNTED_WPM
    const next = idx + 1 < Number(r.chapters) ? idx + 1 : null
    const nowIso = this.k.now().toISOString()
    let reward: BookChapterResult['reward'] = null
    if (firstTime && !tooFast) {
      this.k.db.run(
        'UPDATE reading_book_chapters SET completed_at = ?, seconds = ?, wpm = ? WHERE book_id = ? AND idx = ?',
        [nowIso, seconds, wpm, id, idx],
      )
      reward = this.k.progress.record({
        type: 'reading_done',
        module: 'reading',
        skill: 'reading',
        minutes: Math.round((seconds / 60) * 10) / 10,
        ref: bookPassageId(id, idx),
        title: `${r.title} – ${c.title}`.slice(0, 200),
      })
      // longer chapters move the reading skill a little more (no quiz, so less than a passage with questions)
      this.k.learner.addSkillProgress('reading', Math.round(Math.min(1.5, 0.3 + words / 3000) * 10) / 10)
    } else if (!firstTime && !tooFast && (c.wpm === null || wpm > Number(c.wpm))) {
      this.k.db.run('UPDATE reading_book_chapters SET seconds = ?, wpm = ? WHERE book_id = ? AND idx = ?', [
        seconds,
        wpm,
        id,
        idx,
      ])
    }
    if (!tooFast)
      this.k.db.run('UPDATE reading_book_chapters SET position = NULL WHERE book_id = ? AND idx = ?', [id, idx])
    this.k.db.run('UPDATE reading_books SET last_chapter = ?, last_opened_at = ? WHERE id = ?', [
      next ?? idx,
      nowIso,
      id,
    ])
    return { seconds, wpm, firstTime, tooFast, reward, next, book: this.summarize(this.row(id)) }
  }

  delete(id: string): null {
    this.row(id)
    const prefix = `book:${id}:`
    this.k.db.transaction(() => {
      this.k.db.run('DELETE FROM reading_highlights WHERE substr(passage_id, 1, ?) = ?', [prefix.length, prefix])
      this.k.db.run('DELETE FROM reading_book_chapters WHERE book_id = ?', [id])
      this.k.db.run('DELETE FROM reading_books WHERE id = ?', [id])
    })
    return null
  }

  // ---------- hard words to the vocabulary ----------
  /** Saves the chapter's hard words (or those of one phone page) with the sentence each first appears in. */
  saveHardWords(id: string, idx: number, page?: number): { saved: number; total: number } {
    this.row(id)
    const c = this.k.db.get<{ body: string }>('SELECT body FROM reading_book_chapters WHERE book_id = ? AND idx = ?', [
      id,
      idx,
    ])
    if (!c) throw new UserError('not_found', 'Không tìm thấy chương này.')
    const text = page === undefined ? c.body : (pagesOf(c.body)[page] ?? []).join('\n\n')
    const words = hardWords(text, (w) => this.k.content.cefrWord(w), this.readingLevel())
    let saved = 0
    for (const w of words) {
      const sentence = text
        .replace(/\s+/g, ' ')
        .split(/(?<=[.!?…])\s+/)
        .find((s) => new RegExp(`\\b${w.form.replace(/[^a-z'’-]/gi, '')}\\b`, 'i').test(s))
      const res = this.k.vocab.save({
        word: w.word,
        ipa: w.ipa ?? undefined,
        pos: w.pos ?? undefined,
        meaningVi: w.vi.join('; '),
        examples: sentence ? [sentence.slice(0, 300)] : [],
        sourceModule: 'reading',
        sourceRef: bookPassageId(id, idx),
        cefr: w.cefr,
      })
      if (res.created) saved++
    }
    return { saved, total: words.length }
  }

  // ---------- reading on the phone (Telegram) ----------
  /** When a chapter was opened on the phone (`${id}:${idx}` → ms), to measure its reading time. Memory only. */
  private readonly phoneStarts = new Map<string, number>()

  /** The book with this rowid (the short Telegram handle), or the most recently opened one. */
  phoneBook(handle?: number): { row: BookRow; handle: number } | null {
    const r =
      handle === undefined
        ? this.k.db.get<BookRow & { rid: number }>(
            'SELECT rowid AS rid, * FROM reading_books ORDER BY COALESCE(last_opened_at, created_at) DESC, id LIMIT 1',
          )
        : this.k.db.get<BookRow & { rid: number }>('SELECT rowid AS rid, * FROM reading_books WHERE rowid = ?', [
            handle,
          ])
    return r ? { row: r, handle: Number(r.rid) } : null
  }

  /** Books for the phone list: handle, title and progress, most recent first. */
  phoneList(): { handle: number; book: BookSummary }[] {
    const p = this.progress()
    return this.k.db
      .all<BookRow & { rid: number }>(
        'SELECT rowid AS rid, * FROM reading_books ORDER BY COALESCE(last_opened_at, created_at) DESC, id LIMIT 10',
      )
      .map((r) => ({ handle: Number(r.rid), book: this.summarize(r, p) }))
  }

  phonePage(handle: number, idx: number, page: number): BookPhonePage {
    const b = this.phoneBook(handle)
    if (!b) throw new UserError('not_found', 'Không tìm thấy sách này.')
    const c = this.k.db.get<{ title: string; body: string }>(
      'SELECT title, body FROM reading_book_chapters WHERE book_id = ? AND idx = ?',
      [b.row.id, idx],
    )
    if (!c) throw new UserError('not_found', 'Không tìm thấy chương này.')
    const pages = pagesOf(c.body)
    const at = Math.min(Math.max(0, page), pages.length - 1)
    const key = `${b.row.id}:${idx}`
    if (at === 0 || !this.phoneStarts.has(key)) this.phoneStarts.set(key, this.k.now().getTime())
    const nowIso = this.k.now().toISOString()
    this.k.db.run('UPDATE reading_books SET last_chapter = ?, last_opened_at = ? WHERE id = ?', [idx, nowIso, b.row.id])
    this.k.db.run('UPDATE reading_book_chapters SET position = ? WHERE book_id = ? AND idx = ?', [
      paragraphOfPage(c.body, at) || null,
      b.row.id,
      idx,
    ])
    const paragraphs = pages[at] ?? []
    return {
      book: this.summarize({ ...b.row, last_chapter: idx, last_opened_at: nowIso }),
      handle: b.handle,
      idx,
      chapterTitle: c.title,
      page: at,
      pages: pages.length,
      paragraphs,
      hardWords: hardWords(paragraphs.join('\n\n'), (w) => this.k.content.cefrWord(w), this.readingLevel(), 6),
    }
  }

  /** Finishes a chapter read on the phone; the reading time runs from when its first page was opened. */
  phoneFinish(handle: number, idx: number): BookChapterResult {
    const b = this.phoneBook(handle)
    if (!b) throw new UserError('not_found', 'Không tìm thấy sách này.')
    const key = `${b.row.id}:${idx}`
    const started = this.phoneStarts.get(key)
    const seconds = started === undefined ? 1 : (this.k.now().getTime() - started) / 1000
    const res = this.complete(b.row.id, idx, seconds)
    if (!res.tooFast) this.phoneStarts.delete(key)
    return res
  }

  /** Title, text and level of a chapter by its passage id (`book:<id>:<idx>`), for retelling. */
  chapterText(passageId: string): { title: string; body: string; cefr: Cefr } {
    const m = /^book:(.+):(\d+)$/.exec(passageId)
    const r = m ? this.k.db.get<BookRow>('SELECT * FROM reading_books WHERE id = ?', [m[1]]) : undefined
    const c = r
      ? this.k.db.get<{ title: string; body: string }>(
          'SELECT title, body FROM reading_book_chapters WHERE book_id = ? AND idx = ?',
          [r.id, Number(m?.[2])],
        )
      : undefined
    if (!r || !c) throw new UserError('not_found', 'Không tìm thấy chương sách này.')
    return { title: `${r.title} – ${c.title}`.slice(0, 200), body: c.body, cefr: r.cefr }
  }

  // ---------- comprehension quiz ----------
  private storedQuiz(id: string, idx: number): { questions: Question[]; row: ChapterRow & { quiz: string | null } } {
    const row = this.k.db.get<ChapterRow & { quiz: string | null }>(
      `SELECT ${CHAPTER_COLS}, quiz FROM reading_book_chapters WHERE book_id = ? AND idx = ?`,
      [id, idx],
    )
    if (!row) throw new UserError('not_found', 'Không tìm thấy chương này.')
    let questions: Question[] = []
    if (row.quiz) {
      try {
        questions = JSON.parse(row.quiz) as Question[]
      } catch {
        questions = []
      }
    }
    return { questions, row }
  }

  async quiz(id: string, idx: number, fresh = false): Promise<BookQuiz> {
    const r = this.row(id)
    const stored = this.storedQuiz(id, idx)
    const last = (row: ChapterRow) =>
      row.quiz_total === null ? null : { correct: Number(row.quiz_correct ?? 0), total: Number(row.quiz_total) }
    if (stored.questions.length && !fresh) return { questions: stored.questions, last: last(stored.row) }
    const body = this.k.db.value('SELECT body FROM reading_book_chapters WHERE book_id = ? AND idx = ?', [id, idx])
    const res = await this.k.ai.run(
      chapterQuizPrompt,
      { bookTitle: r.title, chapterTitle: stored.row.title, body: String(body ?? ''), cefr: r.cefr },
      { level: r.cefr },
    )
    const out = ChapterQuizSchema.parse(res.data)
    const questions: Question[] = out.questions.map((q, i) => ({
      id: `${bookPassageId(id, idx)}-q${i + 1}`,
      type: 'mcq',
      prompt: q.prompt,
      options: q.options,
      answerIndex: q.answerIndex,
      explanation: q.explanationVi,
    }))
    this.k.db.run('UPDATE reading_book_chapters SET quiz = ? WHERE book_id = ? AND idx = ?', [
      JSON.stringify(questions),
      id,
      idx,
    ])
    return { questions, last: last(stored.row) }
  }

  checkQuiz(id: string, idx: number, answers: number[]): BookQuizResult {
    this.row(id)
    const { questions, row } = this.storedQuiz(id, idx)
    if (!questions.length) throw new UserError('quiz_missing', 'Chương này chưa có câu hỏi. Hãy tạo câu hỏi trước.')
    const correct = questions.map((q, i) => answers[i] === q.answerIndex)
    const score = correct.filter(Boolean).length
    const total = questions.length
    const firstTime = row.quiz_total === null
    this.k.db.run('UPDATE reading_book_chapters SET quiz_correct = ?, quiz_total = ? WHERE book_id = ? AND idx = ?', [
      score,
      total,
      id,
      idx,
    ])
    let skill: SkillLevel | null = null
    if (firstTime)
      skill = this.k.learner.addSkillProgress('reading', Math.round((0.3 + (1.2 * score) / total) * 10) / 10)
    return { correct, score, total, firstTime, skill }
  }

  /** Level of a book chapter passage id (`book:<id>:<idx>`), or throws when it does not exist. */
  passageLevel(passageId: string): Cefr {
    const m = /^book:(.+):(\d+)$/.exec(passageId)
    const r = m ? this.k.db.get<{ cefr: Cefr }>('SELECT cefr FROM reading_books WHERE id = ?', [m[1]]) : undefined
    if (!m || !r || Number(m[2]) >= Number(this.row(m[1] as string).chapters))
      throw new UserError('not_found', 'Không tìm thấy chương sách này.')
    return r.cefr
  }
}

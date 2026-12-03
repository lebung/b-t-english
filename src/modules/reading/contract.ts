// IPC contract for the reading module. Channel names must start with 'reading:'.
import { z } from 'zod'
import { CefrSchema, ReadingCategorySchema, type Cefr, type Question, type ReadingPassage } from '@shared/content'
import { channel, clampedNumber, NoInput, type ChannelDef } from '@shared/ipc'
import type { Reward, SkillLevel } from '@shared/types'

// ---------- output types (shared by main and renderer) ----------
export type PassageSource = 'builtin' | 'ai'

export interface PassageSummary {
  id: string
  title: string
  category: ReadingPassage['category']
  cefr: Cefr
  topicTags: string[]
  summaryVi: string
  words: number
  /** Estimated reading minutes at a comfortable learner speed. */
  minutes: number
  source: PassageSource
  readCount: number
  /** Best quiz accuracy 0..1 or null when never completed. */
  bestScore: number | null
  bestWpm: number | null
  lastReadAt: string | null
  createdAt: string | null
}

export interface ReadingLibrary {
  passages: PassageSummary[]
  readingLevel: Cefr
  /** Ids of passages recommended for the learner's reading level (unread first). */
  recommended: string[]
  stats: { completed: number; averageWpm: number | null; averageScore: number | null }
}

export interface ReadingHistoryEntry {
  id: number
  passageId: string
  title: string
  words: number
  seconds: number
  wpm: number
  quizCorrect: number
  quizTotal: number
  createdAt: string
}

export interface ReadingHighlight {
  id: number
  passageId: string
  text: string
  note: string
  color: HighlightColor
  createdAt: string
}

export const HIGHLIGHT_COLORS = ['amber', 'green', 'blue', 'pink'] as const
export type HighlightColor = (typeof HIGHLIGHT_COLORS)[number]

export interface PassageView {
  passage: ReadingPassage
  source: PassageSource
  words: number
  history: ReadingHistoryEntry[]
  highlights: ReadingHighlight[]
}

export interface ReadingResult {
  entry: ReadingHistoryEntry
  accuracy: number
  correct: boolean[]
  reward: Reward
  skill: SkillLevel
}

export interface SentenceExplanation {
  sentence: string
  translationVi: string
  simplified: string
  grammarPoints: { point: string; explanationVi: string }[]
  keyPhrases: { phrase: string; meaningVi: string }[]
}

export interface RetellFeedback {
  score: number // 0..10
  coverage: number // 0..1 share of main points mentioned
  mainPoints: { point: string; covered: boolean }[]
  strengths: string[]
  inaccuracies: string[]
  languageCorrections: { original: string; better: string; explanationVi: string }[]
  improvedVersion: string
  encouragementVi: string
}

// ---------- the learner's own books (imported EPUB / .txt) ----------

/** A daily reading goal: minutes of reading (counted chapters) or chapters finished. */
export interface BookGoal {
  kind: 'minutes' | 'chapters'
  value: number
}

export const BOOK_GOAL_DEFAULT: BookGoal = { kind: 'minutes', value: 15 }
export const BOOK_GOAL_MAX = { minutes: 240, chapters: 20 } as const

/** One local day of reading: counted chapters finished that day. */
export interface BookDay {
  date: string
  words: number
  chapters: number
  /** Reading time of those chapters, rounded to minutes. */
  minutes: number
  /** The daily goal was reached. */
  met: boolean
}

/** Totals over every imported book: what the learner has read, how long, how fast, and this week. */
export interface BookStats {
  books: number
  booksFinished: number
  chaptersRead: number
  wordsRead: number
  /** Reading time of the counted chapters (best time when a chapter was re-read). */
  minutes: number
  /** Words per minute over all counted chapters; null before the first one. */
  averageWpm: number | null
  /** Last 7 days (from now). */
  chaptersThisWeek: number
  wordsThisWeek: number
  quizCorrect: number
  quizTotal: number
  /** The last 14 local days, oldest first: words, chapters and minutes of counted chapters finished that day. */
  days: BookDay[]
  goal: BookGoal
  /** Today's goal is reached. */
  goalMet: boolean
  /** Days in a row (up to today, or up to yesterday while today has no chapter yet) with a counted chapter. */
  streak: number
  readToday: boolean
}

export interface BookSummary {
  id: string
  title: string
  author: string
  language: string
  format: 'epub' | 'txt'
  /** Heuristic level from sentence length and vocabulary (an estimate, labelled as such in the UI). */
  cefr: Cefr
  words: number
  chapters: number
  chaptersDone: number
  wordsRead: number
  /** The book was longer than the import limit and was cut off. */
  truncated: boolean
  /** Chapter to continue with (index). */
  lastChapter: number
  lastOpenedAt: string | null
  createdAt: string
}

export interface BookChapterInfo {
  idx: number
  title: string
  words: number
  completedAt: string | null
  wpm: number | null
  /** Latest result of the chapter's comprehension quiz, null before the first try. */
  quizCorrect: number | null
  quizTotal: number | null
  /** Paragraph where the learner stopped reading (app or phone); null = from the start. */
  position: number | null
}

/** A word of a chapter above the learner's reading level (from the CEFR word pack, offline). */
export interface BookWord {
  /** Headword in the pack. */
  word: string
  /** The form first met in the chapter (e.g. "wandered" for "wander"). */
  form: string
  cefr: Cefr
  ipa: string | null
  pos: string | null
  vi: string[]
  /** How often it occurs in the chapter. */
  count: number
}

/** AI comprehension questions for one chapter, made once and kept with the chapter. */
export interface BookQuiz {
  questions: Question[]
  /** Result of the latest check, null when never checked. */
  last: { correct: number; total: number } | null
}

export interface BookQuizResult {
  correct: boolean[]
  score: number
  total: number
  /** First check of this chapter's quiz: only then does the reading skill move. */
  firstTime: boolean
  skill: SkillLevel | null
}

export interface BookView {
  book: BookSummary
  chapters: BookChapterInfo[]
  /** Words saved from this book that are due for review now. */
  wordsDue: number
}

/** The evening nudge that keeps the reading streak: sent once a day when a streak is running and today is unread. */
export interface BookReminder {
  enabled: boolean
  /** Local time "HH:MM". */
  time: string
  /** The Telegram bot is connected (the nudge also goes to Windows when notifications are on). */
  telegram: boolean
  /** Local date it was last handled, null before the first time. */
  lastSent: string | null
  /** A summary of the reading week on Sunday evening (Telegram, and Windows when notifications are on). */
  weekly: boolean
}

export const BOOK_REMINDER_DEFAULT = { enabled: true, time: '21:00', weekly: true } as const

export interface BookChapterView {
  book: BookSummary
  chapter: BookChapterInfo & { body: string }
  prev: number | null
  next: number | null
  /** Highlights of this chapter (passage id `book:<bookId>:<idx>`). */
  highlights: ReadingHighlight[]
  /** Words above the learner's reading level, in order of appearance. */
  hardWords: BookWord[]
  aiAvailable: boolean
}

export interface BookChapterResult {
  seconds: number
  wpm: number
  /** First completion of this chapter: XP and reading progress are given only then. */
  firstTime: boolean
  /** Faster than anyone reads (skimmed or skipped): no XP. */
  tooFast: boolean
  reward: Reward | null
  next: number | null
  book: BookSummary
}

/** One phone-sized page of a chapter (Telegram reading). */
export interface BookPhonePage {
  book: BookSummary
  /** Short numeric handle of the book for Telegram button data (64-byte limit). */
  handle: number
  idx: number
  chapterTitle: string
  page: number
  pages: number
  paragraphs: string[]
  hardWords: BookWord[]
}

/** A highlight or note kept in a book, with the chapter and paragraph it belongs to (for the notebook). */
export interface BookNote extends ReadingHighlight {
  idx: number
  chapterTitle: string
  /** Reader paragraph where the highlighted text starts (0 when it can no longer be found). */
  para: number
}

/** A word saved to the vocabulary from a book chapter. */
export interface BookSavedWord {
  id: number
  word: string
  ipa: string
  meaningVi: string
  example: string
  idx: number
  chapterTitle: string
  state: 'new' | 'learning' | 'review' | 'relearning'
  dueAt: string
}

/** Everything the learner kept from one book. */
export interface BookNotebook {
  book: BookSummary
  notes: BookNote[]
  words: BookSavedWord[]
  /** Saved words of this book that are due for review now. */
  wordsDue: number
}

export interface BookSearchHit {
  idx: number
  chapterTitle: string
  para: number
  /** The text around the match: `before` + `match` + `after`. */
  before: string
  match: string
  after: string
}

export interface BookSearchResult {
  query: string
  hits: BookSearchHit[]
  /** Matches in the whole book (hits holds the first ones). */
  total: number
  /** Chapters with at least one match. */
  chapters: number
}

/**
 * Paragraphs of a text as the reader shows them (blank lines and single line breaks both separate paragraphs).
 * Shared by the app reader and the main process, so a remembered paragraph index means the same in both.
 */
export function splitParagraphs(body: string): string[] {
  return body
    .split(/\n\s*\n|\r?\n/)
    .map((p) => p.trim())
    .filter(Boolean)
}

/** Passage id used for highlights inside a book chapter. */
export const bookPassageId = (bookId: string, idx: number) => `book:${bookId}:${idx}`

// ---------- channels ----------

const PassageId = z.string().trim().min(1).max(120)
const HighlightColorSchema = z.enum(HIGHLIGHT_COLORS)
const BookId = z.string().trim().min(1).max(80)
const ChapterIdx = z.number().int().min(0).max(1000)

export const readingContract = {
  'reading:library': channel<ReadingLibrary>()(NoInput),
  'reading:get': channel<PassageView>()(z.object({ id: PassageId })),
  'reading:complete': channel<ReadingResult>()(
    z.object({
      id: PassageId,
      seconds: clampedNumber(1, 4 * 3600),
      /** Chosen option index per question (same order as passage.questions); -1 = skipped. */
      answers: z.array(z.number().int().min(-1).max(10)).max(30),
    }),
  ),
  'reading:history': channel<ReadingHistoryEntry[]>()(
    z.object({ limit: z.number().int().min(1).max(200).optional(), passageId: PassageId.optional() }).optional(),
  ),
  'reading:savedWords': channel<string[]>()(NoInput),

  'reading:highlights': channel<ReadingHighlight[]>()(z.object({ passageId: PassageId })),
  'reading:addHighlight': channel<ReadingHighlight>()(
    z.object({
      passageId: PassageId,
      text: z.string().trim().min(1).max(2000),
      note: z.string().max(2000).default(''),
      color: HighlightColorSchema.default('amber'),
    }),
  ),
  'reading:updateHighlight': channel<ReadingHighlight>()(
    z.object({
      id: z.number().int().positive(),
      note: z.string().max(2000).optional(),
      color: HighlightColorSchema.optional(),
    }),
  ),
  'reading:deleteHighlight': channel<null>()(z.object({ id: z.number().int().positive() })),

  'reading:generate': channel<PassageSummary>()(
    z.object({
      cefr: CefrSchema,
      category: ReadingCategorySchema,
      topic: z.string().trim().max(120).default(''),
    }),
  ),
  'reading:deleteGenerated': channel<null>()(z.object({ id: PassageId })),
  'reading:explainSentence': channel<SentenceExplanation>()(
    z.object({
      passageId: PassageId.optional(),
      sentence: z.string().trim().min(2).max(1200),
      context: z.string().max(3000).optional(),
    }),
  ),
  'reading:retell': channel<RetellFeedback>()(z.object({ id: PassageId, text: z.string().trim().min(10).max(4000) })),

  'reading:books': channel<BookSummary[]>()(NoInput),
  'reading:bookStats': channel<BookStats>()(NoInput),
  'reading:bookReminder': channel<BookReminder>()(NoInput),
  'reading:setBookGoal': channel<BookGoal>()(
    z
      .object({ kind: z.enum(['minutes', 'chapters']), value: z.number().int().min(1).max(BOOK_GOAL_MAX.minutes) })
      .refine((g) => g.value <= BOOK_GOAL_MAX[g.kind], { message: 'Mục tiêu quá lớn.' }),
  ),
  'reading:setBookReminder': channel<BookReminder>()(
    z.object({
      enabled: z.boolean(),
      weekly: z.boolean().optional(),
      time: z
        .string()
        .regex(/^([01]\d|2[0-3]):[0-5]\d$/)
        .optional(),
    }),
  ),
  /** Remembers the paragraph being read (sent while scrolling, a few seconds apart). */
  'reading:saveChapterPosition': channel<{ ok: true }>()(
    z.object({ id: BookId, idx: ChapterIdx, para: z.number().int().min(0).max(100_000) }),
  ),
  /** An EPUB or .txt file picked in the renderer, base64 (the file itself may be up to 30 MB). */
  'reading:importBook': channel<BookSummary>()(
    z.object({ name: z.string().trim().min(1).max(260), base64: z.string().min(1).max(41_000_000) }),
  ),
  'reading:book': channel<BookView>()(z.object({ id: BookId })),
  /** Highlights, notes and saved words of one book, in reading order. */
  'reading:bookNotebook': channel<BookNotebook>()(z.object({ id: BookId })),
  /** Finds a word or phrase in every chapter of a book (case-insensitive). */
  'reading:searchBook': channel<BookSearchResult>()(z.object({ id: BookId, q: z.string().trim().min(2).max(80) })),
  'reading:bookChapter': channel<BookChapterView>()(z.object({ id: BookId, idx: ChapterIdx })),
  'reading:completeChapter': channel<BookChapterResult>()(
    z.object({ id: BookId, idx: ChapterIdx, seconds: clampedNumber(1, 6 * 3600) }),
  ),
  'reading:deleteBook': channel<null>()(z.object({ id: BookId })),
  /** The chapter's comprehension quiz (AI, made on first request and kept); `fresh` makes a new one. */
  'reading:chapterQuiz': channel<BookQuiz>()(z.object({ id: BookId, idx: ChapterIdx, fresh: z.boolean().optional() })),
  /** Saves every hard word of the chapter to the vocabulary (with the sentence it appears in). */
  'reading:saveHardWords': channel<{ saved: number; total: number }>()(z.object({ id: BookId, idx: ChapterIdx })),
  'reading:checkChapterQuiz': channel<BookQuizResult>()(
    z.object({ id: BookId, idx: ChapterIdx, answers: z.array(z.number().int().min(-1).max(10)).max(10) }),
  ),
} satisfies Record<`reading:${string}`, ChannelDef>

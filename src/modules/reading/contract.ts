// Hợp đồng IPC của module đọc: tên kênh bắt đầu bằng "reading:"
import { z } from 'zod'
import { CefrSchema, ReadingCategorySchema, type Cefr, type Question, type ReadingPassage } from '@shared/content'
import { channel, clampedNumber, NoInput, type ChannelDef } from '@shared/ipc'
import type { Reward, SkillLevel } from '@shared/types'

export type PassageSource = 'builtin' | 'ai'

export interface PassageSummary {
  id: string
  title: string
  category: ReadingPassage['category']
  cefr: Cefr
  topicTags: string[]
  summaryVi: string
  words: number
  /** Số phút đọc ước tính ở tốc độ thoải mái. */
  minutes: number
  source: PassageSource
  readCount: number
  /** Độ chính xác quiz tốt nhất 0..1, null nếu chưa làm. */
  bestScore: number | null
  bestWpm: number | null
  lastReadAt: string | null
  createdAt: string | null
}

export interface ReadingLibrary {
  passages: PassageSummary[]
  readingLevel: Cefr
  /** Id bài hợp trình độ đọc, bài chưa đọc xếp trước. */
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
  score: number
  /** Tỉ lệ ý chính đã nhắc tới, 0..1. */
  coverage: number
  mainPoints: { point: string; covered: boolean }[]
  strengths: string[]
  inaccuracies: string[]
  languageCorrections: { original: string; better: string; explanationVi: string }[]
  improvedVersion: string
  encouragementVi: string
}

// Mục tiêu đọc hằng ngày: số phút hoặc số chương
export interface BookGoal {
  kind: 'minutes' | 'chapters'
  value: number
}

export const BOOK_GOAL_DEFAULT: BookGoal = { kind: 'minutes', value: 15 }
export const BOOK_GOAL_MAX = { minutes: 240, chapters: 20 } as const

// Một ngày đọc theo giờ địa phương
export interface BookDay {
  date: string
  words: number
  chapters: number
  minutes: number
  met: boolean
}

// Thống kê tổng của mọi sách đã nhập
export interface BookStats {
  books: number
  booksFinished: number
  chaptersRead: number
  wordsRead: number
  minutes: number
  /** Từ/phút trên mọi chương được tính; null khi chưa có. */
  averageWpm: number | null
  chaptersThisWeek: number
  wordsThisWeek: number
  quizCorrect: number
  quizTotal: number
  days: BookDay[]
  goal: BookGoal
  goalMet: boolean
  /** Số ngày liên tiếp có chương được tính (tới hôm nay hoặc hôm qua). */
  streak: number
  readToday: boolean
}

export interface BookSummary {
  id: string
  title: string
  author: string
  language: string
  format: 'epub' | 'txt'
  cefr: Cefr
  words: number
  chapters: number
  chaptersDone: number
  wordsRead: number
  /** Sách dài quá giới hạn nhập nên bị cắt. */
  truncated: boolean
  /** Chương để đọc tiếp (chỉ số). */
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
  quizCorrect: number | null
  quizTotal: number | null
  /** Đoạn người học dừng lại (app hoặc điện thoại); null = từ đầu. */
  position: number | null
}

// Từ trong chương cao hơn trình độ đọc (từ gói CEFR, offline)
export interface BookWord {
  word: string
  form: string
  cefr: Cefr
  ipa: string | null
  pos: string | null
  vi: string[]
  count: number
}

// Câu hỏi đọc hiểu AI của một chương, tạo một lần rồi lưu
export interface BookQuiz {
  questions: Question[]
  last: { correct: number; total: number } | null
}

export interface BookQuizResult {
  correct: boolean[]
  score: number
  total: number
  /** Lần hoàn thành đầu: chỉ lần này mới được XP và tiến độ. */
  firstTime: boolean
  skill: SkillLevel | null
}

export interface BookView {
  book: BookSummary
  chapters: BookChapterInfo[]
  wordsDue: number
}

// Nhắc đọc buổi tối để giữ chuỗi ngày đọc
export interface BookReminder {
  enabled: boolean
  time: string
  telegram: boolean
  lastSent: string | null
  weekly: boolean
}

export const BOOK_REMINDER_DEFAULT = { enabled: true, time: '21:00', weekly: true } as const

export interface BookChapterView {
  book: BookSummary
  chapter: BookChapterInfo & { body: string }
  prev: number | null
  next: number | null
  highlights: ReadingHighlight[]
  hardWords: BookWord[]
  aiAvailable: boolean
}

export interface BookChapterResult {
  seconds: number
  wpm: number
  firstTime: boolean
  /** Đọc nhanh bất thường (lướt/bỏ qua): không có XP. */
  tooFast: boolean
  reward: Reward | null
  next: number | null
  book: BookSummary
}

// Một trang cỡ điện thoại của chương (đọc qua Telegram)
export interface BookPhonePage {
  book: BookSummary
  /** Mã số ngắn của sách cho nút Telegram (giới hạn 64 byte). */
  handle: number
  idx: number
  chapterTitle: string
  page: number
  pages: number
  paragraphs: string[]
  hardWords: BookWord[]
}

// Highlight hoặc ghi chú trong sách, kèm chương và đoạn
export interface BookNote extends ReadingHighlight {
  idx: number
  chapterTitle: string
  para: number
}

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

// Mọi thứ người học đã lưu từ một cuốn sách
export interface BookNotebook {
  book: BookSummary
  notes: BookNote[]
  words: BookSavedWord[]
  wordsDue: number
}

export interface BookSearchHit {
  idx: number
  chapterTitle: string
  para: number
  before: string
  match: string
  after: string
}

export interface BookSearchResult {
  query: string
  hits: BookSearchHit[]
  total: number
  chapters: number
}

// Tách đoạn như trình đọc; dùng chung để chỉ số đoạn khớp giữa app và main
export function splitParagraphs(body: string): string[] {
  return body
    .split(/\n\s*\n|\r?\n/)
    .map((p) => p.trim())
    .filter(Boolean)
}

// Id bài đọc dùng cho highlight trong chương sách
export const bookPassageId = (bookId: string, idx: number) => `book:${bookId}:${idx}`

const PassageId = z.string().trim().min(1).max(120)
const HighlightColorSchema = z.enum(HIGHLIGHT_COLORS)
const BookId = z.string().trim().min(1).max(80)
const ChapterIdx = z.number().int().min(0).max(1000)

export const readingContract = {
  'reading:library': channel<ReadingLibrary>()(NoInput),
  'reading:get': channel<PassageView>()(z.object({ id: PassageId })),
  'reading:complete': channel<ReadingResult>()(
    z.object({
      runId: z.uuid().optional(),
      id: PassageId,
      seconds: clampedNumber(1, 4 * 3600),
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
  'reading:saveChapterPosition': channel<{ ok: true }>()(
    z.object({ id: BookId, idx: ChapterIdx, para: z.number().int().min(0).max(100_000) }),
  ),
  'reading:importBook': channel<BookSummary>()(
    z.object({ name: z.string().trim().min(1).max(260), base64: z.string().min(1).max(41_000_000) }),
  ),
  'reading:book': channel<BookView>()(z.object({ id: BookId })),
  'reading:bookNotebook': channel<BookNotebook>()(z.object({ id: BookId })),
  'reading:searchBook': channel<BookSearchResult>()(z.object({ id: BookId, q: z.string().trim().min(2).max(80) })),
  'reading:bookChapter': channel<BookChapterView>()(z.object({ id: BookId, idx: ChapterIdx })),
  'reading:completeChapter': channel<BookChapterResult>()(
    z.object({ id: BookId, idx: ChapterIdx, seconds: clampedNumber(1, 6 * 3600) }),
  ),
  'reading:deleteBook': channel<null>()(z.object({ id: BookId })),
  'reading:chapterQuiz': channel<BookQuiz>()(z.object({ id: BookId, idx: ChapterIdx, fresh: z.boolean().optional() })),
  'reading:saveHardWords': channel<{ saved: number; total: number }>()(z.object({ id: BookId, idx: ChapterIdx })),
  'reading:checkChapterQuiz': channel<BookQuizResult>()(
    z.object({ id: BookId, idx: ChapterIdx, answers: z.array(z.number().int().min(-1).max(10)).max(10) }),
  ),
} satisfies Record<`reading:${string}`, ChannelDef>

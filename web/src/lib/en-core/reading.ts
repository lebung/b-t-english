import { comprehension } from '@shared/evidence'
import { evidenceRows } from '../evidence'
// Phiêu lưu đọc trên điện thoại: thư viện, chấm bài, highlight, dấu trang, yêu thích như ReadingService của desktop
// Ghi reading_history, reading_highlights, bookmarks, favorites, activity_log/xp_events, skill_levels
import { readingWpm } from '@core/text'
import { CEFR_LEVELS, type Cefr, type ReadingPassage } from '@shared/content'
import readingJson from '@content/reading.json'
import {
  estimateMinutes,
  passageWordCount,
  recommendPassages,
  scoreQuiz,
  slugify,
  targetWpm,
} from '@modules/reading/main/lib'
import { HIGHLIGHT_COLORS, splitParagraphs, type HighlightColor } from '@modules/reading/contract'
import type { PushRow, SyncCache } from '../sync'
import {
  activity,
  n,
  newKey,
  rowAt,
  rowOf,
  rowsOf,
  s,
  skillLevel,
  skillProgress,
  updateRow,
  type SkillLevelView,
} from './common'

export const BUILTIN: ReadingPassage[] = readingJson as unknown as ReadingPassage[]

export const CATEGORY_LABEL: Record<ReadingPassage['category'], string> = {
  'short-story': 'Truyện ngắn',
  article: 'Bài viết',
  news: 'Tin tức',
  science: 'Khoa học',
  technology: 'Công nghệ',
  business: 'Kinh doanh',
  psychology: 'Tâm lý học',
  philosophy: 'Triết học',
  fiction: 'Hư cấu',
}
export const CATEGORIES = Object.keys(CATEGORY_LABEL) as ReadingPassage['category'][]

export type PassageSource = 'builtin' | 'ai'

/** Bài AI lưu trên máy (IndexedDB), giống generated_content của desktop (không đồng bộ). */
export interface StoredPassage {
  passage: ReadingPassage
  createdAt: string
}

export interface LoadedPassage {
  passage: ReadingPassage
  source: PassageSource
  createdAt: string | null
}

export function allPassages(ai: StoredPassage[]): LoadedPassage[] {
  return [
    ...BUILTIN.map((passage) => ({ passage, source: 'builtin' as const, createdAt: null })),
    ...[...ai]
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((p) => ({ passage: p.passage, source: 'ai' as const, createdAt: p.createdAt })),
  ]
}

export interface HistoryEntry {
  key: string
  passageId: string
  words: number
  seconds: number
  wpm: number
  quizCorrect: number
  quizTotal: number
  createdAt: string
}

// Lịch sử đọc, mới trước
export function readingHistory(cache: SyncCache | null): HistoryEntry[] {
  return rowsOf(cache, 'reading_history')
    .map(([key, d]) => ({
      key,
      passageId: s(d.passage_id),
      words: n(d.words),
      seconds: n(d.seconds),
      wpm: n(d.wpm),
      quizCorrect: n(d.quiz_correct),
      quizTotal: n(d.quiz_total),
      createdAt: s(d.created_at),
    }))
    .filter((h) => h.passageId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
}

export interface PassageSummary {
  id: string
  title: string
  category: ReadingPassage['category']
  cefr: Cefr
  topicTags: string[]
  summaryVi: string
  words: number
  minutes: number
  source: PassageSource
  readCount: number
  bestScore: number | null
  bestWpm: number | null
  lastReadAt: string | null
}

export function summarize(l: LoadedPassage, history: HistoryEntry[]): PassageSummary {
  const mine = history.filter((h) => h.passageId === l.passage.id)
  const scores = mine.filter((h) => h.quizTotal > 0).map((h) => h.quizCorrect / h.quizTotal)
  const words = passageWordCount(l.passage.body)
  return {
    id: l.passage.id,
    title: l.passage.title,
    category: l.passage.category,
    cefr: l.passage.cefr,
    topicTags: l.passage.topicTags,
    summaryVi: l.passage.summaryVi,
    words,
    minutes: estimateMinutes(words, l.passage.cefr),
    source: l.source,
    readCount: mine.length,
    bestScore: scores.length ? Math.max(...scores) : null,
    bestWpm: mine.length ? Math.max(...mine.map((h) => h.wpm)) : null,
    lastReadAt: mine[0]?.createdAt ?? null,
  }
}

export interface Library {
  passages: PassageSummary[]
  level: SkillLevelView
  recommended: string[]
  stats: { completed: number; averageWpm: number | null; averageScore: number | null }
  history: HistoryEntry[]
}

// Trình độ đọc (kỹ năng reading)
export const readingLevel = (cache: SyncCache | null) => skillLevel(cache, 'reading')

export function library(cache: SyncCache | null, ai: StoredPassage[]): Library {
  const history = readingHistory(cache)
  const passages = allPassages(ai).map((l) => summarize(l, history))
  const level = readingLevel(cache)
  const scored = history.filter((h) => h.quizTotal > 0)
  return {
    passages,
    level,
    recommended: recommendPassages(passages, level.cefr, 4),
    stats: {
      completed: history.length,
      averageWpm: history.length ? Math.round(history.reduce((a, h) => a + h.wpm, 0) / history.length) : null,
      averageScore: scored.length
        ? Math.round((scored.reduce((a, h) => a + h.quizCorrect / h.quizTotal, 0) / scored.length) * 100) / 100
        : null,
    },
    history,
  }
}

// Mức tăng kỹ năng 0.5..3 theo độ chính xác và độ khó (ReadingService.progressDelta)
export function progressDelta(cefr: Cefr, accuracy: number, level: Cefr): number {
  const diff = CEFR_LEVELS.indexOf(cefr) - CEFR_LEVELS.indexOf(level)
  const challenge = diff >= 1 ? 1.25 : diff === 0 ? 1 : diff === -1 ? 0.6 : 0.35
  return Math.round(Math.min(3, Math.max(0.5, (0.5 + 2.5 * accuracy) * challenge)) * 10) / 10
}

export interface CompleteResult {
  rows: PushRow[]
  words: number
  seconds: number
  wpm: number
  correct: boolean[]
  count: number
  total: number
  accuracy: number
  xp: number
  skill: SkillLevelView
}

// Nộp bài: chấm quiz, WPM, XP và tiến độ kỹ năng (ReadingService.complete)
export function completeRows(
  cache: SyncCache | null,
  passage: ReadingPassage,
  secondsIn: number,
  answers: number[],
  now: Date,
  uuid: () => string = newKey,
): CompleteResult {
  const words = passageWordCount(passage.body)
  const seconds = Math.max(1, Math.min(4 * 3600, Math.round(secondsIn)))
  const wpm = readingWpm(words, seconds)
  const quiz = scoreQuiz(passage.questions, answers)
  const total = passage.questions.length
  const accuracy = total ? quiz.count / total : 0
  const nowIso = now.toISOString()
  const rows: PushRow[] = [
    rowOf(
      'reading_history',
      uuid(),
      {
        passage_id: passage.id,
        words,
        seconds,
        wpm,
        quiz_correct: quiz.count,
        quiz_total: total,
        created_at: nowIso,
      },
      now,
    ),
  ]
  rows.push(...evidenceRows(cache, comprehension('reading', passage.id, quiz.correct), now, rows[0]!.row_key))
  const act = activity(
    {
      type: 'reading_done',
      module: 'reading',
      skill: 'reading',
      minutes: Math.round((seconds / 60) * 10) / 10,
      score: accuracy,
      ref: passage.id,
      title: passage.title,
    },
    now,
    uuid,
  )
  rows.push(...act)
  const skill = skillProgress(cache, 'reading', progressDelta(passage.cefr, accuracy, readingLevel(cache).cefr), now)
  rows.push(skill.row)
  return {
    rows,
    words,
    seconds,
    wpm,
    correct: quiz.correct,
    count: quiz.count,
    total,
    accuracy,
    xp: n(act[1]?.data.amount),
    skill: skill.level,
  }
}

// ---------- highlight ----------

export interface Highlight {
  key: string
  passageId: string
  text: string
  note: string
  color: HighlightColor
  createdAt: string
}

const colorOf = (v: unknown): HighlightColor =>
  HIGHLIGHT_COLORS.includes(v as HighlightColor) ? (v as HighlightColor) : 'amber'

export function highlightsOf(cache: SyncCache | null, passageId?: string, prefix?: string): Highlight[] {
  return rowsOf(cache, 'reading_highlights')
    .map(([key, d]) => ({
      key,
      passageId: s(d.passage_id),
      text: s(d.text),
      note: s(d.note),
      color: colorOf(d.color),
      createdAt: s(d.created_at),
    }))
    .filter((h) => h.text && (passageId ? h.passageId === passageId : prefix ? h.passageId.startsWith(prefix) : true))
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.key.localeCompare(b.key))
}

export function addHighlightRow(
  input: { passageId: string; text: string; note?: string; color?: HighlightColor },
  now: Date,
  uuid: () => string = newKey,
): PushRow {
  return rowOf(
    'reading_highlights',
    uuid(),
    {
      passage_id: input.passageId,
      text: input.text.trim().slice(0, 2000),
      note: (input.note ?? '').trim().slice(0, 2000),
      color: input.color ?? 'amber',
      created_at: now.toISOString(),
    },
    now,
  )
}

export function updateHighlightRow(
  cache: SyncCache | null,
  key: string,
  patch: { note?: string; color?: HighlightColor },
  now: Date,
): PushRow {
  return updateRow(
    cache,
    'reading_highlights',
    key,
    {
      ...(patch.note !== undefined ? { note: patch.note.trim().slice(0, 2000) } : {}),
      ...(patch.color ? { color: patch.color } : {}),
    },
    now,
  )
}

export const deleteHighlightRow = (cache: SyncCache | null, key: string, now: Date) =>
  updateRow(cache, 'reading_highlights', key, {}, now, true)

export interface TextSegment {
  text: string
  highlight: Highlight | null
}

// Tách đoạn theo highlight; mỗi highlight tô lần xuất hiện đầu, chồng nhau thì bỏ (segmentByHighlights)
export function segmentByHighlights(text: string, highlights: Highlight[]): TextSegment[] {
  const ranges: { start: number; end: number; h: Highlight }[] = []
  const lower = text.toLowerCase()
  for (const h of highlights) {
    const needle = h.text.trim().toLowerCase()
    if (!needle) continue
    const start = lower.indexOf(needle)
    if (start >= 0) ranges.push({ start, end: start + needle.length, h })
  }
  ranges.sort((a, b) => a.start - b.start || b.end - a.end)
  const out: TextSegment[] = []
  let pos = 0
  for (const r of ranges) {
    if (r.start < pos) continue
    if (r.start > pos) out.push({ text: text.slice(pos, r.start), highlight: null })
    out.push({ text: text.slice(r.start, r.end), highlight: r.h })
    pos = r.end
  }
  if (pos < text.length) out.push({ text: text.slice(pos), highlight: null })
  return out.length ? out : [{ text, highlight: null }]
}

// ---------- dấu trang, yêu thích ----------

export interface BookmarkView {
  key: string
  ref: string
  title: string
  position: string
  createdAt: string
}

export function bookmarks(cache: SyncCache | null, ref?: string): BookmarkView[] {
  return rowsOf(cache, 'bookmarks')
    .filter(([, d]) => d.kind === 'reading' && (!ref || d.ref === ref))
    .map(([key, d]) => ({
      key,
      ref: s(d.ref),
      title: s(d.title),
      position: s(d.position),
      createdAt: s(d.created_at),
    }))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
}

// Đánh dấu một đoạn: bỏ dấu cũ của bài rồi thêm dấu mới (như trang đọc desktop)
export function bookmarkRows(
  cache: SyncCache | null,
  passage: { id: string; title: string },
  para: number,
  now: Date,
  uuid: () => string = newKey,
): PushRow[] {
  const rows = bookmarks(cache, passage.id).map((b) => updateRow(cache, 'bookmarks', b.key, {}, now, true))
  rows.push(
    rowOf(
      'bookmarks',
      uuid(),
      {
        kind: 'reading',
        ref: passage.id,
        title: passage.title.slice(0, 200),
        note: '',
        position: `p${para}`,
        created_at: now.toISOString(),
      },
      now,
    ),
  )
  return rows
}

export const favoriteKey = (ref: string) => `reading:${ref}`
export const isFavorite = (cache: SyncCache | null, ref: string) => !!rowAt(cache, 'favorites', favoriteKey(ref))
export const favoriteRefs = (cache: SyncCache | null) =>
  new Set(
    rowsOf(cache, 'favorites')
      .filter(([, d]) => d.kind === 'reading')
      .map(([, d]) => s(d.ref)),
  )

// Bật/tắt yêu thích (bảng favorites, khóa kind:ref)
export function toggleFavoriteRow(cache: SyncCache | null, ref: string, title: string, now: Date): PushRow {
  const key = favoriteKey(ref)
  if (rowAt(cache, 'favorites', key)) return updateRow(cache, 'favorites', key, {}, now, true)
  return rowOf(
    'favorites',
    key,
    { kind: 'reading', ref, title: title.slice(0, 200), created_at: now.toISOString() },
    now,
  )
}

// Bài AI mới: id duy nhất dạng ai-<slug>-<stamp>, câu hỏi có id theo bài
export function aiPassage(data: Omit<ReadingPassage, 'id'>, now: Date, taken: Set<string>): ReadingPassage {
  const base = `ai-${slugify(data.title, 36)}-${now.getTime().toString(36)}`
  let id = base
  for (let k = 2; taken.has(id); k++) id = `${base}-${k}`
  return { ...data, id, questions: data.questions.map((q, i) => ({ ...q, id: `${id}-q${i + 1}` })) }
}

export { splitParagraphs, targetWpm, HIGHLIGHT_COLORS, type HighlightColor }

export const formatClock = (total: number) => {
  const sec = Math.max(0, Math.floor(total))
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`
}

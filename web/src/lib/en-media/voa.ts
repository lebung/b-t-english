// VOA "Let's Learn English" trên điện thoại: như VoaService của desktop (danh sách bài, hoàn thành, từ khoá)
// File nội dung ~400 KB: chỉ các màn VOA (tải lười) import file này
import lessonsJson from '@content/packs/voa-lle/lessons.json'
import type { Cefr } from '@shared/content'
import { newKey, attemptRow } from '../progress'
import type { PushRow, SyncCache } from '../sync'
import { hasWord, recordRows, saveWordsRows, type WordSeed } from './common'

export const VOA_MODULE = 'voa'
export const VOA_SOURCE = 'https://learningenglish.voanews.com/p/5644.html'
export const VOA_CREDIT =
  "Lessons, video and audio: VOA Learning English – Let's Learn English (learningenglish.voanews.com), public domain."

export interface VoaMedia {
  url: string
  quality: string
  mb: number | null
}

export interface VoaLesson {
  id: string
  level: 1 | 2
  n: number
  cefr: Cefr
  title: string
  url: string
  transcript: { speaker: string; text: string }[]
  keyWords: { word: string; cefr: Cefr; vi: string; ipa?: string }[]
  media: { video?: VoaMedia; videoHq?: VoaMedia; audio?: VoaMedia; extra?: (VoaMedia & { title: string })[] }
}

export const VOA_LESSONS = (lessonsJson as unknown as { lessons: VoaLesson[] }).lessons

export const voaLesson = (id: string): VoaLesson | undefined => VOA_LESSONS.find((l) => l.id === id)

// Id các bài đã hoàn thành (lesson_attempts của module voa)
export function voaDone(cache: SyncCache | null): Set<string> {
  const out = new Set<string>()
  for (const r of Object.values(cache?.rows.lesson_attempts ?? {}))
    if (!r.deleted && r.data.module === VOA_MODULE && typeof r.data.content_ref === 'string')
      out.add(r.data.content_ref)
  return out
}

export interface VoaLevel {
  level: 1 | 2
  cefr: Cefr
  lessons: (Pick<VoaLesson, 'id' | 'level' | 'n' | 'title'> & { done: boolean; keyWords: number })[]
  done: number
}

// Danh sách bài theo Level 1 (A1) và Level 2 (A2), cùng bài kế tiếp chưa học
export function voaOverview(cache: SyncCache | null, lessons: VoaLesson[] = VOA_LESSONS) {
  const done = voaDone(cache)
  const levels: VoaLevel[] = ([1, 2] as const).map((level) => {
    const list = lessons
      .filter((l) => l.level === level)
      .map((l) => ({
        id: l.id,
        level: l.level,
        n: l.n,
        title: l.title,
        done: done.has(l.id),
        keyWords: l.keyWords.length,
      }))
    return { level, cefr: level === 1 ? 'A1' : 'A2', lessons: list, done: list.filter((l) => l.done).length }
  })
  const next = lessons.find((l) => !done.has(l.id)) ?? null
  return { levels, next, total: lessons.length, doneCount: done.size }
}

// Bài trước/sau trong danh sách
export function voaNeighbours(id: string, lessons: VoaLesson[] = VOA_LESSONS) {
  const i = lessons.findIndex((l) => l.id === id)
  return { prev: i > 0 ? (lessons[i - 1] ?? null) : null, next: i >= 0 ? (lessons[i + 1] ?? null) : null }
}

// Từ khoá của bài thành từ lưu vào kho, kèm dòng thoại chứa từ (như bankWords của desktop)
export function voaWordSeeds(l: VoaLesson): WordSeed[] {
  return l.keyWords.map((w) => {
    const re = new RegExp(`\\b${w.word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i')
    const line = l.transcript.find((t) => re.test(t.text))
    return {
      word: w.word,
      ipa: w.ipa,
      meaningVi: w.vi,
      examples: line ? [line.text] : [],
      context: `VOA Let's Learn English – ${l.title}`,
      cefr: w.cefr,
      topic: `VOA Level ${l.level}`,
      sourceModule: 'listening',
      sourceRef: `voa:${l.id}`,
    }
  })
}

// Số từ khoá đã có trong kho
export const voaSavedCount = (cache: SyncCache | null, l: VoaLesson) =>
  l.keyWords.filter((w) => hasWord(cache, w.word)).length

// Lưu tất cả từ khoá vào kho (không XP)
export function voaSaveWordsRows(cache: SyncCache | null, l: VoaLesson, now: Date) {
  return saveWordsRows(cache, voaWordSeeds(l), now, 'import')
}

// Hoàn thành bài: lesson_attempts, từ khoá vào kho, listening_done (XP nghe một lần); null nếu đã học
export function voaCompleteRows(
  cache: SyncCache | null,
  l: VoaLesson,
  minutesSpent: number,
  now: Date,
  uuid: () => string = newKey,
): { rows: PushRow[]; xp: number; added: number } | null {
  if (voaDone(cache).has(l.id)) return null
  const m = Math.max(3, Math.min(60, Math.round(minutesSpent) || 10))
  const attempt = attemptRow(
    {
      module: VOA_MODULE,
      contentRef: l.id,
      title: l.title,
      score: null,
      durationSec: m * 60,
      details: { level: l.level, n: l.n },
    },
    now,
    uuid,
  )
  const words = voaSaveWordsRows(cache, l, now)
  const rec = recordRows(
    {
      type: 'listening_done',
      module: VOA_MODULE,
      skill: 'listening',
      minutes: m,
      ref: `voa:${l.id}`,
      title: `VOA: ${l.title}`,
    },
    now,
    uuid,
  )
  return { rows: [attempt, ...words.rows, ...rec.rows], xp: rec.xp, added: words.added }
}

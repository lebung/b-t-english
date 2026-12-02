// IPC contract of the VOA module (channels 'voa:*'): VOA Learning English "Let's Learn English" Levels 1–2 – a video
// course for A1–A2 (public domain). Transcripts and key words are bundled; video and audio stream from VOA.
import { z } from 'zod'
import { channel, clampedNumber, NoInput, type ChannelDef } from '@shared/ipc'
import type { Cefr } from '@shared/content'
import type { Reward } from '@shared/types'

export interface VoaMedia {
  url: string
  quality: string
  mb: number | null
}

export interface VoaKeyWord {
  word: string
  cefr: Cefr
  vi: string
  ipa?: string
  saved: boolean
}

export interface VoaLessonCard {
  id: string
  level: 1 | 2
  n: number
  cefr: Cefr
  title: string
  done: boolean
  keyWords: number
}

export interface VoaOverview {
  levels: { level: 1 | 2; cefr: Cefr; lessons: VoaLessonCard[]; done: number }[]
  next: { id: string; title: string } | null
  credit: string
  source: string
}

export interface VoaLessonView {
  id: string
  level: 1 | 2
  n: number
  cefr: Cefr
  title: string
  url: string
  transcript: { speaker: string; text: string }[]
  keyWords: VoaKeyWord[]
  video: VoaMedia | null
  videoHq: VoaMedia | null
  audio: VoaMedia | null
  extra: (VoaMedia & { title: string })[]
  done: boolean
  prev: { id: string; title: string } | null
  next: { id: string; title: string } | null
  credit: string
}

const Id = z.string().regex(/^voa-l[12]-\d{2}$/)

export const voaContract = {
  'voa:overview': channel<VoaOverview>()(NoInput),
  'voa:lesson': channel<VoaLessonView>()(z.object({ id: Id })),
  /** Marks the lesson as studied (once: XP for listening); returns the updated lesson. */
  'voa:complete': channel<{ lesson: VoaLessonView; reward: Reward | null }>()(
    z.object({ id: Id, minutes: clampedNumber(0, 180).default(0) }),
  ),
  /** Saves the lesson's key words to the word bank (no XP). */
  'voa:saveWords': channel<{ added: number; lesson: VoaLessonView }>()(z.object({ id: Id })),
} satisfies Record<`voa:${string}`, ChannelDef>

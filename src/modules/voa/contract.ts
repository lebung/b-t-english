// Hợp đồng IPC của VOA "Let's Learn English" (public domain): video A1–A2, transcript đóng gói sẵn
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
  'voa:complete': channel<{ lesson: VoaLessonView; reward: Reward | null }>()(
    z.object({ id: Id, minutes: clampedNumber(0, 180).default(0) }),
  ),
  'voa:saveWords': channel<{ added: number; lesson: VoaLessonView }>()(z.object({ id: Id })),
} satisfies Record<`voa:${string}`, ChannelDef>

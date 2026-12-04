// Phần thuần của speaking chép từ desktop (src/modules/speaking/main/{metrics,pronunciation}.ts và contract.ts):
// web/tsconfig (composite) không cho import file ngoài danh sách include nên chép lại ở đây
import conversations from '@content/packs/cadence-pronunciation/conversations.json'
import modules from '@content/packs/cadence-pronunciation/modules.json'
import meta from '@content/packs/cadence-pronunciation/pack.json'
import phonemes from '@content/packs/cadence-pronunciation/phonemes.json'
import targets from '@content/packs/cadence-pronunciation/targets.json'
import {
  PronunciationPackSchema,
  type ConversationTurn,
  type PronunciationPack,
  type PronunciationWord,
} from '@shared/packs'
import type { SpeakingFeedback, SpeakingMeasured } from '@shared/types'
import { countWords, speakingMetrics } from '@core/text'
import type { RecordingAnalysis } from './audio'

const round1 = (v: number) => Math.round(v * 10) / 10

// ─────────────── metrics.ts ───────────────

// Số đo khách quan của một phiên (nghỉ từ VAD, WPM và độ chính xác từ)
export function measureSpeaking(
  a: RecordingAnalysis,
  transcript: string | null,
  target?: string | null,
): SpeakingMeasured {
  const speakingSec = Math.min(a.speakingSec, a.durationSec || a.speakingSec)
  const base = speakingMetrics({
    durationSec: a.durationSec,
    segments: speakingSec > 0 ? [{ start: 0, end: speakingSec }] : [],
    transcript,
    target: target ?? null,
  })
  return { ...base, pauseCount: a.pauseCount, longestPauseSec: round1(a.longestPauseSec) }
}

// Số giây tính cho nhiệm vụ nói: thời gian có tiếng hoặc ước lượng từ transcript
export function creditedSpeakingSeconds(measured: SpeakingMeasured, transcript: string | null): number {
  if (measured.speakingSec > 0) return Math.round(measured.speakingSec)
  const words = transcript ? countWords(transcript) : 0
  return Math.round(Math.min(measured.durationSec, words / 2.5))
}

// Điểm 0..1: độ chính xác từ nếu có câu mẫu, không thì trung bình điểm AI
export function sessionScore(measured: SpeakingMeasured, feedback: SpeakingFeedback | null): number | null {
  if (measured.wordAccuracy !== null) return measured.wordAccuracy
  if (!feedback) return null
  const parts = [
    feedback.pronunciation.score,
    feedback.fluency.score,
    feedback.grammar.score,
    feedback.vocabulary.score,
  ]
  return Math.round((parts.reduce((s, v) => s + v, 0) / parts.length / 10) * 100) / 100
}

// Biến thể giọng và quy ước phiên âm không tính là lỗi
const EQUIVALENT: string[][] = [
  ['ɹ', 'r', 'ɻ'],
  ['e', 'ɛ'],
  ['oʊ', 'əʊ'],
  ['ɒ', 'ɑ', 'ɑː'],
  ['ɜː', 'ɝ', 'ɜ', 'ɚː'],
  ['ə', 'ɚ'],
  ['iː', 'i'],
  ['uː', 'u'],
  ['ɔː', 'ɔ'],
  ['eə', 'ɛə', 'ɛɹ'],
  ['ɪə', 'ɪɹ'],
]

// So khớp âm vị khi căn chỉnh phát âm, du di khác biệt giọng vùng
export function samePhoneme(expected: string, actual: string): boolean {
  if (expected === actual) return true
  return EQUIVALENT.some((group) => group.includes(expected) && group.includes(actual))
}

// ─────────────── pronunciation.ts ───────────────

let cached: { pack: PronunciationPack | null; error: string | null } | null = null

// Bộ phát âm đã kiểm tra, hoặc null kèm lỗi khi file bị hỏng
export function loadPronunciationPack(): { pack: PronunciationPack | null; error: string | null } {
  if (cached) return cached
  const parsed = PronunciationPackSchema.safeParse({ meta, phonemes, modules, targets, conversations })
  cached = parsed.success
    ? { pack: parsed.data, error: null }
    : {
        pack: null,
        error: parsed.error.issues
          .slice(0, 3)
          .map((i) => `${i.path.join('.')}: ${i.message}`)
          .join('; '),
      }
  return cached
}

export interface PackAttribution {
  name: string
  license: 'MIT'
  source: string
  copyright: string
  attribution: string
}

// Thông tin ghi công của bộ phát âm
export function attributionOf(pack: PronunciationPack): PackAttribution {
  return {
    name: pack.meta.name,
    license: pack.meta.license,
    source: pack.meta.source,
    copyright: pack.meta.copyright,
    attribution: pack.meta.attribution,
  }
}

// ─────────────── contract.ts (kiểu hiển thị) ───────────────

export interface ScenarioInfo {
  level: string
  topic: string
  summary: string
  scenario: string
  focus: string[]
  passScore: number
  estimatedMinutes: number
  turns: ConversationTurn[]
}

export interface PronLessonSummary {
  id: string
  title: string
  type: 'theory' | 'practice' | 'exam'
  order: number
  wordCount: number
  attempts: number
  bestScore: number | null
  completed: boolean
}

export interface PronModuleView {
  id: string
  order: number
  title: string
  description: string
  phonemeFocus: string[]
  focusSymbols: string[]
  lessons: PronLessonSummary[]
  completedLessons: number
}

export interface PronWordView extends PronunciationWord {
  focusPhoneme: string | null
  cue: string | null
}

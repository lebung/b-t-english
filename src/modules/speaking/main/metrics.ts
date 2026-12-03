// Hàm thuần: số đo từ phân tích ghi âm, điểm phiên và so khớp âm vị
import type { SpeakingFeedback, SpeakingMeasured } from '@shared/types'
import { countWords, speakingMetrics } from '@core/text'
import type { RecordingAnalysis } from '../contract'

const round1 = (v: number) => Math.round(v * 10) / 10

// Cộng gộp phân tích của nhiều bản ghi (vd mọi lượt nhập vai)
export function combineAnalyses(list: RecordingAnalysis[]): RecordingAnalysis {
  return {
    durationSec: round1(list.reduce((s, a) => s + a.durationSec, 0)),
    speakingSec: round1(list.reduce((s, a) => s + a.speakingSec, 0)),
    pauseCount: list.reduce((s, a) => s + a.pauseCount, 0),
    longestPauseSec: round1(list.reduce((m, a) => Math.max(m, a.longestPauseSec), 0)),
  }
}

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

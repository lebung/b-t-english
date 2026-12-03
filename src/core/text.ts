// Tiện ích văn bản và chỉ số đo được cho bài viết/nói
import type { Cefr } from '@shared/content'
import type { SpeakingMeasured, TextMetrics } from '@shared/types'

// Tách từ tiếng Anh (giữ dạng viết tắt như don't), chuẩn hóa dấu nháy cong
export function tokenizeWords(text: string): string[] {
  return (text.toLowerCase().match(/[a-z]+(?:['’][a-z]+)*/g) ?? []).map((w) => w.replace('’', "'"))
}

// Tách câu ở dấu .!? theo sau là khoảng trắng và chữ hoa/số/ngoặc kép
export function splitSentences(text: string): string[] {
  return text
    .replace(/\s+/g, ' ')
    .split(/(?<=[.!?])\s+(?=[A-Z0-9"“'])/)
    .map((s) => s.trim())
    .filter(Boolean)
}

// Đếm số từ
export function countWords(text: string): number {
  return tokenizeWords(text).length
}

// Từ nối dùng để đếm mức liên kết ý trong bài viết
const LINKING_WORDS = [
  'however',
  'therefore',
  'moreover',
  'furthermore',
  'although',
  'because',
  'while',
  'whereas',
  'consequently',
  'in addition',
  'on the other hand',
  'for example',
  'for instance',
  'as a result',
  'nevertheless',
  'firstly',
  'secondly',
  'finally',
  'in conclusion',
  'despite',
  'unless',
  'since',
]

// Các chỉ số đo được của bài viết, kèm dự đoán bậc CEFR theo heuristic
export function textMetrics(text: string): TextMetrics {
  const words = tokenizeWords(text)
  const sentences = splitSentences(text)
  const unique = new Set(words)
  const lower = ` ${text.toLowerCase().replace(/\s+/g, ' ')} `
  const linkingWords = LINKING_WORDS.reduce((n, w) => n + (lower.split(` ${w}`).length - 1), 0)
  const avgSentenceLength = sentences.length ? words.length / sentences.length : 0
  const lexicalDiversity = movingTtr(words)
  const longWordRatio = words.length ? words.filter((w) => w.length >= 7).length / words.length : 0
  const metrics: Omit<TextMetrics, 'heuristicCefr'> = {
    words: words.length,
    sentences: sentences.length,
    avgSentenceLength: round(avgSentenceLength, 1),
    lexicalDiversity: round(lexicalDiversity, 2),
    longWordRatio: round(longWordRatio, 2),
    linkingWords,
  }
  return { ...metrics, heuristicCefr: heuristicCefr(metrics, unique.size) }
}

// TTR phụ thuộc độ dài nên dùng trung bình cửa sổ 50 từ (kiểu MSTTR) cho văn bản dài
function movingTtr(words: string[]): number {
  if (words.length === 0) return 0
  const win = 50
  if (words.length <= win) return new Set(words).size / words.length
  let sum = 0
  let n = 0
  for (let i = 0; i + win <= words.length; i += 10) {
    sum += new Set(words.slice(i, i + win)).size / win
    n++
  }
  return sum / n
}

// Đoán bậc từ các đặc trưng đo được; UI luôn gắn nhãn đây là heuristic
export function heuristicCefr(m: Omit<TextMetrics, 'heuristicCefr'>, uniqueWords: number): Cefr {
  if (m.words < 8) return 'A1'
  let points = 0
  if (m.avgSentenceLength >= 8) points++
  if (m.avgSentenceLength >= 13) points++
  if (m.avgSentenceLength >= 18) points++
  if (m.longWordRatio >= 0.12) points++
  if (m.longWordRatio >= 0.2) points++
  if (m.linkingWords >= 2) points++
  if (m.lexicalDiversity >= 0.6 && uniqueWords >= 40) points++
  if (uniqueWords >= 120) points++
  const levels: Cefr[] = ['A1', 'A2', 'A2', 'B1', 'B1', 'B2', 'B2', 'C1', 'C1']
  return levels[Math.min(points, levels.length - 1)] as Cefr
}

// Làm tròn d chữ số thập phân
const round = (v: number, d: number) => Math.round(v * 10 ** d) / 10 ** d

// So khớp từng từ (Levenshtein trên token) giữa câu mẫu và câu nhận dạng được
export function compareWords(
  target: string,
  spoken: string,
): { accuracy: number; matched: number; missing: string[]; extra: string[] } {
  const a = tokenizeWords(target)
  const b = tokenizeWords(spoken)
  const dp: number[][] = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0))
  for (let i = 0; i <= a.length; i++) (dp[i] as number[])[0] = i
  for (let j = 0; j <= b.length; j++) (dp[0] as number[])[j] = j
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1
      const row = dp[i] as number[]
      const prev = dp[i - 1] as number[]
      row[j] = Math.min((prev[j] as number) + 1, (row[j - 1] as number) + 1, (prev[j - 1] as number) + cost)
    }
  // Truy vết ngược để gom từ khớp, từ thiếu và từ thừa
  let i = a.length
  let j = b.length
  let matched = 0
  const missing: string[] = []
  const extra: string[] = []
  while (i > 0 || j > 0) {
    const cur = (dp[i] as number[])[j] as number
    if (i > 0 && j > 0 && a[i - 1] === b[j - 1] && cur === ((dp[i - 1] as number[])[j - 1] as number)) {
      matched++
      i--
      j--
    } else if (i > 0 && j > 0 && cur === ((dp[i - 1] as number[])[j - 1] as number) + 1) {
      missing.unshift(a[i - 1] as string)
      extra.unshift(b[j - 1] as string)
      i--
      j--
    } else if (i > 0 && cur === ((dp[i - 1] as number[])[j] as number) + 1) {
      missing.unshift(a[i - 1] as string)
      i--
    } else {
      extra.unshift(b[j - 1] as string)
      j--
    }
  }
  return { accuracy: a.length ? matched / a.length : 0, matched, missing, extra }
}

// Chỉ số nói đo được; segments là đoạn có tiếng (giây) do renderer phát hiện từ micro
export function speakingMetrics(input: {
  durationSec: number
  segments: { start: number; end: number }[]
  transcript: string | null
  target?: string | null
}): SpeakingMeasured {
  // Đếm quãng nghỉ từ 0.5 giây trở lên giữa các đoạn
  const segs = [...input.segments].sort((x, y) => x.start - y.start)
  const speakingSec = segs.reduce((s, x) => s + Math.max(0, x.end - x.start), 0)
  let pauseCount = 0
  let longestPause = 0
  for (let k = 1; k < segs.length; k++) {
    const gap = (segs[k] as { start: number }).start - (segs[k - 1] as { end: number }).end
    if (gap >= 0.5) {
      pauseCount++
      longestPause = Math.max(longestPause, gap)
    }
  }
  const words = input.transcript ? countWords(input.transcript) : 0
  const cmp = input.target && input.transcript !== null ? compareWords(input.target, input.transcript ?? '') : null
  return {
    durationSec: round(input.durationSec, 1),
    speakingSec: round(speakingSec, 1),
    wordsPerMinute: input.transcript && speakingSec > 1 ? Math.round((words / speakingSec) * 60) : null,
    pauseCount,
    longestPauseSec: round(longestPause, 1),
    wordAccuracy: cmp ? round(cmp.accuracy, 2) : null,
    matchedWords: cmp ? cmp.matched : null,
    missingWords: cmp ? cmp.missing : [],
    extraWords: cmp ? cmp.extra : [],
  }
}

// Chuẩn hóa đáp án tự do cho chép chính tả/điền chỗ trống (hoa thường, dấu câu, nháy cong)
export function normalizeAnswer(s: string): string {
  return s
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/[^a-z0-9' ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

// Chọn ô trống cho bài điền từ: từ nội dung từ 4 chữ trở lên, tất định theo seed
export function pickBlanks(sentence: string, count: number, seed: number): number[] {
  const tokens = sentence.split(/\s+/)
  // Từ chức năng không được chọn làm ô trống
  const STOP = new Set([
    'this',
    'that',
    'with',
    'have',
    'from',
    'they',
    'them',
    'there',
    'their',
    'what',
    'when',
    'your',
    'would',
    'could',
    'were',
    'been',
  ])
  const candidates = tokens
    .map((t, idx) => ({ idx, w: t.replace(/[^A-Za-z']/g, '') }))
    .filter((x) => x.w.length >= 4 && !STOP.has(x.w.toLowerCase()))
  const out: number[] = []
  let s = seed
  while (out.length < count && candidates.length) {
    s = (s * 9301 + 49297) % 233280
    const pick = candidates.splice(s % candidates.length, 1)[0]
    if (pick) out.push(pick.idx)
  }
  return out.sort((x, y) => x - y)
}

// Tính từ/giây thành từ/phút
export function readingWpm(words: number, seconds: number): number {
  if (seconds <= 0) return 0
  return Math.round((words / seconds) * 60)
}

// Xuống dòng, tab và ký tự điều khiển C0/C1 thành khoảng trắng (khớp chúng là chủ đích)
// eslint-disable-next-line no-control-regex
const CONTROL_CHARS = /[\u0000-\u001f\u007f-\u009f]/g
// Ký tự ẩn dễ giả mạo/ẩn chữ (zero-width, LRM/RLM, bidi); giữ ZWJ/ZWNJ cho emoji và chữ viết
const INVISIBLE_CHARS = /[\u200b\u200e\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g

// Nhãn một dòng: bỏ ký tự điều khiển/ẩn, cắt theo max không chẻ cặp thay thế; escape markup do nơi xuất lo
export function cleanInline(s: string, max: number): string {
  const one = s.replace(INVISIBLE_CHARS, '').replace(CONTROL_CHARS, ' ').replace(/\s+/g, ' ').trim()
  return Array.from(one).slice(0, max).join('').trim()
}

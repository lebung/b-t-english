// Hàm thuần cho chế độ luyện và sổ từ (không React/DOM), test ở tests/unit/vocabulary-practice.test.ts

export type Rng = () => number

// PRNG nhỏ có seed để vòng luyện lặp lại được trong test
export function mulberry32(seed: number): Rng {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// Xáo trộn mảng (không đổi mảng gốc)
export function shuffle<T>(xs: readonly T[], rng: Rng = Math.random): T[] {
  const a = [...xs]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    const tmp = a[i] as T
    a[i] = a[j] as T
    a[j] = tmp
  }
  return a
}

// Chuẩn hóa nghĩa để so sánh
const normMeaning = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFC')
    .replace(/[()[\].,;:!?"'“”‘’]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
export const normWord = (s: string) => s.toLowerCase().replace(/[’‘`]/g, "'").replace(/\s+/g, ' ').trim()

export interface WordLike {
  word: string
  meaningVi: string
}

export interface Mcq {
  /** Thứ được hỏi (từ, hoặc nghĩa với câu hỏi đảo) */
  prompt: string
  options: string[]
  answerIndex: number
}

// Trắc nghiệm nghĩa: đáp án nhiễu từ sổ từ rồi từ điển; null khi không có đáp án nhiễu
export function buildMeaningMcq(
  target: WordLike,
  pool: readonly WordLike[],
  rng: Rng = Math.random,
  size = 4,
): Mcq | null {
  const right = target.meaningVi.trim()
  if (!right) return null
  const seen = new Set([normMeaning(right)])
  const distractors: string[] = []
  for (const w of shuffle(pool, rng)) {
    if (distractors.length >= size - 1) break
    if (normWord(w.word) === normWord(target.word)) continue
    const m = w.meaningVi.trim()
    const key = normMeaning(m)
    if (!m || seen.has(key)) continue
    seen.add(key)
    distractors.push(m)
  }
  if (!distractors.length) return null
  const options = shuffle([right, ...distractors], rng)
  return { prompt: target.word, options, answerIndex: options.indexOf(right) }
}

// Độ gần để chọn đáp án nhiễu khó cho bài nghe (đầu giống, độ dài gần)
function closeness(a: string, b: string): number {
  let prefix = 0
  while (prefix < a.length && a[prefix] === b[prefix]) prefix++
  return prefix * 2 - Math.abs(a.length - b.length)
}

// Nghe chọn từ viết; đáp án nhiễu ưu tiên từ giống hình/âm
export function buildListeningMcq(
  target: WordLike,
  pool: readonly WordLike[],
  rng: Rng = Math.random,
  size = 4,
): Mcq | null {
  const t = normWord(target.word)
  const candidates = [...new Map(pool.map((w) => [normWord(w.word), w.word.trim()])).entries()]
    .filter(([k]) => k && k !== t)
    .map(([k, word]) => ({ word, score: closeness(t, k) + rng() * 2 }))
    .sort((a, b) => b.score - a.score)
  const distractors = candidates.slice(0, size - 1).map((c) => c.word)
  if (!distractors.length) return null
  const options = shuffle([target.word.trim(), ...distractors], rng)
  return { prompt: target.word.trim(), options, answerIndex: options.indexOf(target.word.trim()) }
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

export interface Cloze {
  before: string
  after: string
  /** Dạng của từ đúng như trong câu */
  answer: string
}

// Che từ trong câu, hiểu biến thể thường gặp và cụm nhiều từ; null nếu không tìm thấy
export function buildCloze(word: string, sentence: string): Cloze | null {
  const w = word.trim()
  if (!w || !sentence.trim()) return null
  const forms = [`${escapeRe(w)}(?:s|es|ed|d|ing|er|est|ly|'s|’s)?`]
  if (/e$/i.test(w)) forms.push(`${escapeRe(w.slice(0, -1))}(?:ing|ed)`)
  if (/y$/i.test(w)) forms.push(`${escapeRe(w.slice(0, -1))}(?:ies|ied)`)
  if (/[^aeiou][aeiou][bdgmnprt]$/i.test(w)) forms.push(`${escapeRe(w)}${escapeRe(w.slice(-1))}(?:ed|ing|er)`)
  const re = new RegExp(`(^|[^\\p{L}\\p{N}])(${forms.join('|')})(?![\\p{L}\\p{N}])`, 'iu')
  const m = re.exec(sentence)
  if (!m || m[2] === undefined) return null
  const start = m.index + (m[1]?.length ?? 0)
  return { before: sentence.slice(0, start), after: sentence.slice(start + m[2].length), answer: m[2] }
}

// Ví dụ đầu tiên (hoặc câu ngữ cảnh) có thể thành câu điền chỗ trống
export function pickCloze(item: {
  word: string
  examples: readonly string[]
  context?: string
}): (Cloze & { sentence: string }) | null {
  for (const s of [...item.examples, item.context ?? '']) {
    const c = buildCloze(item.word, s)
    if (c) return { ...c, sentence: s }
  }
  return null
}

// Khoảng cách chỉnh sửa giữa hai chuỗi
export function levenshtein(a: string, b: string): number {
  if (a === b) return 0
  if (!a.length) return b.length
  if (!b.length) return a.length
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    const cur = [i]
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1
      cur[j] = Math.min((prev[j] ?? 0) + 1, (cur[j - 1] ?? 0) + 1, (prev[j - 1] ?? 0) + cost)
    }
    prev = cur
  }
  return prev[b.length] ?? 0
}

export type SpellingGrade = 'correct' | 'close' | 'wrong'

// Chấm bài gõ: khớp đúng (bỏ qua hoa/thường, khoảng trắng) hoặc sai một lỗi với từ từ 4 chữ
export function gradeSpelling(expected: string, input: string): SpellingGrade {
  const e = normWord(expected)
  const i = normWord(input)
  if (!i) return 'wrong'
  if (e === i) return 'correct'
  const limit = e.length >= 8 ? 2 : e.length >= 4 ? 1 : 0
  return levenshtein(e, i) <= limit ? 'close' : 'wrong'
}

// Gợi ý chữ cái: giữ khoảng trắng và gạch nối của cụm
export function letterHint(word: string): string {
  const w = word.trim()
  return [...w].map((ch, i) => (i === 0 || i === w.length - 1 || !/[\p{L}]/u.test(ch) ? ch : '_')).join(' ')
}

export type Strength = 'new' | 'weak' | 'fair' | 'strong'

// Mức sức nhớ từ FSRS retrievability (0..1) và trạng thái ôn
export function strengthOf(review: { state: string; retrievability: number; reps: number }): Strength {
  if (review.state === 'new' || review.reps === 0) return 'new'
  if (review.retrievability >= 0.9) return 'strong'
  if (review.retrievability >= 0.7) return 'fair'
  return 'weak'
}

// Cột biểu đồ dự báo: chiều cao theo `height`, có cột tối thiểu nhìn thấy
export function forecastBars(
  forecast: readonly { date: string; count: number }[],
  height: number,
): { date: string; count: number; h: number }[] {
  const max = Math.max(1, ...forecast.map((f) => f.count))
  return forecast.map((f) => ({ ...f, h: f.count ? Math.max(3, Math.round((f.count / max) * height)) : 1 }))
}

// Chọn từ luyện, yếu nhất trước, xáo nửa yếu để đa dạng
export function pickPracticeSet<T extends { review: { retrievability: number; state: string; reps: number } }>(
  items: readonly T[],
  count: number,
  rng: Rng = Math.random,
): T[] {
  const sorted = [...items].sort((a, b) => {
    const ra = a.review.reps === 0 ? 0.5 : a.review.retrievability
    const rb = b.review.reps === 0 ? 0.5 : b.review.retrievability
    return ra - rb
  })
  const head = sorted.slice(0, Math.max(count * 2, Math.ceil(sorted.length / 2)))
  return shuffle(head, rng).slice(0, count)
}

// Tách danh sách người dùng nhập (mỗi dòng, hoặc dấu phẩy với mục ngắn)
export function splitList(text: string, allowCommas = false): string[] {
  const parts = text.split(allowCommas ? /[\n,;]/ : /\n/)
  return [...new Set(parts.map((p) => p.trim()).filter(Boolean))]
}

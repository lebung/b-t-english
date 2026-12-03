// Chấm IELTS: bảng band, làm tròn band tổng, kiểm tra đáp án điền chỗ trống

export type IeltsFormat = 'academic' | 'general'
export type IeltsSkill = 'listening' | 'reading' | 'writing' | 'speaking'

type Table = readonly (readonly [number, number])[]

// Bảng [điểm thô tối thiểu trên 40, band], từ cao xuống thấp; chỉ là ước lượng
export const LISTENING_TABLE: Table = [
  [39, 9],
  [37, 8.5],
  [35, 8],
  [32, 7.5],
  [30, 7],
  [26, 6.5],
  [23, 6],
  [18, 5.5],
  [16, 5],
  [13, 4.5],
  [11, 4],
  // Dưới 11 bảng chính thức dừng; nối tiếp cùng bước để điểm thấp vẫn có band
  [8, 3.5],
  [6, 3],
  [4, 2.5],
  [1, 2],
]

// Bảng Reading Academic
export const ACADEMIC_READING_TABLE: Table = [
  [39, 9],
  [37, 8.5],
  [35, 8],
  [33, 7.5],
  [30, 7],
  [27, 6.5],
  [23, 6],
  [19, 5.5],
  [15, 5],
  [13, 4.5],
  [10, 4],
  [8, 3.5],
  [6, 3],
  [4, 2.5],
  [1, 2],
]

// Bảng Reading General Training
export const GENERAL_READING_TABLE: Table = [
  [40, 9],
  [39, 8.5],
  [37, 8],
  [36, 7.5],
  [34, 7],
  [32, 6.5],
  [30, 6],
  [27, 5.5],
  [23, 5],
  [19, 4.5],
  [15, 4],
  [12, 3.5],
  [9, 3],
  [6, 2.5],
  [1, 2],
]

// Nguồn tham khảo cho các quy đổi band (hiển thị trong app)
export const BAND_SOURCES = {
  rounding: 'https://ielts.org/for-test-takers/how-ielts-is-scored',
  listening: 'https://ielts.idp.com/results/scores/listening',
  reading: 'https://ielts.idp.com/results/scores/reading',
  descriptors: 'https://ielts.org/take-a-test/preparation-resources/understanding-band-scores',
}

// Quy điểm thô về thang 40 (phần luyện có thể ít hơn 40 câu) rồi tra bảng
function fromTable(table: Table, raw: number, outOf: number): number {
  const scaled = outOf > 0 ? Math.round((Math.max(0, Math.min(raw, outOf)) / outOf) * 40) : 0
  for (const [min, band] of table) if (scaled >= min) return band
  return 0
}

// Band Listening từ điểm thô
export function listeningBand(raw: number, outOf = 40): number {
  return fromTable(LISTENING_TABLE, raw, outOf)
}

// Band Reading theo dạng Academic/General
export function readingBand(raw: number, format: IeltsFormat, outOf = 40): number {
  return fromTable(format === 'general' ? GENERAL_READING_TABLE : ACADEMIC_READING_TABLE, raw, outOf)
}

// Làm tròn trung bình về band IELTS: .25 lên .5, .75 lên band nguyên kế tiếp
export function roundBand(mean: number): number {
  if (!Number.isFinite(mean)) return 0
  // Lấy phần tư bên dưới để tránh sai số số thực như 6.2499999
  const r = Math.floor(mean * 4 + 1e-9) / 4
  const whole = Math.floor(r)
  const frac = r - whole
  const band = frac < 0.25 ? whole : frac < 0.75 ? whole + 0.5 : whole + 1
  return Math.max(0, Math.min(9, band))
}

// Band tổng: trung bình bốn kỹ năng, làm tròn theo luật IELTS
export function overallBand(bands: Record<IeltsSkill, number>): number {
  return roundBand((bands.listening + bands.reading + bands.writing + bands.speaking) / 4)
}

// Band một bài viết/nói từ các tiêu chí (mỗi tiêu chí 0-9, bước nửa band)
export function criteriaBand(criteria: number[]): number {
  if (!criteria.length) return 0
  return roundBand(criteria.reduce((a, b) => a + b, 0) / criteria.length)
}

// Band Writing: Task 2 tính gấp đôi Task 1 (cách gộp chính xác không công bố, đây là ước lượng)
export function writingBand(task1: number, task2: number): number {
  return roundBand((task1 + 2 * task2) / 3)
}

// Chuẩn hóa đáp án: bỏ khác biệt hoa/thường, dấu nháy, gạch, khoảng trắng mà giám khảo bỏ qua
export function normalizeAnswer(s: string): string {
  return s
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[‘’ʼ]/g, "'")
    .replace(/[–—]/g, '-')
    .replace(/\s+/g, ' ')
    .replace(/^[\s"'.,;:!?()]+|[\s"'.,;:!?()]+$/g, '')
    .replace(/\s*-\s*/g, '-')
    .trim()
}

// Đếm từ theo kiểu IELTS: từ có gạch nối là một từ, số tính riêng
export function countWords(s: string): { words: number; numbers: number } {
  const tokens = normalizeAnswer(s).split(' ').filter(Boolean)
  let numbers = 0
  let words = 0
  for (const t of tokens) {
    if (/^[\d.,:/]+(st|nd|rd|th|am|pm|p\.m|a\.m|%)?$/.test(t)) numbers++
    else words++
  }
  return { words, numbers }
}

/** Giới hạn từ của câu điền; numbers = có thể thêm một số. */
export interface WordLimit {
  words: number
  numbers: boolean
}

// Vượt giới hạn từ thì đáp án không được điểm
export function overLimit(answer: string, limit: WordLimit | null): boolean {
  if (!limit) return false
  const { words, numbers } = countWords(answer)
  if (limit.numbers) return words > limit.words || words + numbers > limit.words + 1
  return words + numbers > limit.words
}

// Chấm đáp án điền chỗ trống: bỏ qua hoa/thường, dấu câu quanh, và phải đúng giới hạn từ
export function checkAnswer(given: string | null | undefined, accepted: string[], limit: WordLimit | null): boolean {
  const g = normalizeAnswer(given ?? '')
  if (!g) return false
  if (overLimit(given ?? '', limit)) return false
  const variants = (a: string) => {
    const n = normalizeAnswer(a)
    // "6.45" và "6:45", "1,500" và "1500" là cùng một đáp án
    return [n, n.replace(/(\d)[.:](\d)/g, '$1:$2'), n.replace(/(\d),(\d)/g, '$1$2')]
  }
  const mine = variants(g)
  return accepted.some((a) => variants(a).some((v) => mine.includes(v)))
}

// Band cần đạt ở một kỹ năng để đạt mục tiêu tổng, cho ba kỹ năng còn lại (null nếu không thể)
export function bandNeeded(target: number, others: number[]): number | null {
  for (let b = 0; b <= 9; b += 0.5) {
    const mean = (others.reduce((a, x) => a + x, 0) + b) / (others.length + 1)
    if (roundBand(mean) >= target) return b
  }
  return null
}

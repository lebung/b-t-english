// Căn chỉnh âm vị IPA bằng Levenshtein giữa âm mong đợi và âm nhận dạng
// Derived from pstepanovum/Cadence@9d94329 (MIT, © 2026 Pavel Stepanov) – phoneme alignment rewritten in TypeScript.

export type PhonemeOpKind = 'match' | 'substitute' | 'delete' | 'insert'

export interface PhonemeOp {
  op: PhonemeOpKind
  /** Âm mong đợi (null nếu là âm chèn thêm). */
  expected: string | null
  /** Âm nhận dạng được (null nếu là âm bị thiếu). */
  actual: string | null
  expectedIndex: number | null
  actualIndex: number | null
}

export interface PhonemeAlignment {
  ops: PhonemeOp[]
  /** Khoảng cách Levenshtein (mỗi phép thay/xóa/chèn tính 1). */
  distance: number
  /** 1 - distance/max(expected, actual, 1), giới hạn 0..1; hai chuỗi rỗng được 1. */
  accuracy: number
  matches: number
  substitutions: number
  deletions: number
  insertions: number
}

export interface AlignOptions {
  /** So sánh tùy biến, vd coi 'r' như 'ɹ'; mặc định so sánh chuỗi chặt. */
  isSame?: (expected: string, actual: string) => boolean
}

// Âm nhiều ký tự, ghép tham lam nên 'tʃ' được ưu tiên hơn 't'
const MULTI_CHAR_PHONEMES = ['tʃ', 'dʒ', 'eɪ', 'aɪ', 'ɔɪ', 'aʊ', 'oʊ', 'əʊ', 'ɪə', 'eə', 'ɛə', 'ʊə'] as const

// Ký hiệu bị bỏ hẳn: trọng âm, ngắt âm tiết, gạch/ngoặc IPA, bật hơi, dấu nối
const IGNORED = new Set(['ˈ', 'ˌ', "'", '.', '/', '[', ']', '(', ')', 'ʰ', '͡', '͜', '‿', '|'])
const LENGTH_MARKS = new Set(['ː', 'ˑ'])

// Cách viết ASCII/một mã sang dạng chuẩn dùng trong gói nội dung
const CANONICAL: Readonly<Record<string, string>> = {
  ':': 'ː',
  g: 'ɡ',
  ʧ: 'tʃ',
  ʤ: 'dʒ',
}

// Chuẩn hóa IPA: NFC, dấu hai chấm thành dấu kéo dài, ligature thành cặp, bỏ trọng âm
export function normalizeIpa(ipa: string): string {
  let out = ''
  for (const ch of ipa.normalize('NFC')) {
    if (IGNORED.has(ch)) continue
    out += CANONICAL[ch] ?? ch
  }
  return out
}

// Dấu kết hợp (diacritic) thuộc về âm đứng trước
function isCombining(ch: string): boolean {
  return /\p{M}/u.test(ch)
}

// Tách một cụm IPA liền thành các âm vị
function tokenizeChunk(chunk: string): string[] {
  const chars = Array.from(chunk)
  const tokens: string[] = []
  let i = 0
  while (i < chars.length) {
    const ch = chars[i] as string
    // Dấu kéo dài/kết hợp gắn vào âm trước (iː, uː...); dấu lẻ ở đầu bị bỏ
    if (LENGTH_MARKS.has(ch) || isCombining(ch)) {
      if (tokens.length > 0) {
        if (LENGTH_MARKS.has(ch)) tokens[tokens.length - 1] += 'ː'
        else tokens[tokens.length - 1] += ch
      }
      i += 1
      continue
    }
    const pair = ch + (chars[i + 1] ?? '')
    if ((MULTI_CHAR_PHONEMES as readonly string[]).includes(pair)) {
      tokens.push(pair)
      i += 2
    } else {
      tokens.push(ch)
      i += 1
    }
  }
  return tokens
}

// Tách chuỗi IPA thành âm vị: có khoảng trắng thì giữ nguyên, liền thì tách tham lam
export function tokenizeIpa(ipa: string): string[] {
  const normalized = normalizeIpa(ipa)
  return normalized
    .split(/\s+/)
    .filter((chunk) => chunk.length > 0)
    .flatMap(tokenizeChunk)
}

// Căn chỉnh âm mong đợi và âm nhận dạng (Levenshtein có truy vết) rồi chấm điểm
export function alignPhonemes(
  expected: readonly string[],
  actual: readonly string[],
  options: AlignOptions = {},
): PhonemeAlignment {
  const same = options.isSame ?? ((a: string, b: string) => a === b)
  const rows = expected.length
  const cols = actual.length
  const dp: number[][] = Array.from({ length: rows + 1 }, () => new Array<number>(cols + 1).fill(0))
  const at = (i: number, j: number): number => (dp[i] as number[])[j] as number
  for (let i = 0; i <= rows; i++) (dp[i] as number[])[0] = i
  for (let j = 0; j <= cols; j++) (dp[0] as number[])[j] = j

  // Điền bảng quy hoạch động khoảng cách chỉnh sửa
  for (let i = 1; i <= rows; i++) {
    const row = dp[i] as number[]
    for (let j = 1; j <= cols; j++) {
      const cost = same(expected[i - 1] as string, actual[j - 1] as string) ? 0 : 1
      row[j] = Math.min(at(i - 1, j) + 1, at(i, j - 1) + 1, at(i - 1, j - 1) + cost)
    }
  }

  // Truy vết từ góc dưới phải: ưu tiên chéo, rồi xóa, rồi chèn (như bản gốc)
  const ops: PhonemeOp[] = []
  let i = rows
  let j = cols
  while (i > 0 || j > 0) {
    const exp = expected[i - 1]
    const act = actual[j - 1]
    if (i > 0 && j > 0 && exp !== undefined && act !== undefined) {
      const isMatch = same(exp, act)
      if (at(i, j) === at(i - 1, j - 1) + (isMatch ? 0 : 1)) {
        ops.push({
          op: isMatch ? 'match' : 'substitute',
          expected: exp,
          actual: act,
          expectedIndex: i - 1,
          actualIndex: j - 1,
        })
        i -= 1
        j -= 1
        continue
      }
    }
    if (i > 0 && exp !== undefined && at(i, j) === at(i - 1, j) + 1) {
      ops.push({ op: 'delete', expected: exp, actual: null, expectedIndex: i - 1, actualIndex: null })
      i -= 1
      continue
    }
    ops.push({ op: 'insert', expected: null, actual: act ?? null, expectedIndex: null, actualIndex: j - 1 })
    j -= 1
  }
  ops.reverse()

  // Độ chính xác dựa trên khoảng cách so với chuỗi dài hơn
  const distance = at(rows, cols)
  const baseline = Math.max(rows, cols, 1)
  const accuracy = Math.min(1, Math.max(0, 1 - distance / baseline))
  const count = (kind: PhonemeOpKind): number => ops.filter((o) => o.op === kind).length
  return {
    ops,
    distance,
    accuracy,
    matches: count('match'),
    substitutions: count('substitute'),
    deletions: count('delete'),
    insertions: count('insert'),
  }
}

// Tiện ích: tách hai chuỗi IPA rồi căn chỉnh
export function alignIpa(expectedIpa: string, actualIpa: string, options: AlignOptions = {}): PhonemeAlignment {
  return alignPhonemes(tokenizeIpa(expectedIpa), tokenizeIpa(actualIpa), options)
}

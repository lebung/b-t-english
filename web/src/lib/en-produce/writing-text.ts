// Bản sao hàm thuần của desktop (src/modules/writing/main/{diff,feedback}.ts) cho điện thoại:
// web/tsconfig.json (composite) không liệt kê file của module writing nên không import trực tiếp được.
// Sửa ở desktop thì sửa cả đây (test web-en-produce so khớp với bản desktop).
import type { TextMetrics, WritingFeedback } from '@shared/types'
import { splitSentences, tokenizeWords } from '@core/text'

export type DiffType = 'equal' | 'insert' | 'delete'
export interface DiffOp {
  type: DiffType
  text: string
}
export interface MarkedSegment {
  text: string
  /** Chỉ số trong feedback.errors, null với chữ chưa đánh dấu */
  errorIndex: number | null
}
export type CheckStatus = 'pass' | 'warn' | 'fail' | 'manual'
export interface CheckItem {
  id: string
  en: string
  vi: string
  status: CheckStatus
}

export interface Token {
  text: string
  ws: string
}

const TOKEN_RE = /([\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*|[^\s\p{L}\p{N}])(\s*)/gu

// Tách thành từ và dấu câu, nhớ khoảng trắng theo sau mỗi token
export function tokenize(text: string): Token[] {
  const out: Token[] = []
  for (const m of text.matchAll(TOKEN_RE)) out.push({ text: m[1] ?? '', ws: m[2] ?? '' })
  return out
}

const key = (t: Token) => t.text.replace(/[’‘]/g, "'").replace(/[“”]/g, '"')

// Quá số ô này thì phần giữa coi là một lần thay thế thay vì chạy LCS
const MAX_CELLS = 4_000_000

// Diff mức từ từ bản gốc sang bản sửa; trong khối đổi, xóa đứng trước chèn
export function wordDiff(original: string, corrected: string): DiffOp[] {
  const a = tokenize(original)
  const b = tokenize(corrected)
  const ops: { type: DiffType; tok: Token }[] = []

  // Cắt tiền tố/hậu tố chung để bảng LCS nhỏ
  let start = 0
  while (start < a.length && start < b.length && key(a[start] as Token) === key(b[start] as Token)) start++
  let endA = a.length
  let endB = b.length
  while (endA > start && endB > start && key(a[endA - 1] as Token) === key(b[endB - 1] as Token)) {
    endA--
    endB--
  }
  for (let i = 0; i < start; i++) ops.push({ type: 'equal', tok: b[i] as Token })

  const midA = a.slice(start, endA)
  const midB = b.slice(start, endB)
  const n = midA.length
  const m = midB.length
  if (n * m > MAX_CELLS) {
    for (const t of midA) ops.push({ type: 'delete', tok: t })
    for (const t of midB) ops.push({ type: 'insert', tok: t })
  } else if (n || m) {
    const w = m + 1
    const dp = new Int32Array((n + 1) * w)
    for (let i = n - 1; i >= 0; i--)
      for (let j = m - 1; j >= 0; j--)
        dp[i * w + j] =
          key(midA[i] as Token) === key(midB[j] as Token)
            ? (dp[(i + 1) * w + j + 1] as number) + 1
            : Math.max(dp[(i + 1) * w + j] as number, dp[i * w + j + 1] as number)
    let i = 0
    let j = 0
    while (i < n || j < m) {
      if (i < n && j < m && key(midA[i] as Token) === key(midB[j] as Token)) {
        ops.push({ type: 'equal', tok: midB[j] as Token })
        i++
        j++
      } else if (j >= m || (i < n && (dp[(i + 1) * w + j] as number) >= (dp[i * w + j + 1] as number))) {
        ops.push({ type: 'delete', tok: midA[i] as Token })
        i++
      } else {
        ops.push({ type: 'insert', tok: midB[j] as Token })
        j++
      }
    }
  }
  for (let k = endB; k < b.length; k++) ops.push({ type: 'equal', tok: b[k] as Token })

  // Sắp xếp chèn/xóa trong mỗi khối đổi (xóa trước) rồi gộp phần tử kề nhau
  const ordered: { type: DiffType; tok: Token }[] = []
  let block: { type: DiffType; tok: Token }[] = []
  const flush = () => {
    ordered.push(...block.filter((o) => o.type === 'delete'), ...block.filter((o) => o.type === 'insert'))
    block = []
  }
  for (const op of ops) {
    if (op.type === 'equal') {
      flush()
      ordered.push(op)
    } else block.push(op)
  }
  flush()

  const merged: DiffOp[] = []
  for (const op of ordered) {
    const text = op.tok.text + (op.tok.ws ? (op.tok.ws.includes('\n') ? op.tok.ws : ' ') : '')
    const last = merged[merged.length - 1]
    if (last && last.type === op.type) last.text += text
    else merged.push({ type: op.type, text })
  }
  return merged
}

const isWordChar = (c: string | undefined) => !!c && /[\p{L}\p{N}'’]/u.test(c)

// Tìm `needle` trong `hay`, đòi ranh giới từ khi đầu/cuối needle là chữ cái
function findPhrase(hay: string, needle: string, from: number, caseSensitive: boolean): number {
  const h = caseSensitive ? hay : hay.toLowerCase()
  const n = caseSensitive ? needle : needle.toLowerCase()
  let pos = h.indexOf(n, from)
  while (pos >= 0) {
    const okStart = !isWordChar(n[0]) || !isWordChar(h[pos - 1])
    const okEnd = !isWordChar(n[n.length - 1]) || !isWordChar(h[pos + n.length])
    if (okStart && okEnd) return pos
    pos = h.indexOf(n, pos + 1)
  }
  return -1
}

const unquote = (s: string) => s.replace(/[’‘]/g, "'")

// Đánh dấu lần xuất hiện đầu không chồng lấn của mỗi lỗi: khớp đúng hoa/thường và nguyên từ trước
export function markErrors(text: string, errors: { original: string }[]): MarkedSegment[] {
  const hay = unquote(text)
  const ranges: { start: number; end: number; idx: number }[] = []
  errors.forEach((e, idx) => {
    const needle = unquote(e.original.trim())
    if (!needle) return
    for (const caseSensitive of [true, false]) {
      let from = 0
      for (;;) {
        const start = findPhrase(hay, needle, from, caseSensitive)
        if (start < 0) break
        const end = start + needle.length
        if (!ranges.some((r) => start < r.end && end > r.start)) {
          ranges.push({ start, end, idx })
          return
        }
        from = start + 1
      }
    }
  })
  ranges.sort((x, y) => x.start - y.start)
  const out: MarkedSegment[] = []
  let pos = 0
  for (const r of ranges) {
    if (r.start > pos) out.push({ text: text.slice(pos, r.start), errorIndex: null })
    out.push({ text: text.slice(r.start, r.end), errorIndex: r.idx })
    pos = r.end
  }
  if (pos < text.length || !out.length) out.push({ text: text.slice(pos), errorIndex: null })
  return out
}

// Kiểm tra offline bài tự sửa: lỗi coi là đã sửa khi bản sửa xuất hiện hoặc cụm sai biến mất
export function checkFixes(
  errors: { original: string; correction: string }[],
  revised: string,
): { fixed: number[]; remaining: number[] } {
  const hay = unquote(revised).replace(/\s+/g, ' ')
  const has = (phrase: string, caseSensitive: boolean) => {
    const p = unquote(phrase).replace(/\s+/g, ' ').trim()
    return p.length > 0 && findPhrase(hay, p, 0, caseSensitive) >= 0
  }
  const fixed: number[] = []
  const remaining: number[] = []
  errors.forEach((e, i) => {
    const caseOnly =
      e.original.trim() !== e.correction.trim() && e.original.trim().toLowerCase() === e.correction.trim().toLowerCase()
    const ok = caseOnly ? !has(e.original, true) : has(e.correction, false) || !has(e.original, false)
    ;(ok ? fixed : remaining).push(i)
  })
  return { fixed, remaining }
}

// Điểm AI trung bình
export function averageScore(scores: WritingFeedback['scores']): number {
  const vals = Object.values(scores)
  return vals.length ? Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 10) / 10 : 0
}

const CONNECTED_TASKS = new Set(['paragraph', 'journal', 'email', 'business', 'essay', 'creative', 'free'])
const GREETING = /^(dear|hi|hello|good (morning|afternoon|evening)|to whom)/i
const SIGN_OFF = /(regards|best|sincerely|thanks|thank you|cheers|yours|love)[,!.]?\s*\n?.{0,60}$/i

// Checklist offline ước lượng thô từ số đo văn bản
export function buildChecklist(
  text: string,
  task: { taskType: string; minWords: number; maxWords: number; hints: string[] },
  metrics: TextMetrics,
): CheckItem[] {
  const items: CheckItem[] = []
  const words = metrics.words
  items.push({
    id: 'length',
    en: `Length: ${words} words (target ${task.minWords}–${task.maxWords})`,
    vi: `Độ dài: ${words} từ (mục tiêu ${task.minWords}–${task.maxWords})`,
    status: words < task.minWords ? 'fail' : words > task.maxWords ? 'warn' : 'pass',
  })
  const sentences = splitSentences(text)
  const badStart = sentences.filter((s) => /^[a-z]/.test(s)).length
  items.push({
    id: 'capitals',
    en: 'Every sentence starts with a capital letter',
    vi: 'Mỗi câu bắt đầu bằng chữ in hoa',
    status: badStart === 0 ? 'pass' : 'fail',
  })
  items.push({
    id: 'end-punctuation',
    en: 'The text ends with . ! or ?',
    vi: 'Kết thúc bằng dấu . ! hoặc ?',
    status: /[.!?)"”']\s*$/.test(text.trim()) ? 'pass' : 'fail',
  })
  items.push({
    id: 'pronoun-i',
    en: 'The pronoun “I” is always a capital letter',
    vi: 'Đại từ “I” luôn viết hoa',
    status: /(^|[^A-Za-z'’.])i(?![A-Za-z]|\.e)/.test(text) ? 'fail' : 'pass',
  })
  if (sentences.length >= 2) {
    const avg = metrics.avgSentenceLength
    items.push({
      id: 'sentence-length',
      en: `Sentence length looks natural (average ${avg} words)`,
      vi: `Độ dài câu hợp lý (trung bình ${avg} từ)`,
      status: avg > 30 ? 'warn' : avg < 4 ? 'warn' : 'pass',
    })
  }
  if (CONNECTED_TASKS.has(task.taskType) && words >= 40) {
    items.push({
      id: 'linking',
      en: `Uses linking words (found ${metrics.linkingWords})`,
      vi: `Có dùng từ nối (tìm thấy ${metrics.linkingWords})`,
      status: metrics.linkingWords >= 2 ? 'pass' : metrics.linkingWords === 1 ? 'warn' : 'fail',
    })
  }
  if (task.taskType === 'essay') {
    const paragraphs = text.split(/\n\s*\n/).filter((p) => p.trim()).length
    items.push({
      id: 'paragraphs',
      en: `Organised in paragraphs (found ${paragraphs}; aim for 3–5)`,
      vi: `Chia đoạn rõ ràng (có ${paragraphs} đoạn; nên có 3–5)`,
      status: paragraphs >= 3 ? 'pass' : paragraphs === 2 ? 'warn' : 'fail',
    })
  }
  if (task.taskType === 'email' || task.taskType === 'business') {
    items.push({
      id: 'greeting',
      en: 'Starts with a greeting (Dear… / Hi…)',
      vi: 'Có lời chào mở đầu (Dear… / Hi…)',
      status: GREETING.test(text.trim()) ? 'pass' : 'fail',
    })
    items.push({
      id: 'sign-off',
      en: 'Ends with a sign-off (Best regards, …)',
      vi: 'Có lời kết thư (Best regards, …)',
      status: SIGN_OFF.test(text.trim()) ? 'pass' : 'warn',
    })
  }
  const tokens = tokenizeWords(text)
  const repeats = new Map<string, number>()
  for (const t of tokens) if (t.length >= 5) repeats.set(t, (repeats.get(t) ?? 0) + 1)
  const overused = [...repeats.entries()]
    .filter(([, n]) => n >= 4 && n / Math.max(1, tokens.length) > 0.03)
    .map(([w]) => w)
  if (tokens.length >= 40)
    items.push({
      id: 'variety',
      en: overused.length ? `Try synonyms for: ${overused.slice(0, 3).join(', ')}` : 'Good word variety',
      vi: overused.length ? `Thử dùng từ đồng nghĩa cho: ${overused.slice(0, 3).join(', ')}` : 'Từ vựng đa dạng',
      status: overused.length ? 'warn' : 'pass',
    })
  task.hints.forEach((h, i) => items.push({ id: `hint-${i}`, en: h, vi: h, status: 'manual' }))
  return items
}

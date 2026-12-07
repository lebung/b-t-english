// Ngôn ngữ hiển thị câu hỏi ISTQB: tiếng Việt, tiếng Anh gốc, hoặc song ngữ (tiếng Việt, chạm để xem bản gốc)
import viJson from '../content/bank-vi.json'
import type { QuestionOption } from './types'

export type QuestionLang = 'vi' | 'en' | 'bi'
export const QUESTION_LANGS: { value: QuestionLang; label: string; hint: string }[] = [
  { value: 'vi', label: 'Tiếng Việt', hint: 'Đề và phương án bằng tiếng Việt, thuật ngữ giữ tiếng Anh kèm nghĩa' },
  { value: 'bi', label: 'Song ngữ', hint: 'Hiện tiếng Việt, chạm “Xem bản gốc” để đối chiếu tiếng Anh' },
  { value: 'en', label: 'Tiếng Anh', hint: 'Đúng như đề thi thật (thi bằng tiếng Anh)' },
]
export const isQuestionLang = (v: unknown): v is QuestionLang => v === 'vi' || v === 'en' || v === 'bi'

export interface QuestionVi {
  hash: string
  stem: string
  options: Record<string, string>
}
export interface BankVi {
  syllabusVersion: string
  translator: string
  note: string
  items: Record<string, QuestionVi>
}
export const BANK_VI = viJson as unknown as BankVi

// Mã băm FNV-1a 32 bit của câu gốc (đề + phương án theo thứ tự khoá): câu gốc đổi thì bản dịch hết hiệu lực
export function sourceHash(stem: string, options: QuestionOption[]): string {
  const text = [
    stem,
    ...[...options].sort((a, b) => a.key.localeCompare(b.key)).map((o) => `${o.key}\u0000${o.text}`),
  ].join('\u0001')
  let h = 0x811c9dc5
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i)
    h = Math.imul(h, 0x01000193) >>> 0
  }
  return h.toString(16).padStart(8, '0')
}

export interface Localized {
  stem: string
  options: QuestionOption[]
  // Có bản dịch hợp lệ và đang hiển thị tiếng Việt
  translated: boolean
  // Người dùng muốn tiếng Việt nhưng câu này chưa có bản dịch (hiện bản gốc)
  missing: boolean
  original: { stem: string; options: QuestionOption[] }
}

const hashIndex = new WeakMap<BankVi, Map<string, QuestionVi>>()
function byHash(bank: BankVi): Map<string, QuestionVi> {
  let m = hashIndex.get(bank)
  if (!m) {
    m = new Map(Object.values(bank.items).map((t) => [t.hash, t]))
    hashIndex.set(bank, m)
  }
  return m
}

// Bản dịch của một câu nếu còn khớp câu gốc
export function translationOf(
  q: { qid?: string; id?: string; stem: string; options: QuestionOption[] },
  bank: BankVi = BANK_VI,
): QuestionVi | null {
  const id = q.qid ?? q.id
  const hash = sourceHash(q.stem, q.options)
  // Màn thi của desktop không gửi mã câu: tìm theo mã băm câu gốc
  const t = id ? bank.items[id] : byHash(bank).get(hash)
  if (!t || t.hash !== hash) return null
  if (q.options.some((o) => !t.options[o.key])) return null
  return t
}

export function localize(
  q: { qid?: string; id?: string; stem: string; options: QuestionOption[] },
  lang: QuestionLang,
  bank: BankVi = BANK_VI,
): Localized {
  const original = { stem: q.stem, options: q.options }
  if (lang === 'en') return { ...original, translated: false, missing: false, original }
  const t = translationOf(q, bank)
  if (!t) return { ...original, translated: false, missing: true, original }
  return {
    stem: t.stem,
    options: q.options.map((o) => ({ key: o.key, text: t.options[o.key]! })),
    translated: true,
    missing: false,
    original,
  }
}

// Tỷ lệ câu đã dịch trong một danh sách câu
export function coverage(qs: { qid?: string; id?: string; stem: string; options: QuestionOption[] }[], bank = BANK_VI) {
  const done = qs.filter((q) => translationOf(q, bank)).length
  return { done, total: qs.length, pct: qs.length ? Math.round((done / qs.length) * 100) : 0 }
}

// Đề thi thử tiếng Việt (mô phỏng kỳ thi CTFL bản tiếng Việt: cùng đề, dịch 1:1, 60 phút)
export const VI_EXAM_TITLE = 'Đề thi thử tiếng Việt CTFL v4.0.1 (40 câu, 60 phút)'

// Chỉ giữ câu có bản dịch tiếng Việt còn hiệu lực, để cả đề hiện tiếng Việt
export function translatedOnly<T extends { q: { id: string; stem: string; options: QuestionOption[] } }>(
  entries: T[],
  bank: BankVi = BANK_VI,
): T[] {
  return entries.filter((e) => translationOf(e.q, bank))
}

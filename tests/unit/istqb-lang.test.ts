// Bản dịch tiếng Việt đề ISTQB: đủ câu, khớp câu gốc, không lệch phương án, không lộ đáp án
import { describe, expect, it } from 'vitest'
import { BUNDLED } from '../../src/modules/istqb/main/content'
import {
  BANK_VI,
  coverage,
  isQuestionLang,
  localize,
  sourceHash,
  translationOf,
  type BankVi,
} from '../../src/modules/istqb/shared/lang'

const byId = new Map(BUNDLED.map((q) => [q.id, q]))
const pipes = (s: string) => (s.match(/\|/g) ?? []).length
const fences = (s: string) => (s.match(/```/g) ?? []).length
const numbers = (s: string) => (s.match(/\d+(?:[.,]\d+)?/g) ?? []).sort()

describe('ISTQB question translations (bank-vi.json)', () => {
  it('covers every bundled practice question with a translation that still matches its English source', () => {
    const missing = BUNDLED.filter((q) => !translationOf(q))
    expect(missing.map((q) => q.id)).toEqual([])
    expect(coverage(BUNDLED).pct).toBe(100)
    // Không có bản dịch “mồ côi” của câu đã bị xoá
    expect(Object.keys(BANK_VI.items).filter((id) => !byId.has(id))).toEqual([])
    expect(BANK_VI.syllabusVersion).toBe(BUNDLED[0]!.syllabusVersion)
  })

  it('keeps the same option keys, tables, code blocks and numbers as the original', () => {
    for (const q of BUNDLED) {
      const t = BANK_VI.items[q.id]!
      expect(Object.keys(t.options).sort(), q.id).toEqual(q.options.map((o) => o.key).sort())
      expect(pipes(t.stem), `${q.id} table`).toBe(pipes(q.stem))
      expect(fences(t.stem), `${q.id} code`).toBe(fences(q.stem))
      expect(numbers(t.stem), `${q.id} numbers`).toEqual(numbers(q.stem))
      expect(t.stem.trim().length, q.id).toBeGreaterThan(0)
      for (const o of q.options) {
        const v = t.options[o.key]!
        expect(v.trim().length, `${q.id}/${o.key}`).toBeGreaterThan(0)
        // Phương án không được ghi sẵn Đúng/Sai (lời giải nằm ở phần giải thích riêng)
        expect(v, `${q.id}/${o.key}`).not.toMatch(/^\s*(Đúng|Sai)\s*[:.]/)
      }
    }
  })

  it('does not leak the answer by making the correct option stand out more than in English', () => {
    // Đáp án đúng trở thành phương án dài nhất “hẳn” chỉ trong bản dịch là dấu hiệu gợi ý đáp án
    const longest = (opts: { key: string; text: string }[]) => {
      const sorted = [...opts].sort((a, b) => b.text.length - a.text.length)
      return sorted[0]!.text.length > sorted[1]!.text.length * 1.3 ? sorted[0]!.key : null
    }
    const leaks = BUNDLED.filter((q) => {
      if (q.answer.length !== 1) return false
      const vi = localize(q, 'vi')
      const viLong = longest(vi.options)
      return viLong === q.answer[0] && longest(q.options) !== q.answer[0]
    })
    expect(leaks.length / BUNDLED.length).toBeLessThan(0.03)
  })

  it('keeps negations emphasised like the English question', () => {
    for (const q of BUNDLED) {
      if (!/\bNOT\b/.test(q.stem)) continue
      expect(BANK_VI.items[q.id]!.stem, q.id).toMatch(/KHÔNG|NOT/)
    }
  })

  it('falls back to English and says so when a question has no valid translation', () => {
    const q = BUNDLED[0]!
    const vi = localize(q, 'vi')
    expect(vi.translated).toBe(true)
    expect(vi.stem).not.toBe(q.stem)
    expect(vi.options.map((o) => o.key)).toEqual(q.options.map((o) => o.key))
    expect(vi.original.stem).toBe(q.stem)

    // Câu gốc đã sửa (phiên bản mới) thì bản dịch cũ không còn dùng
    const edited = { ...q, stem: q.stem + ' (edited)' }
    const stale = localize(edited, 'vi')
    expect(stale.translated).toBe(false)
    expect(stale.missing).toBe(true)
    expect(stale.stem).toBe(edited.stem)

    // Câu do AI tạo hoặc nhập ảnh: chưa có bản dịch
    const ai = { ...q, id: 'ai-x', stem: 'Brand new question?' }
    expect(localize(ai, 'vi').missing).toBe(true)

    // Tiếng Anh: luôn là bản gốc, không báo thiếu
    expect(localize(q, 'en')).toMatchObject({ stem: q.stem, translated: false, missing: false })
  })

  it('finds translations by source hash when the view has no question id (desktop exam screen)', () => {
    const q = BUNDLED[5]!
    const view = { stem: q.stem, options: q.options }
    expect(localize(view, 'bi').translated).toBe(true)
    expect(localize(view, 'bi').stem).toBe(BANK_VI.items[q.id]!.stem)
  })

  it('hashes the source independently of option order but sensitive to any text change', () => {
    const q = BUNDLED[0]!
    expect(sourceHash(q.stem, [...q.options].reverse())).toBe(sourceHash(q.stem, q.options))
    const changed = q.options.map((o, i) => (i === 0 ? { ...o, text: o.text + '.' } : o))
    expect(sourceHash(q.stem, changed)).not.toBe(sourceHash(q.stem, q.options))
    expect(sourceHash('', [])).toMatch(/^[0-9a-f]{8}$/)
  })

  it('ignores a translation that misses an option', () => {
    const q = BUNDLED[0]!
    const t = BANK_VI.items[q.id]!
    const broken: BankVi = {
      ...BANK_VI,
      items: { [q.id]: { ...t, options: { [q.options[0]!.key]: 'x' } } },
    }
    expect(translationOf(q, broken)).toBeNull()
    expect(localize(q, 'vi', broken).missing).toBe(true)
  })

  it('validates language values', () => {
    expect(['vi', 'en', 'bi'].every(isQuestionLang)).toBe(true)
    expect(isQuestionLang('fr')).toBe(false)
    expect(isQuestionLang(null)).toBe(false)
  })
})

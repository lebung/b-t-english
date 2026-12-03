// Toàn vẹn ngân hàng câu hỏi ISTQB có sẵn: cấu trúc, khoá khớp giải thích, phủ mọi LO, đủ cho nhiều đề, không trùng gần
import { describe, expect, it } from 'vitest'
import { BUNDLED, SYLLABUS } from '../../src/modules/istqb/main/content'
import { similarity } from '../../src/modules/istqb/shared/analysis'
import { MISCONCEPTIONS } from '../../src/modules/istqb/shared/types'

describe('ISTQB bundled question bank', () => {
  it('every question is well-formed and its explanation agrees with its key', () => {
    const ids = new Set<string>()
    for (const q of BUNDLED) {
      expect(ids.has(q.id), q.id).toBe(false)
      ids.add(q.id)
      const lo = SYLLABUS.los.find((l) => l.id === q.lo)
      expect(lo, q.id).toBeTruthy()
      expect(q.k, q.id).toBe(lo!.k)
      expect(q.chapter, q.id).toBe(lo!.chapter)
      expect(q.answer.length, q.id).toBe(q.select)
      const keys = q.options.map((o) => o.key).join('')
      expect(keys, q.id).toBe(q.select === 1 ? 'abcd' : 'abcde')
      if (q.select === 2) expect(q.stem, q.id).toMatch(/select two/i)
      expect(q.official, q.id).toBe(false)
      expect(q.originLabel, q.id).toMatch(/không phải câu hỏi chính thức/)
      const e = q.explanation!
      expect(e.conceptVi && e.explanationVi && e.exampleVi, q.id).toBeTruthy()
      for (const o of q.options) {
        const vi = e.optionsVi[o.key] ?? ''
        expect(/^\s*Đúng/i.test(vi), `${q.id} ${o.key}`).toBe(q.answer.includes(o.key))
        if (!q.answer.includes(o.key)) expect(MISCONCEPTIONS, `${q.id} ${o.key}`).toContain(e.misconceptions[o.key])
      }
      expect(/all of the above|none of the above/i.test(q.options.map((o) => o.text).join(' ')), q.id).toBe(false)
    }
  })

  it('covers all 64 Learning Objectives and can fill the blueprint at least three times over', () => {
    const per = new Map<string, number>()
    for (const q of BUNDLED) per.set(q.lo, (per.get(q.lo) ?? 0) + 1)
    expect(SYLLABUS.los.filter((l) => !per.get(l.id)).map((l) => l.id)).toEqual([])
    for (const g of SYLLABUS.blueprint) {
      const n = g.los.reduce((s, lo) => s + (per.get(lo) ?? 0), 0)
      expect(n, g.los.join(',')).toBeGreaterThanOrEqual(g.questions * 3)
    }
  })

  it('keeps exam-style proportions: few "Select TWO" and negative stems, keys spread over the letters', () => {
    const two = BUNDLED.filter((q) => q.select === 2).length
    const neg = BUNDLED.filter((q) => /\bNOT\b/.test(q.stem)).length
    expect(two).toBeLessThanOrEqual(Math.ceil(BUNDLED.length / 8))
    expect(neg).toBeLessThanOrEqual(Math.ceil(BUNDLED.length / 10))
    const single = BUNDLED.filter((q) => q.select === 1)
    for (const k of ['a', 'b', 'c', 'd'])
      expect(single.filter((q) => q.answer[0] === k).length, k).toBeGreaterThan(single.length * 0.15)
  })

  // So từng cặp câu: chạy riêng ~10 giây, chạy song song có thể quá 20 giây mặc định
  it('has no near-duplicate questions', { timeout: 60_000 }, () => {
    const text = BUNDLED.map((q) => `${q.stem} ${q.options.map((o) => o.text).join(' ')}`)
    const dups: string[] = []
    for (let i = 0; i < text.length; i++)
      for (let j = i + 1; j < text.length; j++)
        if (similarity(text[i]!, text[j]!) > 0.6) dups.push(`${BUNDLED[i]!.id} ~ ${BUNDLED[j]!.id}`)
    expect(dups).toEqual([])
  })
})

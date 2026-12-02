// The Java certification bank (1Z0-830): every topic area has a Vietnamese lesson and enough well-formed questions
// for its share of a mock exam; keys point at real options; explanations are in Vietnamese.
import { describe, expect, it } from 'vitest'
import bank from '../../src/modules/code/content/java-cert.json'
import { CERT_AREAS, CERT_EXAM, type CertBank } from '../../src/modules/code/shared/cert'

const BANK = bank as unknown as CertBank
const VIET = /[ăâđêôơưĂÂĐÊÔƠƯẠ-ỹ]/

describe('Java certification bank', () => {
  it('the mock shares add up to the real exam', () => {
    expect(CERT_AREAS.reduce((s, a) => s + a.mock, 0)).toBe(CERT_EXAM.questions)
  })

  it('has one Vietnamese lesson per area, in study order', () => {
    expect(BANK.areas.map((a) => a.id)).toEqual(CERT_AREAS.map((a) => a.id))
    for (const a of BANK.areas) {
      expect(a.lesson.title, a.id).toMatch(VIET)
      expect(a.lesson.titleEn.length, a.id).toBeGreaterThan(3)
      expect(a.lesson.md.length, a.id).toBeGreaterThan(800)
      expect(a.lesson.md, a.id).toMatch(/```java/)
    }
    expect(BANK.source).toMatch(/Original/)
  })

  it('every area has at least twice its mock share of questions', () => {
    for (const a of CERT_AREAS) {
      const n = BANK.questions.filter((q) => q.area === a.id).length
      expect(n, a.id).toBeGreaterThanOrEqual(a.mock * 2)
    }
  })

  it('questions are well formed', () => {
    const ids = new Set<string>()
    const areas = new Set(CERT_AREAS.map((a) => a.id))
    for (const q of BANK.questions) {
      expect(ids.has(q.id), `duplicate ${q.id}`).toBe(false)
      ids.add(q.id)
      expect(q.id).toMatch(/^[a-z0-9-]{3,60}$/)
      expect(areas.has(q.area), q.id).toBe(true)
      expect(['code', 'concept'], q.id).toContain(q.kind)
      expect([1, 2, 3], q.id).toContain(q.difficulty)
      expect(q.options.length, q.id).toBeGreaterThanOrEqual(2)
      expect(q.options.length, q.id).toBeLessThanOrEqual(8)
      expect(new Set(q.options.map((o) => o.text.trim())).size, q.id).toBe(q.options.length)
      expect(q.answers.length, q.id).toBeGreaterThanOrEqual(1)
      expect(new Set(q.answers).size, q.id).toBe(q.answers.length)
      for (const i of q.answers) expect(i >= 0 && i < q.options.length, q.id).toBe(true)
      if (q.kind === 'code') expect(q.code?.length ?? 0, q.id).toBeGreaterThan(10)
      expect(q.question, q.id).toMatch(VIET)
      expect(q.explanation.length, q.id).toBeGreaterThan(30)
      expect(q.explanation, q.id).toMatch(VIET)
    }
  })
})

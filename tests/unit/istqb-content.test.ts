// Integrity of the ISTQB Glossary snapshot (official English definitions, CC BY 4.0, with B&T's Vietnamese notes), the
// Vietnamese lessons (one per Learning Objective) and the open-source practice questions (MIT, attributed).
import { describe, expect, it } from 'vitest'
import { BUNDLED, LESSON_ORIGIN, LESSONS, SYLLABUS } from '../../src/modules/istqb/main/content'
import { GLOSSARY, maskTerm, TERM_BY_SLUG, termConfidence } from '../../src/modules/istqb/main/glossary'

describe('ISTQB Glossary snapshot', () => {
  it('has the CTFL keywords with attribution, Vietnamese notes and valid "confused with" links', () => {
    expect(GLOSSARY.licence).toBe('CC BY 4.0')
    expect(GLOSSARY.licenceUrl).toMatch(/creativecommons\.org\/licenses\/by\/4\.0/)
    expect(GLOSSARY.glossaryVersion).toMatch(/^\d+\.\d+/)
    expect(GLOSSARY.terms.length).toBeGreaterThanOrEqual(90)
    expect(TERM_BY_SLUG.size).toBe(GLOSSARY.terms.length)
    const keywords = new Set(SYLLABUS.chapters.flatMap((c) => c.keywords.map((k) => k.toLowerCase())))
    for (const t of GLOSSARY.terms) {
      expect(t.slug, t.name).toMatch(/^[a-z0-9-]+$/)
      expect(t.definition.length, t.slug).toBeGreaterThan(15)
      expect(t.termVi && t.explainVi && t.exampleVi, t.slug).toBeTruthy()
      expect(t.chapters.length, t.slug).toBeGreaterThan(0)
      for (const c of t.chapters) expect(c >= 1 && c <= 6, t.slug).toBe(true)
      for (const c of t.confusedWith) {
        expect(TERM_BY_SLUG.has(c.slug), `${t.slug} → ${c.slug}`).toBe(true)
        expect(c.slug).not.toBe(t.slug)
        expect(c.noteVi.length).toBeGreaterThan(10)
      }
    }
    // every syllabus keyword with a glossary entry is present
    const names = new Set(GLOSSARY.terms.map((t) => t.name.toLowerCase()))
    expect([...keywords].filter((k) => names.has(k)).length).toBeGreaterThanOrEqual(GLOSSARY.terms.length * 0.9)
  })

  it('masks the term and its abbreviation in a definition', () => {
    const t = { ...GLOSSARY.terms[0]!, name: 'test plan', abbreviation: 'TP' }
    expect(maskTerm('A test plan (TP) describes the Test Plan scope.', t)).toBe('A ___ (___) describes the ___ scope.')
  })

  it('needs enough drills before the terminology accuracy is trusted', () => {
    expect(termConfidence(5, 5)).toBe('insufficient')
    expect(termConfidence(20, 20)).toBe('low')
    expect(termConfidence(50, 30)).toBe('moderate')
    expect(termConfidence(100, 60)).toBe('high')
  })
})

describe('ISTQB lessons', () => {
  it('cover every Learning Objective with a Vietnamese lesson and a known origin', () => {
    expect(Object.keys(LESSONS).sort()).toEqual(SYLLABUS.los.map((l) => l.id).sort())
    for (const [lo, l] of Object.entries(LESSONS)) {
      expect(l.titleVi && l.summaryVi, lo).toBeTruthy()
      expect(l.bodyVi.length, lo).toBeGreaterThan(200)
      expect(l.bodyVi, lo).not.toMatch(/<\/?(div|span|script|br)\b/i)
      expect(LESSON_ORIGIN[l.origin], lo).toBeTruthy()
      expect(Array.isArray(l.trapsVi) && Array.isArray(l.confuseVi), lo).toBe(true)
    }
  })
})

describe('ISTQB open-source practice questions', () => {
  it('are attributed to their MIT repository and labelled as non-official practice', () => {
    const open = BUNDLED.filter((q) => q.id.startsWith('os-'))
    expect(open.length).toBeGreaterThan(200)
    for (const q of open) {
      expect(q.provenance, q.id).toMatchObject({ licence: 'MIT' })
      expect((q.provenance as { url: string }).url, q.id).toMatch(
        /^https:\/\/github\.com\/(ayazhamiya|darekwojciechowski|mightyman007)\//,
      )
      expect(q.originLabel, q.id).toMatch(/phỏng theo github\.com\/.+, MIT/)
    }
  })
})

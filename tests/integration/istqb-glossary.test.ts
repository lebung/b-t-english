// ISTQB Glossary and lessons: term drills keep the key in the main process, every answer is stored append-only and
// becomes the terminology accuracy figure (with its evidence level); lessons per Learning Objective show the learner's
// mastery and link to the neighbouring LOs.
import { describe, expect, it } from 'vitest'
import { runModuleMigrations } from '../../src/main/db/migrations'
import { SYLLABUS } from '../../src/modules/istqb/main/content'
import { GLOSSARY, GlossaryService, TERM_BY_SLUG } from '../../src/modules/istqb/main/glossary'
import { ISTQB_MIGRATIONS } from '../../src/modules/istqb/main/migrations'
import { IstqbService } from '../../src/modules/istqb/main/service'
import { makeKernel } from '../helpers/kernel'

async function setup() {
  const { kernel } = await makeKernel({ now: () => new Date('2026-12-02T08:00:00Z') })
  runModuleMigrations(kernel.db, 'istqb', ISTQB_MIGRATIONS)
  let seed = 7
  const rng = () => ((seed = (seed * 9301 + 49297) % 233280), seed / 233280)
  return { kernel, gloss: new GlossaryService(kernel, rng), svc: new IstqbService(kernel, rng) }
}

/** The correct option, found the way a learner who knows the glossary would: by the term's own name / definition. */
function rightOption(q: { direction: string; prompt: string; options: { id: string; text: string }[] }) {
  if (q.direction === 'term2def') {
    const t = GLOSSARY.terms.find((x) => x.name === q.prompt)!
    return q.options.find((o) => sameDef(o.text, t.definition))!
  }
  return q.options.find((o) => sameDef(q.prompt, GLOSSARY.terms.find((t) => t.name === o.text)!.definition))!
}
/** Does a definition with the term masked as ___ come from `def`? */
const sameDef = (masked: string, def: string) => {
  const re = new RegExp(
    `^${masked
      .split('___')
      .map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
      .join('.+?')}$`,
    'i',
  )
  return re.test(def)
}

describe('ISTQB – glossary term drills', () => {
  it('serves drill questions without the key, masks the term in its own definition, and scores answers', async () => {
    const { gloss, kernel } = await setup()
    const qs = gloss.quiz({ count: 10 })
    expect(qs).toHaveLength(10)
    for (const q of qs) {
      expect(q.options).toHaveLength(4)
      expect(JSON.stringify(q)).not.toMatch(/correct|slug/i)
      if (q.direction === 'def2term') {
        const t = GLOSSARY.terms.find(
          (x) => q.options.some((o) => o.text === x.name) && sameDef(q.prompt, x.definition),
        )!
        expect(t, q.prompt).toBeTruthy()
        expect(q.prompt.toLowerCase()).not.toContain(t.name.toLowerCase())
      }
    }
    let right = 0
    qs.forEach((q, i) => {
      const opt = i < 7 ? rightOption(q) : q.options.find((o) => o.id !== rightOption(q).id)!
      const r = gloss.answer({ qid: q.qid, optionId: opt.id })
      expect(r.correct).toBe(i < 7)
      expect(TERM_BY_SLUG.has(r.term.slug)).toBe(true)
      if (r.correct) right++
    })
    expect(right).toBe(7)
    const acc = gloss.glossary().accuracy
    expect(acc).toMatchObject({ answered: 10, correct: 7, pct: 70, termsPractised: 10, confidence: 'low' })
    expect(acc.weakest.length).toBe(3)
    // a question can be answered only once, and options are checked
    expect(() => gloss.answer({ qid: qs[0]!.qid, optionId: qs[0]!.options[0]!.id })).toThrow(/hết hạn/)
    const q2 = gloss.quiz({ count: 1 })[0]!
    expect(() => gloss.answer({ qid: q2.qid, optionId: 'deadbeef' })).toThrow(/không hợp lệ/)
    // append-only evidence
    expect(() => kernel.db.run('UPDATE istqb_term_answers SET correct = 1')).toThrow(/append-only/)
    expect(() => kernel.db.run('DELETE FROM istqb_term_answers')).toThrow(/append-only/)
  })

  it('asks terms answered wrongly last time first, and filters by chapter', async () => {
    const { gloss } = await setup()
    const first = gloss.quiz({ count: 3 })
    const wrongQ = first[0]!
    gloss.answer({ qid: wrongQ.qid, optionId: wrongQ.options.find((o) => o.id !== rightOption(wrongQ).id)!.id })
    const missed = gloss.glossary().terms.find((t) => t.stat.lastWrong)!
    const again = gloss.quiz({ count: 5 })
    const prompts = again.map((q) => q.prompt)
    expect(prompts.some((p) => p === missed.name || sameDef(p, missed.definition))).toBe(true)
    for (const q of gloss.quiz({ count: 5, chapter: 6 })) {
      const t =
        q.direction === 'term2def'
          ? GLOSSARY.terms.find((x) => x.name === q.prompt)!
          : GLOSSARY.terms.find((x) => q.options.some((o) => o.text === x.name) && sameDef(q.prompt, x.definition))!
      expect(t.chapters).toContain(6)
    }
  })

  it('terminology accuracy shows on the dashboard', async () => {
    const { svc } = await setup()
    const d = svc.dashboard({})
    expect(d.terminology).toMatchObject({ answered: 0, pct: null, confidence: 'insufficient' })
    // topics (syllabus sections) sit between chapters and LOs, with their titles
    expect(d.topics.length).toBe(new Set(SYLLABUS.los.map((l) => l.section)).size)
    expect(d.topics.find((t) => t.key === '4.2')).toMatchObject({
      title: expect.stringMatching(/Black-Box/i),
      answered: 0,
    })
  })
})

describe('ISTQB – lessons per Learning Objective', () => {
  it('lists every LO and opens a lesson with mastery, chapter terms and neighbours', async () => {
    const { svc } = await setup()
    const list = svc.lessons()
    expect(list.map((l) => l.lo)).toEqual(SYLLABUS.los.map((l) => l.id))
    expect(list.every((l) => l.titleVi && l.band === null)).toBe(true)
    const v = svc.lesson('FL-4.2.1')
    expect(v.lesson?.bodyVi.length).toBeGreaterThan(200)
    expect(v.originLabel).toMatch(/B&T/)
    expect(v.terms.every((t) => t.chapters.includes(4))).toBe(true)
    expect(v.practiceQuestions).toBeGreaterThanOrEqual(3)
    expect(v.prev).toBe('FL-4.1.1')
    expect(v.next).toBe('FL-4.2.2')
    expect(svc.lesson('FL-1.1.1').prev).toBeNull()
    expect(() => svc.lesson('FL-9.9.9')).toThrow()
  })
})

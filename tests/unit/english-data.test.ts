// Phase 2 English data and placement: the CEFR vocabulary pack (open data, curated Vietnamese meanings), the IRT
// engine of the adaptive placement test, generated vocabulary items and the unit test-out quiz.
import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { CEFR_LEVELS } from '../../src/shared/content'
import { CefrWordSchema, DataPackMetaSchema, SyllabusPackSchema } from '../../src/shared/packs'
import {
  CEFR_THETA,
  eap,
  information,
  itemFromCefr,
  mostInformative,
  probCorrect,
  thetaToCefr,
} from '../../src/core/irt'
import { vocabularyItems } from '../../src/core/vocabItems'
import { ContentRegistry } from '../../src/main/kernel/content/registry'
import { buildUnitTest, UNIT_TEST_SIZE } from '../../src/modules/journey/main/unitTest'

const PACK = path.join(__dirname, '../../src/content/packs/cefr-vocab')
const words = (JSON.parse(fs.readFileSync(path.join(PACK, 'words.json'), 'utf8')) as { words: unknown[] }).words.map(
  (w) => CefrWordSchema.parse(w),
)

describe('cefr-vocab pack', () => {
  it('declares its open-data sources and ShareAlike license', () => {
    const meta = DataPackMetaSchema.parse(JSON.parse(fs.readFileSync(path.join(PACK, 'pack.json'), 'utf8')))
    expect(meta.license).toBe('CC-BY-SA-4.0')
    for (const src of ['CEFR-J', 'Octanove', 'NGSL', 'Wiktionary', 'Tatoeba']) expect(meta.attribution).toContain(src)
  })

  it('covers A1–C2 with Vietnamese meanings for nearly every word', () => {
    for (const lv of CEFR_LEVELS) {
      const at = words.filter((w) => w.cefr === lv)
      expect(at.length, lv).toBeGreaterThan(800)
      expect(at.filter((w) => w.vi.length).length / at.length, lv).toBeGreaterThan(0.85)
    }
    // A1 words come with example sentences from Tatoeba, each with its credit
    const a1 = words.filter((w) => w.cefr === 'A1')
    expect(a1.filter((w) => w.ex?.length).length / a1.length).toBeGreaterThan(0.8)
    expect(a1.flatMap((w) => w.ex ?? []).every((e) => /#\d+/.test(e.src))).toBe(true)
  })

  it('meanings are the curated everyday senses, clean and short', () => {
    const by = new Map(words.map((w) => [w.w, w]))
    expect(by.get('want')?.vi[0]).toMatch(/Muốn/)
    expect(by.get('bill')?.vi[0]).toMatch(/Hoá đơn|Hóa đơn/)
    expect(by.get('date')?.vi[0]).toMatch(/Ngày/)
    for (const w of words)
      for (const m of w.vi) {
        expect(m.length, w.w).toBeLessThanOrEqual(70)
        expect(m.split('(').length, `${w.w}: ${m}`).toBe(m.split(')').length)
        // no wiki markup and no bare cross-reference to another English word ("Xem be")
        expect(m, w.w).not.toMatch(/\{\{|\[\[|^Xem [A-Za-z' -]+$/)
      }
  })

  it('the dictionary falls back to the pack, so course words get a meaning and IPA', () => {
    const content = new ContentRegistry()
    const hit = content.lookup('appearance')
    expect(hit?.entry.meaningVi).toMatch(/xuất hiện/i)
    expect(content.cefrWord('analyse')?.w).toBe(content.cefrWord('analyze')?.w)
    // the course's single words now nearly all have a meaning (was 206 of 1,264 entries); multi-word phrases
    // and idioms are not in a word list
    const syllabus = SyllabusPackSchema.parse(
      JSON.parse(
        fs.readFileSync(path.join(__dirname, '../../src/content/packs/sprigo-en-syllabus/syllabus.json'), 'utf8'),
      ),
    )
    const courseWords = [
      ...new Set(syllabus.flatMap((l) => l.units.flatMap((u) => u.lessons.flatMap((x) => x.vocabulary)))),
    ].filter((w) => !/\s/.test(w))
    const covered = courseWords.filter((w) => content.lookup(w)?.entry.meaningVi).length
    expect(covered / courseWords.length).toBeGreaterThan(0.8)
  })
})

describe('IRT engine', () => {
  it('3PL probability, information and level bands behave', () => {
    const item = itemFromCefr('B1', 4)
    expect(probCorrect(-10, item)).toBeCloseTo(0.25, 2)
    expect(probCorrect(10, item)).toBeCloseTo(1, 2)
    expect(probCorrect(CEFR_THETA.B1, item)).toBeGreaterThan(0.5)
    expect(information(0, item)).toBeGreaterThan(information(3, item))
    expect(thetaToCefr(-3)).toEqual({ cefr: 'A1', score: 0 })
    expect(thetaToCefr(0).cefr).toBe('B1')
    expect(thetaToCefr(1.4).cefr).toBe('B2')
    expect(thetaToCefr(4).cefr).toBe('C2')
  })

  it('EAP recovers a simulated learner and shrinks its error with more answers', () => {
    const items = CEFR_LEVELS.flatMap((lv) => [0, 1, 2, 3].map(() => itemFromCefr(lv, 4)))
    const learner = 1 // B2
    // deterministic "expected" responses: right whenever the chance is above one half
    const resp = items.map((i) => ({ ...i, correct: probCorrect(learner, i) > 0.5 }))
    const est = eap(resp, CEFR_THETA.A2)
    expect(Math.abs(est.theta - learner)).toBeLessThan(0.8)
    expect(est.se).toBeLessThan(eap(resp.slice(0, 4), CEFR_THETA.A2).se)
  })

  it('picks the most informative unused item', () => {
    const bank = CEFR_LEVELS.map((lv) => ({ ...itemFromCefr(lv, 4), id: lv }))
    expect(mostInformative(bank, new Set(), CEFR_THETA.B1)?.id).toBe('B1')
    expect(mostInformative(bank, new Set(['B1']), CEFR_THETA.B1)?.id).toMatch(/A2|B2/)
  })
})

describe('generated placement and test-out items', () => {
  it('vocabulary items: four distinct options, the meaning of the word, difficulty inside its level', () => {
    const items = vocabularyItems(words)
    expect(items.length).toBeGreaterThan(200)
    for (const it of items) {
      expect(new Set(it.options).size, it.id).toBe(4)
      expect(it.answerIndex).toBe(0)
      expect(Math.abs((it.difficulty ?? 0) - CEFR_THETA[it.cefr])).toBeLessThanOrEqual(0.45)
    }
    expect(new Set(items.map((i) => i.id)).size).toBe(items.length)
  })

  it('unit test-out: the unit words and level grammar, reproducible per attempt, different per retake', () => {
    const content = new ContentRegistry()
    const syllabus = SyllabusPackSchema.parse(
      JSON.parse(
        fs.readFileSync(path.join(__dirname, '../../src/content/packs/sprigo-en-syllabus/syllabus.json'), 'utf8'),
      ),
    )
    const unit = syllabus[0]!.units[0]!
    const build = (attempt: number) =>
      buildUnitTest(
        unit,
        attempt,
        (w) => content.cefrWord(w),
        content.cefrWords().filter((w) => w.cefr === unit.cefr && w.vi.length),
        content.assessment().filter((i) => i.skill === 'grammar' && i.cefr === unit.cefr),
      )
    const a = build(0)
    expect(a.length).toBeGreaterThanOrEqual(8)
    expect(a.length).toBeLessThanOrEqual(UNIT_TEST_SIZE)
    expect(a.some((q) => q.kind === 'vocabulary')).toBe(true)
    expect(build(0)).toEqual(a)
    expect(build(1).map((q) => q.id)).not.toEqual(a.map((q) => q.id))
    for (const q of a) {
      expect(q.answer).toBeGreaterThanOrEqual(0)
      expect(q.answer).toBeLessThan(q.options.length)
    }
  })
})

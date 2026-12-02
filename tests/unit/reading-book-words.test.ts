// Hard words of a book chapter: inflections are undone before the CEFR lookup, names are skipped, only words above
// the learner's level are listed (closest level and most repeated first), in reading order.
import { describe, expect, it } from 'vitest'
import type { CefrWord } from '../../src/shared/packs'
import { baseForms, hardWords } from '../../src/modules/reading/main/bookWords'

const PACK: CefrWord[] = [
  { w: 'wander', cefr: 'B1', pos: ['verb'], vi: ['đi lang thang'], rank: 3000 },
  { w: 'harbour', cefr: 'B2', pos: ['noun'], vi: ['bến cảng'], rank: 5000 },
  { w: 'lantern', cefr: 'C1', pos: ['noun'], vi: ['đèn lồng'], rank: 9000 },
  { w: 'cottage', cefr: 'B1', pos: ['noun'], vi: ['nhà tranh'], rank: 4000 },
  { w: 'happy', cefr: 'A1', pos: ['adjective'], vi: ['vui'], rank: 100 },
  { w: 'carry', cefr: 'A2', pos: ['verb'], vi: ['mang'], rank: 400 },
  { w: 'stop', cefr: 'A1', pos: ['verb'], vi: ['dừng'], rank: 120 },
  { w: 'grim', cefr: 'C1', pos: ['adjective'], vi: [], rank: 9500 },
  { w: 'Bath', cefr: 'B1', pos: ['noun'], vi: ['bồn tắm'], rank: 3500 },
]
const index = new Map(PACK.map((w) => [w.w.toLowerCase(), w]))
const lookup = (w: string) => index.get(w.toLowerCase()) ?? null

describe('reading – hard words of a chapter', () => {
  it('undoes common inflections', () => {
    expect(baseForms('wandered')).toContain('wander')
    expect(baseForms('carried')).toContain('carry')
    expect(baseForms('stopping')).toContain('stop')
    expect(baseForms('cottages')).toContain('cottage')
    expect(baseForms('happier')).toContain('happy')
    expect(baseForms('harbour’s')).toContain('harbour')
    expect(baseForms('Lantern')[0]).toBe('lantern')
  })

  it('lists words above the level in reading order, skipping names and words without a meaning', () => {
    const body = [
      'They wandered past the harbour and the old cottages.',
      'A lantern hung by the harbour; the harbour was grim and quiet.',
      'Bath is a city. They were happy to stop and carry the lanterns.',
    ].join('\n\n')
    const words = hardWords(body, lookup, 'A2')
    expect(words.map((w) => w.word)).toEqual(['wander', 'harbour', 'cottage', 'lantern'])
    expect(words.find((w) => w.word === 'harbour')).toMatchObject({ cefr: 'B2', count: 3, vi: ['bến cảng'] })
    expect(words.find((w) => w.word === 'wander')?.form).toBe('wandered')
    expect(words.find((w) => w.word === 'lantern')?.count).toBe(2)
    // a B2 reader only sees what is above B2
    expect(hardWords(body, lookup, 'B2').map((w) => w.word)).toEqual(['lantern'])
    expect(hardWords(body, lookup, 'C2')).toEqual([])
  })

  it('keeps the words closest to the learner level when there are more than the limit', () => {
    const body = 'harbour lantern cottage wander'
    expect(hardWords(body, lookup, 'A2', 2).map((w) => w.word)).toEqual(['cottage', 'wander'])
  })
})

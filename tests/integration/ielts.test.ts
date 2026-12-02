// IELTS mock tests (phase 6): the BandReady pack (CC0), band conversion and rounding, answers kept in main until a
// section is submitted, Writing/Speaking banded by the (mock) AI, immutable result snapshots and full-mock results.
import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  bandNeeded,
  checkAnswer,
  listeningBand,
  overallBand,
  readingBand,
  roundBand,
  writingBand,
} from '../../src/core/ielts'
import type { IeltsOverview, SectionResult, SectionView } from '../../src/modules/ielts/contract'
import { chartToText, mocksFor } from '../../src/modules/ielts/main'
import { makeApp } from '../helpers/kernel'

const PACK = path.join(__dirname, '../../src/content/packs/ielts-bandready')
const read = (f: string) => JSON.parse(fs.readFileSync(path.join(PACK, f), 'utf8'))

describe('IELTS pack and scoring', () => {
  it('ships the CC0 BandReady bank with 40 numbered questions per Listening and Reading test', () => {
    const meta = read('pack.json')
    expect(meta.license).toBe('CC0-1.0')
    expect(meta.attribution).toMatch(/not official IELTS/)
    const reading = read('reading.json').tests as { passages: { groups: { questions: { n: number; answers: string[] }[] }[] }[] }[]
    const listening = read('listening.json').tests as { parts: { groups: { questions: { n: number; answers: string[] }[] }[] }[] }[]
    expect(reading.length).toBe(12)
    expect(listening.length).toBe(7)
    for (const t of [...reading.map((r) => r.passages), ...listening.map((l) => l.parts)]) {
      const qs = t.flatMap((p) => p.groups.flatMap((g) => g.questions))
      expect(qs.map((q) => q.n).sort((a, b) => a - b)).toEqual(Array.from({ length: 40 }, (_, i) => i + 1))
      for (const q of qs) expect(q.answers.length, `q${q.n}`).toBeGreaterThan(0)
    }
    expect(read('writing.json').prompts.length).toBeGreaterThan(100)
    expect(read('speaking.json').sets.length).toBeGreaterThan(100)
  })

  it('converts raw scores and rounds bands like IELTS', () => {
    expect(listeningBand(30)).toBe(7)
    expect(listeningBand(26)).toBe(6.5)
    expect(readingBand(27, 'academic')).toBe(6.5)
    expect(readingBand(32, 'general')).toBe(6.5)
    expect(readingBand(20, 'academic', 20)).toBe(9) // scaled to 40
    expect(roundBand(6.25)).toBe(6.5)
    expect(roundBand(6.125)).toBe(6)
    expect(roundBand(3.875)).toBe(4)
    expect(roundBand(6.75)).toBe(7)
    expect(overallBand({ listening: 6.5, reading: 6.5, writing: 5, speaking: 7 })).toBe(6.5)
    expect(writingBand(6, 7)).toBe(6.5)
    expect(bandNeeded(6.5, [6.5, 6.5, 6])).toBe(6) // 6.25 rounds up to 6.5
    expect(bandNeeded(7, [5, 5, 5])).toBeNull()
  })

  it('checks written answers with word limits and number variants', () => {
    const one = { words: 1, numbers: true }
    expect(checkAnswer('Okafor', ['okafor'], one)).toBe(true)
    expect(checkAnswer(' the okafor ', ['okafor'], one)).toBe(false)
    expect(checkAnswer('6:45', ['6.45'], one)).toBe(true)
    expect(checkAnswer('1500', ['1,500'], { words: 2, numbers: true })).toBe(true)
    expect(checkAnswer('sack store', ['sack store'], { words: 2, numbers: false })).toBe(true)
    expect(checkAnswer('the old sack store', ['sack store'], { words: 2, numbers: false })).toBe(false)
    expect(checkAnswer('NOT GIVEN', ['NOT GIVEN'], null)).toBe(true)
  })

  it('builds full mocks for both formats and describes Task 1 charts in words', () => {
    const ac = mocksFor('academic')
    const gt = mocksFor('general')
    expect(ac.length).toBe(7)
    expect(gt.length).toBe(4)
    expect(ac.every((m) => m.reading.format === 'academic' && m.task1.task === 'ac1')).toBe(true)
    expect(gt.every((m) => m.reading.format === 'general' && m.task1.task === 'gt1')).toBe(true)
    const bar = chartToText(ac[0]!.task1.chart)
    expect(bar).toMatch(/\d/)
  })
})

describe('IELTS module', () => {
  it('serves sections without answers, grades them in main and keeps an immutable snapshot', async () => {
    const { call, kernel } = await makeApp()
    const o = await call<IeltsOverview>('ielts:overview')
    expect(o.format).toBe('academic')
    expect(o.mocks.length).toBe(7)
    expect(o.estimate).toBeNull()

    const view = await call<SectionView>('ielts:section', { skill: 'reading', id: 'rt_academic_1' })
    const text = JSON.stringify(view)
    expect(text).not.toContain('"answers"')
    expect(text).not.toContain('"explanation"')
    expect(text).not.toContain('"evidence"')
    const lv = await call<SectionView>('ielts:section', { skill: 'listening', id: 'lt_test_1' })
    expect(JSON.stringify(lv)).not.toContain('"answers"')
    if (lv.skill !== 'listening') throw new Error('listening expected')
    expect(lv.parts).toHaveLength(4)
    expect(lv.parts[0]!.lines.length).toBeGreaterThan(10)

    // answer the reading test perfectly from the pack's key
    const key = read('reading.json').tests.find((t: { id: string }) => t.id === 'rt_academic_1')
    const answers: Record<string, string> = {}
    for (const p of key.passages) for (const g of p.groups) for (const q of g.questions) answers[String(q.n)] = q.answers[0]
    const res = await call<SectionResult>('ielts:submitObjective', {
      skill: 'reading',
      id: 'rt_academic_1',
      answers,
      seconds: 3000,
    })
    expect(res).toMatchObject({ raw: 40, outOf: 40, band: 9 })
    expect(res.review[0]?.explanation.length).toBeGreaterThan(10)
    expect(res.reward?.xpGained).toBeGreaterThan(0)

    const half = await call<SectionResult>('ielts:submitObjective', {
      skill: 'reading',
      id: 'rt_academic_1',
      answers: Object.fromEntries(Object.entries(answers).slice(0, 27)),
    })
    expect(half.raw).toBe(27)
    expect(half.band).toBe(6.5)
    // stored snapshot comes back unchanged
    expect(await call<SectionResult>('ielts:result', { attemptId: res.attemptId })).toMatchObject({
      raw: 40,
      band: 9,
      attemptId: res.attemptId,
    })
    expect(kernel.db.value("SELECT COUNT(*) FROM lesson_attempts WHERE module = 'ielts'")).toBe(2)
    const after = await call<IeltsOverview>('ielts:overview')
    expect(after.latest.reading).toBe(6.5)
    expect(after.attempts).toHaveLength(2)
  })

  it('needs AI for Writing and Speaking and bands them on four criteria (mock AI)', async () => {
    const { router } = await makeApp({ mockAi: false })
    const noAi = await router.dispatch('ielts:submitWriting', {
      task1: { id: 'wp_core_ac1_bar_transport_modes', text: 'x' },
      task2: { id: read('writing.json').prompts.find((p: { task: string }) => p.task === 'task2').id, text: 'y' },
    })
    expect(noAi).toMatchObject({ ok: false, error: { code: 'ai_missing' } })

    const { call } = await makeApp({ mockAi: true })
    const ac = mocksFor('academic')[0]!
    const essay = Array.from({ length: 30 }, (_, i) =>
      i % 3 === 0 ? 'Although cars are convenient, they cause traffic which harms health.' : 'Cities should invest in buses.',
    ).join(' ')
    const mockId = 'ma1-test0001'
    const w = await call<SectionResult>('ielts:submitWriting', {
      format: 'academic',
      task1: { id: ac.task1.id, text: essay.slice(0, 900) },
      task2: { id: ac.task2.id, text: essay },
      mockId,
    })
    expect(w.writing).toHaveLength(2)
    expect(w.writing![0]!.criteria.map((c) => c.key)).toEqual(['TA', 'CC', 'LR', 'GRA'])
    expect(w.writing![1]!.criteria[0]!.key).toBe('TR')
    expect(w.band).toBe(writingBand(w.writing![0]!.band, w.writing![1]!.band))

    const sp = await call<SectionResult>('ielts:submitSpeaking', {
      id: ac.speaking.id,
      answers: [
        { part: 1, question: 'Do you work or study?', transcript: 'I study economics at a university in Hanoi and I enjoy it a lot', durationSec: 12, speakingSec: 9 },
        { part: 2, question: 'Describe a festival', transcript: 'The festival I want to talk about is Tet which is the lunar new year '.repeat(8), durationSec: 110, speakingSec: 95 },
      ],
      mockId,
    })
    expect(sp.speaking?.criteria.map((c) => c.key)).toEqual(['FC', 'LR', 'GRA', 'P'])
    expect(sp.band).toBeGreaterThan(0)

    // finishing listening and reading with the same mock id completes the full mock
    await call('ielts:submitObjective', { skill: 'listening', id: ac.listening.id, answers: { '1': 'okafor' }, mockId })
    await call('ielts:submitObjective', { skill: 'reading', id: ac.reading.id, answers: {}, mockId })
    const o = await call<IeltsOverview>('ielts:overview')
    expect(o.results).toHaveLength(1)
    expect(o.results[0]).toMatchObject({ mockId, n: 1, format: 'academic' })
    expect(o.mocks[0]?.lastOverall).toBe(o.results[0]?.overall)
    expect(o.estimate).not.toBeNull()

    const gt = await call<IeltsOverview>('ielts:setFormat', { format: 'general' })
    expect(gt.mocks).toHaveLength(4)
  })
})

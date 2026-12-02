// Phase 2 (English) through IPC: CEFR word lists in Vocabulary, placement-driven course statuses, the unit
// test-out, and generated vocabulary items in the adaptive placement test.
import { describe, expect, it } from 'vitest'
import type { LevelWordsPage } from '../../src/shared/types'
import type {
  AssessmentSession,
  CourseOverview,
  UnitTestResult,
  UnitTestView,
} from '../../src/modules/journey/contract'
import { CourseService } from '../../src/modules/journey/main/course'
import { makeApp } from '../helpers/kernel'

describe('vocabulary by CEFR level', () => {
  it('lists a level most-frequent first and adds the next words to the bank without XP', async () => {
    const { call, kernel } = await makeApp()
    const a1 = await call<LevelWordsPage>('vocab:levelWords', { cefr: 'A1', limit: 10 })
    expect(a1.items).toHaveLength(10)
    expect(a1.total).toBeGreaterThan(800)
    expect(a1.levels.map((l) => l.cefr)).toEqual(['A1', 'A2', 'B1', 'B2', 'C1', 'C2'])
    expect(a1.items.every((w) => w.meaningsVi.length && !w.saved)).toBe(true)
    const ranks = a1.items.map((w) => w.rank ?? 99999)
    expect([...ranks].sort((x, y) => x - y)).toEqual(ranks)

    const xpBefore = Number(kernel.db.value('SELECT COALESCE(SUM(amount), 0) FROM xp_events'))
    const added = await call<{ added: number; words: string[] }>('vocab:addLevelWords', { cefr: 'A1', count: 20 })
    expect(added.added).toBe(20)
    expect(Number(kernel.db.value('SELECT COALESCE(SUM(amount), 0) FROM xp_events'))).toBe(xpBefore)
    const saved = kernel.db.get<{ meaning_vi: string; cefr: string }>(
      'SELECT meaning_vi, cefr FROM vocabulary WHERE word = ?',
      [added.words[0]],
    )
    expect(saved?.cefr).toBe('A1')
    expect(saved?.meaning_vi.length).toBeGreaterThan(0)
    // the next batch continues after the saved words
    const again = await call<{ added: number; words: string[] }>('vocab:addLevelWords', { cefr: 'A1', count: 5 })
    expect(again.words.some((w) => added.words.includes(w))).toBe(false)
    const after = await call<LevelWordsPage>('vocab:levelWords', { cefr: 'A1', unsavedOnly: true, limit: 5 })
    expect(after.levels.find((l) => l.cefr === 'A1')?.saved).toBe(25)
    expect(after.items.every((w) => !w.saved)).toBe(true)
    const search = await call<LevelWordsPage>('vocab:levelWords', { cefr: 'A1', query: 'nhà', limit: 50 })
    expect(search.items.length).toBeGreaterThan(0)
  })
})

describe('course: placement and test-out', () => {
  it('lessons below the placement level count as known; passing a unit test marks its lessons', async () => {
    const { call, kernel } = await makeApp()
    const before = await call<CourseOverview>('journey:course')
    expect(before.placedLevel).toBeNull()
    expect(before.completed).toBe(0)

    // a finished placement at B1 → A1 and A2 lessons are "placed"
    kernel.db.run(
      "INSERT INTO assessments(started_at, completed_at, start_level, overall_cefr, results) VALUES ('2026-12-01T00:00:00Z', '2026-12-01T00:10:00Z', 'A2', 'B1', '[]')",
    )
    const placed = await call<CourseOverview>('journey:course')
    expect(placed.placedLevel).toBe('B1')
    const a1 = placed.levels.find((l) => l.cefr === 'A1')!
    expect(a1.placed).toBe(true)
    expect(a1.units.every((u) => u.lessons.every((l) => l.status === 'placed' && l.completed))).toBe(true)
    expect(placed.levels.find((l) => l.cefr === 'B1')!.placed).toBe(false)

    // test out of the first B1 unit
    const unit = placed.levels.find((l) => l.cefr === 'B1')!.units[0]!
    expect(unit.testable).toBe(true)
    const test = await call<UnitTestView>('journey:unitTest', { unitId: unit.id })
    expect(test.questions.length).toBeGreaterThanOrEqual(8)
    expect(JSON.stringify(test)).not.toContain('"answer"')
    // the right answers, as main computes them (the renderer never gets them)
    const svc = new CourseService(kernel)
    const key = (svc as unknown as { questions(u: string, a: number): { id: string; answer: number }[] }).questions(
      unit.id,
      test.attempt,
    )
    const wrong = await call<UnitTestResult>('journey:unitTestSubmit', {
      unitId: unit.id,
      attempt: test.attempt,
      answers: key.map((q) => ({ id: q.id, choice: (q.answer + 1) % 2 })),
    })
    expect(wrong.passed).toBe(false)
    expect(wrong.markedLessons).toBe(0)
    // the same attempt cannot be submitted twice; a new attempt has new questions
    await expect(
      call('journey:unitTestSubmit', { unitId: unit.id, attempt: test.attempt, answers: [] }),
    ).rejects.toThrow(/unit_test_stale/)
    const retry = await call<UnitTestView>('journey:unitTest', { unitId: unit.id })
    expect(retry.attempt).toBe(test.attempt + 1)
    const key2 = (svc as unknown as { questions(u: string, a: number): { id: string; answer: number }[] }).questions(
      unit.id,
      retry.attempt,
    )
    const pass = await call<UnitTestResult>('journey:unitTestSubmit', {
      unitId: unit.id,
      attempt: retry.attempt,
      answers: key2.map((q) => ({ id: q.id, choice: q.answer })),
    })
    expect(pass).toMatchObject({ passed: true, score: 1, markedLessons: unit.total })
    const after = await call<CourseOverview>('journey:course')
    const u = after.levels.find((l) => l.cefr === 'B1')!.units[0]!
    expect(u.lessons.every((l) => l.status === 'tested-out')).toBe(true)
    expect(u.testable).toBe(false)
    expect(after.completed).toBe(placed.completed + unit.total)
  })
})

describe('placement uses generated vocabulary items', () => {
  it('a vocabulary item can be a "pick the Vietnamese meaning" question from the word lists', async () => {
    const { call, kernel } = await makeApp()
    const bank = kernel.content.assessment()
    const generated = bank.filter((i) => i.id.startsWith('cefr-'))
    expect(generated.length).toBeGreaterThan(200)
    expect(generated.every((i) => i.skill === 'vocabulary' && i.difficulty !== undefined)).toBe(true)
    const s = await call<AssessmentSession>('journey:assessmentStart')
    expect(s.current?.skill).toBe('vocabulary')
  })
})

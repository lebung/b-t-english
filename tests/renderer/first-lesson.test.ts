// Luồng người mới kết thúc trong bài học đầu tiên (PLAN UX 4.4, d-en-home-03)
import { describe, expect, it, vi } from 'vitest'
import type { CourseOverview } from '@modules/journey/contract'
import {
  ensureRoadmapInBackground,
  firstLessonRoute,
  pickFirstLesson,
  resolveFirstLessonRoute,
} from '@modules/journey/renderer/firstLesson'

type Lv = CourseOverview['levels'][number]
const level = (cefr: Lv['cefr'], lessons: [string, boolean][]): Lv =>
  ({
    cefr,
    units: [{ id: `${cefr}-u1`, lessons: lessons.map(([id, completed]) => ({ id, completed })) }],
  }) as unknown as Lv

const course = (recommendedLevel: Lv['cefr'], levels: Lv[]) =>
  ({ recommendedLevel, levels }) as unknown as CourseOverview

describe('pickFirstLesson', () => {
  it('opens the first unfinished lesson of the recommended level', () => {
    const c = course('A2', [
      level('A1', [['a1-1', false]]),
      level('A2', [
        ['a2-1', true],
        ['a2-2', false],
      ]),
    ])
    expect(pickFirstLesson(c)).toBe('a2-2')
  })
  it('falls back to the first unfinished lesson elsewhere when that level is done', () => {
    const c = course('A2', [level('A1', [['a1-1', false]]), level('A2', [['a2-1', true]])])
    expect(pickFirstLesson(c)).toBe('a1-1')
  })
  it('returns null when everything is done', () => {
    expect(pickFirstLesson(course('A1', [level('A1', [['a1-1', true]])]))).toBeNull()
  })
})

describe('routes', () => {
  it('goes to the lesson, or to the course page when there is none', () => {
    expect(firstLessonRoute('a1-1')).toBe('/journey/course/a1-1')
    expect(firstLessonRoute(null)).toBe('/journey/course')
  })
  it('never blocks the learner when the course fails to load', async () => {
    await expect(resolveFirstLessonRoute(() => Promise.reject(new Error('x')))).resolves.toBe('/journey/course')
    await expect(resolveFirstLessonRoute(async () => course('A1', [level('A1', [['a1-1', false]])]))).resolves.toBe(
      '/journey/course/a1-1',
    )
  })
})

describe('ensureRoadmapInBackground', () => {
  it('creates a plan only when there is none, and swallows errors', async () => {
    const gen = vi.fn(async () => ({}))
    await ensureRoadmapInBackground(async () => null, gen)
    expect(gen).toHaveBeenCalledTimes(1)
    await ensureRoadmapInBackground(async () => ({ id: 1 }), gen)
    expect(gen).toHaveBeenCalledTimes(1)
    await expect(
      ensureRoadmapInBackground(
        async () => null,
        () => Promise.reject(new Error('ai')),
      ),
    ).resolves.toBeUndefined()
  })
})

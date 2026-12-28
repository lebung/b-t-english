// Việc tiếp theo của trang Hôm nay Tiếng Anh (PLAN UX 4.2): bài dở → kế hoạch → thiết lập → ôn thẻ → giáo trình
import { describe, expect, it } from 'vitest'
import type { DashboardData, PlanLessonView } from '@modules/journey/contract'
import { LESSON_STEPS_KEY_PREFIX, listLessonSteps } from '@modules/journey/renderer/lessonSteps'
import { latestPartialLesson, pickTodayStep, RESUME_DAYS } from '@modules/journey/renderer/todayStep'
import { clearAllLessonSteps } from '@modules/journey/renderer/lessonSteps'

const NOW = new Date('2026-12-11T09:00:00Z')
const ago = (h: number) => new Date(NOW.getTime() - h * 3_600_000).toISOString()

const item = (id: number, module: string, status: PlanLessonView['status'] = 'todo'): PlanLessonView =>
  ({
    id,
    module,
    title: module === 'vocabulary' ? 'Review 12 due words' : `Lesson ${id}`,
    description: '',
    estimatedMinutes: 8,
    status,
    route: `/${module}/${id}`,
    skill: null,
    autoDone: false,
  }) as unknown as PlanLessonView

type Dash = Parameters<typeof pickTodayStep>[0]['dash']
const dash = (over: Partial<DashboardData> & { lessons?: PlanLessonView[] } = {}): Dash => {
  const lessons = over.lessons ?? [item(1, 'listening'), item(2, 'reading')]
  return {
    plan: {
      date: '2026-12-11',
      lessons,
      doneCount: lessons.filter((l) => l.status === 'done').length,
      totalMinutes: 16,
      doneMinutes: 0,
    },
    roadmap: 'roadmap' in over ? over.roadmap! : ({ id: 1 } as DashboardData['roadmap']),
    lastAssessment: 'lastAssessment' in over ? over.lastAssessment! : ({} as DashboardData['lastAssessment']),
    continue: over.continue ?? null,
    dueCards: over.dueCards ?? 0,
  }
}
const steps = (at: string, done = ['words', 'listen'] as const) => ({ v: 1 as const, done: [...done], at })

describe('pickTodayStep', () => {
  it('first todo of the plan is the next step; one primary action', () => {
    const s = pickTodayStep({ dash: dash(), now: NOW })
    expect(s.kind).toBe('plan')
    expect(s.target).toMatchObject({ type: 'plan', item: { id: 1 } })
    expect(s.links).toEqual([])
  })

  it('a half-done course lesson is "resume" and the plan item becomes a link', () => {
    const s = pickTodayStep({
      dash: dash(),
      partial: { id: 'a1-u1-l2', title: 'Hello', completed: false, state: steps(ago(2)) },
      now: NOW,
    })
    expect(s.kind).toBe('resume')
    expect(s.target).toEqual({ type: 'lesson', id: 'a1-u1-l2', title: 'Hello', done: 2 })
    expect(s.links[0]).toMatchObject({ type: 'plan', item: { id: 1 } })
  })

  it('completed, empty or stale lesson progress is not "resume"', () => {
    for (const partial of [
      { id: 'x', title: 'X', completed: true, state: steps(ago(1)) },
      { id: 'x', title: 'X', completed: false, state: steps(ago(1), [] as never) },
      { id: 'x', title: 'X', completed: false, state: steps(ago(RESUME_DAYS * 24 + 1)) },
    ])
      expect(pickTodayStep({ dash: dash(), partial, now: NOW }).kind).toBe('plan')
  })

  it('a book being read is "resume"; the most recent of book and lesson wins', () => {
    const book = { module: 'reading', title: 'Book – Ch 2', route: '/reading/book/b1/2', at: ago(1) }
    expect(pickTodayStep({ dash: dash({ continue: book }), now: NOW }).target).toMatchObject({ type: 'book' })
    const s = pickTodayStep({
      dash: dash({ continue: book }),
      partial: { id: 'l', title: 'L', completed: false, state: steps(ago(3)) },
      now: NOW,
    })
    expect(s.target).toMatchObject({ type: 'book' })
    // mục "tiếp tục" không phải sách (bài đã xong) thì không phải bài dở
    const done = { module: 'listening', title: 'Done', route: '/listening/x', at: ago(1) }
    expect(pickTodayStep({ dash: dash({ continue: done }), now: NOW }).kind).toBe('plan')
  })

  it('missing setup and due cards become links (at most two)', () => {
    const s = pickTodayStep({ dash: dash({ lastAssessment: null, roadmap: null, dueCards: 5 }), now: NOW })
    expect(s.links.map((l) => l.type)).toEqual(['assessment', 'roadmap'])
  })

  it('due cards are mentioned once: no review link when the plan has a review item', () => {
    const s = pickTodayStep({
      dash: dash({ lessons: [item(1, 'vocabulary'), item(2, 'reading')], dueCards: 12 }),
      now: NOW,
    })
    expect(s.target).toMatchObject({ type: 'plan', item: { module: 'vocabulary' } })
    expect(s.links).toEqual([])
    const t = pickTodayStep({ dash: dash({ dueCards: 12 }), now: NOW })
    expect(t.links).toEqual([{ type: 'review', due: 12 }])
  })

  it('plan done: setup first, then review, then the course', () => {
    const lessons = [item(1, 'listening', 'done'), item(2, 'reading', 'skipped')]
    const setup = pickTodayStep({ dash: dash({ lessons, lastAssessment: null }), now: NOW })
    expect(setup).toMatchObject({ kind: 'setup', target: { type: 'assessment' }, planDone: true })
    const review = pickTodayStep({ dash: dash({ lessons, dueCards: 3 }), now: NOW })
    expect(review).toMatchObject({ kind: 'plan', target: { type: 'review', due: 3 }, links: [{ type: 'course' }] })
    const course = pickTodayStep({ dash: dash({ lessons }), now: NOW })
    expect(course).toMatchObject({ kind: 'plan', target: { type: 'course' }, planDone: true })
  })

  it('empty plan is not "done"', () => {
    expect(pickTodayStep({ dash: dash({ lessons: [] }), now: NOW })).toMatchObject({
      target: { type: 'course' },
      planDone: false,
    })
  })
})

describe('listLessonSteps / latestPartialLesson', () => {
  const store = (entries: Record<string, string>) => {
    const keys = Object.keys(entries)
    return {
      get length() {
        return keys.length
      },
      key: (i: number) => keys[i] ?? null,
      getItem: (k: string) => entries[k] ?? null,
      setItem: () => undefined,
      removeItem: () => undefined,
    }
  }

  it('reads every lesson progress, skips broken values and other keys, picks the latest with a done step', () => {
    const list = listLessonSteps(
      store({
        [LESSON_STEPS_KEY_PREFIX + 'a']: JSON.stringify(steps(ago(5))),
        [LESSON_STEPS_KEY_PREFIX + 'b']: JSON.stringify(steps(ago(1))),
        [LESSON_STEPS_KEY_PREFIX + 'c']: JSON.stringify({ v: 1, done: [], at: ago(0) }),
        [LESSON_STEPS_KEY_PREFIX + 'd']: '{broken',
        'lq.other': '1',
      }),
    )
    expect(list.map((p) => p.id).sort()).toEqual(['a', 'b', 'c'])
    expect(latestPartialLesson(list)?.id).toBe('b')
    expect(latestPartialLesson([])).toBeNull()
  })
})

describe('đổi tài khoản trên cùng máy', () => {
  it('xóa tiến độ bước của mọi bài, giữ khóa khác', () => {
    const data: Record<string, string> = { 'lq.course.steps.a': '{}', 'lq.course.steps.b': '{}', 'lq.other': '1' }
    const store = Object.assign(Object.create({ removeItem: (k: string) => delete data[k] }), data) as Storage
    clearAllLessonSteps(store)
    expect(data).toEqual({ 'lq.other': '1' })
  })
})

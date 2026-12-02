// Phase 4: the daily plan follows the course path (and the VOA video course for A1–A2), skipping what the learner
// already knows; finished lessons bank their words for review; the end-of-level checkpoint moves the learner up.
import { describe, expect, it } from 'vitest'
import type { SkillLevel } from '../../src/shared/types'
import type { CourseOverview, TodayPlan, UnitTestResult, UnitTestView } from '../../src/modules/journey/contract'
import { CourseService } from '../../src/modules/journey/main/course'
import { makeApp } from '../helpers/kernel'

const SKILLS = ['vocabulary', 'grammar', 'reading', 'listening', 'writing', 'speaking'] as const

describe('daily plan follows the course and the video course', () => {
  it('puts the next course lesson and the next VOA lesson in the plan, and ticks them when done', async () => {
    const { call, kernel } = await makeApp()
    await call('learner:updateProfile', { dailyMinutes: 40, onboardingCompleted: true })
    const plan = await call<TodayPlan>('journey:today')
    const course = plan.lessons.find((l) => l.module === 'journey')
    const voa = plan.lessons.find((l) => l.module === 'voa')
    expect(course?.contentRef).toBe('a1-basic-greetings')
    expect(course?.route).toBe('/journey/course/a1-basic-greetings')
    expect(voa?.contentRef).toBe('voa-l1-01')
    expect(voa?.route).toBe('/voa/voa-l1-01')
    expect(voa?.skill).toBe('listening')

    // finishing them in their own pages ticks the plan items automatically
    const vocabBefore = Number(kernel.db.value('SELECT COUNT(*) FROM vocabulary'))
    await call('journey:courseComplete', { id: course!.contentRef, completed: true })
    await call('voa:complete', { id: 'voa-l1-01' })
    const after = await call<TodayPlan>('journey:today')
    expect(after.lessons.find((l) => l.module === 'journey')?.status).toBe('done')
    expect(after.lessons.find((l) => l.module === 'voa')?.status).toBe('done')
    // …and their words went into the word bank, ready for tomorrow's review
    expect(Number(kernel.db.value('SELECT COUNT(*) FROM vocabulary'))).toBeGreaterThan(vocabBefore + 3)
    expect(kernel.db.value("SELECT COUNT(*) FROM vocabulary WHERE source_ref = 'voa:voa-l1-01'")).toBeGreaterThan(0)
  })

  it('skips lessons below the placement level and has no VOA item above A2', async () => {
    const { call, kernel } = await makeApp()
    await call('learner:updateProfile', { onboardingCompleted: true })
    for (const skill of SKILLS)
      kernel.learner.setSkillLevel({ skill, cefr: 'B1', score: 20, source: 'self', estimated: true })
    kernel.db.run(
      "INSERT INTO assessments(started_at, completed_at, start_level, overall_cefr, results) VALUES ('2026-12-01T00:00:00Z', '2026-12-01T00:10:00Z', 'A2', 'B1', '[]')",
    )
    const next = new CourseService(kernel).nextLessons(1)[0]
    expect(next?.cefr).toBe('B1')
    const plan = await call<TodayPlan>('journey:today')
    expect(plan.lessons.find((l) => l.module === 'journey')?.contentRef).toBe(next?.id)
    expect(plan.lessons.some((l) => l.module === 'voa')).toBe(false)
  })
})

describe('end-of-level checkpoint', () => {
  it('passing marks the whole level and moves vocabulary and grammar up', async () => {
    const { call, kernel } = await makeApp()
    const test = await call<UnitTestView>('journey:levelTest', { cefr: 'A1' })
    expect(test.questions.length).toBeGreaterThanOrEqual(15)
    expect(JSON.stringify(test)).not.toContain('"answer"')
    const svc = new CourseService(kernel) as unknown as {
      levelQuestions(c: string, a: number): { id: string; answer: number }[]
    }
    const key = svc.levelQuestions('A1', test.attempt)
    const res = await call<UnitTestResult>('journey:levelTestSubmit', {
      cefr: 'A1',
      attempt: test.attempt,
      answers: key.map((q) => ({ id: q.id, choice: q.answer })),
    })
    expect(res.passed).toBe(true)
    const course = await call<CourseOverview>('journey:course')
    const a1 = course.levels.find((l) => l.cefr === 'A1')!
    expect(a1.completed).toBe(a1.total)
    const skills = await call<SkillLevel[]>('learner:skills')
    expect(skills.find((s) => s.skill === 'vocabulary')?.cefr).toBe('A2')
    expect(skills.find((s) => s.skill === 'grammar')?.cefr).toBe('A2')
    // a failed attempt changes nothing
    const t2 = await call<UnitTestView>('journey:levelTest', { cefr: 'A2' })
    const fail = await call<UnitTestResult>('journey:levelTestSubmit', { cefr: 'A2', attempt: t2.attempt, answers: [] })
    expect(fail).toMatchObject({ passed: false, markedLessons: 0 })
  })
})

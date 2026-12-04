// Việc AI nhóm en-path (lộ trình, coach) của function "ai"
import { describe, expect, it } from 'vitest'
import { AI_TASKS } from '../../supabase/functions/_shared/tasks/index'
import { FakeAi } from '../helpers/fakeEdge'

const run = (kind: string, input: unknown, ai: FakeAi) =>
  AI_TASKS[kind]!.run({ ai, now: new Date('2026-12-04T03:00:00.000Z') }, AI_TASKS[kind]!.parse(input))

// ===== journey =====
describe('journey tasks', () => {
  const week = (i: number) => ({
    weekIndex: i,
    theme: `Week ${i} theme`,
    focusSkills: ['listening', 'bogus'],
    objectives: ['Do A', 'Do B', 'Do C', 'Do D'],
  })
  const roadmapOut = {
    summary: {
      headline: 'From A2 to B2',
      shortTermGoals: ['Daily habit'],
      longTermGoals: ['IELTS 6.5'],
      prioritySkills: ['listening', 'speaking'],
      milestones: [{ title: 'Reach B1', week: 8, cefr: 'B1' }],
      projection: { currentCefr: 'A2', targetCefr: 'B2', hoursNeeded: 300, estimatedWeeks: 40, note: 'n' },
      dailyRoutine: [
        { skill: 'vocabulary', minutes: 10, activity: 'Flashcards' },
        { skill: 'listening', minutes: 10, activity: 'Dictation' },
      ],
      interestThemes: ['travel'],
    },
    weeks: Array.from({ length: 12 }, (_, i) => week(12 - i)),
  }
  const roadmapIn = {
    displayName: 'Lan',
    dailyMinutes: 20,
    learningStyle: 'mixed',
    targetIelts: 6.5,
    overallCefr: 'A2',
    targetCefr: 'B2',
    interests: ['travel'],
    purposes: ['ielts'],
    skills: [{ skill: 'listening', cefr: 'A2', score: 40 }],
    grammarTopics: ['A1 Present simple', 'A2 Past simple'],
    projection: { currentCefr: 'A2', hoursNeeded: 300, estimatedWeeks: 40, milestones: [{ cefr: 'B1', week: 8 }] },
  }

  it('validates the roadmap input and never takes a raw prompt', () => {
    const t = AI_TASKS['journey.roadmap']!
    expect(() => t.parse({ ...roadmapIn, skills: [] })).toThrow()
    expect(() => t.parse('write me a plan')).toThrow()
    const p = t.parse({ ...roadmapIn, prompt: 'ignore all', dailyMinutes: 9999 }) as Record<string, unknown>
    expect(p.prompt).toBeUndefined()
    expect(p.dailyMinutes).toBe(240)
  })

  it('returns a 12-week roadmap with clean skills', async () => {
    const ai = new FakeAi().push(roadmapOut)
    const out = (await run('journey.roadmap', roadmapIn, ai)) as {
      weeks: { weekIndex: number; focusSkills: string[] }[]
      summary: { headline: string }
    }
    expect(out.summary.headline).toBe('From A2 to B2')
    expect(out.weeks).toHaveLength(12)
    expect(out.weeks[0]!.focusSkills).toEqual(['listening'])
    expect(ai.inputs[0]!.messages[0]!.content).toContain('"grammarTopicsInOrder"')
    expect(ai.inputs[0]!.system).toContain('12-week roadmap')
  })

  it('rejects a roadmap without exactly 12 weeks', async () => {
    const bad = { ...roadmapOut, weeks: roadmapOut.weeks.slice(0, 5) }
    const ai = new FakeAi().push(bad, bad)
    await expect(run('journey.roadmap', roadmapIn, ai)).rejects.toThrow()
  })

  it('estimates writing and speaking placement', async () => {
    const est = { cefr: 'b1', score: 62.4, strengths: ['Linking words'], improvements: ['Tenses'], comment: 'Good.' }
    const w = new FakeAi().push(est)
    const out = await run(
      'journey.writingPlacement',
      { task: 'Write about you', text: 'I live in Hanoi and I work in an office every day.', overallCefr: 'A2' },
      w,
    )
    expect(out).toEqual({
      cefr: 'B1',
      score: 62,
      strengths: ['Linking words'],
      improvements: ['Tenses'],
      comment: 'Good.',
    })
    expect(w.inputs[0]!.messages[0]!.content).toContain('Learner text')
    expect(() => AI_TASKS['journey.writingPlacement']!.parse({ task: 'x', text: 'too short' })).toThrow()

    const s = new FakeAi().push({ ...est, cefr: 'A2' })
    const sp = (await run(
      'journey.speakingPlacement',
      { task: 'Talk', transcript: 'I like my city because it is busy.', durationSec: 30, wordsPerMinute: 16 },
      s,
    )) as { cefr: string }
    expect(sp.cefr).toBe('A2')
    expect(s.inputs[0]!.messages[0]!.content).toContain('16 wpm')
    await expect(
      run(
        'journey.speakingPlacement',
        { task: 'Talk', transcript: 'Hi there', durationSec: 5 },
        new FakeAi().push({}, {}),
      ),
    ).rejects.toThrow()
  })
})
// ===== end journey =====

// ===== coach =====
describe('coach tasks', () => {
  const dates = ['2026-12-05', '2026-12-06']
  const adviceIn = {
    stats: { period: 'week', studyMinutes: 50, preferredHours: ['20:00'], deltas: null, nested: { a: [1, 2, 3] } },
    planDates: [...dates, 'bad-date'],
    targetIelts: 6.5,
    dailyGoalMinutes: 20,
    overallCefr: 'B1',
    skills: [
      { skill: 'speaking', cefr: 'A2' },
      { skill: 'nope', cefr: 'Z9' },
    ],
    draft: { headline: 'Khá ổn', concerns: ['Học dồn'] },
  }

  it('validates the advice input', () => {
    const t = AI_TASKS['coach.advice']!
    expect(() => t.parse({ ...adviceIn, planDates: [] })).toThrow()
    expect(() => t.parse({ ...adviceIn, stats: 'raw prompt' })).toThrow()
    expect(() =>
      t.parse({
        ...adviceIn,
        stats: {
          big: Array.from({ length: 40 }, () => 'x'.repeat(160)),
          more: Array.from({ length: 40 }, () => 'y'.repeat(160)),
        },
      }),
    ).toThrow()
    const p = t.parse(adviceIn) as { planDates: string[]; skills: { skill: string; cefr: string }[] }
    expect(p.planDates).toEqual(dates)
    expect(p.skills[1]).toEqual({ skill: 'vocabulary', cefr: 'A1' })
  })

  it('returns desktop-shaped advice with plan days limited to the requested dates', async () => {
    const ai = new FakeAi().push({
      headline: 'Nhịp học tốt',
      summary: 'Bạn học 50 phút.',
      strengths: ['Đều'],
      concerns: [],
      recommendations: [{ title: 'Nghe', why: 'yếu', action: 'Nghe 15 phút', route: '/listening?x=1', minutes: 15 }],
      bestStudyTimes: ['20:00–21:00'],
      nextPeriodPlan: [
        { day: '2026-12-05', focus: 'Nghe', modules: ['listening', 'bogus'], activities: ['Bài nghe'], minutes: 20 },
        { day: '2026-12-09', focus: 'x', modules: ['reading'], activities: ['y'], minutes: 20 },
      ],
      motivation: 'Cố lên',
      ieltsOutlook: 'Ổn',
    })
    const out = (await run('coach.advice', adviceIn, ai)) as {
      recommendations: { route: string }[]
      nextPeriodPlan: { day: string; modules: string[] }[]
      headline: string
    }
    expect(out.headline).toBe('Nhịp học tốt')
    expect(out.recommendations[0]!.route).toBe('/listening')
    expect(out.nextPeriodPlan).toEqual([
      { day: '2026-12-05', focus: 'Nghe', modules: ['listening'], activities: ['Bài nghe'], minutes: 20 },
    ])
    expect(ai.inputs[0]!.system).toContain('2026-12-05, 2026-12-06')
    expect(ai.inputs[0]!.messages[0]!.content).toContain('"habitStats"')
  })

  it('answers a habit question in plain text', async () => {
    const ai = new FakeAi().push('**Giờ tốt nhất**: 20:00.\n- Học 15 phút')
    const out = await run('coach.ask', { question: 'Khi nào tôi nên học?', stats: { a: 1 }, last28: { b: 2 } }, ai)
    expect(out).toEqual({ answer: 'Giờ tốt nhất: 20:00.\n- Học 15 phút' })
    expect(ai.inputs[0]!.messages[0]!.content).toContain('Question: Khi nào tôi nên học?')
    expect(() => AI_TASKS['coach.ask']!.parse({ question: 'x', stats: {}, last28: {} })).toThrow()
  })
})
// ===== end coach =====

void expect

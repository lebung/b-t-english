import { describe, expect, it } from 'vitest'
import { buildDailyPlan, reviewGoalMet, type LibraryItem } from '@core/roadmap'

const item = (module: LibraryItem['module'], minutes: number): LibraryItem => ({
  module,
  minutes,
  ref: module + minutes,
  title: module,
  cefr: 'A1',
})
const base: Parameters<typeof buildDailyPlan>[0] = {
  dateKey: '2026-12-05',
  dailyMinutes: 20,
  dueCards: 0,
  focusSkills: ['vocabulary', 'reading', 'grammar'],
  levels: {},
  library: [item('reading', 15), item('reading', 6), item('grammar', 12), item('cinema', 15)],
  completedRefs: new Set(),
}
const course = (minutes: number) => ({ id: 'lesson', title: 'Lesson', minutes })
const voa = { id: 'episode', title: 'Video' }

describe('Kế hoạch ngày', () => {
  it.each([10, 20, 40])('giữ ngân sách %i phút và ổn định theo ngày', (dailyMinutes) => {
    for (const dueCards of [0, 1, 7, 30, 40, 100]) {
      for (const minutes of [0, 6, 9, 12, 19, 20, 40, 45]) {
        const input = { ...base, dailyMinutes, dueCards, course: minutes ? course(minutes) : undefined, voa }
        const plan = buildDailyPlan(input)
        expect(plan).toEqual(buildDailyPlan(input))
        expect(plan.length).toBeGreaterThan(0)
        if (minutes)
          expect(plan).toContainEqual(expect.objectContaining({ module: 'journey', estimatedMinutes: minutes }))
        if (minutes > dailyMinutes) expect(plan).toHaveLength(1)
        else expect(plan.reduce((sum, p) => sum + p.estimatedMinutes, 0)).toBeLessThanOrEqual(dailyMinutes)
      }
    }
  })

  it('rút chỉ tiêu ôn sau khi giữ chỗ giáo trình, ưu tiên ôn trước VOA và VOA trước luyện', () => {
    const input = { ...base, course: course(17), dueCards: 40, voa }
    expect(buildDailyPlan(input).map((p) => p.title)).toEqual(['Review 9 due words', 'Lesson'])
    expect(buildDailyPlan({ ...input, dailyMinutes: 38 }).map((p) => p.title)).toEqual([
      'Review 30 due words',
      'Lesson',
      'reading',
    ])
    expect(buildDailyPlan({ ...input, dailyMinutes: 39 }).map((p) => p.title)).toEqual([
      'Review 30 due words',
      'Lesson',
      'VOA: Video',
    ])
  })

  it('chọn đúng bài vừa phút, không cắt thời lượng truyện hoặc thêm 10 từ khi thiếu chỗ', () => {
    expect(buildDailyPlan({ ...base, course: course(11) }).map((p) => p.contentRef)).toEqual(['lesson', 'reading6'])
    expect(buildDailyPlan({ ...base, dailyMinutes: 10, focusSkills: ['grammar'] })[0]?.contentRef).toBe('reading6')
    expect(buildDailyPlan({ ...base, dailyMinutes: 5, library: [item('cinema', 15)] })[0]).toMatchObject({
      module: 'tutor',
      estimatedMinutes: 5,
    })
  })
})

describe('Thiếu phút không hạ chất lượng bài', () => {
  const short = (cefr: LibraryItem['cefr'], ref: string): LibraryItem => ({ ...item('reading', 5), cefr, ref })
  const input = { ...base, dailyMinutes: 8, focusSkills: ['reading' as const] }
  it('còn bài hợp bậc nhưng dài: không thay bằng bài sai bậc hay bài đã học', () => {
    const library = [item('reading', 15), short('C1', 'kho'), short('A1', 'da-hoc')]
    const plan = buildDailyPlan({ ...input, library, completedRefs: new Set(['da-hoc']) })
    expect(plan.map((p) => p.module)).toEqual(['tutor'])
  })
  it('đã học hết bài hợp bậc thì mới cho ôn lại', () => {
    const plan = buildDailyPlan({ ...input, library: [short('A1', 'da-hoc')], completedRefs: new Set(['da-hoc']) })
    expect(plan.map((p) => p.contentRef)).toEqual(['da-hoc'])
  })
})

describe('Chỉ tiêu ôn trong ngày', () => {
  it('40 thẻ chờ, ôn đủ chỉ tiêu là xong dù còn thẻ', () => {
    const [review] = buildDailyPlan({ ...base, dueCards: 40, course: course(16) })
    expect(review?.title).toBe('Review 12 due words')
    expect(reviewGoalMet(review!.title, 11, 29)).toBe(false)
    expect(reviewGoalMet(review!.title, 12, 28)).toBe(true)
    expect(reviewGoalMet(review!.title, 13, 27)).toBe(true)
  })
  it.each(['Review 12 due words', 'Review due flashcards', 'Review 3 due words today'])(
    'hết thẻ sau ít nhất một lượt: %s',
    (title) => {
      expect(reviewGoalMet(title, 0, 0)).toBe(false)
      expect(reviewGoalMet(title, 1, 0)).toBe(true)
      expect(reviewGoalMet(title, 4, 1)).toBe(false)
    },
  )
})

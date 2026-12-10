// Trang Hôm nay của Tiếng Anh (PLAN UX 4.2): luật Việc tiếp theo chung hai nền tảng, bài dở "Làm tiếp",
// ôn thẻ chỉ nhắc một lần; tiến độ bài giáo trình đọc được dạng cũ (không có tên bài)
import { describe, expect, it } from 'vitest'
import { englishNextStep, type EnglishNextInput } from '../../src/shared/englishNext'
import { NEXT_STEP_MAX_LINKS } from '../../src/shared/nextStep'
import { LESSON_RESUME_DAYS, parseLessonProgress, resumeLesson } from '../../src/shared/courseLesson'

const base: EnglishNextInput = {
  lesson: null,
  assessment: null,
  needsSetup: false,
  todo: { title: 'Jobs', area: 'Giáo trình', minutes: 8 },
  plan: { total: 3, done: 1 },
  hasAssessment: true,
  due: 0,
  reviewInPlan: false,
}

describe('englishNextStep', () => {
  it('bài giáo trình dở thành "Làm tiếp" và đứng trước kế hoạch', () => {
    const p = englishNextStep({ ...base, lesson: { title: 'Basic Greetings', stepsDone: 2, stepsTotal: 4 } })
    expect(p).toMatchObject({ kind: 'resume-lesson', title: 'Basic Greetings', action: 'Làm tiếp' })
    expect(p.detail).toBe('Bài giáo trình đang dở · đã xong 2/4 bước')
  })

  it('bài xếp lớp dở cũng là "Làm tiếp"', () => {
    const p = englishNextStep({ ...base, assessment: { answered: 7 } })
    expect(p).toMatchObject({ kind: 'resume-assessment', action: 'Làm tiếp', detail: 'Đang làm dở · đã trả lời 7 câu' })
  })

  it('người mới: thiết lập kế hoạch', () => {
    const p = englishNextStep({ ...base, needsSetup: true, todo: null, plan: { total: 0, done: 0 } })
    expect(p.kind).toBe('onboarding')
  })

  it('mục kế hoạch: nhãn là việc cụ thể, kèm mảng, phút và số mục còn lại', () => {
    const p = englishNextStep(base)
    expect(p).toMatchObject({ kind: 'plan', title: 'Jobs', action: 'Bắt đầu' })
    expect(p.detail).toBe('Giáo trình · 8 phút · kế hoạch hôm nay còn 2 mục')
  })

  it('ôn thẻ nhắc đúng một lần', () => {
    // Kế hoạch có hàng ôn thẻ: không thêm liên kết
    expect(englishNextStep({ ...base, due: 12, reviewInPlan: true }).links).toEqual([])
    // Không có hàng ôn thẻ: một liên kết phụ
    expect(englishNextStep({ ...base, due: 12 }).links).toEqual([{ kind: 'review', label: 'Ôn 12 thẻ đến hạn' }])
    // Kế hoạch xong và còn thẻ: ôn thẻ là việc chính, không lặp ở liên kết
    const done = englishNextStep({ ...base, todo: null, plan: { total: 3, done: 3 }, due: 12 })
    expect(done).toMatchObject({ kind: 'review', title: 'Ôn 12 thẻ đến hạn', links: [] })
    // Không có thẻ đến hạn: không nhắc
    expect(englishNextStep({ ...base, due: 0 }).links).toEqual([])
  })

  it('kế hoạch xong, chưa xếp lớp, chưa có kế hoạch', () => {
    expect(englishNextStep({ ...base, todo: null, plan: { total: 2, done: 2 } }).kind).toBe('plan-done')
    expect(englishNextStep({ ...base, todo: null, plan: { total: 0, done: 0 }, hasAssessment: false }).kind).toBe(
      'assessment',
    )
    expect(englishNextStep({ ...base, todo: null, plan: { total: 0, done: 0 } }).kind).toBe('create-plan')
  })

  it('tiếng Anh cùng luật, một nút chính, tối đa hai liên kết', () => {
    const p = englishNextStep({ ...base, due: 3 }, 'en')
    expect(p.action).toBe('Start')
    expect(p.links.length).toBeLessThanOrEqual(NEXT_STEP_MAX_LINKS)
    expect(p.links[0]?.label).toBe('Review 3 cards due')
  })
})

describe('resumeLesson', () => {
  const now = new Date('2026-12-11T10:00:00Z')
  const at = (days: number) => new Date(now.getTime() - days * 86_400_000).toISOString()
  const raw = (o: Record<string, unknown>) => JSON.stringify(o)

  it('lấy bài dở mới nhất có tên, bỏ bài đã học xong, bài quá hạn và bài chưa làm câu nào', () => {
    const map = parseLessonProgress(
      raw({
        old: {
          step: 1,
          item: 0,
          correct: 1,
          answered: 2,
          done: ['learn'],
          at: at(LESSON_RESUME_DAYS + 1),
          title: 'Old',
        },
        fresh: {
          step: 2,
          item: 1,
          correct: 3,
          answered: 4,
          done: ['learn', 'listen'],
          at: at(1),
          title: 'Fresh',
          total: 4,
        },
        doneElsewhere: { step: 1, item: 0, correct: 1, answered: 1, done: [], at: at(0), title: 'Done' },
        untouched: { step: 0, item: 0, correct: 0, answered: 0, done: [], at: at(0), title: 'Untouched' },
      }),
    )
    expect(resumeLesson(map, (id) => id === 'doneElsewhere', now)).toEqual({
      id: 'fresh',
      title: 'Fresh',
      stepsDone: 2,
      stepsTotal: 4,
    })
  })

  it('dạng cũ không có tên bài vẫn đọc được nhưng không mời "Làm tiếp"', () => {
    const map = parseLessonProgress(
      raw({ a: { step: 1, item: 0, correct: 1, answered: 1, done: ['learn'], at: at(0) } }),
    )
    expect(map.a).toEqual({ step: 1, item: 0, correct: 1, answered: 1, done: ['learn'], at: at(0) })
    expect(resumeLesson(map, () => false, now)).toBeNull()
  })

  it('tên bài quá dài bị cắt, tổng bước sai dạng bị bỏ', () => {
    const map = parseLessonProgress(
      raw({
        a: { step: 1, item: 0, correct: 0, answered: 1, done: [], at: at(0), title: 'x'.repeat(300), total: 'z' },
      }),
    )
    expect(map.a?.title?.length).toBe(120)
    expect(map.a?.total).toBeUndefined()
  })
})

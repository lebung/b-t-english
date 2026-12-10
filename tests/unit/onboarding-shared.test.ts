// Người mới (PLAN UX 4.4): onboarding 6 bước, lý do khóa nút Tiếp, thẻ "Bắt đầu" ba bước của Hành trình
import { describe, expect, it } from 'vitest'
import {
  firstRunPlan,
  onboardingBlockReason,
  onboardingCounter,
  onboardingStepIndex,
  ONBOARDING_STEPS,
  type FirstRunInput,
} from '../../src/shared/onboarding'

const base: FirstRunInput = {
  assessed: false,
  placementSkipped: false,
  hasRoadmap: false,
  roadmapPending: false,
  lessonDone: false,
  nextLesson: { title: 'Greetings', minutes: 8 },
}

describe('onboarding 6 bước', () => {
  it('đúng 6 bước theo thứ tự, không còn bước AI', () => {
    expect(ONBOARDING_STEPS).toEqual(['welcome', 'profile', 'goals', 'interests', 'schedule', 'placement'])
    expect(onboardingCounter(0)).toBe('Bước 1/6')
    expect(onboardingCounter(5, 'en')).toBe('Step 6/6')
  })

  it('bản nháp cũ (số thứ tự 8 bước) đổi sang bước mới; tên bước đọc thẳng; giá trị lạ về đầu', () => {
    expect(onboardingStepIndex(1)).toBe(1) // name → profile
    expect(onboardingStepIndex(2)).toBe(1) // level → profile
    expect(onboardingStepIndex(3)).toBe(2) // goals
    expect(onboardingStepIndex(6)).toBe(5) // ai → placement
    expect(onboardingStepIndex(7)).toBe(5)
    expect(onboardingStepIndex(99)).toBe(5)
    expect(onboardingStepIndex('interests')).toBe(3)
    expect(onboardingStepIndex('ai')).toBe(0)
    expect(onboardingStepIndex(-1)).toBe(0)
    expect(onboardingStepIndex(null)).toBe(0)
  })

  it('nút Tiếp bị khóa luôn có lý do', () => {
    const d = { displayName: ' ', purposes: [], interests: [] }
    expect(onboardingBlockReason('profile', d)).toMatch(/tên/)
    expect(onboardingBlockReason('goals', d)).toMatch(/mục đích/)
    expect(onboardingBlockReason('interests', d)).toMatch(/chủ đề/)
    expect(onboardingBlockReason('welcome', d)).toBeNull()
    expect(onboardingBlockReason('schedule', d)).toBeNull()
    expect(onboardingBlockReason('profile', { ...d, displayName: 'Minh' })).toBeNull()
  })
})

describe('thẻ Bắt đầu của Hành trình', () => {
  it('chưa làm gì: nút chính là bài xếp lớp, liên kết học bài đầu tiên', () => {
    const p = firstRunPlan(base)
    expect(p.steps.map((s) => s.kind)).toEqual(['placement', 'roadmap', 'lesson'])
    expect(p.next?.kind).toBe('placement')
    expect(p.next?.detail).toContain('còn 3 bước')
    expect(p.next?.links.map((l) => l.kind)).toEqual(['lesson'])
  })

  it('đã chọn Để sau và kế hoạch đang soạn: nút chính là bài học đầu tiên', () => {
    const p = firstRunPlan({ ...base, placementSkipped: true, roadmapPending: true })
    expect(p.steps[0]?.state).toBe('skipped')
    expect(p.steps[1]?.state).toBe('pending')
    expect(p.next?.kind).toBe('lesson')
    expect(p.next?.action).toBe('Học bài đầu tiên')
    expect(p.next?.detail).toContain('Greetings · khoảng 8 phút')
    expect(p.next?.links.map((l) => l.kind)).toEqual(['placement', 'course'])
  })

  it('đã xếp lớp, chưa có kế hoạch: nút chính tạo kế hoạch', () => {
    expect(firstRunPlan({ ...base, assessed: true }).next?.kind).toBe('roadmap')
  })

  it('có kế hoạch và đã học một bài: không còn thẻ', () => {
    expect(firstRunPlan({ ...base, hasRoadmap: true, lessonDone: true, placementSkipped: true }).next).toBeNull()
    expect(firstRunPlan({ ...base, hasRoadmap: true, lessonDone: true }).next).toBeNull()
  })

  it('chưa tải giáo trình: câu thay thế, vẫn một nút chính', () => {
    const p = firstRunPlan({ ...base, assessed: true, hasRoadmap: true, nextLesson: null }, 'en')
    expect(p.next?.kind).toBe('lesson')
    expect(p.next?.detail).toContain('first lesson at your level')
  })
})

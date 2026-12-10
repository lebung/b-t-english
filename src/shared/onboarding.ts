// Người mới của chế độ Tiếng Anh (PLAN UX 4.4), chung cho máy tính và điện thoại:
// - onboarding 6 bước: Chào mừng → Tên và trình độ → Mục tiêu → Sở thích → Lịch học → Bài xếp lớp
//   (bỏ bước AI khỏi luồng bắt buộc; nút "Tiếp" bị khóa thì luôn có lý do);
// - thẻ "Bắt đầu" của Hành trình lần đầu: ba bước có dấu tích (Bài xếp lớp → Kế hoạch 12 tuần → Bài học đầu tiên)
//   với một nút chính cho bước kế.
// File này chỉ chọn bước và viết lời; đường dẫn và dữ liệu do tầng giao diện mỗi nền tảng ánh xạ.
import type { Lang } from './names'
import type { NextStepLink, NextStepPlan } from './nextStep'

export const ONBOARDING_STEPS = ['welcome', 'profile', 'goals', 'interests', 'schedule', 'placement'] as const
export type OnboardingStep = (typeof ONBOARDING_STEPS)[number]

/** Bản 8 bước cũ (bản nháp đã lưu theo số thứ tự bước) để đổi sang bước mới. */
const LEGACY_STEPS = ['welcome', 'name', 'level', 'goals', 'interests', 'schedule', 'ai', 'placement'] as const
const LEGACY_TO_NEW: Record<(typeof LEGACY_STEPS)[number], OnboardingStep> = {
  welcome: 'welcome',
  name: 'profile',
  level: 'profile',
  goals: 'goals',
  interests: 'interests',
  schedule: 'schedule',
  ai: 'placement',
  placement: 'placement',
}

/**
 * Vị trí bước (0..5) từ bản nháp đã lưu: tên bước (bản mới) hoặc số thứ tự của bản 8 bước cũ.
 * Giá trị lạ thì về bước đầu.
 */
export function onboardingStepIndex(saved: unknown): number {
  if (typeof saved === 'string') {
    const i = ONBOARDING_STEPS.indexOf(saved as OnboardingStep)
    return i < 0 ? 0 : i
  }
  if (typeof saved === 'number' && Number.isInteger(saved) && saved >= 0) {
    const legacy = LEGACY_STEPS[Math.min(saved, LEGACY_STEPS.length - 1)] ?? 'welcome'
    return ONBOARDING_STEPS.indexOf(LEGACY_TO_NEW[legacy])
  }
  return 0
}

export interface OnboardingDraftCheck {
  displayName: string
  purposes: readonly string[]
  interests: readonly string[]
}

const TEXT = {
  vi: {
    counter: (i: number, n: number) => `Bước ${i}/${n}`,
    blockName: 'Nhập tên hoặc biệt danh để tiếp tục.',
    blockGoals: 'Chọn ít nhất một mục đích để tiếp tục.',
    blockInterests: 'Chọn ít nhất một chủ đề để tiếp tục.',
    startCard: 'Bắt đầu',
    placement: 'Bài xếp lớp',
    placementDetail: 'Khoảng 15 phút, xếp trình độ từng kỹ năng',
    placementAction: 'Làm bài xếp lớp',
    placementSkipped: 'để sau, làm lúc nào cũng được',
    roadmap: 'Kế hoạch 12 tuần',
    roadmapDetail: 'Theo trình độ, mục tiêu và sở thích của bạn',
    roadmapAction: 'Tạo kế hoạch 12 tuần',
    roadmapPending: 'đang soạn…',
    lesson: 'Bài học đầu tiên',
    lessonDetail: (title: string, min: number) => `${title} · khoảng ${min} phút`,
    lessonAction: 'Học bài đầu tiên',
    lessonFallback: 'Bài đầu tiên ở trình độ của bạn trong giáo trình',
    left: (n: number) => (n === 1 ? 'còn 1 bước để bắt đầu' : `còn ${n} bước để bắt đầu`),
    linkPlacement: 'Làm bài xếp lớp',
    linkCourse: 'Mở giáo trình',
  },
  en: {
    counter: (i: number, n: number) => `Step ${i}/${n}`,
    blockName: 'Enter a name or nickname to continue.',
    blockGoals: 'Pick at least one goal to continue.',
    blockInterests: 'Pick at least one topic to continue.',
    startCard: 'Get started',
    placement: 'Placement test',
    placementDetail: 'About 15 minutes, places each skill',
    placementAction: 'Take the placement test',
    placementSkipped: 'later, any time',
    roadmap: '12-week plan',
    roadmapDetail: 'Based on your level, goals and interests',
    roadmapAction: 'Create the 12-week plan',
    roadmapPending: 'being written…',
    lesson: 'First lesson',
    lessonDetail: (title: string, min: number) => `${title} · about ${min} min`,
    lessonAction: 'Start the first lesson',
    lessonFallback: 'The first lesson at your level in the course',
    left: (n: number) => (n === 1 ? '1 step left to get started' : `${n} steps left to get started`),
    linkPlacement: 'Take the placement test',
    linkCourse: 'Open the course',
  },
} as const

export const ONBOARDING_TEXT = TEXT

/** Chữ "Bước x/6" cạnh vạch tiến độ. */
export const onboardingCounter = (index: number, lang: Lang = 'vi') =>
  TEXT[lang].counter(index + 1, ONBOARDING_STEPS.length)

/** Lý do nút "Tiếp" bị khóa ở bước này; null khi được đi tiếp. */
export function onboardingBlockReason(step: OnboardingStep, d: OnboardingDraftCheck, lang: Lang = 'vi'): string | null {
  const t = TEXT[lang]
  if (step === 'profile' && !d.displayName.trim()) return t.blockName
  if (step === 'goals' && d.purposes.length === 0) return t.blockGoals
  if (step === 'interests' && d.interests.length === 0) return t.blockInterests
  return null
}

// ── Thẻ "Bắt đầu" của Hành trình lần đầu ──────────────────────────────────────────────────────────────

export type FirstRunKind = 'lesson' | 'roadmap' | 'placement' | 'course'
export type FirstRunState = 'done' | 'skipped' | 'pending' | 'todo'

export interface FirstRunInput {
  /** Đã có ít nhất một lần xếp lớp xong. */
  assessed: boolean
  /** Đã xong onboarding mà chọn "Để sau" (chưa xếp lớp). */
  placementSkipped: boolean
  /** Đã có kế hoạch 12 tuần. */
  hasRoadmap: boolean
  /** Kế hoạch 12 tuần đang được soạn (chạy nền sau onboarding). */
  roadmapPending: boolean
  /** Đã học xong ít nhất một bài giáo trình. */
  lessonDone: boolean
  /** Bài kế tiếp ở trình độ của người học (nếu đã tải giáo trình). */
  nextLesson: { title: string; minutes: number } | null
}

export interface FirstRunStep {
  kind: Exclude<FirstRunKind, 'course'>
  label: string
  state: FirstRunState
  /** Dòng phụ ngắn (đã bỏ qua, đang soạn…), có thể rỗng. */
  note: string
}

export interface FirstRunPlan {
  steps: FirstRunStep[]
  /** Việc của nút chính; null khi không cần thẻ (đã xong cả ba bước). */
  next: NextStepPlan<FirstRunKind> | null
}

/**
 * Ba bước có dấu tích và việc kế. Thẻ còn hiện khi chưa học bài đầu tiên hoặc chưa có kế hoạch 12 tuần.
 * Bài xếp lớp đã chọn "Để sau" không chặn: bước đó ghi "Để sau", việc kế là bài học đầu tiên.
 * Thứ tự việc của nút chính: bài xếp lớp (khi chưa chọn để sau) → kế hoạch 12 tuần (khi chưa soạn) → bài học đầu tiên.
 */
export function firstRunPlan(input: FirstRunInput, lang: Lang = 'vi'): FirstRunPlan {
  const t = TEXT[lang]
  const placementState: FirstRunState = input.assessed ? 'done' : input.placementSkipped ? 'skipped' : 'todo'
  const roadmapState: FirstRunState = input.hasRoadmap ? 'done' : input.roadmapPending ? 'pending' : 'todo'
  const lessonState: FirstRunState = input.lessonDone ? 'done' : 'todo'
  const steps: FirstRunStep[] = [
    {
      kind: 'placement',
      label: t.placement,
      state: placementState,
      note: placementState === 'skipped' ? t.placementSkipped : '',
    },
    {
      kind: 'roadmap',
      label: t.roadmap,
      state: roadmapState,
      note: roadmapState === 'pending' ? t.roadmapPending : '',
    },
    { kind: 'lesson', label: t.lesson, state: lessonState, note: '' },
  ]
  if (input.lessonDone && input.hasRoadmap) return { steps, next: null }

  const left = steps.filter((s) => s.state === 'todo' || s.state === 'pending').length
  const lessonDetail = input.nextLesson
    ? t.lessonDetail(input.nextLesson.title, input.nextLesson.minutes)
    : t.lessonFallback
  const plan = (
    kind: FirstRunKind,
    title: string,
    detail: string,
    action: string,
    links: NextStepLink<FirstRunKind>[],
  ): FirstRunPlan => ({ steps, next: { kind, title, detail: `${detail} · ${t.left(left)}`, action, links } })

  if (placementState === 'todo')
    return plan('placement', t.placement, t.placementDetail, t.placementAction, [
      ...(lessonState === 'todo' ? [{ kind: 'lesson' as const, label: t.lessonAction }] : []),
    ])
  if (roadmapState === 'todo')
    return plan('roadmap', t.roadmap, t.roadmapDetail, t.roadmapAction, [
      ...(lessonState === 'todo' ? [{ kind: 'lesson' as const, label: t.lessonAction }] : []),
    ])
  if (lessonState === 'todo')
    return plan('lesson', t.lesson, lessonDetail, t.lessonAction, [
      ...(placementState === 'skipped' ? [{ kind: 'placement' as const, label: t.linkPlacement }] : []),
      { kind: 'course', label: t.linkCourse },
    ])
  return { steps, next: null }
}

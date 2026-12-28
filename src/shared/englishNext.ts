// Việc tiếp theo của chế độ Tiếng Anh (PLAN UX 4.2), chung cho máy tính và điện thoại, cùng dạng NextStepPlan
// với ISTQB (src/shared/nextStep.ts). Thứ tự: bài dở ("Làm tiếp") → thiết lập lần đầu → mục chưa xong đầu tiên của
// kế hoạch hôm nay → ôn thẻ cần ôn khi kế hoạch đã xong → luyện thêm / xếp lớp / mở kế hoạch.
// File này chỉ chọn việc và viết lời; dữ liệu và đường dẫn do tầng giao diện mỗi nền tảng ánh xạ.
import type { Lang } from './names'
import { NEXT_STEP_MAX_LINKS, type NextStepLink, type NextStepPlan } from './nextStep'

export type EnglishNextKind =
  'resume-lesson' | 'resume-assessment' | 'onboarding' | 'plan' | 'review' | 'plan-done' | 'assessment' | 'create-plan'

export interface EnglishNextInput {
  /** Bài giáo trình đang làm dở trên máy này (tiến độ bước ở kho key-value), nếu có. */
  lesson: { title: string; stepsDone: number; stepsTotal: number | null } | null
  /** Bài xếp lớp đã bắt đầu mà chưa nộp, nếu có. */
  assessment: { answered: number } | null
  /** Chưa thiết lập (chưa onboarding, chưa có kế hoạch, chưa xếp lớp). */
  needsSetup: boolean
  /** Mục chưa xong đầu tiên của kế hoạch hôm nay; tiêu đề và tên mảng đã dịch lúc hiển thị. */
  todo: { title: string; area: string; minutes: number } | null
  /** Kế hoạch hôm nay: số mục (không tính mục bỏ qua) và số mục đã xong. */
  plan: { total: number; done: number }
  /** Đã có ít nhất một lần xếp lớp. */
  hasAssessment: boolean
  /** Số thẻ cần ôn. */
  due: number
  /** Kế hoạch hôm nay còn một mục ôn thẻ chưa xong (khi đó ôn thẻ chỉ nhắc ở hàng đó). */
  reviewInPlan: boolean
}

const TEXT = {
  vi: {
    resume: 'Làm tiếp',
    lessonDetail: (done: number, total: number | null) =>
      total ? `Bài giáo trình đang dở · đã xong ${done}/${total} bước` : 'Bài giáo trình đang dở',
    assessmentTitle: 'Bài xếp lớp',
    assessmentDetail: (n: number) => `Đang làm dở · đã trả lời ${n} câu`,
    setupTitle: 'Thiết lập kế hoạch học',
    setupDetail: 'Trả lời vài câu, khoảng 2 phút, để có kế hoạch hằng ngày hợp với bạn',
    setupAction: 'Thiết lập kế hoạch',
    planDetail: (area: string, min: number, left: number) => `${area} · ${min} phút · kế hoạch hôm nay còn ${left} mục`,
    planAction: 'Bắt đầu',
    reviewTitle: (n: number) => `Ôn ${n} thẻ cần ôn`,
    reviewDetail: 'Đã xong kế hoạch hôm nay · ôn đúng hạn giúp nhớ từ lâu hơn',
    reviewAction: 'Ôn ngay',
    doneTitle: 'Đã xong kế hoạch hôm nay',
    doneDetail: 'Luyện thêm bây giờ là điểm cộng',
    doneAction: 'Luyện thêm',
    placementTitle: 'Làm bài xếp lớp',
    placementDetail: 'Khoảng 15 phút, xếp trình độ từng kỹ năng để kế hoạch hợp với bạn',
    placementAction: 'Làm bài xếp lớp',
    createTitle: 'Mở kế hoạch hôm nay',
    createDetail: 'App chọn bài theo trình độ và kế hoạch 12 tuần của bạn',
    createAction: 'Mở kế hoạch hôm nay',
    reviewLink: (n: number) => `Ôn ${n} thẻ cần ôn`,
  },
  en: {
    resume: 'Continue',
    lessonDetail: (done: number, total: number | null) =>
      total ? `Course lesson in progress · ${done}/${total} steps done` : 'Course lesson in progress',
    assessmentTitle: 'Placement test',
    assessmentDetail: (n: number) => `In progress · ${n} answered`,
    setupTitle: 'Set up your study plan',
    setupDetail: 'Answer a few questions, about 2 minutes, to get a daily plan that fits you',
    setupAction: 'Set up plan',
    planDetail: (area: string, min: number, left: number) => `${area} · ${min} min · ${left} left in today's plan`,
    planAction: 'Start',
    reviewTitle: (n: number) => `Review ${n} ${n === 1 ? 'card' : 'cards'} due`,
    reviewDetail: "Today's plan is done · reviewing on time helps words stick",
    reviewAction: 'Review now',
    doneTitle: "Today's plan is done",
    doneDetail: 'Extra practice now is a bonus',
    doneAction: 'Practice more',
    placementTitle: 'Take the placement test',
    placementDetail: 'About 15 minutes, places each skill so your plan fits you',
    placementAction: 'Take the test',
    createTitle: "Open today's plan",
    createDetail: 'The app picks lessons for your level and 12-week plan',
    createAction: "Open today's plan",
    reviewLink: (n: number) => `Review ${n} ${n === 1 ? 'card' : 'cards'} due`,
  },
} as const

// Mỗi nền tảng đưa vào các việc có sẵn, giữ riêng chữ và đường dẫn.
export function chooseEnglishStep<T>(input: {
  resume: T | null
  onboarding?: T | null
  todo: T | null
  setup?: T[]
  due: number
  reviewInPlan: boolean
  review: T
  fallback: T
  reviewAfterPlan?: boolean
}) {
  const { resume, onboarding, todo, setup = [], review, fallback } = input
  const offerReview = input.due > 0 && !input.reviewInPlan
  const candidate = resume ?? onboarding ?? todo ?? setup[0]
  const target = candidate ?? (offerReview && input.reviewAfterPlan !== false ? review : fallback)
  const links =
    target === review
      ? [fallback]
      : [...(todo ? [todo] : []), ...setup, ...(offerReview ? [review] : [])].filter((t) => t !== target)
  return { target, links: links.slice(0, NEXT_STEP_MAX_LINKS) }
}

/** Chọn việc tiếp theo của Tiếng Anh: một câu, một nút chính, tối đa một liên kết phụ (ôn thẻ). */
export function englishNextStep(input: EnglishNextInput, lang: Lang = 'vi'): NextStepPlan<EnglishNextKind> {
  const T = TEXT[lang]
  const { target, links } = chooseEnglishStep<EnglishNextKind>({
    resume: input.lesson ? 'resume-lesson' : input.assessment ? 'resume-assessment' : null,
    onboarding: input.needsSetup ? 'onboarding' : null,
    todo: input.todo ? 'plan' : null,
    due: input.due,
    reviewInPlan: input.reviewInPlan,
    review: 'review',
    reviewAfterPlan: input.plan.total > 0,
    fallback: input.plan.total > 0 ? 'plan-done' : !input.hasAssessment ? 'assessment' : 'create-plan',
  })
  const reviewLinks: NextStepLink<EnglishNextKind>[] = links.includes('review')
    ? [{ kind: 'review', label: T.reviewLink(input.due) }]
    : []
  const make = (
    kind: EnglishNextKind,
    title: string,
    detail: string,
    action: string,
  ): NextStepPlan<EnglishNextKind> => ({
    kind,
    title,
    detail,
    action,
    links: reviewLinks,
  })

  if (target === 'resume-lesson' && input.lesson)
    return make(
      'resume-lesson',
      input.lesson.title,
      T.lessonDetail(input.lesson.stepsDone, input.lesson.stepsTotal),
      T.resume,
    )
  if (target === 'resume-assessment' && input.assessment)
    return make('resume-assessment', T.assessmentTitle, T.assessmentDetail(input.assessment.answered), T.resume)
  if (target === 'onboarding') return make('onboarding', T.setupTitle, T.setupDetail, T.setupAction)
  if (target === 'plan' && input.todo)
    return make(
      'plan',
      input.todo.title,
      T.planDetail(input.todo.area, input.todo.minutes, Math.max(1, input.plan.total - input.plan.done)),
      T.planAction,
    )
  if (target === 'review') return make('review', T.reviewTitle(input.due), T.reviewDetail, T.reviewAction)
  if (target === 'plan-done') return make('plan-done', T.doneTitle, T.doneDetail, T.doneAction)
  if (target === 'assessment') return make('assessment', T.placementTitle, T.placementDetail, T.placementAction)
  return make('create-plan', T.createTitle, T.createDetail, T.createAction)
}

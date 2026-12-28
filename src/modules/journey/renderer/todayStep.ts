// Việc tiếp theo của trang Hôm nay (Tiếng Anh, máy tính, PLAN UX 4.2). Thuần, không React, test được bằng Node.
// Thứ tự như luật chung (components/learning/nextStep): bài dở ("Làm tiếp") → việc của kế hoạch hôm nay → thiết lập.
// - Bài dở: bài giáo trình đã làm vài bước mà chưa xong (tiến độ bước trên máy, việc 4.1), hoặc sách đang đọc dở
//   (mục "tiếp tục" của trang chủ là một chương sách); lấy cái mở gần nhất, chỉ trong RESUME_DAYS ngày qua.
// - Kế hoạch: mục chưa làm đầu tiên của Kế hoạch hôm nay.
// - Xong kế hoạch (hoặc chưa có): thiết lập còn thiếu (bài xếp lớp, kế hoạch 12 tuần) → ôn thẻ đến hạn → mở giáo trình.
// Ôn thẻ chỉ nhắc một lần trên trang: có mục ôn thẻ trong kế hoạch thì không thêm liên kết ôn thẻ.
import { LESSON_RESUME_DAYS } from '@shared/courseLesson'
import { chooseEnglishStep } from '@shared/englishNext'
import type { NextStepKind } from '@/components/learning'
import type { DashboardData, PlanLessonView } from '../contract'
import type { LessonStepsState } from './lessonSteps'

/** Bài dở được mời "Làm tiếp" nếu mở trong khoảng này (cùng số ngày với điện thoại). */
export const RESUME_DAYS = LESSON_RESUME_DAYS

/** Việc của thẻ hoặc của một liên kết phụ. */
export type TodayTarget =
  | { type: 'lesson'; id: string; title: string; done: number }
  | { type: 'book'; title: string; route: string }
  | { type: 'plan'; item: PlanLessonView }
  | { type: 'assessment' }
  | { type: 'roadmap' }
  | { type: 'review'; due: number }
  | { type: 'course' }

export interface TodayStep {
  kind: NextStepKind
  target: TodayTarget
  /** Tối đa hai liên kết phụ */
  links: TodayTarget[]
  /** Kế hoạch hôm nay đã xong hết (thẻ nói "Đã xong kế hoạch hôm nay") */
  planDone: boolean
}

/** Bài giáo trình đã có tiến độ bước trên máy (đọc từ localStorage ở tầng giao diện). */
export interface PartialLesson {
  id: string
  state: LessonStepsState
}

export interface TodayStepInput {
  dash: Pick<DashboardData, 'plan' | 'roadmap' | 'lastAssessment' | 'continue' | 'dueCards'>
  /** Bài giáo trình có tiến độ bước, kèm tên và trạng thái xong lấy từ giáo trình */
  partial?: { id: string; title: string; completed: boolean; state: LessonStepsState } | null
  now?: Date
}

const DAY = 86_400_000

const recent = (at: string, now: Date) => {
  const t = Date.parse(at)
  return Number.isFinite(t) && now.getTime() - t <= RESUME_DAYS * DAY
}

/** Bài giáo trình dở mới nhất trong danh sách tiến độ bước (đã làm ít nhất một bước). */
export function latestPartialLesson(list: readonly PartialLesson[]): PartialLesson | null {
  let best: PartialLesson | null = null
  for (const p of list) {
    if (!p.state.done.length) continue
    if (!best || p.state.at > best.state.at) best = p
  }
  return best
}

/** Mục kế hoạch là ôn thẻ từ đến hạn. */
export const isReviewItem = (l: PlanLessonView) => l.module === 'vocabulary'

/** Chọn việc tiếp theo và các liên kết phụ cho trang Hôm nay. */
export function pickTodayStep({ dash, partial, now = new Date() }: TodayStepInput): TodayStep {
  const lessons = dash.plan.lessons
  const todo = lessons.find((l) => l.status === 'todo')
  const active = lessons.filter((l) => l.status !== 'skipped')
  const planDone = active.length > 0 && active.every((l) => l.status === 'done')
  const reviewInPlan = lessons.some((l) => isReviewItem(l) && l.status === 'todo')

  // Bài dở: bài giáo trình có bước dở hoặc sách đang đọc, cái nào mở gần hơn
  const resumes: { at: string; target: TodayTarget }[] = []
  if (partial && !partial.completed && partial.state.done.length && recent(partial.state.at, now))
    resumes.push({
      at: partial.state.at,
      target: { type: 'lesson', id: partial.id, title: partial.title, done: partial.state.done.length },
    })
  const c = dash.continue
  if (c && c.module === 'reading' && c.route.startsWith('/reading/book/') && recent(c.at, now))
    resumes.push({ at: c.at, target: { type: 'book', title: c.title, route: c.route } })
  resumes.sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
  const resume = resumes[0]?.target ?? null

  // Thiết lập còn thiếu, rồi ôn thẻ (nếu kế hoạch chưa có mục ôn thẻ)
  const setup: TodayTarget[] = []
  if (!dash.lastAssessment) setup.push({ type: 'assessment' })
  if (!dash.roadmap) setup.push({ type: 'roadmap' })
  const { target, links } = chooseEnglishStep<TodayTarget>({
    resume,
    todo: todo ? { type: 'plan', item: todo } : null,
    setup,
    due: dash.dueCards,
    reviewInPlan,
    review: { type: 'review', due: dash.dueCards },
    fallback: { type: 'course' },
  })
  const kind = target === resume ? 'resume' : setup.includes(target) ? 'setup' : 'plan'
  return { kind, target, links, planDone }
}

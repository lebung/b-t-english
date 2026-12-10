// Việc tiếp theo của trang Từ vựng (PLAN UX GĐ4 việc 4.7, p-en-a-08), chung cho máy tính và điện thoại.
// Có thẻ cần ôn → nút chính "Ôn N thẻ cần ôn"; không có thẻ cần ôn → nút chính "Học từ mới" (mở từ theo cấp độ),
// thẻ ôn thành dòng yên "Không có thẻ cần ôn · lần ôn kế sau …". Thuần: chỉ chọn việc và viết lời,
// ánh xạ việc sang đường dẫn làm ở tầng giao diện. Không đổi dữ liệu ôn thẻ.
import type { NextStepPlan } from './nextStep'
import type { Lang } from './names'

export type VocabNextKind = 'review' | 'learn' | 'practice' | 'add'

export interface VocabNextInput {
  /** Thẻ cần ôn ngay bây giờ. */
  dueNow: number
  /** Số từ trong kho. */
  total: number
  /** Lượt ôn hôm nay. */
  reviewsToday: number
  /** Mili giây tới lần ôn kế tiếp (thẻ gần nhất chưa đến hạn); null khi không có. */
  nextDueInMs: number | null
}

/** Giây ước tính cho một thẻ (lật, nhớ, chấm). */
const SECONDS_PER_CARD = 12

/** "sau 3 giờ", "sau 2 ngày", "sau 5 phút" (en: "in 3 h"…). */
export function nextReviewIn(ms: number, lang: Lang = 'vi'): string {
  const min = Math.max(1, Math.round(ms / 60_000))
  if (min < 60) return lang === 'en' ? `in ${min} min` : `sau ${min} phút`
  const h = Math.round(min / 60)
  if (h < 24) return lang === 'en' ? `in ${h} h` : `sau ${h} giờ`
  const d = Math.round(h / 24)
  return lang === 'en' ? `in ${d} ${d === 1 ? 'day' : 'days'}` : `sau ${d} ngày`
}

export const VOCAB_HOME_TEXT = {
  vi: {
    review: (n: number) => `Ôn ${n} thẻ cần ôn`,
    reviewDetail: (min: number, done: number) =>
      `Khoảng ${min} phút${done ? ` · hôm nay đã ôn ${done} lượt` : ''} · ôn đúng lúc sắp quên giúp nhớ lâu`,
    reviewAction: 'Bắt đầu ôn',
    noDue: 'Không có thẻ cần ôn',
    noDueDetail: (next: string | null, done: number) =>
      [next ? `Lần ôn kế ${next}` : null, done ? `hôm nay đã ôn ${done} lượt` : null, 'học thêm vài từ mới']
        .filter(Boolean)
        .join(' · '),
    empty: 'Kho từ còn trống',
    emptyDetail: 'Chọn từ theo trình độ của bạn để bắt đầu ôn mỗi ngày.',
    learn: 'Học từ mới',
    learnLink: 'Học từ mới',
    practice: 'Luyện tập 5 phút',
    add: 'Tự thêm một từ',
  },
  en: {
    review: (n: number) => `Review ${n} ${n === 1 ? 'card' : 'cards'} due`,
    reviewDetail: (min: number, done: number) =>
      `About ${min} min${done ? ` · ${done} reviews today` : ''} · reviewing just before you forget keeps words longer`,
    reviewAction: 'Start review',
    noDue: 'No cards due',
    noDueDetail: (next: string | null, done: number) =>
      [next ? `Next review ${next}` : null, done ? `${done} reviews today` : null, 'learn a few new words']
        .filter(Boolean)
        .join(' · '),
    empty: 'Your word bank is empty',
    emptyDetail: 'Pick words at your level to start daily reviews.',
    learn: 'Learn new words',
    learnLink: 'Learn new words',
    practice: '5-minute practice',
    add: 'Add a word yourself',
  },
} as const

/** Việc tiếp theo của trang Từ vựng: một nút chính, tối đa hai liên kết phụ. */
export function vocabNextStep(input: VocabNextInput, lang: Lang = 'vi'): NextStepPlan<VocabNextKind> {
  const t = VOCAB_HOME_TEXT[lang]
  if (input.dueNow > 0) {
    const min = Math.max(1, Math.ceil((input.dueNow * SECONDS_PER_CARD) / 60))
    return {
      kind: 'review',
      title: t.review(input.dueNow),
      detail: t.reviewDetail(min, input.reviewsToday),
      action: t.reviewAction,
      links: [{ kind: 'learn', label: t.learnLink }],
    }
  }
  if (input.total === 0)
    return {
      kind: 'learn',
      title: t.empty,
      detail: t.emptyDetail,
      action: t.learn,
      links: [{ kind: 'add', label: t.add }],
    }
  const next = input.nextDueInMs !== null && input.nextDueInMs > 0 ? nextReviewIn(input.nextDueInMs, lang) : null
  return {
    kind: 'learn',
    title: t.noDue,
    detail: t.noDueDetail(next, input.reviewsToday),
    action: t.learn,
    links: [{ kind: 'practice', label: t.practice }],
  }
}

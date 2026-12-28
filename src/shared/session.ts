// Buổi học: cách nhìn kế hoạch hôm nay thành các chặng nối nhau, dùng chung cho máy tính và điện thoại.
// Các chặng (trừ "Kiểm tra") chính là dòng của bảng `lessons`; không có bảng riêng cho buổi học.
import type { PlanLesson } from './types'

export type Bi = { en: string; vi: string }

export const SESSION_MINUTES = [10, 20, 40] as const
export type SessionMinutes = (typeof SESSION_MINUTES)[number]

/** Thứ tự chặng trong buổi. */
export type SessionLegKind = 'review' | 'input' | 'output' | 'check'
export type SessionLegStatus = 'todo' | 'done' | 'skipped'

export interface SessionLeg {
  /** Khóa ổn định trong ngày: id hoặc khóa của dòng `lessons`; chặng kiểm tra dùng 'check'. */
  key: string
  kind: SessionLegKind
  /** Mảng thật của bài (nghe, đọc, giáo trình…); null ở chặng kiểm tra. */
  module: PlanLesson['module'] | null
  contentRef: string | null
  title: string
  minutes: number
  status: SessionLegStatus
  /** Đường dẫn mở chặng trên nền tảng đang chạy. */
  route: string
}

export interface LearningSession {
  /** Ngày theo giờ máy, YYYY-MM-DD. */
  date: string
  minutes: SessionMinutes
  /** Chủ đề chung của các chặng; null khi không ghép được, không bịa chủ đề. */
  topic: Bi | null
  legs: SessionLeg[]
  /** Chỉ số chặng đầu tiên còn 'todo'; -1 khi buổi đã xong. */
  current: number
  /** Tổng phút của các chặng còn 'todo'. */
  minutesLeft: number
}

/** Câu của chặng kiểm tra: chỉ dùng nội dung có sẵn, có đáp án và giải thích. */
export interface SessionCheckItem {
  id: string
  prompt: string
  options: string[]
  answer: number
  explain: Bi
  /** Điểm kiến thức, cùng dạng `target` của sự kiện bằng chứng. */
  target: string
}

export interface SessionCheck {
  date: string
  items: SessionCheckItem[]
  /** Câu đã trả lời: id câu → đáp án đã chọn. Mở lại thì tiếp ở câu chưa làm. */
  answers: Record<string, number>
}

// Cách đều thì chọn mức cao hơn (15 thành 20, 30 thành 40).
export function normalizeSessionMinutes(value: number): SessionMinutes {
  return value < 15 ? 10 : value >= 30 ? 40 : 20
}

// Giữ khóa tự nhiên của 1.47, kể cả dòng ôn không có content_ref.
export const lessonNaturalKey = (date: string, module: string, ref: string | null, title: string) =>
  `${date}:${module}:${ref ?? title}`

export function sessionLegKind(module: string): SessionLegKind | null {
  switch (module) {
    case 'vocabulary':
      return 'review'
    case 'listening':
    case 'reading':
    case 'journey':
    case 'voa':
    case 'cinema':
    case 'grammar':
      return 'input'
    case 'writing':
    case 'speaking':
    case 'tutor': // Kế hoạch cũ có thể có hội thoại.
      return 'output'
    default:
      return null
  }
}

export const CHECK_MINUTES = 2

// Chỉ ghép những bài có chủ đề chung rõ ràng.
const topics: [Bi, string[]][] = [
  [{ en: 'Greetings', vi: 'Chào hỏi' }, ['a1-basic-greetings', 'ls-a1-new-classmate', 'sp-shadow-greetings']],
  [
    { en: 'Work', vi: 'Công việc' },
    [
      'a2-jobs-vocabulary',
      'ls-b1-first-day-small-talk',
      'ls-c1-hybrid-work-podcast',
      'rd-b2-four-day-week',
      'sp-real-office-small-talk',
      'wp-business-meeting-request',
      'wp-business-proposal-summary',
      'sp-roleplay-job-interview',
      'rd-c1-quiet-desk-paradox',
      'ls-c1-automation-panel',
      'sp-challenge-hybrid-work-pitch',
      'sp-ielts-work-boundaries',
      'sp-challenge-ai-decision-ethics',
      'wp-business-remote-policy-note',
      'wp-business-memo-availability',
    ],
  ],
  [{ en: 'Health', vi: 'Sức khỏe' }, ['ls-a2-doctor-appointment', 'sp-real-doctor-visit']],
  [{ en: 'Weekend', vi: 'Cuối tuần' }, ['ls-a2-weekend-plans', 'wp-grammar-last-weekend']],
  [{ en: 'Learning', vi: 'Học tập' }, ['ls-b1-surfing-podcast', 'wp-paragraph-skill-to-learn']],
  [
    { en: 'Travel', vi: 'Du lịch' },
    ['ls-b1-hotel-booking', 'sp-ielts-memorable-trip', 'sp-roleplay-hotel-checkin', 'ls-a2-gate-change'],
  ],
  [
    { en: 'Food', vi: 'Ẩm thực' },
    [
      'rd-a2-hoa-bakery',
      'sp-challenge-favourite-food',
      'rd-a1-breakfast-world',
      'sp-repeat-ordering-food',
      'wp-email-lunch-plan',
    ],
  ],
  [
    { en: 'Daily life', vi: 'Sinh hoạt hằng ngày' },
    [
      'sp-shadow-daily-routine',
      'sp-challenge-my-family',
      'sp-roleplay-buying-clothes',
      'wp-sentence-daily-routine',
      'wp-grammar-shopping-list',
    ],
  ],
  [
    { en: 'Cities', vi: 'Đô thị' },
    [
      'rd-b1-green-roofs',
      'ls-b2-urban-heat-lecture',
      'rd-c1-frictionless-city',
      'sp-roleplay-city-council-meeting',
      'sp-roleplay-public-space-debate',
      'wp-paragraph-urban-heat-solutions',
      'wp-paragraph-convenience-tradeoff',
    ],
  ],
  [
    { en: 'Science & media', vi: 'Khoa học và truyền thông' },
    [
      'rd-c1-reproducibility-crisis',
      'ls-c1-science-news-podcast',
      'sp-challenge-headline-skepticism',
      'wp-email-editorial-correction',
      'wp-essay-popular-science',
    ],
  ],
  [
    { en: 'Language & translation', vi: 'Ngôn ngữ và dịch thuật' },
    [
      'rd-c2-untranslatable-myth',
      'ls-c2-translation-studio',
      'sp-challenge-translation-dilemma',
      'wp-paragraph-tone-preservation',
    ],
  ],
  [
    { en: 'Metrics & accountability', vi: 'Đo lường và trách nhiệm' },
    [
      'rd-c2-tyranny-of-metrics',
      'ls-c2-hospital-metrics-debate',
      'sp-roleplay-board-pushback',
      'sp-real-critical-review-panel',
      'wp-business-critique-dashboard',
      'wp-essay-metrics-vs-judgement',
    ],
  ],
  [
    { en: 'Memory & craft', vi: 'Ký ức và nghề thủ công' },
    [
      'rd-c2-borrowed-permanence',
      'ls-c2-archive-monologue',
      'sp-ielts-value-of-imperfection',
      'sp-challenge-preserve-or-adapt',
      'wp-creative-ephemeral-object',
    ],
  ],
]
export function sessionTopic(ref: string | null) {
  return ref ? (topics.find(([, refs]) => refs.includes(ref))?.[0] ?? null) : null
}

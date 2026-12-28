// Tiến độ theo bằng chứng và "Lỗi cần sửa lại": kiểu dùng chung cho máy tính và điện thoại.
import type { Bi } from './session'

export type MasterySkill = 'vocabulary' | 'grammar' | 'listening' | 'reading' | 'speaking' | 'writing'

/** verified: đã kiểm chứng; reinforce: cần củng cố; stuck: đang vướng; practiced: đã luyện, chưa có câu chấm khách quan. */
export type MasteryState = 'verified' | 'reinforce' | 'stuck' | 'practiced'

/** Vì sao chưa được "Đã kiểm chứng", để giao diện nói được bước tiếp theo. */
export type MasteryNeed =
  | { kind: 'fix'; count: number } // còn lỗi mở
  | { kind: 'wait'; date: string } // chờ sang ngày (YYYY-MM-DD) mới kiểm lại được
  | { kind: 'fresh'; count: number } // cần đúng thêm từng này câu chưa gặp
  | { kind: 'objective' } // mới chỉ có tự đánh giá hoặc AI nhận xét
  | null

export interface MasteryTopic {
  /** Mã ổn định của nhóm, dùng trên đường dẫn (đã encodeURIComponent khi ghép). */
  id: string
  skill: MasterySkill
  title: Bi
  state: MasteryState
  need: MasteryNeed
  /** Số câu chấm khách quan đã làm và số câu đúng. */
  answered: number
  correct: number
  openMistakes: number
  lastAt: string
  /** Nơi học lại chủ đề này; null khi nội dung không còn. */
  to: string | null
}

export interface Mistake {
  /** Mã ổn định của lỗi (theo đích và câu), không đổi giữa hai máy. */
  id: string
  skill: MasterySkill
  /** Nhóm chứa lỗi; null với lỗi do AI chỉ ra. */
  topicId: string | null
  title: Bi
  /** Câu đã làm sai, nếu nội dung còn; giao diện hiện nguyên văn. */
  prompt: string | null
  /** Đáp án đúng hoặc cách sửa, nếu có. */
  correction: string | null
  explain: Bi | null
  source: 'answer' | 'ai'
  times: number
  lastAt: string
  /** Lỗi AI chỉ ra: số bài có nhận xét kể từ lần mắc cuối, đủ `cleanNeeded` thì tự rời danh sách. */
  cleanSince: number
  cleanNeeded: number
  /** Có câu khác để làm lại ngay trong app. */
  retry: boolean
  /** Nơi học lại khi không có câu, hoặc cho nút phụ. */
  to: string | null
}

export interface MasteryOverview {
  topics: MasteryTopic[]
  /** Lỗi còn mở, nên sửa trước đứng trước. */
  mistakes: Mistake[]
  /** Số lỗi đã gỡ trong bảy ngày gần nhất. */
  fixedThisWeek: number
}

export interface MasteryAttempt {
  id: string
  at: string
  outcome: 'correct' | 'wrong' | 'partial' | 'practiced'
  basis: 'answer' | 'measurement' | 'ai' | 'self'
  /** Lần đầu gặp câu này. */
  fresh: boolean
  prompt: string | null
}

export interface MasteryDetail {
  topic: MasteryTopic
  mistakes: Mistake[]
  /** Mới nhất trước, tối đa 30. */
  attempts: MasteryAttempt[]
}

export interface RetryItem {
  id: string
  prompt: string
  options: string[]
  answer: number
  explain: Bi
}

/** Bộ 1–3 câu khác cùng chủ đề để sửa một lỗi. */
export interface RetryQuiz {
  /** Mã lượt, gửi lại khi trả lời để bấm hai lần không ghi hai lần. */
  run: string
  mistake: Mistake
  items: RetryItem[]
}

/** Đường dẫn chung trên hai nền tảng. */
export const MASTERY_PATH = {
  overview: '/progress',
  topic: (id: string) => `/progress/topic/${encodeURIComponent(id)}`,
  mistakes: '/progress/mistakes',
  retry: (id: string) => `/progress/retry/${encodeURIComponent(id)}`,
} as const

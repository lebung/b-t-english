// Kiểu dùng chung của phần luyện ISTQB (gia sư, ngân hàng câu, giải thích): gọi AI tiêm được, ghi dữ liệu gom một chỗ
import type { z } from 'zod'
import type { Question, QuestionStatus } from '@modules/istqb/shared/types'
import type { PushRow } from '../sync'

/** Gọi một việc AI của máy chủ (màn hình truyền askAi, test truyền bản giả). */
export type Ask = <T>(kind: string, input: unknown, schema: z.ZodType<T>) => Promise<T>
export type Clock = () => Date

/** Một sự kiện trạng thái câu hỏi (bảng istqb_question_events của desktop). */
export interface EventRow {
  qid: string
  qversion: number
  status: QuestionStatus
  actor: string
  note: string
  /** QualityReview dạng chuỗi JSON (như cột SQLite) hoặc null. */
  review: string | null
  created_at: string
}

/**
 * Kết quả một thao tác: dòng đồng bộ (đẩy lên tài khoản) và phần chỉ lưu trên máy
 * (câu nhập riêng, sự kiện và hội thoại của chúng – desktop cũng không đồng bộ các câu này).
 */
export interface Writes {
  rows: PushRow[]
  localQuestions: Question[]
  localEvents: EventRow[]
  localTutor: PushRow[]
}

export const emptyWrites = (): Writes => ({ rows: [], localQuestions: [], localEvents: [], localTutor: [] })

export function mergeWrites(a: Writes, b: Writes): Writes {
  return {
    rows: [...a.rows, ...b.rows],
    localQuestions: [...a.localQuestions, ...b.localQuestions],
    localEvents: [...a.localEvents, ...b.localEvents],
    localTutor: [...a.localTutor, ...b.localTutor],
  }
}

/** Lỗi thao tác có lời nhắn tiếng Việt cho người học. */
export class PracticeError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message)
    this.name = 'PracticeError'
  }
}

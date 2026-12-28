// Buổi học: cách nhìn kế hoạch hôm nay thành các chặng nối nhau, dùng chung cho máy tính và điện thoại.
// Các chặng (trừ "Kiểm tra") chính là dòng của bảng `lessons`; không có bảng riêng cho buổi học.
import type { ModuleId } from './types'

type Bi = { en: string; vi: string }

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
  module: ModuleId | null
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

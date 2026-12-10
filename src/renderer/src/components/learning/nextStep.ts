// Luật chọn "Việc tiếp theo" dùng chung (PLAN 2.2), không phụ thuộc React để test được bằng Node.
// Thứ tự ưu tiên: bài dở ("Làm tiếp") → việc của kế hoạch hôm nay → thiết lập. Mỗi màn chỉ một việc tiếp theo,
// và chính thẻ này hiện "Làm tiếp" khi có bài dở (không có thẻ "Làm tiếp" riêng).

/** Loại việc tiếp theo, theo thứ tự ưu tiên. */
export type NextStepKind = 'resume' | 'plan' | 'setup'

export const NEXT_STEP_ORDER: readonly NextStepKind[] = ['resume', 'plan', 'setup']

/** Chữ dùng chung của khối Việc tiếp theo (cùng lời trên hai nền tảng). */
export const NEXT_STEP_TEXT = {
  /** Nhãn nhỏ trên đầu thẻ theo loại việc */
  eyebrow: { resume: 'Bài đang làm dở', plan: 'Việc tiếp theo', setup: 'Thiết lập' } as Record<NextStepKind, string>,
  resume: 'Làm tiếp',
  /** Số gợi ý phụ tối đa dưới nút chính */
  maxLinks: 2,
} as const

/** Chọn việc tiếp theo theo thứ tự ưu tiên; không có việc nào thì null. */
export function pickNextStep<T>(c: Partial<Record<NextStepKind, T | null | undefined>>): {
  kind: NextStepKind
  step: T
} | null {
  for (const kind of NEXT_STEP_ORDER) {
    const step = c[kind]
    if (step != null) return { kind, step }
  }
  return null
}

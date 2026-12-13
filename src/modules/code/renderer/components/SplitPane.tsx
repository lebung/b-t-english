// Hai cột đề bài | trình soạn của bài tập Java (PLAN 5.3 / d-code-02): dùng SplitPane chung, tỉ lệ nhớ ở khóa riêng.
import type { ComponentProps } from 'react'
import { SplitPane as SharedSplitPane, readSplitRatio } from '@/components/learning'

/** Khóa localStorage tỉ lệ cột trái (chỉ trên máy này, không đồng bộ): số 0–1 dạng chuỗi */
export const SPLIT_KEY = 'lq.code.exerciseSplit.v1'
export const SPLIT_DEFAULT = 0.4

/** Đọc tỉ lệ đã lưu; giá trị hỏng hoặc thiếu thì về mặc định 40/60 */
export const readSplit = (raw: string | null): number => readSplitRatio(raw, SPLIT_DEFAULT)

type Props<T extends string> = Omit<ComponentProps<typeof SharedSplitPane<T>>, 'storageKey' | 'defaultRatio' | 'testId'>

export function SplitPane<T extends string>(props: Props<T>) {
  return <SharedSplitPane<T> {...props} storageKey={SPLIT_KEY} defaultRatio={SPLIT_DEFAULT} testId="code-split" />
}

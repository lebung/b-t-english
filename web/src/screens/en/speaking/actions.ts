// Ghi phiên nói và tìm đề: dựng dòng bằng lib rồi commit qua store
import { useMemo } from 'react'
import {
  buildSubmit,
  promptItems,
  sessionsOf,
  type PromptItem,
  type SubmitInput,
  type SubmitResult,
} from '../../../lib/en-produce/speaking'
import { useApp } from '../../../store'

// Lưu một phiên nói (speaking_sessions + hoạt động/XP + kỹ năng), trả kết quả để hiển thị
export function commitSession(input: SubmitInput): SubmitResult {
  const { cache, commit } = useApp.getState()
  const res = buildSubmit(cache, input, new Date())
  commit(res.rows)
  return res
}

// Danh sách đề kèm thống kê, tính lại khi cache đổi
export function usePrompts() {
  const cache = useApp((s) => s.cache)
  return useMemo(() => promptItems(cache), [cache])
}

// Các phiên nói đã lưu, mới nhất trước
export function useSessions() {
  const cache = useApp((s) => s.cache)
  return useMemo(() => sessionsOf(cache), [cache])
}

// Đề nhập vai và tình huống thực tế có sẵn cần AI trả lời (không gợi ý khi ngoại tuyến)
export const needsAi = (p: PromptItem) => p.source === 'builtin' && (p.kind === 'roleplay' || p.kind === 'real-world')

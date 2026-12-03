// Tiện ích trình độ CEFR
import type { Cefr } from '@shared/content'
import { CEFR_LEVELS } from '@shared/content'

export const cefrIndex = (level: Cefr): number => CEFR_LEVELS.indexOf(level)

export const cefrAt = (index: number): Cefr => CEFR_LEVELS[Math.max(0, Math.min(CEFR_LEVELS.length - 1, index))] as Cefr

export const nextCefr = (level: Cefr): Cefr | null =>
  cefrIndex(level) < CEFR_LEVELS.length - 1 ? cefrAt(cefrIndex(level) + 1) : null

// Bậc thấp hơn trong hai bậc
export function minCefr(a: Cefr, b: Cefr): Cefr {
  return cefrIndex(a) <= cefrIndex(b) ? a : b
}

// Trung bình các kỹ năng, làm tròn xuống (B1 chỉ khi trung bình đạt B1)
export function averageCefr(levels: Cefr[]): Cefr {
  if (levels.length === 0) return 'A1'
  const avg = levels.reduce((s, l) => s + cefrIndex(l), 0) / levels.length
  return cefrAt(Math.floor(avg + 1e-9))
}

// Số giờ học có hướng dẫn tích lũy ước tính để đạt mỗi bậc (chỉ dùng để dự báo)
export const CUMULATIVE_HOURS: Record<Cefr, number> = {
  A1: 90,
  A2: 190,
  B1: 375,
  B2: 550,
  C1: 750,
  C2: 1100,
}

// Quy đổi gần đúng band IELTS sang CEFR
export function ieltsToCefr(band: number): Cefr {
  if (band >= 8.5) return 'C2'
  if (band >= 7) return 'C1'
  if (band >= 5.5) return 'B2'
  if (band >= 4) return 'B1'
  if (band >= 3) return 'A2'
  return 'A1'
}

export const SELF_LEVEL_TO_CEFR = {
  beginner: 'A1',
  elementary: 'A2',
  intermediate: 'B1',
  upper: 'B2',
  advanced: 'C1',
} as const satisfies Record<string, Cefr>
export type SelfReportedLevel = keyof typeof SELF_LEVEL_TO_CEFR

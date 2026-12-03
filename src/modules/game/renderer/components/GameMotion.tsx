// Framer-motion tôn trọng cả cài đặt giảm chuyển động của OS và của ứng dụng
import { MotionConfig } from 'framer-motion'
import type { ReactNode } from 'react'
import { useApp } from '@/lib/store'

// Bọc framer-motion theo cài đặt giảm chuyển động
export function GameMotion({ children }: { children: ReactNode }) {
  const reduce = useApp((s) => s.settings?.reduceMotion ?? false)
  return <MotionConfig reducedMotion={reduce ? 'always' : 'user'}>{children}</MotionConfig>
}

// Chuyển động của bản máy tính (PLAN UX 6.3): tôn trọng "Giảm chuyển động" của Windows và công tắc cùng tên
// trong Cài đặt. CSS đã tắt hoạt ảnh trong styles.css (@media prefers-reduced-motion và :root[data-reduce-motion]);
// framer-motion tắt bằng MotionConfig skipAnimations ở App.tsx; file này lo phần còn lại chạy bằng JS (cuộn mượt,
// hiệu ứng gõ chữ…). Cùng tên với web/src/lib/motion.ts để hai nền tảng đọc giống nhau.
import { useSyncExternalStore } from 'react'
import { useApp } from './store'

const QUERY = '(prefers-reduced-motion: reduce)'

/** Phần cửa sổ cần dùng (test truyền bản giả). */
export type MotionEnv = {
  matchMedia?: (q: string) => { matches: boolean }
  document?: { documentElement?: { dataset?: DOMStringMap } }
}

/** Hệ thống bật "Giảm chuyển động", hoặc người dùng bật công tắc cùng tên trong Cài đặt (App.tsx ghi data-reduce-motion). */
export function prefersReducedMotion(env: MotionEnv | undefined = globalThis as MotionEnv): boolean {
  if (env?.document?.documentElement?.dataset?.reduceMotion === 'true') return true
  return !!env?.matchMedia?.(QUERY).matches
}

/** behavior cho scrollIntoView/scrollTo: cuộn mượt, trừ khi giảm chuyển động (khi đó nhảy thẳng). */
export function scrollBehavior(env?: MotionEnv): ScrollBehavior {
  return prefersReducedMotion(env) ? 'auto' : 'smooth'
}

/** Độ trễ chờ hoạt ảnh `ms`; giảm chuyển động thì 0 (không có gì để chờ). */
export function motionDelay(ms: number, env?: MotionEnv): number {
  return prefersReducedMotion(env) ? 0 : ms
}

// Theo dõi cài đặt của Windows: đổi lúc app đang mở thì giao diện đổi theo ngay
function subscribeSystem(cb: () => void): () => void {
  const mq = globalThis.matchMedia?.(QUERY)
  mq?.addEventListener('change', cb)
  return () => mq?.removeEventListener('change', cb)
}
const systemReduced = () => !!globalThis.matchMedia?.(QUERY).matches

/** Hook: giảm chuyển động đang bật (Windows hoặc Cài đặt); render lại khi một trong hai đổi. */
export function usePrefersReducedMotion(): boolean {
  const setting = useApp((s) => s.settings?.reduceMotion ?? false)
  const system = useSyncExternalStore(subscribeSystem, systemReduced, () => false)
  return setting || system
}

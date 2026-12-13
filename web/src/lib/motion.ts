// Chuyển động của bản điện thoại (PLAN UX 6.3): chuyển trang nhẹ và tôn trọng "Giảm chuyển động" của hệ thống.
// CSS đã tắt hoạt ảnh trong @media (prefers-reduced-motion: reduce) (web/src/styles.css); file này lo phần chạy
// bằng JS: Web Animations, cuộn mượt (scrollIntoView/scrollTo behavior 'smooth') và độ trễ chờ hoạt ảnh.

/** Phần cửa sổ cần dùng (test truyền bản giả). */
export type MotionEnv = { matchMedia?: (q: string) => { matches: boolean } }

/** Hệ thống đang bật "Giảm chuyển động". */
export function prefersReducedMotion(env: MotionEnv | undefined = globalThis as MotionEnv): boolean {
  return !!env?.matchMedia?.('(prefers-reduced-motion: reduce)').matches
}

/** behavior cho scrollIntoView/scrollTo: cuộn mượt, trừ khi giảm chuyển động (khi đó nhảy thẳng). */
export function scrollBehavior(env?: MotionEnv): ScrollBehavior {
  return prefersReducedMotion(env) ? 'auto' : 'smooth'
}

/** Độ trễ chờ hoạt ảnh `ms`; giảm chuyển động thì 0 (không có gì để chờ). */
export function motionDelay(ms: number, env?: MotionEnv): number {
  return prefersReducedMotion(env) ? 0 : ms
}

/** Chuyển trang: mờ dần vào, ngắn. Chỉ opacity – không transform, để thanh đáy/khung cố định không xê dịch. */
export const PAGE_FADE_MS = 150
export const PAGE_FADE_ID = 'page-fade'

type Animatable = Pick<HTMLElement, 'animate' | 'getAnimations'>

/**
 * Chạy hiệu ứng chuyển trang trên `el` (thẻ <main>). Bỏ qua khi giảm chuyển động hoặc trình duyệt không có
 * Web Animations. Đổi trang liên tiếp thì hủy hiệu ứng cũ trước. Trả về true khi có chạy.
 */
export function fadeInPage(el: Animatable | null | undefined, env?: MotionEnv): boolean {
  if (!el || typeof el.animate !== 'function' || prefersReducedMotion(env)) return false
  for (const a of el.getAnimations?.() ?? []) if (a.id === PAGE_FADE_ID) a.cancel()
  const a = el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: PAGE_FADE_MS, easing: 'ease-out' })
  a.id = PAGE_FADE_ID
  return true
}

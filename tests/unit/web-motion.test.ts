// Chuyển động bản điện thoại (PLAN UX 6.3): giảm chuyển động tắt cả phần chạy bằng JS (Web Animations, cuộn mượt)
import { describe, expect, it, vi } from 'vitest'
import {
  PAGE_FADE_ID,
  PAGE_FADE_MS,
  fadeInPage,
  motionDelay,
  prefersReducedMotion,
  scrollBehavior,
  type MotionEnv,
} from '../../web/src/lib/motion'

const env = (reduce: boolean): MotionEnv => ({
  matchMedia: (q: string) => ({ matches: reduce && q === '(prefers-reduced-motion: reduce)' }),
})

// Phần tử giả: ghi lại các lần animate, getAnimations trả về hiệu ứng còn chạy
function fakeEl() {
  const running: { id: string; cancel: ReturnType<typeof vi.fn> }[] = []
  const animate = vi.fn((_k: Keyframe[], _o: KeyframeAnimationOptions) => {
    const a = { id: '', cancel: vi.fn() }
    running.push(a)
    return a
  })
  return { el: { animate, getAnimations: () => running } as never, animate, running }
}

describe('motion', () => {
  it('reads prefers-reduced-motion; no matchMedia means motion is allowed', () => {
    expect(prefersReducedMotion(env(true))).toBe(true)
    expect(prefersReducedMotion(env(false))).toBe(false)
    expect(prefersReducedMotion({})).toBe(false)
    expect(prefersReducedMotion(undefined)).toBe(false)
  })

  it('smooth scrolling and animation waits turn off with reduced motion', () => {
    expect(scrollBehavior(env(false))).toBe('smooth')
    expect(scrollBehavior(env(true))).toBe('auto')
    expect(motionDelay(140, env(false))).toBe(140)
    expect(motionDelay(140, env(true))).toBe(0)
  })

  it('page fade: opacity only, short, skipped with reduced motion', () => {
    const { el, animate, running } = fakeEl()
    expect(fadeInPage(el, env(true))).toBe(false)
    expect(animate).not.toHaveBeenCalled()

    expect(fadeInPage(el, env(false))).toBe(true)
    const [frames, opts] = animate.mock.calls[0]!
    expect(frames).toEqual([{ opacity: 0 }, { opacity: 1 }])
    expect(frames.some((f) => 'transform' in f)).toBe(false)
    expect(opts.duration).toBe(PAGE_FADE_MS)
    expect(PAGE_FADE_MS).toBeLessThanOrEqual(200)
    expect(running[0]!.id).toBe(PAGE_FADE_ID)

    // Đổi trang liên tiếp: hủy hiệu ứng cũ
    fadeInPage(el, env(false))
    expect(running[0]!.cancel).toHaveBeenCalled()
  })

  it('does nothing without an element or Web Animations', () => {
    expect(fadeInPage(null, env(false))).toBe(false)
    expect(fadeInPage({} as never, env(false))).toBe(false)
  })
})

// PLAN UX 6.3: giảm chuyển động máy tính – theo Windows (prefers-reduced-motion) hoặc công tắc trong Cài đặt
// (App.tsx ghi data-reduce-motion lên <html>). Cùng tên hàm với web/src/lib/motion.ts.
import { describe, expect, it } from 'vitest'
import { motionDelay, prefersReducedMotion, scrollBehavior, type MotionEnv } from '../../src/renderer/src/lib/motion'

const env = (system: boolean, setting?: 'true' | 'false'): MotionEnv => ({
  matchMedia: (q) => ({ matches: system && q === '(prefers-reduced-motion: reduce)' }),
  document: { documentElement: { dataset: setting ? { reduceMotion: setting } : {} } },
})

describe('desktop reduced motion', () => {
  it('follows Windows', () => {
    expect(prefersReducedMotion(env(true))).toBe(true)
    expect(prefersReducedMotion(env(false))).toBe(false)
  })

  it('follows the in-app setting even when Windows does not ask for it', () => {
    expect(prefersReducedMotion(env(false, 'true'))).toBe(true)
    expect(prefersReducedMotion(env(false, 'false'))).toBe(false)
  })

  it('jumps instead of smooth scrolling and skips waits when reduced', () => {
    expect(scrollBehavior(env(true))).toBe('auto')
    expect(scrollBehavior(env(false))).toBe('smooth')
    expect(motionDelay(300, env(false, 'true'))).toBe(0)
    expect(motionDelay(300, env(false))).toBe(300)
  })

  it('treats a missing window (tests, SSR) as no preference', () => {
    expect(prefersReducedMotion({})).toBe(false)
  })
})

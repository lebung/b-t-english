// Chế độ tập trung máy tính (PLAN 2.1): phím tắt bị giữ lại, cầu nối Shell → hộp thoại Thoát, cuộn về đầu
import { describe, expect, it, vi } from 'vitest'
import { isGuardedShortcut, requestFocusExit, setFocusExitHandler } from '../../src/renderer/src/lib/focusExit'
import { scrollMainToTop } from '../../src/renderer/src/lib/scroll'

const key = (k: string, ctrl = true) => ({ key: k, ctrlKey: ctrl, metaKey: false })

describe('isGuardedShortcut', () => {
  it('giữ lại Ctrl+K, Ctrl+,, Ctrl+R, Ctrl+1–9', () => {
    for (const k of ['k', 'K', ',', 'r', 'R', '1', '5', '9']) expect(isGuardedShortcut(key(k))).toBe(true)
  })
  it('cho qua phím của màn thi và F1', () => {
    for (const k of ['b', 'f', '3', 'ArrowRight', 'F1', 'Escape']) expect(isGuardedShortcut(key(k, false))).toBe(false)
    expect(isGuardedShortcut(key('0'))).toBe(false)
    expect(isGuardedShortcut(key('c'))).toBe(false)
  })
})

describe('requestFocusExit', () => {
  it('không có màn nhận thì trả false (phím chỉ bị chặn)', () => {
    expect(requestFocusExit({ to: '/settings' })).toBe(false)
  })
  it('chuyển yêu cầu tới màn đang đăng ký; hủy đăng ký thì thôi', () => {
    const h = vi.fn()
    const off = setFocusExitHandler(h)
    expect(requestFocusExit({ to: '/vocabulary/review' })).toBe(true)
    expect(h).toHaveBeenCalledWith({ to: '/vocabulary/review' })
    off()
    expect(requestFocusExit()).toBe(false)
  })
  it('hủy đăng ký của màn cũ không gỡ màn mới', () => {
    const a = vi.fn()
    const b = vi.fn()
    const offA = setFocusExitHandler(a)
    const offB = setFocusExitHandler(b)
    offA()
    expect(requestFocusExit()).toBe(true)
    expect(b).toHaveBeenCalledTimes(1)
    expect(a).not.toHaveBeenCalled()
    offB()
  })
})

describe('scrollMainToTop (máy tính)', () => {
  it('cuộn #main-scroll về đầu', () => {
    const scrollTo = vi.fn()
    const getElementById = vi.fn(() => ({ scrollTo }) as unknown as HTMLElement)
    scrollMainToTop({}, { getElementById })
    expect(getElementById).toHaveBeenCalledWith('main-scroll')
    expect(scrollTo).toHaveBeenCalledWith({ top: 0, behavior: 'auto' })
    scrollMainToTop({ smooth: true }, { getElementById })
    expect(scrollTo).toHaveBeenLastCalledWith({ top: 0, behavior: 'smooth' })
  })
  it('không có vùng cuộn thì không lỗi', () => {
    expect(() => scrollMainToTop({}, { getElementById: () => null })).not.toThrow()
  })
})

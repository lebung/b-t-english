// Khung dùng chung của việc 1.9: bảng tên { vi, en }, useOnline (trạng thái mạng, nút Cần mạng),
// scrollMainToTop (cuộn <main> của điện thoại, không phải window)
import { describe, expect, it, vi } from 'vitest'
import { NAMES, nameOf, type Name } from '../../src/shared/names'
import { needsNetwork, readOnline, subscribeOnline, type OnlineEnv } from '../../src/shared/useOnline'
import { scrollMainBackTo, scrollMainToTop, type ScrollDoc } from '../../web/src/lib/scroll'

describe('names.ts', () => {
  it('every name has non-empty vi and en', () => {
    for (const group of Object.values(NAMES))
      for (const name of Object.values(group) as Name[]) {
        expect(name.vi.trim()).not.toBe('')
        expect(name.en.trim()).not.toBe('')
      }
  })

  it('uses the names from table 4.7', () => {
    expect(NAMES.istqb.today).toEqual({ vi: 'Hôm nay', en: 'Today' })
    expect(NAMES.istqb.lessons.vi).toBe('Bài học')
    expect(NAMES.istqb.analytics.vi).toBe('Phân tích')
    expect(NAMES.istqb.bank.en).toBe('Question bank')
    expect(nameOf(NAMES.mode.code, 'vi')).toBe('Lập trình')
    expect(nameOf(NAMES.common.offline, 'vi')).toBe('Ngoại tuyến')
  })
})

// Cửa sổ giả: phát sự kiện online/offline
function fakeWindow(onLine: boolean | undefined) {
  const handlers = new Map<string, Set<() => void>>()
  const w: OnlineEnv & { fire(t: 'online' | 'offline'): void } = {
    navigator: onLine === undefined ? undefined : { onLine },
    addEventListener: (t, fn) => {
      if (!handlers.has(t)) handlers.set(t, new Set())
      handlers.get(t)!.add(fn)
    },
    removeEventListener: (t, fn) => handlers.get(t)?.delete(fn),
    fire: (t) => {
      w.navigator = { onLine: t === 'online' }
      handlers.get(t)?.forEach((fn) => fn())
    },
  }
  return w
}

describe('useOnline store', () => {
  it('reads navigator.onLine, unknown counts as online', () => {
    expect(readOnline(fakeWindow(true))).toBe(true)
    expect(readOnline(fakeWindow(false))).toBe(false)
    expect(readOnline(fakeWindow(undefined))).toBe(true)
    expect(readOnline(undefined)).toBe(true)
  })

  it('notifies on offline and online, and unsubscribes', () => {
    const w = fakeWindow(true)
    const cb = vi.fn()
    const off = subscribeOnline(cb, w)
    w.fire('offline')
    expect(cb).toHaveBeenCalledTimes(1)
    expect(readOnline(w)).toBe(false)
    w.fire('online')
    expect(cb).toHaveBeenCalledTimes(2)
    off()
    w.fire('offline')
    expect(cb).toHaveBeenCalledTimes(2)
  })

  it('locks a network button with the reason when offline', () => {
    expect(needsNetwork(true)).toEqual({ disabled: false })
    expect(needsNetwork(false)).toEqual({ disabled: true, title: 'Cần mạng', note: 'Cần mạng · Ngoại tuyến' })
    expect(needsNetwork(false, 'en').title).toBe('Needs internet')
  })
})

describe('scrollMainToTop', () => {
  it('scrolls <main>, not window', () => {
    const scrollTo = vi.fn()
    const doc: ScrollDoc = { querySelector: ((sel: string) => (sel === 'main' ? { scrollTo } : null)) as never }
    scrollMainToTop({}, doc)
    expect(scrollTo).toHaveBeenCalledWith({ top: 0, behavior: 'auto' })
    scrollMainToTop({ smooth: true }, doc)
    expect(scrollTo).toHaveBeenLastCalledWith({ top: 0, behavior: 'smooth' })
  })

  it('does nothing without <main> or document', () => {
    expect(() => scrollMainToTop({}, { querySelector: (() => null) as never })).not.toThrow()
    expect(() => scrollMainToTop({}, undefined)).not.toThrow()
  })
})

describe('scrollMainBackTo (PLAN UX 5.3: đổi tab dưới thanh tab dính)', () => {
  const setup = (mainTop: number, scrollTop: number) => {
    const scrollTo = vi.fn()
    const main = { scrollTo, scrollTop, getBoundingClientRect: () => ({ top: mainTop }) }
    const doc: ScrollDoc = { querySelector: ((sel: string) => (sel === 'main' ? main : null)) as never }
    return { scrollTo, doc }
  }
  const at = (top: number) => ({ getBoundingClientRect: () => ({ top }) as DOMRect })

  it('scrolls <main> back so the anchor sits at its top once scrolled past', () => {
    const { scrollTo, doc } = setup(56, 900)
    scrollMainBackTo(at(56 - 700), doc)
    expect(scrollTo).toHaveBeenCalledWith({ top: 200 })
  })

  it('leaves the scroll alone when the anchor is still below the top', () => {
    const { scrollTo, doc } = setup(56, 0)
    scrollMainBackTo(at(240), doc)
    scrollMainBackTo(at(56), doc)
    expect(scrollTo).not.toHaveBeenCalled()
  })

  it('does nothing without <main> or anchor', () => {
    const { scrollTo, doc } = setup(0, 100)
    scrollMainBackTo(null, doc)
    expect(scrollTo).not.toHaveBeenCalled()
    expect(() => scrollMainBackTo(at(-10), { querySelector: (() => null) as never })).not.toThrow()
  })
})

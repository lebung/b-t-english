// Ctrl+K và khung theo chế độ (PLAN 3.3): xếp kết quả theo chế độ, "Mở gần đây", phím tắt F1 và Ctrl+R theo chế độ
import { describe, expect, it } from 'vitest'
import type { SearchResult } from '../../src/shared/types'
import { MODES, modeEntry, modeOfPath, shortcutsFor } from '../../src/renderer/src/lib/modes'
import { modeSwitchedTitle } from '../../src/renderer/src/lib/modeSwitch'
import {
  PALETTE_RECENT_KEY,
  PALETTE_RECENT_MAX,
  pushRecent,
  readRecent,
} from '../../src/renderer/src/lib/paletteRecent'
import {
  OTHER_MODE_MAX,
  resultMode,
  resultSource,
  SOURCE_LABEL,
  splitByMode,
} from '../../src/renderer/src/lib/paletteResults'

const r = (kind: SearchResult['kind'], id: string, route: string): SearchResult => ({
  kind,
  id,
  title: id,
  subtitle: '',
  route,
})

// localStorage giả cho môi trường node
function memoryStore(init: Record<string, string> = {}) {
  const m = new Map(Object.entries(init))
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    raw: m,
  }
}

describe('Ctrl+K results by mode (PLAN 3.3)', () => {
  it('reads the source of module results from the id prefix, other pages stay pages', () => {
    expect(resultSource(r('page', 'istqb-lo:FL-1.1.1', '/istqb/learn/FL-1.1.1'))).toBe('istqb-lo')
    expect(resultSource(r('page', 'istqb-term:test-case', '/istqb/glossary?term=test-case'))).toBe('istqb-term')
    expect(resultSource(r('page', 'istqb-q:Q1', '/istqb/bank?status=approved&q=Q1'))).toBe('istqb-q')
    expect(resultSource(r('page', 'code-ex:hello-world', '/code/hello-world'))).toBe('code-ex')
    expect(resultSource(r('page', 'code-ocp:streams', '/code/cert/learn/streams'))).toBe('code-ocp')
    expect(resultSource(r('page', 'settings', '/settings'))).toBe('page')
    expect(resultSource(r('page', 'weird:x', '/'))).toBe('page')
    expect(resultSource(r('reading', 'istqb-lo:x', '/reading/x'))).toBe('reading')
    for (const label of Object.values(SOURCE_LABEL)) expect(label.vi && label.en).toBeTruthy()
  })

  it('knows the mode of a result route, with ?query; shared pages belong to no mode; "/" is English', () => {
    expect(resultMode(r('page', 'x', '/istqb/bank?status=approved&q=Q1'))).toBe('istqb')
    expect(resultMode(r('page', 'x', '/istqb/glossary?term=a'))).toBe('istqb')
    expect(resultMode(r('page', 'x', '/code/cert/learn/streams'))).toBe('code')
    expect(resultMode(r('page', 'x', '/vocabulary?lookup=hi'))).toBe('english')
    expect(resultMode(r('page', 'x', '/'))).toBe('english')
    expect(resultMode(r('page', 'x', '/settings/account'))).toBeNull()
    expect(resultMode(r('page', 'x', '/library'))).toBeNull()
    expect(modeOfPath('/istqb?x=1')).toBe('istqb')
  })

  it('puts results of the current mode (and shared pages) first, the rest under other modes, capped', () => {
    const list = [
      r('reading', 'a', '/reading/a'),
      r('page', 'istqb-lo:FL-1', '/istqb/learn/FL-1'),
      r('page', 'settings', '/settings'),
      r('page', 'code-ex:x', '/code/x'),
      ...Array.from({ length: 20 }, (_, i) => r('listening', `l${i}`, `/listening/l${i}`)),
    ]
    const istqb = splitByMode(list, 'istqb')
    expect(istqb.current.map((x) => x.id)).toEqual(['istqb-lo:FL-1', 'settings'])
    expect(istqb.other).toHaveLength(OTHER_MODE_MAX)
    expect(istqb.other[0]).toMatchObject({ mode: 'english', r: { id: 'a' } })
    expect(istqb.other.some((o) => o.mode === 'code')).toBe(true)
    const english = splitByMode(list, 'english')
    expect(english.current[0]?.id).toBe('a')
    expect(english.other.map((o) => o.mode)).toEqual(['istqb', 'code'])
  })
})

describe('"Mở gần đây" in localStorage (PLAN 3.3)', () => {
  it('reads nothing from a missing, corrupt or foreign value without throwing', () => {
    expect(readRecent(memoryStore())).toEqual([])
    expect(readRecent(memoryStore({ [PALETTE_RECENT_KEY]: '{oops' }))).toEqual([])
    expect(readRecent(memoryStore({ [PALETTE_RECENT_KEY]: '{"a":1}' }))).toEqual([])
    expect(readRecent(null)).toEqual([])
    const mixed = JSON.stringify([
      { kind: 'page', id: 'settings', title: 'Settings', subtitle: 'Cài đặt', route: '/settings', extra: 1 },
      { kind: 'evil', id: 'x', title: 'x', subtitle: '', route: '/x' },
      { kind: 'page', id: 'ext', title: 'x', subtitle: '', route: 'https://example.com' },
      { kind: 'page', id: 'ext2', title: 'x', subtitle: '', route: '//example.com' },
      null,
    ])
    expect(readRecent(memoryStore({ [PALETTE_RECENT_KEY]: mixed }))).toEqual([
      { kind: 'page', id: 'settings', title: 'Settings', subtitle: 'Cài đặt', route: '/settings' },
    ])
  })

  it('puts the latest first, moves a repeated route up and keeps at most the limit', () => {
    const store = memoryStore()
    for (let i = 0; i < PALETTE_RECENT_MAX + 3; i++) pushRecent(r('reading', `p${i}`, `/reading/p${i}`), store)
    pushRecent(r('reading', 'p5', '/reading/p5'), store)
    const list = readRecent(store)
    expect(list).toHaveLength(PALETTE_RECENT_MAX)
    expect(list[0]?.id).toBe('p5')
    expect(new Set(list.map((x) => x.route)).size).toBe(list.length)
  })

  it('survives a storage that refuses to write', () => {
    const store = {
      getItem: () => null,
      setItem: () => {
        throw new Error('quota')
      },
    }
    expect(pushRecent(r('page', 'settings', '/settings'), store)).toHaveLength(1)
  })
})

describe('shell by mode (PLAN 3.3, d-shell-ds-06)', () => {
  it('Ctrl+R only exists where the mode has a review page, never pulling ISTQB or Coding into English', () => {
    expect(modeEntry('english').shell.review?.path).toBe('/vocabulary/review')
    expect(modeEntry('istqb').shell.review).toBeUndefined()
    expect(modeEntry('code').shell.review).toBeUndefined()
    const keys = (mode: Parameters<typeof shortcutsFor>[0]) => shortcutsFor(mode, 8).map((s) => s.keys.join('+'))
    expect(keys('english')).toContain('Ctrl+R')
    expect(keys('istqb')).not.toContain('Ctrl+R')
    expect(keys('code')).not.toContain('Ctrl+R')
    // Phím của màn ôn thẻ chỉ ở Tiếng Anh; ISTQB có phím của màn thi; Lập trình có Ctrl+Enter
    expect(shortcutsFor('istqb', 8).some((s) => /Lật thẻ|Chấm thẻ/.test(s.vi))).toBe(false)
    expect(shortcutsFor('istqb', 8).some((s) => s.keys.includes('F'))).toBe(true)
    expect(keys('code')).toContain('Ctrl+Enter')
  })

  it('names the Ctrl+number range after the sidebar length', () => {
    expect(shortcutsFor('istqb', 8)[1]?.keys).toEqual(['Ctrl', '1…8'])
    expect(shortcutsFor('english', 6)[1]?.keys).toEqual(['Ctrl', '1…6'])
    expect(shortcutsFor('english', 12)[1]?.keys).toEqual(['Ctrl', '1…9'])
    expect(shortcutsFor('code', 3)[1]?.keys).toEqual(['Ctrl', '1…3'])
    expect(shortcutsFor('code', 1)[1]?.keys).toEqual(['Ctrl', '1'])
  })

  it('gives every mode its own search hint; Favorites only in English', () => {
    for (const m of MODES) expect(m.shell.search.vi && m.shell.search.en, m.id).toBeTruthy()
    expect(new Set(MODES.map((m) => m.shell.search.vi)).size).toBe(MODES.length)
    expect(MODES.filter((m) => m.shell.favorites).map((m) => m.id)).toEqual(['english'])
  })

  it('announces a mode switch in the interface language', () => {
    expect(modeSwitchedTitle('istqb', 'vi')).toBe('Đã chuyển sang chế độ ISTQB')
    expect(modeSwitchedTitle('code', 'vi')).toBe('Đã chuyển sang chế độ Lập trình')
    expect(modeSwitchedTitle('english', 'en')).toBe('Switched to English mode')
  })
})

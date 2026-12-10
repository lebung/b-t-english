// Ngôn ngữ đề thi ISTQB trên máy tính (PLAN 2.4): một khóa, hai giá trị, `bi` cũ đọc như tiếng Việt và không ghi lại
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  EXAM_LANG_KEY,
  EXAM_LANGS,
  getExamLang,
  LEGACY_QUESTION_LANG_KEY,
  readExamLang,
  setExamLang,
} from '../../src/modules/istqb/renderer/lang'

describe('readExamLang', () => {
  it('chỉ "en" là tiếng Anh, mặc định tiếng Việt', () => {
    expect(readExamLang('en')).toBe('en')
    expect(readExamLang('vi')).toBe('vi')
    expect(readExamLang(null)).toBe('vi')
    expect(readExamLang('xx')).toBe('vi')
  })
  it('giá trị Song ngữ cũ "bi" đọc như tiếng Việt', () => {
    expect(readExamLang('bi')).toBe('vi')
    expect(readExamLang(null, 'bi')).toBe('vi')
  })
  it('khóa mới thắng khóa cũ; chưa có khóa mới thì theo khóa cũ', () => {
    expect(readExamLang('vi', 'en')).toBe('vi')
    expect(readExamLang(null, 'en')).toBe('en')
  })
  it('chỉ có hai lựa chọn, không có Song ngữ', () => {
    expect(EXAM_LANGS.map((l) => l.value)).toEqual(['vi', 'en'])
  })
})

describe('getExamLang / setExamLang', () => {
  let store: Map<string, string>
  beforeEach(() => {
    store = new Map()
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: vi.fn((k: string, v: string) => void store.set(k, v)),
      removeItem: (k: string) => void store.delete(k),
    })
    vi.stubGlobal('window', { dispatchEvent: vi.fn() })
    vi.stubGlobal(
      'CustomEvent',
      class {
        constructor(
          public type: string,
          public init?: unknown,
        ) {}
      },
    )
  })
  afterEach(() => vi.unstubAllGlobals())

  it('đọc "bi" đã lưu thành tiếng Việt mà không ghi lại chỗ lưu', () => {
    store.set(LEGACY_QUESTION_LANG_KEY, 'bi')
    expect(getExamLang()).toBe('vi')
    store.set(EXAM_LANG_KEY, 'bi')
    expect(getExamLang()).toBe('vi')
    expect(localStorage.setItem).not.toHaveBeenCalled()
    expect(store.get(EXAM_LANG_KEY)).toBe('bi')
    expect(store.get(LEGACY_QUESTION_LANG_KEY)).toBe('bi')
  })
  it('lưu vào một khóa istqb.examLang', () => {
    setExamLang('en')
    expect(store.get(EXAM_LANG_KEY)).toBe('en')
    expect(getExamLang()).toBe('en')
    expect(window.dispatchEvent).toHaveBeenCalledTimes(1)
  })
})

// Ngôn ngữ đề thi (PLAN UX 2.4): một bộ chọn Tiếng Việt / Tiếng Anh; 'bi' (Song ngữ của bản cũ) đã lưu
// được đọc như 'vi' ở tầng giao diện và KHÔNG bị ghi lại vào chỗ lưu (kể cả hồ sơ đồng bộ của điện thoại).
import { describe, expect, it } from 'vitest'
import {
  EXAM_LANG_KEYS,
  EXAM_LANG_OPTIONS,
  EXAM_LANG_TITLE,
  examLangHint,
  readExamLang,
  showsExtraTime,
} from '../../src/shared/istqbExamLang'
import { accountPrefs, DEFAULT_PREFS, parsePrefs, prefsRows, PREFS_KEY, PREFS_TABLE } from '../../web/src/lib/prefs'
import { applyRows, emptyCache } from '../../web/src/lib/sync'

describe('readExamLang', () => {
  it('reads vi and en as they are', () => {
    expect(readExamLang('vi')).toBe('vi')
    expect(readExamLang('en')).toBe('en')
  })

  it("reads the old bilingual value 'bi' as Vietnamese", () => {
    expect(readExamLang('bi')).toBe('vi')
    expect(readExamLang('bi', 'en')).toBe('vi')
  })

  it('falls back for missing or unknown values', () => {
    expect(readExamLang(undefined)).toBe('vi')
    expect(readExamLang(null)).toBe('vi')
    expect(readExamLang('fr')).toBe('vi')
    expect(readExamLang(undefined, 'en')).toBe('en')
  })

  it('has one name, two choices, and +25% only for English', () => {
    expect(EXAM_LANG_TITLE).toBe('Ngôn ngữ đề thi')
    expect(EXAM_LANG_OPTIONS.map((o) => o.value)).toEqual(['vi', 'en'])
    expect(EXAM_LANG_OPTIONS.map((o) => o.label)).toEqual(['Tiếng Việt', 'Tiếng Anh'])
    expect(showsExtraTime('vi')).toBe(false)
    expect(showsExtraTime('en')).toBe(true)
    expect(examLangHint('vi', 60)).toContain('60 phút')
    expect(examLangHint('en', 75)).toContain('75 phút')
  })

  it('keeps the storage key names of both platforms', () => {
    expect(EXAM_LANG_KEYS).toEqual({ desktop: 'istqb.examLang', phone: 'acct.istqbLang' })
  })
})

describe("phone account prefs: stored 'bi' is read as 'vi' without rewriting", () => {
  const stored = (json: unknown) =>
    applyRows(emptyCache('u'), [
      {
        tbl: PREFS_TABLE,
        row_key: PREFS_KEY,
        data: { json: JSON.stringify(json), updated_at: '2026-12-01T00:00:00.000Z' },
        deleted: false,
        client_updated_at: '2026-12-01T00:00:00.000Z',
      },
    ])

  it('parses the stored value unchanged and the UI reads it as vi', () => {
    const p = accountPrefs(stored({ istqbLang: 'bi', nonNative: true }))
    expect(p.istqbLang).toBe('bi')
    expect(readExamLang(p.istqbLang)).toBe('vi')
    expect(parsePrefs({ istqbLang: 'bi' }).istqbLang).toBe('bi')
  })

  it("saving another field does not rewrite 'bi' in the synced row", () => {
    const cur = accountPrefs(stored({ istqbLang: 'bi', nonNative: true, dailyQuestions: 10 }))
    const [row] = prefsRows(cur, { dailyQuestions: 20 }, new Date('2026-12-10T00:00:00Z'))
    const saved = JSON.parse(String(row!.data.json)) as Record<string, unknown>
    expect(saved.istqbLang).toBe('bi')
    expect(saved.dailyQuestions).toBe(20)
  })

  it('keeps the +25% default unchanged', () => {
    expect(DEFAULT_PREFS.nonNative).toBe(true)
    expect(DEFAULT_PREFS.istqbLang).toBe('vi')
  })

  it('choosing a language writes only vi or en', () => {
    const cur = accountPrefs(stored({ istqbLang: 'bi' }))
    const [row] = prefsRows(cur, { istqbLang: 'en' }, new Date('2026-12-10T00:00:00Z'))
    expect((JSON.parse(String(row!.data.json)) as { istqbLang: string }).istqbLang).toBe('en')
  })
})

// Bài đọc dài (PLAN 2.9): tiến độ đọc, mục đang đọc, nhớ chỗ đọc trên máy (không schema, không đồng bộ),
// luật "Học tiếp" và ô tìm nhanh của trang Bài học ISTQB.
import { describe, expect, it } from 'vitest'
import {
  currentSection,
  lastReading,
  loadReadingPos,
  READING_KEY_PREFIX,
  readingProgress,
  readingScope,
  saveReadingPos,
  sectionNumbers,
  shouldOfferResume,
  type ReadingPos,
} from '../../src/renderer/src/components/learning/reading'
import { lessonReadingKey, matchLesson, pickNextLesson, termsInLesson } from '../../src/modules/istqb/renderer/lesson'
import type { LessonListItem } from '../../src/modules/istqb/shared/views'
import type { GlossaryEntry } from '../../src/modules/istqb/shared/types'

const mem = () => {
  const m = new Map<string, string>()
  return {
    m,
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
  }
}
const pos = (p: Partial<ReadingPos> = {}): ReadingPos => ({
  section: 2,
  title: 'Mục ba',
  pct: 40,
  done: false,
  at: '2026-12-10T00:00:00.000Z',
  ...p,
})

describe('readingProgress', () => {
  it('tính phần bài đã qua đáy khung nhìn, kẹp trong 0–1', () => {
    expect(readingProgress({ scrollTop: 0, viewport: 600, top: 800, height: 2000 })).toBe(0)
    expect(readingProgress({ scrollTop: 1200, viewport: 600, top: 800, height: 2000 })).toBeCloseTo(0.5)
    expect(readingProgress({ scrollTop: 5000, viewport: 600, top: 800, height: 2000 })).toBe(1)
  })
  it('bài rỗng là 0', () => {
    expect(readingProgress({ scrollTop: 0, viewport: 600, top: 0, height: 0 })).toBe(0)
  })
})

describe('currentSection', () => {
  it('mục cuối cùng đã lên tới mép trên; chưa tới mục nào thì -1', () => {
    const tops = [300, 900, 1500]
    expect(currentSection(tops, 0)).toBe(-1)
    expect(currentSection(tops, 250)).toBe(0)
    expect(currentSection(tops, 1000)).toBe(1)
    expect(currentSection(tops, 9000)).toBe(2)
  })
})

describe('nhớ chỗ đọc', () => {
  it('lưu, đọc lại và ghi bài đọc gần nhất theo phạm vi', () => {
    const s = mem()
    saveReadingPos('istqb/lesson/FL-1.1.1', pos(), s)
    expect(s.m.has(`${READING_KEY_PREFIX}istqb/lesson/FL-1.1.1`)).toBe(true)
    expect(loadReadingPos('istqb/lesson/FL-1.1.1', s)).toEqual(pos())
    expect(lastReading('istqb', s)).toEqual({ key: 'istqb/lesson/FL-1.1.1', pos: pos() })
    expect(lastReading('ocp', s)).toBeNull()
    expect(readingScope('istqb/lesson/FL-1.1.1')).toBe('istqb')
  })
  it('giá trị hỏng hay lạ đọc thành null, phần trăm bị kẹp', () => {
    const s = mem()
    s.setItem(`${READING_KEY_PREFIX}a`, '{oops')
    s.setItem(`${READING_KEY_PREFIX}b`, JSON.stringify({ section: -1 }))
    s.setItem(`${READING_KEY_PREFIX}c`, JSON.stringify({ section: 1.7, pct: 140 }))
    expect(loadReadingPos('a', s)).toBeNull()
    expect(loadReadingPos('b', s)).toBeNull()
    expect(loadReadingPos('c', s)).toMatchObject({ section: 1, pct: 100, done: false, title: '' })
  })
  it('mời "Đọc tiếp" khi đã qua mục đầu và chưa đọc xong', () => {
    expect(shouldOfferResume(null)).toBe(false)
    expect(shouldOfferResume(pos({ section: 0 }))).toBe(false)
    expect(shouldOfferResume(pos({ done: true }))).toBe(false)
    expect(shouldOfferResume(pos())).toBe(true)
  })
})

const lesson = (lo: string, band: string | null, chapter = 1): LessonListItem => ({
  lo,
  chapter,
  k: 2,
  loText: '',
  titleVi: `Bài ${lo}`,
  summaryVi: 'Tóm tắt',
  origin: null,
  band,
  answered: band ? 4 : 0,
})

describe('pickNextLesson', () => {
  const list = [lesson('FL-1.1.1', 'strong'), lesson('FL-1.1.2', null), lesson('FL-2.1.1', 'weak', 2)]
  it('bài đọc dở gần nhất đứng đầu', () => {
    const last = { key: lessonReadingKey('FL-1.1.2'), pos: pos() }
    expect(pickNextLesson(list, last)).toMatchObject({ kind: 'continue', lesson: { lo: 'FL-1.1.2' } })
  })
  it('đọc xong hoặc đã nắm thì bỏ qua; sau đó LO cần ôn, rồi bài chưa học', () => {
    expect(pickNextLesson(list, { key: lessonReadingKey('FL-1.1.2'), pos: pos({ done: true }) })).toMatchObject({
      kind: 'review',
      lesson: { lo: 'FL-2.1.1' },
    })
    expect(pickNextLesson(list, { key: lessonReadingKey('FL-1.1.1'), pos: pos() })?.kind).toBe('review')
    expect(pickNextLesson(list.slice(0, 2), null)).toMatchObject({ kind: 'new', lesson: { lo: 'FL-1.1.2' } })
    expect(pickNextLesson([lesson('FL-1.1.1', 'basic')], null)?.kind).toBe('learning')
    expect(pickNextLesson([lesson('FL-1.1.1', 'strong')], null)).toBeNull()
  })
})

describe('matchLesson', () => {
  const l = { lo: 'FL-4.2.1', titleVi: 'Phân vùng tương đương', summaryVi: 'Chia miền dữ liệu' }
  it('tìm theo mã LO, tên, tóm tắt; không phân biệt dấu và hoa thường', () => {
    expect(matchLesson(l, '')).toBe(true)
    expect(matchLesson(l, 'fl-4.2')).toBe(true)
    expect(matchLesson(l, 'phan vung')).toBe(true)
    expect(matchLesson(l, 'MIỀN')).toBe(true)
    expect(matchLesson(l, 'quản lý')).toBe(false)
  })
})

describe('termsInLesson', () => {
  const term = (slug: string, name: string) => ({ slug, name }) as GlossaryEntry
  it('chọn thuật ngữ có tên xuất hiện trong bài', () => {
    const got = termsInLesson([term('a', 'Test basis'), term('b', 'Coverage'), term('c', 'Oracle')], {
      titleVi: '',
      summaryVi: 'Đảm bảo coverage',
      bodyVi: 'Dựa trên test basis',
      trapsVi: [],
      confuseVi: [],
      syllabusRef: '1.1',
      origin: 'bt',
    } as never)
    expect([...got].sort()).toEqual(['a', 'b'])
    expect(termsInLesson([term('a', 'x')], null).size).toBe(0)
  })
})

describe('sectionNumbers', () => {
  it('mục lớn 1, 2…; mục con 2.1, 2.2…; mục con đứng đầu đánh như mục lớn', () => {
    expect(sectionNumbers([1, 1, 2, 2, 1])).toEqual(['1', '2', '2.1', '2.2', '3'])
    expect(sectionNumbers([2, 2, 1])).toEqual(['1', '1.1', '2'])
  })
})

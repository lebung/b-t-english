// Bài đọc dài (PLAN UX 2.9): luật ReadingLayout dùng chung hai nền tảng – tiến độ, mục đang đọc, nhớ chỗ đọc,
// câu tự kiểm tra cố định theo bài, thuật ngữ được nhắc trong bài
import { describe, expect, it } from 'vitest'
import {
  canResume,
  latestResume,
  mentionedTerms,
  parseSpots,
  pickSelfCheck,
  progressText,
  putSpot,
  READING_TEXT,
  readingDocId,
  readingRatio,
  readingStoreKey,
  resumeText,
  sectionAt,
  selfCheckScore,
  SELF_CHECK_MAX,
  studyTimeText,
  type ReadingSpot,
} from '../../src/shared/reading'

const spot = (section: number, ratio: number, at = '2026-12-07T02:00:00.000Z', title?: string): ReadingSpot => ({
  section,
  ratio,
  at,
  title,
})

describe('reading layout rules', () => {
  it('keeps the shared wording of both platforms', () => {
    expect(READING_TEXT.practice).toBe('Luyện phần này')
    expect(READING_TEXT.next).toBe('Bài tiếp theo')
    expect(READING_TEXT.toc).toBe('Mục lục')
    expect(readingStoreKey('u1')).toBe('lq.reading.u1')
    expect(readingStoreKey(null)).toBe('lq.reading.anon')
    expect(readingDocId('istqb-lesson', 'FL-1.1.1')).toBe('istqb-lesson:FL-1.1.1')
  })

  it('measures reading progress; a page shorter than the screen counts as read', () => {
    expect(readingRatio(0, 2000, 800)).toBe(0)
    expect(readingRatio(600, 2000, 800)).toBe(0.5)
    expect(readingRatio(5000, 2000, 800)).toBe(1)
    expect(readingRatio(0, 700, 800)).toBe(1)
    expect(progressText(0.404)).toBe('Đã đọc 40%')
  })

  it('finds the section being read from the heading tops', () => {
    expect(sectionAt([100, 500, 900], 50)).toBe(-1)
    expect(sectionAt([100, 500, 900], 100)).toBe(0)
    expect(sectionAt([100, 500, 900], 700)).toBe(1)
    expect(sectionAt([100, 500, 900], 5000)).toBe(2)
    expect(sectionAt([], 10)).toBe(-1)
  })

  it('offers "Đọc tiếp" only between the intro and the end', () => {
    expect(canResume(null)).toBe(false)
    expect(canResume(spot(0, 0.2))).toBe(false)
    expect(canResume(spot(2, 0.5))).toBe(true)
    expect(canResume(spot(4, 0.97))).toBe(false)
    expect(resumeText(spot(2, 0.5), 'Bẫy thường gặp trong đề')).toBe('Đọc tiếp từ mục 3 · Bẫy thường gặp trong đề')
    expect(resumeText(spot(2, 0.5, undefined, 'Dễ nhầm'))).toBe('Đọc tiếp từ mục 3 · Dễ nhầm')
  })

  it('stores reading spots on the device, drops broken data and keeps the newest ones', () => {
    expect(parseSpots(null)).toEqual({})
    expect(parseSpots('not json')).toEqual({})
    expect(parseSpots('[1]')).toEqual({})
    expect(parseSpots(JSON.stringify({ a: spot(1, 0.3), b: { section: 'x' } }))).toEqual({ a: spot(1, 0.3) })
    let spots = {}
    for (let i = 0; i < 5; i++) spots = putSpot(spots, `d${i}`, spot(1, 0.3, `2026-12-0${i + 1}T00:00:00.000Z`), 3)
    expect(Object.keys(spots).sort()).toEqual(['d2', 'd3', 'd4'])
  })

  it('picks the latest unfinished reading of a scope', () => {
    const spots = {
      'istqb-lesson:FL-1.1.1': spot(2, 0.4, '2026-12-01T00:00:00.000Z'),
      'istqb-lesson:FL-1.1.2': spot(1, 0.3, '2026-12-03T00:00:00.000Z'),
      'istqb-lesson:FL-1.2.1': spot(3, 0.99, '2026-12-05T00:00:00.000Z'),
      'ocp-lesson:x': spot(2, 0.5, '2026-12-06T00:00:00.000Z'),
    }
    expect(latestResume(spots, 'istqb-lesson')).toEqual({ id: 'FL-1.1.2', spot: spots['istqb-lesson:FL-1.1.2'] })
    expect(latestResume({}, 'istqb-lesson')).toBeNull()
  })

  it('picks the same 3 self-check questions for a lesson regardless of load order, at most 5', () => {
    const qs = Array.from({ length: 9 }, (_, i) => ({ id: `q${i}` }))
    const a = pickSelfCheck(qs, 'FL-1.1.1')
    const b = pickSelfCheck([...qs].reverse(), 'FL-1.1.1')
    expect(a).toHaveLength(3)
    expect(a.map((q) => q.id)).toEqual(b.map((q) => q.id))
    expect(pickSelfCheck(qs, 'FL-1.1.1', 50)).toHaveLength(SELF_CHECK_MAX)
    expect(pickSelfCheck(qs.slice(0, 2), 'FL-1.1.1')).toHaveLength(2)
    expect(selfCheckScore(2, 3)).toBe('Đúng 2/3')
  })

  it('finds the glossary terms named in the lesson, whole words only', () => {
    const terms = [{ name: 'test basis' }, { name: 'defect' }, { name: 'test' }, { name: 'QA' }, { name: 'C++ test' }]
    const text = 'Test basis là cơ sở kiểm thử; defects khác với defect. Không có C++ test ở đây? Có: C++ test.'
    expect(mentionedTerms(terms, text).map((t) => t.name)).toEqual(['test basis', 'defect', 'test', 'C++ test'])
    expect(mentionedTerms(terms, 'không nhắc gì')).toEqual([])
  })

  it('writes study time briefly', () => {
    expect(studyTimeText(0)).toBe('')
    expect(studyTimeText(45)).toBe('45 phút')
    expect(studyTimeText(130)).toBe('khoảng 2 giờ')
    expect(studyTimeText(180)).toBe('khoảng 3 giờ')
    expect(studyTimeText(100)).toBe('khoảng 1,5 giờ')
  })
})

// Trang Hôm nay của Lập trình (PLAN UX 5.1): một Việc tiếp theo chọn từ cả Khóa Java và Luyện thi OCP
// (bài OCP dở trước, rồi lộ trình vừa làm gần nhất), lộ trình còn lại là liên kết phụ; lộ trình gần nhất đọc từ
// dữ liệu đã đồng bộ và khóa nhỏ trên máy; hai dòng tiến độ và dòng kỳ thi.
import { describe, expect, it } from 'vitest'
import {
  certProgressText,
  codeNextStep,
  courseProgressText,
  examLine,
  LAST_TRACK_KEY,
  latestTrack,
  parseTrackMark,
  type CodeNextInput,
} from '../../src/shared/codeHome'
import { NEXT_STEP_MAX_LINKS } from '../../src/shared/nextStep'
import { lastCodeTrack, noteTrack, syncedTrackMarks } from '../../web/src/lib/codeTrack'
import type { SyncCache } from '../../web/src/lib/sync'

const exam = { questions: 50, minutes: 120, passPercent: 68 }
const base: CodeNextInput = {
  mock: null,
  practice: null,
  placementDone: true,
  course: { name: 'Nấu món Lasagna' },
  courseStarted: true,
  cert: { kind: 'lesson', title: 'Kiểu dữ liệu' },
  last: null,
  exam,
  practiceSize: 10,
}

describe('codeNextStep', () => {
  it('bài thi thử dở đi trước mọi việc, nút "Làm tiếp", Khóa Java là liên kết phụ', () => {
    const p = codeNextStep({ ...base, mock: { answered: 12, total: 50, minutesLeft: 80 }, last: 'course' })
    expect(p.kind).toBe('resume-mock')
    expect(p.action).toBe('Làm tiếp')
    expect(p.detail).toBe('Đã trả lời 12/50 · còn 80 phút')
    expect(p.links).toEqual([{ kind: 'course', label: 'Khóa Java' }])
  })
  it('lượt luyện dở đi sau thi thử dở', () => {
    const p = codeNextStep({ ...base, practice: { area: 'Tất cả các mảng', checked: 3, total: 10 } })
    expect(p.kind).toBe('resume-practice')
    expect(p.title).toContain('Tất cả các mảng')
    expect(p.detail).toBe('Đã kiểm tra 3/10 câu')
  })
  it('chưa làm gì: Khóa Java trước, OCP là liên kết phụ', () => {
    const p = codeNextStep(base)
    expect(p.kind).toBe('course')
    expect(p.action).toBe('Học tiếp')
    expect(p.links).toEqual([{ kind: 'cert-lesson', label: 'Luyện thi OCP' }])
  })
  it('vừa làm OCP: bước OCP trước, Khóa Java là liên kết phụ', () => {
    const p = codeNextStep({ ...base, last: 'cert', cert: { kind: 'practice', title: 'Luồng', accuracy: 0.5 } })
    expect(p.kind).toBe('cert-practice')
    expect(p.detail).toBe('Mới đúng 50%, dưới mức đạt · 10 câu')
    expect(p.links).toEqual([{ kind: 'course', label: 'Khóa Java' }])
  })
  it('chưa xếp lớp, chưa học bài nào: bài xếp lớp kèm "Học từ bài 1" và lối sang OCP', () => {
    const p = codeNextStep({ ...base, placementDone: false, courseStarted: false })
    expect(p.kind).toBe('placement')
    expect(p.links.map((l) => l.label)).toEqual(['Học từ bài 1', 'Luyện thi OCP'])
    expect(p.links.length).toBeLessThanOrEqual(NEXT_STEP_MAX_LINKS)
  })
  it('xong cả Khóa Java: chỉ còn OCP, không liên kết sang khóa', () => {
    const p = codeNextStep({ ...base, course: null, cert: { kind: 'mock' } })
    expect(p.kind).toBe('cert-mock')
    expect(p.detail).toBe('50 câu · 120 phút · đạt từ 68%')
    expect(p.links).toEqual([])
  })
  it('chưa bắt đầu bài khóa nào thì nút là "Bắt đầu"', () => {
    expect(codeNextStep({ ...base, courseStarted: false }).action).toBe('Bắt đầu')
  })
})

describe('lộ trình vừa làm gần nhất', () => {
  it('lấy dấu vết mới nhất; ISO và mili giây so được với nhau', () => {
    expect(latestTrack([])).toBeNull()
    expect(
      latestTrack([
        { track: 'course', at: '2026-12-01T08:00:00.000Z' },
        { track: 'cert', at: Date.parse('2026-12-02T08:00:00.000Z') },
      ]),
    ).toBe('cert')
    expect(latestTrack([{ track: 'cert', at: 'hỏng' }])).toBeNull()
  })
  it('khóa trên máy: dạng { track, at }, hỏng là null', () => {
    expect(LAST_TRACK_KEY).toBe('lq.code.lastTrack.v1')
    expect(parseTrackMark(JSON.stringify({ track: 'course', at: 5 }))).toEqual({ track: 'course', at: 5 })
    expect(parseTrackMark('{')).toBeNull()
    expect(parseTrackMark(JSON.stringify({ track: 'x', at: 5 }))).toBeNull()
    expect(parseTrackMark(null)).toBeNull()
  })

  const row = (data: Record<string, unknown>, deleted = false) => ({ data, deleted })
  const cache = {
    userId: 'u',
    cursor: 0,
    lastPullAt: null,
    rows: {
      activity_log: {
        a: row({ module: 'code', action: 'code_exercise', created_at: '2026-12-03T08:00:00.000Z' }),
        b: row({ module: 'code', action: 'code_cert', created_at: '2026-12-02T08:00:00.000Z' }),
        c: row({ module: 'istqb', action: 'x', created_at: '2026-12-09T08:00:00.000Z' }),
      },
      lesson_attempts: {
        d: row({ module: 'code-cert', created_at: '2026-12-04T08:00:00.000Z' }),
        e: row({ module: 'code-cert', created_at: '2026-12-08T08:00:00.000Z' }, true),
      },
    },
  } as unknown as SyncCache

  it('đọc từ dữ liệu đã đồng bộ (mọi máy), bỏ dòng đã xóa và chế độ khác', () => {
    expect(syncedTrackMarks(cache)).toEqual(
      expect.arrayContaining([
        { track: 'course', at: '2026-12-03T08:00:00.000Z' },
        { track: 'cert', at: '2026-12-04T08:00:00.000Z' },
      ]),
    )
    expect(syncedTrackMarks(null)).toEqual([])
  })
  it('khóa trên máy mới hơn thì thắng', () => {
    const store = new Map<string, string>()
    const kv = { get: (k: string) => store.get(k) ?? null, set: (k: string, v: string) => void store.set(k, v) }
    expect(lastCodeTrack(cache, kv)).toBe('cert')
    noteTrack(kv, 'course', Date.parse('2026-12-05T08:00:00.000Z'))
    expect(lastCodeTrack(cache, kv)).toBe('course')
  })
})

describe('hai dòng tiến độ và dòng kỳ thi', () => {
  it('Khóa Java', () => {
    expect(courseProgressText({ done: 0, known: 0, total: 25, mastered: 0, concepts: 28 })).toBe('Chưa bắt đầu · 25 bài')
    expect(courseProgressText({ done: 2, known: 1, total: 25, mastered: 4, concepts: 28 })).toBe(
      '3/25 bài · 4/28 khái niệm',
    )
  })
  it('Luyện thi OCP', () => {
    expect(certProgressText({ read: 0, lessons: 11, answered: 0, questions: 280 })).toBe(
      'Chưa bắt đầu · 11 bài · 280 câu',
    )
    expect(certProgressText({ read: 2, lessons: 11, answered: 50, questions: 280 })).toBe(
      'Đã học 2/11 bài · 50/280 câu đã làm',
    )
  })
  it('kỳ thi một dòng', () => {
    expect(examLine({ code: '1Z0-830', ...exam })).toBe('Oracle 1Z0-830 · 50 câu · 120 phút · đạt từ 68%')
  })
})

// Trang chủ IELTS máy tính (PLAN 5.5): Việc tiếp theo (Làm tiếp / Bắt đầu / luyện kỹ năng), đọc bài đang làm trên máy
// (ielts.run.…, nháp Writing ielts.draft.… dạng cũ không có giờ lưu), trạng thái đề thi thử, dòng phụ bài luyện.
import { describe, expect, it } from 'vitest'
import type { AttemptCard, IeltsOverview } from '../../src/modules/ielts/contract'
import {
  homePracticeSkill,
  ieltsHomeNext,
  mockName,
  mockStatus,
  nextMockN,
  practiceList,
  practiceMeta,
  resumeOf,
  savedSections,
  sectionPath,
} from '../../src/modules/ielts/renderer/homeNext'

const none = { listening: null, reading: null, writing: null, speaking: null }

const overview = (attempts: AttemptCard[] = []): IeltsOverview => ({
  target: 6.5,
  format: 'academic',
  latest: none,
  estimate: null,
  mocks: [1, 2, 3].map((n) => ({
    n,
    format: 'academic' as const,
    listening: `Listening Test ${n}`,
    reading: `Academic Reading Test ${n}`,
    task1: `t1_${n}`,
    task2: `t2_${n}`,
    speaking: `Topic ${n}`,
    lastOverall: null,
  })),
  results: [],
  attempts,
  practice: {
    listening: [
      { id: 'lt_10', title: 'Listening Test 10' },
      { id: 'lt_2', title: 'Listening Test 2' },
      { id: 'lt_1', title: 'Listening Test 1' },
    ],
    reading: [
      { id: 'rt_1', title: 'Academic Reading Test 1', format: 'academic' },
      { id: 'rg_1', title: 'General Training Test 1', format: 'general' },
    ],
    writing: [
      { id: 'w1', task: 'ac1', title: 'Chart' },
      { id: 'w2', task: 'task2', title: 'Essay' },
    ],
    speaking: [{ id: 'sp1', title: 'Festivals' }],
  },
  aiAvailable: true,
  credit: '',
})

const attempt = (p: Partial<AttemptCard>): AttemptCard => ({
  id: 1,
  skill: 'listening',
  testId: 'lt_1',
  title: 'Listening Test 1',
  band: 5,
  raw: 20,
  outOf: 40,
  mockId: null,
  createdAt: '2026-12-01T08:00:00.000Z',
  ...p,
})

describe('savedSections', () => {
  it('đọc bài lưu có việc đã làm, bỏ bài trống và giá trị hỏng', () => {
    const list = savedSections([
      [
        'ielts.run.reading.rt_1',
        JSON.stringify({ v: 1, mockId: null, elapsed: 10, answers: { '1': 'A' }, savedAt: 5 }),
      ],
      [
        'ielts.run.listening.lt_1',
        JSON.stringify({ v: 1, mockId: 'ma1-abcd1234', elapsed: 5, heard: [1], savedAt: 9 }),
      ],
      ['ielts.run.listening.lt_2', JSON.stringify({ v: 1, mockId: null, elapsed: 20, answers: {}, savedAt: 1 })],
      ['ielts.run.speaking.sp1', '{hỏng'],
      ['ielts.run.foo.x', JSON.stringify({ v: 1, elapsed: 600 })],
    ])
    expect(list).toEqual([
      { skill: 'reading', id: 'rt_1', mockId: null, at: 5 },
      { skill: 'listening', id: 'lt_1', mockId: 'ma1-abcd1234', at: 9 },
    ])
  })
  it('nháp Writing dạng cũ (chỉ { id task: bài viết }) vẫn làm tiếp được như bài luyện lẻ', () => {
    const list = savedSections([['ielts.draft.w1+w2', JSON.stringify({ w1: 'Some text', w2: '' })]])
    expect(list).toEqual([{ skill: 'writing', id: 'w1+w2', mockId: null, at: 0 }])
    expect(savedSections([['ielts.draft.w1+w2', JSON.stringify({ w1: '  ' })]])).toEqual([])
  })
  it('nháp Writing có bài lưu kèm lượt thi thử thì đi theo lượt đó', () => {
    const list = savedSections([
      ['ielts.draft.w1+w2', JSON.stringify({ w1: 'Text' })],
      ['ielts.run.writing.w1+w2', JSON.stringify({ v: 1, mockId: 'ma2-abcd1234', elapsed: 3, savedAt: 7 })],
    ])
    expect(list).toEqual([{ skill: 'writing', id: 'w1+w2', mockId: 'ma2-abcd1234', at: 7 }])
  })
})

describe('sectionPath', () => {
  it('Writing tách task2, đề thi thử thêm mock', () => {
    expect(sectionPath('writing', 'w1+w2', 'ma1-abcd1234')).toBe('/ielts/test/writing/w1?task2=w2&mock=ma1-abcd1234')
    expect(sectionPath('reading', 'rt_1', null)).toBe('/ielts/test/reading/rt_1')
  })
})

describe('resumeOf', () => {
  const noRun = () => null
  const path = (n: number, s: string, id: string) => `/m/${n}/${s}/${id}`
  it('bài lưu mới nhất đi trước lượt thi thử đã xong vài phần', () => {
    const o = overview([attempt({ mockId: 'ma1-abcd1234', createdAt: '2026-12-01T08:00:00.000Z' })])
    const r = resumeOf(
      o,
      [{ skill: 'reading', id: 'rt_1', mockId: null, at: Date.parse('2026-12-02T08:00:00.000Z') }],
      (n) => (n === 1 ? 'ma1-abcd1234' : null),
      path,
    )
    expect(r).toMatchObject({ kind: 'draft', skill: 'reading', title: 'Academic Reading Test 1', mockN: null })
    expect(r?.to).toBe('/ielts/test/reading/rt_1')
  })
  it('lượt thi thử đã xong 1/4 phần: mở thẳng phần kế tiếp', () => {
    const o = overview([attempt({ mockId: 'ma1-abcd1234' })])
    const r = resumeOf(o, [], (n) => (n === 1 ? 'ma1-abcd1234' : null), path)
    expect(r).toMatchObject({ kind: 'mock', mockN: 1, done: 1, next: 'reading', to: '/m/1/reading/ma1-abcd1234' })
  })
  it('bỏ bài lưu của phần đã nộp và bài không còn trong gói đề', () => {
    const o = overview([attempt({ mockId: 'ma1-abcd1234' })])
    const r = resumeOf(
      o,
      [
        { skill: 'listening', id: 'lt_1', mockId: 'ma1-abcd1234', at: 9 },
        { skill: 'reading', id: 'khong-co', mockId: null, at: 9 },
      ],
      noRun,
      path,
    )
    expect(r).toBeNull()
  })
})

describe('ieltsHomeNext', () => {
  const base = { resume: null, hasAttempts: false, latest: none, aiAvailable: true, firstListening: null }
  it('chưa có bài nào: Bắt đầu bằng một bài Nghe, kèm Cách tính band và Đề thi thử đầy đủ', () => {
    const p = ieltsHomeNext({ ...base, firstListening: { title: 'Listening Test 1' } })
    expect(p.kind).toBe('start')
    expect(p.action.vi).toBe('Làm bài Nghe · 30 phút')
    expect(p.detail.vi).toBe('Listening Test 1 · 40 câu · chấm ngay trên máy')
    expect(p.links.map((l) => l.kind)).toEqual(['guide', 'mocks'])
  })
  it('có bài dở: Làm tiếp', () => {
    const p = ieltsHomeNext({
      ...base,
      hasAttempts: true,
      resume: { kind: 'draft', skill: 'reading', title: 'Academic Reading Test 1', mockN: 2, at: 1, to: '/x' },
    })
    expect(p.kind).toBe('resume')
    expect(p.title.vi).toBe('Đề thi thử 2 · phần Đọc đang làm dở')
    expect(p.action.vi).toBe('Làm tiếp')
    const m = ieltsHomeNext({
      ...base,
      resume: { kind: 'mock', mockN: 3, done: 2, next: 'writing', at: 1, to: '/y' },
    })
    expect(m.title.vi).toBe('Đề thi thử 3 · đã xong 2/4 phần')
    expect(m.action.vi).toBe('Làm tiếp phần Viết')
  })
  it('có bài rồi: kỹ năng chưa có band, rồi kỹ năng thấp nhất', () => {
    const p = ieltsHomeNext({ ...base, hasAttempts: true, latest: { ...none, listening: 5 } })
    expect(p).toMatchObject({ kind: 'practice', skill: 'reading' })
    expect(p.title.vi).toBe('Làm thử phần Đọc')
    const q = ieltsHomeNext({
      ...base,
      hasAttempts: true,
      latest: { listening: 6, reading: 5.5, writing: 5, speaking: 6 },
    })
    expect(q.title.vi).toBe('Luyện Viết – kỹ năng thấp nhất')
    expect(q.action.vi).toBe('Làm bài Viết · 60 phút')
  })
  it('chưa có khóa AI: chỉ gợi ý Nghe/Đọc (nút chính không bị khóa)', () => {
    expect(homePracticeSkill({ listening: 6, reading: 6, writing: null, speaking: null }, false)).toBe('listening')
    expect(homePracticeSkill({ listening: 6, reading: 5, writing: null, speaking: null }, false)).toBe('reading')
    expect(homePracticeSkill({ listening: 6, reading: 5, writing: null, speaking: null }, true)).toBe('writing')
  })
})

describe('đề thi thử và bài luyện', () => {
  it('tên đề thống nhất', () => {
    expect(mockName(4).vi).toBe('Đề thi thử 4')
  })
  it('trạng thái và đề tiếp theo', () => {
    const list = [
      { n: 1, status: mockStatus({ done: 0, lastOverall: 6 }) },
      { n: 2, status: mockStatus({ done: 2, lastOverall: null }) },
      { n: 3, status: mockStatus({ done: 0, lastOverall: null }) },
    ]
    expect(list.map((x) => x.status.label.vi)).toEqual(['Band 6.0', 'Đang làm 2/4 phần', 'Chưa làm'])
    expect(nextMockN(list)).toBe(2)
    expect(nextMockN(list.filter((x) => x.n !== 2))).toBe(3)
    expect(nextMockN([list[0]!])).toBeNull()
  })
  it('bài luyện sắp theo số trong tên, Đọc theo dạng đề; dòng phụ số câu · thời lượng', () => {
    const o = overview()
    expect(practiceList(o, 'academic', 'listening').map((t) => t.id)).toEqual(['lt_1', 'lt_2', 'lt_10'])
    expect(practiceList(o, 'general', 'reading').map((t) => t.id)).toEqual(['rg_1'])
    expect(practiceMeta('reading').vi).toBe('40 câu · 60 phút')
    expect(practiceMeta('speaking').vi).toBe('Part 1–3 · 11–14 phút')
  })
})

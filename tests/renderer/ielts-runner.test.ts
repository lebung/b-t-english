// IELTS máy tính (PLAN 5.6): bài đang làm lưu trên máy (ielts.run.…) đọc được và bỏ dạng hỏng; khóa cũ (ielts.mock.…,
// ielts.draft.…) giữ tên và dạng giá trị; hướng dẫn giới hạn từ không lặp; "Việc tiếp theo" của trang kết quả.
import { describe, expect, it } from 'vitest'
import { limitHint } from '../../src/modules/ielts/renderer/components/Questions'
import { readWritingDraft } from '../../src/modules/ielts/renderer/components/WritingRunner'
import {
  mockSectionPath,
  newRunId,
  currentRunId,
  readSectionRun,
  sectionRunKey,
} from '../../src/modules/ielts/renderer/lib'
import { ieltsNextStep } from '../../src/modules/ielts/renderer/resultNext'
import type { IeltsOverview, SectionResult } from '../../src/modules/ielts/contract'

describe('readSectionRun', () => {
  it('khóa mới theo kỹ năng và id phần', () => {
    expect(sectionRunKey('listening', 'lt_test_1')).toBe('ielts.run.listening.lt_test_1')
  })
  it('đọc đáp án, cờ đã nghe, Part và đồng hồ', () => {
    const raw = JSON.stringify({
      v: 1,
      mockId: 'ma1-abcd1234',
      elapsed: 125.6,
      answers: { '1': 'okafor', '12': 'B', bad: 'x', '3': 4 },
      heard: [1, 2, 'x', 0],
      page: 2,
      savedAt: 1,
    })
    const r = readSectionRun(raw, 'ma1-abcd1234')
    expect(r?.elapsed).toBe(125)
    expect(r?.answers).toEqual({ '1': 'okafor', '12': 'B' })
    expect(r?.heard).toEqual([1, 2])
    expect(r?.page).toBe(2)
  })
  it('bài của lượt thi thử khác, dạng hỏng hoặc thiếu thì làm từ đầu', () => {
    const raw = JSON.stringify({ v: 1, mockId: 'ma1-abcd1234', elapsed: 10, answers: {} })
    expect(readSectionRun(raw, 'ma1-zzzz9999')).toBeNull()
    expect(readSectionRun(raw, null)).toBeNull()
    expect(readSectionRun(JSON.stringify({ v: 1, mockId: null, elapsed: 5 }), null)?.elapsed).toBe(5)
    expect(readSectionRun('{bad', null)).toBeNull()
    expect(readSectionRun(null, null)).toBeNull()
    expect(readSectionRun(JSON.stringify({ v: 2, mockId: null }), null)).toBeNull()
  })
})

describe('khóa cũ của IELTS máy tính', () => {
  it('bản nháp Writing dạng cũ { id task: bài } vẫn đọc được', () => {
    const old = JSON.stringify({ wp_core_ac1_bar_transport_modes: 'The chart shows', task2_x: 'Some people' })
    expect(readWritingDraft(old)).toEqual({
      wp_core_ac1_bar_transport_modes: 'The chart shows',
      task2_x: 'Some people',
    })
    expect(readWritingDraft('nope')).toEqual({})
    expect(readWritingDraft('[1,2]')).toEqual({})
    expect(readWritingDraft(JSON.stringify({ a: 'x', b: 3 }))).toEqual({ a: 'x' })
  })
  it('id lượt thi thử giữ khóa ielts.mock.<định dạng>.<số đề>', () => {
    const store = new Map<string, string>()
    const g = globalThis as { localStorage?: unknown }
    const prev = g.localStorage
    g.localStorage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
    }
    try {
      const id = newRunId('academic', 3)
      expect(store.get('ielts.mock.academic.3')).toBe(id)
      expect(currentRunId('academic', 3)).toBe(id)
      store.set('ielts.mock.general.2', 'mg2-k2x9q1zt')
      expect(currentRunId('general', 2)).toBe('mg2-k2x9q1zt')
    } finally {
      g.localStorage = prev
    }
  })
})

describe('limitHint', () => {
  const limit = { words: 1, numbers: true }
  it('lời đề đã nói giới hạn thì chỉ có chip, không lặp câu tiếng Anh', () => {
    const h = limitHint(limit, 'Complete the form. Write ONE WORD AND/OR A NUMBER for each answer.', true)
    expect(h.sentence).toBeNull()
    expect(h.chip).toBe('Tối đa 1 từ + số')
  })
  it('lời đề chưa nói thì in câu một lần', () => {
    const h = limitHint({ words: 2, numbers: false }, 'Complete the notes below.', true)
    expect(h.sentence).toBe('Write NO MORE THAN TWO WORDS for each answer.')
    expect(h.chip).toBe('Tối đa 2 từ')
  })
  it('không có giới hạn thì không có gì', () => {
    expect(limitHint(null, 'x', true)).toEqual({ sentence: null, chip: null })
  })
})

const mock = {
  n: 1,
  format: 'academic' as const,
  // main gửi TÊN bài (không phải id) cho Listening/Reading/Speaking
  listening: 'Test 1',
  reading: 'Academic 1',
  task1: 'wp_a',
  task2: 'wp_b',
  speaking: 'Festivals',
  lastOverall: null,
}
const overview = (over: Partial<IeltsOverview> = {}): IeltsOverview => ({
  target: 6.5,
  format: 'academic',
  latest: { listening: null, reading: null, writing: null, speaking: null },
  estimate: null,
  mocks: [mock],
  results: [],
  attempts: [],
  practice: {
    listening: [
      { id: 'lt_test_1', title: 'Test 1' },
      { id: 'lt_test_2', title: 'Test 2' },
    ],
    reading: [{ id: 'rt_academic_1', title: 'Academic 1', format: 'academic' }],
    writing: [],
    speaking: [{ id: 'set_1', title: 'Festivals' }],
  },
  aiAvailable: false,
  credit: '',
  ...over,
})
const result = (over: Partial<SectionResult> = {}): SectionResult => ({
  attemptId: 7,
  skill: 'listening',
  testId: 'lt_test_1',
  title: 'Listening Test 1',
  band: 5.5,
  raw: 20,
  outOf: 40,
  review: [{ n: 1, given: 'a', correct: false, answers: ['b'], explanation: '', evidence: '', where: '' }],
  writing: null,
  speaking: null,
  note: '',
  mockId: null,
  reward: null,
  createdAt: '2026-12-13T09:00:00Z',
  ...over,
})

describe('ieltsNextStep', () => {
  it('trong đề thi thử: phần kế tiếp theo thứ tự, cùng id lượt', () => {
    const n = ieltsNextStep(result({ mockId: 'ma1-abcd1234' }), overview())
    expect(n.kind).toBe('resume')
    expect(n.to).toBe('/ielts/test/reading/rt_academic_1?mock=ma1-abcd1234')
    expect(n.title.vi).toBe('Đề thi thử 1: phần Đọc')
    expect(n.blocked).toBeUndefined()
  })
  it('phần kế tiếp cần AI mà chưa có khóa thì nút khóa kèm lý do', () => {
    const o = overview({
      attempts: [
        {
          id: 6,
          skill: 'listening',
          testId: 'lt_test_1',
          title: '',
          band: 6,
          raw: 1,
          outOf: 40,
          mockId: 'ma1-abcd1234',
          createdAt: '',
        },
      ],
    })
    const n = ieltsNextStep(result({ skill: 'reading', testId: 'rt_academic_1', mockId: 'ma1-abcd1234' }), o)
    expect(n.to).toBe('/ielts/test/writing/wp_a?task2=wp_b&mock=ma1-abcd1234')
    expect(n.blocked?.vi).toContain('khóa AI')
  })
  it('bài luyện lẻ: xem lại câu sai trước', () => {
    const n = ieltsNextStep(result(), overview())
    expect(n.to).toBeNull()
    expect(n.title.vi).toBe('Xem lại 1 câu sai')
  })
  it('không sai câu nào thì luyện kỹ năng chưa làm', () => {
    const n = ieltsNextStep(result({ skill: 'reading', testId: 'rt_academic_1', review: [] }), overview())
    expect(n.to).toBe('/ielts/test/listening/lt_test_1')
  })
  it('đã có đủ band thì chọn kỹ năng thấp nhất', () => {
    const latest = { listening: 6, reading: 5, writing: 7, speaking: 6 }
    const n = ieltsNextStep(result({ review: [] }), overview({ latest }))
    expect(n.to).toBe('/ielts/test/reading/rt_academic_1')
  })
  it('chưa có khóa AI: bài luyện gợi ý Nghe/Đọc, nút chính không bị khóa', () => {
    const latest = { listening: 6, reading: 7, writing: null, speaking: null }
    const at = (aiAvailable: boolean) => ieltsNextStep(result({ review: [] }), overview({ latest, aiAvailable }))
    expect(at(false).to).toBe('/ielts/test/listening/lt_test_1')
    expect(at(false).blocked).toBeUndefined()
    expect(at(true).title.vi).toBe('Làm thử phần Viết')
  })
  it('đường dẫn phần thi của đề thi thử: tra id theo tên bài', () => {
    const p = overview().practice
    expect(mockSectionPath(mock, 'speaking', 'ma1-x1y2z3w4', p)).toBe('/ielts/test/speaking/set_1?mock=ma1-x1y2z3w4')
    expect(mockSectionPath(mock, 'listening', 'ma1-x1y2z3w4', p)).toBe(
      '/ielts/test/listening/lt_test_1?mock=ma1-x1y2z3w4',
    )
    expect(mockSectionPath({ ...mock, listening: 'lt_test_2' }, 'listening', 'ma1-x', p)).toBe(
      '/ielts/test/listening/lt_test_2?mock=ma1-x',
    )
  })
})

// Màn làm bài và trang kết quả IELTS trên điện thoại (PLAN UX 5.6): nháp bài đang làm từ bản trước (lq.ielts.draft.…)
// vẫn đọc nguyên và không có cờ "đã nghe" thì coi như chưa nghe Part nào; cờ "đã nghe" lưu cùng nháp nên đổi Part hay
// mở lại vẫn giữ luật chỉ nghe một lần; lời trình phát, nhãn giới hạn từ, số câu đúng theo phần, Việc tiếp theo.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  ieltsResultNext,
  limitChip,
  playerAction,
  playerConfirm,
  playerStatus,
  practiceSkill,
  reviewByPart,
} from '../../src/shared/ieltsExam'
import { NEXT_STEP_MAX_LINKS } from '../../src/shared/nextStep'
import { clearDraft, draftId, heardParts, loadDraft, saveDraft } from '../../web/src/lib/en-produce/ielts-local'

const store = new Map<string, string>()
beforeEach(() => {
  store.clear()
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  })
})
afterEach(() => vi.unstubAllGlobals())

describe('nháp IELTS làm dở', () => {
  const id = draftId('listening', 'lt_test_1', 'ma1-k2x9q1zt')
  it('khóa và dạng giá trị của bản trước đọc nguyên; thiếu cờ đã nghe là chưa nghe Part nào', () => {
    // Đúng dạng saveDraft của bản 1.6.x ghi
    const old = { answers: { '1': 'okafor', '12': 'B' }, elapsed: 754 }
    store.set('lq.ielts.draft.u1.listening:lt_test_1:ma1-k2x9q1zt', JSON.stringify(old))
    const d = loadDraft('u1', id)
    expect(d).toEqual(old)
    expect(heardParts(d)).toEqual([])
  })
  it('bản nháp Writing và Speaking cũ vẫn đọc nguyên', () => {
    const w = { texts: { wp_a: 'The chart shows…' }, elapsed: 300 }
    store.set('lq.ielts.draft.u1.writing:wp_a:solo', JSON.stringify(w))
    expect(loadDraft('u1', draftId('writing', 'wp_a', null))).toEqual(w)
  })
  it('cờ đã nghe lưu cùng nháp và đọc lại được (bỏ giá trị lạ, không trùng)', () => {
    saveDraft('u1', id, { answers: {}, elapsed: 10, heard: [1, 2] })
    expect(heardParts(loadDraft('u1', id))).toEqual([1, 2])
    store.set(`lq.ielts.draft.u1.${id}`, JSON.stringify({ heard: [1, 1, 'x', -2, 3.5, 4] }))
    expect(heardParts(loadDraft('u1', id))).toEqual([1, 4])
    store.set(`lq.ielts.draft.u1.${id}`, JSON.stringify({ heard: 'all' }))
    expect(heardParts(loadDraft('u1', id))).toEqual([])
    clearDraft('u1', id)
    expect(loadDraft('u1', id)).toEqual({})
  })
})

describe('trình phát Listening', () => {
  it('đề thi thử: đã nghe thì khóa, nút dừng là "Dừng hẳn" và phải hỏi lại', () => {
    expect(playerAction({ part: 1, state: 'idle', once: true, heard: false })).toBe('Phát Part 1')
    expect(playerAction({ part: 1, state: 'playing', once: true, heard: true })).toBe('Dừng hẳn')
    expect(playerAction({ part: 1, state: 'idle', once: true, heard: true })).toBe('Đã nghe')
    expect(playerStatus({ part: 2, state: 'idle', line: -1, lines: 40, once: true, heard: true })).toContain(
      'chỉ nghe một lần',
    )
    expect(playerConfirm({ part: 1, once: true }).title).toBe('Dừng hẳn Part 1?')
    expect(playerConfirm({ part: 1, to: 2, once: true }).message).toContain('không nghe lại được')
  })
  it('luyện: dừng là dừng hẳn, nghe lại từ đầu được', () => {
    expect(playerAction({ part: 3, state: 'playing', once: false, heard: true })).toBe('Dừng')
    expect(playerAction({ part: 3, state: 'stopped', once: false, heard: true })).toBe('Nghe lại từ đầu')
    expect(playerStatus({ part: 3, state: 'playing', line: 4, lines: 30, once: false, heard: true })).toBe(
      'Part 3 · đang phát câu 5/30',
    )
    expect(playerConfirm({ part: 1, to: 2, once: false }).message).toContain('nghe lại sau')
  })
})

describe('nhãn và kết quả', () => {
  it('giới hạn từ là chip ngắn', () => {
    expect(limitChip({ words: 1, numbers: true })).toBe('Tối đa 1 từ + 1 số')
    expect(limitChip({ words: 2, numbers: false })).toBe('Tối đa 2 từ')
    expect(limitChip(null)).toBeNull()
  })
  it('số câu đúng theo Part và Bài đọc, đọc từ chỗ trích', () => {
    const r = [
      { where: 'Part 1: “Of course.”', correct: true },
      { where: 'Part 1', correct: false },
      { where: 'Part 2: “x”', correct: true },
      { where: '', correct: true },
    ]
    expect(reviewByPart('listening', r)).toEqual([
      { label: 'Part 1', correct: 1, total: 2 },
      { label: 'Part 2', correct: 1, total: 1 },
    ])
    expect(reviewByPart('reading', [{ where: 'Passage 3, paragraph B', correct: false }])).toEqual([
      { label: 'Bài đọc 3', correct: 0, total: 1 },
    ])
  })
  const latest = { listening: 5, reading: null, writing: null, speaking: null }
  it('thi thử đang dở: phần kế tiếp là việc chính', () => {
    const p = ieltsResultNext({
      skill: 'listening',
      mockN: 2,
      mockDone: ['listening'],
      mockOverall: null,
      wrong: 3,
      latest,
    })
    expect(p.kind).toBe('mock-next')
    expect(p.action).toBe('Làm phần Đọc')
    expect(p.links.length).toBeLessThanOrEqual(NEXT_STEP_MAX_LINKS)
    const done = ieltsResultNext({
      skill: 'speaking',
      mockN: 2,
      mockDone: ['listening', 'reading', 'writing', 'speaking'],
      mockOverall: 6.5,
      wrong: 0,
      latest,
    })
    expect(done.kind).toBe('mock-done')
    expect(done.title).toContain('6.5')
  })
  it('luyện lẻ: có câu sai thì xem lại; không thì luyện kỹ năng chưa làm hay thấp nhất', () => {
    expect(
      ieltsResultNext({ skill: 'listening', mockN: null, mockDone: [], mockOverall: null, wrong: 4, latest }).kind,
    ).toBe('review')
    const p = ieltsResultNext({ skill: 'listening', mockN: null, mockDone: [], mockOverall: null, wrong: 0, latest })
    expect(p.kind).toBe('practice')
    expect(p.action).toBe('Chọn đề Đọc')
    const all = { listening: 7, reading: 5.5, writing: 6, speaking: 6 }
    expect(practiceSkill({ skill: 'writing', latest: all })).toBe('reading')
  })
})

// Trang chủ IELTS (PLAN UX 5.5; p-en-b-04, d-en-productive-14): Việc tiếp theo (Làm tiếp / Bắt đầu / luyện kỹ năng),
// tìm bài dở trong nháp trên máy (nháp từ bản trước không có savedAt vẫn đọc được), trạng thái đề thi thử, sắp tên đề.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  byTitle,
  draftHasWork,
  homePracticeSkill,
  ieltsHomeNext,
  latestResume,
  mockStatus,
  nextMockN,
  parseDraftId,
  practiceMeta,
} from '../../src/shared/ieltsHome'
import { NEXT_STEP_MAX_LINKS } from '../../src/shared/nextStep'
import { draftId, listDrafts, loadDraft, saveDraft } from '../../web/src/lib/en-produce/ielts-local'

const store = new Map<string, string>()
beforeEach(() => {
  store.clear()
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
    key: (i: number) => [...store.keys()][i] ?? null,
    get length() {
      return store.size
    },
  })
})
afterEach(() => vi.unstubAllGlobals())

const none = { listening: null, reading: null, writing: null, speaking: null }

describe('nháp IELTS trên máy', () => {
  it('saveDraft ghi thêm savedAt; nháp cũ không có savedAt vẫn đọc nguyên', () => {
    const id = draftId('reading', 'rt_academic_1', null)
    saveDraft('u1', id, { answers: { '1': 'TRUE' }, elapsed: 90 }, 1234)
    expect(loadDraft('u1', id)).toEqual({ answers: { '1': 'TRUE' }, elapsed: 90, savedAt: 1234 })
    const old = { texts: { wp_a: 'The chart…' }, elapsed: 300 }
    store.set('lq.ielts.draft.u1.writing:wp_a+wp_b:solo', JSON.stringify(old))
    expect(loadDraft('u1', 'writing:wp_a+wp_b:solo')).toEqual(old)
  })
  it('listDrafts chỉ lấy nháp của tài khoản này, bỏ nháp hỏng', () => {
    store.set('lq.ielts.draft.u1.listening:lt_02:solo', JSON.stringify({ answers: { '3': 'x' } }))
    store.set('lq.ielts.draft.u2.listening:lt_03:solo', JSON.stringify({ answers: { '3': 'x' } }))
    store.set('lq.ielts.draft.u1.reading:rt_x:solo', '{hỏng')
    store.set('lq.ielts.format.u1', 'general')
    expect(listDrafts('u1').map((d) => d.id)).toEqual(['listening:lt_02:solo'])
  })
  it('parseDraftId tách kỹ năng, id đề (Writing có dấu +) và lượt thi thử', () => {
    expect(parseDraftId('writing:wp_a+wp_b:ma2-k2x9q1zt')).toEqual({
      skill: 'writing',
      testId: 'wp_a+wp_b',
      mock: 'ma2-k2x9q1zt',
    })
    expect(parseDraftId('speaking:set_1:solo')).toEqual({ skill: 'speaking', testId: 'set_1', mock: null })
    expect(parseDraftId('cooking:x:solo')).toBeNull()
    expect(parseDraftId('reading:solo')).toBeNull()
  })
  it('nháp chỉ mở ra rồi thoát ngay không tính là bài dở', () => {
    expect(draftHasWork({ answers: {}, elapsed: 12 })).toBe(false)
    expect(draftHasWork({ answers: { '1': ' ' }, elapsed: 5 })).toBe(false)
    expect(draftHasWork({ answers: { '1': 'B' } })).toBe(true)
    expect(draftHasWork({ texts: { a: 'Hi' } })).toBe(true)
    expect(draftHasWork({ heard: [1] })).toBe(true)
    expect(draftHasWork({ spoken: [{}] })).toBe(true)
    expect(draftHasWork({ elapsed: 75 })).toBe(true)
  })
})

describe('Việc tiếp theo của trang chủ IELTS', () => {
  const first = { title: 'Listening Test 1', questions: 40 }
  it('chưa có bài nào: Bắt đầu bằng một bài Nghe 30 phút, một nút chính', () => {
    const p = ieltsHomeNext({ resume: null, hasAttempts: false, latest: none, firstListening: first })
    expect(p.kind).toBe('start')
    expect(p.action).toBe('Làm bài Nghe · 30 phút')
    expect(p.detail).toContain('Listening Test 1 · 40 câu')
    expect(p.links.length).toBeLessThanOrEqual(NEXT_STEP_MAX_LINKS)
  })
  it('có bài dở: Làm tiếp đi trước mọi việc khác', () => {
    const d = ieltsHomeNext({
      resume: { kind: 'draft', skill: 'reading', title: 'Academic Reading Test 2', mockN: null, at: 5 },
      hasAttempts: false,
      latest: none,
      firstListening: first,
    })
    expect(d).toMatchObject({ kind: 'resume', action: 'Làm tiếp', title: 'Academic Reading Test 2 đang làm dở' })
    const m = ieltsHomeNext({
      resume: { kind: 'mock', mockN: 3, done: 2, next: 'writing', at: 9 },
      hasAttempts: true,
      latest: none,
      firstListening: first,
    })
    expect(m).toMatchObject({ kind: 'resume', title: 'Đề thi thử 3 · đã xong 2/4 phần', action: 'Làm tiếp phần Viết' })
  })
  it('bài dở mới nhất thắng; nháp cũ (savedAt 0) vẫn được chọn khi chỉ có nó', () => {
    const old = { kind: 'draft' as const, skill: 'listening' as const, title: 'L', mockN: null, at: 0 }
    const mock = { kind: 'mock' as const, mockN: 1, done: 1, next: 'reading' as const, at: 100 }
    expect(latestResume([old])).toBe(old)
    expect(latestResume([old, mock])).toBe(mock)
    expect(latestResume([])).toBeNull()
  })
  it('đã có bài: kỹ năng chưa làm trước, rồi kỹ năng thấp nhất', () => {
    const latest = { listening: 6, reading: null, writing: 5.5, speaking: null }
    const p = ieltsHomeNext({ resume: null, hasAttempts: true, latest, firstListening: first })
    expect(p).toMatchObject({ kind: 'practice', action: 'Làm bài Đọc · 60 phút' })
    expect(homePracticeSkill(latest)).toBe('reading')
    const all = { listening: 6, reading: 6.5, writing: 5.5, speaking: 6 }
    expect(homePracticeSkill(all)).toBe('writing')
    expect(ieltsHomeNext({ resume: null, hasAttempts: true, latest: all, firstListening: first }).title).toBe(
      'Luyện Viết – kỹ năng thấp nhất',
    )
  })
})

describe('đề thi thử và bài luyện', () => {
  it('trạng thái đề: Chưa làm / Đang làm x/4 phần / Band; đề tiếp theo là đề dở rồi đề chưa làm', () => {
    const a = { n: 1, status: mockStatus({ done: 0, lastOverall: 6 }) }
    const b = { n: 2, status: mockStatus({ done: 2, lastOverall: null }) }
    const c = { n: 3, status: mockStatus({ done: 0, lastOverall: null }) }
    expect(a.status.label).toBe('Band 6.0')
    expect(b.status.label).toBe('Đang làm 2/4 phần')
    expect(c.status.label).toBe('Chưa làm')
    expect(nextMockN([a, b, c])).toBe(2)
    expect(nextMockN([a, c])).toBe(3)
    expect(nextMockN([a])).toBeNull()
  })
  it('dòng phụ bài luyện và thứ tự theo số trong tên', () => {
    expect(practiceMeta('listening', 40)).toBe('40 câu · 30 phút')
    expect(practiceMeta('speaking', null)).toBe('Part 1–3 · 11–14 phút')
    const titles = [
      'Academic Reading Test 1',
      'Academic Reading Test: Business and Health 1',
      'Academic Reading Test 10',
      'Academic Reading Test 2',
    ].map((title) => ({ title }))
    expect([...titles].sort(byTitle).map((t) => t.title)).toEqual([
      'Academic Reading Test 1',
      'Academic Reading Test 2',
      'Academic Reading Test 10',
      'Academic Reading Test: Business and Health 1',
    ])
  })
})

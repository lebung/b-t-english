// Lượt làm bài OCP đang dở (PLAN 5.2, mục 7): bài thi thử lưu ở bản trước (`lq.code.certMock.v1`, chưa có
// `pausedAt`) vẫn đọc được và làm tiếp được; lượt luyện mới (`lq.code.certPractice.v1`) đọc/ghi đúng.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  loadMockRun,
  loadPracticeRun,
  MOCK_RUN_KEY,
  mockAnswered,
  mockSecondsLeft,
  PRACTICE_RUN_KEY,
  previousMock,
  resumeMockRun,
  saveMockRun,
  savePracticeRun,
} from '../../src/modules/code/renderer/certRuns'

// localStorage tối giản cho môi trường node
class MemoryStorage {
  private m = new Map<string, string>()
  getItem(k: string) {
    return this.m.has(k) ? this.m.get(k)! : null
  }
  setItem(k: string, v: string) {
    this.m.set(k, String(v))
  }
  removeItem(k: string) {
    this.m.delete(k)
  }
  clear() {
    this.m.clear()
  }
}

const q = (id: string, choose = 1) => ({
  id,
  area: 'values' as const,
  objective: 'o',
  difficulty: 1 as const,
  question: 'Q',
  code: null,
  options: ['a', 'b', 'c', 'd'],
  choose,
})

beforeEach(() => {
  vi.stubGlobal('localStorage', new MemoryStorage())
})
afterEach(() => {
  vi.unstubAllGlobals()
})

describe('thi thử OCP đang dở', () => {
  it('đọc dạng giá trị của bản trước (không có pausedAt) đúng như đã lưu', () => {
    const started = Date.now() - 10 * 60_000
    // Đúng chuỗi JSON bản trước ghi: mock, answers, flags, i, started
    const old = {
      mock: { mockId: 'm1', minutes: 120, questions: [q('a'), q('b', 2), q('c')] },
      answers: { a: [1], b: [0] },
      flags: ['b'],
      i: 1,
      started,
    }
    localStorage.setItem(MOCK_RUN_KEY, JSON.stringify(old))
    const r = loadMockRun()
    expect(r).toEqual(old)
    expect(mockAnswered(r!)).toBe(1)
    expect(mockSecondsLeft(r!, started + 10 * 60_000)).toBe(110 * 60)
    // Làm tiếp bài không tạm dừng: giữ nguyên mốc bắt đầu (đồng hồ chạy như bản trước)
    expect(resumeMockRun(r!)).toBe(r)
  })

  it('giá trị hỏng hay thiếu thì coi như không có bài dở', () => {
    localStorage.setItem(MOCK_RUN_KEY, '{oops')
    expect(loadMockRun()).toBeNull()
    localStorage.setItem(MOCK_RUN_KEY, JSON.stringify({ mock: { mockId: 'x', questions: [] }, started: 1 }))
    expect(loadMockRun()).toBeNull()
    localStorage.setItem(MOCK_RUN_KEY, JSON.stringify({ mock: { mockId: 'x', minutes: 1, questions: [q('a')] } }))
    expect(loadMockRun()).toBeNull()
  })

  it('chỉ số câu ngoài khoảng được kéo về câu hợp lệ', () => {
    const v = {
      mock: { mockId: 'm', minutes: 1, questions: [q('a'), q('b')] },
      answers: {},
      flags: [],
      i: 9,
      started: 1,
    }
    localStorage.setItem(MOCK_RUN_KEY, JSON.stringify(v))
    expect(loadMockRun()?.i).toBe(1)
  })

  it('"Lưu và thoát" dừng đồng hồ: làm tiếp dời mốc bắt đầu đúng khoảng đã dừng', () => {
    const t0 = 1_000_000
    const run = {
      mock: { mockId: 'm', minutes: 120, questions: [q('a')] },
      answers: {},
      flags: [],
      i: 0,
      started: t0,
      pausedAt: t0 + 5 * 60_000,
    }
    saveMockRun(run)
    const r = loadMockRun()!
    expect(r.pausedAt).toBe(t0 + 5 * 60_000)
    // Đang dừng: thời gian còn lại tính tới lúc dừng, không phụ thuộc bây giờ
    expect(mockSecondsLeft(r, t0 + 60 * 60_000)).toBe(115 * 60)
    const resumed = resumeMockRun(r, t0 + 60 * 60_000)
    expect(resumed.pausedAt).toBeUndefined()
    expect(resumed.started).toBe(t0 + 55 * 60_000)
    expect(mockSecondsLeft(resumed, t0 + 60 * 60_000)).toBe(115 * 60)
    // Các trường của bản trước giữ nguyên
    expect(Object.keys(resumed).sort()).toEqual(['answers', 'flags', 'i', 'mock', 'started'])
  })

  it('xóa khi nộp hay bỏ bài', () => {
    saveMockRun({ mock: { mockId: 'm', minutes: 1, questions: [q('a')] }, answers: {}, flags: [], i: 0, started: 1 })
    saveMockRun(null)
    expect(localStorage.getItem(MOCK_RUN_KEY)).toBeNull()
  })
})

describe('lượt luyện OCP đang dở', () => {
  const run = {
    area: 'values' as const,
    questions: [q('a'), q('b')],
    given: { a: [1] },
    checked: {
      a: { id: 'a', correct: true, given: [1], answers: [1], explanation: 'e', aiAvailable: false },
    },
    i: 1,
  }

  it('lưu rồi đọc lại đúng mảng', () => {
    savePracticeRun(run)
    expect(loadPracticeRun('values')).toEqual(run)
    expect(loadPracticeRun()).toEqual(run)
    // Mảng khác: bắt đầu lượt mới
    expect(loadPracticeRun('streams')).toBeNull()
  })

  it('lượt đã kiểm tra hết câu không được làm tiếp', () => {
    savePracticeRun({
      ...run,
      checked: {
        ...run.checked,
        b: { id: 'b', correct: false, given: [0], answers: [2], explanation: 'e', aiAvailable: false },
      },
    })
    expect(loadPracticeRun('values')).toBeNull()
  })

  it('giá trị hỏng thì bỏ qua', () => {
    localStorage.setItem(PRACTICE_RUN_KEY, '"x"')
    expect(loadPracticeRun()).toBeNull()
  })
})

describe('so với lần thi thử trước', () => {
  it('lấy lần nộp ngay trước lần đang xem', () => {
    const m = (attemptId: number, createdAt: string, correct: number) => ({
      attemptId,
      createdAt,
      correct,
      total: 50,
      percent: correct * 2,
      passed: false,
      seconds: 1,
    })
    const mocks = [m(3, '2026-12-10T10:00:00Z', 30), m(1, '2026-12-01T10:00:00Z', 20), m(2, '2026-12-05T10:00:00Z', 25)]
    expect(previousMock(mocks, { attemptId: 3, createdAt: '2026-12-10T10:00:00Z' })?.attemptId).toBe(2)
    expect(previousMock(mocks, { attemptId: 1, createdAt: '2026-12-01T10:00:00Z' })).toBeUndefined()
  })
})

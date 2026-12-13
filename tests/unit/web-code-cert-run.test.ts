// Bài OCP làm dở trên điện thoại (PLAN UX 5.2): bài thi thử lưu từ bản trước (lq.cert.run.<user>) vẫn đọc nguyên,
// lượt luyện mới (lq.cert.practice.<user>) đọc được cả bản thiếu trường; điểm và câu nhận xét của trang kết quả.
import { describe, expect, it } from 'vitest'
import { BANK, mockSummary, parseMockRun, parsePracticeRun, passNeed } from '../../web/src/lib/cert'

describe('bài thi thử OCP làm dở', () => {
  it('đọc nguyên dạng giá trị của bản trước (khóa và dạng không đổi)', () => {
    // Đúng dạng saveMock của bản 1.6.x ghi
    const old = {
      mockId: 'm-1',
      ids: [BANK.questions[0]!.id, BANK.questions[1]!.id],
      answers: { [BANK.questions[0]!.id]: [1] },
      marked: [BANK.questions[1]!.id],
      startedAt: '2026-12-01T08:00:00.000Z',
      durationSec: 754,
    }
    expect(parseMockRun(JSON.stringify(old))).toEqual(old)
  })
  it('rỗng, hỏng hoặc không có câu là null', () => {
    expect(parseMockRun(null)).toBeNull()
    expect(parseMockRun('{')).toBeNull()
    expect(parseMockRun(JSON.stringify({ ids: [] }))).toBeNull()
  })
})

describe('lượt luyện OCP làm dở', () => {
  const ids = BANK.questions.slice(0, 3).map((q) => q.id)
  it('đọc đủ trường và giữ nguyên', () => {
    const run = {
      id: 'p-1',
      area: BANK.questions[0]!.area,
      ids,
      answers: { [ids[0]!]: [0] },
      results: { [ids[0]!]: true },
      marked: [ids[2]!],
      xp: 2,
      index: 1,
      durationSec: 90,
      startedAt: '2026-12-07T02:00:00.000Z',
    }
    expect(parsePracticeRun(JSON.stringify(run))).toEqual(run)
  })
  it('thiếu trường thì lấy mặc định; vị trí câu nằm trong bài; mảng lạ là tất cả', () => {
    const r = parsePracticeRun(JSON.stringify({ ids, index: 99, area: 'khong-co', finishedAt: 'x' }))!
    expect(r.index).toBe(2)
    expect(r.area).toBe('')
    expect(r.answers).toEqual({})
    expect(r.results).toEqual({})
    expect(r.marked).toEqual([])
    expect(r.finishedAt).toBe('x')
  })
  it('rỗng hoặc hỏng là null', () => {
    expect(parsePracticeRun(null)).toBeNull()
    expect(parsePracticeRun('[]')).toBeNull()
    expect(parsePracticeRun(JSON.stringify({ ids: [] }))).toBeNull()
    expect(parsePracticeRun('not json')).toBeNull()
  })
})

describe('trang kết quả thi thử OCP', () => {
  it('ngưỡng đạt là 34/50 (68%)', () => {
    expect(passNeed(50)).toBe(34)
  })
  it('câu nhận xét cùng giọng với ISTQB', () => {
    expect(mockSummary(30, 50, false)).toBe('Còn thiếu 4 câu để đạt (cần 34/50).')
    expect(mockSummary(34, 50, true)).toBe('Vừa chạm ngưỡng đạt (34/50).')
    expect(mockSummary(40, 50, true)).toBe('Vượt ngưỡng đạt (34/50) 6 câu.')
  })
})

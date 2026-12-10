// Trang chủ ISTQB máy tính (PLAN 2.3): hàng trạng thái, dòng "Yếu nhất", gợi ý "Nên làm tiếp" thành nút
import { describe, expect, it } from 'vitest'
import type { ReadinessResult } from '../../src/modules/istqb/shared/analysis'
import {
  answeredToday,
  daysLeftText,
  examDateShort,
  readinessSuggestions,
  weakestChapter,
} from '../../src/modules/istqb/renderer/homeStatus'

const base: ReadinessResult = {
  level: 'borderline',
  confidence: 'moderate',
  evidence: [],
  risks: [],
  criticalLos: [],
  standardAttempts: 2,
  coverage: { answered: 30, total: 66 },
  actions: [],
}

describe('hàng trạng thái', () => {
  it('ngày thi ngắn khi trong 300 ngày, đủ năm khi xa hoặc đã qua', () => {
    expect(examDateShort('2027-01-15', 38)).toBe('15/01')
    expect(examDateShort('2028-01-15', 400)).toBe('15/01/2028')
    expect(examDateShort('2026-01-15', -5)).toBe('15/01/2026')
    expect(examDateShort('sai', 3)).toBe('')
  })

  it('chữ số ngày còn lại', () => {
    expect(daysLeftText(null)).toBeNull()
    expect(daysLeftText(38)).toBe('còn 38 ngày')
    expect(daysLeftText(1)).toBe('ngày mai')
    expect(daysLeftText(0)).toBe('hôm nay')
    expect(daysLeftText(-2)).toBe('đã qua')
  })

  it('đếm câu đã trả lời của các bài nộp hôm nay, không tính bỏ trống và bài chưa nộp', () => {
    const now = new Date(2026, 11, 10, 20, 0)
    const today = new Date(2026, 11, 10, 9, 0).toISOString()
    const yesterday = new Date(2026, 11, 9, 9, 0).toISOString()
    expect(
      answeredToday(
        [
          { submittedAt: today, correct: 4, wrong: 2 },
          { submittedAt: today, correct: 1, wrong: 0 },
          { submittedAt: yesterday, correct: 9, wrong: 9 },
          { submittedAt: null, correct: 3, wrong: 3 },
        ],
        now,
      ),
    ).toBe(7)
  })
})

describe('weakestChapter', () => {
  it('chương có tỉ lệ thấp nhất trong các chương có dữ liệu; bằng nhau lấy số nhỏ hơn', () => {
    const chapters = [
      { n: 1, stat: { pct: 80, correct: 8, answered: 10 } },
      { n: 2, stat: null },
      { n: 4, stat: { pct: 45, correct: 9, answered: 20 } },
      { n: 3, stat: { pct: 45, correct: 5, answered: 11 } },
    ]
    expect(weakestChapter(chapters)?.n).toBe(3)
  })
  it('chưa có dữ liệu thì null', () => {
    expect(weakestChapter([{ n: 1, stat: null }])).toBeNull()
  })
})

describe('readinessSuggestions', () => {
  it('chưa có đề chuẩn thì không gợi ý (thẻ Việc tiếp theo đã là đề chuẩn đầu tiên)', () => {
    expect(
      readinessSuggestions({
        ...base,
        confidence: 'insufficient',
        standardAttempts: 0,
        actions: ['Làm một đề thi thử chuẩn 40 câu trong đúng thời gian để có số liệu đầu tiên.'],
      }),
    ).toEqual([])
  })

  it('mỗi câu của readinessOf thành một nút có hành động; trùng hành động thì gộp; tối đa 3', () => {
    const r: ReadinessResult = {
      ...base,
      criticalLos: ['FL-4.2.1', 'FL-1.1.1'],
      actions: [
        'Học lại bài của FL-4.2.1, FL-1.1.1 rồi làm bài chẩn đoán chỉ gồm câu chưa gặp.',
        'Luyện các LO K3 của chương 4 (kỹ thuật thiết kế test) bằng bài luyện thích ứng.',
        'Làm bài luyện thích ứng để phủ các LO chưa có câu trả lời.',
        'Kiểm chứng bằng câu mới: dùng bài chẩn đoán thay vì làm lại đề cũ.',
        'Làm thêm 1 đề chuẩn 40 câu để đánh giá ổn định hơn.',
      ],
    }
    const s = readinessSuggestions(r)
    expect(s.map((x) => x.label)).toEqual(['Học lại FL-4.2.1', 'Luyện thích ứng K3', 'Làm bài chẩn đoán'])
    expect(s[0]!.action).toEqual({ type: 'lesson', lo: 'FL-4.2.1' })
    expect(s[0]!.why).toContain('Học lại bài của')
    expect(readinessSuggestions(r, 10).map((x) => x.action.type)).toEqual([
      'lesson',
      'adaptive',
      'diagnostic',
      'standard',
    ])
  })

  it('các câu về đề chuẩn và câu "Giữ nhịp" thành nút đề chuẩn; câu lạ bị bỏ qua', () => {
    expect(
      readinessSuggestions({
        ...base,
        actions: ['Làm đề chuẩn có bấm giờ và tập bỏ qua câu khó, quay lại sau.', 'Một câu mới chưa biết.'],
      }).map((x) => [x.label, x.action.type]),
    ).toEqual([['Làm đề chuẩn có bấm giờ', 'standard']])
    expect(
      readinessSuggestions({
        ...base,
        actions: ['Giữ nhịp: mỗi tuần một đề chuẩn và kiểm tra lại các LO cũ bằng câu mới.'],
      })[0]!.action,
    ).toEqual({ type: 'standard' })
  })
})

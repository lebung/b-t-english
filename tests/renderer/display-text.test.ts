// Dịch lúc hiển thị chuỗi do code sinh ra (PLAN 3.1): nguồn giữ nguyên, chỉ chữ trên màn đổi theo bảng 4.7
import { describe, expect, it } from 'vitest'
import { buildDailyPlan } from '@core/roadmap'
import { formatInterval } from '@core/srs'
import { displayPlanTitle, formatIntervalLabel, formatIntervalVi } from '@/lib/displayText'

describe('displayPlanTitle', () => {
  it('dịch tiêu đề ôn thẻ do roadmap sinh, theo tên "thẻ cần ôn" / "cards due"', () => {
    expect(displayPlanTitle('Review 12 due words', 'vi')).toBe('Ôn 12 thẻ cần ôn')
    expect(displayPlanTitle('Review 12 due words', 'en')).toBe('Review 12 cards due')
    expect(displayPlanTitle('Collect 10 new words', 'vi')).toBe('Thu thập 10 từ mới')
  })

  it('giữ nguyên tên bài học (nội dung) và chuỗi gần giống', () => {
    expect(displayPlanTitle('Articles: a, an, the', 'vi')).toBe('Articles: a, an, the')
    expect(displayPlanTitle('VOA: Lesson 3', 'vi')).toBe('VOA: Lesson 3')
    expect(displayPlanTitle('Review 12 due words today', 'vi')).toBe('Review 12 due words today')
  })

  it('nguồn trong src/core/roadmap.ts không đổi (khóa chọn đường dẫn và đánh dấu xong)', () => {
    const plan = buildDailyPlan({
      dateKey: '2026-12-07',
      dailyMinutes: 30,
      focusSkills: [],
      levels: {},
      library: [],
      completedRefs: new Set(),
      dueCards: 12,
    })
    expect(plan[0]?.title).toBe('Review 12 due words')
    expect(displayPlanTitle(plan[0]!.title, 'vi')).toBe('Ôn 12 thẻ cần ôn')
  })
})

describe('formatIntervalVi / formatIntervalLabel', () => {
  it('đổi mã khoảng ôn sang chữ đầy đủ', () => {
    expect(formatIntervalVi('1m')).toBe('1 phút')
    expect(formatIntervalVi('10m')).toBe('10 phút')
    expect(formatIntervalVi('3h')).toBe('3 giờ')
    expect(formatIntervalVi('8d')).toBe('8 ngày')
    expect(formatIntervalVi('4mo')).toBe('4 tháng')
    expect(formatIntervalVi('1.2y')).toBe('1,2 năm')
    expect(formatIntervalLabel('1m', 'en')).toBe('1 min')
    expect(formatIntervalLabel('6m', 'en')).toBe('6 min')
    expect(formatIntervalLabel('1d', 'en')).toBe('1 day')
    expect(formatIntervalLabel('8d', 'en')).toBe('8 days')
  })

  it('đọc được mọi đầu ra của formatInterval; chuỗi lạ giữ nguyên', () => {
    for (const ms of [30_000, 6 * 60_000, 5 * 3_600_000, 8 * 86_400_000, 120 * 86_400_000, 500 * 86_400_000]) {
      const code = formatInterval(ms)
      expect(formatIntervalVi(code)).not.toBe(code)
    }
    expect(formatInterval(60_000)).toBe('1m')
    expect(formatIntervalVi('sắp tới')).toBe('sắp tới')
    expect(formatIntervalVi('')).toBe('')
  })
})

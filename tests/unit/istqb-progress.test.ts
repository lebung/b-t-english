// Lời và luật dùng chung của các trang tiến độ ISTQB (PLAN UX 2.7)
import { describe, expect, it } from 'vitest'
import {
  ANALYSIS_SECTIONS,
  ANALYSIS_TABS,
  firstTabWithData,
  HISTORY_DELTA_TITLE,
  NO_DATA,
  pctOrNoData,
  ratioOrNoData,
  readAnalysisTab,
  splitUnattempted,
  unattemptedToggleText,
} from '@shared/istqbProgress'

describe('Phân tích: ba tab', () => {
  it('đúng thứ tự và tên theo PLAN', () => {
    expect(ANALYSIS_TABS.map((t) => t.label)).toEqual(['Tổng quan', 'Theo chương/LO', 'Lỗ hổng'])
  })
  it('đọc tab từ địa chỉ; giá trị lạ hoặc thiếu là Tổng quan', () => {
    expect(readAnalysisTab('chapters')).toBe('chapters')
    expect(readAnalysisTab('gaps')).toBe('gaps')
    expect(readAnalysisTab(null)).toBe('overview')
    expect(readAnalysisTab('lo')).toBe('overview')
  })
  it('mỗi tab có mục lục, id không trùng', () => {
    const ids = Object.values(ANALYSIS_SECTIONS).flatMap((s) => s.map((x) => x.id))
    expect(new Set(ids).size).toBe(ids.length)
    for (const t of ANALYSIS_TABS) expect(ANALYSIS_SECTIONS[t.value].length).toBeGreaterThan(1)
  })
})

describe('ô trống', () => {
  it('ghi "Chưa có dữ liệu" thay gạch ngang', () => {
    expect(NO_DATA).toBe('Chưa có dữ liệu')
    expect(pctOrNoData(null)).toBe(NO_DATA)
    expect(pctOrNoData(undefined)).toBe(NO_DATA)
    expect(pctOrNoData(0)).toBe('0%')
    expect(pctOrNoData(65)).toBe('65%')
    expect(ratioOrNoData(0, 0)).toBe(NO_DATA)
    expect(ratioOrNoData(0, 3)).toBe('0/3')
  })
})

describe('bảng LO ẩn LO chưa làm', () => {
  const rows = [{ answered: 2 }, { answered: 0 }, { answered: 5 }, { answered: 0 }]
  it('mặc định chỉ hiện LO đã làm, đếm LO bị ẩn', () => {
    const r = splitUnattempted(rows, false)
    expect(r.shown).toHaveLength(2)
    expect(r.hiddenCount).toBe(2)
    expect(unattemptedToggleText(r.hiddenCount, false)).toBe('Hiện 2 LO chưa làm')
  })
  it('bật thì hiện đủ, giữ thứ tự', () => {
    const r = splitUnattempted(rows, true)
    expect(r.shown).toEqual(rows)
    expect(unattemptedToggleText(r.hiddenCount, true)).toBe('Ẩn LO chưa làm')
  })
})

describe('Lịch sử và Ngân hàng', () => {
  it('tiêu đề cột thay đổi', () => {
    expect(HISTORY_DELTA_TITLE).toBe('Thay đổi so với lần trước')
  })
  it('Ngân hàng mở tab đầu tiên có câu', () => {
    const order = ['needs_review', 'flagged', 'approved', 'rejected'] as const
    expect(firstTabWithData(order, { needs_review: 0, flagged: 0, approved: 678, rejected: 2 })).toBe('approved')
    expect(firstTabWithData(order, { needs_review: 3, approved: 678 })).toBe('needs_review')
    expect(firstTabWithData(order, {})).toBe('needs_review')
  })
})

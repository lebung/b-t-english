// Trang chủ ISTQB (PLAN UX 2.3): lời hàng trạng thái, dòng "Yếu nhất…" và "Nên làm tiếp" thành nút, chung hai nền tảng
import { describe, expect, it } from 'vitest'
import {
  examDateItem,
  readinessAction,
  shortDate,
  todayItem,
  weakestChapter,
  weakestText,
} from '../../src/shared/istqbHome'

describe('hàng trạng thái', () => {
  it('ngày thi ngắn gọn, cảnh báo khi còn ≤ 7 ngày', () => {
    expect(shortDate('2027-01-15')).toBe('15/01')
    expect(examDateItem('2027-01-15', 38)).toEqual({ text: 'Thi 15/01 · còn 38 ngày', soon: false })
    expect(examDateItem('2027-01-15', 7)).toEqual({ text: 'Thi 15/01 · còn 7 ngày', soon: true })
    expect(examDateItem('2027-01-15', 1).text).toBe('Thi ngày mai (15/01)')
    expect(examDateItem('2027-01-15', 0).text).toBe('Thi hôm nay')
    expect(examDateItem('2026-01-15', -3)).toEqual({ text: 'Ngày thi đã qua', soon: false })
    expect(examDateItem(null, null)).toEqual({ text: 'Chưa đặt ngày thi', soon: false })
  })
  it('số câu hôm nay', () => {
    expect(todayItem(6, 10)).toBe('Hôm nay 6/10 câu')
  })
})

describe('dòng Yếu nhất', () => {
  it('chương thấp nhất trong các chương đã có câu; hòa thì chương làm nhiều câu hơn', () => {
    const chapters = [
      { key: '1', pct: 80, answered: 10 },
      { key: '4', pct: 45, answered: 20 },
      { key: '3', pct: 45, answered: 8 },
      { key: '5', pct: 0, answered: 0 },
    ]
    expect(weakestChapter(chapters)).toEqual({ n: 4, pct: 45 })
    expect(weakestChapter(chapters, 25)).toBeNull()
    expect(weakestChapter([])).toBeNull()
    expect(weakestText('Chương 4', 45)).toBe('Yếu nhất: Chương 4 · 45%')
  })
})

describe('Nên làm tiếp thành nút', () => {
  it('nhận ra loại việc từ lời của mức sẵn sàng', () => {
    const crit = ['FL-3.1.2', 'FL-3.1.3']
    expect(
      readinessAction('Học lại bài của FL-3.1.2, FL-3.1.3 rồi làm bài chẩn đoán chỉ gồm câu chưa gặp.', crit),
    ).toMatchObject({ kind: 'lesson', lo: 'FL-3.1.2' })
    expect(readinessAction('Kiểm chứng bằng câu mới: dùng bài chẩn đoán thay vì làm lại đề cũ.', crit)).toEqual({
      kind: 'diagnose',
      text: 'Kiểm chứng bằng câu mới: dùng bài chẩn đoán thay vì làm lại đề cũ.',
      los: crit,
    })
    expect(
      readinessAction('Luyện các LO K3 của chương 4 (kỹ thuật thiết kế test) bằng bài luyện thích ứng.').kind,
    ).toBe('adaptive')
    expect(readinessAction('Làm bài luyện thích ứng để phủ các LO chưa có câu trả lời.').kind).toBe('adaptive')
    expect(readinessAction('Làm đề chuẩn có bấm giờ và tập bỏ qua câu khó, quay lại sau.').kind).toBe('standard')
    expect(readinessAction('Làm thêm 2 đề chuẩn 40 câu để đánh giá ổn định hơn.').kind).toBe('standard')
    expect(readinessAction('Làm một đề thi thử chuẩn 40 câu trong đúng thời gian để có số liệu đầu tiên.').kind).toBe(
      'standard',
    )
    expect(readinessAction('Giữ nhịp: mỗi tuần một đề chuẩn và kiểm tra lại các LO cũ bằng câu mới.').kind).toBe(
      'standard',
    )
    expect(readinessAction('Câu lạ').kind).toBe('adaptive')
  })
})

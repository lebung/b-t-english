// Thẻ kế hoạch 12 tuần: ước tính cả chặng tách khỏi tiêu đề (duyệt GĐ4, d-en-home-04)
import { describe, expect, it } from 'vitest'
import { splitPlanHeadline } from '../../src/shared/planHeadline'

describe('splitPlanHeadline', () => {
  it('tách câu tóm tắt theo quy tắc thành tiêu đề 12 tuần và dòng ước tính', () => {
    const h = splitPlanHeadline('From A2 to B2: 143 weeks at 20 min/day')
    expect(h.title).toBe('Kế hoạch 12 tuần · A2 → B2')
    expect(h.estimate).toBe('Ước tính tới B2: khoảng 143 tuần với 20 phút/ngày')
    expect(h.title).not.toMatch(/143/)
  })
  it('giữ dấu cá nhân hóa và có bản tiếng Anh', () => {
    expect(splitPlanHeadline('From A1 to B1: 60 weeks at 30 min/day (personalised)').estimate).toMatch(
      /\(cá nhân hóa\)$/,
    )
    expect(splitPlanHeadline('From A1 to B1: 60 weeks at 30 min/day', 12, 'en').title).toBe('12-week plan · A1 → B1')
  })
  it('câu AI soạn không theo mẫu thì để người gọi tự hiển thị', () => {
    expect(splitPlanHeadline('Build confidence for job interviews')).toEqual({ title: null, estimate: null })
  })
})

// Trang Từ vựng (PLAN UX 4.7, p-en-a-08): có thẻ cần ôn thì nút chính là ôn; không có thì "Học từ mới",
// ôn thành dòng yên "Không có thẻ cần ôn · lần ôn kế sau …"; kho trống thì cũng "Học từ mới"
import { describe, expect, it } from 'vitest'
import { nextReviewIn, vocabNextStep } from '../../src/shared/vocabHome'
import { NEXT_STEP_MAX_LINKS } from '../../src/shared/nextStep'

describe('vocabNextStep', () => {
  it('có thẻ cần ôn: nút chính là ôn, có thời lượng ước tính', () => {
    const p = vocabNextStep({ dueNow: 20, total: 60, reviewsToday: 0, nextDueInMs: null })
    expect(p).toMatchObject({ kind: 'review', title: 'Ôn 20 thẻ cần ôn', action: 'Bắt đầu ôn' })
    expect(p.detail).toMatch(/^Khoảng 4 phút/)
    expect(p.links.map((l) => l.kind)).toEqual(['learn'])
  })

  it('không có thẻ cần ôn: nút chính là "Học từ mới", ghi lần ôn kế', () => {
    const p = vocabNextStep({ dueNow: 0, total: 60, reviewsToday: 12, nextDueInMs: 3 * 3_600_000 })
    expect(p).toMatchObject({ kind: 'learn', title: 'Không có thẻ cần ôn', action: 'Học từ mới' })
    expect(p.detail).toBe('Lần ôn kế sau 3 giờ · hôm nay đã ôn 12 lượt · học thêm vài từ mới')
    expect(p.links.map((l) => l.kind)).toEqual(['practice'])
  })

  it('kho trống: "Học từ mới", liên kết phụ tự thêm từ', () => {
    const p = vocabNextStep({ dueNow: 0, total: 0, reviewsToday: 0, nextDueInMs: null })
    expect(p).toMatchObject({ kind: 'learn', title: 'Kho từ còn trống', action: 'Học từ mới' })
    expect(p.links).toEqual([{ kind: 'add', label: 'Tự thêm một từ' }])
  })

  it('giao diện tiếng Anh, tối đa hai liên kết phụ', () => {
    for (const dueNow of [0, 1, 30])
      for (const total of [0, 40]) {
        const p = vocabNextStep({ dueNow, total, reviewsToday: 0, nextDueInMs: 60_000 }, 'en')
        expect(p.links.length).toBeLessThanOrEqual(NEXT_STEP_MAX_LINKS)
        expect(p.title + p.detail + p.action).not.toMatch(/[ăâđêôơư]/i)
      }
    expect(vocabNextStep({ dueNow: 1, total: 1, reviewsToday: 0, nextDueInMs: null }, 'en').title).toBe(
      'Review 1 card due',
    )
  })
})

describe('nextReviewIn', () => {
  it('phút, giờ, ngày', () => {
    expect(nextReviewIn(30_000)).toBe('sau 1 phút')
    expect(nextReviewIn(45 * 60_000)).toBe('sau 45 phút')
    expect(nextReviewIn(5 * 3_600_000)).toBe('sau 5 giờ')
    expect(nextReviewIn(8 * 86_400_000)).toBe('sau 8 ngày')
    expect(nextReviewIn(86_400_000, 'en')).toBe('in 1 day')
  })
})

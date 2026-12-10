// Xưởng viết (PLAN UX 4.9): dải đếm khi viết và dòng trình độ phụ của trang kết quả, chung hai nền tảng
import { describe, expect, it } from 'vitest'
import {
  formatClock,
  rewriteLabel,
  showsIeltsBand,
  writingCountParts,
  writingLevelLine,
} from '../../src/shared/writingStudio'

const base = { words: 0, minWords: 30, maxWords: 500, remainingSec: null, elapsedSec: 0, save: 'idle' as const }

describe('writingCountParts', () => {
  it('chưa viết: không nhắc, màu trung tính, "Tự lưu nháp"', () => {
    const p = writingCountParts(base)
    expect(p.line).toBe('0/30–500 từ · 0:00 · Tự lưu nháp')
    expect(p.wordsTone).toBe('normal')
    expect(p.hint).toBeNull()
  })

  it('thiếu từ: cảnh báo và nhắc số từ còn thiếu; đang lưu', () => {
    const p = writingCountParts({ ...base, words: 12, elapsedSec: 75, save: 'saving' })
    expect(p.line).toBe('12/30–500 từ · 1:15 · Đang lưu…')
    expect(p.wordsTone).toBe('warning')
    expect(p.hint).toBe('Viết thêm ít nhất 18 từ.')
    expect(p.mark).toBeCloseTo(30 / 500)
  })

  it('đủ từ, bấm giờ: "còn mm:ss", gần hết giờ thì cảnh báo, hết giờ thì báo đỏ', () => {
    const ok = writingCountParts({ ...base, words: 120, remainingSec: 1500, save: 'saved' })
    expect(ok.line).toBe('120/30–500 từ · còn 25:00 · Đã lưu')
    expect(ok.wordsTone).toBe('success')
    expect(ok.timeTone).toBe('normal')
    expect(writingCountParts({ ...base, words: 40, remainingSec: 200 }).timeTone).toBe('warning')
    const up = writingCountParts({ ...base, words: 40, remainingSec: 0 })
    expect(up.time).toBe('Hết giờ')
    expect(up.timeTone).toBe('danger')
  })

  it('vượt trần thì nhắc viết gọn', () => {
    const p = writingCountParts({ ...base, words: 520 })
    expect(p.wordsTone).toBe('warning')
    expect(p.hint).toBe('Vượt giới hạn số từ – hãy viết gọn hơn.')
    expect(p.progress).toBe(1)
  })

  it('IELTS (không có trần): "x/150 từ", thanh đo tới mức tối thiểu', () => {
    const p = writingCountParts({ ...base, words: 75, minWords: 150, maxWords: null, remainingSec: 1199 })
    expect(p.words).toBe('75/150 từ')
    expect(p.time).toBe('còn 19:59')
    expect(p.progress).toBeCloseTo(0.5)
  })

  it('tiếng Anh', () => {
    expect(writingCountParts({ ...base, words: 29, save: 'saved' }, 'en').line).toBe('29/30–500 words · 0:00 · Saved')
    expect(writingCountParts({ ...base, words: 29 }, 'en').hint).toBe('Write at least 1 more word.')
  })
})

describe('trang kết quả', () => {
  it('một thang chính: CEFR là dòng phụ; band chỉ với đề IELTS', () => {
    expect(writingLevelLine('A2', 4.5, 'sentence')).toBe('Tương đương: A2')
    expect(writingLevelLine('B1', 5.5, 'essay')).toBe('Tương đương: B1 · IELTS ≈ 5.5')
    expect(writingLevelLine('B1', null, 'essay')).toBe('Tương đương: B1')
    expect(writingLevelLine(null, null, 'free')).toBeNull()
    expect(writingLevelLine('B2', 6, 'essay', 'en')).toBe('Equivalent: B2 · IELTS ≈ 6.0')
    expect(showsIeltsBand('email')).toBe(false)
  })

  it('nút cuối: có đề thì "Viết lại đề này", viết tự do thì "Viết bài mới"', () => {
    expect(rewriteLabel(true)).toBe('Viết lại đề này')
    expect(rewriteLabel(false)).toBe('Viết bài mới')
  })

  it('formatClock', () => {
    expect(formatClock(0)).toBe('0:00')
    expect(formatClock(605.9)).toBe('10:05')
    expect(formatClock(-3)).toBe('0:00')
  })
})

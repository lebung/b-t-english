// Khối "Việc tiếp theo" (PLAN UX 2.2): luật ISTQB chung hai nền tảng, lời và giới hạn một nút chính
import { describe, expect, it } from 'vitest'
import {
  countdownText,
  istqbNextStep,
  NEXT_STEP_MAX_LINKS,
  paceHint,
  resumeDetail,
  type IstqbNextInput,
} from '../../src/shared/nextStep'

const base: IstqbNextInput = {
  run: null,
  standardAttempts: 3,
  weakLo: null,
  exam: { questions: 40, minutes: 60, passPercent: 65 },
  practiceSize: 20,
  loSize: 10,
}
const weak = { lo: 'FL-4.2.1', title: 'Phân vùng tương đương', correct: 1, answered: 4 }

describe('istqbNextStep – thứ tự ưu tiên', () => {
  it('bài dở luôn đứng đầu: "Làm tiếp" kèm tiến độ và thời gian còn lại', () => {
    const p = istqbNextStep({
      ...base,
      standardAttempts: 0,
      weakLo: weak,
      run: { title: 'Luyện thích ứng', answered: 4, total: 20, remainingSec: 52 * 60 - 10 },
    })
    expect(p.kind).toBe('resume')
    expect(p.action).toBe('Làm tiếp')
    expect(p.title).toBe('Luyện thích ứng')
    expect(p.detail).toBe('Đã làm 4/20 · còn 52 phút')
    expect(p.links).toEqual([])
  })

  it('chưa có đề chuẩn: đề chuẩn đầu tiên (60 phút), không phải bài chẩn đoán', () => {
    const p = istqbNextStep({ ...base, standardAttempts: 0, weakLo: weak })
    expect(p.kind).toBe('first-standard')
    expect(p.action).toBe('Làm đề chuẩn (60 phút)')
    expect(p.detail).toContain('65%')
    expect(p.links.map((l) => l.kind)).toEqual(['adaptive'])
  })

  it('có LO yếu: luyện LO yếu nhất, tên tiếng Việt trước, mã và tỷ lệ đúng ở dòng phụ', () => {
    const p = istqbNextStep({ ...base, weakLo: weak })
    expect(p.kind).toBe('weak-lo')
    expect(p.title).toBe('Luyện LO yếu nhất: Phân vùng tương đương')
    expect(p.detail).toBe('FL-4.2.1 · đang đúng 1/4 · 10 câu, khoảng 10 phút')
  })

  it('còn lại: luyện thích ứng hôm nay, liên kết phụ là đề chuẩn', () => {
    const p = istqbNextStep(base)
    expect(p.kind).toBe('adaptive')
    expect(p.title).toBe('Luyện thích ứng hôm nay')
    expect(p.detail).toContain('20 câu')
    expect(p.links).toEqual([{ kind: 'standard', label: 'Làm đề chuẩn 40 câu' }])
  })

  it('mọi việc: một nút chính, tối đa hai liên kết phụ, lời không rỗng', () => {
    const inputs: IstqbNextInput[] = [
      { ...base, run: { title: 'Đề chuẩn', answered: 0, total: 40, remainingSec: 3600 } },
      { ...base, standardAttempts: 0 },
      { ...base, weakLo: weak },
      base,
    ]
    for (const i of inputs) {
      const p = istqbNextStep(i)
      expect(p.links.length).toBeLessThanOrEqual(NEXT_STEP_MAX_LINKS)
      for (const s of [p.title, p.detail, p.action]) expect(s.trim()).not.toBe('')
    }
  })
})

describe('resumeDetail', () => {
  it('bài luyện xem đáp án ngay không có giới hạn giờ', () => {
    expect(resumeDetail({ title: 'Luyện thích ứng', answered: 2, total: 5, remainingSec: null })).toBe('Đã làm 2/5')
  })
  it('còn dưới một phút vẫn ghi 1 phút, quá giờ không ra số âm', () => {
    expect(resumeDetail({ title: 'x', answered: 1, total: 2, remainingSec: 5 })).toBe('Đã làm 1/2 · còn 1 phút')
    expect(resumeDetail({ title: 'x', answered: 1, total: 2, remainingSec: -30 })).toBe('Đã làm 1/2 · còn 1 phút')
  })
})

describe('countdownText, paceHint', () => {
  it('giữ lời cũ (chuyển từ Goal.tsx sang src/shared)', () => {
    expect(countdownText(30)).toBe('Còn 30 ngày tới ngày thi')
    expect(paceHint(30, 'istqb')).toMatch(/^Còn nhiều thời gian/)
    expect(paceHint(12, 'istqb')).toBe('Hai tuần cuối: xen kẽ đề chuẩn 40 câu và luyện LO yếu.')
    expect(paceHint(-2, 'istqb')).toBeNull()
  })
})

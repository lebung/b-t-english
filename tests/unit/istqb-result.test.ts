// Trang kết quả ISTQB dùng chung hai nền tảng (PLAN UX 2.6): nhãn Đạt/Chưa đạt chỉ cho đề chuẩn và đề mẫu,
// câu nhận xét, dòng tóm tắt chữ trơn (bảng → "[bảng]"), ngôn ngữ xem lại theo bài làm
import { describe, expect, it } from 'vitest'
import { attemptExamLang } from '../../src/shared/istqbExamLang'
import {
  isGradedMode,
  outcomeOf,
  plainText,
  RESULT_TEXT,
  resultSummary,
  unseenLeftText,
} from '../../src/shared/istqbResult'

const attempt = (mode: string, score: number, passed: boolean) => ({
  mode,
  score,
  maxScore: 40,
  passed,
  config: { passScore: 26 },
})

describe('outcomeOf', () => {
  it('đề chuẩn và đề mẫu có Đạt / Chưa đạt', () => {
    expect(outcomeOf({ mode: 'standard', passed: true })).toMatchObject({ graded: true, label: 'Đạt', tone: 'success' })
    expect(outcomeOf({ mode: 'sample', passed: false })).toMatchObject({ label: 'Chưa đạt', tone: 'danger' })
  })
  it('bài luyện không dán nhãn, sắc thái trung tính', () => {
    for (const mode of ['adaptive', 'diagnostic']) {
      expect(isGradedMode(mode)).toBe(false)
      expect(outcomeOf({ mode, passed: false })).toEqual({ graded: false, passed: false, label: null, tone: 'info' })
    }
  })
})

describe('resultSummary', () => {
  it('đề chuẩn: vượt, chạm hay còn thiếu bao nhiêu câu', () => {
    expect(resultSummary(attempt('standard', 30, true), 3)).toBe('Vượt ngưỡng đạt (26/40) 4 câu.')
    expect(resultSummary(attempt('standard', 26, true), 3)).toBe('Vừa chạm ngưỡng đạt (26/40).')
    expect(resultSummary(attempt('standard', 20, false), 3)).toBe('Còn thiếu 6 câu để đạt (cần 26/40).')
  })
  it('bài luyện: số câu đúng và số LO cần ôn, không nói đạt hay trượt', () => {
    const s = resultSummary({ ...attempt('adaptive', 3, false), maxScore: 10, config: { passScore: 7 } }, 4)
    expect(s).toBe('Đúng 3/10 · 4 LO cần ôn.')
    expect(s).not.toMatch(/đạt/i)
  })
})

describe('plainText', () => {
  it('bảng Markdown thành "[bảng]", giữ chữ trước và sau', () => {
    const md = 'Using this decision table:\n| | R1 | R2 |\n|---|---|---|\n| C1 | T | F |\nWhich test?'
    expect(plainText(md)).toBe('Using this decision table: [bảng] Which test?')
  })
  it('bảng không có | ở hai mép', () => {
    expect(plainText('Xem bảng:\nA | B\n--- | ---\n1 | 2\nChọn một')).toBe('Xem bảng: [bảng] Chọn một')
  })
  it('bỏ tiêu đề, gạch đầu dòng, đậm/nghiêng, mã, liên kết', () => {
    expect(plainText('## Đề\n- **một** _hai_ `ba`\n- [bốn](http://x)\n---')).toBe('Đề một hai ba bốn')
  })
  it('giữ nguyên câu chữ trơn và dấu gạch nối trong chữ', () => {
    expect(plainText('Một tester phát hiện mã giảm giá SALE10 – không áp dụng.')).toBe(
      'Một tester phát hiện mã giảm giá SALE10 – không áp dụng.',
    )
    expect(plainText('snake_case_name và 2*3*4')).toBe('snake_case_name và 2*3*4')
  })
})

describe('attemptExamLang', () => {
  it('bài có config.examLang = vi là tiếng Việt dù lựa chọn hiện tại là tiếng Anh', () => {
    expect(attemptExamLang({ config: { examLang: 'vi' } }, 'en')).toBe('vi')
  })
  it('bài còn giữ ngôn ngữ phiên thì đọc nó; bi của bản cũ đọc như vi', () => {
    expect(attemptExamLang({ config: {}, lang: 'en' }, 'vi')).toBe('en')
    expect(attemptExamLang({ config: {}, lang: 'bi' }, 'en')).toBe('vi')
  })
  it('bài cũ không ghi ngôn ngữ thì theo lựa chọn hiện tại', () => {
    expect(attemptExamLang({ config: {} }, 'en')).toBe('en')
    expect(attemptExamLang({ config: {} })).toBe('vi')
  })
})

describe('lời', () => {
  it('hai việc cần mạng và lời khi thiếu câu mới', () => {
    expect(RESULT_TEXT.reviewWrong(9)).toBe('Xem lại 9 câu sai')
    expect(RESULT_TEXT.report).toBe('Báo cáo đánh giá')
    expect(RESULT_TEXT.explainAi).toBe('Giải thích bằng AI')
    expect(unseenLeftText(2)).toBe('Còn 2 câu mới; cần mạng để tạo thêm')
  })
})

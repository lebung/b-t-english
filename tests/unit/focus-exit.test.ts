// Lời hộp thoại Thoát của chế độ tập trung (PLAN UX 2.1): chung hai nền tảng, đủ hai ngôn ngữ
import { describe, expect, it } from 'vitest'
import { FOCUS_EXIT, focusExitText } from '../../src/shared/focusExit'

describe('focusExitText', () => {
  it('dùng đúng lời PLAN 2.1 cho tiếng Việt', () => {
    const t = focusExitText('vi')
    expect(t.message).toBe('Bài đã được lưu. Bạn muốn làm gì?')
    expect([t.continue, t.saveExit, t.discard]).toEqual(['Tiếp tục làm bài', 'Lưu và thoát', 'Hủy bài này'])
    expect(t.discardConfirm).toBe('Xóa bài làm')
  })

  it('mọi lời có cả hai ngôn ngữ, không rỗng', () => {
    for (const lang of ['vi', 'en'] as const) {
      const t = focusExitText(lang)
      expect(Object.keys(t).sort()).toEqual(Object.keys(FOCUS_EXIT).sort())
      for (const v of Object.values(t)) expect(v.trim()).not.toBe('')
    }
  })
})

// Gia sư AI (PLAN UX 4.10): bảng biểu tượng kiểu gia sư "một biểu tượng – một nghĩa" và nhãn "Lỗi của tôi (n)"
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { TUTOR_RESERVED_ICONS, TUTOR_STYLE_ICON, mistakesLabel } from '../../src/shared/tutorRoom'
import { TUTOR_STYLES } from '../../src/shared/types'

describe('TUTOR_STYLE_ICON', () => {
  it('mỗi kiểu gia sư một biểu tượng riêng, không trùng nhau', () => {
    const icons = TUTOR_STYLES.map((s) => TUTOR_STYLE_ICON[s])
    expect(new Set(icons).size).toBe(TUTOR_STYLES.length)
  })
  it('không dùng trái tim (Yêu thích), mũ tốt nghiệp (IELTS) hay AudioLines (Lộ trình phát âm)', () => {
    for (const s of TUTOR_STYLES) expect(TUTOR_RESERVED_ICONS).not.toContain(TUTOR_STYLE_ICON[s])
    expect(TUTOR_STYLE_ICON.friendly).toBe('Smile')
    expect(TUTOR_STYLE_ICON.ielts).toBe('ClipboardCheck')
  })
})

describe('mistakesLabel', () => {
  it('có nhãn chữ, kèm số khi đã có lỗi', () => {
    expect(mistakesLabel(0)).toBe('Lỗi của tôi')
    expect(mistakesLabel(3)).toBe('Lỗi của tôi (3)')
    expect(mistakesLabel(2, 'en')).toBe('My mistakes (2)')
  })
})

describe('lời báo lỗi gia sư trên điện thoại', () => {
  it('viết bằng lời thường: không lộ lệnh triển khai hay tên khóa máy chủ', () => {
    const src = readFileSync(path.resolve(__dirname, '../../web/src/i18n.ts'), 'utf8')
    const lines = src.split('\n').filter((l) => /'tutor\.(notDeployed|noAi|failed|offline)'/.test(l))
    expect(lines.length).toBe(8)
    for (const l of lines) expect(l).not.toMatch(/supabase|GEMINI|secret|function "/i)
  })
})

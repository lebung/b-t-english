// Trình soạn Java: bản dữ liệu cũ hơn không được ghi đè chữ vừa gõ
import { describe, expect, it } from 'vitest'
import { editorEcho } from '../../src/modules/code/renderer/lib/editorEcho'

describe('editorEcho', () => {
  it('không ghi đè khi bản truyền xuống chậm hơn tay gõ', () => {
    const e = editorEcho('')
    e.typed('a')
    e.typed('ab')
    e.typed('abc')
    expect(e.shouldApply('', 'abc')).toBe(false)
    expect(e.shouldApply('a', 'abc')).toBe(false)
    expect(e.shouldApply('abc', 'abc')).toBe(false)
  })

  it('ghi nội dung mới từ ngoài: làm lại từ đầu, kể cả khi còn chữ chưa dội lại', () => {
    const e = editorEcho('goc')
    e.typed('goc1')
    expect(e.shouldApply('goc1', 'goc1')).toBe(false)
    expect(e.shouldApply('goc', 'goc1')).toBe(true)
    e.typed('goc2')
    e.typed('goc23')
    expect(e.shouldApply('goc2', 'goc23')).toBe(false)
    expect(e.shouldApply('file khac', 'goc23')).toBe(true)
  })

  it('bỏ qua các bản React gộp lại, vẫn nhận lần làm lại sau đó', () => {
    const e = editorEcho('goc')
    for (const v of ['goc1', 'goc12', 'goc123']) e.typed(v)
    expect(e.shouldApply('goc12', 'goc123')).toBe(false)
    expect(e.shouldApply('goc123', 'goc123')).toBe(false)
    expect(e.shouldApply('goc', 'goc123')).toBe(true)
  })
})

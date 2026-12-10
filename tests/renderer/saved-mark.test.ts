// Gạch chấm dưới từ đã lưu trong trình đọc (PLAN UX 4.6, d-en-receptive-11)
import { describe, expect, it } from 'vitest'
import { FUNCTION_WORDS, hasMarkedWord, markSaved } from '../../src/renderer/src/components/learning/savedMark'

describe('markSaved', () => {
  const saved = new Set(['the', 'and', 'neighbour', 'garden', 'he'])

  it('gạch chân từ có trong kho, bỏ hư từ phổ biến', () => {
    expect(markSaved('neighbour', saved)).toBe(true)
    expect(markSaved('the', saved)).toBe(false)
    expect(markSaved('and', saved)).toBe(false)
    expect(markSaved('he', saved)).toBe(false)
    expect(markSaved('window', saved)).toBe(false)
  })

  it('tắt hoặc không có kho thì không gạch', () => {
    expect(markSaved('neighbour', saved, false)).toBe(false)
    expect(markSaved('neighbour', undefined)).toBe(false)
  })

  it('nhóm hư từ gồm các từ tần suất cao nhất', () => {
    for (const w of ['the', 'be', 'and', 'of', 'a', 'in', 'to', 'you', 'it']) expect(FUNCTION_WORDS.has(w)).toBe(true)
  })

  it('chỉ báo có từ gạch chân khi bài có từ nội dung trong kho', () => {
    expect(hasMarkedWord('The cat and the dog.', saved)).toBe(false)
    expect(hasMarkedWord("My neighbour's garden is big.", saved)).toBe(true)
    expect(hasMarkedWord('Anything', new Set())).toBe(false)
  })
})

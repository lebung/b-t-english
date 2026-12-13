// Tỉ lệ cột đề bài của màn bài tập Java (PLAN 5.3): khóa lq.code.exerciseSplit.v1 chỉ trên máy, giá trị hỏng về 40/60
import { describe, expect, it } from 'vitest'
import { readSplit, SPLIT_DEFAULT, SPLIT_KEY } from '../../src/modules/code/renderer/components/SplitPane'

describe('readSplit', () => {
  it('giữ tên khóa', () => {
    expect(SPLIT_KEY).toBe('lq.code.exerciseSplit.v1')
  })
  it('thiếu hoặc hỏng thì về mặc định 40/60', () => {
    expect(readSplit(null)).toBe(SPLIT_DEFAULT)
    expect(readSplit('')).toBe(SPLIT_DEFAULT)
    expect(readSplit('abc')).toBe(SPLIT_DEFAULT)
    expect(SPLIT_DEFAULT).toBe(0.4)
  })
  it('đọc giá trị đã lưu và kẹp trong 25–65%', () => {
    expect(readSplit('0.500')).toBe(0.5)
    expect(readSplit('0.1')).toBe(0.25)
    expect(readSplit('0.9')).toBe(0.65)
  })
})

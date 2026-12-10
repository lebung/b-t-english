// Thư viện các phòng kỹ năng (PLAN UX 4.5): chọn bài cho ContinueCard, nhãn chủ đề, nhãn Lọc (bản máy tính)
import { describe, expect, it } from 'vitest'
import {
  aboveLevel,
  continueLabel,
  filterLabel,
  pickLibraryItems,
  topicLabel,
} from '../../src/renderer/src/components/learning/libraryPick'
import type { Cefr } from '@shared/content'

interface T {
  id: string
  cefr: Cefr
  inProgress?: boolean
  done?: boolean
}
const entry = (t: T) => ({ cefr: t.cefr, inProgress: !!t.inProgress, done: !!t.done })
const ids = (r: { items: T[] }) => r.items.map((t) => t.id)

describe('pickLibraryItems', () => {
  it('bài dở đứng trước mọi gợi ý, giữ thứ tự truyền vào', () => {
    const items: T[] = [
      { id: 'a', cefr: 'A1' },
      { id: 'b', cefr: 'B2', inProgress: true },
      { id: 'c', cefr: 'A1', inProgress: true },
    ]
    const r = pickLibraryItems(items, 'A1', entry)
    expect(r.mode).toBe('continue')
    expect(ids(r)).toEqual(['b', 'c'])
  })

  it('không có bài dở: bài chưa làm đúng trình độ, rồi cao hơn một bậc, rồi thấp hơn; tối đa 3', () => {
    const items: T[] = [
      { id: 'b1', cefr: 'B1' },
      { id: 'a1', cefr: 'A1' },
      { id: 'a2x', cefr: 'A2', done: true },
      { id: 'a2', cefr: 'A2' },
      { id: 'c1', cefr: 'C1' },
      { id: 'a2b', cefr: 'A2' },
    ]
    const r = pickLibraryItems(items, 'A2', entry)
    expect(r.mode).toBe('suggest')
    expect(ids(r)).toEqual(['a2', 'a2b', 'b1'])
  })

  it('không có gì gần trình độ thì không gợi ý', () => {
    expect(pickLibraryItems([{ id: 'c2', cefr: 'C2' }], 'A1', entry)).toEqual({ mode: 'none', items: [] })
  })
})

describe('nhãn thư viện', () => {
  it('chủ đề có sẵn dịch sang tiếng Việt, chủ đề lạ chỉ viết hoa chữ đầu', () => {
    expect(topicLabel('work and society')).toBe('Công việc và xã hội')
    expect(topicLabel('café')).toBe('Quán cà phê')
    expect(topicLabel('work and society', 'en')).toBe('Work and society')
    expect(topicLabel('IELTS interview', 'en')).toBe('IELTS interview')
    expect(topicLabel('deep sea mining')).toBe('Deep sea mining')
    expect(topicLabel('  ')).toBe('')
  })

  it('Làm tiếp / Gợi ý cho bạn, Lọc (n), Trên trình độ', () => {
    expect(continueLabel('continue', 'A1')).toBe('Làm tiếp')
    expect(continueLabel('suggest', 'B1')).toBe('Gợi ý cho bạn · B1')
    expect(continueLabel('suggest', 'B1', 'en')).toBe('Suggested for you · B1')
    expect(filterLabel(0)).toBe('Lọc')
    expect(filterLabel(2)).toBe('Lọc (2)')
    expect(aboveLevel('B1', 'A2')).toBe(true)
    expect(aboveLevel('A2', 'A2')).toBe(false)
  })
})

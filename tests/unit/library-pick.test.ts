// Thư viện các phòng kỹ năng (PLAN UX 4.5): chọn bài cho ContinueCard, nhãn chủ đề, nhãn nút lọc
import { describe, expect, it } from 'vitest'
import type { Cefr } from '@shared/content'
import { aboveLevel, continueLabel, filterLabel, pickLibraryItems, topicLabel } from '@shared/library'

interface Item {
  id: string
  cefr: Cefr
  started?: boolean
  done?: boolean
}
const entry = (t: Item) => ({ cefr: t.cefr, inProgress: !!t.started && !t.done, done: !!t.started || !!t.done })
const ids = (xs: Item[]) => xs.map((x) => x.id)

describe('pickLibraryItems', () => {
  const items: Item[] = [
    { id: 'c1', cefr: 'C1' },
    { id: 'a1', cefr: 'A1' },
    { id: 'b1', cefr: 'B1' },
    { id: 'a2-done', cefr: 'A2', done: true },
    { id: 'a2', cefr: 'A2' },
    { id: 'a2b', cefr: 'A2' },
    { id: 'b2', cefr: 'B2' },
  ]

  it('bài dở đứng trước mọi gợi ý, giữ thứ tự truyền vào', () => {
    const list = [
      ...items,
      { id: 'x', cefr: 'C1' as Cefr, started: true },
      { id: 'y', cefr: 'A1' as Cefr, started: true },
    ]
    const pick = pickLibraryItems(list, 'A2', entry)
    expect(pick.mode).toBe('continue')
    expect(ids(pick.items)).toEqual(['x', 'y'])
  })

  it('không có bài dở: đúng trình độ trước, rồi cao hơn một bậc, rồi thấp hơn một bậc; bỏ bài đã làm', () => {
    const pick = pickLibraryItems(items, 'A2', entry)
    expect(pick.mode).toBe('suggest')
    expect(ids(pick.items)).toEqual(['a2', 'a2b', 'b1'])
    expect(ids(pickLibraryItems(items, 'A2', entry, 5).items)).toEqual(['a2', 'a2b', 'b1', 'a1'])
  })

  it('không gợi ý bài cách trình độ từ hai bậc trở lên', () => {
    const pick = pickLibraryItems([{ id: 'c1', cefr: 'C1' }], 'A1', entry)
    expect(pick).toEqual({ mode: 'none', items: [] })
  })

  it('danh sách rỗng', () => {
    expect(pickLibraryItems([], 'B1', entry).mode).toBe('none')
  })
})

describe('nhãn thư viện', () => {
  it('ContinueCard: Làm tiếp hoặc Gợi ý cho bạn · cấp', () => {
    expect(continueLabel('continue', 'A1')).toBe('Làm tiếp')
    expect(continueLabel('suggest', 'B1')).toBe('Gợi ý cho bạn · B1')
    expect(continueLabel('suggest', 'B1', 'en')).toBe('Suggested for you · B1')
  })

  it('nút lọc ghi số điều kiện đang áp', () => {
    expect(filterLabel(0)).toBe('Lọc')
    expect(filterLabel(2)).toBe('Lọc (2)')
  })

  it('trên trình độ chỉ khi cấp bài cao hơn', () => {
    expect(aboveLevel('B1', 'A2')).toBe(true)
    expect(aboveLevel('A2', 'A2')).toBe(false)
    expect(aboveLevel('A1', 'A2')).toBe(false)
  })

  it('chủ đề có sẵn dịch sang tiếng Việt, chủ đề lạ chỉ viết hoa chữ đầu (không viết hoa từng chữ)', () => {
    expect(topicLabel('work and society')).toBe('Công việc và xã hội')
    expect(topicLabel('IELTS interview')).toBe('Phỏng vấn IELTS')
    expect(topicLabel('café')).toBe('Quán cà phê')
    expect(topicLabel('renting a flat in london')).toBe('Renting a flat in london')
    expect(topicLabel('work and society', 'en')).toBe('Work and society')
    expect(topicLabel('  ')).toBe('')
  })
})

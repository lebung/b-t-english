// Kiểm thử hàm tìm kiếm thuần dùng chung: bỏ dấu tiếng Việt, xếp khớp đầu từ lên trước, gom theo chế độ
import { describe, expect, it } from 'vitest'
import {
  groupByActiveMode,
  matchScore,
  normalizeSearchText,
  searchItems,
  type SearchableItem,
} from '../../src/shared/search'

const item = (over: Partial<SearchableItem> & Pick<SearchableItem, 'id' | 'title'>): SearchableItem => ({
  kind: 'lesson',
  mode: 'english',
  route: `/${over.id}`,
  ...over,
})

describe('normalizeSearchText', () => {
  it('removes Vietnamese diacritics, maps đ/Đ to d, lowercases and trims', () => {
    expect(normalizeSearchText('  Đọc hiểu Hải Đăng  ')).toBe('doc hieu hai dang')
    expect(normalizeSearchText('Ngữ pháp & TỪ VỰNG')).toBe('ngu phap & tu vung')
    expect(normalizeSearchText('  Lịch Sử  ')).toBe('lich su')
  })
})

describe('matchScore', () => {
  it('ranks exact > prefix > word-prefix (including multi-word) > substring > miss', () => {
    expect(matchScore('Kiểm thử', 'kiem thu')).toBe(4)
    expect(matchScore('Kiểm thử phần mềm', 'kiem thu')).toBe(3)
    expect(matchScore('Cơ bản về kiểm thử', 'kiem thu')).toBe(2)
    expect(matchScore('Cơ bản về kiểm thử-tĩnh', 'tinh')).toBe(2)
    expect(matchScore('Khởi kiểm thử', 'em thu')).toBe(1)
    expect(matchScore('Học từ vựng', 'kiem thu')).toBe(0)
    expect(matchScore('Bất kỳ', '')).toBe(0)
  })
})

describe('searchItems', () => {
  it('puts word-prefix and title matches ahead of substring and secondary matches', () => {
    const data = [
      item({ id: 'sub', title: 'Understanding travelogue' }),
      item({ id: 'sec', title: 'Holiday story', secondary: ['travel plans'] }),
      item({ id: 'word', title: 'Air travel tips' }),
      item({ id: 'prefix', title: 'Travel guide' }),
      item({ id: 'exact', title: 'Travel' }),
    ]
    expect(searchItems(data, 'TRAVEL').map((r) => r.item.id)).toEqual(['exact', 'prefix', 'word', 'sub', 'sec'])
  })

  it('caps results per kind so one large source does not hide others', () => {
    const data = [
      ...Array.from({ length: 12 }, (_, i) => item({ id: `w${i}`, kind: 'vocab', title: `test word ${i}` })),
      item({ id: 'p1', kind: 'page', title: 'test page' }),
    ]
    const out = searchItems(data, 'test', { perKind: 3 })
    expect(out.filter((r) => r.item.kind === 'vocab')).toHaveLength(3)
    expect(out.filter((r) => r.item.kind === 'page')).toHaveLength(1)
  })

  it('returns empty list for blank queries', () => {
    expect(searchItems([item({ id: 'a', title: 'Hello' })], '   ')).toEqual([])
  })
})

describe('groupByActiveMode', () => {
  it('keeps active mode and shared items first, caps other modes', () => {
    const data = [
      item({ id: 'en1', title: 'Reading', mode: 'english' }),
      item({ id: 'sh1', title: 'Settings', mode: null }),
      item({ id: 'is1', title: 'Syllabus', mode: 'istqb' }),
      item({ id: 'cd1', title: 'Java', mode: 'code' }),
      item({ id: 'cd2', title: 'Streams', mode: 'code' }),
    ]
    const res = groupByActiveMode(data, 'istqb', 2)
    expect(res.current.map((x) => x.id)).toEqual(['sh1', 'is1'])
    expect(res.other.map((x) => x.id)).toEqual(['en1', 'cd1'])
  })
})

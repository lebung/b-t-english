// Thanh bên ISTQB trên máy tính đúng bảng ở PLAN 2.7: đường dẫn và số mục giữ nguyên, tên lấy từ src/shared/names.ts,
// thứ tự tăng dần theo nhóm (Ctrl+1–8 đi đúng thứ tự trên thanh bên), trang thi sáng "Hôm nay", trang kết quả sáng "Lịch sử"
import { describe, expect, it } from 'vitest'
import { istqbRenderer } from '../../src/modules/istqb/renderer'
import { NAMES } from '../../src/shared/names'

const GROUPS = ['home', 'learn', 'practice', 'skills', 'play', 'progress']

describe('ISTQB sidebar (PLAN 2.7)', () => {
  const nav = istqbRenderer.nav ?? []

  it('groups items as Hôm nay · Học · Luyện · Tiến độ with the same eight paths', () => {
    const byGroup = (g: string) => nav.filter((n) => n.group === g).map((n) => [n.path, n.label.vi])
    expect(byGroup('home')).toEqual([['/istqb', 'Hôm nay']])
    expect(byGroup('learn')).toEqual([
      ['/istqb/learn', 'Bài học'],
      ['/istqb/glossary', 'Thuật ngữ'],
      ['/istqb/tutor', 'Gia sư'],
    ])
    expect(byGroup('practice')).toEqual([['/istqb/bank', 'Ngân hàng câu hỏi']])
    expect(byGroup('progress')).toEqual([
      ['/istqb/history', 'Lịch sử'],
      ['/istqb/dashboard', 'Phân tích'],
      ['/istqb/reports', 'Báo cáo'],
    ])
    expect(nav).toHaveLength(8)
    expect(nav.every((n) => n.mode === 'istqb')).toBe(true)
  })

  it('takes labels from the shared name table', () => {
    const names = Object.values(NAMES.istqb).map((n) => n.vi)
    for (const n of nav) expect(names, n.path).toContain(n.label.vi)
  })

  it('orders items in sidebar order so Ctrl+1–8 follows the sidebar', () => {
    const visual = [...nav].sort((a, b) => GROUPS.indexOf(a.group) - GROUPS.indexOf(b.group) || a.order - b.order)
    const byOrder = [...nav].sort((a, b) => a.order - b.order)
    expect(byOrder.map((n) => n.path)).toEqual(visual.map((n) => n.path))
    expect(new Set(nav.map((n) => n.order)).size).toBe(nav.length)
  })

  it('lights Hôm nay on the exam screen and Lịch sử on the result screen', () => {
    expect(nav.find((n) => n.path === '/istqb')?.activeFor).toEqual(['/istqb/exam'])
    expect(nav.find((n) => n.path === '/istqb/history')?.activeFor).toEqual(['/istqb/result'])
  })
})

// Thanh bên máy tính (PLAN 3.2): Tiếng Anh 12 mục theo Q2, Lập trình 2 mục (Xếp lớp thành nút trong Hôm nay),
// mục sáng theo tiền tố dài nhất (trang con sáng mục cha), mục gộp mở đúng tab theo đường dẫn cũ
import { describe, expect, it } from 'vitest'
import { MODULES_RENDERER } from '../../src/modules/registry.renderer'
import type { ModuleNavItem } from '../../src/modules/types.renderer'
import { activeNavPath, NAV_SECTIONS, sectionTabFor } from '../../src/renderer/src/lib/navSections'

const GROUPS = ['home', 'learn', 'practice', 'skills', 'play', 'progress']
const navOf = (mode: string): ModuleNavItem[] =>
  MODULES_RENDERER.flatMap((m) => m.nav ?? [])
    .filter((n) => (n.mode ?? 'english') === mode)
    .sort((a, b) => a.order - b.order)

describe('English sidebar (Q2)', () => {
  const nav = navOf('english')

  it('has 12 items with short skill names and one Tiến độ item', () => {
    expect(nav.map((n) => n.label.vi)).toEqual([
      'Hôm nay',
      'Hành trình',
      'Nghe',
      'Nói',
      'Đọc',
      'Viết',
      'Ngữ pháp',
      'Thi thử IELTS',
      'Từ vựng',
      'Truyện tương tác',
      'Gia sư AI',
      'Tiến độ',
    ])
    expect(nav.find((n) => n.label.vi === 'Tiến độ')?.path).toBe('/stats')
  })

  it('keeps the order equal to the visual order so Ctrl+1–9 follows the sidebar', () => {
    const visual = [...nav].sort((a, b) => GROUPS.indexOf(a.group) - GROUPS.indexOf(b.group) || a.order - b.order)
    expect(nav.map((n) => n.path)).toEqual(visual.map((n) => n.path))
  })

  it('lights the merged item on every old page', () => {
    expect(activeNavPath(nav, '/voa')).toBe('/journey')
    expect(activeNavPath(nav, '/voa/12')).toBe('/journey')
    expect(activeNavPath(nav, '/journey/course/a1-u1-l1')).toBe('/journey')
    expect(activeNavPath(nav, '/game')).toBe('/stats')
    expect(activeNavPath(nav, '/coach/reports/3')).toBe('/stats')
    expect(activeNavPath(nav, '/stats')).toBe('/stats')
  })

  it('lights Hôm nay only on the home page itself', () => {
    expect(activeNavPath(nav, '/')).toBe('/')
    expect(activeNavPath(nav, '/library')).toBeNull()
    expect(activeNavPath(nav, '/assessment')).toBeNull()
    expect(activeNavPath(nav, '/vocabulary/review')).toBe('/vocabulary')
  })
})

describe('Coding sidebar (Q3)', () => {
  const nav = navOf('code')

  it('is Hôm nay · Chứng chỉ OCP, without Xếp lớp', () => {
    expect(nav.map((n) => [n.path, n.label.vi])).toEqual([
      ['/code', 'Hôm nay'],
      ['/code/cert', 'Chứng chỉ OCP'],
    ])
  })

  it('lights the parent on child pages (longest prefix wins)', () => {
    expect(activeNavPath(nav, '/code/lasagna')).toBe('/code')
    expect(activeNavPath(nav, '/code/placement')).toBe('/code')
    expect(activeNavPath(nav, '/code/cert/mock')).toBe('/code/cert')
    expect(activeNavPath(nav, '/code/cert/result/4')).toBe('/code/cert')
  })
})

describe('ISTQB sidebar keeps its lighting', () => {
  const nav = navOf('istqb')
  it('exam lights Hôm nay, result lights Lịch sử, lessons light Bài học', () => {
    expect(activeNavPath(nav, '/istqb/exam/7')).toBe('/istqb')
    expect(activeNavPath(nav, '/istqb/result/7')).toBe('/istqb/history')
    expect(activeNavPath(nav, '/istqb/learn/FL-1.1.1')).toBe('/istqb/learn')
    expect(activeNavPath(nav, '/istqb/reports/2')).toBe('/istqb/reports')
  })
})

describe('merged sections', () => {
  it('pick the tab from the old path', () => {
    expect(sectionTabFor('journey', '/journey').id).toBe('journey')
    expect(sectionTabFor('journey', '/journey/course').id).toBe('course')
    expect(sectionTabFor('journey', '/voa').id).toBe('voa')
    expect(sectionTabFor('progress', '/stats').id).toBe('stats')
    expect(sectionTabFor('progress', '/game').id).toBe('game')
    expect(sectionTabFor('progress', '/coach/schedule').id).toBe('coach')
  })

  it('open only routes that exist', () => {
    const routes = new Set(MODULES_RENDERER.flatMap((m) => m.routes.map((r) => r.path)))
    for (const tabs of Object.values(NAV_SECTIONS)) for (const t of tabs) expect(routes, t.path).toContain(t.path)
  })
})

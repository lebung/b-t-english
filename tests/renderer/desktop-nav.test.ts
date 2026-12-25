// Thanh bên máy tính (GĐ3): Tiếng Anh 6 mục, Lập trình 3 mục (Xếp lớp thành nút trong Hôm nay, thêm Lịch sử & Phân tích),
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

describe('English sidebar (6 items)', () => {
  const nav = navOf('english')

  it('has 6 items in one flat group', () => {
    expect(nav.map((n) => n.label.vi)).toEqual([
      'Hôm nay',
      'Lộ trình',
      'Kỹ năng',
      'Từ vựng',
      'Thi thử IELTS',
      'Tiến độ',
    ])
    expect(nav.every((n) => n.group === 'home')).toBe(true)
    expect(nav.find((n) => n.label.vi === 'Lộ trình')?.path).toBe('/journey')
    expect(nav.find((n) => n.label.vi === 'Kỹ năng')?.path).toBe('/skills')
    expect(nav.find((n) => n.label.vi === 'Tiến độ')?.path).toBe('/stats')
  })

  it('keeps the order equal to the visual order so Ctrl+1–6 follows the sidebar', () => {
    const visual = [...nav].sort((a, b) => GROUPS.indexOf(a.group) - GROUPS.indexOf(b.group) || a.order - b.order)
    expect(nav.map((n) => n.path)).toEqual(visual.map((n) => n.path))
  })

  it('lights the merged item on every old page', () => {
    expect(activeNavPath(nav, '/voa')).toBe('/journey')
    expect(activeNavPath(nav, '/voa/12')).toBe('/journey')
    expect(activeNavPath(nav, '/journey/course/a1-u1-l1')).toBe('/journey')
    expect(activeNavPath(nav, '/skills')).toBe('/skills')
    expect(activeNavPath(nav, '/listening')).toBe('/skills')
    expect(activeNavPath(nav, '/listening/ls-a1-directions')).toBe('/skills')
    expect(activeNavPath(nav, '/speaking')).toBe('/skills')
    expect(activeNavPath(nav, '/reading/rd-1')).toBe('/skills')
    expect(activeNavPath(nav, '/writing')).toBe('/skills')
    expect(activeNavPath(nav, '/grammar')).toBe('/skills')
    expect(activeNavPath(nav, '/cinema')).toBe('/skills')
    expect(activeNavPath(nav, '/tutor/5')).toBe('/skills')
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

  it('is Hôm nay · Chứng chỉ OCP · Lịch sử & Phân tích, without Xếp lớp', () => {
    expect(nav.map((n) => [n.path, n.label.vi])).toEqual([
      ['/code', 'Hôm nay'],
      ['/code/cert', 'Chứng chỉ OCP'],
      ['/code/history', 'Lịch sử & Phân tích'],
    ])
  })

  it('lights the parent on child pages (longest prefix wins)', () => {
    expect(activeNavPath(nav, '/code/lasagna')).toBe('/code')
    expect(activeNavPath(nav, '/code/placement')).toBe('/code')
    expect(activeNavPath(nav, '/code/cert/mock')).toBe('/code/cert')
    expect(activeNavPath(nav, '/code/cert/result/4')).toBe('/code/cert')
    expect(activeNavPath(nav, '/code/history')).toBe('/code/history')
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
    expect(sectionTabFor('skills', '/listening').id).toBe('listening')
    expect(sectionTabFor('skills', '/speaking').id).toBe('speaking')
    expect(sectionTabFor('skills', '/reading').id).toBe('reading')
    expect(sectionTabFor('skills', '/writing').id).toBe('writing')
    expect(sectionTabFor('skills', '/grammar').id).toBe('grammar')
    expect(sectionTabFor('skills', '/cinema/x').id).toBe('cinema')
    expect(sectionTabFor('skills', '/tutor/1').id).toBe('tutor')
    expect(sectionTabFor('progress', '/stats').id).toBe('stats')
    expect(sectionTabFor('progress', '/game').id).toBe('game')
    expect(sectionTabFor('progress', '/coach/schedule').id).toBe('coach')
  })

  it('open only routes that exist', () => {
    const routes = new Set(MODULES_RENDERER.flatMap((m) => m.routes.map((r) => r.path.replace(/\/\*$/, ''))))
    for (const tabs of Object.values(NAV_SECTIONS)) for (const t of tabs) expect(routes, t.path).toContain(t.path)
  })
})

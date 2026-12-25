// Trang cũ của các mục thanh bên đã gộp (Q2) vẫn mở bằng đường dẫn cũ và không bị tính là "Khác" (PLAN 3.6).
// Route do main sinh ra (nhiệm vụ, coach, khay, thông báo, Ctrl+K) kiểm ở tests/unit/desktop-routes.test.ts
import { describe, expect, it } from 'vitest'
import { matchRoutes, type RouteObject } from 'react-router-dom'
import { MODULES_RENDERER } from '../../src/modules/registry.renderer'
import { moduleForRoute } from '../../src/modules/coach/shared/tracker'
import { NAV_SECTIONS } from '../../src/renderer/src/lib/navSections'

// Bảng route của App.tsx: route của mọi module, rồi Cài đặt và Thư viện (trang "*" là Không tìm thấy, không tính)
const APP_EXTRA = ['/settings/*', '/library']
const PATTERNS = [...MODULES_RENDERER.flatMap((m) => m.routes.map((r) => r.path)), ...APP_EXTRA]
const ROUTES: RouteObject[] = PATTERNS.map((p) => ({ path: p }))
const opens = (route: string) => (matchRoutes(ROUTES, route.split('?')[0] ?? '/')?.length ?? 0) > 0

describe('desktop route table (PLAN 3.6)', () => {
  it('every tab of a merged sidebar item opens its old page and is not counted as "Khác"', () => {
    const paths = Object.values(NAV_SECTIONS).flatMap((tabs) => tabs.map((t) => t.path))
    expect(paths.filter((p) => !opens(p))).toEqual([])
    expect(paths.filter((p) => moduleForRoute(p) === 'other')).toEqual([])
  })

  it('old paths kept by the merged sidebar items still open', () => {
    for (const r of [
      '/voa',
      '/voa/l1',
      '/journey/course',
      '/journey/course/c1',
      '/game',
      '/stats',
      '/coach/reports/r1',
    ])
      expect(opens(r), r).toBe(true)
    // Xếp lớp Lập trình rời thanh bên (3.2) nhưng đường dẫn vẫn mở; thêm /skills và /code/history (GĐ3)
    expect(opens('/code/placement')).toBe(true)
    expect(opens('/skills')).toBe(true)
    expect(moduleForRoute('/skills')).toBe('journey')
    expect(opens('/code/history')).toBe(true)
  })

  it('every sidebar item of every mode opens a page', () => {
    const nav = MODULES_RENDERER.flatMap((m) => m.nav ?? []).map((n) => n.path)
    expect(nav.filter((p) => !opens(p))).toEqual([])
  })
})

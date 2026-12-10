// Đường dẫn main process lưu hoặc sinh ra (nhiệm vụ, lời khuyên của coach, kế hoạch ngày, khay, thông báo, Ctrl+K)
// đều mở được trang thật trên máy tính và không bị tính là "Khác" trong thống kê thời gian (PLAN 3.6).
// Bảng route đọc từ mã nguồn renderer (dự án TypeScript của main không nhập được file renderer); mỗi file
// module phải có đúng số route đọc được bằng số `Component:` để route viết kiểu khác không bị bỏ sót.
import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { matchRoutes, type RouteObject } from 'react-router-dom'
import { DAILY_QUESTS, WEEKLY_QUESTS } from '../../src/core/game'
import { ALLOWED_ROUTES, SKILL_ROUTE, sanitizeRoute } from '../../src/modules/coach/main/advice'
import { moduleForRoute } from '../../src/modules/coach/shared/tracker'
import { routeForPlanItem } from '../../src/modules/journey/main/logic'
import { PAGES } from '../../src/main/kernel/search/search'
import { TRAY_ROUTES, UPDATE_READY_ROUTE } from '../../src/main/appRoutes'

const ROOT = path.resolve(__dirname, '../..')

/** Đường dẫn route khai trong mã nguồn renderer: route của mọi module rồi route riêng của App.tsx (trừ "*"). */
function desktopRoutePatterns(): string[] {
  const modules = path.join(ROOT, 'src/modules')
  const out: string[] = []
  for (const id of fs.readdirSync(modules).sort()) {
    const file = path.join(modules, id, 'renderer/index.tsx')
    if (!fs.existsSync(file)) continue
    const src = fs.readFileSync(file, 'utf8')
    const found = [...src.matchAll(/\{\s*path:\s*'([^']+)',\s*Component:/g)].map((m) => m[1]!)
    if (found.length !== (src.match(/\bComponent:/g) ?? []).length) throw new Error(`unparsed route in ${file}`)
    out.push(...found)
  }
  const app = fs.readFileSync(path.join(ROOT, 'src/renderer/src/App.tsx'), 'utf8')
  for (const m of app.matchAll(/<Route path="([^"]+)"/g)) if (m[1] !== '*') out.push(m[1]!)
  return out
}

const ROUTES: RouteObject[] = desktopRoutePatterns().map((p) => ({ path: p }))
const opens = (route: string) => (matchRoutes(ROUTES, route.split('?')[0] ?? '/')?.length ?? 0) > 0

// Route theo từng nguồn; mỗi nguồn kiểm riêng để lỗi chỉ đúng chỗ
const SOURCES: Record<string, string[]> = {
  'quest templates': [...DAILY_QUESTS, ...WEEKLY_QUESTS].map((q) => q.route),
  'coach ALLOWED_ROUTES': [...ALLOWED_ROUTES],
  'coach SKILL_ROUTE (advice, evening nudge)': Object.values(SKILL_ROUTE),
  'coach AI route after sanitizeRoute': ['/journey/course/x', '/coach/reports/abc', '/nope', '/vocabulary/review/'].map(
    sanitizeRoute,
  ),
  // Đường dẫn cố định khi gửi thông báo: coach/main/service.ts, reading/main/bookService.ts, cập nhật
  notifications: ['/', '/coach/schedule', '/coach/reports/r1', '/reading', '/reading/book/b1', UPDATE_READY_ROUTE],
  'tray menu': Object.values(TRAY_ROUTES),
  'daily plan and continue items': [
    ...['reading', 'listening', 'cinema', 'grammar', 'writing', 'speaking', 'tutor', 'journey', 'voa'].flatMap((m) => [
      routeForPlanItem(m, null),
      routeForPlanItem(m, 'item-1'),
    ]),
    routeForPlanItem('vocabulary', null, 'Review 12 due words'),
    routeForPlanItem('vocabulary', null, 'Learn new words'),
    '/reading/book/b1/2',
  ],
  'Ctrl+K pages': PAGES.map((p) => p.route),
}

describe('saved and generated routes on desktop (PLAN 3.6)', () => {
  it('reads the route table from the renderer source', () => {
    const patterns = desktopRoutePatterns()
    expect(patterns).toContain('/istqb/exam/:id')
    expect(patterns).toContain('/settings/*')
    expect(patterns.length).toBeGreaterThan(50)
  })

  for (const [source, routes] of Object.entries(SOURCES)) {
    it(`${source}: every route opens a real page`, () => {
      expect(routes.length).toBeGreaterThan(0)
      expect(routes.filter((r) => !opens(r))).toEqual([])
    })

    it(`${source}: no route is counted as "Khác" in time stats`, () => {
      expect(routes.filter((r) => moduleForRoute(r) === 'other')).toEqual([])
    })
  }

  it('the review item of the daily plan still opens /vocabulary/review', () => {
    expect(routeForPlanItem('vocabulary', null, 'Review 12 due words')).toBe('/vocabulary/review')
  })

  it('every page of every mode has a time-stats module', () => {
    const concrete = desktopRoutePatterns().map((p) => p.replace(/:[^/]+/g, 'x').replace('/*', ''))
    expect(concrete.filter((p) => moduleForRoute(p) === 'other')).toEqual([])
  })

  it('unknown pages do not open and stay "other"', () => {
    expect(opens('/nope')).toBe(false)
    expect(moduleForRoute('/nope')).toBe('other')
  })
})

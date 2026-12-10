// Đường dẫn bản điện thoại (PLAN UX 3.6): mọi route đã lưu hoặc sinh ra (nhiệm vụ, lời khuyên của Huấn luyện AI,
// kế hoạch ngày, khay hệ thống) mở được trang thật trên điện thoại và không bị tính là "khác" trong thống kê
// thời gian ở cả hai nền tảng; trang đã gộp chuyển hướng; danh sách trang khớp App.tsx.
import { describe, expect, it } from 'vitest'
import app from '../../web/src/App.tsx?raw'
import { DAILY_QUESTS, WEEKLY_QUESTS } from '../../src/core/game'
import { ALLOWED_ROUTES, SKILL_ROUTE } from '../../src/modules/coach/main/advice'
import { moduleForRoute } from '../../src/modules/coach/shared/tracker'
import * as advMeta from '../../web/src/lib/en-path/adventure-meta'
import * as coach from '../../web/src/lib/en-path/coach'
import { phonePlanRoute } from '../../web/src/lib/en-path/journey'
import {
  EN_MODULE_KEYS,
  isPhoneRoute,
  PHONE_PAGES,
  PHONE_REDIRECTS,
  phoneRoute,
} from '../../web/src/lib/routes'

// Route khay hệ thống và thông báo (src/main/index.ts không import được trong test vì cần Electron)
const TRAY_ROUTES = ['/vocabulary/review', '/coach']

const STORED_ROUTES = [
  ...new Set([
    ...DAILY_QUESTS.map((q) => q.route),
    ...WEEKLY_QUESTS.map((q) => q.route),
    ...ALLOWED_ROUTES,
    ...Object.values(SKILL_ROUTE),
    ...TRAY_ROUTES,
  ]),
]

describe('route đã lưu hoặc sinh ra', () => {
  it('có đủ nguồn để kiểm', () => {
    expect(STORED_ROUTES.length).toBeGreaterThan(10)
    expect(STORED_ROUTES).toContain('/stats')
    expect(STORED_ROUTES).toContain('/coach/schedule')
  })

  it.each(STORED_ROUTES)('%s mở được trang thật trên điện thoại', (route) => {
    const phone = phoneRoute(route)
    expect(isPhoneRoute(phone), `${route} → ${phone}`).toBe(true)
    // Hai bản phoneRoute cũ (Phiêu lưu, Huấn luyện AI) dùng cùng một bảng
    expect(isPhoneRoute(advMeta.phoneRoute(route))).toBe(true)
    expect(isPhoneRoute(coach.phoneRoute(route))).toBe(true)
  })

  it.each(STORED_ROUTES)('%s không bị tính là "khác" ở hai nền tảng', (route) => {
    expect(moduleForRoute(route)).not.toBe('other')
    expect(coach.phoneModuleForRoute(phoneRoute(route))).not.toBe('other')
  })

  it('mục ôn thẻ của kế hoạch ngày vẫn mở /review trên điện thoại', () => {
    expect(phoneRoute('/vocabulary/review')).toBe('/review')
    expect(phonePlanRoute('vocabulary', null, 'Review 20 due words')).toBe('/review')
  })

  it.each(['vocabulary', 'listening', 'speaking', 'reading', 'writing', 'grammar', 'cinema', 'tutor', 'journey'])(
    'mục kế hoạch mảng %s mở trang thật',
    (module) => {
      const route = phonePlanRoute(module, null)
      expect(isPhoneRoute(route), route).toBe(true)
      expect(coach.phoneModuleForRoute(route)).not.toBe('other')
    },
  )
})

describe('trang đã gộp', () => {
  it('Thống kê chi tiết về tab Tiến độ, Báo cáo về Huấn luyện AI', () => {
    expect(PHONE_REDIRECTS['/adventure/stats']).toBe('/stats')
    expect(PHONE_REDIRECTS['/reports']).toBe('/coach/reports')
    expect(phoneRoute('/reports')).toBe('/coach/reports')
    expect(phoneRoute('/adventure/stats')).toBe('/stats')
  })

  it('đích chuyển hướng là trang thật và vẫn tính đúng mảng', () => {
    for (const [from, to] of Object.entries(PHONE_REDIRECTS)) {
      expect(isPhoneRoute(to), to).toBe(true)
      expect(coach.phoneModuleForRoute(to)).toBe(coach.phoneModuleForRoute(from))
    }
  })

  it('route máy tính khác tên đổi sang tên điện thoại', () => {
    expect(phoneRoute('/vocabulary')).toBe('/vocab')
    expect(phoneRoute('/vocabulary/word/abc')).toBe('/vocab')
    expect(phoneRoute('/cinema')).toBe('/stories')
    expect(phoneRoute('/game')).toBe('/adventure')
    expect(phoneRoute('/assessment')).toBe('/journey/assessment')
    expect(phoneRoute('/settings/ai')).toBe('/settings')
    expect(phoneRoute('/listening')).toBe('/listening')
    expect(phoneRoute('')).toBe('/')
  })
})

describe('isPhoneRoute', () => {
  it('khớp trang có tham số và trang có route con', () => {
    expect(isPhoneRoute('/istqb/result/12')).toBe(true)
    expect(isPhoneRoute('/istqb/reports/r/abc')).toBe(true)
    expect(isPhoneRoute('/istqb/dashboard?tab=gaps')).toBe(true)
    expect(isPhoneRoute('/code/course/x/y')).toBe(true)
    expect(isPhoneRoute('/coach/reports')).toBe(true)
  })

  it('đường không có trang thì không khớp', () => {
    expect(isPhoneRoute('/library')).toBe(false)
    expect(isPhoneRoute('/istqb/nope')).toBe(false)
    expect(isPhoneRoute('/code/cert')).toBe(false)
  })
})

describe('App.tsx', () => {
  it('mọi trang cấp một trong PHONE_PAGES có <Route> và ngược lại', () => {
    const declared = [...app.matchAll(/<Route path="([^"]+)"/g)].map((m) => m[1]).filter((p) => p !== '*')
    expect(new Set(declared)).toEqual(new Set(PHONE_PAGES.filter((p) => !(p in PHONE_REDIRECTS))))
  })

  it('các mảng tiếng Anh khớp EN_MODULE_KEYS', () => {
    const block = app.slice(app.indexOf('const EN_MODULES = {'), app.indexOf('} as const'))
    const keys = [...block.matchAll(/^\s+(\w+): lazy\(/gm)].map((m) => m[1])
    expect(keys).toEqual([...EN_MODULE_KEYS])
  })

  it('chuyển hướng dựng từ PHONE_REDIRECTS', () => {
    expect(app).toContain('Object.entries(PHONE_REDIRECTS)')
  })
})

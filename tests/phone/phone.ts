// Fixture cho test điện thoại: máy chủ giả + dữ liệu mẫu (scripts/phone-*.cjs), giờ cố định, ghi lỗi trang
import { createRequire } from 'node:module'
import path from 'node:path'
import { test as base, expect, type BrowserContext, type Page } from '@playwright/test'

interface PushRow {
  tbl: string
  row_key: string
  data: Record<string, unknown>
  client_updated_at: string
}
interface Fixture {
  userId: string
  running: unknown
  practice5: { items: { select: number }[] } | null
  datasets: Record<'fresh' | 'empty' | 'main' | 'sample' | 'sampleDone', PushRow[]>
  /** Khóa vài bản ghi mẫu (bài viết có kết quả, bài IELTS…) */
  meta: { writing?: string; ielts?: string }
}
interface Cloud {
  userId: string
  state: string
  rows: Map<string, PushRow>
  pushes: number
  /** Ghi một dòng như máy khác vừa đẩy lên (lần đồng bộ sau của app sẽ kéo về) */
  write(r: PushRow): void
  release(): void
}
interface FakeCloudLib {
  FakeCloud: new (o: { userId: string; rows: PushRow[]; look?: unknown }) => Cloud
  attachFakeCloud(ctx: BrowserContext, o: { cloud: Cloud; local?: Record<string, string> }): Promise<void>
  stabilize(ctx: BrowserContext, o: { now: number }): Promise<void>
}

const ROOT = path.resolve(__dirname, '../..')
const load = createRequire(__filename)
const cloudLib = load(path.join(ROOT, 'scripts/phone-fake-cloud.cjs')) as FakeCloudLib
const fixtureLib = load(path.join(ROOT, 'scripts/phone-fixture.cjs')) as {
  buildFixture(o: { now: number }): Promise<Fixture>
}

// Giờ giả lập trùng bộ chụp ảnh (09:00 giờ Việt Nam)
export const NOW = Date.parse('2026-12-07T02:00:00.000Z')

let fixturePromise: Promise<Fixture> | null = null
export const fixture = () => (fixturePromise ??= fixtureLib.buildFixture({ now: NOW }))

export interface Phone {
  page: Page
  cloud: Cloud
  fx: Fixture
  errors: string[]
  /** Mở app ở route (hash), chờ đồng bộ đầu xong. */
  open(
    route: string,
    o?: {
      local?: Record<string, string>
      dataset?: keyof Fixture['datasets']
      fontScale?: number
      /** Ngôn ngữ và giao diện của app (mặc định tiếng Việt, tối) */
      lang?: 'vi' | 'en'
      theme?: 'dark' | 'light'
      /** Ghi đè vài trường hồ sơ tài khoản (account_prefs) của bộ dữ liệu, ví dụ istqbLang 'bi' của bản cũ */
      prefs?: Record<string, unknown>
    },
  ): Promise<void>
  go(route: string): Promise<void>
}

// Dòng account_prefs của bộ dữ liệu với vài trường ghi đè (không có thì giữ nguyên bộ dữ liệu)
function withPrefs(rows: PushRow[], prefs?: Record<string, unknown>): PushRow[] {
  if (!prefs) return rows
  return rows.map((r) =>
    r.tbl === 'account_prefs'
      ? { ...r, data: { ...r.data, json: JSON.stringify({ ...JSON.parse(String(r.data.json)), ...prefs }) } }
      : r,
  )
}

export const test = base.extend<{ phone: Phone }>({
  phone: async ({ context, page }, use) => {
    const fx = await fixture()
    const url = process.env.LQ_PHONE_URL
    if (!url) throw new Error('Thiếu LQ_PHONE_URL (chạy bằng npm run test:phone)')
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(String(e)))
    const held: { cloud: Cloud | null } = { cloud: null }
    const phone: Phone = {
      page,
      fx,
      errors,
      get cloud() {
        if (!held.cloud) throw new Error('chưa open()')
        return held.cloud
      },
      async open(route, o = {}) {
        const cloud = new cloudLib.FakeCloud({
          userId: fx.userId,
          rows: withPrefs(fx.datasets[o.dataset ?? 'main'], o.prefs),
          look: { ui: { lang: o.lang ?? 'vi', theme: o.theme ?? 'dark' }, fontScale: o.fontScale ?? 1 },
        })
        await cloudLib.attachFakeCloud(context, { cloud, local: o.local })
        held.cloud = cloud
        await cloudLib.stabilize(context, { now: NOW })
        await page.goto(`${url}#${route}`)
        // Chờ đồng bộ xong: header thường (app-header) và header tập trung (focus-header, PLAN UX 2.1) đều ghi
        // trạng thái đồng bộ ở data-sync (PLAN UX 3.5: chip đổi chế độ chỉ còn ở trang đầu, không dùng để chờ)
        const header = page.getByTestId('app-header').or(page.getByTestId('focus-header'))
        await expect(header).toHaveAttribute('data-sync', 'ok')
      },
      async go(route) {
        await page.evaluate((r) => (window.location.hash = `#${r}`), route)
      },
    }
    await use(phone)
    held.cloud?.release()
  },
})

export { expect }

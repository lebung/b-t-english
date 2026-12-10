// Bộ máy chụp ảnh máy tính: biến điều khiển, chờ màn đứng yên, che vùng đổi theo giờ, số đo và manifest
import fs from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { type Locator, type Page } from '@playwright/test'
import { dismissRewards, type LaunchedApp } from '../e2e/fixtures'
import { inv, waitIpcIdle } from './ipc'

export const ROOT = path.resolve(__dirname, '../..')
const load = createRequire(__filename)
const probeLib = load(path.join(ROOT, 'scripts/ui-probe.cjs')) as { MASK_SELECTORS: string[]; PROBE_SOURCE: string }

export type ShotMode = 'english' | 'istqb' | 'code' | 'shared' | 'onboarding'
export type Theme = 'dark' | 'light'
export type Lang = 'vi' | 'en'

// Một biến thể chụp: giao diện, ngôn ngữ, cỡ cửa sổ, có chụp cả trang không
export interface Variant {
  theme: Theme
  lang: Lang
  w: number
  h: number
  tall: boolean
  /** Chỉ chụp khung app và trang chủ ba chế độ (bộ 1600×900) */
  frameOnly?: boolean
}

export interface Rect {
  x: number
  y: number
  w: number
  h: number
}

interface ShotEntry {
  file: string
  mode: ShotMode
  screen: string
  state: string | null
  theme: Theme
  lang: Lang
  size: string
  tall: boolean
  route: string | null
  probe: unknown
  masks: Rect[]
  consoleErrors: string[]
}

// Bảng ma trận PLAN 0.1 (máy tính), lọc theo SIZES / THEMES / LANG / UI_SHOTS_FULL
export function variantsFromEnv(env = process.env): Variant[] {
  const std: Variant[] = [
    { theme: 'dark', lang: 'vi', w: 1280, h: 800, tall: true },
    { theme: 'light', lang: 'vi', w: 1280, h: 800, tall: false },
    { theme: 'dark', lang: 'vi', w: 1024, h: 680, tall: false },
    { theme: 'light', lang: 'vi', w: 1024, h: 680, tall: false },
  ]
  const full: Variant[] =
    env.UI_SHOTS_FULL === '1'
      ? [
          { theme: 'dark', lang: 'vi', w: 880, h: 680, tall: false },
          { theme: 'dark', lang: 'vi', w: 1600, h: 900, tall: false, frameOnly: true },
          { theme: 'light', lang: 'vi', w: 1600, h: 900, tall: false, frameOnly: true },
          { theme: 'dark', lang: 'en', w: 1024, h: 680, tall: false },
        ]
      : []
  const list = (v?: string, allowed?: string[]) => {
    const xs = v
      ?.split(',')
      .map((s) => s.trim())
      .filter((s) => s && (!allowed || allowed.includes(s)))
    return xs?.length ? xs : undefined
  }
  const sizes = list(env.SIZES)
  const themes = list(env.THEMES)
  // LANG của hệ (vd en_US.UTF-8) không tính; chỉ nhận vi / en
  const langs = list(env.LANG, ['vi', 'en'])
  // LANG=en mà không bật bộ mở rộng: vẫn có biến thể giao diện tiếng Anh tối 1024×680
  if (langs?.includes('en') && !full.some((v) => v.lang === 'en'))
    full.push({ theme: 'dark', lang: 'en', w: 1024, h: 680, tall: false })
  return [...std, ...full].filter(
    (v) =>
      (!sizes || sizes.includes(`${v.w}x${v.h}`)) &&
      (!themes || themes.includes(v.theme)) &&
      // LANG=en: chỉ giao diện tiếng Anh; LANG=vi hoặc không đặt: theo bảng
      (!langs || langs.includes(v.lang)),
  )
}

// Một màn cần chụp
export interface Screen {
  mode: ShotMode
  screen: string
  state?: string
  route?: string
  /** Bộ 1600×900: khung app và trang chủ ba chế độ */
  frame?: boolean
  /** Thao tác sau khi mở route (mở hộp thoại, bấm Tab…) */
  act?: (page: Page) => Promise<void>
  /** Thao tác lặp lại sau khi đổi cỡ, trước mỗi ảnh (cuộn tới một khối theo bố cục của cỡ đó) */
  actEach?: (page: Page) => Promise<void>
  /** Giữ focus (trạng thái __focus) */
  keepFocus?: boolean
  /** Không chụp cả trang dù biến thể có tall */
  noTall?: boolean
  /** Chụp ngay, không chờ IPC xong (trạng thái __loading) */
  noIdle?: boolean
  /** Chỉ chụp ở cỡ này (theo từng giao diện), vd thanh bên thu gọn 880×680 */
  at?: { w: number; h: number }
  /** Dọn sau khi chụp (đóng hộp thoại…) */
  after?: (page: Page) => Promise<void>
}

// Một nhóm màn chụp liền nhau; before chạy đầu nhóm ở mỗi giao diện (đặt chế độ học…)
export interface Group {
  before?: () => Promise<void>
  screens: Screen[]
}

export const shotName = (s: Pick<Screen, 'mode' | 'screen' | 'state'>) =>
  `${s.mode}__${s.screen}${s.state ? `__${s.state}` : ''}`

export class Shooter {
  readonly out: string
  readonly only: RegExp | null
  readonly variants: Variant[]
  private shots: ShotEntry[] = []
  private skipped: { screen: string; reason: string }[] = []
  private seenErrors = 0
  private current: { theme: Theme; lang: Lang } | null = null
  lq!: LaunchedApp
  meta: Record<string, unknown> = {}

  constructor() {
    this.out = path.resolve(ROOT, process.env.UI_SHOTS_OUT || 'test-results/ui-shots/current/desktop')
    this.only = process.env.UI_SHOTS_ONLY ? new RegExp(process.env.UI_SHOTS_ONLY) : null
    this.variants = variantsFromEnv()
    fs.mkdirSync(this.out, { recursive: true })
    // Xóa ảnh cũ của lượt trước trong cùng thư mục (giữ thư mục con)
    for (const f of fs.readdirSync(this.out))
      if (/\.(png|md)$|^manifest\.json$/.test(f)) fs.rmSync(path.join(this.out, f))
  }

  get page(): Page {
    return this.lq.page
  }

  wants(s: Pick<Screen, 'mode' | 'screen' | 'state'>) {
    return !this.only || this.only.test(shotName(s))
  }

  skip(screen: string, reason: string) {
    // eslint-disable-next-line no-control-regex
    this.skipped.push({ screen, reason: reason.replace(/\[\d+m/g, '').slice(0, 1500) })
  }

  // Các cặp (giao diện, ngôn ngữ) cần chụp
  passes(): { theme: Theme; lang: Lang }[] {
    const seen = new Map<string, { theme: Theme; lang: Lang }>()
    for (const v of this.variants) seen.set(`${v.theme}-${v.lang}`, { theme: v.theme, lang: v.lang })
    return [...seen.values()]
  }

  // Quên giao diện đang đặt: lần chụp sau sẽ đặt lại và nạp lại trang
  resetLook() {
    this.current = null
  }

  // Đổi giao diện và ngôn ngữ (cần nạp lại trang)
  async setLook(theme: Theme, lang: Lang, force = false) {
    if (!force && this.current?.theme === theme && this.current?.lang === lang) return
    await inv(this.page, 'settings:update', { theme, uiLanguage: lang })
    await this.reload()
    this.current = { theme, lang }
  }

  async reload() {
    await this.page.reload()
    await this.page.waitForLoadState('domcontentloaded')
    await this.page
      .waitForSelector('#main-scroll, [data-testid="page-journey"], h1', { timeout: 15_000 })
      .catch(() => undefined)
    await waitIpcIdle(this.lq.app)
  }

  // Mở route bằng hash, chờ IPC xong và đóng hiệu ứng thưởng
  async go(route: string, idle = true) {
    await this.page.evaluate((r) => {
      if (window.location.hash !== `#${r}`) window.location.hash = `#${r}`
    }, route)
    await this.page.waitForTimeout(120)
    if (idle) {
      await waitIpcIdle(this.lq.app)
      await dismissRewards(this.page)
    }
    // Đổi chế độ bằng đường dẫn hiện toast "Đã chuyển sang chế độ …" (PLAN 3.3): đóng để ảnh của màn ổn định
    const toasts = await this.page.getByTestId('toast-close').all()
    for (const close of toasts) await close.click().catch(() => undefined)
    if (toasts.length) await this.page.waitForTimeout(300)
  }

  // Đóng hộp thoại/menu còn mở từ màn trước (Escape tối đa 3 lần)
  async closeOverlays() {
    for (let i = 0; i < 3; i++) {
      const open = await this.page
        .locator('[role="dialog"]:visible, [role="menu"]:visible, [role="alertdialog"]:visible')
        .count()
        .catch(() => 0)
      if (!open) return
      await this.page.keyboard.press('Escape')
      await this.page.waitForTimeout(250)
    }
  }

  async size(w: number, h: number) {
    const cur = this.page.viewportSize()
    if (cur?.width === w && cur?.height === h) return
    await this.page.setViewportSize({ width: w, height: h })
    await this.page.waitForTimeout(80)
  }

  private masks(): Locator[] {
    return probeLib.MASK_SELECTORS.map((s) => this.page.locator(s))
  }

  private async maskRects(): Promise<Rect[]> {
    return this.page.evaluate((sels) => {
      const out: { x: number; y: number; w: number; h: number }[] = []
      for (const el of document.querySelectorAll(sels.join(','))) {
        const r = el.getBoundingClientRect()
        if (r.width > 0 && r.height > 0)
          out.push({ x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) })
      }
      return out
    }, probeLib.MASK_SELECTORS)
  }

  // Chụp tới khi hai ảnh liền nhau giống hệt (tối đa ~2,5 giây), trả ảnh cuối
  private async still(fullPage = false): Promise<Buffer> {
    const opts = { animations: 'disabled' as const, caret: 'hide' as const, mask: this.masks(), fullPage }
    let prev = await this.page.screenshot(opts)
    for (let i = 0; i < 14; i++) {
      await this.page.waitForTimeout(i < 2 ? 120 : 200)
      const next = await this.page.screenshot(opts)
      if (next.equals(prev)) return next
      prev = next
    }
    return prev
  }

  // Chuẩn bị trước ảnh: bỏ focus, dời chuột ra góc
  private async calm(keepFocus?: boolean) {
    if (!keepFocus) await this.page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur?.())
    await this.page.mouse.move(1, 1)
  }

  private async probe(): Promise<unknown> {
    return this.page
      .evaluate(`(${probeLib.PROBE_SOURCE})()`)
      .catch((e: unknown) => ({ error: String(e).slice(0, 200) }))
  }

  // Chụp một biến thể của màn đang mở
  async snap(s: Screen, v: Variant) {
    const base = shotName(s)
    const look = `${v.theme}-${v.w}x${v.h}${v.lang === 'en' ? '-en' : ''}`
    try {
      await this.size(v.w, v.h)
      if (s.actEach) await s.actEach(this.page)
      if (!s.noIdle) await waitIpcIdle(this.lq.app)
      await this.calm(s.keepFocus)
      const buf = await this.still()
      const file = `${base}__${look}.png`
      fs.writeFileSync(path.join(this.out, file), buf)
      this.record(s, v, file, false, await this.probe(), await this.maskRects())
      if (v.tall && !s.noTall) {
        const h = await this.page.evaluate(() => {
          const m = document.getElementById('main-scroll')
          return m && m.scrollHeight > m.clientHeight + 60 ? m.scrollHeight - m.clientHeight : 0
        })
        if (h) {
          await this.size(v.w, Math.min(v.h + h, 6000))
          await this.calm(s.keepFocus)
          const tall = await this.still()
          const tfile = `${base}__${look}-tall.png`
          fs.writeFileSync(path.join(this.out, tfile), tall)
          this.record(s, v, tfile, true, await this.probe(), await this.maskRects())
          await this.size(v.w, v.h)
        }
      }
    } catch (err) {
      this.skip(`${base}__${look}`, String(err))
    }
  }

  private record(s: Screen, v: Variant, file: string, tall: boolean, probe: unknown, masks: Rect[]) {
    const errs = this.lq.consoleErrors.slice(this.seenErrors)
    this.seenErrors = this.lq.consoleErrors.length
    this.shots.push({
      file,
      mode: s.mode,
      screen: s.screen,
      state: s.state ?? null,
      theme: v.theme,
      lang: v.lang,
      size: `${v.w}x${v.h}`,
      tall,
      route: s.route ?? null,
      probe,
      masks,
      consoleErrors: errs,
    })
  }

  // Chụp một màn ở mọi biến thể của giao diện đang đặt
  async shoot(s: Screen) {
    if (!this.wants(s) || !this.current) return
    const cur = this.current
    let vs = this.variants.filter((v) => v.theme === cur.theme && v.lang === cur.lang && (!v.frameOnly || s.frame))
    if (s.at) vs = vs.length ? [{ ...vs[0]!, w: s.at.w, h: s.at.h, tall: false, frameOnly: false }] : []
    if (!vs.length) return
    // Mở route ở cỡ đầu tiên rồi chụp lần lượt các cỡ
    await this.size(vs[0]!.w, vs[0]!.h)
    try {
      await this.closeOverlays()
      // Seed Math.random theo tên màn: không phụ thuộc các màn chụp trước
      await this.page.evaluate(
        (k) => (window as unknown as { __lqReseed?: (k: string) => void }).__lqReseed?.(k),
        shotName(s),
      )
      if (s.route) await this.go(s.route, !s.noIdle)
      // Vùng nội dung về đầu trang (trang mới có thể giữ vị trí cuộn của màn trước)
      if (s.route)
        await this.page.evaluate(() =>
          document.getElementById('main-scroll')?.scrollTo({ top: 0, behavior: 'instant' }),
        )
      if (s.act) await s.act(this.page)
    } catch (err) {
      // Ghi kèm lớp phủ đang che (nếu có) để dễ tìm nguyên nhân
      const cover = await this.page
        .evaluate(() =>
          [...document.querySelectorAll('.fixed.inset-0')]
            .map((e) => (e as HTMLElement).innerText.slice(0, 160))
            .join(' | '),
        )
        .catch(() => '')
      this.skip(shotName(s), `prepare: ${cover ? `[phủ: ${cover}] ` : ''}${String(err)}`)
      return
    }
    for (const v of vs) await this.snap(s, v)
    if (s.after) await s.after(this.page).catch((err: unknown) => this.skip(shotName(s), `after: ${String(err)}`))
  }

  // Chụp các nhóm màn ở mọi (giao diện, ngôn ngữ) của bảng ma trận
  async shootGroups(groups: Group[]) {
    const todo = groups
      .map((g) => ({ ...g, screens: g.screens.filter((s) => this.wants(s)) }))
      .filter((g) => g.screens.length)
    if (!todo.length) return
    for (const p of this.passes()) {
      await this.setLook(p.theme, p.lang)
      for (const g of todo) {
        if (g.before) await g.before().catch((err: unknown) => this.skip('group', `before: ${String(err)}`))
        for (const s of g.screens) await this.shoot(s)
      }
      this.save()
    }
  }

  count() {
    return this.shots.length
  }

  save() {
    const electron = this.meta.electron as string | undefined
    const chrome = this.meta.chrome as string | undefined
    const manifest = {
      platform: 'desktop',
      app: appInfo(),
      browser: {
        name: 'electron',
        version: `${electron ?? '?'} (chromium ${chrome ?? '?'})`,
        electron,
        chromium: chrome,
      },
      viewportSet: this.variants.map(
        (v) => `${v.theme}-${v.lang}-${v.w}x${v.h}${v.tall ? '-tall' : ''}${v.frameOnly ? '-frame' : ''}`,
      ),
      env: {
        UI_SHOTS_ONLY: process.env.UI_SHOTS_ONLY ?? null,
        SIZES: process.env.SIZES ?? null,
        THEMES: process.env.THEMES ?? null,
        LANG: process.env.LANG ?? null,
        UI_SHOTS_FULL: process.env.UI_SHOTS_FULL ?? null,
      },
      meta: this.meta,
      shots: this.shots,
      skipped: this.skipped,
    }
    fs.writeFileSync(path.join(this.out, 'manifest.json'), JSON.stringify(manifest, null, 1))
  }
}

// Phiên bản app, sha của HEAD và giờ build (theo out/main/index.js); tính một lần
let appInfoCache: { version: string; sha: string; builtAt: string | null } | null = null
function appInfo() {
  appInfoCache ??= readAppInfo()
  return appInfoCache
}
function readAppInfo() {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')) as { version: string }
  let sha = 'unknown'
  try {
    sha = execFileSync('git', ['rev-parse', '--short', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim()
    const dirty = execFileSync('git', ['status', '--porcelain', '--untracked-files=no'], {
      cwd: ROOT,
      encoding: 'utf8',
    })
    if (dirty.trim()) sha += '-dirty'
  } catch {
    // Không có git thì để unknown
  }
  let builtAt: string | null = null
  try {
    builtAt = fs.statSync(path.join(ROOT, 'out/main/index.js')).mtime.toISOString()
  } catch {
    builtAt = null
  }
  return { version: pkg.version, sha, builtAt }
}

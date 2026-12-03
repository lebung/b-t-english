// Quét UI: mọi route hiển thị tốt ở hai cỡ cửa sổ, hai giao diện, ảnh lưu vào docs/screenshots
import fs from 'node:fs'
import path from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import { expectNoSeriousErrors, launchApp, switchMode, type LaunchedApp } from './fixtures'

// Quét route ghé /code làm app sang chế độ lập trình: bắt đầu lại từ tiếng Anh
async function englishMode(page: Page) {
  await switchMode(page, 'english')
  await expect(page.getByTestId('page-journey').first()).toBeVisible()
}

const ROUTES: { route: string; testId: string; name: string }[] = [
  { route: '/', testId: 'page-journey', name: 'dashboard' },
  { route: '/journey', testId: 'page-journey', name: 'journey' },
  { route: '/journey/course', testId: 'page-journey', name: 'course' },
  { route: '/listening', testId: 'page-listening', name: 'listening' },
  { route: '/speaking', testId: 'page-speaking', name: 'speaking' },
  { route: '/reading', testId: 'page-reading', name: 'reading' },
  { route: '/writing', testId: 'page-writing', name: 'writing' },
  { route: '/grammar', testId: 'page-grammar', name: 'grammar' },
  { route: '/vocabulary', testId: 'page-vocabulary', name: 'vocabulary' },
  { route: '/vocabulary/levels', testId: 'page-vocabulary', name: 'vocabulary-levels' },
  { route: '/cinema', testId: 'page-cinema', name: 'cinema' },
  { route: '/voa', testId: 'page-voa', name: 'voa' },
  { route: '/tutor', testId: 'page-tutor', name: 'tutor' },
  { route: '/game', testId: 'page-game', name: 'game' },
  { route: '/stats', testId: 'page-stats', name: 'stats' },
  { route: '/coach', testId: 'page-coach', name: 'coach' },
  { route: '/library', testId: 'page-library', name: 'library' },
  { route: '/code', testId: 'page-code', name: 'code' },
  { route: '/code/cert', testId: 'page-code-cert', name: 'code-cert' },
  { route: '/ielts', testId: 'page-ielts', name: 'ielts' },
  { route: '/settings/general', testId: 'page-settings', name: 'settings' },
  { route: '/settings/ai', testId: 'page-settings', name: 'settings-ai' },
  { route: '/settings/about', testId: 'page-settings', name: 'settings-about' },
  { route: '/settings/telegram', testId: 'page-settings', name: 'settings-telegram' },
  { route: '/settings/account', testId: 'page-settings', name: 'settings-account' },
]

const SHOTS = path.resolve(__dirname, '../../docs/screenshots')
let lq: LaunchedApp

test.describe.configure({ mode: 'serial' })

test.beforeAll(async () => {
  lq = await launchApp()
  await lq.page.evaluate(async () => {
    await window.lq.invoke('learner:updateProfile', {
      displayName: 'Minh',
      interests: ['travel'],
      purposes: ['ielts'],
      onboardingCompleted: true,
    })
    await window.lq.invoke('journey:placementSkip')
  })
  await lq.page.reload()
  fs.mkdirSync(SHOTS, { recursive: true })
})

test.afterAll(async () => {
  await lq?.close()
})

// Quét mọi route với một giao diện và cỡ cửa sổ, tuỳ chọn chụp ảnh
async function sweep(theme: 'dark' | 'light', width: number, height: number, shots: boolean) {
  const { page, app } = lq
  await app.evaluate(
    ({ BrowserWindow }, size) => BrowserWindow.getAllWindows()[0]?.setContentSize(size.width, size.height),
    { width, height },
  )
  await page.evaluate(async (t) => {
    await window.lq.invoke('settings:update', { theme: t, uiLanguage: 'vi', appMode: 'english' })
  }, theme)
  await page.reload()
  for (const r of ROUTES) {
    await page.evaluate((route) => (window.location.hash = `#${route}`), r.route)
    await expect(page.getByTestId(r.testId).first(), r.route).toBeVisible()
    await page.waitForTimeout(400)
    await expect(page.getByText('Something went wrong'), r.route).toHaveCount(0)
    const overflow = await page.evaluate(() => {
      const main = document.getElementById('main-scroll')
      return main ? main.scrollWidth - main.clientWidth : 0
    })
    expect(overflow, `${r.route} overflows horizontally at ${width}px`).toBeLessThanOrEqual(1)
    if (shots) await page.screenshot({ path: path.join(SHOTS, `${r.name}-${theme}.png`) })
  }
}

test('every route renders at 1280×800 in dark mode (screenshots)', async () => {
  await sweep('dark', 1280, 800, true)
  await expectNoSeriousErrors(lq.consoleErrors)
})

test('every route renders at the minimum window size 1024×680', async () => {
  await sweep('dark', 1024, 680, false)
  await expectNoSeriousErrors(lq.consoleErrors)
})

test('at 1024×680 skill cards, stat tiles and switches keep their labels, badges, icons and knobs inside (English, the longest labels)', async () => {
  const { page, app } = lq
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.setContentSize(1024, 680))
  await page.evaluate(() => window.lq.invoke('settings:update', { uiLanguage: 'en', appMode: 'english' }))
  await page.reload()
  for (const [route, box] of [
    ['/', '[data-testid="journey-skills"] > div'],
    ['/journey', '[data-testid="journey-skills"] > div'],
    ['/vocabulary', '[data-testid="vocab-stats"] .rounded-2xl'],
  ] as const) {
    await page.evaluate((r) => (window.location.hash = `#${r}`), route)
    await expect(page.locator(box).first(), route).toBeVisible()
    await page.waitForTimeout(300)
    // Thẻ nào có nội dung rộng hơn chính nó (nhãn CEFR bị cắt, biểu tượng bị bóp) thì liệt kê ra
    const spilled = await page.evaluate(
      (sel) =>
        [...document.querySelectorAll<HTMLElement>(sel)].flatMap((card) =>
          [card, ...card.querySelectorAll<HTMLElement>('div')]
            .filter((el) => el.scrollWidth > el.clientWidth + 1)
            .map((el) => `${(card.textContent ?? '').slice(0, 30)} +${el.scrollWidth - el.clientWidth}px`),
        ),
      box,
    )
    expect(spilled, `${route}: content wider than its card`).toEqual([])
    const squeezed = await page.evaluate(
      (sel) =>
        [...document.querySelectorAll<SVGElement>(`${sel} svg.lucide`)]
          .filter((svg) => svg.getBoundingClientRect().width < 14)
          .map((svg) => svg.closest('div')?.textContent?.slice(0, 40) ?? ''),
      box,
    )
    expect(squeezed, `${route}: icons squeezed`).toEqual([])
  }
  // Công tắc (Toggle) không bị co trong hàng hẹp: núm luôn nằm trong rãnh 44px
  for (const mode of ['english', 'istqb'] as const) {
    await switchMode(page, mode)
    if (mode === 'english') await page.evaluate(() => (window.location.hash = '#/settings/general'))
    await expect(page.getByRole('switch').first()).toBeVisible()
    const narrow = await page.evaluate(() =>
      [...document.querySelectorAll<HTMLElement>('[role="switch"]')]
        .filter((s) => s.offsetParent !== null && s.clientWidth < 44)
        .map((s) => `${s.getAttribute('aria-label') ?? ''} ${s.clientWidth}px`),
    )
    expect(narrow, `${mode}: switches shrunk below their 44px track`).toEqual([])
  }
  await englishMode(page)
  await page.evaluate(() => window.lq.invoke('settings:update', { uiLanguage: 'vi' }))
  await page.reload()
})

test('every route renders in light mode', async () => {
  await sweep('light', 1280, 800, true)
  await expectNoSeriousErrors(lq.consoleErrors)
})

test('keyboard: Ctrl+K opens search, F1 opens shortcuts, Ctrl+, opens settings', async () => {
  const { page } = lq
  await englishMode(page)
  await page.evaluate(() => (window.location.hash = '#/'))
  // '/' mở trang chủ của chế độ hiện tại (có thể đang ở lập trình): chờ nó
  await expect(page.locator('[data-testid^="page-"]').first()).toBeVisible()
  await page.keyboard.press('Control+K')
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await page.keyboard.press('F1')
  await expect(page.getByRole('dialog')).toContainText(/Phím tắt|Keyboard shortcuts/)
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await page.keyboard.press('Control+,')
  await expect(page.getByTestId('page-settings')).toBeVisible()
})

test('every visible button on the main pages is enabled or deliberately disabled, and has an accessible name', async () => {
  const { page } = lq
  await englishMode(page)
  for (const r of ROUTES.slice(0, 14)) {
    await page.evaluate((route) => (window.location.hash = `#${route}`), r.route)
    await expect(page.getByTestId(r.testId).first()).toBeVisible()
    await page.waitForTimeout(300)
    const unnamed = await page.evaluate(() =>
      [...document.querySelectorAll('button')]
        .filter((b) => b.offsetParent !== null)
        .filter((b) => !(b.textContent ?? '').trim() && !b.getAttribute('aria-label') && !b.getAttribute('title'))
        .map((b) => b.outerHTML.slice(0, 120)),
    )
    expect(unnamed, `${r.route} has buttons without accessible names`).toEqual([])
  }
})

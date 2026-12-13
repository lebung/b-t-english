// PLAN UX 6.3 (máy tính): chuyển động và ngắt quãng.
// - Nhiệm vụ xong chỉ hiện toast, không bật hộp chúc mừng che màn hình (d-shell-ds-21); lên cấp/thành tích vẫn có hộp.
// - Windows bật "Giảm chuyển động" (Playwright reducedMotion: 'reduce'): không chuyển trang, hộp chúc mừng không
//   bung ra, không pháo giấy – kể cả hoạt ảnh chạy bằng JS (framer-motion), không chỉ CSS.
import { expect, test, type Page } from '@playwright/test'
import { launchApp, type LaunchedApp } from './fixtures'
import { completeOnboarding } from './helpers'

let lq: LaunchedApp

test.beforeAll(async () => {
  lq = await launchApp()
  await completeOnboarding(lq.page)
  await lq.page.evaluate(() => (window.location.hash = '#/'))
  await expect(lq.page.getByTestId('page-journey').first()).toBeVisible()
})

test.afterAll(async () => {
  await lq?.close()
})

const quest = {
  id: 9001,
  period: 'daily',
  periodKey: '2026-01-01',
  key: 'e2e-quest',
  metric: 'reviews',
  title: 'Review 15 cards',
  titleVi: 'Ôn 15 thẻ từ',
  target: 15,
  progress: 15,
  xpReward: 20,
  completedAt: new Date().toISOString(),
  route: '/vocabulary/review',
}

// Gửi phần thưởng như main gửi sau một hoạt động
async function pushReward(reward: Record<string, unknown>) {
  await lq.app.evaluate(({ BrowserWindow }, r) => {
    BrowserWindow.getAllWindows()[0]?.webContents.send('lq:push', 'reward', r)
  }, reward)
}

// Mở route rồi theo dõi 15 khung hình: lớp bọc trang có lúc mờ không (chuyển trang), và phần tử nào có mặt từ khung 4
// mà style còn đổi giữa khung 9 và 14 (đang chuyển động: transform, opacity, chiều cao cột biểu đồ…)
async function watchRoute(page: Page, route: string) {
  return page.evaluate(async (r) => {
    const frame = () => new Promise((res) => requestAnimationFrame(res))
    const snapshot = () =>
      new Map([...document.querySelectorAll('#main-scroll *')].map((el) => [el, el.getAttribute('style') ?? '']))
    window.location.hash = `#${r}`
    const opacities: number[] = []
    const shots: Map<Element, string>[] = []
    for (let i = 0; i < 15; i++) {
      await frame()
      const wrap = document.querySelector('#main-scroll > div')
      if (wrap) opacities.push(Number(getComputedStyle(wrap).opacity))
      if (i === 4 || i === 9 || i === 14) shots.push(snapshot())
    }
    const [early = new Map(), mid = new Map(), late = new Map()] = shots
    const moving = [...late]
      .filter(([el, s]) => early.has(el) && mid.has(el) && mid.get(el) !== s)
      .map(([el, s]) => `${el.tagName}.${String(el.getAttribute('class')).slice(0, 40)}: ${mid.get(el)} → ${s}`)
    return { faded: opacities.some((o) => o < 1), moving }
  }, route)
}

// Hộp chúc mừng ở khung hình đầu tiên nó có mặt và vài khung sau: nền đã đậm hẳn, thẻ không đổi transform
async function watchCelebration(page: Page) {
  return page.evaluate(async () => {
    const frame = () => new Promise((res) => requestAnimationFrame(res))
    for (let i = 0; i < 120 && !document.querySelector('[data-testid="reward-card"]'); i++) await frame()
    const card = document.querySelector<HTMLElement>('[data-testid="reward-card"]')
    const backdrop = document.querySelector<HTMLElement>('[data-testid="reward-backdrop"]')
    if (!card || !backdrop) return null
    const first = { transform: card.style.transform, opacity: Number(getComputedStyle(backdrop).opacity) }
    for (let i = 0; i < 6; i++) await frame()
    return {
      first,
      later: { transform: card.style.transform, opacity: Number(getComputedStyle(backdrop).opacity) },
      confetti: document.querySelectorAll('[data-testid="reward-confetti"]').length,
    }
  })
}

test('a finished quest only shows a small toast; a level-up still gets the celebration card', async () => {
  const { page } = lq
  await pushReward({ xpGained: 20, levelUp: null, questsCompleted: [quest], achievementsUnlocked: [] })
  const toast = page.locator('[aria-live="polite"]').getByText(/Xong nhiệm vụ: Ôn 15 thẻ từ|Quest complete: Review 15 cards/)
  await expect(toast).toBeVisible()
  await expect(page.getByTestId('reward-continue')).toHaveCount(0)
  // Trang bên dưới vẫn bấm được: không có lớp phủ
  await expect(page.getByTestId('reward-backdrop')).toHaveCount(0)

  // Lên cấp kèm nhiệm vụ: hộp chúc mừng liệt kê cả nhiệm vụ
  await pushReward({ xpGained: 40, levelUp: 4, questsCompleted: [quest], achievementsUnlocked: [] })
  await expect(page.getByTestId('reward-continue')).toBeVisible()
  await expect(page.getByTestId('reward-card')).toContainText(/Ôn 15 thẻ từ|Review 15 cards/)
  // Chuyển động bình thường: có pháo giấy
  await expect(page.getByTestId('reward-confetti')).toHaveCount(1)
  await page.waitForTimeout(450)
  await page.getByTestId('reward-continue').click()
  await expect(page.getByTestId('reward-backdrop')).toHaveCount(0)
})

test('with normal motion, switching to a focus screen fades the page in (control for the reduced-motion test)', async () => {
  const { page } = lq
  await page.evaluate(() => (window.location.hash = '#/settings/about'))
  await expect(page.getByTestId('page-settings')).toBeVisible()
  const run = await watchRoute(page, '/code/cert/mock/run')
  expect(run.faded).toBe(true)
  // Về trang đầu (của chế độ Lập trình vừa chuyển sang) rồi chờ lần mờ dần này xong, để test sau không đo nhầm nó.
  await page.evaluate(() => (window.location.hash = '#/'))
  await page.waitForTimeout(150)
  await expect
    .poll(() => page.evaluate(() => getComputedStyle(document.querySelector('#main-scroll > div') as Element).opacity))
    .toBe('1')
})

test("Windows 'Reduce motion' (reducedMotion: 'reduce'): no page transition, no animated celebration", async () => {
  const { page } = lq
  await page.emulateMedia({ reducedMotion: 'reduce' })
  expect(await page.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches)).toBe(true)

  // Chuyển trang (đổi khung app → tập trung) và vào các trang có hoạt ảnh JS: không mờ dần, không gì đang chuyển động
  for (const route of ['/code/cert/mock/run', '/', '/game', '/vocabulary', '/grammar', '/cinema']) {
    await page.evaluate(() => (window.location.hash = '#/settings/about'))
    await expect(page.getByTestId('page-settings')).toBeVisible()
    const run = await watchRoute(page, route)
    expect(run.faded, `${route} fades in with Reduce motion on`).toBe(false)
    expect(run.moving, `${route} still animates with Reduce motion on`).toEqual([])
  }

  // Hộp chúc mừng hiện thẳng: nền đậm ngay khung đầu, thẻ không phóng to, không pháo giấy
  await page.evaluate(() => (window.location.hash = '#/'))
  await expect(page.getByTestId('page-journey').first()).toBeVisible()
  await pushReward({ xpGained: 40, levelUp: 5, questsCompleted: [], achievementsUnlocked: [] })
  const seen = await watchCelebration(page)
  expect(seen).not.toBeNull()
  expect(seen?.first.opacity).toBe(1)
  expect(seen?.later.transform).toBe(seen?.first.transform)
  expect(seen?.first.transform ?? '').not.toMatch(/scale\(0\.\d/)
  expect(seen?.confetti).toBe(0)
  await page.waitForTimeout(450)
  await page.getByTestId('reward-continue').click()
  // Đóng cũng không có hoạt ảnh: lớp phủ đi ngay
  await expect(page.getByTestId('reward-backdrop')).toHaveCount(0, { timeout: 300 })

  await page.emulateMedia({ reducedMotion: 'no-preference' })
})

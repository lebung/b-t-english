// Chuyển động và ngắt quãng (PLAN UX 6.3): đổi trang có hiệu ứng mờ dần nhẹ (chỉ opacity, ≤ 200ms); hệ thống bật
// "Giảm chuyển động" (reducedMotion: 'reduce') thì không có chuyển trang – cả hoạt ảnh chạy bằng JS (Web Animations)
// lẫn CSS (Sheet trượt lên), cuộn không mượt. Bản điện thoại không có hộp chúc mừng toàn màn hình nên không có gì
// để chờ hay tắt ở phần đó.
import type { BrowserContext, Page } from '@playwright/test'
import { expect, test } from './phone'

// Ghi lại mọi lần gọi Element.animate (hiệu ứng JS) trước khi app chạy
async function recordAnimate(context: BrowserContext) {
  await context.addInitScript(() => {
    const log: { tag: string; duration: unknown; frames: string }[] = []
    ;(window as unknown as { __anims: typeof log }).__anims = log
    const real = Element.prototype.animate
    Element.prototype.animate = function (this: Element, frames, opts) {
      log.push({
        tag: this.tagName.toLowerCase(),
        duration: typeof opts === 'number' ? opts : opts?.duration,
        frames: JSON.stringify(frames),
      })
      return real.call(this, frames, opts)
    }
  })
}
const anims = (page: Page) =>
  page.evaluate(() => (window as unknown as { __anims: { tag: string; duration: unknown; frames: string }[] }).__anims)

// Thời lượng hoạt ảnh CSS (giây) của phần tử
const cssDuration = (page: Page, testId: string) =>
  page.getByTestId(testId).evaluate((el) => parseFloat(getComputedStyle(el).animationDuration))

test.describe('chuyển động bình thường', () => {
  test('đổi trang: <main> mờ dần vào, chỉ opacity, ngắn; lần mở đầu không có', async ({ phone, context }) => {
    await recordAnimate(context)
    const { page } = phone
    await phone.open('/')
    expect(await anims(page)).toEqual([])
    await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Học' }).click()
    await expect(page).toHaveURL(/#\/learn$/)
    const log = await anims(page)
    expect(log).toHaveLength(1)
    expect(log[0]!.tag).toBe('main')
    expect(Number(log[0]!.duration)).toBeLessThanOrEqual(200)
    expect(log[0]!.frames).not.toContain('transform')
    // Sheet vẫn trượt lên như cũ
    await phone.go('/')
    await page.getByTestId('mode-switch').click()
    await expect(page.getByTestId('sheet')).toBeVisible()
    expect(await cssDuration(page, 'sheet')).toBeGreaterThan(0.1)
    expect(phone.errors).toEqual([])
  })
})

test.describe('giảm chuyển động', () => {
  test.use({ reducedMotion: 'reduce' })

  test('không chuyển trang, Sheet không trượt, đóng ngay; cuộn không mượt', async ({ phone, context }) => {
    await recordAnimate(context)
    const { page } = phone
    await phone.open('/')
    const nav = page.getByRole('navigation', { name: 'Main' })
    for (const tab of ['Học', 'Ôn thẻ', 'Tiến độ', 'Hôm nay']) {
      await nav.getByRole('link', { name: tab }).click()
      await expect(nav.getByRole('link', { name: tab })).toHaveAttribute('aria-current', 'page')
    }
    await phone.go('/istqb')
    await expect(page.locator('header h1')).toBeVisible()
    expect(await anims(page)).toEqual([])
    // Không còn hoạt ảnh nào chạy trên <main> (cả CSS lẫn JS)
    expect(await page.locator('main').evaluate((el) => el.getAnimations().length)).toBe(0)

    // Sheet: hoạt ảnh CSS tức thì, đóng là gỡ ngay (không chờ 140ms của hiệu ứng trượt xuống)
    await page.getByTestId('mode-switch').click()
    const sheet = page.getByTestId('sheet')
    await expect(sheet).toBeVisible()
    expect(await cssDuration(page, 'sheet')).toBeLessThanOrEqual(0.001)
    await page.keyboard.press('Escape')
    await expect(sheet).toHaveCount(0, { timeout: 100 })

    // Cuộn: CSS không mượt
    expect(await page.locator('main').evaluate((el) => getComputedStyle(el).scrollBehavior)).toBe('auto')
    expect(phone.errors).toEqual([])
  })
})

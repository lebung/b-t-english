// Cỡ chữ người học chọn (PLAN UX 1.2, tiêu chí GĐ1b): "Rất lớn" ở khổ 320 không tràn ngang, nhãn tab không bị cắt,
// ActionBar vẫn thấy; "Nhỏ" không đưa vùng chạm dưới 44px hay chữ dưới 12px.
import { expect, test } from './phone'
import type { Page } from '@playwright/test'

const SCREENS = ['/', '/istqb', '/code', '/vocab/levels', '/grammar/gr-to-be', '/speaking/pronunciation/m1-theory', '/settings']
const BAR_SCREENS = ['/vocab/levels', '/grammar/gr-to-be', '/speaking/pronunciation/m1-theory']

// Phần tử lòi ra ngoài khung (để báo lỗi dễ đọc)
const overflow = (page: Page) =>
  page.evaluate(() => {
    const vw = document.documentElement.clientWidth
    const main = document.querySelector('main')
    const out: string[] = []
    if (document.documentElement.scrollWidth > vw + 1) out.push(`document ${document.documentElement.scrollWidth}>${vw}`)
    if (main && main.scrollWidth > main.clientWidth + 1) out.push(`main ${main.scrollWidth}>${main.clientWidth}`)
    for (const el of Array.from(document.querySelectorAll('body *'))) {
      const r = el.getBoundingClientRect()
      if (r.width && r.right > vw + 1 && !el.closest('[data-hscroll], .overflow-x-auto'))
        out.push(`${el.tagName.toLowerCase()} "${(el.textContent ?? '').trim().slice(0, 30)}" right=${Math.round(r.right)}`)
      if (out.length > 8) break
    }
    return out
  })

// Nhãn thanh tab bị cắt (chữ rộng hơn ô)
const cutTabs = (page: Page) =>
  page.evaluate(() =>
    Array.from(document.querySelectorAll('nav[aria-label="Main"] a span:last-child'))
      .filter((el) => el.scrollWidth > el.clientWidth + 1)
      .map((el) => el.textContent ?? ''),
  )

test.describe('Rất lớn ở 320', () => {
  test.use({ viewport: { width: 320, height: 568 } })
  for (const route of SCREENS) {
    test(`${route}: không tràn ngang, nhãn tab đủ chữ`, async ({ phone }) => {
      await phone.open(route, { fontScale: 1.3 })
      await expect(phone.page.locator('main')).not.toBeEmpty()
      expect(await overflow(phone.page)).toEqual([])
      expect(await cutTabs(phone.page)).toEqual([])
      if (BAR_SCREENS.includes(route)) {
        const bar = phone.page.getByTestId('action-bar')
        await expect(bar).toBeVisible()
        const box = (await bar.boundingBox())!
        const nav = (await phone.page.getByRole('navigation', { name: 'Main' }).boundingBox())!
        expect(Math.abs(box.y + box.height - nav.y)).toBeLessThanOrEqual(1)
      }
    })
  }
})

test.describe('Nhỏ ở 390', () => {
  for (const route of SCREENS) {
    test(`${route}: vùng chạm của control dùng chung ≥ 44px, chữ ≥ 12px`, async ({ phone }) => {
      await phone.open(route, { fontScale: 0.9 })
      await expect(phone.page.locator('main')).not.toBeEmpty()
      const bad = await phone.page.evaluate(() => {
        const out: string[] = []
        const sel = 'header button, header a, [data-variant], [data-tap], .tap-target, [data-testid="action-bar"] button'
        for (const el of Array.from(document.querySelectorAll(sel))) {
          const r = el.getBoundingClientRect()
          if (!r.width || !r.height) continue
          if (Math.round(r.width) < 44 || Math.round(r.height) < 44)
            out.push(`${(el.getAttribute('aria-label') || el.textContent || el.tagName).trim().slice(0, 30)} ${Math.round(r.width)}×${Math.round(r.height)}`)
        }
        for (const el of Array.from(document.querySelectorAll('main *'))) {
          if (!el.childNodes.length || !Array.from(el.childNodes).some((n) => n.nodeType === 3 && n.textContent!.trim())) continue
          const fs = parseFloat(getComputedStyle(el).fontSize)
          if (fs < 12 && el.getBoundingClientRect().width) out.push(`chữ ${fs}px: ${el.textContent!.trim().slice(0, 30)}`)
        }
        return out.slice(0, 15)
      })
      expect(bad).toEqual([])
    })
  }
})

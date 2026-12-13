// Quét theo cỡ, giao diện và ngôn ngữ (PLAN UX 6.5): bộ mở rộng của bảng ma trận chụp điện thoại – sáng 320×568,
// tiếng Anh 390×844, cỡ chữ "Rất lớn" 1,3 ở 320 (mọi route, rộng hơn bộ cỡ chữ của ma trận) – không có gì tràn ngang ra ngoài khung trên mọi route.
// Phần tử nằm trong vùng cuộn ngang có chủ đích ([data-hscroll], overflow-x auto/scroll) không tính.
import type { Page } from '@playwright/test'
import { expect, test, type Phone } from './phone'
import { ROUTES } from './routes'

function overflow(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const vw = document.documentElement.clientWidth
    const out: string[] = []
    const where = location.hash
    if (document.documentElement.scrollWidth > vw + 1) out.push(`${where} document ${document.documentElement.scrollWidth}>${vw}`)
    const scroller = (el: Element) => {
      for (let p = el.parentElement; p; p = p.parentElement) {
        if (p.hasAttribute('data-hscroll')) return true
        const ox = getComputedStyle(p).overflowX
        if (ox === 'auto' || ox === 'scroll') return p !== document.documentElement && p !== document.body && p.tagName !== 'MAIN'
      }
      return false
    }
    for (const el of Array.from(document.querySelectorAll('body *'))) {
      const r = el.getBoundingClientRect()
      if (!r.width || !r.height || getComputedStyle(el).visibility === 'hidden') continue
      if ((r.right > vw + 1 || r.left < -1) && !scroller(el) && !el.closest('[aria-hidden="true"], .sr-only'))
        out.push(`${where} ${el.tagName.toLowerCase()} "${(el.textContent ?? '').trim().slice(0, 40)}" ${Math.round(r.left)}..${Math.round(r.right)}`)
      if (out.length > 12) break
    }
    return out
  })
}

async function sweep(phone: Phone, routes: string[]) {
  const all: string[] = []
  for (const route of routes) {
    await phone.go(route)
    await expect(phone.page.locator('main').first()).toBeVisible()
    await phone.page.waitForTimeout(400)
    all.push(...(await overflow(phone.page)))
  }
  return all
}

test.describe('sáng 320×568', () => {
  test.use({ viewport: { width: 320, height: 568 }, colorScheme: 'light' })
  for (const mode of ['english', 'istqb', 'code'] as const) {
    test(`${mode}: mọi route không tràn ngang`, async ({ phone }) => {
      test.setTimeout(240_000)
      await phone.open(ROUTES[mode][0] ?? '/', { theme: 'light' })
      expect(await sweep(phone, ROUTES[mode])).toEqual([])
    })
  }
})

test.describe('tiếng Anh 390×844', () => {
  for (const mode of ['english', 'istqb', 'code'] as const) {
    test(`${mode}: mọi route không tràn ngang`, async ({ phone }) => {
      test.setTimeout(240_000)
      await phone.open(ROUTES[mode][0] ?? '/', { lang: 'en' })
      expect(await sweep(phone, ROUTES[mode])).toEqual([])
    })
  }
})

// Cỡ chữ "Rất lớn" (1,3) ở 320: mọi route, không chỉ màn của bộ cỡ chữ – nút trong hàng (Luyện phần này, Nộp để chấm,
// Báo cáo đầy đủ), chip dài và hàng thư viện có ảnh từng đẩy chữ ra ngoài màn
test.describe('cỡ chữ Rất lớn 320×568', () => {
  test.use({ viewport: { width: 320, height: 568 } })
  for (const mode of ['english', 'istqb', 'code'] as const) {
    test(`${mode}: mọi route không tràn ngang`, async ({ phone }) => {
      test.setTimeout(240_000)
      await phone.open(ROUTES[mode][0] ?? '/', { fontScale: 1.3 })
      expect(await sweep(phone, ROUTES[mode])).toEqual([])
    })
  }
})

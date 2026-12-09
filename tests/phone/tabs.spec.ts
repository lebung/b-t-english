// Mỗi chế độ: mở trang đầu rồi lần lượt mọi tab của thanh tab dưới (PLAN UX 0.8)
import { expect, test } from './phone'

const MODES = [
  { mode: 'Tiếng Anh', home: '/', label: 'TIẾNG ANH' },
  { mode: 'ISTQB', home: '/istqb', label: 'ISTQB' },
  { mode: 'Lập trình', home: '/code', label: 'LẬP TRÌNH' },
]

for (const m of MODES) {
  test(`${m.mode}: trang đầu và các tab`, async ({ phone }) => {
    const { page } = phone
    await phone.open(m.home)
    await expect(page.getByTestId('mode-switch')).toContainText(m.label, { ignoreCase: true })
    const tabs = page.getByRole('navigation', { name: 'Main' }).getByRole('link')
    await expect(tabs).toHaveCount(5)
    // Tab đầu là trang chủ của chế độ và đang sáng
    await expect(tabs.first()).toHaveAttribute('aria-current', 'page')
    const labels = await tabs.allInnerTexts()
    for (let i = 0; i < labels.length; i++) {
      const label = labels[i]!.trim()
      await tabs.nth(i).click()
      await expect(tabs.nth(i)).toHaveAttribute('aria-current', 'page')
      // Tiêu đề trang là tên tab, vẫn ở đúng chế độ, nội dung đã hiện
      await expect(page.locator('header h1')).toHaveText(label)
      await expect(page.getByTestId('mode-switch')).toContainText(m.label, { ignoreCase: true })
      await expect(page.locator('main')).not.toBeEmpty()
      await expect(page.locator('main .animate-spin')).toHaveCount(0)
    }
    expect(phone.errors).toEqual([])
  })
}

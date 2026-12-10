// Thanh tab điện thoại theo bảng Q3 và chuyển hướng của trang đã gộp (PLAN UX 3.6): tab 1 "Hôm nay", tab 5 "Tiến độ"
// ở cả ba chế độ; Tiến độ ISTQB có trang con Lịch sử · Phân tích · Báo cáo; đường dẫn cũ vẫn mở đúng trang;
// tab Học ghi tiến độ từng mảng và giữ chỗ cuộn khi quay lại.
import type { Page } from '@playwright/test'
import { expect, test, type Phone } from './phone'

const tabsOf = (page: Page) =>
  page.getByRole('navigation', { name: 'Main' }).getByRole('link')

const LABELS = {
  english: ['Hôm nay', 'Học', 'Ôn thẻ', 'Gia sư', 'Tiến độ'],
  istqb: ['Hôm nay', 'Luyện thi', 'Bài học', 'Thuật ngữ', 'Tiến độ'],
  code: ['Hôm nay', 'Khóa Java', 'Bài OCP', 'Luyện tập', 'Tiến độ'],
}

for (const [mode, home] of [
  ['english', '/'],
  ['istqb', '/istqb'],
  ['code', '/code'],
] as const) {
  test(`${mode}: nhãn thanh tab đúng bảng Q3`, async ({ phone }) => {
    await phone.open(home)
    await expect(tabsOf(phone.page)).toHaveText(LABELS[mode])
  })
}

// Tab đang sáng và tiêu đề header của một đường dẫn
async function expectTab(phone: Phone, route: string, tab: string, url: RegExp) {
  await phone.go(route)
  await expect(phone.page).toHaveURL(url)
  await expect(tabsOf(phone.page).filter({ hasText: tab })).toHaveAttribute('aria-current', 'page')
}

test('Tiếng Anh: /adventure/stats và /reports chuyển hướng, Tiến độ là Thống kê chi tiết', async ({ phone }) => {
  const { page } = phone
  await phone.open('/stats')
  await expect(page.locator('header h1')).toHaveText('Tiến độ')
  // Nội dung Thống kê chi tiết và khối theo ngày, tuần, tháng của trang Thống kê cũ
  await expect(page.getByText('Số phút mỗi ngày')).toBeVisible()
  await expect(page.getByTestId('stats-period')).toBeAttached()
  await expectTab(phone, '/adventure/stats', 'Tiến độ', /#\/stats$/)
  await phone.go('/reports')
  await expect(page).toHaveURL(/#\/coach\/reports$/)
  await expect(page.getByRole('navigation', { name: 'Huấn luyện AI' })).toBeVisible()
  // Phiêu lưu mở Thống kê ở tab Tiến độ
  await phone.go('/adventure')
  await page.getByRole('link', { name: 'Tiến độ' }).first().click()
  await expect(page).toHaveURL(/#\/stats$/)
  expect(phone.errors).toEqual([])
})

test('ISTQB: Tiến độ có trang con Lịch sử · Phân tích · Báo cáo, đường dẫn cũ sáng đúng tab', async ({ phone }) => {
  const { page } = phone
  await phone.open('/istqb/history')
  await expect(page.locator('header h1')).toHaveText('Tiến độ')
  const sub = page.getByTestId('istqb-progress-tabs').getByRole('link')
  await expect(sub).toHaveText(['Lịch sử', 'Phân tích', 'Báo cáo'])
  await expect(sub.first()).toHaveAttribute('aria-current', 'page')
  await sub.nth(1).click()
  await expect(page).toHaveURL(/#\/istqb\/dashboard$/)
  await expect(page.locator('header h1')).toHaveText('Tiến độ')
  await expect(sub.nth(1)).toHaveAttribute('aria-current', 'page')
  await sub.nth(2).click()
  await expect(page).toHaveURL(/#\/istqb\/reports$/)
  await expect(page.getByTestId('page-istqb-reports')).toBeVisible()
  // Trang con của tab không có nút quay lại
  await expect(page.getByRole('button', { name: 'Quay lại' })).toHaveCount(0)

  await expectTab(phone, '/istqb/dashboard?tab=gaps', 'Tiến độ', /tab=gaps$/)
  await expectTab(phone, '/istqb/result/0', 'Tiến độ', /result/)
  await expectTab(phone, '/istqb/bank', 'Luyện thi', /bank$/)
  await expectTab(phone, '/istqb/tutor', 'Hôm nay', /tutor$/)
  expect(phone.errors).toEqual([])
})

test('ISTQB: Ngân hàng câu hỏi mở từ Luyện thi, quay lại về Luyện thi', async ({ phone }) => {
  const { page } = phone
  await phone.open('/istqb/practice')
  await page.getByTestId('istqb-practice-bank').getByRole('link').click()
  await expect(page).toHaveURL(/#\/istqb\/bank$/)
  await expect(page.locator('header h1')).toHaveText('Ngân hàng câu hỏi')
  await page.getByRole('button', { name: 'Quay lại' }).click()
  await expect(page).toHaveURL(/#\/istqb\/practice$/)
})

test('Tab Học: tiến độ từng mảng, mô tả không bị cắt ở 320, giữ chỗ cuộn khi quay lại', async ({ phone }) => {
  const { page } = phone
  await page.setViewportSize({ width: 320, height: 568 })
  await phone.open('/learn')
  const rows = page.locator('main a[data-testid^="hub-"]')
  await expect(rows.first()).toBeVisible()
  // Mỗi mảng một dòng tiến độ; Kế hoạch 12 tuần và Phiêu lưu có lối vào, Báo cáo không còn là mục riêng
  expect(await page.getByTestId('hub-progress').count()).toBe(await rows.count())
  await expect(page.getByTestId('hub-journey-roadmap')).toBeVisible()
  await expect(page.getByTestId('hub-reports')).toHaveCount(0)
  // Mô tả xuống dòng, không có chữ bị cắt (scrollWidth > clientWidth)
  const cut = await rows.evaluateAll((els) =>
    els.flatMap((el) => [...el.querySelectorAll('span')].filter((s) => s.scrollWidth > s.clientWidth + 1).length),
  )
  expect(cut.every((n) => n === 0)).toBe(true)

  const main = page.locator('main')
  await main.evaluate((m) => m.scrollTo({ top: 400 }))
  await expect.poll(() => main.evaluate((m) => m.scrollTop)).toBeGreaterThan(300)
  // Bấm tự cuộn mục vào tầm nhìn: đưa mục vào tầm nhìn trước rồi mới đọc chỗ cuộn
  await page.getByTestId('hub-ielts').scrollIntoViewIfNeeded()
  const before = await main.evaluate((m) => m.scrollTop)
  expect(before).toBeGreaterThan(0)
  await page.getByTestId('hub-ielts').click()
  await expect(page).toHaveURL(/#\/ielts/)
  await page.goBack()
  await expect(page).toHaveURL(/#\/learn$/)
  await expect.poll(() => main.evaluate((m) => m.scrollTop)).toBe(before)
})

test('Hôm nay: lối vào Kế hoạch 12 tuần', async ({ phone }) => {
  const { page } = phone
  await phone.open('/')
  await page.getByTestId('today-plan12w').getByRole('link').click()
  await expect(page).toHaveURL(/#\/journey\/roadmap/)
})

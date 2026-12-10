// Trang chủ ISTQB trên điện thoại (PLAN UX 2.3): màn đầu ở 390×844 gồm Việc tiếp theo, hàng trạng thái
// (ngày thi · hôm nay · mức sẵn sàng · Sửa) và dòng "Yếu nhất…"; chi tiết chương, K, LO ở Phân tích; số liệu
// duyệt câu ở Ngân hàng câu hỏi; "Nên làm tiếp" của mức sẵn sàng là nút.
import { expect, test, type Phone } from './phone'

// Mở với chế độ ISTQB đã ghi sẵn ở máy và tài khoản: app không phải đẩy dòng account_prefs đổi chế độ trước khi
// kéo về (lần đẩy đó mang hồ sơ mặc định và đè hồ sơ của bộ dữ liệu – xem báo cáo 2.3, đề xuất ngoài phạm vi)
const UI = { lang: 'vi', theme: 'dark', mode: 'istqb' }
const openIstqb = (phone: Phone, route: string) =>
  phone.open(route, { local: { 'lq.prefs': JSON.stringify(UI) }, prefs: { ui: UI } })

test('ISTQB trang chủ: màn đầu 390×844 có Việc tiếp theo, hàng trạng thái và dòng Yếu nhất; chi tiết rời trang chủ', async ({
  phone,
}) => {
  const { page } = phone
  await openIstqb(phone, '/istqb')
  const next = page.getByTestId('istqb-next')
  const row = page.getByTestId('today-istqb')
  const weakest = page.getByTestId('istqb-weakest')
  await expect(row).toBeVisible()
  // Thứ tự khối 1 → 2 → 4, cả ba nằm trong màn đầu (trên thanh tab)
  const [a, b, c] = await Promise.all([next.boundingBox(), row.boundingBox(), weakest.boundingBox()])
  expect(a!.y).toBeLessThan(b!.y)
  expect(b!.y).toBeLessThan(c!.y)
  expect(c!.y + c!.height).toBeLessThanOrEqual(844 - 64)
  // Hàng trạng thái: ngày thi, số câu hôm nay, mức sẵn sàng
  await expect(page.getByTestId('status-date-istqb')).toHaveText(/^Thi \d{2}\/\d{2} · còn \d+ ngày$/)
  await expect(page.getByTestId('status-today-istqb')).toHaveText(/^Hôm nay \d+\/10 câu$/)
  await expect(page.getByTestId('istqb-readiness')).not.toHaveText(/Chưa đủ dữ liệu/)
  await expect(weakest).toHaveText(/Yếu nhất: Chương \d · \d+%/)
  // Lối vào nằm dưới dòng Yếu nhất; các khối chi tiết không còn ở trang chủ
  const entries = (await page.getByTestId('istqb-entries').boundingBox())!
  expect(entries.y).toBeGreaterThan(c!.y)
  await expect(page.getByText('Tiến độ theo chương')).toHaveCount(0)
  await expect(page.getByText('Theo cấp độ câu hỏi (K1–K3)')).toHaveCount(0)
  await expect(page.getByTestId('istqb-bank-stats')).toHaveCount(0)
  await expect(page.getByTestId('istqb-recent')).toBeVisible()
  // Dòng Yếu nhất mở Phân tích ở tab Theo chương/LO (PLAN UX 2.7: Phân tích chia 3 tab)
  await weakest.click()
  await expect(page).toHaveURL(/#\/istqb\/dashboard\?tab=chapters$/)
  await expect(page.getByTestId('page-istqb-dashboard')).toBeVisible()
  await expect(page.getByRole('tab', { name: 'Theo chương/LO' })).toHaveAttribute('aria-selected', 'true')
  expect(phone.errors).toEqual([])
})

test('ISTQB trang chủ: Sửa mở Sheet đặt ngày thi và mục tiêu ngày', async ({ phone }) => {
  const { page } = phone
  await openIstqb(phone, '/istqb')
  await page.getByTestId('status-edit-istqb').click()
  const sheet = page.getByTestId('status-sheet-istqb')
  await expect(sheet).toBeVisible()
  await sheet.getByText('20 câu', { exact: true }).click()
  await page.getByTestId('setup-save-istqb').click()
  await expect(sheet).toHaveCount(0)
  await expect(page.getByTestId('status-today-istqb')).toHaveText(/^Hôm nay \d+\/20 câu$/)
  expect(phone.errors).toEqual([])
})

test('ISTQB trang chủ: mức sẵn sàng mở Sheet, "Nên làm tiếp" là nút dẫn tới việc', async ({ phone }) => {
  const { page } = phone
  await openIstqb(phone, '/istqb')
  await page.getByTestId('istqb-readiness-open').click()
  const detail = page.getByTestId('istqb-readiness-detail')
  await expect(detail).toBeVisible()
  const actions = detail.getByTestId('istqb-readiness-actions').getByRole('button')
  expect(await actions.count()).toBeGreaterThan(0)
  const first = actions.first()
  const kind = await first.getAttribute('data-kind')
  await first.click()
  await expect(detail).toHaveCount(0)
  await expect(page).toHaveURL(
    kind === 'lesson'
      ? /#\/istqb\/learn\/FL-/
      : kind === 'diagnose'
        ? /#\/istqb\/practice(\?diag=FL-.*)?$/
        : /#\/istqb\/practice$/,
  )
  expect(phone.errors).toEqual([])
})

test('ISTQB trang chủ 320: hàng trạng thái không tràn ngang, mục không bị bẻ giữa chừng', async ({ phone }) => {
  const { page } = phone
  await page.setViewportSize({ width: 320, height: 568 })
  await openIstqb(phone, '/istqb')
  const row = page.getByTestId('today-istqb')
  await expect(row).toBeVisible()
  expect(await row.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true)
  for (const id of ['status-date-istqb', 'status-today-istqb']) {
    const h = await page.getByTestId(id).evaluate((el) => el.getBoundingClientRect().height)
    expect(h).toBeLessThan(40)
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  expect(phone.errors).toEqual([])
})

test('ISTQB Ngân hàng câu hỏi: nhận khối số liệu duyệt câu từ trang chủ', async ({ phone }) => {
  const { page } = phone
  await openIstqb(phone, '/istqb/bank')
  const stats = page.getByTestId('istqb-bank-stats')
  await expect(stats.locator('dd')).toHaveCount(4)
  await expect(stats).toContainText('Chờ duyệt')
  expect(phone.errors).toEqual([])
})

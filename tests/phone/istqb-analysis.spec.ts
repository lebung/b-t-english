// Phân tích, Lịch sử, Ngân hàng câu hỏi ISTQB trên điện thoại (PLAN UX 2.7): Phân tích chia 3 tab có mục lục
// nhảy phần, ô trống ghi "Chưa có dữ liệu", bảng LO ẩn LO chưa làm; Lịch sử cả hàng bấm được, hàng lọc FilterBar,
// chưa có bài thì không hiện lọc và so sánh; Ngân hàng mở tab có câu.
import { expect, test } from './phone'

test('Phân tích: 3 tab Tổng quan · Theo chương/LO · Lỗ hổng, tab nằm trên địa chỉ, báo cáo AI là nút phụ ở cuối', async ({
  phone,
}) => {
  const { page } = phone
  await phone.open('/istqb/dashboard')
  const tabs = page.getByRole('tab')
  await expect(tabs).toHaveText([/^Tổng quan$/, /^Theo chương\/LO$/, /^Lỗ hổng\s*\d+$/])
  await expect(page.getByRole('tab', { name: 'Tổng quan' })).toHaveAttribute('aria-selected', 'true')
  // Tổng quan: mức sẵn sàng và xu hướng; không có bảng LO
  await expect(page.getByTestId('istqb-readiness')).toBeVisible()
  await expect(page.getByTestId('istqb-trend')).toBeVisible()
  await expect(page.getByTestId('istqb-lo-table')).toHaveCount(0)
  // Báo cáo AI không còn là nút chính đầu trang
  const report = page.getByTestId('istqb-report-gaps')
  expect(await report.getAttribute('data-variant')).not.toBe('primary')
  const [stats, rep] = await Promise.all([page.getByTestId('istqb-stats').boundingBox(), report.boundingBox()])
  expect(rep!.y).toBeGreaterThan(stats!.y)
  // Không còn ô số liệu chỉ có gạch ngang
  await expect(page.getByTestId('istqb-stats')).not.toContainText('–')
  await expect(page.getByTestId('istqb-behaviour')).not.toContainText('–')

  await page.getByRole('tab', { name: 'Theo chương/LO' }).click()
  await expect(page).toHaveURL(/#\/istqb\/dashboard\?tab=chapters$/)
  await expect(page.getByTestId('istqb-lo-table')).toBeVisible()
  await expect(page.getByTestId('istqb-readiness')).toHaveCount(0)
  // Bảng qua từng bài: ô chưa có số liệu là ô xám trống (chữ ẩn "Chưa có dữ liệu"), không có gạch ngang
  await expect(page.getByTestId('istqb-chapter-trend')).not.toContainText('–')
  await expect(page.getByTestId('istqb-topic-table')).not.toContainText('–')

  await page.getByRole('tab', { name: /^Lỗ hổng/ }).click()
  await expect(page).toHaveURL(/#\/istqb\/dashboard\?tab=gaps$/)
  await expect(page.getByTestId('istqb-critical')).toBeVisible()
  await expect(page.getByTestId('istqb-lo-trend')).toBeVisible()
  // Mỗi tab tối đa một nút chính
  expect(await page.locator('main [data-variant="primary"]').count()).toBeLessThanOrEqual(1)

  // Mở lại địa chỉ giữ đúng tab
  await phone.go('/istqb/dashboard?tab=gaps')
  await expect(page.getByRole('tab', { name: /^Lỗ hổng/ })).toHaveAttribute('aria-selected', 'true')
  expect(phone.errors).toEqual([])
})

test('Phân tích: mục lục nhảy phần đưa khối vào tầm nhìn, hàng tab và mục lục dính ở đầu', async ({ phone }) => {
  const { page } = phone
  await phone.open('/istqb/dashboard')
  const nav = page.getByTestId('jump-nav')
  await expect(nav.getByRole('button')).toHaveText([
    'Mức sẵn sàng',
    'Điểm qua các bài',
    'Hành vi làm bài',
    'Thuật ngữ',
    'Báo cáo',
  ])
  await nav.getByRole('button', { name: 'Thuật ngữ' }).click()
  const terms = page.getByTestId('istqb-dashboard-terminology')
  await expect(terms).toBeInViewport()
  // Khối đích nằm dưới phần dính, không bị che
  await expect
    .poll(async () => {
      const [n, t] = await Promise.all([page.getByTestId('istqb-analysis-nav').boundingBox(), terms.boundingBox()])
      return t!.y - (n!.y + n!.height)
    })
    .toBeGreaterThanOrEqual(0)
  // Phần dính vẫn thấy sau khi cuộn
  await expect(page.getByTestId('istqb-analysis-nav')).toBeInViewport()
  expect((await page.getByTestId('istqb-analysis-nav').boundingBox())!.y).toBeLessThan(140)
  expect(phone.errors).toEqual([])
})

test('Phân tích: bảng LO mặc định ẩn LO chưa làm, nút "Hiện N LO chưa làm" mở thêm đúng N dòng', async ({ phone }) => {
  const { page } = phone
  await phone.open('/istqb/dashboard?tab=chapters')
  const rows = page.getByTestId('istqb-lo-table').locator('li')
  await expect(rows.first()).toBeVisible()
  const shown = await rows.count()
  expect(shown).toBeGreaterThan(0)
  await expect(page.getByTestId('istqb-lo-table')).not.toContainText('Chưa làm')
  const toggle = page.getByTestId('istqb-lo-unattempted')
  const n = Number((await toggle.textContent())!.match(/Hiện (\d+) LO chưa làm/)![1])
  expect(shown + n).toBe(64)
  await toggle.click()
  await expect(rows).toHaveCount(64)
  await expect(toggle).toHaveText('Ẩn LO chưa làm')
  expect(phone.errors).toEqual([])
})

test('Phân tích ở 320: không tràn ngang ở cả ba tab', async ({ phone }) => {
  const { page } = phone
  await phone.open('/istqb/dashboard')
  await page.setViewportSize({ width: 320, height: 568 })
  for (const t of ['', '?tab=chapters', '?tab=gaps']) {
    await phone.go(`/istqb/dashboard${t}`)
    await expect(page.getByTestId('page-istqb-dashboard')).toBeVisible()
    // Đo sau khi dữ liệu đã dựng: bảng "qua từng bài" (ô trống có chữ sr-only) từng kéo rộng cả trang
    if (t === '?tab=chapters') await expect(page.getByTestId('istqb-chapter-trend')).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  }
  expect(phone.errors).toEqual([])
})

test('Lịch sử: cả hàng mở bài, tiêu đề cột "Thay đổi so với lần trước", hàng lọc mở Sheet', async ({ phone }) => {
  const { page } = phone
  await phone.open('/istqb/history')
  await expect(page.getByText('Thay đổi so với lần trước')).toBeVisible()
  await expect(page.getByText('Δ so với bài trước cùng loại')).toHaveCount(0)
  // Hàng lọc FilterBar: mở Sheet, lọc theo loại bài, nút ghi số bài
  await page.getByTestId('istqb-history-filter').click()
  const sheet = page.getByRole('dialog', { name: 'Lọc lịch sử' })
  await sheet.getByRole('button', { name: 'Đề chuẩn' }).click()
  await sheet.getByRole('button', { name: /^Xem \d+ bài$/ }).click()
  await expect(page.getByTestId('istqb-history-filter')).toHaveText('Lọc: Đề chuẩn')
  await page.getByLabel('Bỏ lọc').click()
  await expect(page.getByTestId('istqb-history-filter')).toHaveText('Lọc: mọi bài')
  // Bấm vào vùng ngày của hàng (không phải con số điểm) vẫn mở bài
  const row = page.getByTestId('istqb-history-row').first()
  const box = (await row.boundingBox())!
  await page.mouse.click(box.x + box.width * 0.6, box.y + box.height - 8)
  await expect(page).toHaveURL(/#\/istqb\/result\//)
  expect(phone.errors).toEqual([])
})

test('Lịch sử chưa có bài: không hiện hàng lọc và nút so sánh, trạng thái trống có nút', async ({ phone }) => {
  const { page } = phone
  await phone.open('/istqb/history', { dataset: 'empty' })
  await expect(page.getByText('Chưa có bài nào.', { exact: false })).toBeVisible()
  await expect(page.getByTestId('istqb-history-filter')).toHaveCount(0)
  await expect(page.getByTestId('istqb-first-vs-latest')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Làm bài đầu tiên' })).toBeVisible()
  expect(phone.errors).toEqual([])
})

test('Ngân hàng câu hỏi mở tab có câu (Chờ duyệt 0 → Đã duyệt)', async ({ phone }) => {
  const { page } = phone
  await phone.open('/istqb/bank')
  const approved = page.getByRole('tab', { name: /^Đã duyệt/ })
  await expect(approved).toHaveAttribute('aria-selected', 'true')
  await expect(page.getByRole('tab', { name: /^Chờ duyệt/ })).toHaveText(/Chờ duyệt\s*0/)
  await expect(page.getByText('Không còn câu chờ duyệt', { exact: false })).toHaveCount(0)
  // Trạng thái trống của tab rỗng có lối đi tiếp
  await page.getByRole('tab', { name: /^Chờ duyệt/ }).click()
  await page.getByRole('button', { name: /^Xem \d+ câu đã duyệt$/ }).click()
  await expect(approved).toHaveAttribute('aria-selected', 'true')
  expect(phone.errors).toEqual([])
})

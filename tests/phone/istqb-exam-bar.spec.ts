// Thanh đáy và nội dung màn làm bài ISTQB trên điện thoại (PLAN UX 2.5): luyện xem đáp án ngay có nút chính
// "Kiểm tra" → "Câu tiếp", "Bỏ qua" là nút phụ; câu cuối là "Nộp bài"; lưới câu có chú thích;
// đề chuẩn và đề mẫu không hiện LO, cấp K, chương và dòng nguồn câu trong lúc làm.
import { expect, test } from './phone'

test('ISTQB luyện xem đáp án ngay: Kiểm tra → Câu tiếp, Bỏ qua là nút phụ, câu cuối Nộp bài', async ({ phone }) => {
  const { page, fx } = phone
  const run = { ...fx.practice5, instant: true }
  await phone.open('/istqb/exam', { local: { [`lq.istqb.run.${fx.userId}`]: JSON.stringify(run) } })
  const bar = page.getByTestId('action-bar')
  const counter = page.getByTestId('exam-counter')
  const check = bar.getByTestId('exam-check')
  const skip = bar.getByRole('button', { name: 'Bỏ qua' })

  // Chưa chọn đáp án: "Kiểm tra" là nút chính nhưng tắt; "Bỏ qua" là nút phụ; không còn nút "Câu sau" màu nhấn
  await expect(check).toBeDisabled()
  await expect(check).toHaveAttribute('data-variant', 'primary')
  await expect(skip).toHaveAttribute('data-variant', 'ghost')
  await expect(bar.getByRole('button', { name: 'Câu sau' })).toHaveCount(0)
  // Đã có nút ở thanh đáy thì không lặp "Kiểm tra" trong nội dung
  await expect(page.locator('main').getByRole('button', { name: 'Kiểm tra' })).toHaveCount(0)

  // Chọn đủ đáp án, Kiểm tra: thẻ kết quả hiện và nằm trong tầm nhìn; nút chính thành "Câu tiếp"
  const items = fx.practice5!.items
  const options = page.locator('main button[aria-pressed]')
  for (let k = 0; k < items[0]!.select; k++) await options.nth(k).click()
  await expect(check).toBeEnabled()
  await check.click()
  const result = page.getByTestId('exam-instant-result')
  await expect(result).toBeInViewport()
  await expect(check).toHaveCount(0)
  await expect(skip).toHaveCount(0)
  const next = bar.getByTestId('exam-next')
  await expect(next).toHaveText('Câu tiếp')
  await expect(next).toHaveAttribute('data-variant', 'primary')
  await next.click()
  await expect(counter).toHaveText('2/5')

  // "Bỏ qua" sang câu sau khi chưa trả lời
  await skip.click()
  await expect(counter).toHaveText('3/5')

  // Lưới câu: chú thích 3 trạng thái và nút "Nộp bài"
  await counter.click()
  const grid = page.getByRole('dialog', { name: /câu đã làm/ })
  const legend = grid.getByTestId('exam-grid-legend')
  for (const t of ['Đã trả lời', 'Chưa trả lời', 'Đánh dấu']) await expect(legend).toContainText(t)
  await expect(grid.getByRole('button', { name: 'Nộp bài' })).toBeVisible()
  await grid.getByRole('button', { name: '5', exact: true }).click()

  // Câu cuối chưa kiểm tra: không có "Bỏ qua"; kiểm tra xong nút chính là "Nộp bài", mở hộp xác nhận
  await expect(counter).toHaveText('5/5')
  await expect(skip).toHaveCount(0)
  for (let k = 0; k < items[4]!.select; k++) await options.nth(k).click()
  await check.click()
  const finish = bar.getByTestId('exam-finish')
  await expect(finish).toHaveText('Nộp bài')
  await expect(finish).toHaveAttribute('data-variant', 'primary')
  await finish.click()
  await expect(page.getByRole('dialog', { name: 'Nộp bài?' })).toBeVisible()
  expect(phone.errors).toEqual([])
})

test('ISTQB luyện xem đáp án ngay ở 320: thanh đáy không tràn, nút đủ 44px', async ({ phone }) => {
  const { page, fx } = phone
  await page.setViewportSize({ width: 320, height: 568 })
  const run = { ...fx.practice5, instant: true }
  await phone.open('/istqb/exam', { local: { [`lq.istqb.run.${fx.userId}`]: JSON.stringify(run) } })
  const bar = page.getByTestId('action-bar')
  await expect(bar.getByTestId('exam-check')).toBeVisible()
  const fits = async () => {
    expect(await bar.evaluate((b) => b.scrollWidth <= b.clientWidth)).toBe(true)
    for (const b of await bar.getByRole('button').all()) {
      const r = (await b.boundingBox())!
      expect(r.height).toBeGreaterThanOrEqual(44)
      expect(r.width).toBeGreaterThanOrEqual(44)
      expect(r.x + r.width).toBeLessThanOrEqual(320)
      // Chữ trong nút không bị cắt
      expect(await b.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true)
    }
  }
  await fits()
  // Câu cuối sau khi kiểm tra: "Nộp bài"
  await page.getByTestId('exam-counter').click()
  await page.getByRole('dialog').getByRole('button', { name: '5', exact: true }).click()
  const options = page.locator('main button[aria-pressed]')
  for (let k = 0; k < fx.practice5!.items[4]!.select; k++) await options.nth(k).click()
  await bar.getByTestId('exam-check').click()
  await expect(bar.getByTestId('exam-finish')).toBeVisible()
  // Thẻ kết quả cuộn vào tầm nhìn, đầu thẻ không nằm dưới thanh đáy
  const top = async () => (await page.getByTestId('exam-instant-result').boundingBox())!.y
  const barTop = (await bar.boundingBox())!.y
  await expect.poll(top).toBeLessThan(barTop - 40)
  await fits()
  expect(phone.errors).toEqual([])
})

test('ISTQB đề mẫu (gói giả): bắt đầu từ Luyện thi, không hiện LO, cấp K, chương; câu cuối Nộp bài', async ({
  phone,
}) => {
  const { page } = phone
  await phone.open('/istqb/practice', { dataset: 'sample' })
  await page.getByTestId('istqb-start-sample-A').click()
  await expect(page).toHaveURL(/#\/istqb\/exam$/)
  await expect(page.getByTestId('focus-header').getByRole('heading', { level: 1 })).toHaveText(/mẫu/i)
  const main = page.locator('main')
  const counter = page.getByTestId('exam-counter')
  await expect(counter).toHaveText('1/2')
  // Không có chip LO (FL-x.y.z), cấp K, chương, không có dòng nguồn câu
  await expect(main).not.toContainText(/FL-\d/)
  await expect(main).not.toContainText(/Chương \d/)
  await expect(main.getByText(/^K[1-3]$/)).toHaveCount(0)
  await page.getByRole('button', { name: 'Câu sau' }).click()
  await expect(counter).toHaveText('2/2')
  // Câu chọn nhiều vẫn có chip trung tính "Chọn 2"
  await expect(main.getByText('Chọn 2', { exact: true })).toBeVisible()
  await expect(main).not.toContainText(/FL-\d/)
  await expect(page.getByTestId('action-bar').getByTestId('exam-finish')).toHaveText('Nộp bài')
  expect(phone.errors).toEqual([])
})

test('ISTQB đề chuẩn đang làm: không hiện LO, cấp K, chương trong lúc làm', async ({ phone }) => {
  const { page, fx } = phone
  await phone.open('/istqb/exam', { local: { [`lq.istqb.run.${fx.userId}`]: JSON.stringify(fx.running) } })
  const main = page.locator('main')
  await expect(page.locator('main button[aria-pressed]').first()).toBeVisible()
  await expect(main).not.toContainText(/FL-\d/)
  await expect(main).not.toContainText(/Chương \d/)
  await expect(main.getByText(/^K[1-3]$/)).toHaveCount(0)
  expect(phone.errors).toEqual([])
})

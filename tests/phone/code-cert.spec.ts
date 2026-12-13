// Luyện thi OCP trên điện thoại (PLAN UX 5.2): bộ làm bài chung với ISTQB (ExamKit), lượt luyện ở chế độ tập trung,
// "Làm tiếp" sau khi đổi tab, tổng kết có "Xem lại N câu sai"; thi thử dùng thanh đáy, lưới câu và hộp Nộp bài chung.
import type { Page } from '@playwright/test'
import { expect, test } from './phone'

// Chọn phương án cho tới khi "Kiểm tra" bấm được (câu một hay nhiều đáp án)
async function answer(page: Page) {
  const options = page.locator('main button[aria-pressed]')
  const check = page.getByTestId('exam-check')
  for (let k = 0; k < 4 && !(await check.isEnabled()); k++) await options.nth(k).click()
  await expect(check).toBeEnabled()
}

test('OCP luyện tập: nút bắt đầu trên thanh đáy, chế độ tập trung, làm tiếp sau khi đổi tab', async ({ phone }) => {
  const { page, fx } = phone
  const key = `lq.cert.practice.${fx.userId}`
  await phone.open('/code/practice')

  // "Bắt đầu 10 câu · Tất cả các mảng" trên ActionBar, thấy ngay ở màn đầu
  const start = page.getByTestId('action-bar').getByTestId('code-practice-start')
  await expect(start).toHaveText('Bắt đầu 10 câu · Tất cả các mảng')
  await expect(start).toBeInViewport()
  // Chọn 5 câu và một mảng: nút ghi đúng lựa chọn
  await page.getByRole('radio', { name: '5 câu' }).click()
  const areas = page.getByRole('radiogroup', { name: 'Mảng luyện' }).getByRole('radio')
  const second = areas.nth(1)
  const areaName = ((await second.locator('span').first().textContent()) ?? '').trim()
  await second.click()
  await expect(start).toHaveText(`Bắt đầu 5 câu · ${areaName}`)
  await start.click()

  // Chế độ tập trung: header thu gọn, không có thanh tab; thanh đáy chung với ISTQB
  await expect(page).toHaveURL(/#\/code\/practice\/run$/)
  await expect(page.getByTestId('focus-header')).toBeVisible()
  await expect(page.getByRole('navigation', { name: 'Main' })).toHaveCount(0)
  await expect(page.getByTestId('exam-counter')).toHaveText('1/5')
  await answer(page)
  await page.getByTestId('exam-check').click()
  await expect(page.getByTestId('code-practice-score')).toContainText('câu đã kiểm tra')
  await page.getByTestId('exam-next').click()
  await expect(page.getByTestId('exam-counter')).toHaveText('2/5')

  // Rời màn bằng cách khác (đổi sang trang đầu Lập trình): lượt vẫn được lưu
  await phone.go('/code')
  await expect(page.getByRole('navigation', { name: 'Main' })).toBeVisible()
  const saved = JSON.parse((await page.evaluate((k) => localStorage.getItem(k), key)) ?? 'null') as {
    index: number
    results: Record<string, boolean>
  }
  expect(saved.index).toBe(1)
  expect(Object.keys(saved.results)).toHaveLength(1)

  // Quay lại tab Luyện tập: "Làm tiếp (1/5)" là nút chính, mở lại đúng câu 2
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Luyện tập' }).click()
  const resume = page.getByTestId('code-practice-resume')
  await expect(resume).toHaveText('Làm tiếp (1/5)')
  await expect(resume).toHaveAttribute('data-variant', 'primary')
  await expect(
    page.locator('main [data-variant="primary"], [data-testid="action-bar"] [data-variant="primary"]'),
  ).toHaveCount(1)
  await resume.click()
  await expect(page.getByTestId('exam-counter')).toHaveText('2/5')

  // Kết thúc sớm: hộp Nộp bài liệt kê câu chưa kiểm tra; nộp thì sang trang tổng kết
  await page.getByTestId('exam-counter').click()
  await page.getByRole('dialog').getByRole('button', { name: 'Nộp bài' }).click()
  const sheet = page.getByRole('dialog', { name: 'Nộp bài?' })
  await expect(sheet.getByTestId('code-practice-submit-unanswered')).toContainText('chưa kiểm tra')
  await sheet.getByTestId('code-practice-submit').click()
  await expect(page).toHaveURL(/#\/code\/practice\/result$/)
  await expect(page.getByTestId('code-score')).toContainText('/5')
  // 4 câu bỏ qua: nút chính "Xem lại N câu sai" mở câu đầu tiên chưa đúng
  const review = page.getByTestId('code-review-wrong')
  await expect(review).toBeInViewport()
  await review.click()
  await expect(page.locator('[data-testid^="code-review-"] [aria-expanded="true"]')).toHaveCount(1)
  // Lượt đã xong: trang Luyện tập không còn "Làm tiếp"
  await phone.go('/code/practice')
  await expect(page.getByTestId('code-practice-start')).toHaveText(`Bắt đầu 10 câu · Tất cả các mảng`)
  expect(phone.errors).toEqual([])
})

test('OCP luyện tập: Thoát qua hộp thoại, hủy lượt thì xóa lượt đang dở', async ({ phone }) => {
  const { page, fx } = phone
  const key = `lq.cert.practice.${fx.userId}`
  await phone.open('/code/practice')
  await page.getByTestId('code-practice-start').click()
  await expect(page.getByTestId('exam-counter')).toHaveText('1/10')
  await page.getByTestId('focus-exit').click()
  const dialog = page.getByRole('dialog', { name: 'Thoát bài làm' })
  await dialog.getByTestId('exit-discard').click()
  await expect(page.getByTestId('exit-discard-confirm')).toContainText('vẫn được tính vào tiến độ')
  await page.getByTestId('exit-discard-confirm-button').click()
  await expect(page).toHaveURL(/#\/code\/practice$/)
  expect(await page.evaluate((k) => localStorage.getItem(k), key)).toBeNull()
  expect(phone.errors).toEqual([])
})

test('OCP thi thử: thanh đáy, lưới câu có chú thích, hộp Nộp bài chung, lưu và làm tiếp', async ({ phone }) => {
  const { page, fx } = phone
  const key = `lq.cert.run.${fx.userId}`
  await phone.open('/code/mock')
  await page.getByRole('button', { name: /Bắt đầu thi thử/ }).click()
  await expect(page).toHaveURL(/#\/code\/mock\/run$/)
  const run = JSON.parse((await page.evaluate((k) => localStorage.getItem(k), key)) ?? 'null') as {
    ids: string[]
  }
  expect(run.ids).toHaveLength(50)
  await expect(page.getByTestId('exam-counter')).toHaveText('1/50')
  await expect(page.getByTestId('exam-timer')).toBeVisible()
  await page.locator('main button[aria-pressed]').first().click()
  await page.getByRole('button', { name: 'Câu sau' }).click()
  await expect(page.getByTestId('exam-counter')).toHaveText('2/50')

  // Lưu và thoát, mở lại: làm tiếp ở câu chưa trả lời đầu tiên
  await page.getByTestId('focus-exit').click()
  await page.getByTestId('exit-save').click()
  await expect(page).toHaveURL(/#\/code\/mock$/)
  // "Làm tiếp" trên thanh đáy, thấy ngay dù danh sách 11 mảng dài (duyệt GĐ5)
  const resume = page.getByTestId('action-bar').getByRole('button', { name: /Làm tiếp/ })
  await expect(resume).toBeInViewport()
  await resume.click()
  await expect(page.getByTestId('exam-counter')).toHaveText('2/50')

  // Lưới câu: chú thích ba trạng thái; Nộp bài mở hộp chung có chip câu chưa trả lời
  await page.getByTestId('exam-counter').click()
  await expect(page.getByTestId('exam-grid-legend')).toBeVisible()
  await page.getByRole('dialog').getByRole('button', { name: 'Nộp bài' }).click()
  const sheet = page.getByRole('dialog', { name: 'Nộp bài?' })
  await expect(sheet.getByTestId('code-submit-unanswered')).toBeVisible()
  await sheet.getByTestId('code-submit').click()
  await expect(page).toHaveURL(/#\/code\/result\//)
  await expect(page.getByTestId('code-outcome')).toHaveText('Chưa đạt · cần 34/50')
  await expect(page.getByTestId('code-review-wrong')).toBeInViewport()
  expect(phone.errors).toEqual([])
})

test('OCP lịch sử: chạm một mảng mở Luyện tập với mảng đó đã chọn', async ({ phone }) => {
  const { page } = phone
  await phone.open('/code/history')
  const row = page.locator('main a[href*="/code/practice?area="]').first()
  const title = ((await row.locator('.font-semibold').first().textContent()) ?? '').trim()
  await row.click()
  await expect(page).toHaveURL(/#\/code\/practice\?area=/)
  await expect(page.getByTestId('code-practice-start')).toHaveText(`Bắt đầu 10 câu · ${title}`)
  expect(phone.errors).toEqual([])
})

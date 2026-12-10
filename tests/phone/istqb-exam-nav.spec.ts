// Điều khiển màn làm bài ISTQB trên điện thoại (PLAN UX 2.5): điện thoại không có phím tắt b, f, mũi tên, số
// như máy tính; thay vào đó là vuốt ngang, nút Trước/Sau, Đánh dấu và lưới câu ở "x/y". Test này giữ nguyên
// các điều khiển đó trước và sau khi tách ExamKit.
import type { Page } from '@playwright/test'
import { expect, test } from './phone'

// Vuốt ngang trên vùng câu hỏi (sự kiện chạm như ngón tay)
async function swipe(page: Page, dx: number) {
  await page.locator('main [data-exam-body]').evaluate((el, d) => {
    const r = el.getBoundingClientRect()
    const x = r.left + r.width / 2
    const y = r.top + 120
    const t = (cx: number) => new Touch({ identifier: 1, target: el, clientX: cx, clientY: y })
    el.dispatchEvent(new TouchEvent('touchstart', { bubbles: true, touches: [t(x)], changedTouches: [t(x)] }))
    el.dispatchEvent(new TouchEvent('touchend', { bubbles: true, touches: [], changedTouches: [t(x + d)] }))
  }, dx)
}

test('ISTQB: vuốt, Trước/Sau, đánh dấu, lưới câu và tới câu chưa trả lời', async ({ phone }) => {
  const { page, fx } = phone
  await phone.open('/istqb/exam', { local: { [`lq.istqb.run.${fx.userId}`]: JSON.stringify(fx.practice5) } })
  const counter = page.getByTestId('exam-counter')
  await expect(counter).toHaveText('1/5')

  // Vuốt trái sang câu sau, vuốt phải về câu trước; vuốt ngắn không đổi câu
  await swipe(page, -120)
  await expect(counter).toHaveText('2/5')
  await swipe(page, 30)
  await expect(counter).toHaveText('2/5')
  await swipe(page, 120)
  await expect(counter).toHaveText('1/5')

  // Nút Trước tắt ở câu đầu; Sau và Trước đổi câu
  await expect(page.getByRole('button', { name: 'Câu trước' })).toBeDisabled()
  await page.getByRole('button', { name: 'Câu sau' }).click()
  await expect(counter).toHaveText('2/5')
  await page.getByRole('button', { name: 'Câu trước' }).click()
  await expect(counter).toHaveText('1/5')

  // Chọn đáp án câu 1 (đủ số cần chọn)
  const need = fx.practice5!.items[0]!.select
  const options = page.locator('main button[aria-pressed]')
  for (let k = 0; k < need; k++) await options.nth(k).click()
  await expect(page.locator('main button[aria-pressed="true"]')).toHaveCount(need)

  // Đánh dấu bật/tắt (aria-pressed), lưu cùng bài
  const mark = page.getByTestId('action-bar').getByRole('button', { name: /đánh dấu/i })
  await expect(mark).toHaveAttribute('aria-pressed', 'false')
  await mark.click()
  await expect(mark).toHaveAttribute('aria-pressed', 'true')

  // "x/y" mở lưới câu; chạm số 4 tới câu 4
  await counter.click()
  const grid = page.getByRole('dialog', { name: /câu đã làm/ })
  await expect(grid).toContainText('1/5 câu đã làm · 1 đánh dấu')
  await grid.getByRole('button', { name: '4', exact: true }).click()
  await expect(grid).toHaveCount(0)
  await expect(counter).toHaveText('4/5')

  // Lưới câu có "Tới câu chưa trả lời": câu trống đầu tiên sau câu 4 là câu 5
  await counter.click()
  await page.getByTestId('istqb-next-unanswered').click()
  await expect(counter).toHaveText('5/5')

  // Đáp án và đánh dấu câu 1 vẫn còn khi quay lại
  await counter.click()
  await page.getByRole('dialog').getByRole('button', { name: '1', exact: true }).click()
  await expect(counter).toHaveText('1/5')
  await expect(page.locator('main button[aria-pressed="true"]')).toHaveCount(need)
  await expect(mark).toHaveAttribute('aria-pressed', 'true')
  expect(phone.errors).toEqual([])
})

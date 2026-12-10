// Lượt luyện ISTQB 5 câu: chọn đáp án (aria-pressed) từng câu, nộp, trang kết quả có đủ 5 câu (PLAN UX 0.8)
import { expect, test } from './phone'

test('ISTQB: luyện 5 câu, nộp bài, kết quả có 5 câu', async ({ phone }) => {
  const { page, fx } = phone
  expect(fx.practice5?.items).toHaveLength(5)
  // Bài luyện thích ứng 5 câu đã dựng sẵn bằng logic của PWA, chưa trả lời câu nào (lưu trong máy như app)
  await phone.open('/istqb/exam', { local: { [`lq.istqb.run.${fx.userId}`]: JSON.stringify(fx.practice5) } })
  const items = fx.practice5?.items ?? []
  for (let i = 0; i < 5; i++) {
    // Số câu chỉ nằm ở thanh đáy (PLAN UX 2.1), là nút mở lưới câu
    await expect(page.getByTestId('exam-counter')).toHaveText(`${i + 1}/5`)
    const options = page.locator('main button[aria-pressed]')
    // Chọn đủ số đáp án câu yêu cầu (câu chọn nhiều có select > 1)
    const need = items[i]!.select
    for (let k = 0; k < need; k++) await options.nth(k).click()
    await expect(page.locator('main button[aria-pressed="true"]')).toHaveCount(need)
    const next = page.getByRole('button', { name: 'Câu sau' })
    if (i < 4) await next.click()
  }
  // Câu cuối: nút "Nộp bài" ở thanh đáy mở sheet xác nhận, rồi nộp
  await page.getByTestId('action-bar').getByRole('button', { name: 'Nộp bài' }).click()
  const sheet = page.getByRole('dialog', { name: 'Nộp bài?' })
  await expect(sheet).toBeVisible()
  await expect(sheet).toContainText('5')
  await page.getByTestId('istqb-submit').click()
  await expect(page).toHaveURL(/#\/istqb\/result\//)
  // Bài đã nộp không còn là bài đang làm trên máy
  expect(await page.evaluate((k) => localStorage.getItem(k), `lq.istqb.run.${fx.userId}`)).toBeNull()
  await expect(page.getByText('Tất cả 5')).toBeVisible()
  // Bài đã nộp được đẩy lên tài khoản (máy chủ giả) với đủ 5 câu đã trả lời
  await expect
    .poll(() => [...phone.cloud.rows.values()].filter((r) => r.tbl === 'istqb_attempts').length)
    .toBe(fx.datasets.main.filter((r) => r.tbl === 'istqb_attempts').length + 1)
  const pushed = [...phone.cloud.rows.values()]
    .filter((r) => r.tbl === 'istqb_attempts')
    .map((r) => JSON.parse(String(r.data.data)) as { id: string; items: { given: string[] }[] })
    .find((a) => a.items.length === 5 && a.items.every((it) => it.given.length > 0))
  expect(pushed).toBeTruthy()
  expect(phone.errors).toEqual([])
})

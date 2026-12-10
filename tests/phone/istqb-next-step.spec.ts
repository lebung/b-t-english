// Khối "Việc tiếp theo" trên trang chủ ISTQB (PLAN UX 2.2): một nút chính; bài dở hiện "Làm tiếp" ngay trong thẻ
// (không có thẻ "Bài đang làm dở" riêng); chưa có đề chuẩn thì đề chuẩn đầu tiên; thiết lập là dải gọn, nút phụ.
import type { Page } from '@playwright/test'
import { expect, test } from './phone'

const primaries = (page: Page) => page.locator('main [data-variant="primary"]')

test('ISTQB trang chủ có bài dở: thẻ Việc tiếp theo hiện "Làm tiếp" kèm tiến độ, là nút chính duy nhất', async ({
  phone,
}) => {
  const { page, fx } = phone
  const key = `lq.istqb.run.${fx.userId}`
  await phone.open('/istqb', { local: { [key]: JSON.stringify(fx.running) } })
  const card = page.getByTestId('istqb-next')
  await expect(card).toHaveAttribute('data-next', 'resume')
  await expect(page.getByTestId('istqb-next-detail')).toHaveText(/^Đã làm \d+\/40 · còn \d+ phút$/)
  await expect(page.getByText('Bài đang làm dở')).toHaveCount(0)
  await expect(primaries(page)).toHaveCount(1)
  // Việc chính nằm trong màn đầu ở 390×844
  const box = (await page.getByTestId('istqb-next-action').boundingBox())!
  expect(box.y + box.height).toBeLessThanOrEqual(844 - 64)
  await page.getByTestId('istqb-next-action').click()
  await expect(page).toHaveURL(/#\/istqb\/exam$/)
  await expect(page.getByTestId('exam-counter')).toHaveText('13/40')
  expect(phone.errors).toEqual([])
})

test('ISTQB trang chủ chưa có đề chuẩn: đề chuẩn đầu tiên, nút "Làm đề chuẩn (60 phút)"', async ({ phone }) => {
  const { page } = phone
  await phone.open('/istqb', { dataset: 'empty' })
  await expect(page.getByTestId('istqb-next')).toHaveAttribute('data-next', 'first-standard')
  await expect(page.getByTestId('istqb-next-title')).toHaveText('Làm đề thi thử chuẩn đầu tiên')
  await expect(page.getByTestId('istqb-next-action')).toHaveText('Làm đề chuẩn (60 phút)')
  // 320: nút không tràn khỏi thẻ
  await page.setViewportSize({ width: 320, height: 568 })
  const card = (await page.getByTestId('istqb-next').boundingBox())!
  const btn = page.getByTestId('istqb-next-action')
  expect(await btn.evaluate((b) => b.scrollWidth <= b.clientWidth)).toBe(true)
  expect((await btn.boundingBox())!.x + (await btn.boundingBox())!.width).toBeLessThanOrEqual(card.x + card.width)
  await expect(primaries(page)).toHaveCount(1)
  await expect(page.getByTestId('istqb-readiness')).toHaveText('Chưa đủ dữ liệu – cần 1 đề chuẩn')
  await page.getByTestId('istqb-next').getByRole('button', { name: 'Luyện thích ứng trước' }).click()
  await expect(page).toHaveURL(/#\/istqb\/practice$/)
  expect(phone.errors).toEqual([])
})

test('ISTQB trang chủ đã có đề chuẩn: luyện LO yếu nhất mở trang Luyện thi theo LO', async ({ phone }) => {
  const { page } = phone
  await phone.open('/istqb')
  const card = page.getByTestId('istqb-next')
  const kind = await card.getAttribute('data-next')
  expect(['weak-lo', 'adaptive']).toContain(kind)
  await expect(primaries(page)).toHaveCount(1)
  // Dải số đề chuẩn là một hàng 4 con số; từ 2.3 nằm trong Sheet mức sẵn sàng (trang chủ chỉ còn hàng trạng thái)
  await page.getByTestId('istqb-readiness-open').click()
  await expect(page.getByTestId('istqb-std-stats').locator('dd')).toHaveCount(4)
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('istqb-readiness-detail')).toHaveCount(0)
  await page.getByTestId('istqb-next-action').click()
  await expect(page).toHaveURL(kind === 'weak-lo' ? /#\/istqb\/practice\?lo=FL-/ : /#\/istqb\/practice$/)
  expect(phone.errors).toEqual([])
})

test('ISTQB chưa thiết lập lộ trình: dải gọn với nút phụ mở Sheet, không giành nút chính', async ({ phone }) => {
  const { page } = phone
  await phone.open('/istqb', { prefs: { setup: { istqb: false, code: true } } })
  const strip = page.getByTestId('setup-istqb')
  await expect(strip).toContainText('Thiết lập lộ trình · 30 giây')
  await expect(page.getByTestId('setup-open-istqb')).toHaveAttribute('data-variant', 'secondary')
  await expect(primaries(page)).toHaveCount(1)
  // Thẻ Việc tiếp theo đứng trước dải thiết lập
  const next = (await page.getByTestId('istqb-next').boundingBox())!
  expect(next.y).toBeLessThan((await strip.boundingBox())!.y)
  await page.getByTestId('setup-open-istqb').click()
  const sheet = page.getByTestId('setup-sheet-istqb')
  await expect(sheet).toBeVisible()
  await page.getByTestId('setup-save-istqb').click()
  await expect(sheet).toHaveCount(0)
  await expect(page.getByTestId('today-istqb')).toBeVisible()
  expect(phone.errors).toEqual([])
})

// Từ vựng (PLAN UX 4.7; p-en-a-08, p-en-a-09, d-en-receptive-15): Việc tiếp theo đứng đầu với một nút chính
// (có thẻ cần ôn thì ôn, kho trống thì "Học từ mới", không hiện ô số khi kho trống); form Thêm từ chỉ hiện ô
// bắt buộc, phần còn lại sau "Thêm chi tiết"; Từ theo cấp độ bấm một dòng mở bảng tra để nghe và lưu
import type { Page } from '@playwright/test'
import { expect, test } from './phone'

const primaries = (page: Page) => page.locator('main [data-variant="primary"]:visible')

test('Từ vựng: có thẻ cần ôn thì nút chính là ôn, số liệu một hàng', async ({ phone }) => {
  const { page } = phone
  await phone.open('/vocab')
  const next = page.getByTestId('vocab-next')
  await expect(next).toHaveAttribute('data-next', 'review')
  await expect(page.getByTestId('vocab-next-title')).toHaveText(/^Ôn \d+ thẻ cần ôn$/)
  await expect(primaries(page)).toHaveCount(1)
  await expect(page.getByTestId('vocab-stats')).toBeVisible()
  await page.getByTestId('vocab-next-action').click()
  await expect(page).toHaveURL(/#\/review$/)
  expect(phone.errors).toEqual([])
})

test('Từ vựng: kho trống thì nút chính "Học từ mới", không có ô số liệu', async ({ phone }) => {
  const { page } = phone
  await phone.open('/vocab', { dataset: 'empty' })
  await expect(page.getByTestId('vocab-next')).toHaveAttribute('data-next', 'learn')
  await expect(page.getByTestId('vocab-next-title')).toHaveText('Kho từ còn trống')
  await expect(page.getByTestId('vocab-next-action')).toHaveText('Học từ mới')
  await expect(page.getByTestId('vocab-stats')).toHaveCount(0)
  await expect(page.getByText('Mở phần ôn thẻ')).toHaveCount(0)
  await expect(primaries(page)).toHaveCount(1)
  const box = await page.getByTestId('vocab-next-action').boundingBox()
  expect(box && box.y + box.height).toBeLessThan(500)
  await page.getByTestId('vocab-next-action').click()
  await expect(page).toHaveURL(/#\/vocab\/levels$/)
})

test('Thêm từ: chỉ ô bắt buộc, chi tiết sau "Thêm chi tiết", tra từ điền sẵn', async ({ phone }) => {
  const { page } = phone
  await phone.open('/vocab/add')
  await expect(page.getByLabel('Phiên âm')).toHaveCount(0)
  await expect(page.getByLabel('Nghĩa tiếng Việt')).toBeVisible()
  await page.getByLabel('Từ hoặc cụm từ').fill('access')
  await page.getByRole('button', { name: 'Tra từ' }).click()
  await expect(page.getByLabel('Nghĩa tiếng Việt')).not.toHaveValue('')
  const more = page.getByTestId('vocab-editor-more')
  await expect(more).toHaveAttribute('aria-expanded', 'false')
  await expect(more).toContainText('Đã có:')
  await more.click()
  await expect(more).toHaveAttribute('aria-expanded', 'true')
  await expect(page.getByLabel('Phiên âm')).toBeVisible()
  expect(phone.errors).toEqual([])
})

test('Từ theo cấp độ: bấm một dòng mở bảng tra của từ', async ({ phone }) => {
  const { page } = phone
  await phone.open('/vocab/levels')
  await page.getByRole('switch', { name: 'Chỉ hiện từ chưa có trong kho' }).click()
  const row = page.getByTestId('level-word').first()
  const word = (await row.locator('.font-display').first().textContent())?.trim() ?? ''
  await row.getByRole('button', { name: `Xem từ ${word}` }).click()
  const sheet = page.getByRole('dialog')
  await expect(sheet).toBeVisible()
  await expect(sheet).toContainText(word)
  expect(phone.errors).toEqual([])
})

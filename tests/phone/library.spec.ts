// Thư viện các phòng kỹ năng (PLAN UX 4.5; p-en-a-03, p-en-b-05, p-en-b-16, p-en-a-17): mỗi thư viện mở ra là
// ContinueCard với đúng một nút chính trong màn đầu, ô tìm cạnh nút "Lọc (n)", "Tạo bằng AI" chỉ là nút phụ.
import type { Page } from '@playwright/test'
import { expect, NOW, test } from './phone'

const primaries = (page: Page) => page.locator('main [data-variant="primary"]:visible')

const LIBRARIES: [path: string, card: string][] = [
  ['/listening', 'listening-continue'],
  ['/reading', 'reading-continue'],
  ['/stories', 'stories-continue'],
  ['/voa', 'voa-list-next'],
  ['/grammar', 'grammar-next'],
  ['/speaking', 'speaking-next'],
  ['/writing', 'writing-next'],
  ['/journey/course', 'course-continue'],
]

for (const [path, card] of LIBRARIES)
  test(`Thư viện ${path}: thẻ đầu có một nút chính trong màn đầu`, async ({ phone }) => {
    const { page } = phone
    await phone.open(path)
    const c = page.getByTestId(card)
    await expect(c).toBeVisible()
    await expect(primaries(page)).toHaveCount(1)
    const box = await c.locator('[data-variant="primary"]').boundingBox()
    expect(box && box.y + box.height).toBeLessThan(700)
    expect(phone.errors).toEqual([])
  })

test('Phòng nghe: lọc trong Sheet, nút ghi số điều kiện, chủ đề viết tiếng Việt', async ({ phone }) => {
  const { page } = phone
  await phone.open('/listening')
  // Chủ đề không còn viết hoa từng chữ kiểu "Work And Society"
  await expect(page.locator('main')).not.toContainText('Work And Society')
  await expect(page.getByTestId('listening-generate')).toHaveAttribute('data-variant', 'ghost')
  const filter = page.getByTestId('listening-filter')
  await expect(filter).toHaveText('Lọc')
  await filter.click()
  const sheet = page.getByRole('dialog')
  await sheet.locator('select').first().selectOption('A1')
  await sheet.getByRole('button', { name: /^Xem \d+ bài$/ }).click()
  await expect(filter).toHaveText('Lọc (1)')
  await expect(page.locator('main [data-testid^="listening-track-"]')).toHaveCount(3)
})

test('Phiêu lưu đọc: bài gợi ý ở thẻ đầu không lặp lại ở đầu danh sách', async ({ phone }) => {
  const { page } = phone
  await phone.open('/reading')
  const title = (await page.getByTestId('reading-continue-title').textContent())?.trim() ?? ''
  expect(title).not.toBe('')
  await expect(page.locator('main [data-ui="library-row"]').filter({ hasText: title })).toHaveCount(0)
})

test('Truyện tương tác: truyện dạng hàng gọn, thấy ít nhất 3 truyện trong hai màn', async ({ phone }) => {
  const { page } = phone
  await phone.open('/stories')
  const rows = page.locator('main [data-testid^="cinema-story-"]')
  await expect(rows.first()).toBeVisible()
  const third = await rows.nth(2).boundingBox()
  expect(third && third.y).toBeLessThan(844 * 2)
  const first = await rows.first().boundingBox()
  expect(first && first.height).toBeLessThan(120)
})

test('Giáo trình: bài đang học dở thì thẻ đầu ghi "Làm tiếp" và mở đúng bài', async ({ phone }) => {
  const { page, fx } = phone
  const at = new Date(NOW - 3_600_000).toISOString()
  const progress = {
    step: 1,
    item: 1,
    correct: 1,
    answered: 1,
    done: ['learn'],
    at,
    title: 'Basic Greetings',
    total: 4,
  }
  await phone.open('/journey/course', {
    local: { [`lq.course.${fx.userId}`]: JSON.stringify({ 'a1-basic-greetings': progress }) },
  })
  const card = page.getByTestId('course-continue')
  await expect(card).toContainText('Làm tiếp')
  await expect(page.getByTestId('course-continue-title')).toHaveText('Basic Greetings')
  await expect(card).toContainText('đã xong 1/4 bước')
  await expect(primaries(page)).toHaveCount(1)
  await page.getByTestId('course-continue-action').click()
  await expect(page).toHaveURL(/#\/journey\/course\/a1-basic-greetings$/)
})

// Bài giáo trình là phiên học có bước (PLAN UX 4.1, d-en-home-01): đi trọn một bài từ "Bắt đầu học" tới
// "Xong bài" không rời trang, thoát giữa chừng giữ tiến độ, xong thì bài tự được đánh dấu đã học.
import type { Page } from '@playwright/test'
import { expect, test } from './phone'

const LESSON = '/journey/course/a1-basic-greetings'
const primaries = (page: Page) => page.locator('[data-variant="primary"]:visible')

// Trả lời câu đang hiện (chọn phương án đầu, hoặc ghép mảnh theo thứ tự đang có) rồi bấm nút chính
async function answerCurrent(page: Page) {
  const session = page.getByTestId('lesson-session')
  const kind = await session.getAttribute('data-step')
  if (kind === 'listen' || kind === 'quiz') {
    await session.locator('button[aria-pressed]').first().click()
    await expect(page.getByTestId('lesson-verdict')).toBeVisible()
  } else if (kind === 'build') {
    const tiles = page.getByTestId('lesson-tile')
    while ((await tiles.count()) > 0) await tiles.first().click()
    await page.getByTestId('lesson-continue').click()
    await expect(page.getByTestId('lesson-verdict')).toBeVisible()
  }
  await page.getByTestId('lesson-continue').click()
}

test('Bài giáo trình: các bước làm ngay trong bài, thoát giữa chừng giữ tiến độ, xong thì tự đánh dấu', async ({
  phone,
}) => {
  const { page } = phone
  await phone.open(LESSON)
  // Trang bài: danh sách bước thay danh sách hoạt động tĩnh; một nút chính "Bắt đầu học"
  const steps = page.getByTestId('lesson-steps')
  await expect(steps.locator('[data-testid^="lesson-step-"]')).toHaveCount(4)
  await expect(page.getByTestId('lesson-step-learn')).toContainText('1. Học từ')
  await expect(page.getByTestId('lesson-step-quiz')).toContainText('4. Câu hỏi nhanh')
  await expect(page.getByTestId('lesson-start')).toHaveText(/^Bắt đầu học/)
  await expect(primaries(page)).toHaveCount(1)
  await expect(page.getByText('Đánh dấu đã học xong')).toHaveCount(0)
  await expect(page.getByTestId('lesson-mark-done')).toBeVisible()

  // Bước 1: học thẻ từ (chế độ tập trung, header "Bước 1/4")
  await page.getByTestId('lesson-start').click()
  await expect(page.getByTestId('lesson-step-counter')).toHaveText('Bước 1/4')
  const session = page.getByTestId('lesson-session')
  while ((await session.getAttribute('data-step')) === 'learn') await page.getByTestId('lesson-continue').click()
  await expect(page.getByTestId('lesson-step-counter')).toHaveText('Bước 2/4')

  // Bước 2: trả lời một câu nghe rồi thoát; tiến độ còn sau khi tải lại trang
  await expect(session).toHaveAttribute('data-step', 'listen')
  await answerCurrent(page)
  await page.getByTestId('focus-exit').click()
  await expect(page.getByTestId('lesson-step-learn')).toHaveAttribute('data-state', 'done')
  await expect(page.getByTestId('lesson-step-listen')).toHaveAttribute('data-state', 'current')
  await expect(page.getByTestId('lesson-progress')).toContainText('Đã xong 1/4 bước')
  await page.reload()
  await expect(page.getByTestId('lesson-start')).toHaveText(/^Học tiếp · Bước 2\/4/)
  await page.getByTestId('lesson-start').click()
  await expect(page.getByTestId('lesson-step-counter')).toHaveText('Bước 2/4')
  await expect(session.locator('text=/^2\\/\\d+$/')).toBeVisible()

  // Làm nốt mọi bước tới màn xong bài
  while (await session.isVisible()) await answerCurrent(page)
  await expect(page.getByTestId('lesson-done')).toBeVisible()
  await expect(page.getByTestId('lesson-score')).toHaveText(/^\d+\/\d+ câu đúng$/)
  await expect(page.getByTestId('lesson-done')).toContainText('bài đã được đánh dấu đã học')
  await expect(page.getByTestId('lesson-next')).toHaveText(/Bài tiếp theo/)
  await expect(primaries(page)).toHaveCount(1)
  await expect(page.getByTestId('lesson-step-quiz')).toHaveAttribute('data-state', 'done')

  // Giáo trình ghi bài đã học; bài tiếp theo là bài kế
  await page.getByTestId('lesson-next').click()
  await expect(page).toHaveURL(/#\/journey\/course\/(?!a1-basic-greetings)[\w-]+$/)
  await expect(page.getByTestId('lesson-start')).toHaveText(/^Bắt đầu học/)
  expect(phone.errors).toEqual([])
})

test('Bài giáo trình 320: nút chính trong thanh đáy, danh sách bước không tràn', async ({ phone }) => {
  const { page } = phone
  await page.setViewportSize({ width: 320, height: 568 })
  await phone.open(LESSON)
  const start = page.getByTestId('lesson-start')
  await expect(start).toBeVisible()
  expect(await start.evaluate((b) => b.scrollWidth <= b.clientWidth)).toBe(true)
  const row = page.getByTestId('lesson-step-listen')
  expect(await row.evaluate((r) => r.scrollWidth <= r.clientWidth)).toBe(true)
  // Bước đầu nằm trong màn đầu
  const box = (await page.getByTestId('lesson-step-learn').boundingBox())!
  expect(box.y + box.height).toBeLessThanOrEqual(568)
  expect(phone.errors).toEqual([])
})

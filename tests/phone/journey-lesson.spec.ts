// Bài giáo trình là phiên học có bước (PLAN UX 4.1, d-en-home-01): đi trọn một bài từ "Bắt đầu học" tới
// "Xong bài" không rời trang, thoát giữa chừng giữ tiến độ, xong thì bài tự được đánh dấu đã học.
import type { Page } from '@playwright/test'
import { expect, test } from './phone'

const LESSON = '/journey/course/a1-basic-greetings'
const primaries = (page: Page) => page.locator('[data-variant="primary"]:visible')

// Trả lời câu đang hiện rồi bấm nút chính. Câu đã gặp thì chọn đáp án đúng đã ghi trong `known`; câu mới thì chọn
// một phương án sai nếu có thể (phương án đầu) và ghi lại đáp án. Ghép câu: theo thứ tự mảnh đang có.
async function answerCurrent(page: Page, known: Map<string, string>) {
  const session = page.getByTestId('lesson-session')
  const kind = await session.getAttribute('data-step')
  if (kind === 'listen' || kind === 'quiz') {
    const options = session.locator('button[aria-pressed]')
    const texts = await options.allInnerTexts()
    const question =
      kind +
      [...texts]
        .map((t) => t.replace(/^\w\s+/, ''))
        .sort()
        .join('|')
    const answer = known.get(question)
    await options.nth(answer ? texts.indexOf(answer) : 0).click()
    await expect(page.getByTestId('lesson-verdict')).toBeVisible()
    known.set(question, await session.locator('[data-state="correct"], [data-state="missed"]').innerText())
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
  const known = new Map<string, string>()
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
  await answerCurrent(page, known)
  await page.getByTestId('focus-exit').click()
  await expect(page.getByTestId('lesson-step-learn')).toHaveAttribute('data-state', 'done')
  await expect(page.getByTestId('lesson-step-listen')).toHaveAttribute('data-state', 'current')
  await expect(page.getByTestId('lesson-progress')).toContainText('Đã xong 1/4 bước')
  await page.reload()
  await expect(page.getByTestId('lesson-start')).toHaveText(/^Học tiếp · Bước 2\/4/)
  await page.getByTestId('lesson-start').click()
  await expect(page.getByTestId('lesson-step-counter')).toHaveText('Bước 2/4')
  await expect(session.locator('text=/^2\\/\\d+$/')).toBeVisible()

  // Làm nốt mọi bước bằng cách chọn bừa: dưới 60% thì chưa tính là đã học xong, nút chính là "Làm lại"
  while (await session.isVisible()) await answerCurrent(page, known)
  await expect(page.getByTestId('lesson-retry')).toContainText(/Đúng \d+\/\d+ câu – cần từ 60%/)
  await expect(page.getByTestId('lesson-done')).toHaveCount(0)
  await expect(primaries(page)).toHaveCount(1)
  // Làm lại với đáp án đã học: đạt thì bài tự được đánh dấu đã học
  await page.getByTestId('lesson-restart').click()
  await expect(page.getByTestId('lesson-step-counter')).toHaveText('Bước 1/4')
  while (await session.isVisible()) await answerCurrent(page, known)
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

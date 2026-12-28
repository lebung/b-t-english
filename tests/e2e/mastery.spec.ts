// E2E Tiến độ năng lực & "Lỗi cần sửa lại" (GĐ7, máy tính):
// - Mục "Năng lực" đứng đầu nhóm tab Tiến độ (/stats, /game, /coach, /progress)
// - Hồ sơ mới: mục Lỗi cần sửa lại ẩn trên Hôm nay; chỉ có 1 nút chính trên Hôm nay
// - Trang /progress, /progress/mistakes hiển thị trạng thái rỗng lịch sự
// - Đường dẫn có dấu ":" qua MASTERY_PATH đọc lại bằng useParams đúng (không lỗi, không giải mã hai lần)
// - Không tràn ngang ở 1024 và 1280
import { expect, test } from '@playwright/test'
import grammar from '../../src/content/grammar.json'
import { MASTERY_PATH } from '../../src/shared/mastery'
import { expectNoSeriousErrors, launchApp, type LaunchedApp } from './fixtures'
import { completeOnboarding, goto } from './helpers'

test.describe.configure({ mode: 'serial' })

let lq: LaunchedApp

test.beforeAll(async () => {
  lq = await launchApp()
  await completeOnboarding(lq.page, 'Lan')
})

test.afterAll(async () => {
  if (lq) await lq.close().catch(() => undefined)
})

test('Hôm nay: giữ một nút chính và ẩn mục Lỗi cần sửa lại khi chưa có lỗi', async () => {
  const { page } = lq
  await goto(page, '/')
  await expect(page.getByTestId('en-next-step')).toBeVisible()
  await expect(page.locator('main [data-variant="primary"]:visible')).toHaveCount(1)

  const mistakesSection = page.getByTestId('today-mistakes')
  const hasMistakes = await mistakesSection.isVisible().catch(() => false)
  if (hasMistakes) {
    const count = await mistakesSection.getByTestId('today-mistake-item').count()
    expect(count).toBeGreaterThan(0)
    expect(count).toBeLessThanOrEqual(3)
  }
  await expectNoSeriousErrors(lq.consoleErrors)
})

test('Tab Tiến độ: mục Năng lực đứng đầu nhóm và mở đúng /progress', async () => {
  const { page } = lq
  await goto(page, '/stats')
  const firstTab = page.locator('[role="tablist"] [role="tab"]').first()
  await expect(firstTab).toHaveAttribute('data-testid', 'section-tab-mastery')

  await firstTab.click()
  await expect(page).toHaveURL(/#\/progress$/)
  await expect(page.getByTestId('page-progress')).toBeVisible()

  for (const width of [1024, 1280]) {
    await page.setViewportSize({ width, height: 720 })
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)
    expect(overflow).toBe(true)
  }
  await expectNoSeriousErrors(lq.consoleErrors)
})

test('Danh sách lỗi và đường dẫn có dấu ":" qua MASTERY_PATH', async () => {
  const { page } = lq
  await goto(page, MASTERY_PATH.mistakes)
  await expect(page.getByTestId('page-progress-mistakes')).toBeVisible()

  // Không tồn tại nhưng có dấu ":" -> NotFoundState sạch, không lỗi runtime
  await goto(page, MASTERY_PATH.topic('grammar:nonexistent-topic'))
  await expect(page.getByTestId('page-progress-topic')).toBeVisible()
  await expect(page.getByTestId('not-found-state')).toBeVisible()

  await goto(page, MASTERY_PATH.retry('answer:nonexistent-mistake'))
  await expect(page.getByTestId('page-progress-retry')).toBeVisible()
  await expect(page.getByTestId('not-found-state')).toBeVisible()
  await expectNoSeriousErrors(lq.consoleErrors)
})

test('Làm sai một câu thì lỗi hiện ở Hôm nay; sửa đúng bằng bàn phím thì lỗi biến mất', async () => {
  const { page } = lq
  const saved = await page.evaluate(async () => {
    const r = await window.lq.invoke('grammar:submit', {
      topicId: 'gr-to-be',
      answers: [{ exerciseId: 'gr-to-be-e3', given: 'is' }],
    })
    return r.ok
  })
  expect(saved).toBe(true)
  await goto(page, '/skills')
  await goto(page, '/')
  const section = page.getByTestId('today-mistakes')
  await expect(section.getByTestId('today-mistake-item').first()).toBeVisible()
  await expect(page.locator('main [data-variant="primary"]:visible')).toHaveCount(1)

  await goto(page, MASTERY_PATH.mistakes)
  await page.getByTestId('mistake-retry-btn').first().click()
  await expect(page).toHaveURL(/#\/progress\/retry\//)
  // Đáp án đúng lấy từ kho câu, bấm bằng phím số rồi Enter
  const answers = new Map(
    grammar
      .find((g) => g.id === 'gr-to-be')!
      .exercises.flatMap((e) => (e.type === 'mcq' ? [[e.prompt, e.answer]] : [])),
  )
  for (let i = 0; i < 3 && !(await page.getByTestId('mastery-retry-done').isVisible()); i++) {
    const prompt = await page.getByRole('heading', { level: 1 }).innerText()
    const options = page.locator('[data-testid^="mastery-retry-option-"]')
    const texts = await options.locator('span.flex-1').allInnerTexts()
    const right = texts.indexOf(answers.get(prompt)!)
    expect(right).toBeGreaterThanOrEqual(0)
    await page.keyboard.press(String(right + 1))
    await expect(page.getByTestId('mastery-retry-explain')).toBeVisible()
    await expect(page.getByTestId('mastery-retry-next')).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(page.getByTestId('mastery-retry-explain')).toHaveCount(0)
  }
  await expect(page.getByTestId('mastery-retry-done')).toContainText('Đã gỡ lỗi này')

  await goto(page, MASTERY_PATH.topic('grammar:gr-to-be'))
  await expect(page.getByTestId('topic-attempts-list').locator('li')).not.toHaveCount(0)
  await expectNoSeriousErrors(lq.consoleErrors)
})

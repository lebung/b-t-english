// E2E Buổi học (GĐ5, máy tính): chọn 10/20/40 phút, thanh buổi học chỉ hiện khi mở từ buổi,
// bỏ qua chặng, thoát rồi vào lại, làm phần kiểm tra bằng bàn phím (1–4, Enter), màn tổng kết.
import { expect, test } from '@playwright/test'
import { dismissRewards, expectNoSeriousErrors, launchApp, type LaunchedApp } from './fixtures'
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

test('Today: chọn 10 / 20 / 40 phút và chỉ có một nút chính', async () => {
  const { page } = lq
  await goto(page, '/')
  await expect(page.getByTestId('en-next-step')).toBeVisible()
  await expect(page.getByTestId('session-minutes')).toBeVisible()
  await expect(page.locator('main [data-variant="primary"]:visible')).toHaveCount(1)

  await page.getByTestId('session-minutes-10').click()
  await expect(page.getByTestId('session-minutes-10')).toHaveAttribute('aria-pressed', 'true')

  await page.getByTestId('session-minutes-40').click()
  await expect(page.getByTestId('session-minutes-40')).toHaveAttribute('aria-pressed', 'true')

  await page.getByTestId('session-minutes-20').click()
  await expect(page.getByTestId('session-minutes-20')).toHaveAttribute('aria-pressed', 'true')
  await expectNoSeriousErrors(lq.consoleErrors)
})

test('Mở buổi học, vào chặng thấy thanh buổi học; nơi khác không hiện thanh', async () => {
  const { page } = lq
  await page.getByTestId('en-next-step-action').click()
  await expect(page).toHaveURL(/#\/session$/)
  await expect(page.getByTestId('session-page')).toBeVisible()
  await expect(page.getByTestId('session-path')).toBeVisible()

  // Bắt đầu chặng hiện tại -> phải thấy thanh buổi học
  await page.getByTestId('session-start-leg').click()
  const bar = page.getByTestId('session-bar')
  await expect(bar).toBeVisible()
  await expect(bar.getByTestId('session-bar-back')).toBeVisible()

  // Mở bài xếp lớp hoặc thi thử IELTS -> không bao giờ hiện thanh buổi học
  await goto(page, '/assessment')
  await expect(page.getByTestId('session-bar')).toHaveCount(0)

  await goto(page, '/ielts')
  await expect(page.getByTestId('session-bar')).toHaveCount(0)

  // Mở thẳng thư viện đọc (không từ buổi) -> không hiện thanh buổi học
  await goto(page, '/reading')
  await expect(page.getByTestId('session-bar')).toHaveCount(0)
  await expectNoSeriousErrors(lq.consoleErrors)
})

test('Bỏ qua chặng, thoát về Hôm nay rồi vào lại giữ đúng chặng', async () => {
  const { page } = lq
  await goto(page, '/session')
  await expect(page.getByTestId('session-path')).toBeVisible()

  const firstLegTestId = await page
    .locator('[data-testid^="session-leg-"][data-status="current"]')
    .getAttribute('data-testid')
  expect(firstLegTestId).toBeTruthy()

  await page.getByTestId('session-skip-leg').click()
  await expect(page.getByTestId(firstLegTestId!)).toHaveAttribute('data-status', 'skipped')

  // Thoát về Hôm nay rồi quay lại buổi học
  await goto(page, '/')
  await expect(page.getByTestId('en-next-step')).toBeVisible()
  await goto(page, '/session')
  await expect(page.getByTestId(firstLegTestId!)).toHaveAttribute('data-status', 'skipped')

  // Mở lại chặng đã bỏ qua: chặng về chưa học và thành chặng hiện tại
  await page.getByTestId(firstLegTestId!).getByRole('button').first().click()
  await expect(page.getByTestId('session-bar')).toBeVisible()
  await goto(page, '/session')
  await expect(page.getByTestId(firstLegTestId!)).toHaveAttribute('data-status', 'current')
  await expectNoSeriousErrors(lq.consoleErrors)
})

test('Kiểm tra nhanh dùng phím 1–4 và Enter, rồi hiện tổng kết khi xong buổi', async () => {
  const { page } = lq
  // Đưa về /session và bỏ qua các chặng thường còn lại cho tới khi gặp kiểm tra hoặc xong buổi
  await goto(page, '/session')
  for (let i = 0; i < 8; i++) {
    if (
      await page
        .getByTestId('session-summary')
        .isVisible()
        .catch(() => false)
    )
      break
    const current = page.locator('[data-testid^="session-leg-"][data-status="current"]')
    const tid = await current.getAttribute('data-testid')
    if (tid === 'session-leg-check') {
      await page.getByTestId('session-start-leg').click()
      await expect(page).toHaveURL(/#\/session\/check$/)
      await expect(page.getByTestId('session-check')).toBeVisible()
      // Trả lời từng câu bằng bàn phím: phím 1 rồi Enter
      for (let q = 0; q < 6; q++) {
        const opt = page.getByTestId('session-check-option-0')
        if (!(await opt.isVisible().catch(() => false))) break
        if (await opt.isEnabled()) {
          await page.keyboard.press('1')
          await expect(page.getByTestId('session-check-explain')).toBeVisible()
        }
        await page.keyboard.press('Enter')
        await dismissRewards(page)
        if (/#\/session$/.test(await page.evaluate(() => window.location.hash))) break
      }
      break
    }
    await page.getByTestId('session-skip-leg').click()
    await page.waitForTimeout(100)
  }

  // Nếu vẫn còn chặng thì bỏ qua nốt để tới màn tổng kết
  await goto(page, '/session')
  for (let i = 0; i < 6; i++) {
    if (
      await page
        .getByTestId('session-summary')
        .isVisible()
        .catch(() => false)
    )
      break
    if (
      await page
        .getByTestId('session-skip-leg')
        .isVisible()
        .catch(() => false)
    ) {
      await page.getByTestId('session-skip-leg').click()
      await page.waitForTimeout(100)
    } else break
  }

  await expect(page.getByTestId('session-summary')).toBeVisible()
  await expect(page.getByTestId('session-summary-next')).toBeVisible()
  await expectNoSeriousErrors(lq.consoleErrors)
})

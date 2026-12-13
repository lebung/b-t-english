// Luyện chứng chỉ Java qua UI thật: tổng quan, bài học, câu hỏi luyện tập, đề thi thử (chế độ tập trung, làm tiếp)
import { expect, test } from '@playwright/test'
import { dismissRewards, expectNoSeriousErrors, launchApp, switchMode, type LaunchedApp } from './fixtures'

let lq: LaunchedApp
test.describe.configure({ mode: 'serial' })

// XP lập trình hiện tại (-1 nếu lỗi)
const codeXp = () =>
  lq.page.evaluate(async () => {
    const res = await window.lq.invoke('code:progress')
    return res.ok ? (res.data as { xp: number }).xp : -1
  })

test.beforeAll(async () => {
  lq = await launchApp()
  const res = await lq.page.evaluate(async () => [
    await window.lq.invoke('learner:updateProfile', {
      displayName: 'Huy',
      interests: ['movies'],
      purposes: ['ielts'],
      onboardingCompleted: true,
    }),
    await window.lq.invoke('journey:placementSkip'),
  ])
  expect(
    res.map((r) => r.ok),
    JSON.stringify(res),
  ).toEqual([true, true])
  // Lần đầu chuyển về #/onboarding: reload trước để renderer đọc hồ sơ mới rồi mới về trang chủ
  await lq.page.reload()
  await lq.page.waitForSelector('#main-scroll')
  await lq.page.evaluate(() => (window.location.hash = '#/'))
  await expect(lq.page.getByTestId('mode-switcher')).toBeVisible()
})

test.afterAll(async () => {
  await lq?.close()
})

test('Java OCP: read a lesson, check a practice question, hand in a mock exam', async () => {
  const { page } = lq
  await switchMode(page, 'code')
  await expect(page).toHaveURL(/#\/code$/)
  await dismissRewards(page)
  await page.getByRole('link', { name: /OCP/ }).first().click()
  await expect(page.getByTestId('page-code-cert')).toBeVisible()
  await expect(page.getByTestId('cert-area-streams')).toBeVisible()
  await page.screenshot({ path: 'test-results/e2e-artifacts/code-cert.png' })

  const before = await codeXp()
  await page.getByTestId('cert-lesson-values').click()
  await expect(page.getByTestId('page-code-cert-lesson')).toBeVisible()
  // Khung đọc dài dùng chung (PLAN 5.4): mục lục từ các mục "##", tiến độ đọc, "Bẫy thường gặp" thành khung
  // cảnh báo, chữ đậm chứa mã không lộ dấu backtick, "Đã đọc xong" và "Luyện tập" ở thanh dính đáy
  const lesson = page.getByTestId('page-code-cert-lesson')
  await expect(lesson.getByTestId('cert-reading-progress')).toBeVisible()
  await expect(lesson.locator('[data-reading-section]').first()).toBeAttached()
  expect(await lesson.getByTestId('md-callout-trap').count()).toBeGreaterThan(0)
  await expect(lesson.locator('strong', { hasText: '`' })).toHaveCount(0)
  await expect(lesson.getByTestId('cert-reading-action').getByTestId('cert-mark-read')).toBeInViewport()
  await expect(lesson.getByTestId('cert-lesson-end')).toBeAttached()
  await expect(lesson.getByTestId('cert-lesson-next')).toBeAttached()
  await page.getByTestId('cert-mark-read').click()
  await expect(page.getByTestId('cert-mark-read')).toHaveCount(0)
  expect(await codeXp()).toBeGreaterThan(before)
  await dismissRewards(page)

  await page.getByTestId('cert-lesson-practice').click()
  await expect(page.getByTestId('page-code-cert-practice')).toBeVisible()
  const q = page.getByTestId('cert-question')
  // Lời nhắc "Chọn n …" đứng đầu đoạn riêng; thân câu hỏi ngẫu nhiên có thể chứa "chọn 2" ở giữa câu (lỗi 1/9 lần)
  const hint = q.getByText(/^(Chọn|Choose) \d/)
  const choose = (await hint.count()) ? Number(/\d/.exec(await hint.innerText())?.[0] ?? 1) : 1
  for (let i = 0; i < choose; i++) await page.getByTestId(`cert-option-${i}`).click()
  await page.getByTestId('cert-check').click()
  await expect(page.getByTestId('cert-explanation')).toBeVisible()
  await dismissRewards(page)
  await page.getByTestId('cert-next').click()
  await expect(page.getByTestId('cert-question')).toBeVisible()
  // Lượt luyện chạy ở chế độ tập trung và lưu trên máy: mở lại vẫn ở câu 2 (PLAN 5.2)
  await expect(page.getByTestId('page-code-cert-practice')).toHaveAttribute('data-layout', 'focus')
  await page.reload()
  await expect(page.getByTestId('cert-question')).toContainText(/(Câu|Question) 2\/10/)

  // Đề thi thử: bộ làm bài chung (ExamKit) ở chế độ tập trung, phím tắt A–E và F
  await page.evaluate(() => (window.location.hash = '#/code/cert/mock'))
  await page.getByTestId('cert-mock-begin').click()
  await expect(page.getByTestId('page-code-cert-mock-run')).toHaveAttribute('data-layout', 'focus')
  await expect(page.getByTestId('cert-mock-timer')).toBeVisible()
  await expect(page.getByTestId('cert-mock-navigator').getByRole('button')).toHaveCount(50)
  await page.keyboard.press('a')
  await expect(page.getByTestId('cert-option-0')).toHaveAttribute('aria-pressed', 'true')
  await page.keyboard.press('f')
  await expect(page.getByTestId('cert-mock-mark')).toHaveText(/Đã đánh dấu|Flagged/)
  await page.getByTestId('cert-mock-next').click()
  // Đóng app giữa chừng vẫn giữ bài: reload thì làm tiếp đúng câu đang dừng
  await page.reload()
  await expect(page.getByTestId('cert-question')).toContainText(/(Câu|Question) 2\/50/)
  // Lưu và thoát: trang mở đầu có thẻ bài dở, "Làm tiếp" về đúng câu, đáp án và cờ còn nguyên
  await page.getByTestId('focus-exit').click()
  await page.getByTestId('focus-exit-save').click()
  await expect(page.getByTestId('cert-mock-saved')).toContainText(/\/50/)
  await expect(page.getByTestId('cert-mock-resume')).toBeVisible()
  // Trang Hôm nay của chế độ Lập trình: bài thi dở là việc tiếp theo, "Làm tiếp" về đúng câu (PLAN 5.1)
  await page.evaluate(() => (window.location.hash = '#/code'))
  await expect(page.getByTestId('code-next-step')).toHaveAttribute('data-kind', 'resume')
  await page.getByTestId('code-resume').click()
  await expect(page.getByTestId('cert-mock-timer')).toBeVisible()
  await expect(page.getByTestId('cert-question')).toContainText(/(Câu|Question) 2\/50/)
  await page.getByTestId('cert-mock-navigator').getByRole('button').first().click()
  await expect(page.getByTestId('cert-mock-mark')).toHaveText(/Đã đánh dấu|Flagged/)
  await expect(page.getByTestId('cert-option-0')).toHaveAttribute('aria-pressed', 'true')
  await page.getByTestId('cert-mock-submit').click()
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /Nộp bài|Hand in/ })
    .click()
  await expect(page.getByTestId('page-code-cert-result')).toBeVisible()
  await expect(page.getByTestId('cert-result-percent')).toBeVisible()
  await expect(page.getByTestId('cert-review-wrong')).toBeVisible()
  await expect(page.getByTestId('cert-explanation').first()).toBeVisible()
  await page.getByTestId('cert-ask-ai').first().click()
  await expect(page.getByTestId('cert-ai').first()).toBeVisible()
  await page.screenshot({ path: 'test-results/e2e-artifacts/code-cert-result.png' })

  await page.evaluate(() => (window.location.hash = '#/code/cert'))
  await expect(page.getByTestId('cert-mock-row')).toHaveCount(1)
  await expectNoSeriousErrors(lq.consoleErrors)
})

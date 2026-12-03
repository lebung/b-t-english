// Java certification prep through the real UI: the overview, a lesson marked read (programming XP), a practice
// question checked with its explanation, and a mock exam handed in with the scored review.
import { expect, test } from '@playwright/test'
import { dismissRewards, expectNoSeriousErrors, launchApp, switchMode, type LaunchedApp } from './fixtures'

let lq: LaunchedApp
test.describe.configure({ mode: 'serial' })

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
  // The first start redirected to #/onboarding and a reload keeps that route. Reload first (so the renderer reads
  // the finished profile), then go home – before the reload the stale profile would redirect back to onboarding.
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

  // a lesson: read it, earn programming XP once
  const before = await codeXp()
  await page.getByTestId('cert-lesson-values').click()
  await expect(page.getByTestId('page-code-cert-lesson')).toBeVisible()
  await page.getByTestId('cert-mark-read').click()
  await expect(page.getByTestId('cert-mark-read')).toHaveCount(0)
  expect(await codeXp()).toBeGreaterThan(before)
  await dismissRewards(page)

  // practice: pick the first option(s), check, the explanation shows
  await page.getByTestId('cert-lesson-practice').click()
  await expect(page.getByTestId('page-code-cert-practice')).toBeVisible()
  const q = page.getByTestId('cert-question')
  const hint = q.getByText(/Chọn \d|Choose \d/)
  const choose = (await hint.count()) ? Number(/\d/.exec(await hint.innerText())?.[0] ?? 1) : 1
  for (let i = 0; i < choose; i++) await page.getByTestId(`cert-option-${i}`).click()
  await page.getByTestId('cert-check').click()
  await expect(page.getByTestId('cert-explanation')).toBeVisible()
  await dismissRewards(page)
  await page.getByTestId('cert-next').click()
  await expect(page.getByTestId('cert-question')).toBeVisible()

  // a mock exam: timer and navigator; hand in at once (all unanswered) and see the review
  await page.evaluate(() => (window.location.hash = '#/code/cert/mock'))
  await page.getByTestId('cert-mock-begin').click()
  await expect(page.getByTestId('cert-timer')).toBeVisible()
  await expect(page.getByTestId('cert-navigator').getByRole('button')).toHaveCount(50)
  await page.getByTestId('cert-option-0').click()
  await page.getByTestId('cert-flag').click()
  await page.getByTestId('cert-mock-next').click()
  // closing the app mid-exam keeps it: after a reload it can be continued with its answers and flags
  await page.reload()
  await expect(page.getByTestId('cert-mock-saved')).toContainText(/\/50/)
  await page.getByTestId('cert-mock-resume').click()
  await expect(page.getByTestId('cert-timer')).toBeVisible()
  // back on question 2, and question 1 still flagged
  await expect(page.getByTestId('cert-question')).toContainText(/(Câu|Question) 2\/50/)
  await page.getByTestId('cert-navigator').getByRole('button').first().click()
  await expect(page.getByTestId('cert-flag')).toHaveText(/Đã đánh dấu|Flagged/)
  await page.getByTestId('cert-mock-submit').click()
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /Nộp bài|Hand in/ })
    .click()
  await expect(page.getByTestId('page-code-cert-result')).toBeVisible()
  await expect(page.getByTestId('cert-result-percent')).toBeVisible()
  await expect(page.getByTestId('cert-explanation').first()).toBeVisible()
  // a missed question: the AI tutor explains the trap (simulated AI)
  await page.getByTestId('cert-ask-ai').first().click()
  await expect(page.getByTestId('cert-ai').first()).toBeVisible()
  await page.screenshot({ path: 'test-results/e2e-artifacts/code-cert-result.png' })

  await page.evaluate(() => (window.location.hash = '#/code/cert'))
  await expect(page.getByTestId('cert-mock-row')).toHaveCount(1)
  await expectNoSeriousErrors(lq.consoleErrors)
})

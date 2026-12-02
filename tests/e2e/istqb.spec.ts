// ISTQB mode through the real UI: switch mode, take a 40-question standard mock exam (answers saved, marked
// question, handed in), the scored review, a strict assessment report with its audit trail, the dashboard, the
// history and the question bank with an import from pasted text (mock AI).
import { expect, test } from '@playwright/test'
import { dismissRewards, expectNoSeriousErrors, launchApp, type LaunchedApp } from './fixtures'

let lq: LaunchedApp
test.describe.configure({ mode: 'serial' })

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
  // The first start redirected to #/onboarding and a reload keeps that route: reload first (the renderer reads the
  // finished profile), then go home.
  await lq.page.reload()
  await lq.page.waitForSelector('#main-scroll')
  await lq.page.evaluate(() => (window.location.hash = '#/'))
  await expect(lq.page.getByTestId('mode-istqb')).toBeVisible()
})

test.afterAll(async () => {
  await lq?.close()
})

test('ISTQB: mock exam, review, report, dashboard, history, bank', async () => {
  const { page } = lq
  await page.getByTestId('mode-istqb').click()
  await expect(page).toHaveURL(/#\/istqb$/)
  await dismissRewards(page)
  await expect(page.getByTestId('page-istqb')).toBeVisible()
  await expect(page.getByTestId('istqb-readiness')).toContainText(/Chưa sẵn sàng/)
  await expect(page.getByTestId('istqb-level')).toBeVisible()
  await page.screenshot({ path: 'test-results/e2e-artifacts/istqb.png' })

  // standard mock exam: 40 questions, timer, answer two, mark one, hand in
  await page.getByTestId('istqb-start-standard').click()
  await expect(page.getByTestId('page-istqb-exam')).toBeVisible()
  await expect(page.getByTestId('istqb-timer')).toBeVisible()
  await expect(page.getByTestId('istqb-navigator').getByRole('button')).toHaveCount(40)
  await page.getByTestId('istqb-option-a').click()
  await page.getByTestId('istqb-mark').click()
  await page.getByTestId('istqb-next').click()
  await page.getByTestId('istqb-option-b').click()
  await page.screenshot({ path: 'test-results/e2e-artifacts/istqb-exam.png' })
  // a reload resumes the attempt with the saved answers
  await page.reload()
  await expect(page.getByTestId('page-istqb-exam')).toBeVisible()
  await expect(page.getByTestId('istqb-navigator').getByRole('button').nth(1)).toHaveClass(/text-accent/)
  await page.getByTestId('istqb-submit').click()
  await page.getByRole('dialog').getByRole('button', { name: 'Nộp bài' }).click()
  await dismissRewards(page)
  await expect(page.getByTestId('page-istqb-result')).toBeVisible()
  await expect(page.getByTestId('istqb-score')).toContainText('/40')
  await expect(page.getByTestId('istqb-review-2')).toBeVisible()
  await page.screenshot({ path: 'test-results/e2e-artifacts/istqb-result.png' })

  // strict report with audit data
  await page.getByTestId('istqb-report').click()
  await expect(page.getByTestId('istqb-report-detail')).toBeVisible()
  await expect(page.getByTestId('istqb-report-audit')).toContainText('istqb.assess')
  await expect(page.getByTestId('istqb-report-detail')).not.toContainText(/xuất sắc|chắc chắn đỗ/)

  // dashboard and history
  await page.evaluate(() => (window.location.hash = '#/istqb/dashboard'))
  await expect(page.getByTestId('page-istqb-dashboard')).toBeVisible()
  await expect(page.getByTestId('istqb-lo-table').locator('tbody tr')).toHaveCount(64)
  await expect(page.getByTestId('istqb-topic-table').locator('tbody tr').first()).toBeVisible()
  await expect(page.getByTestId('istqb-stats')).toContainText('1 đề chuẩn 40 câu')
  await expect(page.getByTestId('istqb-chapter-trend').locator('tbody tr')).toHaveCount(1)
  await expect(page.getByTestId('istqb-critical')).toBeVisible()
  await expect(page.getByTestId('istqb-lo-trend')).toContainText('Cần ít nhất 4 bài')
  await page.screenshot({ path: 'test-results/e2e-artifacts/istqb-dashboard.png', fullPage: true })
  // a filter that matches nothing empties the numbers (readiness stays on the whole record)
  await page.getByTestId('istqb-dashboard-filter').getByLabel('Kiểu bài').selectOption('diagnostic')
  await expect(page.getByTestId('istqb-stats')).toContainText('0 đề chuẩn 40 câu')
  await page.getByTestId('istqb-dashboard-filter').getByRole('button', { name: 'Bỏ lọc' }).click()
  await expect(page.getByTestId('istqb-stats')).toContainText('1 đề chuẩn 40 câu')
  await page.evaluate(() => (window.location.hash = '#/istqb/history'))
  await expect(page.getByTestId('page-istqb-history')).toBeVisible()
  await expect(page.getByRole('checkbox', { name: 'Chọn để so sánh' })).toHaveCount(1)
  await expect(page.getByTestId('page-istqb-history').getByText(/\/40 \(\d+%\)/)).toBeVisible()
  await page.getByTestId('istqb-history-filter').getByLabel('Điểm từ').fill('90')
  await expect(page.getByRole('checkbox', { name: 'Chọn để so sánh' })).toHaveCount(0)
  await page.getByTestId('istqb-history-filter').getByLabel('Điểm từ').fill('')
  await expect(page.getByRole('checkbox', { name: 'Chọn để so sánh' })).toHaveCount(1)

  // a diagnostic from the result page: never-seen questions on the LOs answered wrongly, then discarded
  await page
    .getByTestId('page-istqb-history')
    .getByText(/\/40 \(\d+%\)/)
    .click()
  await expect(page.getByTestId('page-istqb-result')).toBeVisible()
  await page.getByTestId('istqb-diagnose').click()
  await expect(page.getByTestId('page-istqb-exam')).toBeVisible()
  await expect(page.getByText(/Bài chẩn đoán: FL-/)).toBeVisible()
  await page.getByRole('button', { name: 'Hủy bài' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Hủy bài' }).click()
  await expect(page.getByTestId('page-istqb')).toBeVisible()

  // bank: import a question from pasted text (mock AI), the result is reported
  await page.evaluate(() => (window.location.hash = '#/istqb/bank'))
  await expect(page.getByTestId('page-istqb-bank')).toBeVisible()
  await page.getByTestId('istqb-import-text').fill('Which of the following is a typical objective of testing?')
  await page.getByTestId('istqb-import').click()
  await expect(page.getByTestId('istqb-import-result')).toContainText('Đã thêm 1 câu')
  await page.screenshot({ path: 'test-results/e2e-artifacts/istqb-bank.png' })

  // glossary: search a term, open its Vietnamese notes, a term drill updates the terminology accuracy
  await page.evaluate(() => (window.location.hash = '#/istqb/glossary'))
  await expect(page.getByTestId('page-istqb-glossary')).toBeVisible()
  await expect(page.getByTestId('istqb-glossary-attribution')).toContainText('CC BY 4.0')
  await page.getByLabel('Tìm thuật ngữ').fill('boundary value analysis')
  await page.getByTestId('istqb-term-boundary-value-analysis').getByRole('button').first().click()
  await expect(page.getByTestId('istqb-term-boundary-value-analysis')).toContainText('Ví dụ:')
  await page.getByRole('button', { name: 'Luyện thuật ngữ' }).click()
  await page.getByTestId('istqb-term-drill-start').click()
  await expect(page.getByTestId('istqb-term-drill')).toBeVisible()
  await expect(page.getByTestId('istqb-term-option')).toHaveCount(4)
  await page.getByTestId('istqb-term-option').first().click()
  await expect(page.getByTestId('istqb-term-feedback')).toBeVisible()
  await page.screenshot({ path: 'test-results/e2e-artifacts/istqb-glossary.png' })
  await page.getByTestId('istqb-term-next').click()
  await page.evaluate(() => (window.location.hash = '#/istqb/dashboard'))
  await expect(page.getByTestId('istqb-dashboard-terminology')).toContainText('1 câu')

  // lessons: list per LO, open one, go to the next
  await page.evaluate(() => (window.location.hash = '#/istqb/learn'))
  await expect(page.getByTestId('page-istqb-learn')).toBeVisible()
  await page.getByTestId('istqb-lesson-FL-4.2.1').click()
  await expect(page.getByTestId('page-istqb-lesson')).toBeVisible()
  await expect(page.getByTestId('istqb-lesson-traps')).toBeVisible()
  await expect(page.getByTestId('istqb-lesson-tbok')).toBeVisible()
  await page.screenshot({ path: 'test-results/e2e-artifacts/istqb-lesson.png' })
  await page.getByTestId('istqb-lesson-next').click()
  await expect(page).toHaveURL(/#\/istqb\/learn\/FL-4\.2\.2$/)

  // back to English
  await page.getByTestId('mode-english').click()
  await expect(page.getByTestId('mode-english')).toHaveAttribute('aria-checked', 'true')
  await expectNoSeriousErrors(lq.consoleErrors)
})

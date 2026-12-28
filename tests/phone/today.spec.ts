// Trang Hôm nay của Tiếng Anh (PLAN UX 4.2; p-shell-core-01, p-shell-core-16): Việc tiếp theo đứng đầu với một nút
// chính, Kế hoạch hôm nay ngay dưới và bấm được, ôn thẻ nhắc một lần; có bài giáo trình dở thì thẻ hiện "Làm tiếp".
import type { Page } from '@playwright/test'
import { expect, NOW, test } from './phone'

const primaries = (page: Page) => page.locator('main [data-variant="primary"]:visible')

test('Hôm nay: Việc tiếp theo ở đầu, kế hoạch ngay dưới, ôn thẻ nhắc một lần', async ({ phone }) => {
  const { page } = phone
  await phone.open('/')
  const next = page.getByTestId('today-next')
  // Mục chưa xong đầu tiên của kế hoạch là việc chính; nhãn là việc cụ thể
  await expect(next).toHaveAttribute('data-next', 'plan')
  await expect(page.getByTestId('today-next-title')).toHaveText('Ôn 12 thẻ cần ôn')
  await expect(page.getByTestId('today-next-detail')).toHaveText('Thẻ từ · 4 phút · 4 chặng còn lại')
  await expect(primaries(page)).toHaveCount(1)
  // Dải chặng nằm trong thẻ sân khấu; đếm xong ở đầu thẻ, chặng hiện tại có aria-current="step"
  await expect(page.getByTestId('today-plan-count')).toHaveText('Đã xong 0/4')
  const legs = page.getByTestId('stage-legs').getByTestId('stage-leg')
  // Buổi 20 phút: ôn thẻ, giáo trình, nói, kiểm tra
  await expect(legs).toHaveCount(4)
  await expect(legs.nth(0)).toHaveAttribute('aria-current', 'step')
  await expect(legs.nth(0)).toHaveAttribute('data-status', 'current')
  await expect(legs.nth(1)).toHaveAttribute('data-status', 'todo')
  // Ôn thẻ: chỉ ở chặng kế hoạch (thẻ trỏ chính chặng đó), không lặp ở liên kết phụ hay thẻ "Thẻ cần ôn" riêng
  await expect(page.getByText('Thẻ cần ôn', { exact: true })).toHaveCount(0)
  await expect(next.locator('button:not([data-testid="stage-leg"])', { hasText: /Ôn \d+ thẻ cần ôn/ })).toHaveCount(0)
  // Thẻ đầu và nút chính nằm trong màn đầu ở 390×844
  const box = await page.getByTestId('today-next-action').boundingBox()
  expect(box && box.y + box.height).toBeLessThan(600)
  // Mở "Sửa kế hoạch" (đóng mặc định) để kiểm PlanList và hàng kế hoạch
  const toggle = page.getByTestId('plan-edit-toggle')
  await expect(toggle).toHaveAttribute('aria-expanded', 'false')
  await toggle.click()
  await expect(toggle).toHaveAttribute('aria-expanded', 'true')
  // Kế hoạch nằm ngay dưới thẻ, có thời lượng; hàng của việc chính ghi "Tiếp theo"
  const plan = page.getByTestId('today-plan')
  // Hồ sơ chọn 20 phút mỗi ngày: kế hoạch không vượt (trước bản 2.0 là 27 phút)
  await expect(plan).toContainText('khoảng 18 phút')
  await expect(plan.getByText('Tiếp theo ·')).toHaveCount(1)
  // Hàng kế hoạch bấm mở bài
  await plan.getByRole('button', { name: /Jobs/ }).click()
  await expect(page).toHaveURL(/#\/journey\/course\/a2-jobs-vocabulary$/)
  expect(phone.errors).toEqual([])
})

test('Hôm nay: bỏ qua một mục thì đếm lại, nút chính sang mục kế', async ({ phone }) => {
  const { page } = phone
  await phone.open('/')
  await page.getByTestId('plan-edit-toggle').click()
  await page.getByTestId('today-plan').getByRole('button', { name: 'Bỏ qua mục này' }).first().click()
  await expect(page.getByTestId('today-plan-count')).toHaveText('Đã xong 0/3')
  await expect(page.getByTestId('stage-legs').getByTestId('stage-leg')).toHaveCount(3)
  await expect(page.getByTestId('today-next-title')).toHaveText('Jobs')
  // Ôn thẻ không còn trong kế hoạch: nhắc đúng một lần ở liên kết phụ của thẻ
  await expect(page.getByTestId('today-next').getByRole('button', { name: 'Ôn 20 thẻ cần ôn' })).toHaveCount(1)
  // Nút chính mở buổi học, chặng đang tới là bài giáo trình
  await page.getByTestId('today-next-action').click()
  await expect(page).toHaveURL(/#\/session$/)
  await page.getByTestId('session-start-leg').click()
  await expect(page).toHaveURL(/#\/journey\/course\/a2-jobs-vocabulary\?from=session$/)
  await expect(page.getByTestId('session-bar')).toContainText('chặng 1/3')
})

test('Hôm nay: bài giáo trình dở thì chính thẻ Việc tiếp theo hiện "Làm tiếp"', async ({ phone }) => {
  const { page, fx } = phone
  const at = new Date(NOW - 3_600_000).toISOString()
  await phone.open('/', {
    local: {
      [`lq.course.${fx.userId}`]: JSON.stringify({
        'a1-basic-greetings': {
          step: 1,
          item: 1,
          correct: 1,
          answered: 1,
          done: ['learn'],
          at,
          title: 'Basic Greetings',
          total: 4,
        },
      }),
    },
  })
  await expect(page.getByTestId('today-next')).toHaveAttribute('data-next', 'resume-lesson')
  await expect(page.getByTestId('today-next-title')).toHaveText('Basic Greetings')
  await expect(page.getByTestId('today-next-detail')).toHaveText('Bài giáo trình đang dở · đã xong 1/4 bước')
  await expect(page.getByTestId('today-next-action')).toHaveText('Làm tiếp')
  await expect(primaries(page)).toHaveCount(1)
  await page.screenshot({ path: test.info().outputPath('today-resume-390.png'), fullPage: true })
  await page.getByTestId('today-next-action').click()
  await expect(page).toHaveURL(/#\/journey\/course\/a1-basic-greetings$/)
  await expect(page.getByTestId('lesson-start')).toHaveText(/^Học tiếp · Bước 2\/4/)
})

test('Hôm nay 320×568: nút chính trong màn đầu, không bị thanh tab che', async ({ phone }) => {
  const { page } = phone
  await page.setViewportSize({ width: 320, height: 568 })
  await phone.open('/')
  const action = await page.getByTestId('today-next-action').boundingBox()
  const tabs = await page.locator('nav').last().boundingBox()
  expect(action && tabs && action.y + action.height).toBeLessThanOrEqual(tabs!.y)
  const doc = await page.evaluate(() => document.documentElement.scrollWidth)
  expect(doc).toBeLessThanOrEqual(320)
})

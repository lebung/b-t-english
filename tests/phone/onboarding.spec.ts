// Người mới (PLAN UX 4.4; d-en-home-03, d-en-home-18, p-en-a-07): onboarding đúng 6 bước, nút Tiếp bị khóa có lý do,
// không còn bước AI (thông tin AI ở Cài đặt), "Để sau" kết thúc trong bài học đầu tiên; Hành trình lần đầu có một
// thẻ Bắt đầu ba bước với một nút chính, không còn khối trống.
import type { Page } from '@playwright/test'
import { expect, test } from './phone'

const primaries = (page: Page) => page.locator('main [data-variant="primary"]:visible')

test('Onboarding 6 bước: khóa Tiếp có lý do, Để sau vào thẳng bài học đầu tiên', async ({ phone }) => {
  const { page } = phone
  await phone.open('/journey/onboarding', { dataset: 'fresh' })
  const counter = page.getByTestId('onboarding-counter')
  const next = page.getByTestId('onboarding-next')
  await expect(counter).toHaveText('Bước 1/6')
  await next.click()

  // Bước 2: tên và trình độ cùng một bước; chưa có tên thì Tiếp bị khóa kèm lý do
  await expect(counter).toHaveText('Bước 2/6')
  await expect(page.getByText('Tiếng Anh của bạn hiện tại thế nào?')).toBeVisible()
  const name = page.getByLabel('Tên hoặc biệt danh')
  await name.fill('')
  await expect(next).toBeDisabled()
  await expect(page.getByTestId('onboarding-blocked')).toHaveText('Nhập tên hoặc biệt danh để tiếp tục.')
  await name.fill('Minh')
  await page.getByRole('button', { name: /Sơ cấp/ }).click()
  await expect(page.getByTestId('onboarding-blocked')).toHaveCount(0)
  await next.click()

  // Bước 3: mục tiêu (mặc định đã chọn IELTS)
  await expect(counter).toHaveText('Bước 3/6')
  await next.click()

  // Bước 4: chủ đề, chưa chọn thì có lý do
  await expect(counter).toHaveText('Bước 4/6')
  if (await next.isEnabled()) {
    // hồ sơ có sẵn chủ đề: bỏ chọn hết để thấy lý do
    for (const b of await page.locator('main button[aria-pressed="true"]').all()) await b.click()
  }
  await expect(next).toBeDisabled()
  await expect(page.getByTestId('onboarding-blocked')).toHaveText('Chọn ít nhất một chủ đề để tiếp tục.')
  await page.getByRole('button', { name: /Du lịch/ }).click()
  await next.click()

  // Bước 5: lịch học, rồi bước 6 là bài xếp lớp (không còn bước AI)
  await expect(counter).toHaveText('Bước 5/6')
  await next.click()
  await expect(counter).toHaveText('Bước 6/6')
  await expect(page.getByText('AI trên điện thoại')).toHaveCount(0)
  await expect(page.getByTestId('onboarding-later')).toContainText('Học bài đầu tiên')

  // Để sau: vào thẳng bài học đầu tiên ở trình độ tự khai (A2), không dừng ở trang kế hoạch
  await page.getByTestId('onboarding-later').click()
  await expect(page).toHaveURL(/#\/journey\/course\/a2-[\w-]+$/)
  await expect(page.getByTestId('lesson-start')).toHaveText(/^Bắt đầu học/)

  // Hành trình sau đó: thẻ Bắt đầu, bài xếp lớp ghi Để sau, nút chính là bài học đầu tiên
  await phone.go('/journey')
  const start = page.getByTestId('journey-start')
  await expect(start).toHaveAttribute('data-next', 'lesson')
  await expect(page.getByTestId('journey-start-placement')).toHaveAttribute('data-state', 'skipped')
  await expect(page.getByTestId('journey-start-roadmap')).toHaveAttribute('data-state', /done|pending/)
  await expect(page.getByTestId('journey-start-action')).toHaveText('Học bài đầu tiên')
  await expect(primaries(page)).toHaveCount(1)
  expect(phone.errors).toEqual([])
})

test('Hành trình lần đầu: một thẻ Bắt đầu, không khối trống, ô kỹ năng bấm được; AI ở Cài đặt', async ({ phone }) => {
  const { page } = phone
  await phone.open('/journey', { dataset: 'empty' })
  const start = page.getByTestId('journey-start')
  await expect(start).toBeVisible()
  await expect(page.getByTestId('journey-start-steps').locator('li')).toHaveCount(3)
  await expect(primaries(page)).toHaveCount(1)
  // Thẻ Giáo trình trùng và khối "Tiếp tục từ lần trước" trống không hiện
  await expect(page.getByText('Giáo trình A1 → C2')).toHaveCount(0)
  await expect(page.getByText('Tiếp tục từ lần trước')).toHaveCount(0)
  await expect(page.getByText('Bài học gần đây của bạn sẽ hiện ở đây.')).toHaveCount(0)
  // Nút chính nằm trong màn đầu ở 390×844
  const box = await page.getByTestId('journey-start-action').boundingBox()
  expect(box && box.y + box.height).toBeLessThan(844)
  // Ô kỹ năng dẫn tới trang kỹ năng
  await page
    .getByTestId('skill-grid')
    .getByRole('button', { name: /^Từ vựng/ })
    .click()
  await expect(page).toHaveURL(/#\/vocab$/)

  await phone.go('/settings')
  await expect(page.getByTestId('settings-ai')).toContainText('100 lượt AI mỗi ngày')
  expect(phone.errors).toEqual([])
})

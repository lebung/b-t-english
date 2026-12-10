// Bài học và Thuật ngữ trên điện thoại (PLAN UX 2.9): ReadingLayout (mục lục gập, tiến độ đọc, nhớ chỗ đọc,
// "Luyện phần này" dính đáy), thuật ngữ trong bài gập lại, tự kiểm tra và "Bài tiếp theo" cuối bài,
// danh sách chương có dấu mở rộng, Thuật ngữ có ô tìm dính và dấu mở ở mỗi dòng
import { expect, test } from './phone'

test('Bài học: mục lục, tiến độ đọc, nút "Luyện phần này" dính đáy, cuối bài tự kiểm tra và bài tiếp', async ({
  phone,
}) => {
  const { page } = phone
  await phone.open('/istqb/learn/FL-1.1.1')
  const bar = page.getByTestId('action-bar')
  await expect(bar.getByRole('button', { name: 'Luyện phần này' })).toBeVisible()
  await expect(page.getByTestId('reading-progress')).toHaveAttribute('aria-valuenow', '0')

  // Mục lục gập: mở ra có các mục của bài (heading "###" và các khối riêng)
  const toc = page.getByTestId('reading-toc')
  await toc.locator('summary').click()
  const items = toc.getByTestId('reading-toc-list').getByRole('button')
  expect(await items.count()).toBeGreaterThanOrEqual(3)
  await expect(items.filter({ hasText: 'Tự kiểm tra' })).toHaveCount(1)
  await items.filter({ hasText: 'Bẫy thường gặp trong đề' }).click()
  await expect
    .poll(async () => Number(await page.getByTestId('reading-progress').getAttribute('aria-valuenow')))
    .toBeGreaterThan(0)

  // Thuật ngữ gom thành một dòng gập, mặc định đóng
  const terms = page.getByTestId('istqb-lesson-terms-box')
  await expect(terms.getByTestId('istqb-lesson-terms')).toBeHidden()
  await terms.locator('summary').click()
  await expect(terms.getByTestId('istqb-lesson-terms')).toBeVisible()

  // Cuối bài: tự kiểm tra 3 câu có sẵn (không lưu), "Bài tiếp theo" ghi tên tiếng Việt
  const check = page.getByTestId('istqb-self-check')
  await check.scrollIntoViewIfNeeded()
  await expect(check.getByText('Câu 1/3')).toBeVisible()
  const pushes = phone.cloud.pushes
  for (let i = 0; i < 3; i++) {
    const card = page.getByTestId('istqb-self-check')
    await card.locator('button[aria-pressed]').first().click()
    // Câu nhiều đáp án: chọn thêm cho đủ
    const need = await card.getByRole('button', { name: 'Kiểm tra' }).isDisabled()
    if (need) await card.locator('button[aria-pressed="false"]').first().click()
    await card.getByRole('button', { name: 'Kiểm tra' }).click()
    await expect(card.getByTestId('istqb-self-check-result')).toBeVisible()
    await card.getByRole('button', { name: i < 2 ? 'Câu tiếp' : 'Xem kết quả' }).click()
  }
  await expect(page.getByTestId('istqb-self-check-done')).toContainText(/Đúng \d\/3/)
  expect(phone.cloud.pushes).toBe(pushes)

  const next = page.getByTestId('istqb-lesson-next')
  await expect(next).toContainText('Bài tiếp theo · FL-1.1.2')
  await expect(next).toContainText('Kiểm thử và gỡ lỗi')

  // Nút dính đáy mở luyện riêng LO này
  await bar.getByRole('button', { name: 'Luyện phần này' }).click()
  await expect(page).toHaveURL(/#\/istqb\/practice\?lo=FL-1\.1\.1/)
  expect(phone.errors).toEqual([])
})

test('Bài học nhớ chỗ đọc trên máy: "Đọc tiếp" ở danh sách bài và trong bài', async ({ phone }) => {
  const { page } = phone
  await phone.open('/istqb/learn/FL-1.1.1')
  await page.getByTestId('reading-toc-open').click()
  await page.getByRole('dialog').getByRole('button', { name: /Dễ nhầm/ }).click()
  // Chỗ đọc lưu sau khi dừng cuộn
  await expect
    .poll(() => page.evaluate(() => Object.keys(localStorage).some((k) => k.startsWith('lq.reading.'))))
    .toBe(true)

  await phone.go('/istqb/learn')
  const resume = page.getByTestId('istqb-learn-resume')
  await expect(resume).toContainText('Mục tiêu điển hình của kiểm thử')
  await expect(resume).toContainText(/Đọc tiếp từ mục \d+ · Dễ nhầm/)
  await resume.click()
  const card = page.getByTestId('reading-resume')
  await expect(card).toContainText('Dễ nhầm')
  await expect(page.getByTestId('reading-progress')).toHaveAttribute('aria-valuenow', '0')
  await card.getByRole('button', { name: 'Đọc tiếp' }).click()
  await expect(card).toHaveCount(0)
  await expect(page.getByRole('heading', { name: 'Dễ nhầm' })).toBeInViewport()
  expect(phone.errors).toEqual([])
})

test('Bài học 320: thanh đáy và cuối bài không tràn ngang, nút ≥ 44px', async ({ phone }) => {
  const { page } = phone
  await phone.open('/istqb/learn/FL-1.1.1')
  await page.setViewportSize({ width: 320, height: 568 })
  const bar = page.getByTestId('action-bar')
  expect(await bar.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true)
  for (const b of await bar.getByRole('button').all())
    expect((await b.boundingBox())!.height).toBeGreaterThanOrEqual(44)
  await page.getByTestId('istqb-lesson-next').scrollIntoViewIfNeeded()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  expect(phone.errors).toEqual([])
})

test('Bài học: chương có dấu mở rộng và dòng số liệu gọn; Thuật ngữ có ô tìm dính và dấu mở ở mỗi dòng', async ({
  phone,
}) => {
  const { page } = phone
  await phone.open('/istqb/learn')
  const ch2 = page.locator('details').filter({ hasText: 'Kiểm thử trong vòng đời phát triển phần mềm' }).first()
  await expect(ch2).not.toHaveAttribute('open', '')
  await expect(ch2.locator('summary svg.lucide-chevron-down')).toHaveCount(1)
  await expect(ch2.locator('summary')).toContainText(/Đã nắm \d+\/\d+/)
  await expect(ch2.locator('summary')).not.toContainText('chưa bắt đầu')
  await ch2.locator('summary').click()
  await expect(ch2).toHaveAttribute('open', '')

  await phone.go('/istqb/glossary')
  const search = page.getByTestId('istqb-glossary-search')
  const row = page.locator('[id^="term-"] > button[aria-expanded]').nth(30)
  await row.scrollIntoViewIfNeeded()
  // Giữa danh sách, ô tìm vẫn ở đầu vùng nhìn
  await expect(search).toBeInViewport()
  await expect(row.locator('svg.lucide-chevron-down')).toHaveCount(1)
  await row.click()
  await expect(row).toHaveAttribute('aria-expanded', 'true')
  await page.getByLabel('Tìm thuật ngữ').fill('boundary')
  await expect(page.locator('[id^="term-"]').first()).toContainText(/boundary/i)
  expect(phone.errors).toEqual([])
})

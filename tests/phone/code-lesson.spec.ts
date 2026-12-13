// Bài OCP trên điện thoại (PLAN UX 5.4): khung bài đọc dài ReadingLayout như bài ISTQB (mục lục, tiến độ đọc,
// nhớ chỗ đọc, "Luyện phần này" dính đáy), chữ đậm chứa code không lộ backtick, "Bẫy thường gặp" là khung cảnh báo,
// khối code có nền riêng, cuối bài "Đã học xong" và bài tiếp theo
import { expect, test } from './phone'

test('Bài OCP: mục lục, tiến độ đọc, Luyện phần này dính đáy, không lộ backtick, cuối bài đánh dấu đã học', async ({
  phone,
}) => {
  const { page } = phone
  await phone.open('/code/learn/values')
  await expect(page.getByTestId('reading-layout')).toBeVisible()
  const bar = page.getByTestId('action-bar')
  await expect(bar.getByRole('button', { name: 'Luyện phần này' })).toBeInViewport()
  await expect(page.getByTestId('reading-progress')).toHaveAttribute('aria-valuenow', '0')

  // Không còn dấu backtick thô trong bài (chữ đậm chứa code)
  const text = (await page.getByTestId('reading-layout').innerText()) ?? ''
  expect(text).not.toContain('`')
  await expect(page.getByRole('heading', { name: /Kiểu nguyên thủy/ })).toHaveCount(1)
  await expect(page.getByTestId('md-trap').first()).toContainText('Bẫy thường gặp trong đề thi')

  // Mục lục gập: các mục "##" của bài, "Bẫy thường gặp" là mục con
  const toc = page.getByTestId('reading-toc')
  await toc.locator('summary').click()
  const items = toc.getByTestId('reading-toc-list').getByRole('button')
  expect(await items.count()).toBeGreaterThanOrEqual(6)
  await items.filter({ hasText: 'Tóm tắt' }).click()
  await expect(page.getByRole('heading', { name: 'Tóm tắt' })).toBeInViewport()
  await expect
    .poll(async () => Number(await page.getByTestId('reading-progress').getAttribute('aria-valuenow')))
    .toBeGreaterThan(50)

  // Cuối bài: đánh dấu đã học (ghi lên máy chủ), bài tiếp theo
  const done = page.getByTestId('code-lesson-done')
  await done.scrollIntoViewIfNeeded()
  const pushes = phone.cloud.pushes
  await done.getByRole('button', { name: /Đã học xong/ }).click()
  await expect(done).toContainText('Bạn đã học xong bài này.')
  await expect.poll(() => phone.cloud.pushes).toBeGreaterThan(pushes)
  await expect(page.getByTestId('code-lesson-next')).toContainText('Bài tiếp theo')

  await bar.getByRole('button', { name: 'Luyện phần này' }).click()
  await expect(page).toHaveURL(/#\/code\/practice\?area=values/)
  expect(phone.errors).toEqual([])
})

test('Bài OCP nhớ chỗ đọc trên máy: "Đọc tiếp" ở danh sách Bài OCP và trong bài', async ({ phone }) => {
  const { page } = phone
  await phone.open('/code/learn/values')
  await page.getByTestId('reading-toc-open').click()
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /Toán tử/ })
    .click()
  await expect
    .poll(() => page.evaluate(() => Object.keys(localStorage).some((k) => k.startsWith('lq.reading.'))))
    .toBe(true)

  await phone.go('/code/learn')
  const resume = page.getByTestId('code-learn-resume')
  await expect(resume).toContainText(/Đọc tiếp từ mục \d+ · 2\. Toán tử/)
  await resume.click()
  const card = page.getByTestId('reading-resume')
  await expect(card).toContainText('Toán tử')
  await card.getByRole('button', { name: 'Đọc tiếp' }).click()
  await expect(page.getByRole('heading', { name: /^2\. Toán tử/ })).toBeInViewport()
  expect(phone.errors).toEqual([])
})

test('Khối code có số dòng: còn phần khuất bên phải thì mép phải mờ dần, không khuất thì không mờ', async ({
  phone,
}) => {
  const { page } = phone
  await page.setViewportSize({ width: 320, height: 568 })
  await phone.open('/code/course/ex/lasagna')
  await page.getByTestId('course-ex-tabs').getByRole('tab').nth(2).click()
  await page.getByRole('button', { name: 'Bắt đầu luyện' }).click()
  const boxes = page.locator('main [data-testid="edge-scroll"]')
  await expect(boxes.first()).toBeVisible()
  const box = boxes.first()
  const mask = () => box.evaluate((el) => getComputedStyle(el).maskImage || getComputedStyle(el).webkitMaskImage || '')
  const over = () => box.evaluate((el) => el.scrollWidth > el.clientWidth + 1)
  // Mỗi khối: mép mờ khi và chỉ khi còn phần khuất
  expect((await mask()).includes('gradient')).toBe(await over())
  // Khung hẹp lại (dòng dài hơn khung): mép phải mờ; trả lại cỡ cũ thì hết mờ
  await box.evaluate((el) => {
    ;(el as HTMLElement).style.width = '96px'
  })
  await expect.poll(over).toBe(true)
  await expect.poll(mask).toContain('gradient')
  await box.evaluate((el) => {
    ;(el as HTMLElement).style.width = ''
  })
  await expect.poll(async () => (await mask()).includes('gradient')).toBe(await over())
  expect(phone.errors).toEqual([])
})

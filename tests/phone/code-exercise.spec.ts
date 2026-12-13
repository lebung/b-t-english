// Bài Khóa Java trên điện thoại (PLAN UX 5.3: p-code-07, p-code-13, p-code-17): thanh 4 tab dính dưới header, ô
// 44px, đổi tab thì nội dung tab mới bắt đầu ngay dưới thanh tab; ghi chú "chạy trên máy tính" chỉ ở tab Code;
// bản nháp có nút Sao chép, code khởi đầu không hiện lần hai; "Làm lại từ đầu" hỏi lại trước khi xóa.
import { expect, test } from './phone'

test('Bài Khóa Java: thanh tab dính, đổi tab về đầu nội dung, ghi chú máy tính chỉ ở tab Code', async ({ phone }) => {
  const { page } = phone
  await phone.open('/code/course/ex/lasagna')
  const bar = page.getByTestId('course-ex-tabs')
  const tabs = bar.getByRole('tab')
  await expect(tabs).toHaveCount(4)
  for (const t of await tabs.all()) expect((await t.boundingBox())!.height).toBeGreaterThanOrEqual(44)
  // Tab Bài học: không có ghi chú máy tính ở đầu bài
  await expect(page.getByTestId('course-desktop-note')).toHaveCount(0)
  await expect(page.locator('main')).not.toContainText('ứng dụng máy tính')

  // Cuộn tới cuối bài học: thanh tab vẫn dính ngay dưới header
  const header = (await page.getByTestId('app-header').boundingBox())!
  const toTasks = page.getByRole('button', { name: 'Sang nhiệm vụ' })
  await toTasks.scrollIntoViewIfNeeded()
  const stuck = (await bar.boundingBox())!
  expect(Math.abs(stuck.y - (header.y + header.height))).toBeLessThanOrEqual(2)

  // Sang nhiệm vụ: nội dung tab mới bắt đầu ngay dưới thanh tab (không giữ chỗ cuộn của bài học)
  await toTasks.click()
  await expect(tabs.nth(1)).toHaveAttribute('aria-selected', 'true')
  const content = page.locator('[data-testid="course-ex-tabs"] + *')
  await expect(content).toBeInViewport()
  const barNow = (await bar.boundingBox())!
  const contentBox = (await content.boundingBox())!
  expect(Math.abs(barNow.y - (header.y + header.height))).toBeLessThanOrEqual(2)
  expect(contentBox.y - (barNow.y + barNow.height)).toBeGreaterThanOrEqual(0)
  expect(contentBox.y - (barNow.y + barNow.height)).toBeLessThanOrEqual(24)

  // Tab Code: ghi chú máy tính một lần, không còn khối "Code khởi đầu" lặp bản nháp
  await tabs.nth(3).click()
  await expect(page.getByTestId('course-desktop-note')).toHaveCount(1)
  await expect(page.getByTestId('course-desktop-note')).toBeInViewport()
  await expect(page.locator('main')).not.toContainText('Code khởi đầu')
  expect(phone.errors).toEqual([])
})

test('Bài Khóa Java: bản nháp sao chép được, làm lại từ đầu hỏi lại', async ({ phone, context }) => {
  const { page } = phone
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await phone.open('/code/course/ex/lasagna')
  await page.getByTestId('course-ex-tabs').getByRole('tab', { name: 'Code' }).click()

  const draft = page.getByRole('textbox', { name: /^Bản nháp / })
  await draft.click()
  await draft.press('Control+End')
  await draft.pressSequentially('\n// nháp trên điện thoại')
  await expect(page.getByTestId('course-draft-status')).toHaveText('Đã lưu trên máy này')

  await page.getByTestId('course-draft-copy').click()
  await expect(page.getByTestId('course-draft-status')).toContainText('Đã chép')
  // Bảng nháp hệ thống của trình duyệt thử có thể thêm khoảng trắng cuối dòng: so theo nội dung từng dòng
  const lines = (t: string) => t.split('\n').map((l) => l.trimEnd())
  const clip = await page.evaluate(() => navigator.clipboard.readText())
  expect(lines(clip)).toEqual(lines(await draft.inputValue()))
  expect(clip).toContain('// nháp trên điện thoại')

  // Làm lại từ đầu: hỏi lại; giữ bản nháp thì không mất chữ
  await page.getByRole('button', { name: 'Làm lại từ đầu' }).click()
  const dialog = page.getByTestId('confirm-dialog')
  await expect(dialog).toBeVisible()
  await dialog.getByRole('button', { name: 'Giữ bản nháp' }).click()
  await expect(draft).toHaveValue(/nháp trên điện thoại/)
  await page.getByRole('button', { name: 'Làm lại từ đầu' }).click()
  await page.getByTestId('confirm-dialog-ok').click()
  await expect(draft).not.toHaveValue(/nháp trên điện thoại/)
  expect(phone.errors).toEqual([])
})

// Chế độ tập trung của màn làm bài ISTQB (PLAN UX 2.1): header thu gọn, hộp thoại Thoát, lưu và làm tiếp, hủy bài
import { expect, test } from './phone'

test('ISTQB: header tập trung, Thoát qua hộp thoại, lưu rồi làm tiếp, hủy bài', async ({ phone }) => {
  const { page, fx } = phone
  const key = `lq.istqb.run.${fx.userId}`
  await phone.open('/istqb/exam', { local: { [key]: JSON.stringify(fx.practice5) } })

  // Header thu gọn: lùi · tên bài · đồng hồ; không có nút đổi chế độ, đồng bộ, Cài đặt
  const header = page.getByTestId('focus-header')
  await expect(header.getByRole('heading', { level: 1 })).toHaveText('Luyện thích ứng')
  await expect(header.getByTestId('exam-timer')).toBeVisible()
  await expect(page.getByTestId('mode-switch')).toHaveCount(0)
  await expect(page.getByRole('link', { name: 'Cài đặt' })).toHaveCount(0)
  await expect(page.getByTestId('sync-button')).toHaveCount(0)
  // "1/5" chỉ ở thanh đáy, không lặp ở header
  await expect(page.getByTestId('exam-counter')).toHaveText('1/5')
  await expect(header).not.toContainText('1/5')

  // Trả lời câu 1, sang câu 2
  const need = fx.practice5!.items[0]!.select
  const options = page.locator('main button[aria-pressed]')
  for (let k = 0; k < need; k++) await options.nth(k).click()
  await page.getByRole('button', { name: 'Câu sau' }).click()
  await expect(page.getByTestId('exam-counter')).toHaveText('2/5')

  // Lùi mở hộp thoại Thoát; "Tiếp tục làm bài" đóng lại, vẫn ở câu 2
  await page.getByTestId('focus-exit').click()
  const dialog = page.getByRole('dialog', { name: 'Thoát bài làm' })
  await expect(dialog).toContainText('Bài đã được lưu. Bạn muốn làm gì?')
  await expect(dialog.getByTestId('exit-save')).toBeFocused()
  await dialog.getByRole('button', { name: 'Tiếp tục làm bài' }).click()
  await expect(dialog).toHaveCount(0)
  await expect(page).toHaveURL(/#\/istqb\/exam$/)

  // "Lưu và thoát": rời màn thi, bài vẫn còn; làm tiếp mở đúng câu chưa trả lời, câu 1 giữ đáp án
  await page.getByTestId('focus-exit').click()
  await page.getByRole('dialog', { name: 'Thoát bài làm' }).getByRole('button', { name: 'Lưu và thoát' }).click()
  await expect(page).toHaveURL(/#\/istqb\/practice$/)
  // Về header thường (chip đổi chế độ chỉ ở trang đầu từ PLAN UX 3.5, nên kiểm header và nút Cài đặt)
  await expect(page.getByTestId('app-header')).toBeVisible()
  await expect(page.getByRole('link', { name: 'Cài đặt' })).toBeVisible()
  const saved = JSON.parse((await page.evaluate((k) => localStorage.getItem(k), key)) ?? 'null') as {
    items: { given: string[] }[]
  } | null
  expect(saved?.items[0]?.given).toHaveLength(need)
  await page.getByRole('button', { name: 'Làm tiếp' }).click()
  await expect(page.getByTestId('exam-counter')).toHaveText('2/5')

  // "Hủy bài này" hỏi lại; "Xóa bài làm" xóa bài đang làm
  await page.getByTestId('focus-exit').click()
  await page.getByTestId('exit-discard').click()
  const confirm = page.getByRole('dialog', { name: 'Hủy bài này?' })
  await expect(confirm).toContainText('Bài chưa nộp sẽ bị xóa')
  await confirm.getByRole('button', { name: 'Xóa bài làm' }).click()
  await expect(page).toHaveURL(/#\/istqb\/practice$/)
  expect(await page.evaluate((k) => localStorage.getItem(k), key)).toBeNull()
  await expect(page.getByText('Bạn đang có bài chưa nộp')).toHaveCount(0)
  expect(phone.errors).toEqual([])
})

test('ISTQB: sang câu mới thì về đầu câu', async ({ phone }) => {
  const { page, fx } = phone
  await page.setViewportSize({ width: 320, height: 568 })
  await phone.open('/istqb/exam', { local: { [`lq.istqb.run.${fx.userId}`]: JSON.stringify(fx.practice5) } })
  const main = page.locator('main')
  await expect(page.locator('main button[aria-pressed]').last()).toBeAttached()
  // Cuộn xuống cuối câu 1 (thử lại tới khi nội dung đã dựng xong)
  await expect.poll(() => main.evaluate((m) => (m.scrollTo({ top: m.scrollHeight }), m.scrollTop))).toBeGreaterThan(0)
  await page.getByRole('button', { name: 'Câu sau' }).click()
  await expect(page.getByTestId('exam-counter')).toHaveText('2/5')
  await expect.poll(() => main.evaluate((m) => m.scrollTop)).toBe(0)

  // Header và thanh đáy chiếm không quá 25% chiều cao ở 320×568; nút thanh đáy cao ít nhất 44px
  const h = async (sel: string) => (await page.locator(sel).boundingBox())?.height ?? 0
  const chrome = (await h('[data-testid="focus-header"]')) + (await h('[data-testid="action-bar"]'))
  expect(chrome).toBeLessThanOrEqual(568 * 0.25)
  for (const b of await page.getByTestId('action-bar').getByRole('button').all())
    expect((await b.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44)
  expect(phone.errors).toEqual([])
})

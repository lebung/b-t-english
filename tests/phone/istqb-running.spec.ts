// Đang có bài ISTQB làm dở (PLAN UX 2.5): nút bắt đầu không bị tắt, bấm thì hỏi "Làm tiếp bài cũ" hay
// "Hủy bài cũ và bắt đầu đề này"; hủy bài dùng ConfirmDialog; trang kết quả bị khóa có "Làm tiếp bài đang dở";
// trang Luyện thi đặt các bài thi trước khối ngôn ngữ đề thi.
import { expect, test } from './phone'

test('ISTQB có bài dở: bắt đầu bài khác thì hỏi làm tiếp hay hủy bài cũ', async ({ phone }) => {
  const { page, fx } = phone
  const key = `lq.istqb.run.${fx.userId}`
  await phone.open('/istqb/practice', { local: { [key]: JSON.stringify(fx.running) } })

  // Các bài thi đứng trước khối ngôn ngữ đề thi
  const startStd = page.getByTestId('istqb-start-standard')
  const lang = page.getByRole('radiogroup', { name: 'Ngôn ngữ đề thi' })
  expect((await startStd.boundingBox())!.y).toBeLessThan((await lang.boundingBox())!.y)
  // Có bài dở: nút bắt đầu vẫn bấm được; nút chính duy nhất là "Làm tiếp"
  await expect(startStd).toBeEnabled()
  await expect(startStd).not.toHaveAttribute('data-variant', 'primary')
  await expect(page.locator('main [data-variant="primary"]')).toHaveCount(1)

  // Bấm "Luyện 20 câu": hỏi; "Làm tiếp bài cũ" mở bài đang dở
  await page.getByTestId('istqb-start-adaptive').click()
  const ask = page.getByRole('dialog', { name: 'Bạn đang có bài chưa nộp' })
  await expect(ask).toContainText('chưa nộp')
  await expect(ask.getByRole('button', { name: 'Làm tiếp bài cũ' })).toBeFocused()
  await ask.getByRole('button', { name: 'Làm tiếp bài cũ' }).click()
  await expect(page).toHaveURL(/#\/istqb\/exam$/)
  await expect(page.getByTestId('exam-counter')).toHaveText('13/40')
  const before = JSON.parse((await page.evaluate((k) => localStorage.getItem(k), key)) ?? 'null') as { id: string }

  // Quay lại Luyện thi, bấm lại: "Hủy bài cũ và bắt đầu đề này" xóa bài cũ, bắt đầu luyện thích ứng
  await page.getByTestId('focus-exit').click()
  await page.getByTestId('exit-save').click()
  await expect(page).toHaveURL(/#\/istqb\/practice$/)
  await page.getByTestId('istqb-start-adaptive').click()
  await page.getByRole('dialog', { name: 'Bạn đang có bài chưa nộp' }).getByTestId('istqb-running-replace').click()
  await expect(page).toHaveURL(/#\/istqb\/exam$/)
  await expect(page.getByTestId('focus-header').getByRole('heading', { level: 1 })).toHaveText('Luyện thích ứng')
  const after = JSON.parse((await page.evaluate((k) => localStorage.getItem(k), key)) ?? 'null') as {
    id: string
    mode: string
  }
  expect(after.id).not.toBe(before.id)
  expect(after.mode).toBe('adaptive')
  expect(phone.errors).toEqual([])
})

test('ISTQB có bài dở: hủy bài bằng ConfirmDialog "Tiếp tục làm bài" / "Xóa bài làm"', async ({ phone }) => {
  const { page, fx } = phone
  const key = `lq.istqb.run.${fx.userId}`
  await phone.open('/istqb/practice', { local: { [key]: JSON.stringify(fx.running) } })
  await page.getByRole('button', { name: 'Hủy bài này' }).click()
  const dialog = page.getByRole('dialog', { name: 'Hủy bài này?' })
  await expect(dialog).toContainText('Bài chưa nộp sẽ bị xóa')
  const keep = dialog.getByRole('button', { name: 'Tiếp tục làm bài' })
  await expect(keep).toBeFocused()
  await keep.click()
  await expect(dialog).toHaveCount(0)
  expect(await page.evaluate((k) => localStorage.getItem(k), key)).not.toBeNull()

  await page.getByRole('button', { name: 'Hủy bài này' }).click()
  const del = page.getByRole('dialog', { name: 'Hủy bài này?' }).getByRole('button', { name: 'Xóa bài làm' })
  await expect(del).toHaveAttribute('data-variant', 'danger')
  await del.click()
  expect(await page.evaluate((k) => localStorage.getItem(k), key)).toBeNull()
  await expect(page.getByText('Bạn đang có bài chưa nộp')).toHaveCount(0)
  // Không còn bài dở: đề chuẩn lại là nút chính
  await expect(page.getByTestId('istqb-start-standard')).toHaveAttribute('data-variant', 'primary')
  expect(phone.errors).toEqual([])
})

test('ISTQB có bài dở: trang kết quả tạm ẩn đáp án có "Làm tiếp bài đang dở"', async ({ phone }) => {
  const { page, fx } = phone
  const submitted = fx.datasets.main
    .filter((r) => r.tbl === 'istqb_attempts')
    .map((r) => JSON.parse(String(r.data.data)) as { id: string; status: string })
    .find((a) => a.status === 'submitted')
  expect(submitted).toBeTruthy()
  await phone.open(`/istqb/result/${submitted!.id}`, {
    local: { [`lq.istqb.run.${fx.userId}`]: JSON.stringify(fx.running) },
  })
  await page.getByTestId('istqb-result-resume').click()
  await expect(page).toHaveURL(/#\/istqb\/exam$/)
  await expect(page.getByTestId('exam-counter')).toHaveText('13/40')
  expect(phone.errors).toEqual([])
})

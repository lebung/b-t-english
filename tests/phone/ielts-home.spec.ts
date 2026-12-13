// Trang chủ IELTS trên điện thoại (PLAN UX 5.5; p-en-b-04): lần đầu có thẻ Bắt đầu một nút chính; có bài thì thẻ tổng
// hợp band (Band ước tính / Mục tiêu, nút "?", 4 kỹ năng một hàng); bài dở thì "Làm tiếp" (kể cả nháp từ bản trước
// không có savedAt); Luyện từng phần đứng trước Đề thi thử đầy đủ; đề thi thử có trạng thái và "Đề tiếp theo".
import { expect, test } from './phone'

for (const size of [
  { width: 390, height: 844 },
  { width: 320, height: 568 },
]) {
  test(`IELTS lần đầu ${size.width}: thẻ Bắt đầu có một nút chính trong màn đầu, mở bài Nghe`, async ({ phone }) => {
    const { page } = phone
    await page.setViewportSize(size)
    await phone.open('/ielts', { dataset: 'empty' })
    const card = page.getByTestId('ielts-next')
    await expect(card).toHaveAttribute('data-next', 'start')
    await expect(page.getByTestId('ielts-summary')).toHaveCount(0)
    const action = page.getByTestId('ielts-next-action')
    await expect(action).toHaveText(/Làm bài Nghe · 30 phút/)
    await expect(action).toBeInViewport({ ratio: 1 })
    // Một nút chính trên cả trang
    await expect(page.locator('main [data-variant="primary"]')).toHaveCount(1)
    // Luyện từng phần đứng trước Đề thi thử đầy đủ
    const practice = await page.getByTestId('ielts-practice').boundingBox()
    const mocks = await page.getByTestId('ielts-mocks').boundingBox()
    expect(practice!.y).toBeLessThan(mocks!.y)
    await action.click()
    await expect(page).toHaveURL(/#\/ielts\/test\/listening\/lt_test_1$/)
    expect(phone.errors).toEqual([])
  })
}

test('IELTS có bài: thẻ tổng hợp 4 kỹ năng một hàng, nút "?" mở cách tính band, đề thi thử phân biệt được', async ({
  phone,
}) => {
  const { page } = phone
  await phone.open('/ielts')
  const summary = page.getByTestId('ielts-summary')
  await expect(summary).toBeInViewport()
  await expect(summary).toContainText('Band ước tính')
  await expect(summary).toContainText('Mục tiêu')
  // 4 kỹ năng cùng một hàng
  const cells = page.getByTestId('ielts-skill-bands').locator(':scope > div')
  await expect(cells).toHaveCount(4)
  const ys = await cells.evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().top)))
  expect(new Set(ys).size).toBe(1)
  await summary.getByRole('button', { name: 'Cách tính band' }).click()
  await expect(page.getByRole('dialog')).toContainText('Band tổng là trung bình 4 kỹ năng')
  await page.keyboard.press('Escape')

  // Đã có Nghe, chưa có Đọc: Việc tiếp theo là làm bài Đọc
  await expect(page.getByTestId('ielts-next')).toHaveAttribute('data-next', 'practice')
  await expect(page.getByTestId('ielts-next-action')).toHaveText(/Làm bài Đọc/)

  // Đề thi thử: tên "Đề thi thử n", chủ đề khác nhau, trạng thái, đúng một "Đề tiếp theo"
  const mocks = page.getByTestId('ielts-mocks')
  await expect(mocks.getByText('Đề thi thử 1', { exact: true })).toHaveCount(1)
  await expect(mocks.getByText('Đề tiếp theo')).toHaveCount(1)
  await expect(page.getByTestId('ielts-mock-1')).toContainText('Chưa làm')
  const themes = await mocks.getByTestId('ielts-mock-theme').allTextContents()
  expect(new Set(themes).size).toBe(themes.length)
  // Bài luyện có dòng phụ số câu · thời lượng, bài đã làm có band
  await page.getByTestId('ielts-practice').getByRole('radio', { name: 'Nghe' }).click()
  await expect(page.getByTestId('ielts-practice-lt_test_1')).toContainText('40 câu · 30 phút')
  await expect(page.getByTestId('ielts-practice-lt_test_1')).toContainText('Band')
  expect(phone.errors).toEqual([])
})

test('IELTS có bài dở (nháp từ bản trước, không có savedAt): Làm tiếp mở lại đúng bài', async ({ phone }) => {
  const { page, fx } = phone
  await phone.open('/ielts', {
    local: {
      [`lq.ielts.draft.${fx.userId}.reading:rt_academic_2:solo`]: JSON.stringify({
        answers: { '1': 'TRUE' },
        elapsed: 420,
      }),
    },
  })
  const card = page.getByTestId('ielts-next')
  await expect(card).toHaveAttribute('data-next', 'resume')
  await expect(page.getByTestId('ielts-next-title')).toHaveText('Academic Reading Test 2 đang làm dở')
  await page.getByTestId('ielts-next-action').click()
  await expect(page).toHaveURL(/#\/ielts\/test\/reading\/rt_academic_2$/)
  expect(phone.errors).toEqual([])
})

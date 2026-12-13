// Trang Hôm nay của Lập trình trên điện thoại (PLAN UX 5.1): một Việc tiếp theo chọn từ cả Khóa Java và Luyện thi
// OCP (lộ trình vừa làm gần nhất đi trước, lộ trình còn lại là liên kết phụ), một nút chính, hai dòng tiến độ,
// dòng kỳ thi ở cuối; bản đồ Khóa Java một thẻ quyết định khi chưa xếp lớp, tầng chưa mở gập lại.
import { expect, test } from './phone'

const primaries = 'main [data-variant="primary"]'

test('Lập trình Hôm nay: một việc tiếp theo, ưu tiên lộ trình vừa làm, hai dòng tiến độ', async ({ phone }) => {
  const { page } = phone
  await phone.open('/code')

  // Dữ liệu mẫu có bài OCP đã làm: việc tiếp theo là OCP, Khóa Java là liên kết phụ
  const next = page.getByTestId('code-next')
  await expect(next).toBeInViewport()
  await expect(next).toHaveAttribute('data-next', /^cert-/)
  await expect(page.locator(primaries)).toHaveCount(1)
  await expect(next.getByRole('button', { name: 'Khóa Java' })).toBeVisible()
  await expect(page.getByTestId('code-track-course')).toContainText('Khóa Java')
  await expect(page.getByTestId('code-track-cert')).toContainText('Luyện thi OCP')
  await expect(page.getByTestId('code-exam-line')).toContainText('Oracle 1Z0-830 · 50 câu · 120 phút')

  // Mở một bài Khóa Java rồi quay lại: Khóa Java đi trước, OCP thành liên kết phụ
  await page.getByTestId('code-track-course').click()
  await expect(page).toHaveURL(/#\/code\/course$/)
  await page.getByTestId('course-node-lasagna').click()
  await expect(page).toHaveURL(/#\/code\/course\/ex\/lasagna$/)
  await phone.go('/code')
  await expect(next).toHaveAttribute('data-next', /^(placement|course)$/)
  await expect(next.getByRole('button', { name: 'Luyện thi OCP' })).toBeVisible()
  await expect(page.locator(primaries)).toHaveCount(1)
  expect(phone.errors).toEqual([])
})

test('Khóa Java: chưa xếp lớp chỉ một thẻ quyết định, tầng chưa mở gập lại', async ({ phone }) => {
  const { page } = phone
  await phone.open('/code/course')
  const next = page.getByTestId('course-next')
  await expect(next).toHaveAttribute('data-next', 'placement')
  await expect(page.locator(primaries)).toHaveCount(1)
  await expect(next.getByRole('button', { name: 'Tôi mới bắt đầu, học từ bài 1' })).toBeVisible()

  const locked = page.getByTestId('course-locked-floors')
  await expect(locked).toContainText('bài chưa mở')
  await locked.click()
  await expect(page.getByTestId('course-floor-2')).toBeVisible()
  // Tên tiếng Anh không in lần thứ hai khi trùng tên hiển thị
  for (const node of await page.locator('[data-testid^="course-node-"]').all()) {
    const lines = (await node.locator('.font-semibold, .text-caption.truncate').allTextContents()).map((t) =>
      t.trim().toLowerCase(),
    )
    expect(new Set(lines).size).toBe(lines.length)
  }
  expect(phone.errors).toEqual([])
})

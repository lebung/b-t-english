// Trạng thái rỗng, không tìm thấy và cần mạng trên điện thoại (PLAN UX 3.7)
import type { Page } from '@playwright/test'
import { expect, test } from './phone'

const tabsOf = (page: Page) => page.getByRole('navigation', { name: 'Main' })

test('Ôn thẻ trống có bước tiếp theo trên điện thoại, không bảo mở máy tính', async ({ phone }) => {
  const { page } = phone
  await phone.open('/review', { dataset: 'fresh' })
  const main = page.locator('main')
  await expect(main.getByRole('heading', { name: 'Chưa có thẻ để ôn' })).toBeVisible()
  await expect(main.getByRole('button', { name: 'Chọn gói từ theo trình độ' })).toBeVisible()
  await expect(main).not.toContainText('máy tính')
  await main.getByRole('button', { name: 'Thêm từ đầu tiên' }).click()
  await expect(page).toHaveURL(/#\/vocab\/add$/)
  expect(phone.errors).toEqual([])
})

test('Tiến độ lần đầu: một câu giải thích và một hành động thay cho bức tường số 0', async ({ phone }) => {
  const { page } = phone
  await phone.open('/stats', { dataset: 'fresh' })
  const first = page.getByTestId('stats-first-run')
  await expect(first).toBeVisible()
  await expect(first.getByRole('button', { name: 'Học 5 phút đầu tiên' })).toBeVisible()
  await expect(page.getByText('Tổng XP')).toHaveCount(0)
  // Biểu đồ rỗng vẫn có đường nền
  await expect(page.getByText('Số phút mỗi ngày')).toBeVisible()
  expect(phone.errors).toEqual([])
})

test('Bài không tồn tại: "Không tìm thấy bài" và nút về danh sách, không có Thử lại, thanh tab còn', async ({
  phone,
}) => {
  const { page } = phone
  await phone.open('/journey/course/khong-co-bai-nay')
  const main = page.locator('main')
  await expect(main.getByRole('heading', { name: 'Không tìm thấy bài' })).toBeVisible()
  await expect(main.getByRole('button', { name: 'Thử lại' })).toHaveCount(0)
  await expect(tabsOf(page)).toBeVisible()
  await main.getByRole('link', { name: 'Về giáo trình' }).click()
  await expect(page).toHaveURL(/#\/journey\/course$/)

  // Bài kiểm tra thiếu chương: câu dễ hiểu, không ẩn thanh tab
  await phone.go('/journey/test')
  await expect(main.getByRole('heading', { name: 'Không mở được bài kiểm tra này' })).toBeVisible()
  await expect(tabsOf(page)).toBeVisible()
  expect(phone.errors).toEqual([])
})

test('Ngoại tuyến: việc cần AI báo trước, nút tạo truyện khóa và ghi "Cần mạng"', async ({ phone }) => {
  const { page } = phone
  await phone.open('/stories')
  const create = page.getByTestId('cinema-create')
  await expect(create).toBeEnabled()
  await page.context().setOffline(true)
  await expect(create).toBeDisabled()
  await expect(page.locator('main')).toContainText('Cần mạng')

  // Gia sư ISTQB: báo trước khi gửi, vẫn trả lời từ tài liệu có sẵn (mở trang khi còn mạng để tải xong mã trang)
  await page.context().setOffline(false)
  await phone.go('/istqb/tutor')
  await expect(page.getByTestId('istqb-tutor-input')).toBeVisible()
  await expect(page.getByTestId('needs-network')).toHaveCount(0)
  await page.context().setOffline(true)
  await expect(page.getByTestId('needs-network')).toContainText('Gia sư AI cần mạng')
  await page.context().setOffline(false)
  await expect(page.getByTestId('needs-network')).toHaveCount(0)
  expect(phone.errors).toEqual([])
})

// Phân vai các trang tiến độ trên điện thoại (PLAN UX 4.3): Huấn luyện AI, Báo cáo, Phiêu lưu, Hành trình, Tiến độ.
import { expect, test } from './phone'

test('Huấn luyện AI: tab trang con gạch chân, kỳ gộp một hàng, nhận định đứng trước, không lặp số liệu', async ({
  phone,
}) => {
  const { page } = phone
  await phone.open('/coach')
  const tabs = page.getByTestId('coach-tabs')
  await expect(tabs.getByRole('link', { name: 'Thói quen học' })).toHaveAttribute('aria-current', 'page')
  // Không còn chip bo tròn cho tab trang
  await expect(tabs.locator('.rounded-full.border')).toHaveCount(0)
  // Chọn kỳ nằm trong Sheet mở từ nhãn kỳ
  await page.getByRole('button', { name: /Đổi kỳ/ }).click()
  await page.getByRole('radio', { name: 'Tháng' }).click()
  await expect(page.getByTestId('coach-period')).toContainText('Tháng')
  // Nhận định AI đứng trước ba số thói quen; không còn 8 ô số và lịch đều đặn (đã ở Tiến độ)
  const insight = await page.getByRole('heading', { name: 'Nhận định của AI' }).boundingBox()
  const habit = await page.getByTestId('coach-habit').boundingBox()
  expect(insight!.y).toBeLessThan(habit!.y)
  await expect(page.getByText('Mở ứng dụng', { exact: true })).toHaveCount(0)
  await expect(page.getByText(/Lịch đều đặn/)).toHaveCount(0)
  await page.getByTestId('coach-see-stats').click()
  await expect(page).toHaveURL(/#\/stats$/)
  expect(phone.errors).toEqual([])
})

test('Huấn luyện AI: người mới không thấy cảnh báo, chỉ một lời mời học', async ({ phone }) => {
  const { page } = phone
  await phone.open('/coach', { dataset: 'fresh' })
  await expect(page.getByText('Chưa có số liệu kỳ này')).toBeVisible()
  await expect(page.getByText('Điểm cần chú ý')).toHaveCount(0)
  await expect(page.getByText(/0% bài trong kế hoạch/)).toHaveCount(0)
  expect(phone.errors).toEqual([])
})

test('Báo cáo: một nút phụ Tạo báo cáo mở Sheet chọn kỳ, không còn ba nút + Ngày/+ Tuần/+ Tháng', async ({ phone }) => {
  const { page } = phone
  await phone.open('/coach/reports')
  await expect(page.getByRole('button', { name: /^\+ (Ngày|Tuần|Tháng)$/ })).toHaveCount(0)
  const create = page.getByTestId('coach-report-create')
  await expect(create).toHaveAttribute('data-variant', 'secondary')
  // Một báo cáo: chưa cần bộ lọc
  await expect(page.getByRole('radiogroup', { name: 'Lọc báo cáo theo kỳ' })).toHaveCount(0)
  await create.click()
  const sheet = page.getByRole('dialog', { name: 'Tạo báo cáo cho kỳ nào?' })
  await expect(sheet.getByRole('button', { name: 'Tuần này' })).toBeVisible()
  await expect(sheet).toContainText('lượt AI')
  expect(phone.errors).toEqual([])
})

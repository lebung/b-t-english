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

test('Phiêu lưu: nên luyện và nhiệm vụ trước bản đồ thu gọn; 6 huy hiệu, chưa đạt viền xám; số nói theo phút', async ({
  phone,
}) => {
  const { page } = phone
  await phone.open('/adventure')
  const rec = await page.getByTestId('adventure-recommend').boundingBox()
  const quests = await page.getByText('Nhiệm vụ ngày').boundingBox()
  const map = page.getByTestId('adventure-map')
  const mapBox = await map.boundingBox()
  expect(rec!.y).toBeLessThan(quests!.y)
  expect(quests!.y).toBeLessThan(mapBox!.y)
  // Khiên ngày nghỉ là một dòng trạng thái
  await expect(page.getByTestId('adventure-shield')).toContainText('Khiên ngày nghỉ:')
  // Bản đồ thu gọn, mở được cả bảy vùng
  await expect(map).toHaveAttribute('data-collapsed', 'true')
  expect(mapBox!.height).toBeLessThan(340)
  await page.getByTestId('adventure-map-toggle').click()
  await expect(map).toHaveAttribute('data-collapsed', 'false')
  // Thành tích: 6 huy hiệu, đã đạt đứng trước; Xem tất cả mở cả lưới
  const grid = page.getByTestId('adventure-achievements')
  await expect(grid.getByRole('button')).toHaveCount(6)
  await expect(grid.getByRole('button').first()).toHaveAttribute('data-done', 'true')
  await page.getByTestId('adventure-achievements-all').click()
  expect(await grid.getByRole('button').count()).toBeGreaterThan(6)
  // Thành tích nói đếm giây hiện theo phút/giờ
  await grid.getByRole('button', { name: /Mở khóa giọng nói/ }).click()
  await expect(page.getByTestId('achievement-progress')).toHaveText(/\/5 phút$/)
  expect(phone.errors).toEqual([])
})

test('Hành trình: kế hoạch dài hạn, giáo trình và lưới kỹ năng; việc hôm nay chỉ một hàng, không lặp ôn thẻ, nhiệm vụ, biểu đồ', async ({
  phone,
}) => {
  const { page } = phone
  await phone.open('/journey')
  await expect(page.getByTestId('journey-roadmap')).toBeVisible()
  await expect(page.getByText('Kỹ năng của bạn')).toBeVisible()
  // Buổi 20 phút: ôn thẻ, giáo trình, nói, kiểm tra; cùng số với trang Hôm nay
  await expect(page.getByTestId('journey-today')).toHaveText('Buổi học hôm nay · Đã xong 0/4')
  await expect(page.getByText('Nhiệm vụ hằng ngày')).toHaveCount(0)
  await expect(page.getByText('thẻ cần ôn', { exact: true })).toHaveCount(0)
  await expect(page.getByText(/Tuần này \(phút học\)/)).toHaveCount(0)
  await page.getByTestId('journey-today').click()
  await expect(page).toHaveURL(/#\/$/)
  // Tiến độ: biểu đồ kỹ năng còn, lưới trình độ từng kỹ năng chỉ ở Hành trình; nhãn khoảng thời gian rõ ràng
  await phone.go('/stats')
  await expect(page.getByText(/^7 ngày qua:/)).toBeVisible()
  await expect(page.getByText(/% tới B1/)).toHaveCount(0)
  await page.getByTestId('stats-see-skills').click()
  await expect(page).toHaveURL(/#\/journey$/)
  expect(phone.errors).toEqual([])
})

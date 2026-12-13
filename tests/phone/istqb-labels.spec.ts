// Nhãn chương, LO và mức sẵn sàng trên điện thoại (PLAN UX 2.8): tên chương tiếng Việt như máy tính,
// LO hiện tên tiếng Việt kèm mã, chưa có đề chuẩn thì không gắn "Chưa sẵn sàng" màu đỏ
import { expect, test } from './phone'

test('ISTQB: tên chương tiếng Việt ở Bài học, bài học một LO và Phân tích', async ({ phone }) => {
  const { page } = phone
  await phone.open('/istqb/learn')
  await expect(page.getByText('Cơ bản về kiểm thử', { exact: true })).toBeVisible()
  await expect(page.getByText('Fundamentals of Testing')).toHaveCount(0)

  await phone.open('/istqb/learn/FL-1.1.1')
  await expect(page.getByText('Chương 1 · Cơ bản về kiểm thử')).toBeVisible()
  await expect(page.getByText('K1 · Nhớ')).toBeVisible()

  // Phân tích chia 3 tab (PLAN 2.7): chương và bảng LO ở tab Theo chương/LO; bảng LO mặc định ẩn LO chưa làm
  await phone.open('/istqb/dashboard?tab=chapters')
  await expect(page.getByText('Chương 4 · Phân tích và thiết kế kiểm thử').first()).toBeVisible()
  await expect(page.getByText('Test Analysis and Design')).toHaveCount(0)
  // Bảng LO: tên tiếng Việt là chính, câu LO tiếng Anh không còn là dòng chính
  await page.getByTestId('istqb-lo-unattempted').click()
  const table = page.getByTestId('istqb-lo-table')
  await expect(table.getByText('Mục tiêu điển hình của kiểm thử')).toBeVisible()
  await expect(table.getByText('Identify typical test objectives')).toHaveCount(0)
  expect(phone.errors).toEqual([])
})

test('ISTQB: chưa có đề chuẩn thì mức sẵn sàng là chữ xám "Chưa đủ dữ liệu – cần 1 đề chuẩn"', async ({ phone }) => {
  const { page } = phone
  await phone.open('/istqb', { dataset: 'empty' })
  const level = page.getByTestId('istqb-readiness')
  await expect(level).toHaveText('Chưa đủ dữ liệu – cần 1 đề chuẩn')
  await expect(page.getByText('Chưa sẵn sàng', { exact: true })).toHaveCount(0)
  // Không tô màu đỏ (chữ xám trung tính)
  expect(await level.evaluate((el) => el.className)).not.toMatch(/text-danger|bg-danger/)
  // 320: mức dài xuống dòng trong nút, không tràn ra ngoài màn (lỗi ảnh GĐ6 6.3: whitespace-nowrap cả mức)
  await page.setViewportSize({ width: 320, height: 568 })
  const open = page.getByTestId('istqb-readiness-open')
  const box = await open.boundingBox()
  expect(box!.x + box!.width).toBeLessThanOrEqual(320)
  expect(await open.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true)
  expect(phone.errors).toEqual([])
})

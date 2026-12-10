// Cài đặt, đăng xuất, nhắc học và lịch nhắc trên điện thoại (PLAN UX 3.8)
import { expect, test } from './phone'

test('Cài đặt chia nhóm; Đăng xuất là hàng riêng, bấm mở hộp xác nhận nói rõ giữ gì, mất gì', async ({ phone }) => {
  const { page, fx } = phone
  await phone.open('/settings', {
    local: { [`lq.istqb.run.${fx.userId}`]: JSON.stringify({ status: 'in_progress', items: [] }) },
  })
  const main = page.locator('main')
  for (const g of ['Tài khoản và đồng bộ', 'Học tập', 'Giao diện', 'Thông báo', 'Dữ liệu'])
    await expect(main.getByRole('heading', { name: g, exact: true })).toBeVisible()
  // Đồng bộ ngay không còn chung hàng với Đăng xuất
  const account = page.getByTestId('settings-account')
  await expect(account.getByRole('button', { name: 'Đồng bộ ngay' })).toBeVisible()
  await expect(account.getByRole('button', { name: 'Đăng xuất' })).toHaveCount(0)

  await page.context().setOffline(true)
  await page.getByTestId('settings-sign-out').click()
  const dialog = page.getByTestId('confirm-dialog')
  await expect(page.getByRole('dialog', { name: 'Đăng xuất khỏi điện thoại này?' })).toBeVisible()
  const facts = dialog.getByTestId('sign-out-facts')
  await expect(facts).toContainText('Bài thi đang làm dở sẽ bị xóa: Bài thi ISTQB.')
  await expect(facts).toContainText('Bạn đang ngoại tuyến: sẽ cần có mạng')
  // Quay lại: vẫn đăng nhập, bài thi dở còn nguyên
  await dialog.getByRole('button', { name: 'Quay lại' }).click()
  await expect(page.getByTestId('confirm-dialog')).toHaveCount(0)
  await expect(account).toBeVisible()
  expect(await page.evaluate((k) => localStorage.getItem(k), `lq.istqb.run.${fx.userId}`)).not.toBeNull()
  await page.context().setOffline(false)
  expect(phone.errors).toEqual([])
})

test('Dải nhắc học có "Học ngay" và "Để sau"; Để sau ẩn tới hết hôm nay', async ({ phone }) => {
  const { page } = phone
  // Tài khoản chưa học hôm nay; bật nhắc học lúc 08:00 (giờ giả lập 09:00) ngay trong Cài đặt
  await phone.open('/settings', { dataset: 'empty' })
  await page.getByRole('switch', { name: /Nhắc học mỗi ngày/ }).click()
  await page.getByLabel('Giờ nhắc').fill('08:00')
  await phone.go('/istqb')
  const nudge = page.getByTestId('study-nudge')
  await expect(nudge).toBeVisible()
  await expect(nudge.getByRole('button', { name: 'Học ngay' })).toBeVisible()
  await nudge.getByRole('button', { name: 'Để sau' }).click()
  await expect(nudge).toHaveCount(0)
  await page.reload()
  await expect(page.getByTestId('app-header')).toHaveAttribute('data-sync', 'ok')
  await expect(page.getByTestId('study-nudge')).toHaveCount(0)
  expect(phone.errors).toEqual([])
})

test('Lịch nhắc: trạng thái là chữ, không phải chip công tắc; Telegram chưa kết nối không hiện như đang bật', async ({
  phone,
}) => {
  const { page } = phone
  await phone.open('/coach/schedule')
  const main = page.locator('main')
  await expect(main.getByTestId('schedule-state').first()).toContainText(/Đang (bật|tắt) · /)
  await expect(main.getByText('Bật', { exact: true })).toHaveCount(0)
  await expect(main.getByRole('link', { name: 'Cài đặt → Thông báo' })).toBeVisible()
  expect(phone.errors).toEqual([])
})

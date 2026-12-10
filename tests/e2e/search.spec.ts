// Ctrl+K và khung theo chế độ (PLAN 3.3): kết quả của chế độ đang dùng trước, nhóm "Chế độ khác" có nhãn chế độ,
// ô trống có Mở gần đây và lệnh nhanh, đổi chế độ vì mở trang thì có thông báo; Ctrl+R, F1, Yêu thích theo chế độ
import { expect, test, type Page } from '@playwright/test'
import { instrumentIpc, setIpc } from '../visual/ipc'
import { dismissRewards, expectNoSeriousErrors, launchApp, switchMode, type LaunchedApp } from './fixtures'

let lq: LaunchedApp
test.describe.configure({ mode: 'serial' })

const go = async (page: Page, route: string) => {
  await dismissRewards(page)
  await page.evaluate((r) => (window.location.hash = `#${r}`), route)
}
const palette = (page: Page) => page.getByTestId('command-palette')
const openPalette = async (page: Page) => {
  await page.keyboard.press('Control+K')
  await expect(palette(page)).toBeVisible()
}

test.beforeAll(async () => {
  lq = await launchApp()
  await lq.page.evaluate(async () => {
    await window.lq.invoke('learner:updateProfile', { displayName: 'Huy', onboardingCompleted: true })
    await window.lq.invoke('journey:placementSkip')
  })
  await lq.page.reload()
})

test.afterAll(async () => {
  await lq?.close()
})

test('ISTQB: Ctrl+K finds lessons, terms and pages of the mode first; English results sit under "Chế độ khác"', async () => {
  const { page } = lq
  await go(page, '/')
  await switchMode(page, 'istqb')
  await expect(page.getByTestId('page-istqb')).toBeVisible()
  await openPalette(page)
  // Ô trống: lệnh nhanh của ISTQB, không có "Ôn thẻ cần ôn" của Tiếng Anh
  const box = palette(page)
  await expect(box.getByPlaceholder('Tìm bài học, thuật ngữ, câu hỏi ISTQB…')).toBeFocused()
  await expect(box.getByTestId('palette-group-quick')).toContainText('Lệnh nhanh')
  await expect(box.getByTestId('palette-group-quick')).toContainText('Chuyển sang Tiếng Anh')
  await expect(box.getByTestId('palette-group-quick')).not.toContainText('Ôn thẻ cần ôn')

  // LO: kết quả của ISTQB, không có nhóm chế độ khác
  await box.getByRole('textbox').fill('fl-1.1.1')
  const current = box.getByTestId('palette-group-current')
  await expect(current).toContainText('Bài học ISTQB · FL-1.1.1')
  await expect(box.getByTestId('palette-group-other')).toHaveCount(0)

  // Chữ có ở cả hai chế độ: nhóm ISTQB trước, nhóm "Chế độ khác" có nhãn Tiếng Anh
  await box.getByRole('textbox').fill('test')
  await expect(current).toContainText('Chế độ ISTQB')
  await expect(current).toContainText('Thuật ngữ ISTQB')
  const other = box.getByTestId('palette-group-other')
  await expect(other).toContainText('Chế độ khác')
  await expect(other).toContainText('Tiếng Anh')

  // Chọn thuật ngữ: mở Thuật ngữ, lọc sẵn và mở thẻ của thuật ngữ đó; vẫn ở ISTQB
  await current.getByRole('button').filter({ hasText: 'Thuật ngữ ISTQB' }).first().click()
  await expect(page.getByTestId('page-istqb-glossary')).toBeVisible()
  await expect(page).toHaveURL(/#\/istqb\/glossary\?term=/)
  await expect(page.getByLabel('Tìm thuật ngữ')).not.toHaveValue('')
  await expect(page.getByTestId('mode-switcher')).toHaveAttribute('data-mode', 'istqb')

  // Ô trống lần sau: "Mở gần đây" có thuật ngữ vừa mở
  await openPalette(page)
  await expect(palette(page).getByTestId('palette-group-recent')).toContainText('Thuật ngữ ISTQB')
  await page.keyboard.press('Escape')
  await expectNoSeriousErrors(lq.consoleErrors)
})

test('ISTQB: Ctrl+R stays in ISTQB, F1 lists exam keys, Favorites is not in the sidebar', async () => {
  const { page } = lq
  await go(page, '/istqb')
  await expect(page.getByTestId('page-istqb')).toBeVisible()
  await page.keyboard.press('Control+r')
  await expect(page.getByTestId('page-istqb')).toBeVisible()
  await expect(page).toHaveURL(/#\/istqb$/)
  await expect(page.getByTestId('mode-switcher')).toHaveAttribute('data-mode', 'istqb')
  await page.keyboard.press('F1')
  const dialog = page.getByRole('dialog', { name: 'Phím tắt' })
  await expect(dialog).toContainText('Đánh dấu câu (khi làm bài)')
  await expect(dialog).not.toContainText('Ôn thẻ cần ôn')
  await expect(dialog).not.toContainText('Lật thẻ')
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('sidebar').getByRole('link', { name: 'Yêu thích' })).toHaveCount(0)
  // Thanh trên ISTQB chỉ có mức sẵn sàng, không có chuỗi ngày dẫn sang Phiêu lưu của Tiếng Anh (PLAN 3.4, sửa có chủ
  // đích: trước đây kiểm chuỗi ngày không bấm được)
  await expect(page.getByTestId('topbar-streak')).toHaveCount(0)
  await expect(page.getByTestId('istqb-level')).toBeVisible()
})

test('opening an English result from ISTQB switches mode and says so', async () => {
  const { page } = lq
  await go(page, '/istqb')
  await openPalette(page)
  await palette(page).getByRole('textbox').fill('cai dat')
  // Trang chung (Cài đặt) nằm ở nhóm đang dùng; mở nó không đổi chế độ
  await expect(palette(page).getByTestId('palette-group-current')).toContainText('Cài đặt')
  await palette(page).getByRole('textbox').fill('vocabulary')
  const other = palette(page).getByTestId('palette-group-other')
  await other.getByRole('button').filter({ hasText: 'Từ vựng' }).first().click()
  await expect(page.getByTestId('mode-switcher')).toHaveAttribute('data-mode', 'english')
  await expect(page.getByText('Đã chuyển sang chế độ Tiếng Anh')).toBeVisible()
  // Ở Tiếng Anh: Ctrl+R mở ôn thẻ, Yêu thích có ở thanh bên
  await expect(page.getByTestId('sidebar').getByRole('link', { name: 'Yêu thích' })).toBeVisible()
  await page.keyboard.press('Control+r')
  await expect(page).toHaveURL(/#\/vocabulary\/review$/)
})

test('a link into another mode (not the mode switcher) announces the switch', async () => {
  const { page } = lq
  await go(page, '/')
  await expect(page.getByTestId('mode-switcher')).toHaveAttribute('data-mode', 'english')
  await go(page, '/code/cert')
  await expect(page.getByTestId('mode-switcher')).toHaveAttribute('data-mode', 'code')
  await expect(page.getByText('Đã chuyển sang chế độ Lập trình')).toBeVisible()
  // Lập trình: placeholder riêng, chủ đề OCP tìm được
  await openPalette(page)
  await expect(palette(page).getByPlaceholder('Tìm bài tập Java, chủ đề OCP, trang…')).toBeVisible()
  await palette(page).getByRole('textbox').fill('stream')
  await expect(palette(page).getByTestId('palette-group-current')).toContainText('Chủ đề OCP')
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/#\/code\/(cert\/learn\/streams|[a-z-]+)$/)
  await expectNoSeriousErrors(lq.consoleErrors)
})

// Thanh trên (PLAN 3.4, d-shell-ds-09, d-shell-ds-17): một chỉ báo nhỏ của chế độ, không lặp cấp/XP của Hôm nay;
// biểu tượng đồng bộ chỉ khi đã đăng nhập, cùng câu với app điện thoại
test('top bar: one small mode indicator, sync icon only when signed in, same sync sentences as the phone', async () => {
  const { page, app } = lq
  await go(page, '/')
  await switchMode(page, 'english')
  const header = page.locator('header').first()
  await expect(page.getByTestId('topbar-streak')).toHaveAttribute('aria-label', /^Chuỗi ngày: \d+ ngày$/)
  await expect(header.getByText('XP')).toHaveCount(0)
  await expect(header.getByRole('button', { name: 'Phím tắt (F1)' })).toBeVisible()
  // Chưa đăng nhập tài khoản: không có biểu tượng đồng bộ
  await expect(page.getByTestId('sync-button')).toHaveCount(0)

  // Giả trạng thái tài khoản (ghép trường vào sync:status, chỉ trong test)
  await instrumentIpc(app)
  const fake = async (patch: object | null) => {
    await setIpc(app, 'patch', 'sync:status', patch)
    await page.evaluate(() => window.dispatchEvent(new Event('focus')))
  }
  await fake({ signedIn: true, running: false, lastError: null, pending: 2, lastSyncAt: new Date().toISOString() })
  const btn = page.getByTestId('sync-button')
  await expect(btn).toHaveAttribute('data-sync', 'pending')
  await btn.click()
  const pop = page.getByTestId('sync-popover')
  await expect(pop).toContainText('Đã lưu trên máy · 2 việc chờ gửi')
  await expect(pop.getByRole('button', { name: 'Đồng bộ ngay' })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(pop).toHaveCount(0)
  // Lỗi mạng là ngoại tuyến (trung tính), lỗi máy chủ là "Chưa gửi được" có nút Thử lại
  await fake({ signedIn: true, lastError: 'Không kết nối được máy chủ. Kiểm tra Internet.', pending: 3 })
  await expect(btn).toHaveAttribute('data-sync', 'offline')
  await fake({ signedIn: true, lastError: 'Máy chủ đang lỗi. Thử lại sau.', pending: 1 })
  await expect(btn).toHaveAttribute('data-sync', 'failed')
  await btn.click()
  await expect(pop).toContainText('Chưa gửi được')
  await expect(pop.getByRole('button', { name: 'Thử lại' })).toBeVisible()
  // Cài đặt tài khoản dùng cùng câu
  await pop.getByRole('button', { name: 'Cài đặt tài khoản' }).click()
  await expect(page).toHaveURL(/#\/settings\/account$/)
  await fake(null)
  await expect(page.getByTestId('sync-button')).toHaveCount(0)

  // Lập trình: chỉ tiến độ khóa Java, không chuỗi ngày
  await switchMode(page, 'code')
  await expect(page.getByTestId('code-level')).toHaveAttribute('aria-label', /^Khóa Java: \d+\/\d+ bài$/)
  await expect(page.getByTestId('topbar-streak')).toHaveCount(0)
  await switchMode(page, 'english')
  await expectNoSeriousErrors(lq.consoleErrors)
})

test('Settings › Account: signing out is its own row and asks first, naming unsent work and the network', async () => {
  const { page, app } = lq
  await instrumentIpc(app)
  // Giả đã đăng nhập (chỉ trong test); danh sách sao lưu và thiết bị trả lỗi mạng như khi ngoại tuyến
  const net = { code: 'cloud_network', message: 'Không kết nối được máy chủ. Kiểm tra Internet.' }
  await setIpc(app, 'fail', 'cloud:backups', net)
  await setIpc(app, 'fail', 'cloud:devices', net)
  await setIpc(app, 'patch', 'cloud:status', { configured: true, builtIn: true, signedIn: true, email: 'hoc@vi.du' })
  await setIpc(app, 'patch', 'sync:status', { signedIn: true, pending: 2, lastError: null })
  await go(page, '/settings/account')
  await expect(page.getByTestId('account-email')).toHaveText('hoc@vi.du')
  await page.getByTestId('account-signout').click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toContainText('Đăng xuất khỏi máy này?')
  await expect(dialog.getByTestId('signout-pending')).toContainText('2 việc chưa gửi')
  await expect(dialog.getByTestId('signout-network')).toContainText('cần mạng')
  // Quay lại: không đăng xuất
  await dialog.getByRole('button', { name: 'Quay lại' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.getByTestId('account-email')).toHaveText('hoc@vi.du')
  for (const ch of ['cloud:backups', 'cloud:devices', 'cloud:status', 'sync:status']) {
    await setIpc(app, ch.startsWith('cloud:b') || ch.startsWith('cloud:d') ? 'fail' : 'patch', ch, null)
  }
})

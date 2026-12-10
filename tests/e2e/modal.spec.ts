// Hộp thoại giữ focus (PLAN 1.5): Tab/Shift+Tab không thoát khỏi Modal, phần app phía sau inert, đóng thì trả focus.
// Cửa sổ (PLAN 1.4): vùng nội dung nhỏ nhất là 1024×680 (useContentSize).
import { expect, test } from '@playwright/test'
import { launchApp, type LaunchedApp } from './fixtures'

let lq: LaunchedApp

test.describe.configure({ mode: 'serial' })

test.beforeAll(async () => {
  lq = await launchApp()
  await lq.page.waitForSelector('#root *', { timeout: 30_000 })
})

test.afterAll(async () => {
  await lq?.close()
})

// Focus hiện có nằm trong hộp thoại đang mở không
const focusInDialog = () =>
  lq.page.evaluate(() => {
    const d = document.querySelector('[role="dialog"]')
    return !!d && d.contains(document.activeElement)
  })

test('Tab và Shift+Tab không đưa focus ra khỏi Modal', async () => {
  const { page } = lq
  await page.keyboard.press('F1')
  const dialog = page.getByRole('dialog')
  await expect(dialog).toBeVisible()
  await expect.poll(focusInDialog).toBe(true)
  for (let i = 0; i < 12; i++) {
    await page.keyboard.press('Tab')
    expect(await focusInDialog()).toBe(true)
  }
  for (let i = 0; i < 12; i++) {
    await page.keyboard.press('Shift+Tab')
    expect(await focusInDialog()).toBe(true)
  }
  // Phần app phía sau không bấm hay focus được khi hộp thoại mở
  const inertOutside = await page.evaluate(() => {
    const layer = document.querySelector('[data-modal-layer]')
    if (!layer?.parentElement) return false
    return Array.from(layer.parentElement.children).every((el) => el === layer || (el as HTMLElement).inert)
  })
  expect(inertOutside).toBe(true)
  // Hộp thoại có tiêu đề gắn bằng aria-labelledby
  const labelled = await dialog.getAttribute('aria-labelledby')
  expect(labelled).toBeTruthy()
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  // Đóng xong không còn phần nào bị inert
  expect(await page.evaluate(() => document.querySelectorAll('[inert]').length)).toBe(0)
})

test('vùng nội dung nhỏ nhất của cửa sổ là 1024×680', async () => {
  const size = await lq.app.evaluate(({ BrowserWindow }) => {
    const w = BrowserWindow.getAllWindows()[0]!
    w.setContentSize(800, 500)
    return w.getContentSize()
  })
  expect(size[0]).toBeGreaterThanOrEqual(1024)
  expect(size[1]).toBeGreaterThanOrEqual(680)
})

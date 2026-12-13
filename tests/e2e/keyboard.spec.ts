// PLAN UX 6.2: một lượt chỉ dùng bàn phím qua các luồng chính của bản máy tính – Tab, Enter, Esc và phím tắt.
// Không bấm chuột lần nào sau khi app đã vào trang đầu: nếu một bước cần chuột thì test đỏ.
import { expect, test, type Page } from '@playwright/test'
import { launchApp, type LaunchedApp } from './fixtures'
import { completeOnboarding } from './helpers'

let lq: LaunchedApp

test.beforeAll(async () => {
  lq = await launchApp()
  await completeOnboarding(lq.page)
  await lq.page.evaluate(() => (window.location.hash = '#/'))
  await expect(lq.page.getByTestId('page-journey').first()).toBeVisible()
})

test.afterAll(async () => {
  await lq?.close()
})

// Phần tử đang có focus: tên đọc được (aria-label hoặc chữ) và data-testid
const focused = (page: Page) =>
  page.evaluate(() => {
    const el = document.activeElement as HTMLElement | null
    return {
      name: (el?.getAttribute('aria-label') || el?.innerText || '').replace(/\s+/g, ' ').trim(),
      testId: el?.getAttribute('data-testid') ?? '',
      tag: el?.tagName ?? '',
      id: el?.id ?? '',
      role: el?.getAttribute('role') ?? '',
      checked: el?.getAttribute('aria-checked') ?? '',
    }
  })

// Nhấn Tab tới khi focus vào phần tử khớp; quá `max` lần thì đỏ (phần tử không tới được bằng bàn phím)
async function tabTo(page: Page, match: (f: Awaited<ReturnType<typeof focused>>) => boolean, max = 40) {
  for (let i = 0; i < max; i++) {
    await page.keyboard.press('Tab')
    const f = await focused(page)
    if (match(f)) return f
  }
  throw new Error(`not reachable with Tab within ${max} presses; last focus: ${JSON.stringify(await focused(page))}`)
}

test('the first Tab offers "Skip to content", which lands in the page so the next Tab is a page control', async () => {
  const { page } = lq
  // Nạp lại trang: Tab đầu tiên bắt đầu từ đầu tài liệu như khi vừa mở app
  await page.reload()
  await expect(page.getByTestId('page-journey').first()).toBeVisible()
  await page.keyboard.press('Tab')
  expect(JSON.stringify(await focused(page))).toContain('"testId":"skip-to-content"')
  await expect(page.getByTestId('skip-to-content')).toBeInViewport()
  await page.keyboard.press('Enter')
  expect((await focused(page)).id).toBe('main-scroll')
  await page.keyboard.press('Tab')
  const inPage = await page.evaluate(() => !!document.activeElement?.closest('#main-scroll'))
  expect(inPage, 'the Tab after skipping lands inside the page').toBe(true)
})

test('sidebar, mode menu and search work from the keyboard: Enter opens, Esc closes and gives focus back', async () => {
  const { page } = lq
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur())
  // Thanh bên: Tab tới mục Từ vựng, Enter mở trang
  await tabTo(page, (f) => f.tag === 'A' && f.name === 'Từ vựng')
  await page.keyboard.press('Enter')
  await expect(page.getByTestId('page-vocabulary')).toBeVisible()
  // Menu chế độ: Enter mở, Esc đóng và trả focus về nút
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur())
  await tabTo(page, (f) => f.testId === 'mode-switcher')
  await page.keyboard.press('Enter')
  await expect(page.getByTestId('mode-istqb')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('mode-istqb')).toBeHidden()
  await expect.poll(async () => (await focused(page)).testId).toBe('mode-switcher')
  // Ctrl+K: gõ tên trang rồi Enter ngay (chưa chờ kết quả), mở đúng trang, hộp tìm đóng
  await page.keyboard.press('Control+K')
  await expect(page.getByTestId('command-palette').getByRole('textbox')).toBeFocused()
  await page.keyboard.type('Ngữ pháp')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.getByTestId('page-grammar')).toBeVisible()
  // Ctrl+, mở Cài đặt; công tắc đổi bằng phím cách
  await page.keyboard.press('Control+,')
  await expect(page.getByTestId('page-settings')).toBeVisible()
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur())
  const sw = await tabTo(page, (f) => f.role === 'switch' && f.name === 'Gợi ý tiếng Việt')
  for (const want of [sw.checked === 'true' ? 'false' : 'true', sw.checked]) {
    await page.keyboard.press('Space')
    await expect.poll(async () => (await focused(page)).checked).toBe(want)
  }
})

test('ISTQB practice from the keyboard only: start, answer, move, mark, open and leave the exit and submit dialogs', async () => {
  const { page } = lq
  // Đổi chế độ bằng bàn phím: menu chế độ, mũi tên tới ISTQB, Enter
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur())
  await tabTo(page, (f) => f.testId === 'mode-switcher')
  await page.keyboard.press('Enter')
  await expect(page.getByTestId('mode-istqb')).toBeVisible()
  for (let i = 0; i < 3 && (await focused(page)).testId !== 'mode-istqb'; i++) await page.keyboard.press('ArrowDown')
  expect((await focused(page)).testId, 'arrow keys reach ISTQB in the mode menu').toBe('mode-istqb')
  await page.keyboard.press('Enter')
  await expect(page.getByTestId('mode-switcher')).toHaveAttribute('data-mode', 'istqb')
  await expect(page.getByTestId('page-istqb')).toBeVisible()
  // Bắt đầu luyện thích ứng bằng Tab + Enter
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur())
  await tabTo(page, (f) => f.testId === 'istqb-start-adaptive')
  await page.keyboard.press('Enter')
  await expect(page.getByTestId('page-istqb-exam')).toBeVisible()
  // Phím số chọn phương án, → sang câu sau, F đánh dấu, ← về câu trước
  await page.keyboard.press('1')
  await expect(page.getByTestId('istqb-option-a')).toHaveAttribute('aria-pressed', 'true')
  await page.keyboard.press('ArrowRight')
  await expect(page.getByTestId('istqb-option-a')).toHaveAttribute('aria-pressed', 'false')
  await page.keyboard.press('f')
  await expect(page.getByTestId('istqb-mark')).toHaveAttribute('aria-pressed', 'true')
  await page.keyboard.press('ArrowLeft')
  await expect(page.getByTestId('istqb-option-a')).toHaveAttribute('aria-pressed', 'true')
  // Nộp bài: Tab tới nút, Enter mở hộp thoại, Esc đóng mà không nộp
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur())
  await tabTo(page, (f) => f.testId === 'istqb-submit')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.getByTestId('page-istqb-exam')).toBeVisible()
  // Thoát: Enter mở hộp thoại, Esc đóng; mở lại thì "Lưu và thoát" có sẵn focus, Enter về trang chủ ISTQB
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur())
  await tabTo(page, (f) => f.testId === 'focus-exit')
  await page.keyboard.press('Enter')
  await expect(page.getByTestId('focus-exit-dialog')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect.poll(async () => (await focused(page)).testId, 'focus returns to the exit button').toBe('focus-exit')
  await page.keyboard.press('Enter')
  await expect(page.getByTestId('focus-exit-dialog')).toBeVisible()
  await expect.poll(async () => (await focused(page)).testId, '"Save and leave" has focus').toBe('focus-exit-save')
  await page.keyboard.press('Enter')
  await expect(page.getByTestId('page-istqb')).toBeVisible()
  // Bài dở: Làm tiếp tới được bằng Tab, câu 1 giữ đáp án
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur())
  await tabTo(page, (f) => /Làm tiếp/.test(f.name))
  await page.keyboard.press('Enter')
  await expect(page.getByTestId('page-istqb-exam')).toBeVisible()
  await expect(page.getByTestId('istqb-option-a')).toHaveAttribute('aria-pressed', 'true')
})

// E2E Buổi học trên điện thoại (GĐ5): chọn 10/20/40 phút, vùng chạm ≥ 44px, không tràn 320px,
// thanh buổi học chỉ hiện khi mở từ buổi, bỏ qua chặng, thoát vào lại, kiểm tra nhanh, tổng kết.
import { expect, test } from './phone'

test('Buổi học: chọn 10 / 20 / 40 phút trên Hôm nay và không tràn 320×568', async ({ phone }) => {
  const { page } = phone
  await phone.open('/')
  await expect(page.getByTestId('session-minutes')).toBeVisible()
  await expect(page.locator('main [data-variant="primary"]:visible')).toHaveCount(1)

  for (const m of [10, 40, 20] as const) {
    const btn = page.getByTestId(`session-minutes-${m}`)
    const box = await btn.boundingBox()
    expect(box && box.height).toBeGreaterThanOrEqual(44)
    await btn.click()
    await expect(btn).toHaveAttribute('aria-pressed', 'true')
  }

  await page.setViewportSize({ width: 320, height: 568 })
  const docWidth = await page.evaluate(() => document.documentElement.scrollWidth)
  expect(docWidth).toBeLessThanOrEqual(320)
  expect(phone.errors).toEqual([])
})

test('Buổi học: vào chặng hiện thanh, thoát vào lại, làm kiểm tra và xem tổng kết', async ({ phone }) => {
  const { page } = phone
  await phone.open('/session')
  await expect(page.getByTestId('session-page')).toBeVisible()
  await expect(page.getByTestId('session-path')).toBeVisible()

  // Mở chặng đầu từ /session -> hiện thanh buổi học
  await page.getByTestId('session-start-leg').click()
  const bar = page.getByTestId('session-bar')
  await expect(bar).toBeVisible()
  const backBox = await bar.getByTestId('session-bar-back').boundingBox()
  expect(backBox && backBox.height).toBeGreaterThanOrEqual(44)

  // Không hiện thanh ở xếp lớp, thi thử IELTS, hoặc mở thẳng trang khác
  await phone.go('/journey/assessment')
  await expect(page.getByTestId('session-bar')).toHaveCount(0)
  await phone.go('/ielts')
  await expect(page.getByTestId('session-bar')).toHaveCount(0)
  await phone.go('/reading')
  await expect(page.getByTestId('session-bar')).toHaveCount(0)

  // Quay về /session, bỏ qua chặng đầu, thoát về Hôm nay rồi vào lại giữ trạng thái
  await phone.go('/session')
  const firstCurrent = page.locator('[data-testid^="session-leg-"][data-status="current"]')
  const firstTid = await firstCurrent.getAttribute('data-testid')
  expect(firstTid).toBeTruthy()
  await page.getByTestId('session-skip-leg').click()
  await expect(page.getByTestId(firstTid!)).toHaveAttribute('data-status', 'skipped')

  await phone.go('/')
  await phone.go('/session')
  await expect(page.getByTestId(firstTid!)).toHaveAttribute('data-status', 'skipped')

  // Chạm lại chặng đã bỏ qua: chặng về chưa học và thành chặng hiện tại
  await page.getByTestId(firstTid!).getByRole('button').click()
  await expect(page.getByTestId('session-bar')).toBeVisible()
  await phone.go('/session')
  await expect(page.getByTestId(firstTid!)).toHaveAttribute('data-status', 'current')

  // Đi qua các chặng còn lại; gặp chặng kiểm tra thì trả lời và xem giải thích
  for (let i = 0; i < 8; i++) {
    if (
      await page
        .getByTestId('session-summary')
        .isVisible()
        .catch(() => false)
    )
      break
    const cur = page.locator('[data-testid^="session-leg-"][data-status="current"]')
    const tid = await cur.getAttribute('data-testid')
    if (tid === 'session-leg-check') {
      await page.getByTestId('session-start-leg').click()
      await expect(page.getByTestId('session-check')).toBeVisible()
      for (let q = 0; q < 6; q++) {
        const opt = page.getByTestId('session-check-option-0')
        if (!(await opt.isVisible().catch(() => false))) break
        const optBox = await opt.boundingBox()
        expect(optBox && optBox.height).toBeGreaterThanOrEqual(44)
        if (await opt.isEnabled()) {
          await opt.click()
          await expect(page.getByTestId('session-check-explain')).toBeVisible()
        }
        await page.getByTestId('session-check-next').click()
        if (/#\/session$/.test(await page.evaluate(() => window.location.hash))) break
      }
      break
    }
    await page.getByTestId('session-skip-leg').click()
  }

  // Bỏ qua chặng còn lại (nếu có) để xem tổng kết
  await phone.go('/session')
  for (let i = 0; i < 6; i++) {
    if (
      await page
        .getByTestId('session-summary')
        .isVisible()
        .catch(() => false)
    )
      break
    if (
      await page
        .getByTestId('session-skip-leg')
        .isVisible()
        .catch(() => false)
    ) {
      await page.getByTestId('session-skip-leg').click()
    } else break
  }

  await expect(page.getByTestId('session-summary')).toBeVisible()
  await expect(page.getByTestId('session-summary-next')).toBeVisible()
  expect(phone.errors).toEqual([])
})

test('Buổi học: để app mở qua nửa đêm thì sang buổi của ngày mới', async ({ phone }) => {
  const { page } = phone
  await phone.open('/session')
  await page.getByTestId('session-skip-leg').click()
  await expect(page.locator('[data-status="skipped"]')).toHaveCount(1)
  await page.evaluate(() => {
    const Old = Date
    const shift = 86_400_000
    window.Date = new Proxy(Old, {
      construct: (t, a) => (a.length ? Reflect.construct(t, a) : new t(Old.now() + shift)),
      get: (t, k) => (k === 'now' ? () => Old.now() + shift : Reflect.get(t, k)),
    })
    window.dispatchEvent(new Event('focus'))
  })
  await expect(page.locator('[data-status="skipped"]')).toHaveCount(0)
  await expect(page.getByTestId('session-start-leg')).toBeVisible()
  expect(phone.errors).toEqual([])
})

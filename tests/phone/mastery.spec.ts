// E2E Tiến độ năng lực & "Lỗi cần sửa lại" trên điện thoại (GĐ7):
// - Không thêm tab dưới (vẫn 5 tab)
// - Khối tóm tắt ở đầu tab Tiến độ (/stats) dẫn tới /progress
// - Hôm nay giữ một nút chính; mục Lỗi cần sửa lại chỉ hiện tối đa 3 dòng khi có lỗi
// - Đường dẫn có dấu ":" qua MASTERY_PATH đọc lại đúng bằng useParams
// - Không tràn ngang ở 320×568 và 390×844; đích chạm ≥ 44px
import grammar from '../../src/content/grammar.json'
import { grammarAnswer, stamp } from '../../src/shared/evidence'
import { expect, NOW, test } from './phone'
import { MASTERY_PATH } from '../../src/shared/mastery'

test('Tiến độ: giữ 5 tab dưới, khối tóm tắt ở đầu /stats mở /progress', async ({ phone }) => {
  const { page } = phone
  await phone.open('/stats')
  await expect(page.locator('nav[aria-label="Main"] a')).toHaveCount(5)

  const entry = page.getByTestId('stats-mastery-link')
  await expect(entry).toBeVisible()
  const box = await entry.boundingBox()
  expect(box && box.height).toBeGreaterThanOrEqual(44)

  await entry.click()
  await expect(page).toHaveURL(/#\/progress$/)
  await expect(page.getByTestId('page-progress')).toBeVisible()
  await expect(page.getByTestId('progress-summary-line')).toBeVisible()

  for (const size of [
    { width: 320, height: 568 },
    { width: 390, height: 844 },
  ]) {
    await page.setViewportSize(size)
    const docWidth = await page.evaluate(() => document.documentElement.scrollWidth)
    expect(docWidth).toBeLessThanOrEqual(size.width)
  }
  expect(phone.errors).toEqual([])
})

test('Hôm nay: giữ một nút chính và tối đa 3 lỗi nếu có', async ({ phone }) => {
  const { page } = phone
  await phone.open('/')
  await expect(page.getByTestId('today-next')).toBeVisible()
  await expect(page.locator('main [data-variant="primary"]:visible')).toHaveCount(1)

  const section = page.getByTestId('today-mistakes')
  if (await section.isVisible().catch(() => false)) {
    const count = await section.getByTestId('today-mistake-item').count()
    expect(count).toBeGreaterThan(0)
    expect(count).toBeLessThanOrEqual(3)
    const actionBtn = section.getByTestId('today-mistake-action').first()
    const box = await actionBtn.boundingBox()
    expect(box && box.height).toBeGreaterThanOrEqual(44)
  }

  await page.setViewportSize({ width: 320, height: 568 })
  const docWidth = await page.evaluate(() => document.documentElement.scrollWidth)
  expect(docWidth).toBeLessThanOrEqual(320)
  expect(phone.errors).toEqual([])
})

test('Danh sách lỗi và đường dẫn có dấu ":" qua MASTERY_PATH', async ({ phone }) => {
  const { page } = phone
  await phone.open(MASTERY_PATH.mistakes)
  await expect(page.getByTestId('page-progress-mistakes')).toBeVisible()

  await phone.go(MASTERY_PATH.topic('grammar:nonexistent-topic'))
  await expect(page.getByTestId('page-progress-topic')).toBeVisible()
  await expect(page.locator('[data-state="not-found"]')).toBeVisible()

  await phone.go(MASTERY_PATH.retry('answer:nonexistent-mistake'))
  await expect(page.getByTestId('page-progress-retry')).toBeVisible()
  await expect(page.locator('[data-state="not-found"]')).toBeVisible()
  expect(phone.errors).toEqual([])
})

test('Qua nửa đêm: màn /progress vẫn ổn định và tính lại theo ngày mới', async ({ phone }) => {
  const { page } = phone
  await phone.open(MASTERY_PATH.overview)
  await expect(page.getByTestId('page-progress')).toBeVisible()
  await page.evaluate(() => {
    const Old = Date
    const shift = 86_400_000
    window.Date = new Proxy(Old, {
      construct: (t, a) => (a.length ? Reflect.construct(t, a) : new t(Old.now() + shift)),
      get: (t, k) => (k === 'now' ? () => Old.now() + shift : Reflect.get(t, k)),
    })
    window.dispatchEvent(new Event('focus'))
  })
  await expect(page.getByTestId('page-progress')).toBeVisible()
  await expect(page.getByTestId('progress-summary-line')).toBeVisible()
  expect(phone.errors).toEqual([])
})

test('Lỗi từ máy khác hiện ở Hôm nay; sửa đúng thì biến mất và được đẩy lên', async ({ phone }) => {
  const { page } = phone
  await phone.open('/', { dataset: 'fresh' })
  const at = new Date(NOW - 3_600_000).toISOString()
  const draft = grammarAnswer('gr-to-be', { id: 'gr-to-be-e3', type: 'mcq' }, false)
  phone.cloud.write({
    tbl: 'evidence_events',
    row_key: 'other-device:0',
    data: { ...stamp(draft, 'other-device:0', at, true) },
    client_updated_at: at,
  })
  await page.reload()
  const row = page.getByTestId('today-mistake-item').first()
  await expect(row).toBeVisible()
  const action = row.getByTestId('today-mistake-action')
  expect((await action.boundingBox())!.height).toBeGreaterThanOrEqual(44)
  await action.click()

  const answers = new Map(
    grammar
      .find((g) => g.id === 'gr-to-be')!
      .exercises.flatMap((e) => (e.type === 'mcq' ? [[e.prompt, e.answer]] : [])),
  )
  await expect(page.getByTestId('mastery-retry-option-0')).toBeVisible()
  for (let i = 0; i < 3 && !(await page.getByTestId('mastery-retry-done').isVisible()); i++) {
    const prompt = await page.getByTestId('page-progress-retry').getByRole('heading', { level: 2 }).innerText()
    const options = page.locator('[data-testid^="mastery-retry-option-"]')
    const right = (await options.locator('span.flex-1').allInnerTexts()).indexOf(answers.get(prompt)!)
    expect(right).toBeGreaterThanOrEqual(0)
    await options.nth(right).click()
    await expect(page.getByTestId('mastery-retry-explain')).toBeVisible()
    await page.getByTestId('mastery-retry-next').click()
    await expect(page.getByTestId('mastery-retry-explain')).toHaveCount(0)
  }
  await expect(page.getByTestId('mastery-retry-done')).toContainText('Đã gỡ lỗi này')
  await expect
    .poll(() => [...phone.cloud.rows.values()].filter((r) => r.data.source === 'retry').length)
    .toBeGreaterThan(0)
  await phone.go('/')
  await expect(page.getByTestId('today-next')).toBeVisible()
  await expect(page.getByTestId('today-mistakes')).toHaveCount(0)
  expect(phone.errors).toEqual([])
})

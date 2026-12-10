// Xưởng viết (PLAN UX 4.9; p-en-b-06, d-en-productive-03): dải đếm "x/… từ · thời gian · Đã lưu" dính ở đầu màn khi
// viết (bàn phím iPhone không che), thanh đáy chỉ còn hai nút nộp; trang kết quả một thang /10 với dòng phụ
// "Tương đương", nút chính "Tự sửa bài (Vòng 2)" ở thẻ điểm, Vòng 2 ngay sau danh sách lỗi
import type { Page } from '@playwright/test'
import { expect, test } from './phone'

const SHOTS = process.env.LQ_WRITING_SHOTS

const primaries = (page: Page) => page.locator('main [data-variant="primary"]:visible')

test('Viết: dải đếm dính ở đầu màn, lưu nháp và nhắc số từ; thanh đáy chỉ có nút nộp', async ({ phone }) => {
  const { page } = phone
  await phone.open('/writing/write?free=1')
  const strip = page.getByTestId('writing-strip')
  await expect(strip).toContainText('0/30–500 từ')
  await expect(page.getByTestId('writing-strip-save')).toHaveText('Tự lưu nháp')
  // Số từ không còn ở thanh đáy
  const bar = page.getByTestId('action-bar')
  await expect(bar).not.toContainText('từ')
  await expect(bar.getByRole('button')).toHaveCount(2)

  const box = page.getByLabel('Bài viết của bạn')
  await box.fill('I like to write short notes in English every day.')
  await expect(page.getByTestId('writing-strip-words')).toHaveText('10/30–500 từ')
  await expect(strip).toContainText('Viết thêm ít nhất 20 từ.')
  await expect(page.getByTestId('writing-strip-save')).toHaveText('Đã lưu')

  // Cuộn tới cuối trang: dải đếm vẫn nằm ngay dưới header
  await page.locator('main').evaluate((m) => m.scrollTo(0, m.scrollHeight))
  const header = await page.getByTestId('focus-header').or(page.getByTestId('app-header')).boundingBox()
  const s = await strip.boundingBox()
  expect(header && s && Math.abs(s.y - (header.y + header.height))).toBeLessThan(2)
  expect(phone.errors).toEqual([])
})

test('Kết quả viết: một thang /10, nút chính tự sửa đưa tới ô sửa ngay sau danh sách lỗi', async ({ phone }) => {
  const { page, fx } = phone
  const key = fx.meta.writing
  expect(key).toBeTruthy()
  await phone.open(`/writing/result/${encodeURIComponent(key!)}`)
  const score = page.getByTestId('writing-score')
  await expect(score).toContainText('/ 10')
  // Đề không phải IELTS: chỉ có CEFR ở dòng phụ, không báo band
  await expect(page.getByTestId('writing-level')).toHaveText('Tương đương: A2')
  await expect(score).not.toContainText('IELTS')
  await expect(primaries(page)).toHaveCount(1)
  await expect(page.getByTestId('writing-fix')).toHaveText('Tự sửa bài (Vòng 2)')

  // Vòng 2 đứng ngay sau danh sách lỗi, trước "Diễn đạt tự nhiên hơn"
  const order = await page.evaluate(() => {
    const main = document.querySelector('main')!
    const text = main.innerText
    return {
      errors: text.indexOf('Lỗi sai ('),
      fix: text.indexOf('Vòng 2: tự sửa bài'),
      natural: text.indexOf('Diễn đạt tự nhiên hơn'),
    }
  })
  expect(order.errors).toBeGreaterThan(-1)
  expect(order.fix).toBeGreaterThan(order.errors)
  expect(order.natural).toBeGreaterThan(order.fix)

  await page.getByTestId('writing-fix').click()
  const fix = page.getByLabel('Bài đã sửa')
  await expect(fix).toBeFocused()
  await expect(fix).toBeInViewport()
  // Sửa xong thì "Kiểm tra bản sửa" mới là nút chính
  const check = page.getByRole('button', { name: 'Kiểm tra bản sửa' })
  await expect(check).toHaveAttribute('data-variant', 'secondary')
  await fix.fill('My name is Minh. I live in Da Nang with my family.')
  await expect(check).toHaveAttribute('data-variant', 'primary')

  // "Nên ôn tiếp" khớp bài ngữ pháp thì thành liên kết; viết tự do thì nút cuối là "Viết bài mới"
  await expect(page.getByTestId('writing-study').locator('a[href*="/grammar/topic/"]').first()).toBeVisible()
  await expect(page.getByRole('button', { name: 'Viết bài mới' })).toBeVisible()
  expect(phone.errors).toEqual([])
})

test('Kết quả chưa chấm: việc chính là xin AI nhận xét, Vòng 2 ngay sau danh sách tự kiểm tra', async ({ phone }) => {
  const { page } = phone
  await phone.open('/writing/write?free=1')
  await page.getByLabel('Bài viết của bạn').fill('I like to write short notes in English every day.')
  await page.getByTestId('action-bar').getByRole('button', { name: 'Lưu, chưa chấm' }).click()
  await expect(page).toHaveURL(/#\/writing\/result\//)
  await expect(page.getByTestId('writing-analyze').getByRole('button', { name: 'Nhận xét bằng AI' })).toBeVisible()
  await expect(primaries(page)).toHaveCount(1)
  await expect(page.getByTestId('writing-self-correct')).toBeVisible()
  const order = await page.evaluate(() => {
    const text = document.querySelector('main')!.innerText
    return {
      check: text.indexOf('Kiểm tra trong máy'),
      fix: text.indexOf('Vòng 2: tự sửa bài'),
      raw: text.indexOf('Bài gốc'),
    }
  })
  expect(order.fix).toBeGreaterThan(order.check)
  expect(order.raw).toBeGreaterThan(order.fix)
  if (SHOTS)
    await page.screenshot({ path: `${SHOTS}/english__writing-result__unscored__dark-390x844.png`, fullPage: true })

  // Ngoại tuyến: nút khóa và ghi "Cần mạng"
  await page.context().setOffline(true)
  await expect(page.getByTestId('writing-analyze').getByRole('button')).toHaveText('Nhận xét bằng AI · Cần mạng')
  await expect(page.getByTestId('writing-analyze').getByRole('button')).toBeDisabled()
  await page.context().setOffline(false)
  expect(phone.errors).toEqual([])
})

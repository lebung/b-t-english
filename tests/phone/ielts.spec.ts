// Màn làm bài và trang kết quả IELTS trên điện thoại (PLAN UX 5.6; p-en-b-02, p-en-b-03, p-en-b-10):
// chế độ tập trung có đồng hồ ở header; Listening: trình phát ở thanh dưới, "Dừng hẳn" trong đề thi thử phải xác nhận,
// đổi Part khi đang phát thì hỏi lại, Part đã nghe vẫn khóa sau khi đổi Part và mở lại bài; Reading: thanh công cụ dính,
// mỗi tab nhớ chỗ cuộn, "Câu hỏi (x/13)" mở Sheet; ô điền cao 44px; kết quả có band và Việc tiếp theo trong màn đầu.
import type { Page } from '@playwright/test'
import { expect, test } from './phone'

// Giọng đọc giả: câu đầu "đang đọc" mãi tới khi bị hủy, để trạng thái "đang phát" đứng yên khi test
async function fakeSpeech(page: Page) {
  await page.addInitScript(() => {
    const synth = {
      speaking: false,
      getVoices: () => [],
      speak(u: SpeechSynthesisUtterance) {
        synth.speaking = true
        void u
      },
      cancel() {
        synth.speaking = false
      },
      pause() {},
      resume() {},
      addEventListener() {},
      removeEventListener() {},
    }
    Object.defineProperty(window, 'speechSynthesis', { value: synth, configurable: true })
  })
}

const MOCK_LISTENING = '/ielts/test/listening/lt_test_1?mock=ma1-test0001'

test('Listening thi thử: trình phát ở thanh dưới, đổi Part khi đang phát thì hỏi lại, Part đã nghe vẫn khóa', async ({
  phone,
}) => {
  const { page } = phone
  await fakeSpeech(page)
  await phone.open(MOCK_LISTENING)
  // Chế độ tập trung: header thu gọn có đồng hồ, không có thanh tab
  await expect(page.getByTestId('focus-header').getByTestId('exam-timer')).toBeVisible()
  await expect(page.getByRole('navigation', { name: 'Main' })).toHaveCount(0)

  const dock = page.getByTestId('ielts-player')
  const box = await dock.boundingBox()
  expect(box && box.y).toBeGreaterThan(844 - 200)
  await page.getByTestId('ielts-player-play').click()
  await expect(dock).toHaveAttribute('data-state', 'playing')
  await expect(page.getByTestId('ielts-player-status')).toContainText('Part 1 · đang phát')

  // Trình phát vẫn thấy khi cuộn xuống làm câu hỏi
  await page.locator('main').evaluate((m) => m.scrollTo({ top: 1500 }))
  await expect(page.getByTestId('ielts-player-stop')).toBeInViewport()
  await expect(page.getByTestId('ielts-toolbar')).toBeInViewport()

  // Nút dừng trong đề thi thử là "Dừng hẳn" và phải xác nhận
  await page.getByTestId('ielts-player-stop').click()
  await expect(page.getByRole('dialog')).toContainText('Dừng hẳn Part 1?')
  await page.getByRole('button', { name: 'Nghe tiếp' }).click()
  await expect(dock).toHaveAttribute('data-state', 'playing')

  // Đổi Part khi đang phát: hỏi lại; ở lại thì vẫn ở Part 1
  await page.getByRole('tab', { name: 'Part 2' }).click()
  await expect(page.getByRole('dialog')).toContainText('Sang Part 2?')
  await page.getByRole('button', { name: 'Ở lại Part 1' }).click()
  await expect(page.getByRole('tab', { name: 'Part 1' })).toHaveAttribute('aria-selected', 'true')
  // Sang hẳn Part 2: Part 1 dừng
  await page.getByRole('tab', { name: 'Part 2' }).click()
  await page.getByTestId('confirm-dialog-ok').click()
  await expect(page.getByRole('tab', { name: 'Part 2' })).toHaveAttribute('aria-selected', 'true')
  await expect(page.getByTestId('ielts-player-play')).toHaveText(/Phát Part 2/)

  // Quay lại Part 1: đã nghe, không phát lại được
  await page.getByRole('tab', { name: 'Part 1' }).click()
  await expect(page.getByTestId('ielts-player-play')).toBeDisabled()
  await expect(page.getByTestId('ielts-player-play')).toHaveText(/Đã nghe/)
  await expect(page.getByTestId('ielts-player-status')).toContainText('chỉ nghe một lần')

  // Cờ đã nghe nằm trong nháp bài làm: mở lại bài vẫn khóa Part 1
  await page.waitForTimeout(600)
  await page.reload()
  await expect(page.getByTestId('ielts-player-play')).toBeDisabled()
  expect(phone.errors).toEqual([])
})

test('Listening luyện lẻ: Dừng là dừng hẳn, nghe lại từ đầu được; ô điền cao 44px, giới hạn từ một chip', async ({
  phone,
}) => {
  const { page } = phone
  await fakeSpeech(page)
  await phone.open('/ielts/test/listening/lt_test_1')
  await page.getByTestId('ielts-player-play').click()
  await page.getByTestId('ielts-player-stop').click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.getByTestId('ielts-player-play')).toHaveText(/Nghe lại từ đầu/)
  await expect(page.getByTestId('ielts-player-play')).toBeEnabled()

  const input = page.locator('main input[data-q="1"]')
  const ib = await input.boundingBox()
  expect(ib && ib.height).toBeGreaterThanOrEqual(44)
  // Câu hướng dẫn gốc không bị in lại thành đoạn vàng dài
  await expect(page.locator('main').getByText('Tối đa 1 từ', { exact: false }).first()).toBeVisible()
  await expect(page.locator('main').getByText('quá số từ là sai')).toHaveCount(0)
  // Ô rộng theo chữ đã gõ
  const w0 = ib?.width ?? 0
  await input.fill('Northgate College')
  const w1 = (await input.boundingBox())?.width ?? 0
  expect(w1).toBeGreaterThan(w0)
  expect(phone.errors).toEqual([])
})

test('Reading: thanh công cụ dính, mỗi tab nhớ chỗ cuộn, Câu hỏi (x/13) mở Sheet', async ({ phone }) => {
  const { page } = phone
  await phone.open('/ielts/test/reading/rt_academic_1')
  const main = page.locator('main')
  await expect(page.getByTestId('ielts-passage')).toBeVisible()
  await main.evaluate((m) => m.scrollTo({ top: 1200 }))
  await expect(page.getByTestId('ielts-toolbar')).toBeInViewport()

  // Sang Câu hỏi rồi về Bài đọc: về đúng chỗ đang đọc
  await page.getByRole('tab', { name: 'Câu hỏi' }).click()
  await expect(page.getByTestId('ielts-passage')).toHaveCount(0)
  expect(await main.evaluate((m) => m.scrollTop)).toBeLessThan(50)
  await main.evaluate((m) => m.scrollTo({ top: 300 }))
  await page.getByRole('tab', { name: 'Bài đọc' }).click()
  await expect(page.getByTestId('ielts-passage')).toBeVisible()
  await expect.poll(() => main.evaluate((m) => Math.round(m.scrollTop))).toBeGreaterThan(1100)
  await page.getByRole('tab', { name: 'Câu hỏi' }).click()
  await expect.poll(() => main.evaluate((m) => Math.round(m.scrollTop))).toBeGreaterThan(250)

  // Ở tab Bài đọc: nút Câu hỏi (x/13) mở Sheet câu hỏi của bài đang đọc
  await page.getByRole('tab', { name: 'Bài đọc' }).click()
  const open = page.getByTestId('ielts-questions-sheet')
  await expect(open).toHaveText(/Câu hỏi \(0\/13\)/)
  await open.click()
  const sheet = page.getByRole('dialog')
  await expect(sheet).toContainText('Câu hỏi bài 1')
  await sheet.locator('[data-q]').first().click()
  await expect(open).toHaveText(/Câu hỏi \([01]\/13\)/)
  expect(phone.errors).toEqual([])
})

for (const size of [
  { width: 390, height: 844 },
  { width: 320, height: 568 },
]) {
  test(`Kết quả IELTS ${size.width}: band, band từng phần và Việc tiếp theo trong màn đầu`, async ({ phone }) => {
    const { page } = phone
    await page.setViewportSize(size)
    const key = phone.fx.meta.ielts
    expect(key).toBeTruthy()
    await phone.open(`/ielts/result/${encodeURIComponent(key!)}`)
    await expect(page.getByTestId('ielts-result-band')).toBeInViewport()
    await expect(page.getByTestId('ielts-result-parts')).toBeVisible()
    const action = page.getByTestId('ielts-next-action')
    await expect(action).toBeInViewport({ ratio: 1 })
    // Có câu sai: Việc tiếp theo là xem lại câu sai, bấm thì cuộn tới phần xem lại
    await expect(action).toHaveText(/Xem lại \d+ câu sai/)
    await action.click()
    await expect(page.getByText('Xem lại đáp án')).toBeInViewport()
    expect(phone.errors).toEqual([])
  })
}

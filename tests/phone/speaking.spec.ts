// Phòng nói (PLAN UX 4.8; d-en-productive-04, d-en-productive-10, d-en-productive-20, p-en-b-18): nút ghi âm dùng
// chung nằm trong thanh đáy cạnh nút chuyển câu; kết quả chính đứng trước, số đo thu gọn; câu cuối "Hoàn thành" mở màn
// hoàn thành chung; một câu báo micro cho Phòng nói và IELTS Nói. Micro và AI chuyển giọng nói là bản giả trong trang.
import type { Page } from '@playwright/test'
import { MIC_TEXT } from '../../src/shared/speakingRoom'
import { expect, test } from './phone'

const SHOTS = process.env.LQ_SPEAKING_SHOTS

// Micro giả: getUserMedia trả luồng rỗng (hoặc từ chối), MediaRecorder trả một blob nhỏ khi dừng
async function fakeMic(page: Page, o: { deny?: boolean } = {}) {
  await page.addInitScript((deny) => {
    const md = navigator.mediaDevices ?? ({} as MediaDevices)
    Object.defineProperty(navigator, 'mediaDevices', { value: md, configurable: true })
    md.getUserMedia = async () => {
      if (deny) throw new DOMException('denied', 'NotAllowedError')
      return { getTracks: () => [{ stop() {} }] } as unknown as MediaStream
    }
    class FakeRecorder {
      state = 'inactive'
      mimeType = 'audio/webm'
      ondataavailable: ((e: { data: Blob }) => void) | null = null
      onstop: (() => void) | null = null
      static isTypeSupported = (m: string) => m === 'audio/webm'
      start() {
        this.state = 'recording'
      }
      stop() {
        this.state = 'inactive'
        this.ondataavailable?.({ data: new Blob([new Uint8Array(64)], { type: 'audio/webm' }) })
        setTimeout(() => this.onstop?.(), 10)
      }
    }
    ;(window as unknown as { MediaRecorder: unknown }).MediaRecorder = FakeRecorder
  }, !!o.deny)
}

// AI chuyển giọng nói giả: lần ghi thứ n trả câu mẫu đủ (n lẻ) hoặc chỉ từ đầu tiên (n chẵn)
async function fakeStt(page: Page) {
  let n = 0
  await page.route('**/functions/v1/ai', async (route) => {
    const body = JSON.parse(route.request().postData() ?? '{}') as { kind?: string; input?: { expected?: string } }
    if (body.kind !== 'stt') return route.fulfill({ status: 503, json: { error: 'Không gọi AI trong test.' } })
    n += 1
    const expected = body.input?.expected ?? ''
    const text = n % 2 ? expected : (expected.split(' ')[0] ?? '')
    return route.fulfill({ json: { result: { text } } })
  })
}

async function record(page: Page) {
  const btn = page.getByTestId('action-bar').getByTestId('record-action')
  await expect(btn).toHaveAttribute('data-phase', 'idle')
  await btn.click()
  await expect(btn).toHaveAttribute('data-phase', 'recording')
  await expect(btn).toContainText('Dừng · 0:0')
  await expect(page.getByTestId('record-status')).toContainText('Đang ghi')
  await btn.click()
  await expect(page.getByTestId('take-result')).toBeVisible()
  await expect(btn).toHaveAttribute('data-phase', 'idle')
}

test('Nói đuổi: ghi âm ở thanh đáy, kết quả trước số đo, Hoàn thành mở màn tổng kết chung', async ({ phone }) => {
  const { page } = phone
  await fakeMic(page)
  await fakeStt(page)
  await phone.open('/speaking/practice/sp-shadow-greetings')
  const bar = page.getByTestId('action-bar')
  // Một kiểu nút ghi âm, trong thanh đáy; không còn nút micro tròn giữa thẻ câu
  await expect(bar.getByTestId('record-action')).toHaveText('Ghi âm')
  await expect(page.locator('main').getByTestId('record-action')).toHaveCount(0)
  await expect(bar.getByRole('button', { name: 'Câu tiếp' })).toBeVisible()

  // Câu 1: khớp đủ – vòng % và "Tất cả các từ", hai nút nghe thay trình phát mặc định, số đo thu gọn
  await record(page)
  await expect(page.getByTestId('take-result')).toContainText('100%')
  await expect(page.locator('main audio[controls]')).toHaveCount(0)
  const play = page.getByTestId('take-playback')
  await expect(play.getByRole('button', { name: 'Nghe bản ghi' })).toBeVisible()
  await expect(play.getByRole('button', { name: 'Nghe câu mẫu' })).toBeVisible()
  const toggle = page.getByTestId('metrics-toggle')
  await expect(toggle).toHaveAttribute('aria-expanded', 'false')
  await expect(page.getByTestId('metrics-details')).toHaveCount(0)
  const ring = await page.getByTestId('take-result').boundingBox()
  const playBox = await play.boundingBox()
  expect(ring && playBox && ring.y).toBeLessThan(playBox?.y ?? 0)
  await toggle.click()
  await expect(page.getByTestId('metrics-details')).toContainText('Thời lượng')
  // Đã có bản ghi: nút ghi thành "Ghi lại" (phụ), nút chuyển câu thành nút chính – cùng chỗ trong thanh
  await expect(bar.getByTestId('record-action')).toHaveText('Ghi lại')
  await expect(bar.getByRole('button', { name: 'Câu tiếp' })).toHaveAttribute('data-variant', 'primary')
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/speaking-practice__take.png` })

  // Câu cuối: khớp thiếu → Hoàn thành → màn tổng kết với câu cần luyện lại
  await page.getByRole('tab', { name: 'Câu 6' }).click()
  await expect(bar.getByRole('button', { name: 'Câu tiếp' })).toHaveCount(0)
  await record(page)
  if (SHOTS) {
    await page.setViewportSize({ width: 320, height: 568 })
    await page.screenshot({ path: `${SHOTS}/speaking-practice__last__320.png` })
    await page.setViewportSize({ width: 390, height: 844 })
  }
  // Nút cuối không bị bóp: chữ "Hoàn thành" nằm gọn trong nút ở 390
  const fin = bar.getByTestId('speaking-finish')
  expect(await fin.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true)
  await fin.click()
  const sum = page.getByTestId('speaking-summary')
  await expect(sum).toBeVisible()
  await expect(page.getByTestId('speaking-summary-stats')).toContainText('2/6')
  await expect(page.getByTestId('speaking-summary-next-title')).toHaveText('Luyện lại 1 câu cần luyện')
  await expect(sum).toContainText('Thanks so much for your help.')
  await expect(page.getByTestId('action-bar')).toHaveCount(0)
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/speaking-practice__summary.png`, fullPage: true })
  await page.getByTestId('speaking-summary-next-action').click()
  await expect(page.getByText('Câu 6/6')).toBeVisible()
  expect(phone.errors).toEqual([])
})

test('Một câu báo micro cho Phòng nói và IELTS Nói, cùng một kiểu nút ghi âm', async ({ phone }) => {
  const { page } = phone
  await fakeMic(page, { deny: true })
  await phone.open('/speaking/practice/sp-shadow-greetings')
  await page.getByTestId('action-bar').getByTestId('record-action').click()
  await expect(page.getByTestId('mic-notice')).toHaveText(MIC_TEXT.vi.denied)

  await phone.go('/ielts/test/speaking/set_festival_celebration_801')
  const rec = page.getByTestId('action-bar').getByTestId('record-action')
  await expect(rec).toHaveText('Trả lời')
  await rec.click()
  await expect(page.getByTestId('mic-notice')).toHaveText(MIC_TEXT.vi.denied)
  await expect(page.getByText('chưa được dùng micro')).toHaveCount(0)
  expect(phone.errors).toEqual([])
})

test('Lộ trình phát âm: tên bài không bị cắt, chip từ ví dụ có loa và đủ lớn', async ({ phone }) => {
  const { page } = phone
  await phone.open('/speaking/pronunciation')
  await expect(page.getByTestId('pron-continue')).toBeVisible()
  const tiles = page.locator('main a[href*="/speaking/pronunciation/"] .line-clamp-2')
  expect(await tiles.count()).toBeGreaterThan(3)
  for (const t of await tiles.all()) expect(await t.evaluate((el) => el.scrollHeight <= el.clientHeight + 1)).toBe(true)

  await phone.go('/speaking/pronunciation/m1-theory')
  const chip = page.getByRole('button', { name: /^Nghe: / }).first()
  await expect(chip).toBeVisible()
  const box = await chip.boundingBox()
  expect(box && box.height).toBeGreaterThanOrEqual(44)
  expect(phone.errors).toEqual([])
})

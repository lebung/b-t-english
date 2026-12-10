// Trình phát và trình đọc (PLAN UX 4.6; p-en-a-04, p-en-a-12, p-en-b-11, p-en-a-20): trình phát bài nghe là dock
// dính đáy trong tầm ngón cái, tốc độ là nút xoay vòng, chặng Chép không có bộ nút phát thứ hai.
import { expect, test } from './phone'

test('Phòng nghe: trình phát là dock ở đáy màn, nút ≥ 48px, tốc độ xoay vòng', async ({ phone }) => {
  const { page } = phone
  await phone.open('/listening/ls-a1-directions')
  const dock = page.getByTestId('listening-player')
  await expect(dock).toBeVisible()
  await expect(dock).toContainText('Chưa phát · ')
  const box = await dock.boundingBox()
  expect(box && box.y).toBeGreaterThan(844 - 160)
  for (const name of ['Nghe lại câu', 'Phát cả bài', 'Câu sau', 'Lặp câu']) {
    const b = await dock.getByRole('button', { name }).boundingBox()
    expect(b && b.height).toBeGreaterThanOrEqual(48)
  }
  // Không còn thanh trượt tốc độ cao 16px
  await expect(page.getByRole('slider')).toHaveCount(0)
  const speed = page.getByTestId('listening-speed')
  await expect(speed).toHaveText('1×')
  await speed.click()
  await expect(speed).toHaveText('0.85×')
  // Tab chặng cao 44px
  const tab = await page.getByRole('tab', { name: /Chép/ }).boundingBox()
  expect(tab && tab.height).toBeGreaterThanOrEqual(44)

  // Chặng Chép: dock gắn vào câu đang làm, trong thẻ không còn "Nghe câu" / "Chậm hơn"
  await page.getByRole('tab', { name: /Chép/ }).click()
  await expect(page.getByTestId('listening-dictation')).toBeVisible()
  await expect(page.getByTestId('dictation-play-line')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Chậm hơn' })).toHaveCount(0)
  await expect(dock.getByRole('button', { name: 'Nghe câu 1' })).toBeVisible()
  await expect(dock.getByRole('button', { name: 'Câu sau' })).toHaveCount(0)
  // Dock nằm trên thanh hành động của chặng
  const bar = await page.getByTestId('dictation-check').boundingBox()
  const dockBox = await dock.boundingBox()
  expect(dockBox && bar && dockBox.y + dockBox.height).toBeLessThanOrEqual((bar?.y ?? 0) + 1)
  expect(phone.errors).toEqual([])
})

test('Bài VOA: mất mạng chỉ một câu báo, không còn trình phát mặc định của trình duyệt', async ({ phone }) => {
  const { page } = phone
  await phone.open('/voa/voa-l1-01')
  await expect(page.locator('main audio[controls]')).toHaveCount(0)
  await page.context().setOffline(true)
  const note = page.getByTestId('voa-offline')
  await expect(note).toContainText('Bài này cần mạng để xem và nghe')
  await expect(page.getByTestId('voa-video')).toHaveCount(0)
  await expect(page.getByTestId('voa-audio')).toHaveCount(0)
  // Đường dẫn bài gốc chỉ còn ở chú thích cuối trang
  await expect(page.getByRole('link', { name: /Bài gốc trên VOA/ })).toHaveCount(1)
  await page.context().setOffline(false)
})

test('Truyện tương tác: phụ đề là một nút mở Sheet, câu thoại đang hiện không lặp ở Lời thoại', async ({ phone }) => {
  const { page } = phone
  await phone.open('/stories/the-lost-key')
  await expect(page.getByTestId('cinema-stage')).toBeVisible()
  // Chỉ một bộ chọn kiểu Segmented trong màn (không còn hai hàng Phụ đề / Lời thoại)
  await expect(page.locator('main [role="radiogroup"], main [role="tablist"]')).toHaveCount(0)
  await page.getByRole('button', { name: /^Phụ đề:/ }).click()
  await page.getByRole('dialog').getByText('Tiếng Anh', { exact: true }).click()
  await expect(page.getByRole('button', { name: 'Phụ đề: Tiếng Anh' })).toBeVisible()
  // Nút Câu tiếp trong màn đầu, ngay dưới khung cảnh và thẻ thoại
  const next = await page.getByTestId('cinema-next').boundingBox()
  expect(next && next.y + next.height).toBeLessThan(844)
  // Câu đầu đang hiện ở thẻ thoại: Lời thoại đã qua còn 0 câu
  await page.getByRole('button', { name: 'Lời thoại', exact: true }).click()
  await expect(page.getByRole('dialog')).toContainText('Các câu đã qua của cảnh này hiện ở đây.')
  expect(phone.errors).toEqual([])
})

test('Trình đọc: đang đọc to thì thanh dưới có nút Tạm dừng, cuộn xuống vẫn dừng được', async ({ phone }) => {
  const { page } = phone
  // Giọng máy giả: đọc mãi không xong, để giữ trạng thái "đang đọc"
  await page.addInitScript(() => {
    const synth = window.speechSynthesis as unknown as Record<string, unknown> | undefined
    if (synth) {
      synth.speak = () => undefined
      synth.cancel = () => undefined
    }
  })
  await phone.open('/reading/rd-a1-new-neighbour')
  const dock = page.getByTestId('read-along-dock')
  await expect(dock).toHaveCount(0)
  await page.getByRole('button', { name: 'Đọc to', exact: true }).click()
  await expect(dock).toHaveAttribute('aria-label', 'Tạm dừng đọc to')
  await page.locator('main').evaluate((m) => m.scrollTo({ top: m.scrollHeight }))
  await expect(dock).toBeInViewport()
  const box = await dock.boundingBox()
  expect(box && box.height).toBeGreaterThanOrEqual(48)
  await dock.click()
  await expect(dock).toHaveAttribute('aria-label', 'Đọc to tiếp')
  expect(phone.errors).toEqual([])
})

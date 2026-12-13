// IELTS máy tính qua UI thật (PLAN 5.6): màn làm bài ở chế độ tập trung, Listening "chỉ nghe một lần" trong đề thi thử
// vẫn giữ khi đổi Part lúc đang phát và sau "Lưu và thoát"; luyện lẻ thì Dừng là dừng (phát lại được); Reading ở
// 1024×680 chiếm phần lớn cửa sổ, không cuộn cả trang; trang kết quả có band và "Việc tiếp theo" trong màn đầu.
// Giọng đọc được thay bằng giọng giả không bao giờ tự hết (tiếng thật không chạy trong test, "đang phát" kéo dài).
import { expect, test, type Page } from '@playwright/test'
import { dismissRewards, expectNoSeriousErrors, launchApp, type LaunchedApp } from './fixtures'
import { goto, setWindowSize } from './helpers'

let lq: LaunchedApp
test.describe.configure({ mode: 'serial' })

// Giọng hệ thống giả: nhận câu, không bao giờ tự đọc xong; stopSpeaking() của app tự giải phóng câu đang chờ
const fakeVoice = (page: Page) =>
  page.evaluate(() => {
    const s = window.speechSynthesis
    s.speak = () => undefined
    s.cancel = () => undefined
  })

test.beforeAll(async () => {
  lq = await launchApp()
  const res = await lq.page.evaluate(async () => [
    await window.lq.invoke('learner:updateProfile', {
      displayName: 'Huy',
      interests: ['movies'],
      purposes: ['ielts'],
      onboardingCompleted: true,
    }),
    await window.lq.invoke('journey:placementSkip'),
  ])
  expect(
    res.map((r) => r.ok),
    JSON.stringify(res),
  ).toEqual([true, true])
  await lq.page.reload()
  await lq.page.waitForSelector('#main-scroll')
  await lq.page.evaluate(() => (window.location.hash = '#/'))
  await expect(lq.page.getByTestId('mode-switcher')).toBeVisible()
  await dismissRewards(lq.page)
})

test.afterAll(async () => {
  await lq?.close()
})

test('IELTS home, first run: one start card with one primary button, no empty band boxes, mocks are told apart', async () => {
  const { page, app } = lq
  await setWindowSize(app, 1024, 680)
  await goto(page, '/ielts')
  await expect(page.getByTestId('page-ielts')).toBeVisible()
  const next = page.getByTestId('ielts-home-next')
  await expect(next).toContainText('Bắt đầu')
  await expect(page.getByTestId('ielts-home-next-action')).toHaveText('Làm bài Nghe · 30 phút')
  await expect(page.getByTestId('ielts-home-next-action')).toBeInViewport()
  // Một nút chính trong trang; chưa có bài thì không có dãy ô "–"
  await expect(page.locator('[data-testid="page-ielts"] .bg-accent.text-accent-ink:is(button)')).toHaveCount(1)
  await expect(page.getByTestId('ielts-summary')).toHaveCount(0)
  // Đề thi thử: tên thống nhất, chủ đề, trạng thái, một đề đánh dấu Đề tiếp theo
  await expect(page.getByTestId('ielts-mock-1')).toContainText('Đề thi thử 1')
  await expect(page.getByTestId('ielts-mock-1')).toContainText('Đề tiếp theo')
  await expect(page.getByTestId('ielts-mock-2').getByTestId('ielts-mock-status')).toHaveText('Chưa làm')
  // Liên kết phụ "Cách tính band" mở phần giải thích
  await page.getByTestId('ielts-home-next-guide').click()
  await expect(page.getByTestId('ielts-band-guide')).toContainText('Band tổng là trung bình 4 kỹ năng')
  // Nút chính mở bài Nghe đầu tiên
  await page.getByTestId('ielts-home-next-action').click()
  await expect(page).toHaveURL(/\/ielts\/test\/listening\/lt_test_1$/)
  await expect(page.getByTestId('ielts-runner')).toBeVisible()
  await page.getByTestId('focus-exit').click()
  await page.getByTestId('focus-exit-discard').click()
  await page.getByTestId('focus-exit-discard-confirm').click()
  await expect(page.getByTestId('page-ielts')).toBeVisible()
  await expectNoSeriousErrors(lq.consoleErrors)
})

test('Listening mock: a Part plays once – switching Part while playing asks first, and the rule survives save & exit', async () => {
  const { page, app } = lq
  await setWindowSize(app, 1280, 800)
  await fakeVoice(page)
  await goto(page, '/ielts/mock/1')
  await expect(page.getByTestId('page-ielts-mock')).toBeVisible()
  await page.getByTestId('ielts-mock-start-listening').click()
  await expect(page).toHaveURL(/\/ielts\/test\/listening\/.+\?mock=ma1-/)

  // Chế độ tập trung: không thanh bên, có Thóat, đồng hồ, "0/40 đã trả lời"; trình phát ở hàng đáy
  const runner = page.getByTestId('ielts-runner')
  await expect(runner).toHaveAttribute('data-layout', 'focus')
  await expect(page.getByTestId('focus-exit')).toBeVisible()
  await expect(page.getByTestId('ielts-timer')).toBeVisible()
  await expect(page.getByTestId('ielts-answered')).toContainText('0/40')
  const player = page.getByTestId('ielts-player')
  await expect(player).toBeInViewport()

  // Điền một câu: ô nhập cao ít nhất 32px
  const first = page.locator('input[data-testid="ielts-answer-1"]')
  await first.fill('okafor')
  const box = await first.boundingBox()
  expect(box?.height ?? 0).toBeGreaterThanOrEqual(32)
  await expect(page.getByTestId('ielts-answered')).toContainText('1/40')

  // Phát Part 1 rồi đổi sang Part 2 khi đang phát: hỏi lại, đồng ý thì tiếng dừng
  await page.getByTestId('ielts-play').click()
  await expect(player).toHaveAttribute('data-state', 'playing')
  await expect(page.getByTestId('ielts-stop')).toContainText('Dừng hẳn')
  await page.getByTestId('ielts-page-2').click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toContainText('chỉ nghe một lần')
  await dialog.getByRole('button', { name: 'Nghe tiếp' }).click()
  await expect(player).toHaveAttribute('data-state', 'playing')
  await page.getByTestId('ielts-page-2').click()
  await page.getByTestId('ielts-switch-confirm').click()
  await expect(page.getByTestId('ielts-page-2')).toHaveAttribute('aria-selected', 'true')
  await expect(player).toHaveAttribute('data-state', 'idle')
  await expect(page.getByTestId('ielts-play')).toBeEnabled()

  // Quay lại Part 1: đã nghe, không phát lại được
  await page.getByTestId('ielts-page-1').click()
  await expect(page.getByTestId('ielts-play')).toBeDisabled()
  await expect(page.getByTestId('ielts-play')).toContainText('Đã nghe')

  // Lưu và thoát rồi vào lại cùng lượt: đáp án và cờ "đã nghe" còn nguyên
  await page.getByTestId('focus-exit').click()
  await page.getByTestId('focus-exit-save').click()
  await expect(page.getByTestId('page-ielts-mock')).toBeVisible()
  // Trang chủ IELTS (PLAN 5.5): bài dở thành "Làm tiếp" của Việc tiếp theo, mở lại đúng lượt thi thử
  await goto(page, '/ielts')
  const next = page.getByTestId('ielts-home-next')
  await expect(next).toHaveAttribute('data-kind', 'resume')
  await expect(page.getByTestId('ielts-home-next-text')).toHaveText('Đề thi thử 1 · phần Nghe đang làm dở')
  await page.getByTestId('ielts-home-next-action').click()
  await expect(page).toHaveURL(/\/ielts\/test\/listening\/.+\?mock=ma1-/)
  await expect(page.getByTestId('ielts-runner')).toBeVisible()
  await expect(page.locator('input[data-testid="ielts-answer-1"]')).toHaveValue('okafor')
  await expect(page.getByTestId('ielts-play')).toBeDisabled()
  await page.getByTestId('ielts-page-2').click()
  await expect(page.getByTestId('ielts-play')).toBeEnabled()

  // Hủy bài này: bài lưu bị xóa, về trang đề
  await page.getByTestId('focus-exit').click()
  await page.getByTestId('focus-exit-discard').click()
  await page.getByTestId('focus-exit-discard-confirm').click()
  await expect(page.getByTestId('page-ielts-mock')).toBeVisible()
  const left = await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('ielts.run.')))
  expect(left).toEqual([])
  await expectNoSeriousErrors(lq.consoleErrors)
})

test('Listening practice: Stop really stops and the recording can be played again', async () => {
  const { page, app } = lq
  await fakeVoice(page)
  await setWindowSize(app, 1024, 680)
  await goto(page, '/ielts/test/listening/lt_test_1')
  const player = page.getByTestId('ielts-player')
  // Cổng GĐ5 (tiêu chí "không còn cuộn lồng"): ở 1024×680 chỉ trang cuộn, lưới câu bên phải vừa cửa sổ không tự cuộn
  await expect(page.getByTestId('ielts-navigator')).toBeVisible()
  const nested = await page.evaluate(() => {
    const main = document.getElementById('main-scroll')!
    return [...main.querySelectorAll<HTMLElement>('*')]
      .filter((el) => /(auto|scroll)/.test(getComputedStyle(el).overflowY) && el.scrollHeight > el.clientHeight + 1)
      .map((el) => el.getAttribute('data-testid') ?? el.tagName.toLowerCase())
  })
  expect(nested).toEqual([])
  await expect(page.getByTestId('read-size-lg')).toBeVisible()
  await page.getByTestId('ielts-play').click()
  await expect(player).toHaveAttribute('data-state', 'playing')
  await page.getByTestId('ielts-stop').click()
  await expect(player).toHaveAttribute('data-state', 'done')
  await expect(page.getByTestId('ielts-play')).toBeEnabled()
  await expect(page.getByTestId('ielts-play')).toContainText('Phát lại')
  // Đổi Part khi không phát thì không hỏi
  await page.getByTestId('ielts-page-3').click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await page.getByTestId('focus-exit').click()
  await page.getByTestId('focus-exit-discard').click()
  await page.getByTestId('focus-exit-discard-confirm').click()
  await expect(page.getByTestId('page-ielts')).toBeVisible()
})

test('Reading at 1024×680: passage and questions side by side fill the window; result shows band and next step', async () => {
  const { page, app } = lq
  await setWindowSize(app, 1024, 680)
  await goto(page, '/ielts/test/reading/rt_academic_1')
  await expect(page.getByTestId('ielts-passage')).toBeVisible()
  const vh = await page.evaluate(() => window.innerHeight)
  const split = await page.getByTestId('ielts-split').boundingBox()
  expect(split?.height ?? 0).toBeGreaterThanOrEqual(vh * 0.7)
  // Trang không cuộn; bài đọc và câu hỏi tự cuộn
  const pageScroll = await page.evaluate(() => {
    const m = document.getElementById('main-scroll')!
    return m.scrollHeight - m.clientHeight
  })
  expect(pageScroll).toBeLessThanOrEqual(1)
  await expect(page.getByTestId('ielts-split')).toHaveAttribute('data-split', 'columns')
  await expect(page.getByTestId('ielts-next-page')).toBeInViewport()

  // Bài đọc 2 qua hàng đáy, nộp bài từ thanh trên
  await page.getByTestId('ielts-next-page').click()
  await expect(page.getByTestId('ielts-page-2')).toHaveAttribute('aria-selected', 'true')
  const text = page.locator('input[data-testid^="ielts-answer-"]').first()
  if (await text.count()) await text.fill('water')
  await page.getByTestId('ielts-submit').click()
  await expect(page.getByTestId('exam-submit-summary')).toBeVisible()
  await page.getByRole('dialog').getByRole('button', { name: 'Nộp bài' }).click()
  await dismissRewards(page)
  await expect(page.getByTestId('page-ielts-result')).toBeVisible()
  await expect(page.getByTestId('ielts-band')).toBeInViewport()
  await expect(page.getByTestId('ielts-next-action')).toBeInViewport()
  await expect(page.getByTestId('ielts-review-wrong')).toBeVisible()
  await expect(page.getByTestId('ielts-review-nav')).toBeVisible()
  await expectNoSeriousErrors(lq.consoleErrors)
})

// Hành trình người học trên app thật: onboarding, xếp lớp, lộ trình, đọc, ôn thẻ, cài đặt, khởi động lại
import { expect, test } from '@playwright/test'
import { dismissRewards, expectNoSeriousErrors, launchApp, type LaunchedApp } from './fixtures'
import { setWindowSize } from './helpers'

// Đóng hiệu ứng thưởng rồi đi tới route
const go = async (lq: LaunchedApp, route: string) => {
  await dismissRewards(lq.page)
  await lq.page.evaluate((r) => (window.location.hash = `#${r}`), route)
}

test.describe.configure({ mode: 'serial' })

let lq: LaunchedApp
let userData = ''

test.afterAll(async () => {
  if (lq) await lq.close().catch(() => undefined)
})

// PLAN UX 4.4: 6 bước (Chào mừng → Tên và trình độ → Mục tiêu → Sở thích → Lịch học → Bài xếp lớp), không có bước khóa AI
test('onboarding creates a profile in 6 steps and starts the placement test', async () => {
  lq = await launchApp()
  userData = lq.userData
  const { page } = lq
  await expect(page.getByTestId('onboarding-start')).toBeVisible()
  await page.getByTestId('onboarding-start').click()
  await expect(page.getByTestId('onboarding-progress')).toContainText(/2\/6|2 of 6/)
  // Tên và trình độ cùng một bước; "Tiếp" bị khóa thì có lý do
  await expect(page.getByTestId('onboarding-next')).toBeDisabled()
  await expect(page.getByTestId('onboarding-next-reason')).toBeVisible()
  await page.getByTestId('onboarding-name').fill('Lan Nguyen')
  await page.getByTestId('level-elementary').click()
  await expect(page.getByTestId('onboarding-next-reason')).toHaveCount(0)
  await page.getByTestId('onboarding-next').click()
  await page.getByTestId('purpose-communication').click()
  await page.getByTestId('onboarding-next').click()
  await expect(page.getByTestId('onboarding-next-reason')).toBeVisible()
  await page.getByTestId('interest-travel').click()
  await page.getByTestId('interest-technology').click()
  await page.getByTestId('onboarding-next').click()
  await page.getByTestId('minutes-30').click()
  await page.getByTestId('onboarding-next').click()
  // Bước cuối là bài xếp lớp: không còn bước khóa AI
  await expect(page.getByTestId('onboarding-progress')).toContainText(/6\/6|6 of 6/)
  await expect(page.getByTestId('onboarding-skip-ai')).toHaveCount(0)
  await expect(page.getByTestId('onboarding-ai-note')).toBeVisible()
  await page.getByTestId('onboarding-take-test').click()
  await expect(page.getByTestId('assessment-start')).toBeVisible()
})

test('adaptive placement test produces a CEFR result and a roadmap', async () => {
  const { page } = lq
  // Độ dài thích ứng: 4 kỹ năng × 5–10 câu, nên chờ theo bài dài nhất
  test.setTimeout(240_000)
  await page.getByTestId('assessment-start').click()
  for (let i = 0; i < 45; i++) {
    if (await page.getByTestId('assessment-writing').isVisible()) break
    await page.getByTestId('assessment-option-0').click()
    await page.getByTestId('assessment-next').click()
    await page.waitForTimeout(80)
  }
  await expect(page.getByTestId('assessment-writing')).toBeVisible()
  await page
    .getByTestId('assessment-writing-text')
    .fill(
      'I live in Da Nang. I like travelling with my friends. Last summer we visited Hoi An and ate a lot of good food.',
    )
  await page.getByTestId('assessment-grade-writing').click()
  await page.getByTestId('assessment-next-speaking').click()
  await expect(page.getByTestId('assessment-speaking')).toBeVisible()
  // Bỏ qua nói vẫn kết thúc bài (điểm nói ước từ các kỹ năng khác)
  await page.getByTestId('assessment-skip-speaking').click()
  await expect(page.getByTestId('assessment-result')).toBeVisible()
  await expect(page.getByTestId('assessment-overall')).toContainText(/A1|A2|B1|B2|C1|C2/)
  await expect(page.getByTestId('reward-continue')).toBeVisible()
  await dismissRewards(page)
  // PLAN UX 4.4: nút chính đưa vào bài học đầu tiên; kế hoạch 12 tuần tự tạo ở nền
  await expect(page.getByTestId('assessment-first-lesson')).toHaveAttribute('data-variant', 'primary')
  await page.getByTestId('assessment-first-lesson').click()
  await expect(page.getByTestId('course-session')).toBeVisible()
  await expect(page).toHaveURL(/#\/journey\/course\/[^/]+$/)
  await go(lq, '/journey')
  const generate = page.getByTestId('roadmap-generate')
  const roadmap = page.getByTestId('journey-roadmap')
  // Kế hoạch tạo ở nền có thể chưa xong lúc trang tải: khi đó bấm nút tạo duy nhất
  await expect(roadmap.or(generate)).toBeVisible()
  if (!(await roadmap.isVisible())) await generate.click()
  await expect(roadmap).toBeVisible()
  await expect(page.getByTestId('roadmap-week-1')).toBeVisible()
})

test('dashboard shows today’s plan, quests and the level from placement XP', async () => {
  const { page } = lq
  await go(lq, '/')
  await expect(page.getByTestId('journey-dashboard')).toBeVisible()
  // PLAN UX 4.2 + GĐ2 Sân khấu: thẻ sân khấu ở đầu trang, đúng một nút chính; dải chặng nằm trong thẻ;
  // danh sách PlanList đóng mặc định và mở bằng nút "Sửa kế hoạch"
  const next = page.getByTestId('en-next-step')
  await expect(next).toBeVisible()
  await expect(next.getByTestId('en-next-step-action')).toBeVisible()
  await expect(page.locator('main [data-variant="primary"]:visible')).toHaveCount(1)
  const legs = next.getByTestId('stage-legs').getByTestId('stage-leg')
  await expect(legs.first()).toBeVisible()
  await expect(legs.first()).toHaveAttribute('data-status', /todo|current|done/)
  await expect(next.locator('[data-testid="stage-leg"][aria-current="step"]')).toHaveCount(1)
  const toggle = page.getByTestId('plan-edit-toggle')
  await expect(toggle).toHaveAttribute('aria-expanded', 'false')
  await toggle.click()
  await expect(toggle).toHaveAttribute('aria-expanded', 'true')
  await expect(page.getByTestId('journey-plan')).toBeVisible()
  await expect(page.getByTestId('journey-skills')).toHaveCount(0)
  await expect(page.getByTestId('due-cards')).toHaveCount(0)
})

test('reading: open a passage, look up a word and save it to the word bank', async () => {
  const { page } = lq
  await go(lq, '/reading')
  await expect(page.getByTestId('page-reading')).toBeVisible()
  const first = await page.evaluate(async () => {
    const res = await window.lq.invoke('reading:library')
    const data = res.ok ? (res.data as { passages?: { id: string }[]; items?: { id: string }[] }) : null
    return (data?.passages ?? data?.items ?? [])[0]?.id ?? null
  })
  await go(lq, `/reading/${first ?? 'rd-a1-new-neighbour'}`)
  await expect(page.locator('.word-token').nth(3)).toBeVisible()
  await page.locator('.word-token').nth(3).click()
  const save = page.getByRole('button', { name: /Save word|Lưu từ/ }).first()
  await expect(save).toBeVisible()
  await save.click()
  await dismissRewards(page)
  await expect(page.getByRole('button', { name: /Saved|Đã lưu/ }).first()).toBeVisible()
})

test('vocabulary review: flip a due card with Space and rate it Good', async () => {
  const { page } = lq
  await go(lq, '/vocabulary/review')
  await expect(page.getByTestId('page-vocabulary')).toBeVisible()
  await expect(page.getByRole('button', { name: /Show answer|Xem đáp án/ })).toBeVisible()
  await page.keyboard.press('Space')
  await expect(page.getByRole('button', { name: /Good|Tốt/ }).first()).toBeVisible()
  await page.keyboard.press('3')
  await dismissRewards(page)
  await expect(
    page.getByText(/Session complete|Hoàn thành|No cards|Không còn thẻ|Hết thẻ|Tuyệt/i).first(),
  ).toBeVisible()
})

// PLAN UX 4.1: bài giáo trình là phiên học có bước; xong bước cuối thì bài tự đánh dấu đã học.
// Chạy sau bài ôn thẻ: đánh dấu xong bài thêm từ của bài vào kho từ (thành thẻ cần ôn)
test('course lesson: walk every step and the lesson marks itself done', async () => {
  const { page } = lq
  await go(lq, '/journey/course/a1-basic-greetings')
  await expect(page.getByTestId('course-session')).toBeVisible()
  // "Đánh dấu đã học xong" chỉ còn là nút phụ
  await expect(page.getByTestId('course-complete')).toHaveAttribute('data-variant', 'ghost')
  await expect(page.locator('[data-testid="course-lesson"] [data-variant="primary"]')).toHaveCount(1)
  const options = page.locator('[data-testid^="course-listen-option-"], [data-testid^="course-quiz-option-"]')
  // Đi hết các bước. Câu mới: chọn phương án đầu và nhớ đáp án đúng app báo; câu đã gặp: chọn đúng đáp án.
  // Duyệt GĐ4: ở 1024×680, trả lời xong thì nút Tiếp phải nằm trong khung nhìn (không phải tự cuộn tìm)
  const known = new Map<string, string>()
  const end = page.locator('[data-testid="course-session-done"], [data-testid="course-session-retry"]')
  const walk = async () => {
    for (let i = 0; i < 60; i++) {
      if (await end.isVisible()) return
      await dismissRewards(page)
      if ((await options.count()) && (await options.first().isEnabled())) {
        const texts = (await options.allInnerTexts()).map((t) => t.replace(/^\w\s+/, '').trim())
        const question = [...texts].sort().join('|')
        const pick = Math.max(0, texts.indexOf(known.get(question) ?? ''))
        await options.nth(pick).click()
        await expect(page.getByTestId('course-step-next')).toBeInViewport()
        const verdict = await page.getByTestId('course-session').innerText()
        known.set(question, /“([^”]+)”\./.exec(verdict)?.[1] ?? texts[pick]!)
      }
      const token = page.getByTestId('course-order-token').first()
      while (await token.isVisible()) await token.click()
      if (await page.getByTestId('course-order-check').isVisible()) {
        await page.getByTestId('course-order-check').click()
        await expect(page.getByTestId('course-step-next')).toBeInViewport()
      }
      await page.getByTestId('course-step-next').click()
    }
  }
  await setWindowSize(lq.app, 1024, 680)
  try {
    await walk()
    // Chọn bừa, dưới 60%: chưa tính là đã học xong, một nút chính "Làm lại"
    await expect(page.getByTestId('course-session-retry')).toContainText('60%')
    await expect(page.getByTestId('course-complete')).toBeVisible()
    await page.getByTestId('course-session-restart').click()
    await walk()
  } finally {
    await setWindowSize(lq.app, 1360, 860)
  }
  await expect(page.getByTestId('course-session-done')).toBeVisible()
  await expect(page.getByTestId('course-steps-count')).toContainText(/(\d)\/\1/)
  // Bài tự đánh dấu đã học: nút "Đánh dấu đã học xong" biến mất
  await expect(page.getByTestId('course-complete')).toHaveCount(0)
  // Tiến độ bước được nhớ khi mở lại bài
  await go(lq, '/journey/course')
  await go(lq, '/journey/course/a1-basic-greetings')
  await expect(page.getByTestId('course-session-done')).toBeVisible()
  await page.getByTestId('course-session-done-action').click()
  await expect(page.getByTestId('course-session')).toBeVisible()
  expect(await page.evaluate(() => window.location.hash)).not.toContain('a1-basic-greetings')
})

// PLAN UX 4.2: bài giáo trình làm dở thì thẻ Việc tiếp theo của trang Hôm nay chính là "Làm tiếp" (không có thẻ riêng)
test('today: a half-done course lesson becomes the "Continue" next step', async () => {
  const { page } = lq
  // Đang ở bài tiếp theo sau bài vừa học: làm xong bước đầu rồi về trang Hôm nay
  const id = decodeURIComponent((await page.evaluate(() => window.location.hash)).split('/').pop() ?? '')
  expect(id).not.toBe('')
  const count = page.getByTestId('course-steps-count')
  for (let i = 0; i < 20 && !/[1-9]\//.test((await count.textContent()) ?? ''); i++)
    await page.getByTestId('course-step-next').click()
  await expect(count).toContainText(/[1-9]\//)
  await go(lq, '/')
  const next = page.getByTestId('en-next-step')
  await expect(next).toHaveAttribute('data-kind', 'resume')
  await expect(next.getByTestId('en-next-step-action')).toHaveText(/Làm tiếp|Continue/)
  await next.getByTestId('en-next-step-action').click()
  await expect(page.getByTestId('course-session')).toBeVisible()
  expect(await page.evaluate(() => window.location.hash)).toContain(encodeURIComponent(id))
})

test('XP, level and streak appear in the top bar and on the adventure map', async () => {
  const { page } = lq
  await go(lq, '/game')
  await expect(page.getByTestId('page-game')).toBeVisible()
  const xp = await page.evaluate(async () => {
    const res = await window.lq.invoke('progress:game')
    return res.ok ? (res.data as { totalXp: number; streak: { current: number } }) : null
  })
  expect(xp?.totalXp).toBeGreaterThan(60)
  expect(xp?.streak.current).toBe(1)
})

test('AI settings store a key encrypted, test it, and never show it again', async () => {
  const { page } = lq
  await go(lq, '/settings/ai')
  const key = 'AIzaSyE2E_TEST_KEY_not_real_1234567890'
  await page.getByTestId('key-input-gemini').fill(key)
  await page.getByTestId('key-save-gemini').click()
  await expect(page.getByTestId('key-test-result-gemini')).toBeVisible()
  await expect(page.getByTestId('provider-gemini')).toContainText('••••7890')
  expect(await page.content()).not.toContain(key)
  const cfg = await page.evaluate(async () => JSON.stringify(await window.lq.invoke('ai:config')))
  expect(cfg).not.toContain(key)
})

test('backup can be created from Settings', async () => {
  const { page } = lq
  await go(lq, '/settings/data')
  await page.getByTestId('backup-create').click()
  await expect(page.getByTestId('backup-list')).toBeVisible()
})

test('global search finds content without Vietnamese diacritics', async () => {
  const { page } = lq
  await go(lq, '/')
  await page.keyboard.press('Control+K')
  await page.getByPlaceholder(/Search lessons|Tìm bài học/).fill('cai dat')
  await expect(
    page
      .getByRole('dialog')
      .getByText(/Cài đặt|Settings/)
      .first(),
  ).toBeVisible()
  await page.keyboard.press('Escape')
  await expectNoSeriousErrors(lq.consoleErrors)
})

test('data persists after restarting the app', async () => {
  await lq.close({ keepData: true })
  lq = await launchApp(userData)
  const { page } = lq
  await expect(page.getByTestId('journey-dashboard')).toBeVisible()
  const state = await page.evaluate(async () => {
    const profile = await window.lq.invoke('learner:profile')
    const vocab = await window.lq.invoke('vocab:stats')
    const ai = await window.lq.invoke('ai:config')
    return {
      profile: profile.ok ? profile.data : null,
      vocab: vocab.ok ? vocab.data : null,
      ai: ai.ok ? ai.data : null,
    }
  })
  expect((state.profile as { displayName: string }).displayName).toBe('Lan Nguyen')
  expect((state.vocab as { total: number }).total).toBeGreaterThanOrEqual(1)
  expect((state.ai as { providers: { gemini: { hasKey: boolean } } }).providers.gemini.hasKey).toBe(true)
  await expectNoSeriousErrors(lq.consoleErrors)
})

// PLAN UX 4.4 (d-en-home-03): bỏ bài xếp lớp thì onboarding kết thúc trong bài học đầu tiên, không ở trang kế hoạch
test('onboarding without the placement test ends in the first lesson', async () => {
  const fresh = await launchApp()
  try {
    const { page } = fresh
    await page.getByTestId('onboarding-start').click()
    await page.getByTestId('onboarding-name').fill('Minh')
    await page.getByTestId('level-beginner').click()
    await page.getByTestId('onboarding-next').click()
    // Mục đích chọn sẵn; sở thích phải chọn ít nhất một
    await expect(page.getByTestId('purpose-ielts')).toBeVisible()
    await page.getByTestId('onboarding-next').click()
    await page.getByTestId('interest-travel').click()
    await page.getByTestId('onboarding-next').click()
    await expect(page.getByTestId('minutes-20')).toBeVisible()
    await page.getByTestId('onboarding-next').click()
    await page.getByTestId('onboarding-skip-test').click()
    await expect(page.getByTestId('course-session')).toBeVisible()
    await expect(page).toHaveURL(/#\/journey\/course\/a1-/)
    await expectNoSeriousErrors(fresh.consoleErrors)
  } finally {
    await fresh.close()
  }
})

// Luồng các module qua UI thật (AI giả lập): ngữ pháp, phim, gia sư, viết, nghe chép
import { expect, test, type Page } from '@playwright/test'
import { dismissRewards, expectNoSeriousErrors, launchApp, switchMode, type LaunchedApp } from './fixtures'

let lq: LaunchedApp
test.describe.configure({ mode: 'serial' })

// Đóng hiệu ứng thưởng rồi đi tới route
const go = async (page: Page, route: string) => {
  await dismissRewards(page)
  await page.evaluate((r) => (window.location.hash = `#${r}`), route)
}
// Tổng XP hiện tại (-1 nếu lỗi)
const totalXp = (page: Page) =>
  page.evaluate(async () => {
    const res = await window.lq.invoke('progress:game')
    return res.ok ? (res.data as { totalXp: number }).totalXp : -1
  })

test.beforeAll(async () => {
  lq = await launchApp()
  await lq.page.evaluate(async () => {
    await window.lq.invoke('learner:updateProfile', {
      displayName: 'Huy',
      interests: ['movies'],
      purposes: ['ielts'],
      onboardingCompleted: true,
    })
    await window.lq.invoke('journey:placementSkip')
  })
  await lq.page.reload()
})

test.afterAll(async () => {
  await lq?.close()
})

test('Grammar Kingdom: complete a drill and earn XP', async () => {
  const { page } = lq
  const before = await totalXp(page)
  await go(page, '/grammar')
  await page.locator('[data-testid^="grammar-topic-"]').first().click()
  await page.getByTestId('grammar-start-drill').click()
  await expect(page.getByTestId('grammar-drill')).toBeVisible()
  // Câu cũ (đã trả lời, bị khoá) đang animate ra: chờ câu mới còn bật
  const ready = page.locator(
    '[data-testid="grammar-option-0"]:not([disabled]), [data-testid="grammar-gap-input"]:not([disabled]), [data-testid="grammar-summary"]',
  )
  for (let i = 0; i < 30; i++) {
    await expect(ready.first()).toBeVisible()
    if (await page.getByTestId('grammar-summary').isVisible()) break
    const option = page.locator('[data-testid="grammar-option-0"]:not([disabled])')
    if (await option.isVisible()) await option.click()
    else {
      await page.getByTestId('grammar-gap-input').fill('test')
      await page.getByTestId('grammar-check').click()
    }
    await page.getByTestId('grammar-next').click()
  }
  await expect(page.getByTestId('grammar-summary')).toBeVisible()
  await dismissRewards(page)
  expect(await totalXp(page)).toBeGreaterThan(before)
})

// PLAN 3.6: các trang cũ đã gộp vào một mục thanh bên (Q2) vẫn mở bằng đường dẫn cũ, mục gộp sáng và đúng tab
test('Merged sidebar items: old paths open their page, light the merged item and select the right tab', async () => {
  const { page } = lq
  const cases = [
    { route: '/journey', page: 'page-journey', item: 'Hành trình', tab: 'journey' },
    { route: '/journey/course', page: 'page-journey', item: 'Hành trình', tab: 'course' },
    { route: '/voa', page: 'page-voa', item: 'Hành trình', tab: 'voa' },
    { route: '/stats', page: 'page-stats', item: 'Tiến độ', tab: 'stats' },
    { route: '/game', page: 'page-game', item: 'Tiến độ', tab: 'game' },
    { route: '/coach', page: 'page-coach', item: 'Tiến độ', tab: 'coach' },
    { route: '/coach/schedule', page: 'page-coach', item: 'Tiến độ', tab: 'coach' },
  ]
  for (const c of cases) {
    await go(page, c.route)
    await expect(page.getByTestId(c.page).first(), c.route).toBeVisible()
    const lit = page.getByTestId('sidebar').locator('[aria-current="page"]')
    await expect(lit, c.route).toHaveCount(1)
    await expect(lit, c.route).toContainText(c.item)
    await expect(page.getByTestId(`section-tab-${c.tab}`), c.route).toHaveAttribute('aria-selected', 'true')
  }
  // Bấm tab mở trang cũ của tab đó
  await go(page, '/stats')
  await page.getByTestId('section-tab-coach').click()
  await expect(page.getByTestId('page-coach').first()).toBeVisible()
  expect(await page.evaluate(() => window.location.hash)).toBe('#/coach')
  await expectNoSeriousErrors(lq.consoleErrors)
})

test('Programming mode: switch modes, take the placement, open an exercise with the editor', async () => {
  const { page } = lq
  await go(page, '/')
  await switchMode(page, 'code')
  await expect(page).toHaveURL(/#\/code$/)
  await expect(page.getByTestId('code-level')).toBeVisible()
  // Thanh bên Lập trình: Hôm nay · Chứng chỉ OCP; "Xếp lớp" thành nút trong Hôm nay (PLAN 3.2)
  await expect(page.getByRole('navigation', { name: 'Main' }).getByRole('link')).toHaveCount(2)

  // E2E không dùng JDK trên máy: app đề nghị cài một lần
  await expect(page.getByTestId('code-install-java')).toBeVisible()
  await page.getByTestId('code-start-placement').click()
  await page.getByTestId('placement-start').click()
  for (let i = 0; i < 12; i++) {
    if (await page.getByTestId('placement-finish').isVisible()) break
    // Dòng code dài (chữ ký 100+ ký tự) phải xuống dòng trong nút, không đẩy trang ngang
    await expect(page.getByTestId('placement-line').first()).toBeVisible()
    expect(await placementOverflow(page)).toEqual({ lines: [], page: 0 })
    await page.getByTestId('placement-dont-know').click()
  }
  await page.getByTestId('placement-finish').click()
  await expect(page.getByTestId('placement-result')).toBeVisible()
  await page.getByTestId('placement-done').click()
  await expect(page.getByTestId('code-placement-cta')).toHaveCount(0)

  await page.getByTestId('code-exercise-lasagna').click()
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await page.getByTestId('code-to-tasks').click()
  await expect(page.getByTestId('code-task-1')).toBeVisible()
  await expect(page.locator('.monaco-editor').first()).toBeVisible()
  await expect(page.getByTestId('code-run-tests')).toBeDisabled()
  await page.screenshot({ path: 'test-results/e2e-artifacts/code-exercise.png' })

  await page.getByRole('button', { name: /Map|Bản đồ/ }).click()
  await expect(page.getByTestId('code-practice')).toBeVisible()
  await page.getByTestId('code-practice-hello-world').click()
  await expect(page.getByTestId('code-practice-brief')).toBeVisible()
  await expect(page.getByTestId('code-difficulty')).toBeVisible()
  await expect(page.locator('.monaco-editor').first()).toBeVisible()
  await page.screenshot({ path: 'test-results/e2e-artifacts/code-practice.png' })

  await switchMode(page, 'english')
  await expect(page).toHaveURL(/#\/$/)
  await expect(page.getByTestId('page-journey').first()).toBeVisible()
})

test('English: word lists by CEFR level fill the word bank; a course unit can be tested out', async () => {
  const { page } = lq
  await go(page, '/vocabulary/levels')
  await expect(page.getByTestId('vocab-levels')).toBeVisible()
  await expect(page.getByTestId('vocab-level-word').first()).toBeVisible()
  await page.getByTestId('vocab-level-A2').click()
  await page.getByTestId('vocab-add-level').click()
  await expect(
    page
      .getByTestId('vocab-level-word')
      .filter({ hasText: /đã có|in bank/ })
      .first(),
  ).toBeVisible()

  await go(page, '/journey/course')
  await expect(page.locator('[data-testid^="course-checkpoint-"]').first()).toBeVisible()
  const testOut = page.locator('[data-testid^="course-testout-"]').first()
  await testOut.click()
  await expect(page.getByTestId('unit-test')).toBeVisible()
  for (let i = 0; i < 12; i++) {
    await page.getByTestId('unit-test-option-0').click()
    if (await page.getByTestId('unit-test-submit').isVisible()) break
    await page.getByTestId('unit-test-next').click()
  }
  await page.getByTestId('unit-test-submit').click()
  await expect(page.getByTestId('unit-test-result')).toBeVisible()
  await page.getByTestId('unit-test-close').click()
})

test('VOA video course: open a lesson, read the conversation, finish it; grammar check panel in Writing', async () => {
  const { page } = lq
  await go(page, '/voa')
  await page.getByTestId('voa-lesson-voa-l1-02').click()
  await expect(page.getByTestId('voa-transcript')).toContainText('Anna')
  await page.getByTestId('voa-save-words').click()
  await page.getByTestId('voa-complete').click()
  await expect(page.getByTestId('voa-complete')).toHaveCount(0)
  await dismissRewards(page)

  await go(page, '/writing')
  await page.getByTestId('writing-free').click()
  // E2E không dùng JDK trên máy: panel đề nghị cài Java trước
  await expect(page.getByTestId('grammar-panel')).toBeVisible()
  await expect(page.getByTestId('grammar-install-java')).toBeVisible()
})

test('Cinema Mode: play a film from the first scene to an ending', async () => {
  const { page } = lq
  const before = await totalXp(page)
  await go(page, '/cinema')
  await page.locator('[data-testid^="cinema-story-"]').first().click()
  await expect(page.getByTestId('cinema-stage')).toBeVisible()
  for (let i = 0; i < 400; i++) {
    if (await page.getByTestId('cinema-ending').isVisible()) break
    await dismissRewards(page)
    if (await page.getByTestId('cinema-choice').isVisible()) {
      // Phím 1 chọn đáp án đầu (overlay có animation nên phím ổn định hơn click)
      await page.keyboard.press('1')
      await page.waitForTimeout(300)
    } else if (await page.getByTestId('cinema-quiz').isVisible()) {
      const answer = page.getByTestId('cinema-quiz').locator('button:not([disabled])').first()
      if (await answer.isVisible()) await answer.click()
      const cont = page.getByTestId('cinema-quiz-continue')
      if (await cont.isEnabled().catch(() => false)) await cont.click()
    } else {
      await page.keyboard.press('Space')
    }
    await page.waitForTimeout(60)
  }
  await expect(page.getByTestId('cinema-ending')).toBeVisible()
  await dismissRewards(page)
  expect(await totalXp(page)).toBeGreaterThan(before)
  const achievements = await page.evaluate(async () => {
    const res = await window.lq.invoke('progress:achievements')
    return res.ok ? (res.data as { key: string; unlockedAt: string | null }[]) : []
  })
  expect(achievements.find((a) => a.key === 'the-end')?.unlockedAt).toBeTruthy()
})

test('AI Tutor: start a conversation and receive a reply with corrections', async () => {
  const { page } = lq
  await go(page, '/tutor')
  await page.getByTestId('tutor-start').click()
  await page.getByTestId('tutor-input').fill('Yesterday I go to the market with my mother.')
  await page.getByTestId('tutor-send').click()
  await expect(page.getByTestId('tutor-msg-user').first()).toBeVisible()
  await expect(page.getByTestId('tutor-msg-assistant').last()).toBeVisible()
})

test('Writing Workshop: free writing gets AI feedback with scores', async () => {
  const { page } = lq
  await go(page, '/writing?free=1')
  await page
    .getByTestId('writing-editor')
    .fill(
      'Last weekend I visit my grandmother in Hue. We cook together and she tell me many stories about her childhood. I think family is very important because they always support us.',
    )
  await page.getByTestId('writing-submit').click()
  await dismissRewards(page)
  await expect(page.getByTestId('writing-feedback')).toBeVisible()
  await expect(page.getByTestId('writing-scores')).toBeVisible()
})

test('Listening Lab: dictation checks a typed line leniently', async () => {
  const { page } = lq
  await go(page, '/listening')
  await page.locator('[data-testid^="listening-track-"]').first().click()
  await expect(page.getByTestId('listening-player')).toBeVisible()
  await page.getByRole('tab', { name: /Dictation|Chép chính tả/ }).click()
  await expect(page.getByTestId('listening-dictation')).toBeVisible()
  await page.getByTestId('dictation-input').fill('hello')
  await page.getByTestId('dictation-check').click()
  await expect(page.getByTestId('listening-diff')).toBeVisible()
  await expectNoSeriousErrors(lq.consoleErrors)
})

test('IELTS mock tests: a Reading section is marked with a band and an answer review; Writing is banded on four criteria', async () => {
  const { page } = lq
  await go(page, '/ielts')
  await expect(page.getByTestId('page-ielts')).toBeVisible()
  await expect(page.getByTestId('ielts-mock-1')).toBeVisible()
  await page.locator('[data-testid^="ielts-practice-rt_"]').first().click()
  await expect(page.getByTestId('ielts-passage')).toBeVisible()
  await expect(page.getByTestId('ielts-timer')).toBeVisible()
  const firstText = page.locator('input[data-testid^="ielts-answer-"]').first()
  if (await firstText.count()) await firstText.fill('water')
  await page.getByTestId('ielts-submit').click()
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /Submit|Nộp bài/ })
    .click()
  await dismissRewards(page)
  await expect(page.getByTestId('page-ielts-result')).toBeVisible()
  await expect(page.getByTestId('ielts-band')).toBeVisible()
  await expect(page.getByTestId('ielts-raw')).toContainText('/40')
  await expect(page.getByTestId('ielts-review')).toBeVisible()

  const ids = await page.evaluate(async () => {
    const res = await window.lq.invoke('ielts:overview')
    if (!res.ok) return null
    const o = res.data as { mocks: { task1: string; task2: string }[] }
    return o.mocks[0] ?? null
  })
  if (!ids) throw new Error('no mock')
  await go(page, `/ielts/test/writing/${ids.task1}?task2=${ids.task2}`)
  await expect(page.getByTestId('ielts-chart')).toBeVisible()
  const essay =
    'Public transport should receive more investment because it reduces traffic and pollution, which benefits everyone. '
  await page.getByTestId('ielts-essay-ac1').fill(essay.repeat(10))
  await page.getByRole('tab', { name: /Task 2/ }).click()
  await page.getByTestId('ielts-essay-task2').fill(essay.repeat(20))
  await page.getByTestId('ielts-submit').click()
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /Submit|Nộp bài/ })
    .click()
  await dismissRewards(page)
  await expect(page.getByTestId('page-ielts-result')).toBeVisible()
  await expect(page.getByTestId('ielts-criteria').first()).toBeVisible()
  await expectNoSeriousErrors(lq.consoleErrors)
})

// Dòng code xếp lớp rộng hơn nút và mức cuộn ngang của vùng chính
async function placementOverflow(page: Page) {
  return page.evaluate(() => {
    const lines = [...document.querySelectorAll<HTMLElement>('[data-testid="placement-line"]')]
      .filter((b) => b.scrollWidth > b.clientWidth + 1)
      .map((b) => (b.textContent ?? '').slice(0, 60))
    const main = document.getElementById('main-scroll')
    return { lines, page: main ? Math.max(0, main.scrollWidth - main.clientWidth) : 0 }
  })
}

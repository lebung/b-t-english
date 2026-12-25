// Luồng các module qua UI thật (AI giả lập): ngữ pháp, phim, gia sư, viết, nghe chép
import { expect, test, type Page } from '@playwright/test'
import { dismissRewards, expectNoSeriousErrors, launchApp, switchMode, type LaunchedApp } from './fixtures'
import { setWindowSize } from './helpers'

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

// PLAN 3.6 + GĐ3: các trang cũ đã gộp vào một mục thanh bên vẫn mở bằng đường dẫn cũ, mục gộp sáng và đúng tab
test('Merged sidebar items: old paths open their page, light the merged item and select the right tab', async () => {
  const { page } = lq
  const cases = [
    { route: '/journey', page: 'page-journey', item: 'Lộ trình', tab: 'journey' },
    { route: '/journey/course', page: 'page-journey', item: 'Lộ trình', tab: 'course' },
    { route: '/voa', page: 'page-voa', item: 'Lộ trình', tab: 'voa' },
    { route: '/listening', page: 'page-listening', item: 'Kỹ năng', tab: 'listening' },
    { route: '/speaking', page: 'page-speaking', item: 'Kỹ năng', tab: 'speaking' },
    { route: '/reading', page: 'page-reading', item: 'Kỹ năng', tab: 'reading' },
    { route: '/writing', page: 'page-writing', item: 'Kỹ năng', tab: 'writing' },
    { route: '/grammar', page: 'page-grammar', item: 'Kỹ năng', tab: 'grammar' },
    { route: '/cinema', page: 'page-cinema', item: 'Kỹ năng', tab: 'cinema' },
    { route: '/tutor', page: 'page-tutor', item: 'Kỹ năng', tab: 'tutor' },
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
  // Trang tổng quan Kỹ năng sáng mục "Kỹ năng"; vào bài học cụ thể thì ẩn dải tab nhưng vẫn sáng "Kỹ năng"
  await go(page, '/skills')
  await expect(page.getByTestId('page-skills')).toBeVisible()
  await expect(page.getByTestId('sidebar').locator('[aria-current="page"]')).toContainText('Kỹ năng')
  await go(page, '/listening/ls-a1-directions')
  await expect(page.getByTestId('listening-player')).toBeVisible()
  await expect(page.getByTestId('sidebar').locator('[aria-current="page"]')).toContainText('Kỹ năng')
  await expect(page.locator('[data-testid^="section-tab-"]')).toHaveCount(0)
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
  // Thanh bên Lập trình: Hôm nay · Chứng chỉ OCP · Lịch sử & Phân tích (GĐ3)
  await expect(page.getByRole('navigation', { name: 'Main' }).getByRole('link')).toHaveCount(3)
  await page.getByRole('link', { name: /Lịch sử & Phân tích|History & analytics/ }).click()
  await expect(page.getByTestId('page-code-history')).toBeVisible()
  await expect(page.getByTestId('sidebar').locator('[aria-current="page"]')).toContainText(
    /Lịch sử & Phân tích|History & analytics/,
  )
  await go(page, '/code')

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
  // Xếp lớp xong: thẻ Việc tiếp theo mời bài Khóa Java đầu tiên, OCP là lối phụ (PLAN 5.1)
  await expect(page.getByTestId('code-continue')).toContainText(/Bắt đầu|Start/)
  await expect(page.getByTestId('code-next-step-other')).toBeVisible()

  await page.getByTestId('code-exercise-lasagna').click()
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  // Bài tập chạy ở chế độ tập trung (PLAN 5.3): không thanh bên
  await expect(page.locator('[data-shell-layout="focus"]')).toBeVisible()
  await page.getByTestId('code-to-tasks').click()
  await expect(page.getByTestId('code-task-1')).toBeVisible()
  await expect(page.locator('.monaco-editor').first()).toBeVisible()
  // Chưa có Java: nút chạy khóa và nói lý do ngay cạnh
  await expect(page.getByTestId('code-run-tests')).toBeDisabled()
  await expect(page.getByTestId('code-run-blocked')).toBeVisible()
  await page.screenshot({ path: 'test-results/e2e-artifacts/code-exercise.png' })

  // Cửa sổ nhỏ nhất 1024×680: đề bài và trình soạn vẫn cạnh nhau, nút chạy trong màn, trang không cuộn (d-code-02)
  const size = await lq.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.getContentSize())
  await setWindowSize(lq.app, 1024, 680)
  await expect(page.getByTestId('code-split')).toHaveAttribute('data-split', 'columns')
  await expect(page.getByTestId('code-run-tests')).toBeInViewport({ ratio: 1 })
  const layout = await page.evaluate(() => {
    const box = (id: string) => document.querySelector(`[data-testid="${id}"]`)!.getBoundingClientRect()
    const main = document.getElementById('main-scroll')!
    return {
      sideBySide: box('code-brief').right <= box('code-editor').left,
      pageScroll: main.scrollHeight - main.clientHeight,
    }
  })
  expect(layout).toEqual({ sideBySide: true, pageScroll: 0 })
  // Kéo vạch chia bằng phím: cột đề bài rộng ra
  const before = (await page.getByTestId('code-brief').boundingBox())!.width
  await page.getByTestId('code-split-handle').focus()
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('ArrowRight')
  await expect.poll(async () => (await page.getByTestId('code-brief').boundingBox())!.width).toBeGreaterThan(before)
  await page.keyboard.press('ArrowLeft')
  await page.keyboard.press('ArrowLeft')
  // Phóng to 150% (vùng nội dung còn ~650px): hai tab Đề bài | Code, mỗi lúc một cột
  const zoom = (f: number) =>
    lq.app.evaluate(({ BrowserWindow }, z) => BrowserWindow.getAllWindows()[0]!.webContents.setZoomFactor(z), f)
  await zoom(1.5)
  await expect(page.getByTestId('code-split')).toHaveAttribute('data-split', 'tabs')
  await expect(page.getByTestId('code-brief')).toBeVisible()
  await page.getByRole('tab', { name: 'Code' }).click()
  await expect(page.locator('.monaco-editor').first()).toBeVisible()
  // Playwright không theo kịp khung nhìn khi phóng to: đo bằng kích thước cửa sổ trong trang
  expect(
    await page.evaluate(() => {
      const r = document.querySelector('[data-testid="code-run-tests"]')!.getBoundingClientRect()
      const strip = document.querySelector('[data-testid="code-runtime"]')!.getBoundingClientRect()
      return { run: r.bottom <= window.innerHeight, strip: strip.right <= window.innerWidth }
    }),
  ).toEqual({ run: true, strip: true })
  await zoom(1)
  await expect(page.getByTestId('code-split')).toHaveAttribute('data-split', 'columns')

  // "Làm lại từ đầu" hỏi lại; "Giữ lại" không đổi code (d-code-12)
  await page.locator('.monaco-editor .view-lines').first().click()
  await page.keyboard.press('Control+Home')
  await page.keyboard.type('// draft-marker')
  await page.keyboard.press('Enter')
  await expect(page.locator('.monaco-editor').first()).toContainText('draft-marker')
  await page.getByTestId('code-reset').click()
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /Keep my code|Giữ lại/ })
    .click()
  await expect(page.locator('.monaco-editor').first()).toContainText('draft-marker')
  await page.getByTestId('code-reset').click()
  await page.getByTestId('code-reset-confirm').click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.locator('.monaco-editor').first()).not.toContainText('draft-marker')

  await setWindowSize(lq.app, size[0]!, size[1]!)

  // Thoát về bản đồ bài tập
  await page.getByTestId('focus-exit').click()
  await expect(page.getByTestId('code-practice')).toBeVisible()
  await page.getByTestId('code-practice-hello-world').click()
  await expect(page.getByTestId('code-practice-brief')).toBeVisible()
  await expect(page.getByTestId('code-difficulty')).toBeVisible()
  await expect(page.locator('.monaco-editor').first()).toBeVisible()
  await page.screenshot({ path: 'test-results/e2e-artifacts/code-practice.png' })

  // Chế độ tập trung không có thanh bên: Thoát về bản đồ rồi mới đổi chế độ
  await page.getByTestId('focus-exit').click()
  await expect(page.getByTestId('code-practice')).toBeVisible()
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
  // PLAN 4.7: lưu đúng một từ trên dòng, từ đã có mở chi tiết từ; dải tóm tắt một dòng thay khối số liệu
  await expect(page.getByTestId('vocab-stats')).toHaveCount(0)
  await expect(page.getByTestId('vocab-summary')).toBeVisible()
  await page.getByTestId('vocab-level-B1').click()
  const firstB1 = page.getByTestId('vocab-level-word').first()
  await firstB1.getByTestId('vocab-level-save').click()
  await expect(firstB1).toContainText(/đã có|in bank/)
  await firstB1.getByTestId('vocab-level-open').click()
  await expect(page.getByTestId('vocab-detail')).toBeVisible()
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /Đóng|Close/ })
    .first()
    .click()
  await expect(page.getByTestId('vocab-detail')).toHaveCount(0)

  // Đang luyện thì ẩn tiêu đề trang và dải tóm tắt; thoát thì hiện lại
  await go(page, '/vocabulary/practice')
  await expect(page.getByRole('heading', { level: 1, name: /Từ vựng|Vocabulary/ })).toBeVisible()
  await page.getByTestId('practice-meaning').click()
  await expect(page.getByTestId('practice-session')).toBeVisible()
  await expect(page.getByRole('heading', { level: 1, name: /Từ vựng|Vocabulary/ })).toHaveCount(0)
  await expect(page.getByTestId('vocab-summary')).toHaveCount(0)
  await page.getByRole('button', { name: /Thoát|Quit/ }).click()
  await expect(page.getByTestId('vocab-summary')).toBeVisible()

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
  // Một trình phát cho hội thoại: nút Chỉ nghe âm thanh kiểu app trong khung video, không còn thanh <audio controls>
  await expect(page.getByTestId('voa-audio')).toContainText('Chỉ nghe âm thanh')
  await expect(page.locator('[data-testid="page-voa"] audio[controls]')).toHaveCount(0)
  // Mất mạng: một câu báo thay video và âm thanh, lời thoại vẫn đọc được (PLAN 4.6)
  const cdp = await page.context().newCDPSession(page)
  const net = (offline: boolean) =>
    cdp.send('Network.emulateNetworkConditions', { offline, latency: 0, downloadThroughput: -1, uploadThroughput: -1 })
  await net(true)
  try {
    await expect.poll(() => page.evaluate(() => navigator.onLine)).toBe(false)
    await expect(page.getByTestId('voa-offline')).toContainText('Bài này cần mạng để xem và nghe')
    await expect(page.getByTestId('voa-video')).toHaveCount(0)
    await expect(page.getByTestId('voa-audio')).toHaveCount(0)
    await expect(page.getByTestId('voa-transcript')).toContainText('Anna')
  } finally {
    await net(false)
    await cdp.detach()
  }
  await expect(page.getByTestId('voa-offline')).toHaveCount(0)
  // Lỗi tải tài nguyên trong lúc giả mất mạng là có chủ đích; bỏ đi để test sau (cùng phiên app) không đếm nhầm
  for (let i = lq.consoleErrors.length - 1; i >= 0; i--)
    if (/ERR_INTERNET_DISCONNECTED/.test(lq.consoleErrors[i] ?? '')) lq.consoleErrors.splice(i, 1)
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
  // Nút Tiếp thật trong hộp phụ đề; câu đang hiện trên sân khấu không lặp ở Lời thoại cảnh này (PLAN 4.6)
  const transcriptLines = page.getByTestId('cinema-transcript').locator(':scope > div')
  await expect(transcriptLines).toHaveCount(0)
  for (let i = 0; i < 4 && (await transcriptLines.count()) === 0; i++) {
    await page.getByTestId('cinema-next').click()
    await page.waitForTimeout(150)
  }
  await expect(transcriptLines).toHaveCount(1)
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

test('AI Tutor: start row on top, compact style list, first sentence sent at once, list in a drawer at 1024', async () => {
  const { page, app } = lq
  await go(page, '/tutor')
  // Hàng hành động ở đầu màn: thấy ngay nút "Bắt đầu trò chuyện" (PLAN 4.10, d-en-productive-05)
  await expect(page.getByTestId('tutor-start')).toBeInViewport()
  await expect(page.getByTestId('tutor-first-message')).toBeFocused()
  await expect(page.locator('[data-testid="tutor-home"] [data-variant="primary"]')).toHaveCount(1)
  // Phong cách: danh sách gọn, mỗi kiểu một dòng, đã chọn sẵn một kiểu
  await expect(page.locator('[data-testid="tutor-home"] [role="radio"][aria-checked="true"]')).toHaveCount(1)
  const grammar = page.getByTestId('tutor-mode-grammar')
  expect((await grammar.boundingBox())!.height).toBeLessThan(80)
  await grammar.click()
  await expect(grammar).toHaveAttribute('aria-checked', 'true')
  // "Lỗi hay lặp lại của tôi" mở hộp thoại
  await page.getByTestId('tutor-mistakes').click()
  await expect(page.getByRole('dialog')).toContainText('Lỗi hay lặp lại của tôi')
  await page.keyboard.press('Escape')
  // Câu đầu tiên gõ ở màn bắt đầu được gửi luôn, đúng một lần
  await page.getByTestId('tutor-first-message').fill('I am agree with you about the weather.')
  await page.getByTestId('tutor-start').click()
  await expect(page.getByTestId('tutor-msg-assistant').last()).toBeVisible()
  await expect(page.getByTestId('tutor-msg-user')).toHaveCount(1)
  await expect(page.getByTestId('tutor-mode-select')).toHaveValue('grammar')
  const chatRoute = new URL(page.url()).hash.slice(1)
  // Chữ tin nhắn đủ lớn để đọc (16px)
  const size = await page
    .getByTestId('tutor-msg-user')
    .first()
    .locator('div')
    .first()
    .evaluate((el) => parseFloat(getComputedStyle(el).fontSize))
  expect(size).toBeGreaterThanOrEqual(16)
  // "Mới" đưa về màn bắt đầu, con trỏ ở ô câu đầu tiên
  await page.getByTestId('tutor-new').click()
  await expect(page.getByTestId('tutor-home')).toBeVisible()
  await expect(page.getByTestId('tutor-first-message')).toBeFocused()

  await setWindowSize(app, 1024, 680)
  try {
    await go(page, chatRoute)
    await expect(page.getByTestId('tutor-chat')).toBeVisible()
    // Cửa sổ hẹp: cột danh sách ẩn, đầu khung chat giữ một dòng (d-en-productive-11)
    await expect(page.getByTestId('tutor-new')).toBeHidden()
    const header = (await page.getByTestId('tutor-chat-header').boundingBox())!
    expect(header.height).toBeLessThan(80)
    await expect(page.getByTestId('tutor-mistakes')).toBeVisible()
    await page.getByTestId('tutor-open-list').click()
    const drawer = page.getByTestId('tutor-list-drawer')
    await expect(drawer.getByTestId('tutor-conversation').first()).toBeVisible()
    await drawer.getByTestId('tutor-conversation').first().click()
    await expect(drawer).toHaveCount(0)
  } finally {
    await setWindowSize(app, 1360, 860)
  }
  await expect(page.getByTestId('tutor-new')).toBeVisible()
  await expect(page.getByTestId('tutor-open-list')).toBeHidden()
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

  // PLAN 4.9: một thang chính, không còn 'heuristic'; nút chính trên thẻ điểm mở Vòng 2
  await expect(page.getByTestId('writing-equivalent')).toBeVisible()
  await expect(page.getByText(/heuristic/i)).toHaveCount(0)
  // Vòng 2 nằm ngay dưới thẻ điểm, cạnh danh sách lỗi (cùng hàng, lỗi ở bên phải), đo trước khi cuộn vì cột lỗi dính
  const editBox = await page.getByTestId('writing-selfcorrect').boundingBox()
  const errBox = await page.getByTestId('writing-errors-card').boundingBox()
  expect(editBox && errBox).toBeTruthy()
  expect(errBox!.x).toBeGreaterThan(editBox!.x + editBox!.width - 1)
  expect(Math.abs(errBox!.y - editBox!.y)).toBeLessThan(40)

  const open = page.getByTestId('writing-open-selfcorrect')
  await expect(open).toHaveAttribute('data-variant', 'primary')
  await open.click()
  const editor = page.getByTestId('writing-selfcorrect-text')
  await expect(editor).toBeFocused()

  // Bấm một lỗi: chỗ sai được bôi trong ô sửa
  const firstErr = page.getByTestId('writing-errors').locator('button').first()
  if (await firstErr.isVisible()) {
    await firstErr.click()
    await expect(editor).toBeFocused()
    const sel = await editor.evaluate((el: HTMLTextAreaElement) => el.selectionEnd - el.selectionStart)
    expect(sel).toBeGreaterThan(0)
  }

  // Gõ sửa: 'Kiểm tra bản sửa' thành nút chính duy nhất
  await editor.press('End')
  await editor.pressSequentially(' Thank you.')
  await expect(open).toHaveAttribute('data-variant', 'secondary')
  await expect(page.getByTestId('page-writing').locator('[data-variant="primary"]:not([disabled])')).toHaveCount(1)

  // Chủ điểm 'Nên ôn tiếp' khớp bài Ngữ pháp thì là liên kết
  const study = page.getByTestId('writing-study-link').first()
  if (await study.isVisible()) await expect(study).toHaveAttribute('href', /grammar\/gr-/)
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

test('Speaking Studio: result first, fixed sentence buttons, a shared summary with the next step; pron chips speak', async () => {
  const { page } = lq
  await go(page, '/speaking/practice/sp-shadow-greetings')
  await expect(page.getByTestId('speaking-target')).toBeVisible()
  const steps = page.getByTestId('speaking-steps').locator('button')
  const total = await steps.count()
  expect(total).toBeGreaterThan(1)
  // Vạch tiến độ đủ lớn để bấm (ít nhất 32px) và có số câu
  expect((await steps.first().boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(31)
  await expect(steps.first()).toHaveText('1')
  await expect(page.getByTestId('speaking-tries')).toContainText('0/3')
  const next = page.getByTestId('speaking-next-sentence')
  const before = await next.boundingBox()

  // Ghi một câu bằng micro giả: kết quả chính đứng trước, số đo phụ nằm trong "Chi tiết số đo"
  await page.getByRole('button', { name: /Bắt đầu ghi âm|Start recording/ }).click()
  await page.waitForTimeout(1500)
  await page.getByRole('button', { name: /Dừng ghi âm|Stop recording/ }).click()
  await expect(page.getByTestId('speaking-result-main')).toBeVisible({ timeout: 15_000 })
  await expect(page.getByTestId('speaking-tries')).toContainText('1/3')
  await expect(page.getByTestId('play-recording')).toBeVisible()
  await expect(page.locator('[data-testid="speaking-metrics"] audio')).toHaveCount(0)
  await expect(page.getByTestId('speaking-metrics-toggle')).toBeVisible()
  // Nút chuyển câu không bị kết quả đẩy đi
  const after = await next.boundingBox()
  expect(Math.abs((after?.y ?? 0) - (before?.y ?? 0))).toBeLessThan(2)
  // Duyệt GĐ4 (PLAN 4.8 vị trí cố định): ở 1024×680 hàng Câu trước/Câu tiếp nằm trọn trong màn đầu
  await setWindowSize(lq.app, 1024, 680)
  try {
    await page.evaluate(() => document.querySelector('main')?.scrollTo(0, 0))
    await expect(next).toBeInViewport({ ratio: 1 })
  } finally {
    await setWindowSize(lq.app, 1360, 860)
  }

  // Câu cuối: nút chính là Hoàn thành, mở màn tổng kết chung kèm bước tiếp theo
  // (bản ghi có thể cho đủ XP lên cấp: đóng hộp thưởng trước, tùy thứ tự test trước đó)
  await dismissRewards(page)
  await steps.nth(total - 1).click()
  await expect(page.getByTestId('speaking-next-sentence')).toHaveCount(0)
  await page.getByTestId('speaking-finish').click()
  await expect(page.getByTestId('speaking-summary')).toBeVisible()
  await expect(page.getByTestId('speaking-summary-stats')).toContainText(`1/${total}`)
  await expect(page.getByTestId('speaking-summary-weak').locator('li')).toHaveCount(total - 1)
  await expect(page.getByTestId('speaking-next')).toBeVisible()
  // Luyện lại câu yếu đưa về câu chưa nói đầu tiên
  await page.getByTestId('speaking-retry-weak').click()
  await expect(page.getByTestId('speaking-target')).toBeVisible()
  await expect(steps.nth(1)).toHaveAttribute('aria-current', 'step')

  // Bài phát âm: chip từ ví dụ có loa, cao 32px; lộ trình không cắt tên bài
  await go(page, '/speaking/pronunciation/m1-theory')
  const chip = page.getByTestId('speak-chip').first()
  await expect(chip).toBeVisible()
  expect((await chip.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(31)
  await expect(chip.locator('svg')).toHaveCount(1)
  await go(page, '/speaking/pronunciation')
  const tile = page.locator('[data-testid^="pron-lesson-"]').first()
  await expect(tile).toBeVisible()
  await expect(tile.locator('.truncate')).toHaveCount(0)
  await expectNoSeriousErrors(lq.consoleErrors)
})

test('Reader: key words fold away at 1024, saved-word marks can be turned off, words open from the keyboard', async () => {
  const { page, app } = lq
  await setWindowSize(app, 1024, 680)
  try {
    await go(page, '/reading/rd-a1-new-neighbour')
    await expect(page.getByTestId('page-reading')).toBeVisible()
    // Cửa sổ hẹp: bảng Từ khóa gập sau nút trên thanh công cụ để cột chữ đủ rộng (PLAN 4.6, d-en-receptive-10)
    const side = page.getByTestId('reader-side')
    const toggle = page.getByTestId('reader-side-toggle')
    await expect(side).toBeHidden()
    await expect(toggle).toContainText('Từ khóa')
    await toggle.click()
    await expect(toggle).toHaveAttribute('aria-expanded', 'true')
    await expect(side).toBeVisible()
    await toggle.click()
    // Từ sát mép phải của cột chữ: bảng nghĩa dời sang trái, không làm trang tràn ngang (monkey seed 303, cổng GĐ4)
    const edge = await page.evaluate(() => {
      const tokens = [...document.querySelectorAll<HTMLElement>('[data-testid="page-reading"] [data-token]')]
      const right = Math.max(...tokens.map((t) => t.getBoundingClientRect().right))
      return tokens.findIndex((t) => t.getBoundingClientRect().right === right)
    })
    const token = page.locator('[data-testid="page-reading"] [data-token]').nth(edge)
    await token.scrollIntoViewIfNeeded()
    await token.click()
    const popover = page.locator('[data-testid="page-reading"] [role="dialog"]')
    await expect(popover).toBeVisible()
    const overflow = await page.evaluate(() => {
      const main = document.getElementById('main-scroll')!
      return main.scrollWidth - main.clientWidth
    })
    expect(overflow).toBeLessThanOrEqual(1)
    await page.keyboard.press('Escape')
    await expect(popover).toHaveCount(0)
  } finally {
    await setWindowSize(app, 1360, 860)
  }
  await expect(page.getByTestId('reader-side-toggle')).toBeHidden()
  await expect(page.getByTestId('reader-side')).toBeVisible()
  // Gạch chấm dưới từ đã lưu tắt được (d-en-receptive-11)
  const mark = page.getByTestId('reader-mark-saved')
  await expect(mark).toHaveAttribute('aria-pressed', 'true')
  await mark.click()
  await expect(mark).toHaveAttribute('aria-pressed', 'false')
  await expect(page.locator('[data-testid="page-reading"] .word-saved')).toHaveCount(0)
  await mark.click()
  // Tra từ bằng bàn phím: mỗi đoạn một điểm Tab, ←/→ sang từ, Enter mở nghĩa, Esc đóng và trả focus
  const first = page.locator('[data-testid="page-reading"] [data-token][tabindex="0"]').first()
  await first.focus()
  await page.keyboard.press('ArrowRight')
  const second = page.locator('[data-testid="page-reading"] [data-token]:focus')
  await expect(second).toHaveText('is')
  await page.keyboard.press('Enter')
  await expect(page.locator('[data-testid="page-reading"] [role="dialog"]')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.locator('[data-testid="page-reading"] [role="dialog"]')).toHaveCount(0)
  await expect(second).toHaveText('is')
})

test('IELTS mock tests: a Reading section is marked with a band and an answer review; Writing is banded on four criteria', async () => {
  const { page } = lq
  await go(page, '/ielts')
  await expect(page.getByTestId('page-ielts')).toBeVisible()
  await expect(page.getByTestId('ielts-mock-1')).toBeVisible()
  // Luyện từng phần mở sẵn kỹ năng nên làm (lần đầu: Nghe, PLAN 5.5) – chọn Đọc
  await page.getByRole('tab', { name: /^(Reading|Đọc)$/ }).click()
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

test('Progress pages: one role each – Stats has the numbers, the coach no KPI tiles, Adventure compact badges', async () => {
  const { page, app } = lq
  await setWindowSize(app, 1280, 800)
  // Thống kê: không lặp lưới trình độ kỹ năng và mục tiêu của Hành trình, có lối sang Hành trình
  await go(page, '/stats')
  await expect(page.getByTestId('page-stats')).toBeVisible()
  await expect(page.getByTestId('stats-open-levels')).toBeVisible()
  await expect(page.getByTestId('skill-levels')).toHaveCount(0)
  await expect(page.getByTestId('goals')).toHaveCount(0)
  // Huấn luyện AI: một dòng số thay cho tám ô, không có lịch học lặp lại Thống kê
  await go(page, '/coach')
  await expect(page.getByTestId('coach-overview')).toBeVisible()
  await expect(page.getByTestId('coach-strip')).toBeVisible()
  await expect(page.getByTestId('coach-overview').getByTestId('stat-tile')).toHaveCount(0)
  await expect(page.getByTestId('coach-kpis')).toHaveCount(0)
  await expect(page.getByTestId('coach-overview').getByText(/Lịch đều đặn|Consistency calendar/)).toHaveCount(0)
  // Báo cáo: một hàng lọc, tạo báo cáo là nút phụ mở hộp chọn kỳ
  await go(page, '/coach/reports')
  await expect(page.getByTestId('coach-reports')).toBeVisible()
  await expect(page.locator('[data-testid="coach-reports"] [data-variant="primary"]:visible')).toHaveCount(0)
  await page.getByTestId('coach-generate-open').click()
  await expect(page.getByRole('dialog').getByTestId('coach-generate-week')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  // Phiêu lưu: luật khiên một dòng, huy hiệu chưa mở là ô nhỏ, thành tích nói tính bằng phút/giờ
  await go(page, '/game')
  await expect(page.getByTestId('achievements')).toBeVisible()
  await expect(page.getByTestId('game-shield-info')).toHaveAttribute('title', /.{20,}/)
  const shieldH = await page.getByTestId('game-shield').evaluate((el) => el.getBoundingClientRect().height)
  expect(shieldH).toBeLessThan(40)
  await expect(page.getByTestId('achievements-locked')).toBeVisible()
  const text = (await page.getByTestId('achievements').textContent()) ?? ''
  expect(text).not.toMatch(/\/300\b|\/7[.,]200/)
  const tile = page.getByTestId('achievements-locked').locator('li').first()
  expect(await tile.evaluate((el) => el.getBoundingClientRect().height)).toBeLessThan(110)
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

// Đọc sách: nhập sách, đọc chương, từ khó, quiz AI, nghe nối theo, sổ ghi chú, thống kê, xoá sách
import fs from 'node:fs'
import path from 'node:path'
import { expect, test } from '@playwright/test'
import { dismissRewards, expectNoSeriousErrors, launchApp, type LaunchedApp } from './fixtures'

let lq: LaunchedApp
test.describe.configure({ mode: 'serial' })

// Sách .txt ngắn có tiêu đề chương (bộ đọc EPUB đã có test riêng)
const BOOK = [
  'Title: The Lighthouse Letters',
  'Author: Minh Anh',
  '',
  'CHAPTER I',
  '',
  'The old keeper climbed the stairs before the sun went down and lit the lamp.',
  '',
  'CHAPTER II',
  '',
  'In the morning she found a letter on the table by the window.',
  '',
  'Nobody knew who had written it, and the sea was very quiet that day.',
  '',
  'CHAPTER III',
  '',
  'They walked along the river, talking quietly about the journey ahead and the people they would meet.',
].join('\n')

// Tổng XP hiện tại (-1 nếu lỗi)
const xp = () =>
  lq.page.evaluate(async () => {
    const res = await window.lq.invoke('progress:game')
    return res.ok ? (res.data as { totalXp: number }).totalXp : -1
  })

test.beforeAll(async () => {
  lq = await launchApp()
  const res = await lq.page.evaluate(async () => [
    await window.lq.invoke('learner:updateProfile', {
      displayName: 'Huy',
      interests: ['books'],
      purposes: ['ielts'],
      onboardingCompleted: true,
    }),
    await window.lq.invoke('journey:placementSkip'),
  ])
  expect(
    res.map((r) => r.ok),
    JSON.stringify(res),
  ).toEqual([true, true])
  // Reload trước để renderer đọc hồ sơ mới, rồi rời onboarding
  await lq.page.reload()
  await lq.page.waitForSelector('#main-scroll')
  await lq.page.evaluate(() => (window.location.hash = '#/reading'))
  await expect(lq.page.getByTestId('page-reading')).toBeVisible()
})

test.afterAll(async () => {
  await lq?.close()
})

test('your books: import a .txt book, read a chapter for XP, continue, delete', async () => {
  const { page } = lq
  await dismissRewards(page)
  await expect(page.getByTestId('books-empty')).toBeVisible()

  await page.getByTestId('book-file-input').setInputFiles({
    name: 'lighthouse.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from(BOOK, 'utf8'),
  })
  await expect(page.getByTestId('page-reading-book')).toBeVisible()
  await expect(page.getByTestId('book-title')).toHaveText('The Lighthouse Letters')
  await expect(page.getByTestId('book-chapters').getByRole('button')).toHaveCount(3)
  await page.screenshot({ path: 'test-results/e2e-artifacts/reading-book.png' })

  // Chương 1: đồng hồ chạy, "hoàn thành" cho XP và gợi ý chương kế
  await page.getByTestId('book-continue').click()
  await expect(page.getByTestId('page-reading-chapter')).toBeVisible()
  await expect(page.getByTestId('chapter-title')).toHaveText('CHAPTER I')
  await expect(page.getByTestId('chapter-body')).toContainText('lit the lamp')
  await expect(page.getByTestId('chapter-timer')).toContainText('0:03', { timeout: 10_000 })
  const before = await xp()
  await page.getByTestId('chapter-finish').click()
  await expect(page.getByTestId('chapter-result')).toBeVisible()
  await expect(page.getByTestId('chapter-too-fast')).toHaveCount(0)
  await expect.poll(xp).toBeGreaterThan(before)
  await dismissRewards(page)
  await page.screenshot({ path: 'test-results/e2e-artifacts/reading-book-chapter.png' })
  // Từ khó của chương (offline), quiz AI và kể lại (AI giả lập)
  await expect(page.getByTestId('chapter-hard-words')).toContainText('keeper')
  // Lưu toàn bộ từ khó của chương vào từ vựng một lần
  await page.getByTestId('chapter-save-words').click()
  await expect(page.getByTestId('chapter-save-words')).toHaveCount(0)
  await expect
    .poll(() =>
      lq.page.evaluate(async () => {
        const res = await window.lq.invoke('reading:savedWords')
        return res.ok ? (res.data as string[]) : []
      }),
    )
    .toContain('keeper')
  await page.getByTestId('chapter-quiz-start').click()
  const questions = page.getByTestId('chapter-quiz').locator('div.grid')
  await expect(questions.first()).toBeVisible()
  const n = await questions.count()
  expect(n).toBeGreaterThanOrEqual(3)
  for (let i = 0; i < n; i++) await questions.nth(i).getByRole('button').first().click()
  await page.getByTestId('chapter-quiz-submit').click()
  await expect(page.getByTestId('chapter-quiz-result')).toContainText(new RegExp(`/${n}`))
  await expect(page.getByTestId('reading-retell')).toBeVisible()
  await page.screenshot({ path: 'test-results/e2e-artifacts/reading-book-quiz.png', fullPage: true })
  await page.getByTestId('chapter-next-after').click()
  await expect(page.getByTestId('chapter-title')).toHaveText('CHAPTER II')

  // Nghe nối theo: giọng Windows được thay bằng giọng chỉ xong đoạn khi test cho phép
  await page.evaluate(() => {
    const w = window as unknown as { __utts: SpeechSynthesisUtterance[] }
    w.__utts = []
    speechSynthesis.speak = (u: SpeechSynthesisUtterance) => void w.__utts.push(u)
    speechSynthesis.cancel = () => undefined
  })
  const endParagraph = () =>
    page.evaluate(() => {
      const u = (window as unknown as { __utts: SpeechSynthesisUtterance[] }).__utts.at(-1)
      u?.onend?.call(u, new Event('end') as SpeechSynthesisEvent)
    })
  const listen = page.getByTestId('chapter-listen')
  const now = page.locator('[data-reading-now]')
  await listen.click()
  await expect(listen).toHaveAttribute('data-playing', 'true')
  await expect(now).toHaveAttribute('data-para', '0')
  await expect(page.getByTestId('chapter-listen-pos')).toContainText('1/2')
  await endParagraph()
  await expect(now).toHaveAttribute('data-para', '1')
  // Tạm dừng giữ vị trí, tiếp tục từ đoạn đang đọc
  await listen.click()
  await expect(listen).toHaveAttribute('data-playing', 'false')
  await expect(listen).toContainText(/2/)
  await expect(now).toHaveAttribute('data-para', '1')
  await listen.click()
  await expect(listen).toHaveAttribute('data-playing', 'true')
  await expect(now).toHaveAttribute('data-para', '1')
  await page.screenshot({ path: 'test-results/e2e-artifacts/reading-book-read-along.png' })
  await endParagraph()
  await expect(listen).toHaveAttribute('data-playing', 'false')
  await expect(now).toHaveCount(0)
  await page.locator('#para-1').hover()
  await page.getByTestId('para-listen-1').click()
  await expect(now).toHaveAttribute('data-para', '1')
  await listen.click()

  // Vị trí trong chương được nhớ, quay lại có gợi ý đọc tiếp
  const bookId = await page.evaluate(() => decodeURIComponent(location.hash.split('/')[3] ?? ''))
  const saved = await page.evaluate(
    (id) => window.lq.invoke('reading:saveChapterPosition', { id, idx: 1, para: 1 }),
    bookId,
  )
  expect(saved.ok, JSON.stringify(saved)).toBe(true)
  await page.getByTestId('chapter-prev').click()
  await expect(page.getByTestId('chapter-title')).toHaveText('CHAPTER I')
  await expect(page.getByTestId('chapter-resume-bar')).toHaveCount(0)
  await page.getByTestId('chapter-next').click()
  await expect(page.getByTestId('chapter-title')).toHaveText('CHAPTER II')
  await expect(page.getByTestId('chapter-resume-bar')).toContainText('2/2')
  await page.screenshot({ path: 'test-results/e2e-artifacts/reading-book-resume.png' })
  await page.getByTestId('chapter-resume').click()
  await expect(page.getByTestId('chapter-resume-bar')).toHaveCount(0)

  // Mục lục đánh dấu chương 1 đã đọc và tiếp chương 2
  await page
    .getByRole('button', { name: /Mục lục|Contents/ })
    .first()
    .click()
  await expect(page.getByTestId('book-chapter-0').getByLabel(/Đã đọc|Read/)).toBeVisible()
  await expect(page.getByTestId('book-continue')).toContainText('CHAPTER II')

  // Sổ ghi chú gom ghi chú của sách, mở ghi chú dẫn đến đoạn trong chương
  const added = await page.evaluate(
    (id) =>
      window.lq.invoke('reading:addHighlight', {
        passageId: `book:${id}:1`,
        text: 'Nobody knew who had written it',
        note: 'Ai viết lá thư?',
      }),
    bookId,
  )
  expect(added.ok, JSON.stringify(added)).toBe(true)
  await page.getByRole('tab', { name: /Sổ tay|Notebook/ }).click()
  const note = page.locator('[data-testid^="notebook-note-"]')
  await expect(note).toHaveCount(1)
  await expect(note).toContainText('Ai viết lá thư?')
  // "Lưu .md" tải sổ ghi chú dạng Markdown (hộp thoại lưu được trả lời ở main)
  const mdFile = path.join(lq.userData, 'notebook-export.md')
  await lq.app.evaluate(({ session }, file) => {
    session.defaultSession.once('will-download', (_e, item) => item.setSavePath(file))
  }, mdFile)
  await page.getByTestId('notebook-export').click()
  await expect
    .poll(() => (fs.existsSync(mdFile) ? fs.readFileSync(mdFile, 'utf8') : ''))
    .toContain('**Ghi chú:** Ai viết lá thư?')
  expect(fs.readFileSync(mdFile, 'utf8')).toContain('# The Lighthouse Letters')
  // Ôn riêng từ đã lưu từ sách này rồi về sổ ghi chú
  await page.getByTestId('notebook-review').click()
  await expect(page.getByTestId('review-source')).toContainText('The Lighthouse Letters')
  await expect(page.getByTestId('review-progress')).toHaveText('1/3')
  await page
    .getByRole('button', { name: /Quay lại|Back/ })
    .first()
    .click()
  await expect(page.getByTestId('book-notebook')).toBeVisible()
  await page.getByTestId('book-notebook').screenshot({ path: 'test-results/e2e-artifacts/reading-book-notebook.png' })
  await page.locator('[data-testid^="notebook-edit-"]').click()
  await page.locator('[data-testid^="notebook-text-"]').fill('Lá thư bí ẩn')
  await page.locator('[data-testid^="notebook-save-"]').click()
  await expect(note).toContainText('Lá thư bí ẩn')
  await note.click()
  await expect(page.getByTestId('chapter-title')).toHaveText('CHAPTER II')
  await expect(page.locator('#para-1')).toHaveAttribute('data-flash', 'true')
  await expect(page.getByTestId('chapter-resume-bar')).toHaveCount(0)
  // Alt+→ / Alt+← sang chương kế / trước
  await page.keyboard.press('Alt+ArrowRight')
  await expect(page.getByTestId('chapter-title')).toHaveText('CHAPTER III')
  await page.keyboard.press('Alt+ArrowLeft')
  await expect(page.getByTestId('chapter-title')).toHaveText('CHAPTER II')

  // Tìm trong cả sách: kết quả mở chương tại đoạn đó
  await page
    .getByRole('button', { name: /Mục lục|Contents/ })
    .first()
    .click()
  await page.getByRole('tab', { name: /Mục lục|Contents/ }).focus()
  await page.keyboard.press('End')
  await expect(page.getByRole('tab', { name: /Tìm trong sách|Search in book/ })).toHaveAttribute(
    'aria-selected',
    'true',
  )
  await page.getByTestId('book-search-input').fill('LETTER')
  await expect(page.getByTestId('book-search-summary')).toContainText(/1 chỗ ở 1 chương|1 match in 1 chapter/)
  await expect(page.getByTestId('book-search-hit-0').locator('mark')).toHaveText('letter')
  await page.getByTestId('book-search-input').fill('zebra')
  await expect(page.getByTestId('book-search-results')).toHaveCount(0)
  await page.getByTestId('book-search-input').fill('river')
  await page.getByTestId('book-search-hit-0').click()
  await expect(page.getByTestId('chapter-title')).toHaveText('CHAPTER III')
  await expect(page.locator('#para-0')).toHaveAttribute('data-flash', 'true')
  await page
    .getByRole('button', { name: /Mục lục|Contents/ })
    .first()
    .click()
  await expect(page.getByTestId('book-chapters')).toBeVisible()
  await page.getByRole('tab', { name: /Mục lục|Contents/ }).focus()
  await page.keyboard.press('ArrowRight')
  await page.locator('[data-testid^="notebook-delete-"]').click()
  await page.getByRole('button', { name: /^(Bỏ|Remove)$/ }).click()
  await expect(page.locator('[data-testid^="notebook-note-"]')).toHaveCount(0)
  await page.getByRole('tab', { name: /Mục lục|Contents/ }).click()
  await expect(page.getByTestId('book-chapters')).toBeVisible()

  await page
    .getByRole('button', { name: /Thư viện|Library/ })
    .first()
    .click()
  const card = page.locator('[data-testid^="book-card-"]')
  await expect(card).toHaveCount(1)
  await expect(card).toContainText(/1\/3/)
  // Thống kê đọc của mọi sách
  await expect(page.getByTestId('book-stats-chapters')).toContainText('1')
  await expect(page.getByTestId('book-stats-finished')).toContainText('0/1')
  await expect(page.getByTestId('book-stats-speed')).toContainText('từ/phút')
  await expect(page.getByTestId('book-stats-streak')).toContainText('1')
  await expect(page.getByTestId('book-stats-days').locator('[data-words]').last()).not.toHaveAttribute(
    'data-words',
    '0',
  )
  // Nhắc buổi tối giữ chuỗi (mặc định bật lúc 21:00) có thể tắt
  await expect(page.getByTestId('book-reminder-time')).toHaveValue('21:00')
  await page.getByRole('switch', { name: /Nhắc khi chuỗi|Remind me when/ }).click()
  await expect(page.getByTestId('book-reminder-time')).toBeDisabled()
  await page.getByRole('switch', { name: /Nhắc khi chuỗi|Remind me when/ }).click()
  await expect(page.getByTestId('book-reminder-time')).toBeEnabled()
  // Giờ nhắc gõ kiểu 24 giờ, kể cả "7h30"; giờ sai bị đánh dấu, giờ cũ giữ nguyên
  await page.getByTestId('book-reminder-time').fill('20h30')
  await page.getByTestId('book-reminder-time').press('Tab')
  await expect(page.getByTestId('book-reminder-time')).toHaveValue('20:30')
  await page.getByTestId('book-reminder-time').fill('25:00')
  await page.getByTestId('book-reminder-time').press('Tab')
  await expect(page.getByTestId('book-reminder-time')).toHaveAttribute('aria-invalid', 'true')
  await page.getByTestId('book-reminder-time').fill('21:00')
  await page.getByTestId('book-reminder-time').press('Tab')
  await expect(page.getByTestId('book-reminder-time')).toHaveValue('21:00')
  // Mục tiêu hôm nay (mặc định 15 phút); mục tiêu một chương/ngày đã đạt
  await expect(page.getByTestId('book-goal-progress')).toContainText(/15 (phút|min)/)
  await expect(page.getByTestId('book-weekly').getByRole('switch')).toHaveAttribute('aria-checked', 'true')
  await page.getByTestId('book-goal-edit').click()
  await page.getByTestId('book-goal-kind').selectOption('chapters')
  await expect(page.getByTestId('book-goal-progress')).toHaveText(/1\/1 (chương|chapter)/)
  await expect(page.getByTestId('book-goal')).toHaveAttribute('data-met', 'true')
  await expect(page.getByTestId('book-goal-value')).toHaveValue('1')
  await expect(page.getByTestId('book-stats-days').locator('[data-met]').last()).toHaveAttribute('data-met', 'true')
  await page.getByTestId('book-stats').screenshot({ path: 'test-results/e2e-artifacts/reading-book-stats.png' })
  await card.getByRole('button', { name: /Xóa sách|Delete book/ }).click()
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /^(Xóa|Delete)$/ })
    .click()
  await expect(page.getByTestId('books-empty')).toBeVisible()
  await expectNoSeriousErrors(lq.consoleErrors)
})

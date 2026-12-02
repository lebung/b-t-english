// Phases 7–11 (reading): import a book from this PC through the real UI, read a chapter with the timer, finish it for
// XP, see its hard words, answer the AI quiz on it, go on to the next chapter and listen to it paragraph by paragraph
// (read-along), come back to the paragraph where you stopped, see the progress in the table of contents and the
// reading stats with the streak, and delete the book again.
import { expect, test } from '@playwright/test'
import { dismissRewards, expectNoSeriousErrors, launchApp, type LaunchedApp } from './fixtures'

let lq: LaunchedApp
test.describe.configure({ mode: 'serial' })

// A short .txt book with chapter headings (the EPUB parser itself is covered by unit and integration tests).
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
  // reload first (the renderer reads the finished profile), then leave onboarding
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

  // chapter 1: the timer runs, then "finished" gives XP and offers the next chapter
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
  // phase 8: the hard words of the chapter (offline), then the AI quiz on it and the retelling (simulated AI)
  await expect(page.getByTestId('chapter-hard-words')).toContainText('keeper')
  // phase 9: save all hard words of the chapter to the vocabulary in one go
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

  // phase 10: read-along. The Windows voice is replaced by one that only finishes a paragraph when the test says so.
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
  // pause keeps the place; continue goes on from the paragraph being read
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
  // "listen from here" on a paragraph
  await page.locator('#para-1').hover()
  await page.getByTestId('para-listen-1').click()
  await expect(now).toHaveAttribute('data-para', '1')
  await listen.click()

  // phase 11: the place in the chapter is remembered; coming back offers to continue there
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

  // the contents show chapter 1 as read and continue with chapter 2
  await page
    .getByRole('button', { name: /Mục lục|Contents/ })
    .first()
    .click()
  await expect(page.getByTestId('book-chapter-0').getByLabel(/Đã đọc|Read/)).toBeVisible()
  await expect(page.getByTestId('book-continue')).toContainText('CHAPTER II')

  // back in the library: the book card, then delete it
  await page
    .getByRole('button', { name: /Thư viện|Library/ })
    .first()
    .click()
  const card = page.locator('[data-testid^="book-card-"]')
  await expect(card).toHaveCount(1)
  await expect(card).toContainText(/1\/3/)
  // phase 10: reading stats over all books
  await expect(page.getByTestId('book-stats-chapters')).toContainText('1')
  await expect(page.getByTestId('book-stats-finished')).toContainText('0/1')
  await expect(page.getByTestId('book-stats-speed')).toContainText('wpm')
  // phase 11: a chapter read today starts the reading streak; today's bar is filled
  await expect(page.getByTestId('book-stats-streak')).toContainText('1')
  await expect(page.getByTestId('book-stats-days').locator('[data-words]').last()).not.toHaveAttribute(
    'data-words',
    '0',
  )
  await page.getByTestId('book-stats').screenshot({ path: 'test-results/e2e-artifacts/reading-book-stats.png' })
  await card.getByRole('button', { name: /Xóa sách|Delete book/ }).click()
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /^(Xóa|Delete)$/ })
    .click()
  await expect(page.getByTestId('books-empty')).toBeVisible()
  await expectNoSeriousErrors(lq.consoleErrors)
})

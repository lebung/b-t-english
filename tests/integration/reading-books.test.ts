// Phase 7 (reading): the learner's own books. Import an EPUB / .txt over IPC, read chapter by chapter with progress,
// XP only for the first honest read of a chapter, highlights and AI sentence help inside chapters, delete.
import { describe, expect, it } from 'vitest'
import type {
  BookChapterResult,
  BookChapterView,
  BookQuiz,
  BookQuizResult,
  BookSummary,
  BookView,
  RetellFeedback,
  ReadingHighlight,
  SentenceExplanation,
} from '../../src/modules/reading/contract'
import { MAX_COUNTED_WPM } from '../../src/modules/reading/main/bookService'
import { filler, makeEpub } from '../helpers/epub'
import { makeApp } from '../helpers/kernel'

const epub = (title = 'River Town') =>
  makeEpub({
    title,
    author: 'Lan Pham',
    chapters: [
      { title: 'Morning', paragraphs: [filler(6), filler(6, 1)] },
      { title: 'Noon', paragraphs: [filler(8, 2)] },
      { title: 'Night', paragraphs: [filler(5, 3)] },
    ],
  }).toString('base64')

describe('reading – your own books', () => {
  it('imports an EPUB, lists it, and opens the table of contents', async () => {
    const { call } = await makeApp()
    expect(await call<BookSummary[]>('reading:books')).toEqual([])
    const b = await call<BookSummary>('reading:importBook', { name: 'river-town.epub', base64: epub() })
    expect(b).toMatchObject({
      title: 'River Town',
      author: 'Lan Pham',
      format: 'epub',
      chapters: 3,
      chaptersDone: 0,
      wordsRead: 0,
      lastChapter: 0,
      truncated: false,
    })
    expect(b.id).toMatch(/^bk-river-town/)
    expect(['A1', 'A2', 'B1', 'B2', 'C1', 'C2']).toContain(b.cefr)
    expect((await call<BookSummary[]>('reading:books')).map((x) => x.id)).toEqual([b.id])
    const v = await call<BookView>('reading:book', { id: b.id })
    expect(v.chapters.map((c) => c.title)).toEqual(['TOC: Morning', 'TOC: Noon', 'TOC: Night'])
    expect(v.chapters.every((c) => c.words > 50 && c.completedAt === null)).toBe(true)
    // the same book twice is refused
    await expect(call('reading:importBook', { name: 'again.epub', base64: epub() })).rejects.toMatchObject({
      ipc: { code: 'book_exists' },
    })
  })

  it('reads a chapter: XP and progress the first time, not for skimming or re-reading', async () => {
    const { call, kernel } = await makeApp()
    const b = await call<BookSummary>('reading:importBook', { name: 'b.epub', base64: epub() })
    const ch = await call<BookChapterView>('reading:bookChapter', { id: b.id, idx: 1 })
    expect(ch).toMatchObject({ prev: 0, next: 2, highlights: [] })
    expect(ch.chapter.body.split('\n\n')[0]).toBe('Noon')
    expect((await call<BookSummary[]>('reading:books'))[0]?.lastChapter).toBe(1)

    const xp = () => kernel.progress.totalXp()
    const before = xp()
    // 100+ words in 2 seconds: too fast to count
    const fast = await call<BookChapterResult>('reading:completeChapter', { id: b.id, idx: 1, seconds: 2 })
    expect(fast).toMatchObject({ tooFast: true, firstTime: true, reward: null })
    expect(fast.wpm).toBeGreaterThan(MAX_COUNTED_WPM)
    expect(xp()).toBe(before)

    const done = await call<BookChapterResult>('reading:completeChapter', { id: b.id, idx: 1, seconds: 60 })
    expect(done).toMatchObject({ tooFast: false, firstTime: true, next: 2 })
    expect(done.reward?.xpGained).toBeGreaterThan(0)
    expect(xp()).toBeGreaterThan(before)
    expect(done.book).toMatchObject({ chaptersDone: 1, lastChapter: 2 })
    expect(done.book.wordsRead).toBe(ch.chapter.words)

    const again = await call<BookChapterResult>('reading:completeChapter', { id: b.id, idx: 1, seconds: 50 })
    expect(again).toMatchObject({ firstTime: false, reward: null })
    expect(xp()).toBe(before + (done.reward?.xpGained ?? 0))
    const v = await call<BookView>('reading:book', { id: b.id })
    expect(v.chapters[1]).toMatchObject({ wpm: again.wpm })
    expect(v.chapters[1]?.completedAt).not.toBeNull()

    // the last chapter has no next one
    const last = await call<BookChapterResult>('reading:completeChapter', { id: b.id, idx: 2, seconds: 60 })
    expect(last.next).toBeNull()
    await expect(call('reading:bookChapter', { id: b.id, idx: 3 })).rejects.toMatchObject({
      ipc: { code: 'not_found' },
    })
  })

  it('highlights and AI sentence explanations work inside a chapter; deleting the book removes them', async () => {
    const { call } = await makeApp({ mockAi: true })
    const b = await call<BookSummary>('reading:importBook', { name: 'c.epub', base64: epub('Hill Road') })
    const passageId = `book:${b.id}:0`
    const h = await call<ReadingHighlight>('reading:addHighlight', {
      passageId,
      text: 'lighthouse keeper',
      note: 'người giữ hải đăng',
      color: 'green',
    })
    expect(h.passageId).toBe(passageId)
    expect((await call<BookChapterView>('reading:bookChapter', { id: b.id, idx: 0 })).highlights).toHaveLength(1)
    await expect(
      call('reading:addHighlight', { passageId: `book:${b.id}:9`, text: 'x', note: '', color: 'amber' }),
    ).rejects.toMatchObject({ ipc: { code: 'not_found' } })
    const ex = await call<SentenceExplanation>('reading:explainSentence', {
      passageId,
      sentence: 'The old lighthouse keeper climbed the stairs every evening.',
    })
    expect(ex.translationVi.length).toBeGreaterThan(0)

    await call('reading:deleteBook', { id: b.id })
    expect(await call<BookSummary[]>('reading:books')).toEqual([])
    expect(await call<ReadingHighlight[]>('reading:highlights', { passageId })).toEqual([])
    await expect(call('reading:book', { id: b.id })).rejects.toMatchObject({ ipc: { code: 'not_found' } })
  })

  it('imports a plain .txt book and reports broken files as user errors', async () => {
    const { call } = await makeApp()
    const text = ['Chapter 1', '', filler(8), '', 'Chapter 2', '', filler(8, 3)].join('\n')
    const b = await call<BookSummary>('reading:importBook', {
      name: 'notes_from_the_coast.txt',
      base64: Buffer.from(text).toString('base64'),
    })
    expect(b).toMatchObject({ title: 'notes from the coast', format: 'txt', chapters: 2 })
    await expect(
      call('reading:importBook', { name: 'broken.epub', base64: Buffer.from('PK nonsense').toString('base64') }),
    ).rejects.toMatchObject({ ipc: { code: 'book_invalid' } })
    await expect(
      call('reading:importBook', { name: 'scan.pdf', base64: Buffer.from('%PDF-1.4').toString('base64') }),
    ).rejects.toMatchObject({ ipc: { code: 'book_format' } })
  })

  it('phase 8: hard words above the reading level, an AI quiz kept per chapter, and retelling a chapter', async () => {
    const { call, kernel } = await makeApp({ mockAi: true })
    const body = [
      'The keeper was reluctant to leave his solitary tower, so he worked in a meticulous way every night.',
      'He caught a glimpse of a ship. The keeper whispered to himself and watched the ephemeral light on the waves.',
      filler(4),
    ]
    const b = await call<BookSummary>('reading:importBook', {
      name: 'tower.epub',
      base64: makeEpub({ title: 'The Tower', chapters: [{ title: 'Night', paragraphs: body }] }).toString('base64'),
    })
    const ch = await call<BookChapterView>('reading:bookChapter', { id: b.id, idx: 0 })
    const order = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2']
    const level = kernel.learner.skillLevels().find((x) => x.skill === 'reading')?.cefr ?? 'A1'
    expect(ch.hardWords.length).toBeGreaterThanOrEqual(4)
    for (const w of ch.hardWords) {
      expect(order.indexOf(w.cefr)).toBeGreaterThan(order.indexOf(level))
      expect(w.vi.length).toBeGreaterThan(0)
    }
    const keeper = ch.hardWords.find((w) => w.word === 'keeper')
    expect(keeper?.count).toBe(3) // twice in the text, once in the filler paragraph
    // the 12 words closest to the learner's level, in reading order
    expect(ch.hardWords.length).toBeLessThanOrEqual(12)
    expect(ch.hardWords.map((w) => w.word)).toEqual(expect.arrayContaining(['keeper', 'reluctant', 'glimpse']))
    expect(ch.aiAvailable).toBe(true)

    // checking before any quiz exists is a user error
    await expect(call('reading:checkChapterQuiz', { id: b.id, idx: 0, answers: [0] })).rejects.toMatchObject({
      ipc: { code: 'quiz_missing' },
    })
    const quiz = await call<BookQuiz>('reading:chapterQuiz', { id: b.id, idx: 0 })
    expect(quiz.questions.length).toBeGreaterThanOrEqual(3)
    expect(quiz.last).toBeNull()
    expect(quiz.questions[0]?.id).toBe(`book:${b.id}:0-q1`)
    // kept: the same questions come back without a new AI call
    expect((await call<BookQuiz>('reading:chapterQuiz', { id: b.id, idx: 0 })).questions).toEqual(quiz.questions)

    const skillBefore = kernel.learner.skillLevels().find((x) => x.skill === 'reading')!.score
    const right = quiz.questions.map((q) => q.answerIndex)
    const first = await call<BookQuizResult>('reading:checkChapterQuiz', { id: b.id, idx: 0, answers: right })
    expect(first).toMatchObject({ score: quiz.questions.length, total: quiz.questions.length, firstTime: true })
    expect(first.skill?.score).toBeGreaterThan(skillBefore)
    const wrong = right.map((a) => (a + 1) % 4)
    const second = await call<BookQuizResult>('reading:checkChapterQuiz', { id: b.id, idx: 0, answers: wrong })
    expect(second).toMatchObject({ score: 0, firstTime: false, skill: null })
    expect((await call<BookView>('reading:book', { id: b.id })).chapters[0]).toMatchObject({
      quizCorrect: 0,
      quizTotal: quiz.questions.length,
    })
    expect((await call<BookQuiz>('reading:chapterQuiz', { id: b.id, idx: 0 })).last).toEqual({
      correct: 0,
      total: quiz.questions.length,
    })
    // a new set on request
    expect(
      (await call<BookQuiz>('reading:chapterQuiz', { id: b.id, idx: 0, fresh: true })).questions.length,
    ).toBeGreaterThan(0)

    const retell = await call<RetellFeedback>('reading:retell', {
      id: `book:${b.id}:0`,
      text: 'A lighthouse keeper does not want to leave his tower and he sees a ship at night.',
    })
    expect(retell.mainPoints[0]?.point).toContain('The Tower – TOC: Night')
    await expect(
      call('reading:retell', { id: `book:${b.id}:7`, text: 'Something that is long enough to send.' }),
    ).rejects.toMatchObject({ ipc: { code: 'not_found' } })
  })
})

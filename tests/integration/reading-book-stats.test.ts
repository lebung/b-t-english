// Phase 10 (reading): reading stats over all imported books – chapters and words read (and this week), reading time,
// average speed over the counted chapters only, books finished, and the last quiz scores.
import { describe, expect, it } from 'vitest'
import type { BookStats, BookSummary, BookView } from '../../src/modules/reading/contract'
import { filler, makeEpub } from '../helpers/epub'
import { makeApp } from '../helpers/kernel'

const book = (title: string, chapters: number) =>
  makeEpub({
    title,
    chapters: Array.from({ length: chapters }, (_, i) => ({ title: `Ch ${i + 1}`, paragraphs: [filler(6, i)] })),
  }).toString('base64')

describe('reading – book stats', () => {
  it('starts empty, then counts honest reads only, by week, with speed and finished books', async () => {
    const clock = { now: new Date(2026, 11, 2, 9, 0, 0) }
    const { call } = await makeApp({ now: () => clock.now })
    const empty = await call<BookStats>('reading:bookStats')
    expect(empty.days.map((d) => d.words)).toEqual(Array(14).fill(0))
    expect(empty).toMatchObject({
      books: 0,
      booksFinished: 0,
      chaptersRead: 0,
      wordsRead: 0,
      minutes: 0,
      averageWpm: null,
      chaptersThisWeek: 0,
      wordsThisWeek: 0,
      quizCorrect: 0,
      quizTotal: 0,
      streak: 0,
      readToday: false,
    })

    const a = await call<BookSummary>('reading:importBook', { name: 'a.epub', base64: book('Short One', 2) })
    const b = await call<BookSummary>('reading:importBook', { name: 'b.epub', base64: book('Long Two', 3) })
    const words = async (id: string) => (await call<BookView>('reading:book', { id })).chapters.map((c) => c.words)
    const [a0 = 0, a1 = 0] = await words(a.id)
    const [b0 = 0] = await words(b.id)

    // ten days ago: one chapter of the second book, in two minutes
    clock.now = new Date(2026, 10, 22, 20, 0, 0)
    await call('reading:completeChapter', { id: b.id, idx: 0, seconds: 120 })
    // today: the whole first book (one minute per chapter), plus a skimmed chapter that does not count
    clock.now = new Date(2026, 11, 2, 9, 0, 0)
    await call('reading:completeChapter', { id: a.id, idx: 0, seconds: 60 })
    await call('reading:completeChapter', { id: a.id, idx: 1, seconds: 60 })
    await call('reading:completeChapter', { id: b.id, idx: 1, seconds: 1 })

    const s = await call<BookStats>('reading:bookStats')
    expect(s).toMatchObject({
      books: 2,
      booksFinished: 1,
      chaptersRead: 3,
      wordsRead: a0 + a1 + b0,
      minutes: 4,
      chaptersThisWeek: 2,
      wordsThisWeek: a0 + a1,
      quizTotal: 0,
    })
    expect(s.averageWpm).toBe(Math.round(((a0 + a1 + b0) / 240) * 60))

    // the last quiz attempt per chapter is summed
    const quiz = await call<{ questions: { answerIndex: number }[] }>('reading:chapterQuiz', { id: a.id, idx: 0 })
    const answers = quiz.questions.map((q, i) => (i === 0 ? (q.answerIndex + 1) % 4 : q.answerIndex))
    await call('reading:checkChapterQuiz', { id: a.id, idx: 0, answers })
    expect(await call<BookStats>('reading:bookStats')).toMatchObject({
      quizCorrect: quiz.questions.length - 1,
      quizTotal: quiz.questions.length,
    })

    // deleting a book removes its reading from the totals
    await call('reading:deleteBook', { id: a.id })
    expect(await call<BookStats>('reading:bookStats')).toMatchObject({
      books: 1,
      booksFinished: 0,
      chaptersRead: 1,
      wordsRead: b0,
      chaptersThisWeek: 0,
      quizTotal: 0,
    })
  })
})

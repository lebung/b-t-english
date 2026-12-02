// Phase 7 (reading): the learner's own books. Import an EPUB / .txt over IPC, read chapter by chapter with progress,
// XP only for the first honest read of a chapter, highlights and AI sentence help inside chapters, delete.
import { describe, expect, it } from 'vitest'
import type {
  BookChapterResult,
  BookChapterView,
  BookSummary,
  BookView,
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
})

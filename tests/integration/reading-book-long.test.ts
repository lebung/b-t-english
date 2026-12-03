// Phase 15 (reading): long books stay quick. A book of about 300 000 words: searching the whole book, building its
// notebook with hundreds of highlights and opening a phone page of a match all answer well within a second or two
// (bounds are generous so a busy test machine does not fail them; a regression to quadratic work would).
import { describe, expect, it } from 'vitest'
import {
  bookPassageId,
  type BookNotebook,
  type BookSearchResult,
  type BookSummary,
} from '../../src/modules/reading/contract'
import { filler, makeEpub } from '../helpers/epub'
import { makeApp } from '../helpers/kernel'

const CHAPTERS = 120

describe('reading – long books', () => {
  it('searches a 300k-word book and builds a notebook of 300 highlights quickly', { timeout: 120_000 }, async () => {
    const { call } = await makeApp({ now: () => new Date(2026, 11, 3, 9, 0, 0) })
    const b = await call<BookSummary>('reading:importBook', {
      name: 'long.epub',
      base64: makeEpub({
        title: 'A Very Long Book',
        chapters: Array.from({ length: CHAPTERS }, (_, c) => ({
          title: `Chapter ${c + 1}`,
          paragraphs: Array.from({ length: 30 }, (_, p) =>
            p === 7 && c % 10 === 0 ? `${filler(4, p)} The silver kettle sang.` : filler(5, c + p),
          ),
        })),
      }).toString('base64'),
    })
    expect(b.chapters).toBeGreaterThanOrEqual(CHAPTERS)
    expect(b.words).toBeGreaterThan(250_000)

    let t = performance.now()
    const rare = await call<BookSearchResult>('reading:searchBook', { id: b.id, q: 'silver kettle' })
    const common = await call<BookSearchResult>('reading:searchBook', { id: b.id, q: 'the' })
    const searchMs = performance.now() - t
    expect(rare.total).toBe(CHAPTERS / 10)
    expect(common.total).toBeGreaterThan(10_000)
    expect(common.hits).toHaveLength(60)
    expect(searchMs).toBeLessThan(4000)

    for (let i = 0; i < 300; i++)
      await call('reading:addHighlight', {
        passageId: bookPassageId(b.id, i % CHAPTERS),
        text: filler(1, i % CHAPTERS),
        note: i % 3 ? '' : `note ${i}`,
      })
    t = performance.now()
    const nb = await call<BookNotebook>('reading:bookNotebook', { id: b.id })
    const notebookMs = performance.now() - t
    expect(nb.notes).toHaveLength(300)
    expect(nb.notes.map((n) => n.idx)).toEqual([...nb.notes.map((n) => n.idx)].sort((x, y) => x - y))
    expect(notebookMs).toBeLessThan(3000)
  })
})

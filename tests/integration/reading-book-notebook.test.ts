// Phase 12 (reading): a notebook per book and search inside the book. The notebook gathers every highlight and note
// of the book in reading order (with the paragraph to open) and the words saved from it; it exports as Markdown.
// Search finds a word or phrase in every chapter, in the app and with "/sach tim" on the phone.
import { describe, expect, it } from 'vitest'
import type { NullTelegram, TelegramReply } from '../../src/main/kernel/telegram/port'
import {
  bookPassageId,
  type BookChapterView,
  type BookNotebook,
  type BookSearchResult,
  type BookSummary,
  type ReadingHighlight,
} from '../../src/modules/reading/contract'
import { MAX_SEARCH_HITS } from '../../src/modules/reading/main/bookService'
import { pagesOf, readerParagraphs } from '../../src/modules/reading/main/books'
import { notebookFileName, notebookMarkdown } from '../../src/modules/reading/shared/notebook'
import { filler, makeEpub } from '../helpers/epub'
import { makeApp } from '../helpers/kernel'

const ctx = { chatId: '1', args: '' }

async function setup() {
  const clock = { now: new Date(2026, 11, 3, 9, 0, 0) }
  const app = await makeApp({ now: () => clock.now })
  const add = (title: string, chapters: { title: string; paragraphs: string[] }[]) =>
    app.call<BookSummary>('reading:importBook', {
      name: `${title}.epub`,
      base64: makeEpub({ title, author: 'A. Writer', chapters }).toString('base64'),
    })
  const b = await add('The Lighthouse', [
    {
      title: 'Evening',
      paragraphs: [
        ...Array.from({ length: 12 }, (_, i) => filler(3, i)),
        'Mira found a brass compass under the stairs.',
        'The compass pointed north, always north.',
      ],
    },
    { title: 'Storm', paragraphs: [filler(4, 1), 'A storm broke over the harbour. Mira held the COMPASS tight.'] },
    { title: 'Morning', paragraphs: [filler(4, 2)] },
  ])
  const other = await add('Other Book', [
    { title: 'One', paragraphs: [filler(8, 3), 'Another compass, in another book.'] },
  ])
  const tg = app.kernel.telegram as NullTelegram
  return { ...app, clock, b, other, cmd: tg.commands.find((c) => c.name === 'sach')!, cb: tg.callbacks.get('bk')! }
}

describe('reading – book notebook and search', () => {
  it('gathers highlights, notes and saved words of one book in reading order', async () => {
    const { call, kernel, b, other } = await setup()
    const empty = await call<BookNotebook>('reading:bookNotebook', { id: b.id })
    expect(empty).toMatchObject({ notes: [], words: [], wordsDue: 0, book: { id: b.id } })

    const highlight = (idx: number, text: string, note = '', id = b.id) =>
      call<ReadingHighlight>('reading:addHighlight', { passageId: bookPassageId(id, idx), text, note })
    // added out of order: chapter 2 first, then a later and an earlier paragraph of chapter 1
    const storm = await highlight(1, 'Mira held the COMPASS tight.', 'she is scared')
    const compass = await highlight(0, 'The compass pointed north', 'a sign?')
    const first = await highlight(0, filler(3, 0).slice(0, 40))
    await highlight(0, 'Another compass', '', other.id)
    kernel.vocab.save({
      word: 'brass',
      meaningVi: 'đồng thau',
      sourceModule: 'reading',
      sourceRef: bookPassageId(b.id, 0),
      examples: ['Mira found a brass compass under the stairs.'],
    })
    kernel.vocab.save({
      word: 'harbour',
      meaningVi: 'bến cảng',
      sourceModule: 'reading',
      sourceRef: bookPassageId(b.id, 1),
    })
    kernel.vocab.save({
      word: 'elsewhere',
      meaningVi: 'nơi khác',
      sourceModule: 'reading',
      sourceRef: bookPassageId(other.id, 0),
    })

    const nb = await call<BookNotebook>('reading:bookNotebook', { id: b.id })
    expect(nb.notes.map((n) => n.id)).toEqual([first.id, compass.id, storm.id])
    const body0 = (await call<BookChapterView>('reading:bookChapter', { id: b.id, idx: 0 })).chapter.body
    expect(readerParagraphs(body0)[nb.notes[1]!.para]).toContain('The compass pointed north')
    expect(nb.notes[1]).toMatchObject({ idx: 0, chapterTitle: expect.stringContaining('Evening'), note: 'a sign?' })
    expect(nb.notes[2]).toMatchObject({ idx: 1, note: 'she is scared' })
    expect(nb.words.map((w) => w.word)).toEqual(['brass', 'harbour'])
    expect(nb.words[0]).toMatchObject({ idx: 0, meaningVi: 'đồng thau', example: expect.stringContaining('brass') })
    expect(nb.wordsDue).toBe(2)

    // Markdown export: chapters as headings, quotes, notes and a words table (pipes escaped)
    const md = notebookMarkdown({ ...nb, words: [...nb.words, { ...nb.words[0]!, word: 'a|b' }] }, '2026-12-03')
    expect(md).toContain('# The Lighthouse')
    expect(md).toContain('## Ghi chú và đoạn tô sáng (3)')
    expect(md).toMatch(/### Chương 1: .*Evening/)
    expect(md).toContain('> The compass pointed north')
    expect(md).toContain('**Ghi chú:** she is scared')
    expect(md).toContain('| brass |  | đồng thau | 1 | Mira found a brass compass under the stairs. |')
    expect(md).toContain('| a\\|b |')
    expect(notebookFileName('Đêm trắng: Tập 1!')).toBe('so-tay-dem-trang-tap-1.md')

    // deleting the book's highlight or the book itself; unknown books are user errors
    await call('reading:deleteHighlight', { id: storm.id })
    expect((await call<BookNotebook>('reading:bookNotebook', { id: b.id })).notes).toHaveLength(2)
    await call('reading:deleteBook', { id: b.id })
    await expect(call('reading:bookNotebook', { id: b.id })).rejects.toMatchObject({ ipc: { code: 'not_found' } })
  })

  it('finds a word or phrase in every chapter, at the start of words, case-insensitively', async () => {
    const { call, b } = await setup()
    const find = (q: string) => call<BookSearchResult>('reading:searchBook', { id: b.id, q })
    const r = await find('Compass')
    expect(r).toMatchObject({ query: 'Compass', total: 3, chapters: 2 })
    expect(r.hits.map((h) => [h.idx, h.match])).toEqual([
      [0, 'compass'],
      [0, 'compass'],
      [1, 'COMPASS'],
    ])
    const body0 = (await call<BookChapterView>('reading:bookChapter', { id: b.id, idx: 0 })).chapter.body
    const hit = r.hits[1]!
    expect(readerParagraphs(body0)[hit.para]).toBe(`${hit.before}${hit.match}${hit.after}`)

    // a phrase across extra spaces; the start of a word only ("ouse" is not in "lighthouse"); long snippets are cut
    expect((await find('  pointed   north ')).total).toBe(1)
    expect((await find('ouse')).total).toBe(0)
    const many = await find('the')
    expect(many.total).toBeGreaterThan(MAX_SEARCH_HITS)
    expect(many.hits).toHaveLength(MAX_SEARCH_HITS)
    expect(many.hits.some((h) => h.before.startsWith('…') || h.after.endsWith('…'))).toBe(true)
    // another book's text is not searched; bad input is refused
    expect((await find('Another')).total).toBe(0)
    await expect(find('a')).rejects.toMatchObject({ ipc: { code: 'invalid_input' } })
    await expect(call('reading:searchBook', { id: 'nope', q: 'compass' })).rejects.toMatchObject({
      ipc: { code: 'not_found' },
    })
  })

  it('searches the book read last with /sach tim and opens the page of a match', async () => {
    const { call, b, cmd, cb, clock } = await setup()
    clock.now = new Date(2026, 11, 3, 10, 0, 0)
    await call('reading:bookChapter', { id: b.id, idx: 0 })
    expect(((await cmd.run({ ...ctx, args: 'tim' })) as TelegramReply).text).toContain('/sach tim')
    expect(((await cmd.run({ ...ctx, args: 'tim zebra' })) as TelegramReply).html).toContain('Không thấy')

    const r = (await cmd.run({ ...ctx, args: 'tìm COMPASS' })) as TelegramReply
    expect(r.html).toContain('3 chỗ, ở 2 chương')
    expect(r.html).toContain('<b>COMPASS</b>')
    expect(r.buttons).toHaveLength(3)
    const data = r.buttons?.[0]?.[0]?.data ?? ''
    const [, , , idx, page] = data.split(':')
    const body0 = (await call<BookChapterView>('reading:bookChapter', { id: b.id, idx: 0 })).chapter.body
    expect(Number(idx)).toBe(0)
    expect(pagesOf(body0)[Number(page)]?.join(' ')).toContain('brass compass')
    const opened = (await cb(data, ctx)) as TelegramReply
    expect(opened.html).toContain('brass compass')
  })
})

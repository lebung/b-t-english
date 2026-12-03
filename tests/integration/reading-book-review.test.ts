// Phase 13 (reading): review the words of one book, and keep the reading streak. Flashcard review can be limited to
// the words saved from a book; in the evening, when a reading streak is running and no chapter was finished today,
// the app nudges once (Telegram with a "continue" button, and Windows), configurable in the app and with /sach nhac.
import { describe, expect, it } from 'vitest'
import type { NullTelegram, TelegramReply } from '../../src/main/kernel/telegram/port'
import type { DueCard } from '../../src/shared/types'
import {
  bookPassageId,
  type BookNotebook,
  type BookReminder,
  type BookSummary,
  type BookView,
} from '../../src/modules/reading/contract'
import { reminderAction } from '../../src/modules/reading/main/bookService'
import { ReadingService } from '../../src/modules/reading/main/service'
import { filler, makeEpub } from '../helpers/epub'
import { makeApp } from '../helpers/kernel'

const ctx = { chatId: '1', args: '' }

async function setup() {
  const clock = { now: new Date(2026, 11, 3, 9, 0, 0) }
  const app = await makeApp({ now: () => clock.now })
  const add = (title: string) =>
    app.call<BookSummary>('reading:importBook', {
      name: `${title}.epub`,
      base64: makeEpub({
        title,
        chapters: [
          { title: 'One', paragraphs: [filler(6, 0)] },
          { title: 'Two', paragraphs: [filler(6, 1)] },
        ],
      }).toString('base64'),
    })
  const b = await add('Sea Stories')
  const other = await add('Hill Stories')
  const tg = app.kernel.telegram as NullTelegram
  return { ...app, clock, b, other, tg, cmd: tg.commands.find((c) => c.name === 'sach')! }
}

describe('reading – review a book’s words and keep the reading streak', () => {
  it('reviews only the words saved from one book', async () => {
    const { call, kernel, b, other } = await setup()
    const save = (word: string, ref: string) =>
      kernel.vocab.save({ word, meaningVi: word, sourceModule: 'reading', sourceRef: ref })
    save('harbour', bookPassageId(b.id, 0))
    save('lantern', bookPassageId(b.id, 1))
    save('meadow', bookPassageId(other.id, 0))
    save('teacher', '')

    const all = await call<DueCard[]>('vocab:due', { limit: 50 })
    expect(all.map((c) => c.word).sort()).toEqual(['harbour', 'lantern', 'meadow', 'teacher'])
    const mine = await call<DueCard[]>('vocab:due', { limit: 50, source: `book:${b.id}:` })
    expect(mine.map((c) => c.word).sort()).toEqual(['harbour', 'lantern'])
    expect((await call<BookView>('reading:book', { id: b.id })).wordsDue).toBe(2)
    expect((await call<BookNotebook>('reading:bookNotebook', { id: b.id })).wordsDue).toBe(2)

    // a reviewed card is no longer due, for the book and in its view
    await call('vocab:review', { id: mine[0]!.id, rating: 3, durationMs: 2000 })
    expect(await call<DueCard[]>('vocab:due', { source: `book:${b.id}:` })).toHaveLength(1)
    expect((await call<BookView>('reading:book', { id: b.id })).wordsDue).toBe(1)
    // "%" and "_" in a source are plain characters, not wildcards
    expect(await call<DueCard[]>('vocab:due', { source: 'book:%' })).toEqual([])
  })

  it('decides when the evening nudge is due', () => {
    const cfg = { enabled: true, time: '21:00' }
    const at = (h: number, m = 0) => new Date(2026, 11, 3, h, m)
    const running = { streak: 3, readToday: false }
    expect(reminderAction(cfg, null, at(20, 59), running)).toBe('not_yet')
    expect(reminderAction(cfg, null, at(21), running)).toBe('send')
    expect(reminderAction(cfg, '2026-12-03', at(22), running)).toBe('already')
    expect(reminderAction(cfg, '2026-12-02', at(23, 30), running)).toBe('send')
    expect(reminderAction(cfg, null, at(22), { streak: 3, readToday: true })).toBe('skip')
    expect(reminderAction(cfg, null, at(22), { streak: 0, readToday: false })).toBe('skip')
    expect(reminderAction({ ...cfg, enabled: false }, null, at(22), running)).toBe('off')
  })

  it('nudges once in the evening while a streak is at risk, with a button to continue', async () => {
    const { call, kernel, clock, b, tg } = await setup()
    // the scheduler's tick, as the app runs it every minute
    const tick = () => new ReadingService(kernel).books.reminderTick()
    expect(await call<BookReminder>('reading:bookReminder')).toMatchObject({
      enabled: true,
      time: '21:00',
      telegram: false,
      lastSent: null,
    })
    // no streak yet: nothing to keep
    clock.now = new Date(2026, 11, 3, 21, 30)
    expect(await tick()).toBe('skip')
    expect(tg.sent).toHaveLength(0)

    // read a chapter yesterday, nothing today
    clock.now = new Date(2026, 11, 3, 20, 0)
    await call('reading:completeChapter', { id: b.id, idx: 0, seconds: 600 })
    clock.now = new Date(2026, 11, 4, 20, 30)
    expect(await tick()).toBe('not_yet')
    clock.now = new Date(2026, 11, 4, 21, 5)
    expect(await tick()).toBe('send')
    const msg = tg.sent.at(-1) as TelegramReply
    expect(msg.html).toContain('Chuỗi 1 ngày đọc sách sẽ đứt')
    expect(msg.html).toContain('Sea Stories')
    expect(msg.buttons?.[0]?.[0]?.data).toMatch(/^bk:o:\d+$/)
    clock.now = new Date(2026, 11, 4, 22, 0)
    expect(await tick()).toBe('already')
    expect(tg.sent).toHaveLength(1)

    // a day with a chapter read: no nudge; switched off: never
    clock.now = new Date(2026, 11, 5, 10, 0)
    await call('reading:completeChapter', { id: b.id, idx: 1, seconds: 600 })
    clock.now = new Date(2026, 11, 5, 21, 30)
    expect(await tick()).toBe('skip')
    await call('reading:setBookReminder', { enabled: false })
    clock.now = new Date(2026, 11, 6, 21, 30)
    expect(await tick()).toBe('off')
    expect(tg.sent).toHaveLength(1)
    await expect(call('reading:setBookReminder', { enabled: true, time: '25:00' })).rejects.toMatchObject({
      ipc: { code: 'invalid_input' },
    })
  })

  it('/sach nhac shows and changes the reminder', async () => {
    const { call, cmd } = await setup()
    const run = async (args: string) => (await cmd.run({ ...ctx, args })) as TelegramReply
    expect((await run('nhac')).html).toContain('lúc <b>21:00</b>')
    expect((await run('nhắc tắt')).html).toContain('<b>tắt</b>')
    expect((await call<BookReminder>('reading:bookReminder')).enabled).toBe(false)
    expect((await run('nhac 7h05')).html).toContain('lúc <b>07:05</b>')
    expect(await call<BookReminder>('reading:bookReminder')).toMatchObject({ enabled: true, time: '07:05' })
    expect((await run('nhac sometimes')).text).toContain('/sach nhac 21:30')
  })
})

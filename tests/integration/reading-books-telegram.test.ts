// Phase 9 (reading): your books on the phone and hard words to the vocabulary. /sach continues the last book a page
// at a time with the page's hard words; buttons turn pages, save words and finish the chapter (timed from its first
// page, so skimming does not count). In the app, "save all" puts a chapter's hard words into the vocabulary.
import { describe, expect, it } from 'vitest'
import type { NullTelegram, TelegramReply } from '../../src/main/kernel/telegram/port'
import type { BookChapterView, BookSummary } from '../../src/modules/reading/contract'
import { pagesOf } from '../../src/modules/reading/main/books'
import { filler, makeEpub } from '../helpers/epub'
import { makeApp } from '../helpers/kernel'

const ctx = { chatId: '1', args: '' }
const buttons = (r: TelegramReply) => (r.buttons ?? []).flat()
const button = (r: TelegramReply, text: RegExp) => {
  const b = buttons(r).find((x) => text.test(x.text))
  if (!b) throw new Error(`no button ${text} in ${JSON.stringify(r.buttons)}`)
  expect(Buffer.byteLength(b.data)).toBeLessThanOrEqual(64)
  return b.data
}

const STORY = [
  'The keeper was reluctant to leave his solitary tower, so he worked carefully every night.',
  'He caught a glimpse of a ship and whispered to himself.',
]

async function setup() {
  const clock = { now: new Date(2026, 11, 2, 9, 0, 0) }
  const app = await makeApp({ now: () => clock.now })
  const chapters = [
    { title: 'Night', paragraphs: [...STORY, ...Array.from({ length: 12 }, (_, i) => filler(4, i))] },
    { title: 'Morning', paragraphs: [filler(5, 2)] },
  ]
  const b = await app.call<BookSummary>('reading:importBook', {
    name: 'tower.epub',
    base64: makeEpub({ title: 'The Tower', chapters }).toString('base64'),
  })
  const tg = app.kernel.telegram as NullTelegram
  return { ...app, clock, b, tg, cmd: tg.commands.find((c) => c.name === 'sach')!, cb: tg.callbacks.get('bk')! }
}

describe('reading – books on Telegram and hard words to the vocabulary', () => {
  it('pages a chapter for a phone screen without losing text', () => {
    const body = Array.from({ length: 30 }, (_, i) => filler(3, i)).join('\n\n')
    const pages = pagesOf(body)
    expect(pages.length).toBeGreaterThan(3)
    for (const p of pages) expect(p.join('\n\n').length).toBeLessThanOrEqual(1400)
    expect(pages.flat().join('\n\n')).toBe(body)
  })

  it('/sach continues the last book page by page; finishing the chapter counts once it was really read', async () => {
    const { cmd, cb, clock, b, kernel, call } = await setup()
    expect(cmd.description.vi).toContain('/sach')

    const first = (await cmd.run(ctx)) as TelegramReply
    expect(first.html).toContain('The Tower')
    expect(first.html).toMatch(/Chương 1\/2: <i>TOC: Night<\/i> · trang 1\/\d+/)
    expect(first.html).toContain('reluctant')
    expect(first.html).toContain('Từ khó trong trang')
    // pages until the last one, which offers "finish"
    let page = first
    let turns = 0
    while (buttons(page).some((x) => /Trang tiếp/.test(x.text))) {
      page = (await cb(button(page, /Trang tiep|Trang tiếp/), ctx)) as TelegramReply
      expect(page.edit).toBe(true)
      turns++
    }
    expect(turns).toBeGreaterThan(0)
    const finish = button(page, /Xong chương/)

    // finishing right away is skimming: not counted
    const fast = (await cb(finish, ctx)) as TelegramReply
    expect(fast.html).toContain('chưa được tính')
    const xp = kernel.progress.totalXp()
    // read for a few minutes from the first page, then finish
    await cb(button(fast, /Đọc lại/), ctx)
    clock.now = new Date(clock.now.getTime() + 4 * 60_000)
    const done = (await cb(finish, ctx)) as TelegramReply
    expect(done.html).toMatch(/Xong chương 1/)
    expect(done.html).toMatch(/\+\d+ XP/)
    expect(kernel.progress.totalXp()).toBeGreaterThan(xp)
    expect((await call<BookSummary[]>('reading:books'))[0]).toMatchObject({ id: b.id, chaptersDone: 1, lastChapter: 1 })

    // next chapter, and /sach now continues there
    const next = (await cb(button(done, /Chương tiếp/), ctx)) as TelegramReply
    expect(next.html).toContain('Chương 2/2')
    expect(((await cmd.run(ctx)) as TelegramReply).html).toContain('Chương 2/2')
  })

  it('lists books, opens one by number, and reports no books or broken buttons politely', async () => {
    const empty = await makeApp()
    const tgEmpty = empty.kernel.telegram as NullTelegram
    const none = (await tgEmpty.commands.find((c) => c.name === 'sach')!.run(ctx)) as TelegramReply
    expect(none.text).toContain('chưa có sách')

    const { cmd, cb } = await setup()
    const list = (await cmd.run({ ...ctx, args: 'ds' })) as TelegramReply
    expect(list.html).toContain('1. The Tower')
    const opened = (await cb(button(list, /The Tower/), ctx)) as TelegramReply
    expect(opened.html).toContain('The Tower')
    expect(((await cmd.run({ ...ctx, args: '1' })) as TelegramReply).html).toContain('The Tower')
    expect(((await cmd.run({ ...ctx, args: '9' })) as TelegramReply).html).toContain('Sách của bạn')
    expect(((await cb('bk:p:999:0:0', ctx)) as TelegramReply).text).toContain('Không tìm thấy')
    expect(((await cb('bk:x', ctx)) as TelegramReply).text).toContain('không hợp lệ')
  })

  it('saves hard words to the vocabulary with the sentence they appear in – from the phone and in the app', async () => {
    const { cmd, cb, b, call, kernel } = await setup()
    const first = (await cmd.run(ctx)) as TelegramReply
    const res = (await cb(button(first, /Lưu từ khó/), ctx)) as TelegramReply
    expect(res.toast).toMatch(/Đã lưu \d+ từ/)
    // the first hard word listed on the page is in the vocabulary, with its sentence from the book
    const word = /• <b>([^<]+)<\/b>/.exec(first.html ?? '')?.[1] ?? ''
    const item = kernel.vocab.list({ query: word }).items.find((v) => v.word === word)
    expect(item?.sourceModule).toBe('reading')
    expect(item?.sourceRef).toBe(`book:${b.id}:0`)
    expect(item?.examples[0]?.toLowerCase()).toContain(word.toLowerCase().slice(0, 4))
    // again: nothing new
    expect(((await cb(button(first, /Lưu từ khó/), ctx)) as TelegramReply).toast).toContain('đã có')

    const ch = await call<BookChapterView>('reading:bookChapter', { id: b.id, idx: 0 })
    const all = await call<{ saved: number; total: number }>('reading:saveHardWords', { id: b.id, idx: 0 })
    expect(all.total).toBe(ch.hardWords.length)
    expect(all.saved).toBeLessThan(all.total)
    const saved = await call<string[]>('reading:savedWords')
    for (const w of ch.hardWords) expect(saved).toContain(w.word.toLowerCase())
    expect((await call<{ saved: number }>('reading:saveHardWords', { id: b.id, idx: 0 })).saved).toBe(0)
  })
})

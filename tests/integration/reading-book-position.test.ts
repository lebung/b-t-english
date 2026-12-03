// Giai đoạn 11 (đọc): nhớ vị trí đang đọc (app và điện thoại dùng chung), "tiếp tục" trên dashboard, thống kê 14 ngày và chuỗi đọc
import { describe, expect, it } from 'vitest'
import type { NullTelegram, TelegramReply } from '../../src/main/kernel/telegram/port'
import type { DashboardData } from '../../src/modules/journey/contract'
import {
  splitParagraphs,
  type BookChapterView,
  type BookStats,
  type BookSummary,
} from '../../src/modules/reading/contract'
import { pageOfParagraph, pagesOf, paragraphOfPage, readerParagraphs } from '../../src/modules/reading/main/books'
import { sparkline } from '../../src/modules/reading/main/bookTelegram'
import { filler, makeEpub } from '../helpers/epub'
import { makeApp } from '../helpers/kernel'

const ctx = { chatId: '1', args: '' }

// App có đồng hồ chỉnh được và một cuốn sách đã nhập
async function setup() {
  const clock = { now: new Date(2026, 11, 2, 9, 0, 0) }
  const app = await makeApp({ now: () => clock.now })
  const b = await app.call<BookSummary>('reading:importBook', {
    name: 'tower.epub',
    base64: makeEpub({
      title: 'The Tower',
      chapters: [
        { title: 'Night', paragraphs: Array.from({ length: 30 }, (_, i) => filler(3, i)) },
        { title: 'Morning', paragraphs: [filler(5, 2)] },
        { title: 'Noon', paragraphs: [filler(5, 3)] },
      ],
    }).toString('base64'),
  })
  const tg = app.kernel.telegram as NullTelegram
  return { ...app, clock, b, cmd: tg.commands.find((c) => c.name === 'sach')!, cb: tg.callbacks.get('bk')! }
}

describe('reading – keep your place and your habit', () => {
  it('maps phone pages and reader paragraphs both ways, split exactly like the app reader', () => {
    const body = ['Heading', ...Array.from({ length: 30 }, (_, i) => filler(3, i)), 'line one\nline two'].join('\n\n')
    expect(readerParagraphs(body)).toEqual(splitParagraphs(body))
    const pages = pagesOf(body)
    expect(pages.length).toBeGreaterThan(3)
    for (let p = 0; p < pages.length; p++) {
      const para = paragraphOfPage(body, p)
      expect(readerParagraphs(body)[para]).toBe(pages[p]?.[0])
      expect(pageOfParagraph(body, para)).toBe(p)
    }
    // Đoạn cuối nằm ở trang cuối; giá trị ngoài khoảng bị cắt
    expect(pageOfParagraph(body, readerParagraphs(body).length - 1)).toBe(pages.length - 1)
    expect(pageOfParagraph(body, 10_000)).toBe(pages.length - 1)
    expect(paragraphOfPage(body, -3)).toBe(0)
    expect(sparkline([0, 1, 5, 10])).toBe('▁▂▅█')
    expect(sparkline([0, 0])).toBe('▁▁')
  })

  it('remembers the paragraph being read; the phone continues there and finishing the chapter resets it', async () => {
    const { call, b, cmd, cb, clock } = await setup()
    const chapter = async () => (await call<BookChapterView>('reading:bookChapter', { id: b.id, idx: 0 })).chapter
    expect((await chapter()).position).toBeNull()

    await call('reading:saveChapterPosition', { id: b.id, idx: 0, para: 20 })
    expect((await chapter()).position).toBe(20)
    // Điện thoại mở trang chứa đoạn đó, và lật trang trên điện thoại dời vị trí dùng chung
    const phone = (await cmd.run(ctx)) as TelegramReply
    const page = Number(/trang (\d+)\//.exec(phone.html ?? '')?.[1]) - 1
    expect(page).toBeGreaterThan(0)
    const body = (await call<BookChapterView>('reading:bookChapter', { id: b.id, idx: 0 })).chapter.body
    expect(page).toBe(pageOfParagraph(body, 20))
    await cb(`bk:p:1:0:1`, ctx)
    expect((await chapter()).position).toBe(paragraphOfPage(body, 1))
    await cb(`bk:p:1:0:0`, ctx)
    expect((await chapter()).position).toBeNull()

    await call('reading:saveChapterPosition', { id: b.id, idx: 0, para: 99_999 })
    expect((await chapter()).position).toBe(readerParagraphs(body).length - 1)
    await expect(call('reading:saveChapterPosition', { id: b.id, idx: 9, para: 1 })).rejects.toMatchObject({
      ipc: { code: 'not_found' },
    })

    // Lướt qua không đặt lại vị trí, đọc có tính thì có
    await call('reading:completeChapter', { id: b.id, idx: 0, seconds: 1 })
    expect((await chapter()).position).not.toBeNull()
    clock.now = new Date(clock.now.getTime() + 60_000)
    await call('reading:completeChapter', { id: b.id, idx: 0, seconds: 300 })
    expect((await chapter()).position).toBeNull()
  })

  it('the dashboard continues with the book chapter read last, unless something else came after it', async () => {
    const { call, b, clock, kernel } = await setup()
    const cont = async () => (await call<DashboardData>('journey:dashboard')).continue
    expect(await cont()).toBeNull()
    clock.now = new Date(2026, 11, 2, 10, 0, 0)
    await call('reading:bookChapter', { id: b.id, idx: 1 })
    expect(await cont()).toMatchObject({
      module: 'reading',
      title: 'The Tower – TOC: Morning',
      route: `/reading/book/${encodeURIComponent(b.id)}/1`,
    })
    clock.now = new Date(2026, 11, 2, 11, 0, 0)
    kernel.progress.record({
      type: 'writing_submitted',
      module: 'writing',
      skill: 'writing',
      minutes: 5,
      title: 'Essay',
    })
    expect((await cont())?.module).toBe('writing')
    clock.now = new Date(2026, 11, 2, 12, 0, 0)
    await call('reading:bookChapter', { id: b.id, idx: 2 })
    expect((await cont())?.route).toBe(`/reading/book/${encodeURIComponent(b.id)}/2`)
  })

  it('shows the last 14 days and the reading streak, in the app and with /sach tk', async () => {
    const { call, b, cmd, clock } = await setup()
    expect(((await cmd.run({ ...ctx, args: 'tk' })) as TelegramReply).html).toContain('chưa đọc xong chương')
    // Chương ngày 29/11, 30/11 và 01/12 ngay sau nửa đêm địa phương (ngày UTC có thể lùi một ngày), hôm nay không có
    const days = [new Date(2026, 10, 29, 0, 30), new Date(2026, 10, 30, 0, 30), new Date(2026, 11, 1, 0, 30)]
    for (const [idx, d] of days.entries()) {
      clock.now = d
      await call('reading:completeChapter', { id: b.id, idx, seconds: 600 })
    }
    clock.now = new Date(2026, 11, 2, 9, 0, 0)
    const s = await call<BookStats>('reading:bookStats')
    expect(s.days).toHaveLength(14)
    expect(s.days.at(-1)).toMatchObject({ date: '2026-12-02', words: 0, chapters: 0 })
    expect(s.days.at(-2)).toMatchObject({ date: '2026-12-01', chapters: 1 })
    expect(s.days.reduce((a, d) => a + d.chapters, 0)).toBe(3)
    expect(s).toMatchObject({ readToday: false, streak: 3 })
    const tk = (await cmd.run({ ...ctx, args: 'tk' })) as TelegramReply
    expect(tk.html).toContain('Thống kê đọc sách')
    expect(tk.html).toContain('🔥 <b>3</b> ngày (đọc 1 chương hôm nay để giữ chuỗi)')
    expect(tk.html).toMatch(/14 ngày: <code>[▁-█]{14}<\/code>/)
    expect(tk.buttons?.[0]?.[0]?.data).toMatch(/^bk:o:\d+$/)
  })
})

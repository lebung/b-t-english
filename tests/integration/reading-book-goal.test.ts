// Phase 14 (reading): a daily reading goal (minutes or chapters) with today's progress and the days it was reached,
// and a summary of the reading week – sent on Sunday evening and shown with "/sach tuan".
import { describe, expect, it } from 'vitest'
import type { NullTelegram, TelegramReply } from '../../src/main/kernel/telegram/port'
import type { BookDay, BookGoal, BookReminder, BookStats, BookSummary } from '../../src/modules/reading/contract'
import { ReadingService } from '../../src/modules/reading/main/service'
import { goalLabel, goalProgress, readingWeek } from '../../src/modules/reading/shared/week'
import { filler, makeEpub } from '../helpers/epub'
import { makeApp } from '../helpers/kernel'

const ctx = { chatId: '1', args: '' }

async function setup() {
  // Thursday 3 December 2026; the 6th is a Sunday
  const clock = { now: new Date(2026, 11, 3, 9, 0, 0) }
  const app = await makeApp({ now: () => clock.now })
  const b = await app.call<BookSummary>('reading:importBook', {
    name: 'river.epub',
    base64: makeEpub({
      title: 'River Days',
      chapters: Array.from({ length: 8 }, (_, i) => ({ title: `Part ${i + 1}`, paragraphs: [filler(6, i)] })),
    }).toString('base64'),
  })
  const tg = app.kernel.telegram as NullTelegram
  const read = async (when: Date, idx: number, seconds = 600) => {
    clock.now = when
    await app.call('reading:completeChapter', { id: b.id, idx, seconds })
  }
  return { ...app, clock, b, tg, read, cmd: tg.commands.find((c) => c.name === 'sach')! }
}

const day = (date: string, words: number, met = false): BookDay => ({
  date,
  words,
  chapters: words ? 1 : 0,
  minutes: words ? 10 : 0,
  met,
})

describe('reading – daily goal and the reading week', () => {
  it('tracks today’s goal in minutes or chapters, and the days it was reached', async () => {
    const { call, kernel, read } = await setup()
    const stats = () => call<BookStats>('reading:bookStats')
    expect((await stats()).goal).toEqual({ kind: 'minutes', value: 15 })

    await read(new Date(2026, 11, 2, 18, 0), 0, 1200) // yesterday: 20 minutes
    await read(new Date(2026, 11, 3, 8, 0), 1, 600) // today: 10 minutes so far
    let s = await stats()
    expect(s.days.at(-1)).toMatchObject({ date: '2026-12-03', minutes: 10, chapters: 1, met: false })
    expect(s.days.at(-2)).toMatchObject({ minutes: 20, met: true })
    expect(s.goalMet).toBe(false)
    await read(new Date(2026, 11, 3, 9, 0), 2, 360)
    s = await stats()
    expect(s.days.at(-1)).toMatchObject({ minutes: 16, met: true })
    expect(s.goalMet).toBe(true)

    // a goal of three chapters a day: today is short of it
    expect(await call<BookGoal>('reading:setBookGoal', { kind: 'chapters', value: 3 })).toEqual({
      kind: 'chapters',
      value: 3,
    })
    s = await stats()
    expect(s.goalMet).toBe(false)
    expect(goalProgress(s.goal, s.days.at(-1)!)).toBeCloseTo(2 / 3)
    expect(goalLabel(s.goal)).toBe('3 chương')
    await expect(call('reading:setBookGoal', { kind: 'chapters', value: 50 })).rejects.toMatchObject({
      ipc: { code: 'invalid_input' },
    })
    await expect(call('reading:setBookGoal', { kind: 'pages', value: 5 })).rejects.toMatchObject({
      ipc: { code: 'invalid_input' },
    })
    // a damaged stored goal falls back to the default
    kernel.settings.setFlag('reading.dailyGoal', '{"kind":"minutes","value":9999}')
    expect((await stats()).goal).toEqual({ kind: 'minutes', value: 15 })
  })

  it('sums up the week and compares it with the week before', () => {
    const days = [
      ...Array.from({ length: 7 }, (_, i) => day(`2026-11-2${i + 1}`, i === 3 ? 400 : 0)),
      day('2026-11-28', 300, true),
      day('2026-11-29', 0),
      day('2026-11-30', 900, true),
      day('2026-12-01', 200),
      day('2026-12-02', 0),
      day('2026-12-03', 100),
      day('2026-12-04', 0),
    ]
    expect(readingWeek(days)).toMatchObject({
      from: '2026-11-28',
      to: '2026-12-04',
      chapters: 4,
      words: 1500,
      minutes: 40,
      daysRead: 4,
      goalDays: 2,
      bestDay: { date: '2026-11-30', words: 900 },
      prevWords: 400,
    })
    expect(readingWeek(days.map((d) => ({ ...d, words: 0 }))).bestDay).toBeNull()
  })

  it('sends the week’s summary once on Sunday evening, and shows it with /sach tuan', async () => {
    const { call, kernel, clock, tg, read, cmd } = await setup()
    const tick = () => new ReadingService(kernel).books.weeklyTick()
    expect((await call<BookReminder>('reading:bookReminder')).weekly).toBe(true)
    expect(((await cmd.run({ ...ctx, args: 'tuan' })) as TelegramReply).text).toContain('chưa đọc xong chương nào')

    await read(new Date(2026, 10, 25, 20, 0), 0) // the week before
    await read(new Date(2026, 11, 2, 20, 0), 1, 1200) // 20 minutes: goal reached
    await read(new Date(2026, 11, 3, 20, 0), 2) // 10 + 10 minutes: goal reached
    await read(new Date(2026, 11, 3, 21, 0), 3)
    clock.now = new Date(2026, 11, 5, 21, 0) // Saturday
    expect(await tick()).toBe('not_yet')
    clock.now = new Date(2026, 11, 6, 19, 59) // Sunday, before 20:00
    expect(await tick()).toBe('not_yet')
    clock.now = new Date(2026, 11, 6, 20, 15)
    expect(await tick()).toBe('send')
    const msg = tg.sent.at(-1) as TelegramReply
    expect(msg.html).toContain('📚 <b>Tuần đọc sách</b> (30/11 – 06/12)')
    expect(msg.html).toContain('<b>3</b> chương')
    expect(msg.html).toContain('đạt mục tiêu (15 phút/ngày): <b>2/7</b>')
    expect(msg.html).toContain('số từ so với tuần trước')
    expect(msg.html).toContain('Ngày đọc nhiều nhất: Thứ Năm 03/12')
    expect(msg.html).toMatch(/7 ngày: <code>[▁-█]{7}<\/code>/)
    expect(msg.buttons?.[0]?.[0]?.data).toMatch(/^bk:o:\d+$/)
    clock.now = new Date(2026, 11, 6, 22, 0)
    expect(await tick()).toBe('already')
    expect(tg.sent).toHaveLength(1)

    // the same week on demand, and today's goal in /sach tk
    expect(((await cmd.run({ ...ctx, args: 'tuần' })) as TelegramReply).html).toContain('Tuần đọc sách')
    expect(((await cmd.run({ ...ctx, args: 'tk' })) as TelegramReply).html).toContain('• Hôm nay: 0/15 phút')

    // switched off: never; on again but nothing read for two weeks: skipped
    await call('reading:setBookReminder', { enabled: true, weekly: false })
    clock.now = new Date(2026, 11, 13, 20, 30)
    expect(await tick()).toBe('off')
    expect(await call<BookReminder>('reading:bookReminder')).toMatchObject({ enabled: true, weekly: false })
    await call('reading:setBookReminder', { enabled: true, weekly: true })
    clock.now = new Date(2026, 11, 27, 20, 30)
    expect(await tick()).toBe('skip')
    expect(tg.sent).toHaveLength(1)
  })
})

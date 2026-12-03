// Reading your own books on the phone: /sach continues the book you read last, a phone-sized page at a time with
// the page's hard words and their meanings; buttons turn pages, save the hard words, and finish the chapter (it
// counts like in the app: XP and progress the first time, timed from when its first page was opened).
// "/sach ds" lists the books, "/sach 2" opens the second one of that list, "/sach tk" shows the reading stats,
// "/sach tim <word>" finds a word or phrase in the book read last, with buttons to the pages it is on, and
// "/sach tuan" shows the reading week, "/sach nhac" shows or changes the evening nudge that keeps the reading streak ("/sach nhac tat", "/sach nhac 21:30").
// A chapter continues at the page where the learner stopped (in the app or on the phone).
import type { Kernel } from '../../../main/kernel'
import { escapeHtml } from '../../../main/kernel/telegram/format'
import type { TelegramButton, TelegramReply } from '../../../main/kernel/telegram/port'
import type { BookPhonePage, BookSearchResult, BookStats } from '../contract'
import { goalLabel, goalProgress, readingWeek } from '../shared/week'
import { weekHtml } from './bookWeek'
import type { BookService } from './bookService'

export function pageHtml(p: BookPhonePage): string {
  const words = p.hardWords.map((w) => `• <b>${escapeHtml(w.word)}</b> (${w.cefr}) – ${escapeHtml(w.vi.join('; '))}`)
  return [
    `📖 <b>${escapeHtml(p.book.title)}</b>`,
    `Chương ${p.idx + 1}/${p.book.chapters}: <i>${escapeHtml(p.chapterTitle)}</i> · trang ${p.page + 1}/${p.pages}`,
    '',
    ...p.paragraphs
      .map((x) => escapeHtml(x))
      .join('\n\n')
      .split('\n'),
    ...(words.length ? ['', '<b>Từ khó trong trang:</b>', ...words] : []),
  ].join('\n')
}

export function pageButtons(p: BookPhonePage): TelegramButton[][] {
  const at = `${p.handle}:${p.idx}`
  const nav: TelegramButton[] = []
  if (p.page > 0) nav.push({ text: '◀️', data: `bk:p:${at}:${p.page - 1}` })
  if (p.page + 1 < p.pages) nav.push({ text: 'Trang tiếp ▶️', data: `bk:p:${at}:${p.page + 1}` })
  else nav.push({ text: '✅ Xong chương', data: `bk:f:${at}` })
  const rows = [nav]
  if (p.hardWords.length) rows.push([{ text: '💾 Lưu từ khó', data: `bk:s:${at}:${p.page}` }])
  return rows
}

const BARS = '▁▂▃▄▅▆▇█'

/** Words per day as a one-line bar chart (an empty day is the lowest bar). */
export function sparkline(values: number[]): string {
  const max = Math.max(0, ...values)
  return values
    .map((v) => (max === 0 || v === 0 ? BARS[0] : BARS[Math.min(7, 1 + Math.floor((v / max) * 6.999))]))
    .join('')
}

export function statsHtml(s: BookStats): string {
  if (!s.chaptersRead)
    return '📊 Bạn chưa đọc xong chương sách nào. Gõ /sach để đọc tiếp, rồi bấm "✅ Xong chương" ở trang cuối.'
  const week = s.days.slice(-7)
  const weekWords = week.reduce((a, d) => a + d.words, 0)
  const weekChapters = week.reduce((a, d) => a + d.chapters, 0)
  const num = (n: number) => n.toLocaleString('vi-VN')
  const time = s.minutes >= 60 ? `${Math.floor(s.minutes / 60)} giờ ${s.minutes % 60} phút` : `${s.minutes} phút`
  return [
    '📊 <b>Thống kê đọc sách</b>',
    `• Đã đọc: <b>${num(s.chaptersRead)}</b> chương · <b>${num(s.wordsRead)}</b> từ · xong ${s.booksFinished}/${s.books} cuốn`,
    `• 7 ngày qua: ${weekChapters} chương · ${num(weekWords)} từ`,
    `• Hôm nay: ${s.goal.kind === 'minutes' ? `${s.days.at(-1)?.minutes ?? 0}/${s.goal.value} phút` : `${s.days.at(-1)?.chapters ?? 0}/${s.goal.value} chương`}${s.goalMet ? ' ✅ đạt mục tiêu' : ` (mục tiêu ${goalLabel(s.goal)}, ${Math.round(goalProgress(s.goal, s.days.at(-1) ?? { minutes: 0, chapters: 0 }) * 100)}%)`}`,
    `• Thời gian đọc: ${time}${s.averageWpm !== null ? ` · tốc độ TB ${s.averageWpm} từ/phút` : ''}`,
    ...(s.quizTotal ? [`• Câu hỏi hiểu bài: đúng ${Math.round((s.quizCorrect / s.quizTotal) * 100)}%`] : []),
    s.streak
      ? `• Chuỗi ngày đọc: 🔥 <b>${s.streak}</b> ngày${s.readToday ? '' : ' (đọc 1 chương hôm nay để giữ chuỗi)'}`
      : '• Chuỗi ngày đọc: chưa có – đọc xong 1 chương hôm nay để bắt đầu',
    '',
    `14 ngày: <code>${sparkline(s.days.map((d) => d.words))}</code>`,
  ].join('\n')
}

/** Search hits shown on the phone at most (each with a button to its page). */
export const PHONE_SEARCH_HITS = 5

export function searchHtml(title: string, r: BookSearchResult): string {
  const q = `"<b>${escapeHtml(r.query)}</b>"`
  if (!r.total) return `🔎 Không thấy ${q} trong <i>${escapeHtml(title)}</i>.`
  const top = r.hits.slice(0, PHONE_SEARCH_HITS)
  return [
    `🔎 ${q} trong <i>${escapeHtml(title)}</i>: ${r.total} chỗ, ở ${r.chapters} chương`,
    '',
    ...top.map(
      (h, i) =>
        `${i + 1}. <i>Chương ${h.idx + 1}</i>: ${escapeHtml(h.before)}<b>${escapeHtml(h.match)}</b>${escapeHtml(h.after)}`,
    ),
    ...(r.total > top.length
      ? ['', `… và ${r.total - top.length} chỗ khác (xem đủ trong app: mở sách → Tìm trong sách).`]
      : []),
  ].join('\n')
}

export function registerBookTelegram(kernel: Kernel, books: BookService): void {
  const tg = kernel.telegram

  const show = (handle: number, idx: number, page: number, edit: boolean): TelegramReply => {
    const p = books.phonePage(handle, idx, page)
    return { html: pageHtml(p), buttons: pageButtons(p), edit }
  }

  const list = (): TelegramReply => {
    const all = books.phoneList()
    if (!all.length)
      return {
        text: 'Bạn chưa có sách nào. Hãy nhập sách EPUB hoặc .txt trong app: Phiêu lưu đọc → Sách của bạn.',
      }
    return {
      html: [
        '<b>📚 Sách của bạn</b>',
        ...all.map(
          (b, i) =>
            `${i + 1}. ${escapeHtml(b.book.title)}${b.book.author ? ` – <i>${escapeHtml(b.book.author)}</i>` : ''} · ${b.book.chaptersDone}/${b.book.chapters} chương`,
        ),
      ].join('\n'),
      buttons: all.map((b, i) => [{ text: `${i + 1}. ${b.book.title}`.slice(0, 60), data: `bk:o:${b.handle}` }]),
    }
  }

  const open = (handle?: number): TelegramReply => {
    const b = books.phoneBook(handle)
    if (!b) return list()
    const idx = Math.max(0, Math.min(Number(b.row.last_chapter), Number(b.row.chapters) - 1))
    return show(b.handle, idx, books.phoneResumePage(b.handle, idx), false)
  }

  const find = (query: string): TelegramReply => {
    const b = books.phoneBook()
    if (!b) return list()
    const q = query.trim().slice(0, 80)
    if (q.length < 2) return { text: 'Gõ /sach tim rồi từ hoặc cụm từ cần tìm, ví dụ: /sach tim lighthouse' }
    const r = books.search(b.row.id, q)
    return {
      html: searchHtml(b.row.title, r),
      buttons: r.hits.slice(0, PHONE_SEARCH_HITS).map((h, i) => {
        const page = books.phonePageOf(b.handle, h.idx, h.para)
        return [
          { text: `${i + 1}. Chương ${h.idx + 1} · trang ${page + 1}`, data: `bk:p:${b.handle}:${h.idx}:${page}` },
        ]
      }),
    }
  }

  const reminder = (arg: string): TelegramReply => {
    const time = /^([01]?\d|2[0-3])[:hg]([0-5]\d)$/.exec(arg)
    let r = books.reminder()
    if (arg === 'tat' || arg === 'tắt' || arg === 'off') r = books.setReminder(false)
    else if (arg === 'bat' || arg === 'bật' || arg === 'on') r = books.setReminder(true)
    else if (time) r = books.setReminder(true, `${(time[1] ?? '').padStart(2, '0')}:${time[2] ?? '00'}`)
    else if (arg) return { text: 'Dùng: /sach nhac (xem), /sach nhac tat, /sach nhac bat, hoặc /sach nhac 21:30' }
    return {
      html: r.enabled
        ? `🔔 Nhắc giữ chuỗi đọc sách: <b>bật</b>, lúc <b>${r.time}</b> nếu hôm đó bạn chưa đọc xong chương nào.\nĐổi giờ: /sach nhac 21:30 · Tắt: /sach nhac tat`
        : '🔕 Nhắc giữ chuỗi đọc sách đang <b>tắt</b>. Bật lại: /sach nhac bat',
    }
  }

  tg.registerCommand({
    name: 'sach',
    description: {
      en: 'Read your own book (EPUB/TXT): /sach, /sach ds (list), /sach 2, /sach tk, /sach tuan (week), /sach tim <word>, /sach nhac',
      vi: 'Đọc tiếp sách của bạn (EPUB/TXT): /sach, /sach ds, /sach 2, /sach tk, /sach tuan (tuần), /sach tim <từ>, /sach nhac',
    },
    run: async (ctx) => {
      try {
        const a = ctx.args.trim().toLowerCase()
        const remind = /^(?:nhac|nhắc|remind)(?:\s+(.*))?$/i.exec(ctx.args.trim())
        if (remind) return reminder((remind[1] ?? '').trim().toLowerCase())
        const search = /^(?:tim|tìm|find)(?:\s+|$)([\s\S]*)$/i.exec(ctx.args.trim())
        if (search) return find(search[1] ?? '')
        if (a === 'ds' || a === 'list') return list()
        if (a === 'tuan' || a === 'tuần' || a === 'week') {
          const s = books.stats()
          const w = readingWeek(s.days)
          if (!w.words && !w.prevWords)
            return { text: 'Hai tuần qua bạn chưa đọc xong chương nào. Gõ /sach để đọc tiếp nhé.' }
          const last = books.phoneBook()
          return {
            html: weekHtml(w, s.goal, s.streak),
            buttons: last ? [[{ text: '📖 Đọc tiếp', data: `bk:o:${last.handle}` }]] : undefined,
          }
        }
        if (a === 'tk' || a === 'stats') {
          const last = books.phoneBook()
          return {
            html: statsHtml(books.stats()),
            buttons: last ? [[{ text: '📖 Đọc tiếp', data: `bk:o:${last.handle}` }]] : undefined,
          }
        }
        const n = Number(a)
        if (a && Number.isInteger(n) && n >= 1) {
          const pick = books.phoneList()[n - 1]
          return pick ? open(pick.handle) : list()
        }
        return open()
      } catch (err) {
        return { text: err instanceof Error ? err.message : 'Đã xảy ra lỗi.' }
      }
    },
  })

  tg.registerCallback('bk', async (data) => {
    const [, action, h = '', i = '', pg = ''] = data.split(':')
    const handle = Number(h)
    const idx = Number(i)
    try {
      if (!Number.isInteger(handle)) return { text: 'Lệnh không hợp lệ.' }
      if (action === 'o') return { ...open(handle), edit: true }
      if (!Number.isInteger(idx) || idx < 0) return { text: 'Lệnh không hợp lệ.' }
      if (action === 'p') return show(handle, idx, Number(pg) || 0, true)
      if (action === 's') {
        const b = books.phoneBook(handle)
        if (!b) return { text: 'Không tìm thấy sách này.' }
        const res = books.saveHardWords(b.row.id, idx, Number(pg) || 0)
        return {
          toast: res.saved ? `Đã lưu ${res.saved} từ vào sổ từ vựng` : 'Các từ này đã có trong sổ từ vựng',
        }
      }
      if (action === 'f') {
        const res = books.phoneFinish(handle, idx)
        const next: TelegramButton[][] =
          res.next !== null ? [[{ text: 'Chương tiếp ▶️', data: `bk:p:${handle}:${res.next}:0` }]] : []
        if (res.tooFast)
          return {
            html: `⏱️ Bạn lướt hơi nhanh (${res.wpm} từ/phút) nên chương này chưa được tính. Hãy đọc lại từ trang đầu theo tốc độ của mình nhé.`,
            buttons: [[{ text: '↩️ Đọc lại chương', data: `bk:p:${handle}:${idx}:0` }], ...next],
            toast: 'Chưa được tính',
          }
        const done = res.book.chaptersDone === res.book.chapters
        return {
          html: [
            `✅ <b>Xong chương ${idx + 1}</b> · ${res.wpm} từ/phút`,
            res.reward ? `+${res.reward.xpGained} XP` : 'Chương này đã đọc trước đó, không cộng thêm XP.',
            `Tiến độ: ${res.book.chaptersDone}/${res.book.chapters} chương${done ? ' – bạn đã đọc hết cả cuốn sách! 🎉' : ''}`,
          ].join('\n'),
          buttons: next,
          toast: res.reward ? `+${res.reward.xpGained} XP` : 'Đã ghi nhận',
        }
      }
      return { text: 'Lệnh không hợp lệ.' }
    } catch (err) {
      return { text: err instanceof Error ? err.message : 'Đã xảy ra lỗi.' }
    }
  })
}

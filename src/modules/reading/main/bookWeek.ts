// The reading week as a Telegram message (Vietnamese): totals, days read, the daily goal, the comparison with the
// week before, the best day and a 7-day bar chart. Sent on Sunday evening and shown by "/sach tuan".
import { parseDateKey } from '@core/dates'
import { escapeHtml } from '../../../main/kernel/telegram/format'
import type { BookGoal } from '../contract'
import { goalLabel, type BookWeek } from '../shared/week'
import { sparkline } from './bookTelegram'

const WEEKDAYS = ['Chủ nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy']

/** "03/12" from "2026-12-03". */
const dm = (key: string) => `${key.slice(8, 10)}/${key.slice(5, 7)}`

export function weekHtml(w: BookWeek, goal: BookGoal, streak: number): string {
  const num = (n: number) => n.toLocaleString('vi-VN')
  const change =
    w.prevWords > 0
      ? (() => {
          const pct = Math.round(((w.words - w.prevWords) / w.prevWords) * 100)
          return `${pct >= 0 ? '+' : ''}${pct}% số từ so với tuần trước`
        })()
      : w.words > 0
        ? 'tuần trước bạn chưa đọc chương nào'
        : ''
  const closing =
    w.words === 0
      ? 'Tuần này bạn chưa đọc xong chương nào. Bắt đầu lại với một chương ngắn nhé!'
      : w.goalDays >= 5
        ? 'Một tuần đọc rất đều đặn. Tuyệt vời! 🎉'
        : 'Mỗi ngày một chút là đủ: thử đạt mục tiêu thêm một ngày ở tuần sau nhé.'
  return [
    `📚 <b>Tuần đọc sách</b> (${dm(w.from)} – ${dm(w.to)})`,
    `• Đã đọc: <b>${num(w.chapters)}</b> chương · <b>${num(w.words)}</b> từ · ${num(w.minutes)} phút`,
    `• Ngày có đọc: ${w.daysRead}/7 · đạt mục tiêu (${escapeHtml(goalLabel(goal))}/ngày): <b>${w.goalDays}/7</b>`,
    ...(change ? [`• ${change}`] : []),
    ...(w.bestDay
      ? [
          `• Ngày đọc nhiều nhất: ${WEEKDAYS[parseDateKey(w.bestDay.date).getDay()]} ${dm(w.bestDay.date)} (${num(w.bestDay.words)} từ)`,
        ]
      : []),
    ...(streak ? [`• Chuỗi ngày đọc: 🔥 ${streak} ngày`] : []),
    '',
    `7 ngày: <code>${sparkline(w.days.map((d) => d.words))}</code>`,
    closing,
  ].join('\n')
}

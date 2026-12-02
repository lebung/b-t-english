// Java OCP practice from the phone: /ocp [area] sends one certification question with A/B/C/D buttons; a press
// checks it like in the app (recorded, programming XP for a first right answer) and shows the explanation with a
// "next question" button. Questions with several answers ("choose 2") stay in the app, where checkboxes exist.
import type { Kernel } from '../../../main/kernel'
import { escapeHtml } from '../../../main/kernel/telegram/format'
import type { TelegramReply } from '../../../main/kernel/telegram/port'
import { CERT_AREAS, type CertAreaId, type CertQuestionView } from '../shared/cert'
import type { CertService } from './cert'

const letter = (i: number) => String.fromCharCode(65 + i)

/** "/ocp streams", "/ocp luong", "/ocp 7" → an area; anything else → all areas. */
export function parseArea(args: string): CertAreaId | null {
  const a = args.trim().toLowerCase()
  if (!a) return null
  const n = Number(a)
  if (Number.isInteger(n) && n >= 1 && n <= CERT_AREAS.length) return CERT_AREAS[n - 1]!.id
  const fold = (s: string) =>
    s
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd')
      .toLowerCase()
  const hit = CERT_AREAS.find(
    (x) => x.id === a || x.id.startsWith(a) || fold(x.title).includes(fold(a)) || x.titleEn.toLowerCase().includes(a),
  )
  return hit?.id ?? null
}

export function questionHtml(q: CertQuestionView): string {
  const area = CERT_AREAS.find((a) => a.id === q.area)
  return [
    `<b>☕ Java OCP</b> · ${escapeHtml(area?.title ?? q.area)} · ${'★'.repeat(q.difficulty)}`,
    `<i>${escapeHtml(q.objective)}</i>`,
    '',
    escapeHtml(q.question),
    q.code ? `<pre>${escapeHtml(q.code)}</pre>` : '',
    ...q.options.map((o, i) => `<b>${letter(i)}.</b> ${escapeHtml(o)}`),
  ]
    .filter((l, i, all) => l !== '' || all[i - 1] !== '')
    .join('\n')
}

export function registerCertTelegram(kernel: Kernel, cert: CertService): void {
  const tg = kernel.telegram

  /** The next practice question with a single answer (never answered first, then missed ones). */
  const nextReply = (area: CertAreaId | null, edit = false): TelegramReply => {
    const q = cert.practice(area, 50).find((x) => x.choose === 1)
    if (!q) return { text: 'Chưa có câu hỏi cho chủ đề này.', edit }
    return {
      html: questionHtml(q),
      buttons: [q.options.map((_, i) => ({ text: letter(i), data: `ocp:a:${q.id}:${i}:${area ?? 'all'}` }))],
      edit,
    }
  }

  tg.registerCommand({
    name: 'ocp',
    description: {
      en: 'Java OCP (1Z0-830) practice question: /ocp [topic]',
      vi: 'Câu luyện thi chứng chỉ Java OCP: /ocp [chủ đề]',
    },
    run: async (ctx) => nextReply(parseArea(ctx.args)),
  })

  tg.registerCallback('ocp', async (data) => {
    const [, action, ...rest] = data.split(':')
    try {
      if (action === 'n') return nextReply(rest[0] === 'all' ? null : parseArea(rest[0] ?? ''))
      if (action === 'a') {
        const [id = '', pick = '', area = 'all'] = rest
        const view = cert.view(id)
        const res = cert.check(id, [Number(pick)])
        const head = view ? `${questionHtml(view)}\n\n` : ''
        const verdict = res.correct
          ? `✅ <b>Chính xác!</b>${res.xp ? ` +${res.xp} XP lập trình` : ''}`
          : `❌ <b>Chưa đúng.</b> Bạn chọn ${letter(Number(pick))}, đáp án là <b>${res.answers.map(letter).join(', ')}</b>.`
        return {
          html: `${head}${verdict}\n\n${escapeHtml(res.explanation)}`,
          buttons: [[{ text: 'Câu tiếp ➡️', data: `ocp:n:${area}` }]],
          edit: true,
          toast: res.correct ? 'Chính xác!' : 'Chưa đúng',
        }
      }
      return { text: 'Lệnh không hợp lệ.' }
    } catch (err) {
      return { text: err instanceof Error ? err.message : 'Đã xảy ra lỗi.' }
    }
  })
}

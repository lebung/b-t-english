// The book notebook as Markdown, to keep or print outside the app (pure: shared by the renderer and the tests).
import type { BookNotebook } from '../contract'

const quote = (t: string) =>
  t
    .trim()
    .split(/\r?\n/)
    .map((l) => `> ${l}`)
    .join('\n')

/** Notes grouped by chapter, then the saved words as a table. Vietnamese labels, like the rest of the app. */
export function notebookMarkdown(nb: BookNotebook, today: string): string {
  const out: string[] = [`# ${nb.book.title}`]
  if (nb.book.author) out.push(`_${nb.book.author}_`)
  out.push('', `Sổ tay đọc sách – xuất ngày ${today}`, '')
  if (nb.notes.length) {
    out.push(`## Ghi chú và đoạn tô sáng (${nb.notes.length})`)
    let chapter = -1
    for (const n of nb.notes) {
      if (n.idx !== chapter) {
        chapter = n.idx
        out.push('', `### Chương ${n.idx + 1}: ${n.chapterTitle}`)
      }
      out.push('', quote(n.text))
      if (n.note.trim()) out.push('', `**Ghi chú:** ${n.note.trim()}`)
    }
    out.push('')
  }
  if (nb.words.length) {
    const cell = (t: string) => t.replace(/\|/g, '\\|').replace(/\s+/g, ' ').trim()
    out.push(
      `## Từ đã lưu (${nb.words.length})`,
      '',
      '| Từ | Phiên âm | Nghĩa | Chương | Ví dụ |',
      '| --- | --- | --- | --- | --- |',
    )
    for (const w of nb.words)
      out.push(`| ${cell(w.word)} | ${cell(w.ipa)} | ${cell(w.meaningVi)} | ${w.idx + 1} | ${cell(w.example)} |`)
    out.push('')
  }
  if (!nb.notes.length && !nb.words.length) out.push('_Chưa có ghi chú hay từ nào._', '')
  return out.join('\n')
}

/** A file name from a book title: letters, digits and dashes only. */
export function notebookFileName(title: string): string {
  const base = title
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/gi, 'd')
    .replace(/[^a-z0-9]+/gi, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase()
    .slice(0, 60)
  return `so-tay-${base || 'sach'}.md`
}

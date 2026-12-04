// Phân tích Markdown nhỏ (tiêu đề, danh sách, bảng, trích dẫn, khối mã) thành các khối; dùng chung desktop và app điện thoại

export type MdBlock =
  | { t: 'h'; level: number; text: string }
  | { t: 'p'; text: string }
  | { t: 'code'; lang: string; code: string }
  | { t: 'note'; kind: string; body: string }
  | { t: 'list'; ordered: boolean; items: { text: string; children: MdBlock[] }[] }
  | { t: 'quote'; body: string }
  | { t: 'table'; head: string[]; rows: string[][] }

const FENCE = /^(\s*)(`{3,}|~{3,})\s*([\w/+-]*)\s*$/

// Phân tích Markdown thành các khối và bảng liên kết tham chiếu
export function parseMarkdown(src: string): { blocks: MdBlock[]; refs: Map<string, string> } {
  const refs = new Map<string, string>()
  const lines = src
    .replace(/\r\n/g, '\n')
    .split('\n')
    .filter((l) => {
      const m = /^\s*\[([^\]]+)\]:\s*(\S+)/.exec(l)
      if (m) refs.set((m[1] ?? '').toLowerCase(), m[2] ?? '')
      return !m
    })
  return { blocks: blocksOf(lines), refs }
}

// Chia các dòng thành khối: tiêu đề, danh sách, bảng, trích dẫn, mã
function blocksOf(lines: string[]): MdBlock[] {
  const out: MdBlock[] = []
  let i = 0
  while (i < lines.length) {
    const line = lines[i] ?? ''
    if (!line.trim()) {
      i++
      continue
    }
    const fence = FENCE.exec(line)
    if (fence) {
      const marker = fence[2] ?? '```'
      const lang = fence[3] ?? ''
      const body: string[] = []
      i++
      while (i < lines.length && !(lines[i] ?? '').trim().startsWith(marker.slice(0, 3))) body.push(lines[i++] ?? '')
      i++
      if (lang.startsWith('exercism/')) out.push({ t: 'note', kind: lang.slice(9), body: body.join('\n') })
      else out.push({ t: 'code', lang, code: body.join('\n').replace(/^\n+|\n+$/g, '') })
      continue
    }
    const h = /^(#{1,6})\s+(.*)$/.exec(line)
    if (h) {
      out.push({ t: 'h', level: (h[1] ?? '#').length, text: h[2] ?? '' })
      i++
      continue
    }
    if (/^\s*\|.*\|\s*$/.test(line) && /^\s*\|?\s*:?-{2,}/.test(lines[i + 1] ?? '')) {
      const cells = (l: string) =>
        l
          .trim()
          .replace(/^\||\|$/g, '')
          .split('|')
          .map((c) => c.trim())
      const head = cells(line)
      i += 2
      const rows: string[][] = []
      while (i < lines.length && /^\s*\|/.test(lines[i] ?? '')) rows.push(cells(lines[i++] ?? ''))
      out.push({ t: 'table', head, rows })
      continue
    }
    if (/^\s*>/.test(line)) {
      const body: string[] = []
      while (i < lines.length && /^\s*>/.test(lines[i] ?? '')) body.push((lines[i++] ?? '').replace(/^\s*>\s?/, ''))
      out.push({ t: 'quote', body: body.join('\n') })
      continue
    }
    const li = /^(\s*)([-*+]|\d+\.)\s+(.*)$/.exec(line)
    if (li) {
      const base = (li[1] ?? '').length
      const ordered = /\d/.test(li[2] ?? '')
      const items: { text: string; children: MdBlock[] }[] = []
      while (i < lines.length) {
        const cur = lines[i] ?? ''
        const m = /^(\s*)([-*+]|\d+\.)\s+(.*)$/.exec(cur)
        if (m && (m[1] ?? '').length === base) {
          items.push({ text: m[3] ?? '', children: [] })
          i++
          continue
        }
        // Dòng thụt lề (danh sách con, đoạn nối tiếp, mã) thuộc về mục cuối
        if (cur.trim() && /^\s+/.test(cur) && (/^\s*/.exec(cur)?.[0].length ?? 0) > base) {
          const sub: string[] = []
          while (i < lines.length) {
            const s = lines[i] ?? ''
            if (s.trim() && (/^\s*/.exec(s)?.[0].length ?? 0) <= base) break
            if (!s.trim() && !(lines[i + 1] ?? '').startsWith(' '.repeat(base + 1))) break
            sub.push(s.slice(Math.min(base + 2, /^\s*/.exec(s)?.[0].length ?? 0)))
            i++
          }
          const last = items[items.length - 1]
          if (last) last.children.push(...blocksOf(sub))
          continue
        }
        break
      }
      out.push({ t: 'list', ordered, items })
      continue
    }
    const para: string[] = []
    while (
      i < lines.length &&
      (lines[i] ?? '').trim() &&
      !FENCE.test(lines[i] ?? '') &&
      !/^#{1,6}\s/.test(lines[i] ?? '') &&
      !/^(\s*)([-*+]|\d+\.)\s+/.test(lines[i] ?? '') &&
      !/^\s*>/.test(lines[i] ?? '')
    )
      para.push((lines[i++] ?? '').trim())
    out.push({ t: 'p', text: para.join(' ') })
  }
  return out
}

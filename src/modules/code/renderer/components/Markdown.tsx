// Trình render Markdown nhỏ cho bài học của track (tiêu đề, danh sách, bảng, khối mã Java)
import { ExternalLink, Info } from 'lucide-react'
import { Fragment, type ReactNode } from 'react'
import { api } from '@/lib/api'
import { CodeBlock } from './JavaCode'

type Block =
  | { t: 'h'; level: number; text: string }
  | { t: 'p'; text: string }
  | { t: 'code'; lang: string; code: string }
  | { t: 'note'; kind: string; body: string }
  | { t: 'list'; ordered: boolean; items: { text: string; children: Block[] }[] }
  | { t: 'quote'; body: string }
  | { t: 'table'; head: string[]; rows: string[][] }

const FENCE = /^(\s*)(`{3,}|~{3,})\s*([\w/+-]*)\s*$/

// Phân tích Markdown thành các khối và bảng liên kết tham chiếu
export function parseMarkdown(src: string): { blocks: Block[]; refs: Map<string, string> } {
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
function blocksOf(lines: string[]): Block[] {
  const out: Block[] = []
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
      const items: { text: string; children: Block[] }[] = []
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

// Mở liên kết ngoài bằng trình duyệt hệ thống
function openLink(url: string) {
  if (/^https?:\/\//.test(url)) void api('app:openExternal', { url }).catch(() => undefined)
}

// Văn bản nội dòng: nhấn mạnh, mã, liên kết
function Inline({ text, refs }: { text: string; refs: Map<string, string> }): ReactNode {
  const parts: ReactNode[] = []
  const re =
    /(`+)([\s\S]+?)\1|\*\*([^*]+)\*\*|__([^_]+)__|\*([^*\s][^*]*)\*|_([^_\s][^_]*)_|\[([^\]]+)\](?:\(([^)\s]+)[^)]*\)|\[([^\]]*)\])?/g
  let last = 0
  let k = 0
  for (let m = re.exec(text); m; m = re.exec(text)) {
    if (m.index > last) parts.push(text.slice(last, m.index))
    const key = k++
    if (m[2] !== undefined)
      parts.push(
        <code key={key} className="rounded bg-surface-3 px-1 py-px font-code text-[0.88em]">
          {m[2].trim()}
        </code>,
      )
    else if (m[3] ?? m[4]) parts.push(<strong key={key}>{m[3] ?? m[4]}</strong>)
    else if (m[5] ?? m[6]) parts.push(<em key={key}>{m[5] ?? m[6]}</em>)
    else if (m[7] !== undefined) {
      const url = m[8] ?? refs.get((m[9] || m[7]).toLowerCase())
      parts.push(
        url ? (
          <button
            key={key}
            type="button"
            onClick={() => openLink(url)}
            className="inline-flex items-baseline gap-0.5 text-accent underline-offset-2 hover:underline"
            title={url}
          >
            <Inline text={m[7]} refs={refs} />
            <ExternalLink className="size-3 self-center" />
          </button>
        ) : (
          <Fragment key={key}>[{m[7]}]</Fragment>
        ),
      )
    }
    last = m.index + m[0].length
  }
  if (last < text.length) parts.push(text.slice(last))
  return <>{parts}</>
}

// Vẽ các khối Markdown
function Blocks({ blocks, refs }: { blocks: Block[]; refs: Map<string, string> }) {
  return (
    <>
      {blocks.map((b, i) => {
        switch (b.t) {
          case 'h': {
            const cls =
              b.level <= 1
                ? 'font-display text-2xl font-semibold'
                : b.level === 2
                  ? 'mt-6 font-display text-lg font-semibold'
                  : 'mt-4 font-semibold'
            return (
              <div key={i} className={cls} role="heading" aria-level={Math.min(6, b.level + 1)}>
                <Inline text={b.text} refs={refs} />
              </div>
            )
          }
          case 'p':
            return (
              <p key={i} className="leading-relaxed">
                <Inline text={b.text} refs={refs} />
              </p>
            )
          case 'code':
            return <CodeBlock key={i} code={b.code} />
          case 'note':
            return (
              <div key={i} className="flex gap-3 rounded-xl border border-info/30 bg-info/10 p-4 text-sm">
                <Info className="mt-0.5 size-4 shrink-0 text-info" />
                <div className="min-w-0 space-y-2">
                  <Markdown text={b.body} />
                </div>
              </div>
            )
          case 'quote':
            return (
              <blockquote key={i} className="border-l-4 border-line-strong pl-4 text-muted">
                <Markdown text={b.body} />
              </blockquote>
            )
          case 'table':
            return (
              <div key={i} className="overflow-x-auto">
                <table className="w-full border-collapse text-sm">
                  <thead>
                    <tr>
                      {b.head.map((c, j) => (
                        <th key={j} className="border-b border-line px-3 py-1.5 text-left font-semibold">
                          <Inline text={c} refs={refs} />
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {b.rows.map((r, j) => (
                      <tr key={j}>
                        {r.map((c, n) => (
                          <td key={n} className="border-b border-line px-3 py-1.5">
                            <Inline text={c} refs={refs} />
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )
          case 'list': {
            const Tag = b.ordered ? 'ol' : 'ul'
            return (
              <Tag key={i} className={b.ordered ? 'list-decimal space-y-1 pl-6' : 'list-disc space-y-1 pl-6'}>
                {b.items.map((it, j) => (
                  <li key={j} className="leading-relaxed">
                    <Inline text={it.text} refs={refs} />
                    {it.children.length > 0 && (
                      <div className="mt-1 space-y-2">
                        <Blocks blocks={it.children} refs={refs} />
                      </div>
                    )}
                  </li>
                ))}
              </Tag>
            )
          }
        }
      })}
    </>
  )
}

// Hiển thị văn bản Markdown
export function Markdown({ text, className }: { text: string; className?: string }) {
  const { blocks, refs } = parseMarkdown(text)
  return (
    <div className={className ?? 'space-y-3'}>
      <Blocks blocks={blocks} refs={refs} />
    </div>
  )
}

// Tách hướng dẫn thành phần mở đầu và từng task "## n. tiêu đề"
export function splitTasks(md: string): { intro: string; tasks: Map<number, string> } {
  const tasks = new Map<number, string>()
  const parts = md.split(/^(?=## \d+\.)/m)
  const intro = /^## \d+\./.test(parts[0] ?? '') ? '' : (parts.shift() ?? '')
  for (const p of parts) {
    const m = /^## (\d+)\.[^\n]*\n?([\s\S]*)$/.exec(p)
    if (m) tasks.set(Number(m[1]), (m[2] ?? '').trim())
  }
  return { intro: intro.replace(/^# [^\n]*\n/, '').trim(), tasks }
}

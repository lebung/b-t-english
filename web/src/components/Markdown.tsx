// Hiển thị Markdown nhỏ (bài học ISTQB, bài học Java) bằng bộ phân tích dùng chung với desktop
import { Info } from 'lucide-react'
import { Fragment, type ReactNode } from 'react'
import { parseMarkdown, type MdBlock } from '@shared/markdown'

// Thụt treo theo lề của chính dòng: phần nối của dòng dài nằm sâu hơn dòng đó 4 ký tự,
// không lùi về sát lề trái (đọc sai khối lồng nhau, vd labeled break)
function hang(line: string) {
  const n = (/^[ \t]*/.exec(line)?.[0] ?? '').replace(/\t/g, '    ').length + 4
  return { paddingLeft: `${n}ch`, textIndent: `-${n}ch` }
}

// Khối mã: chữ đơn cách; dòng dài xuống dòng (phần nối thụt sâu hơn dòng của nó) để màn hẹp không che mất cuối dòng
export function CodeBlock({ code, className }: { code: string; className?: string }) {
  const lines = code.replace(/\r\n/g, '\n').replace(/\n+$/, '').split('\n')
  return (
    <pre
      className={
        'rounded-card border border-line bg-bg px-3 py-2.5 font-code text-footnote leading-relaxed ' + (className ?? '')
      }
    >
      <code className="block">
        {lines.map((l, i) => (
          <span key={i} className="block whitespace-pre-wrap [overflow-wrap:anywhere]" style={hang(l)}>
            {l || ' '}
          </span>
        ))}
      </code>
    </pre>
  )
}

// Định dạng trong dòng: mã, đậm, nghiêng, liên kết
export function Inline({ text, refs }: { text: string; refs?: Map<string, string> }): ReactNode {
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
        <code key={key} className="rounded-control bg-surface-3 px-1 py-px font-code text-[0.88em]">
          {m[2].trim()}
        </code>,
      )
    else if (m[3] ?? m[4]) parts.push(<strong key={key}>{m[3] ?? m[4]}</strong>)
    else if (m[5] ?? m[6]) parts.push(<em key={key}>{m[5] ?? m[6]}</em>)
    else if (m[7] !== undefined) {
      const url = m[8] ?? refs?.get((m[9] || m[7]).toLowerCase())
      parts.push(
        url && /^https?:\/\//.test(url) ? (
          <a key={key} href={url} target="_blank" rel="noreferrer" className="text-accent underline underline-offset-2">
            <Inline text={m[7]} refs={refs} />
          </a>
        ) : (
          <Fragment key={key}>{m[7]}</Fragment>
        ),
      )
    }
    last = m.index + m[0].length
  }
  if (last < text.length) parts.push(text.slice(last))
  return <>{parts}</>
}

function Blocks({ blocks, refs }: { blocks: MdBlock[]; refs: Map<string, string> }) {
  return (
    <>
      {blocks.map((b, i) => {
        switch (b.t) {
          case 'h':
            return (
              <div
                key={i}
                role="heading"
                aria-level={Math.min(6, b.level + 1)}
                className={b.level <= 2 ? 'mt-5 font-display text-lg font-semibold' : 'mt-4 text-base font-semibold'}
              >
                <Inline text={b.text} refs={refs} />
              </div>
            )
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
              <div key={i} className="flex gap-2.5 rounded-card border border-info/30 bg-info/10 p-3 text-sm">
                <Info className="mt-0.5 size-4 shrink-0 text-info" />
                <Markdown text={b.body} className="min-w-0 space-y-2" />
              </div>
            )
          case 'quote':
            return (
              <blockquote key={i} className="border-l-4 border-line-strong pl-3 text-muted">
                <Markdown text={b.body} />
              </blockquote>
            )
          case 'table':
            return (
              <div key={i} className="-mx-1 overflow-x-auto px-1">
                <table className="w-full min-w-max border-collapse text-sm">
                  <thead>
                    <tr>
                      {b.head.map((c, j) => (
                        <th key={j} className="border-b border-line-strong px-2 py-1.5 text-left font-semibold">
                          <Inline text={c} refs={refs} />
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {b.rows.map((r, j) => (
                      <tr key={j}>
                        {r.map((c, n) => (
                          <td key={n} className="border-b border-line px-2 py-1.5 align-top">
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
              <Tag key={i} className={b.ordered ? 'list-decimal space-y-1 pl-5' : 'list-disc space-y-1 pl-5'}>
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

// Văn bản Markdown thành các khối có khoảng cách
export function Markdown({ text, className }: { text: string; className?: string }) {
  const { blocks, refs } = parseMarkdown(text)
  return (
    <div className={className ?? 'space-y-3'}>
      <Blocks blocks={blocks} refs={refs} />
    </div>
  )
}

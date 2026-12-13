// Trình render Markdown nhỏ cho bài học của track (tiêu đề, danh sách, bảng, khối mã Java).
// Chữ đơn cách chỉ dành cho code (PLAN 5.4): tiêu đề trong bài dùng chữ thường; chữ đậm/nghiêng chứa mã vẫn
// hiện mã thành chip, không lộ dấu backtick (d-code-07). Đoạn "**Bẫy thường gặp …**" ngay trước một danh sách
// thành khung cảnh báo riêng (d-code-06).
import { ExternalLink, Info, TriangleAlert } from 'lucide-react'
import { Fragment, type ReactNode } from 'react'
import { Callout, cx } from '@/components/ui'
import { api } from '@/lib/api'
import { parseMarkdown } from '@shared/markdown'
import { groupCallouts, headingTitle, type MdDisplayBlock } from '../mdBlocks'
import { CodeBlock } from './JavaCode'

type Block = MdDisplayBlock

/** Tùy chọn khi dựng bài đọc dài. */
interface BlockOpts {
  /** Cấp tiêu đề Markdown thành mục của ReadingLayout (data-reading-section); thường 2 (##) */
  tocLevel?: number
  /** Class thêm cho khối chữ chạy (đoạn, danh sách, tiêu đề, trích dẫn, khung cảnh báo), ví dụ max-w-reading;
   *  khối mã và bảng không nhận class này nên được rộng hơn */
  prose?: string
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
        <code
          key={key}
          className="rounded-control box-decoration-clone bg-surface-3 px-1 py-px font-code text-[0.88em]"
        >
          {m[2].trim()}
        </code>,
      )
    // Chữ đậm/nghiêng có thể chứa mã hay liên kết: phân tích tiếp bên trong
    else if (m[3] ?? m[4])
      parts.push(
        <strong key={key}>
          <Inline text={(m[3] ?? m[4])!} refs={refs} />
        </strong>,
      )
    else if (m[5] ?? m[6])
      parts.push(
        <em key={key}>
          <Inline text={(m[5] ?? m[6])!} refs={refs} />
        </em>,
      )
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
function Blocks({ blocks, refs, opts }: { blocks: Block[]; refs: Map<string, string>; opts?: BlockOpts }) {
  return (
    <>
      {blocks.map((b, i) => {
        switch (b.t) {
          case 'h': {
            // Chữ thường, không dùng font tiêu đề của chế độ (Lập trình là chữ đơn cách) – d-code-09
            const cls =
              b.level <= 1
                ? 'text-title font-semibold text-balance'
                : b.level === 2
                  ? 'mt-6 text-subtitle font-semibold text-balance'
                  : 'mt-4 font-semibold'
            const section = opts?.tocLevel === b.level
            return (
              <div
                key={i}
                className={cx(cls, opts?.prose)}
                role="heading"
                aria-level={Math.min(6, b.level + 1)}
                data-reading-section={section ? '' : undefined}
                data-reading-title={section ? headingTitle(b.text) : undefined}
              >
                <Inline text={b.text} refs={refs} />
              </div>
            )
          }
          case 'callout':
            return (
              <Callout
                key={i}
                tone="warning"
                icon={TriangleAlert}
                title={b.title}
                className={opts?.prose}
                testId="md-callout-trap"
              >
                <ul className="list-disc space-y-1 pl-5">
                  {b.list.items.map((it, j) => (
                    <li key={j}>
                      <Inline text={it.text} refs={refs} />
                    </li>
                  ))}
                </ul>
              </Callout>
            )
          case 'p':
            return (
              <p key={i} className={cx('leading-relaxed', opts?.prose)}>
                <Inline text={b.text} refs={refs} />
              </p>
            )
          case 'code':
            return <CodeBlock key={i} code={b.code} />
          case 'note':
            return (
              <div key={i} className="flex gap-3 rounded-card border border-info/30 bg-info/10 p-4 text-body">
                <Info className="mt-0.5 size-4 shrink-0 text-info" />
                <div className="min-w-0 space-y-2">
                  <Markdown text={b.body} />
                </div>
              </div>
            )
          case 'quote':
            return (
              <blockquote key={i} className={cx('border-l-4 border-line-strong pl-4 text-muted', opts?.prose)}>
                <Markdown text={b.body} />
              </blockquote>
            )
          case 'table':
            return (
              <div key={i} className="overflow-x-auto">
                <table className="w-full border-collapse text-body">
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
              <Tag
                key={i}
                className={cx(b.ordered ? 'list-decimal space-y-1 pl-6' : 'list-disc space-y-1 pl-6', opts?.prose)}
              >
                {b.items.map((it, j) => (
                  <li key={j} className="leading-relaxed">
                    <Inline text={it.text} refs={refs} />
                    {it.children.length > 0 && (
                      <div className="mt-1 space-y-2">
                        <Blocks blocks={groupCallouts(it.children)} refs={refs} />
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
export function Markdown({
  text,
  className,
  tocLevel,
  prose,
  dropTitle,
}: {
  text: string
  className?: string
  /** Tiêu đề cấp này thành mục của ReadingLayout */
  tocLevel?: number
  /** Class cho khối chữ chạy (xem BlockOpts.prose) */
  prose?: string
  /** Bỏ tiêu đề "# …" đứng đầu bài (trang đã có tiêu đề) */
  dropTitle?: boolean
}) {
  const { blocks, refs } = parseMarkdown(text)
  const first = blocks[0]
  const shown = dropTitle && first?.t === 'h' && first.level === 1 ? blocks.slice(1) : blocks
  return (
    <div className={className ?? 'space-y-3'}>
      <Blocks blocks={groupCallouts(shown)} refs={refs} opts={{ tocLevel, prose }} />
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

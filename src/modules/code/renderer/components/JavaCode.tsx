// Hiển thị mã Java: bộ tô màu nhỏ và khối mã chỉ đọc
import type { ReactNode } from 'react'
import { cx } from '@/components/ui'

const KEYWORDS = new Set(
  (
    'abstract assert boolean break byte case catch char class const continue default do double else enum extends final ' +
    'finally float for goto if implements import instanceof int interface long native new package private protected ' +
    'public return short static strictfp super switch synchronized this throw throws transient try void volatile ' +
    'while var record yield sealed permits true false null'
  ).split(' '),
)
const TYPES = new Set(['String', 'System', 'Scanner', 'Math', 'Integer', 'Double', 'Character', 'Boolean', 'Object'])

type Token = { t: 'kw' | 'type' | 'str' | 'num' | 'com' | 'txt'; v: string }

// Tách mã Java thành token màu theo từng dòng
export function tokenize(src: string): Token[] {
  const out: Token[] = []
  const re =
    /(\/\/[^\n]*|\/\*[\s\S]*?\*\/)|("(?:\\.|[^"\\\n])*"?|'(?:\\.|[^'\\\n])*'?)|(\b\d+(?:\.\d+)?[dDfFlL]?\b)|([A-Za-z_$][\w$]*)|([\s\S])/g
  for (let m = re.exec(src); m; m = re.exec(src)) {
    if (m[1]) out.push({ t: 'com', v: m[1] })
    else if (m[2]) out.push({ t: 'str', v: m[2] })
    else if (m[3]) out.push({ t: 'num', v: m[3] })
    else if (m[4]) out.push({ t: KEYWORDS.has(m[4]) ? 'kw' : TYPES.has(m[4]) ? 'type' : 'txt', v: m[4] })
    else {
      const last = out[out.length - 1]
      if (last?.t === 'txt') last.v += m[5] ?? ''
      else out.push({ t: 'txt', v: m[5] ?? '' })
    }
  }
  return out
}

const TONE: Record<Token['t'], string> = {
  kw: 'text-[#8b2fc9] dark:text-[#d19bff]',
  type: 'text-[#0e7490] dark:text-[#5ccfe6]',
  str: 'text-[#15803d] dark:text-[#98c379]',
  num: 'text-[#b45309] dark:text-[#f0a35e]',
  com: 'italic text-faint',
  txt: '',
}

// Khối mã Java tô màu, chỉ đọc
export function Highlighted({ code }: { code: string }) {
  return (
    <>
      {tokenize(code).map((tk, i) =>
        tk.t === 'txt' ? (
          tk.v
        ) : (
          <span key={i} className={TONE[tk.t]}>
            {tk.v}
          </span>
        ),
      )}
    </>
  )
}

// Thụt treo theo lề của chính dòng: phần nối của dòng dài nằm sâu hơn dòng đó 4 ký tự,
// không lùi về sát lề trái (đọc sai khối lồng nhau, vd labeled break)
function hang(line: string) {
  const n = (/^[ \t]*/.exec(line)?.[0] ?? '').replace(/\t/g, '    ').length + 4
  return { paddingLeft: `${n}ch`, textIndent: `-${n}ch` }
}

const BOX = 'rounded-card border border-line bg-surface-2/70 font-code text-footnote leading-6'

// Chương trình chỉ đọc có số dòng; marks tô sáng các dòng (vd lỗi biên dịch)
export function CodeBlock({
  code,
  marks = [],
  className,
  footer,
}: {
  code: string
  marks?: number[]
  className?: string
  footer?: ReactNode
}) {
  const lines = code.replace(/\n$/, '').split('\n')
  return (
    <div className={cx(BOX, 'overflow-hidden', className)}>
      <pre className="py-3" data-testid="code-block">
        {lines.map((l, i) => (
          <div key={i} className={cx('flex pr-4', marks.includes(i + 1) && 'bg-danger/10')}>
            <span className="w-10 shrink-0 pr-3 text-right text-faint select-none">{i + 1}</span>
            {/* Dòng dài xuống dòng (không cuộn ngang, không che phần cuối), phần nối thụt sâu hơn dòng của nó */}
            <code className="min-w-0 flex-1 whitespace-pre-wrap [overflow-wrap:anywhere]" style={hang(l)}>
              {l ? <Highlighted code={l} /> : ' '}
            </code>
          </div>
        ))}
      </pre>
      {footer}
    </div>
  )
}

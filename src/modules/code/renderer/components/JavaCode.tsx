// Java source display and editing: a tiny highlighter, a read-only code block and a light editor (textarea over
// a highlighted layer; Tab indents, Enter keeps the indentation). No editor library: the lessons only need short
// programs, and this keeps the bundle small.
import { useLayoutEffect, useRef, type KeyboardEvent, type ReactNode } from 'react'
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

/** Splits Java source into coloured tokens (line by line safe: block comments are rare in lessons). */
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
  kw: 'text-[#c678dd] dark:text-[#d19bff]',
  type: 'text-[#0e7490] dark:text-[#5ccfe6]',
  str: 'text-[#15803d] dark:text-[#98c379]',
  num: 'text-[#b45309] dark:text-[#f0a35e]',
  com: 'italic text-faint',
  txt: '',
}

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

const BOX = 'rounded-xl border border-line bg-surface-2/70 font-code text-[13px] leading-6'

/** Read-only program with line numbers; `marks` highlights lines (e.g. the line of a compile error). */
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
      <pre className="overflow-x-auto py-3" data-testid="code-block">
        {lines.map((l, i) => (
          <div key={i} className={cx('flex pr-4', marks.includes(i + 1) && 'bg-danger/10')}>
            <span className="w-10 shrink-0 pr-3 text-right text-faint select-none">{i + 1}</span>
            <code className="whitespace-pre">{l ? <Highlighted code={l} /> : ' '}</code>
          </div>
        ))}
      </pre>
      {footer}
    </div>
  )
}

/** Editable program: a transparent textarea over the highlighted text, kept in sync on every change/scroll. */
export function CodeEditor({
  value,
  onChange,
  marks = [],
  minLines = 8,
  label,
  onRun,
}: {
  value: string
  onChange: (v: string) => void
  marks?: number[]
  minLines?: number
  label: string
  /** Ctrl+Enter */
  onRun?: () => void
}) {
  const ta = useRef<HTMLTextAreaElement>(null)
  const layer = useRef<HTMLPreElement>(null)
  const gutter = useRef<HTMLDivElement>(null)
  const pendingCaret = useRef<number | null>(null)
  const lines = Math.max(minLines, value.split('\n').length)

  useLayoutEffect(() => {
    if (pendingCaret.current !== null && ta.current) {
      ta.current.selectionStart = ta.current.selectionEnd = pendingCaret.current
      pendingCaret.current = null
    }
  })

  const syncScroll = () => {
    if (!ta.current) return
    if (layer.current) {
      layer.current.scrollTop = ta.current.scrollTop
      layer.current.scrollLeft = ta.current.scrollLeft
    }
    if (gutter.current) gutter.current.scrollTop = ta.current.scrollTop
  }

  const replace = (start: number, end: number, text: string, caret: number) => {
    onChange(value.slice(0, start) + text + value.slice(end))
    pendingCaret.current = caret
  }

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    const el = e.currentTarget
    const { selectionStart: s, selectionEnd: en } = el
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault()
      onRun?.()
      return
    }
    if (e.key === 'Tab' && !e.shiftKey && s === en) {
      e.preventDefault()
      replace(s, en, '    ', s + 4)
    } else if (e.key === 'Enter' && !e.shiftKey && !e.altKey) {
      e.preventDefault()
      const lineStart = value.lastIndexOf('\n', s - 1) + 1
      const indent = /^[ \t]*/.exec(value.slice(lineStart, s))?.[0] ?? ''
      const extra = value.slice(lineStart, s).trimEnd().endsWith('{') ? '    ' : ''
      const text = `\n${indent}${extra}`
      replace(s, en, text, s + text.length)
    } else if (e.key === '}' && s === en) {
      // Typing } on a line that only has indentation dedents it by one level.
      const lineStart = value.lastIndexOf('\n', s - 1) + 1
      const before = value.slice(lineStart, s)
      if (/^ {4,}$/.test(before)) {
        e.preventDefault()
        replace(lineStart, s, `${before.slice(4)}}`, lineStart + before.length - 3)
      }
    }
  }

  return (
    <div className={cx(BOX, 'relative flex overflow-hidden')} style={{ height: `${lines * 24 + 24}px` }}>
      <div
        ref={gutter}
        aria-hidden
        className="w-10 shrink-0 overflow-hidden py-3 pr-3 text-right text-faint select-none"
      >
        {Array.from({ length: lines }, (_, i) => (
          <div key={i} className={cx(marks.includes(i + 1) && 'rounded-l bg-danger/20 text-danger')}>
            {i + 1}
          </div>
        ))}
      </div>
      <div className="relative min-w-0 flex-1">
        <pre
          ref={layer}
          aria-hidden
          className="pointer-events-none absolute inset-0 overflow-hidden py-3 pr-4 whitespace-pre"
        >
          <Highlighted code={value.endsWith('\n') ? `${value} ` : value} />
        </pre>
        <textarea
          ref={ta}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={onKeyDown}
          onScroll={syncScroll}
          spellCheck={false}
          autoCapitalize="off"
          autoComplete="off"
          autoCorrect="off"
          aria-label={label}
          data-testid="code-editor"
          wrap="off"
          className="absolute inset-0 resize-none overflow-auto bg-transparent py-3 pr-4 whitespace-pre text-transparent caret-text outline-none selection:bg-accent/25"
        />
      </div>
    </div>
  )
}

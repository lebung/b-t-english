// Phần dùng chung của khóa Java trên điện thoại: tiến độ từ cache, khối mã có số dòng, bảng xếp dòng (Parsons)
import { HelpCircle, Undo2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { CODE_BOX } from '../../../components/Markdown'
import { Button, EdgeScroll, cx } from '../../../components/ui'
import { courseOverview, courseState } from '../../../lib/course/state'
import { shuffleLines } from '../../../lib/course/drill'
import { useApp } from '../../../store'

// Tiến độ khóa học (mọi máy) từ cache đồng bộ
export function useCourse() {
  const cache = useApp((s) => s.cache)
  return useMemo(() => {
    const state = courseState(cache)
    return { state, overview: courseOverview(state) }
  }, [cache])
}

// Khối mã Java có số dòng, cuộn ngang trên màn hẹp (số dòng đứng yên khi cuộn)
export function NumberedCode({
  code,
  title,
  mark,
  className,
}: {
  code: string
  title?: string
  /** Dòng tô sáng (đếm từ 1). */
  mark?: number
  className?: string
}) {
  const lines = code.replace(/\r\n/g, '\n').replace(/\n+$/, '').split('\n')
  const w = String(lines.length).length
  return (
    <div className={cx('overflow-hidden', CODE_BOX, className)}>
      {title && (
        <div className="border-b border-line bg-surface-3 px-3 py-1.5 font-code text-caption text-muted">{title}</div>
      )}
      <EdgeScroll endOnly>
        <pre className="min-w-max py-2 font-code text-footnote leading-relaxed">
          {lines.map((l, i) => (
            <div key={i} className={cx('flex', mark === i + 1 && 'bg-danger/10')}>
              <span
                aria-hidden
                className="sticky left-0 shrink-0 select-none bg-surface-2 pl-2 pr-3 text-right text-faint"
                style={{ minWidth: `${w + 2}ch` }}
              >
                {i + 1}
              </span>
              <code className="pr-3">{l || ' '}</code>
            </div>
          ))}
        </pre>
      </EdgeScroll>
    </div>
  )
}

// Thang độ khó 1–10 của bài luyện
export function DifficultyMeter({ value, className }: { value: number; className?: string }) {
  const tone = value <= 3 ? 'bg-success' : value <= 6 ? 'bg-warning' : 'bg-danger'
  return (
    <span className={cx('inline-flex items-center gap-1.5 text-caption text-muted', className)}>
      <span className="flex gap-px" aria-hidden>
        {Array.from({ length: 10 }, (_, i) => (
          <span key={i} className={cx('h-2 w-1 rounded-control', i < value ? tone : 'bg-surface-3')} />
        ))}
      </span>
      Độ khó {value}/10
    </span>
  )
}

// Bảng xếp dòng: bấm dòng theo thứ tự, bấm dòng đã xếp để trả lại
export function Parsons({
  signature,
  lines,
  onCheck,
  onSkip,
  skipLabel,
  checkLabel = 'Kiểm tra',
}: {
  signature: string
  lines: string[]
  onCheck: (given: string[]) => void
  onSkip?: () => void
  skipLabel?: string
  checkLabel?: string
}) {
  const pool0 = useMemo(() => shuffleLines(lines), [lines])
  const [placed, setPlaced] = useState<{ l: string; i: number }[]>([])
  const pool = pool0.filter((p) => !placed.some((x) => x.i === p.i))
  return (
    <div className="space-y-3">
      <NumberedCode code={`${signature} {\n    …\n}`} />
      <p className="text-body text-muted">
        Bấm các dòng theo đúng thứ tự để tạo thành thân phương thức. Bấm dòng đã xếp để trả lại.
      </p>
      <div className="min-h-24 space-y-1.5 rounded-card border border-dashed border-line-strong p-2">
        {placed.map((p) => (
          <button
            key={p.i}
            type="button"
            onClick={() => setPlaced((x) => x.filter((y) => y.i !== p.i))}
            className="block min-h-11 w-full whitespace-pre-wrap break-words rounded-control border border-accent/40 bg-accent/10 px-3 py-2 text-left font-code text-footnote [overflow-wrap:anywhere]"
          >
            {p.l}
          </button>
        ))}
        {!placed.length && <div className="p-3 text-center text-body text-faint">Câu trả lời của bạn</div>}
      </div>
      <div className="space-y-1.5">
        {pool.map((p) => (
          <button
            key={p.i}
            type="button"
            onClick={() => setPlaced((x) => [...x, p])}
            className="block min-h-11 w-full whitespace-pre-wrap break-words rounded-control border border-line bg-surface px-3 py-2 text-left font-code text-footnote [overflow-wrap:anywhere] active:bg-surface-2"
          >
            {p.l.trim()}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        <Button
          variant="primary"
          className="flex-1"
          disabled={pool.length > 0}
          onClick={() => onCheck(placed.map((p) => p.l))}
        >
          {checkLabel}
        </Button>
        <Button
          variant="ghost"
          icon={<Undo2 className="size-4" />}
          disabled={!placed.length}
          onClick={() => setPlaced([])}
        >
          Xếp lại
        </Button>
      </div>
      {onSkip && (
        <Button variant="ghost" className="w-full" icon={<HelpCircle className="size-4" />} onClick={onSkip}>
          {skipLabel ?? 'Bỏ qua'}
        </Button>
      )}
    </div>
  )
}

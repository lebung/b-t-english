import { answer } from '@shared/evidence'
import { evidenceRows } from '../../../lib/evidence'
// Luyện trên điện thoại cho một bài Java: xếp dòng và tìm dòng lỗi từ lời giải mẫu (thay cho chạy Java)
import { Bug, CheckCircle2, ListOrdered, RotateCcw, Trophy, XCircle } from 'lucide-react'
import { useMemo, useRef, useState } from 'react'
import type { TrackFile } from '@modules/code/shared/track'
import { CodeBlock } from '../../../components/Markdown'
import { Button, Card, Chip, Empty, ProgressBar, cx } from '../../../components/ui'
import {
  checkDrillOrder,
  drillActivityRows,
  drillFor,
  javaTarget,
  type BugItem,
  type DrillItem,
} from '../../../lib/course/drill'
import { useApp } from '../../../store'
import { NumberedCode, Parsons } from './parts'

// Câu tìm dòng lỗi: bấm vào dòng sai
function BugQuestion({ item, onDone }: { item: BugItem; onDone: (ok: boolean) => void }) {
  const [picked, setPicked] = useState<number | null>(null)
  const checked = picked !== null
  return (
    <div className="space-y-3">
      {item.whole ? (
        <div className="font-code text-caption text-muted">{item.signature}</div>
      ) : (
        <NumberedCode code={`${item.signature} {\n    …\n}`} />
      )}
      <p className="text-body text-muted">
        {item.whole ? 'File' : 'Thân phương thức'} dưới đây có <b>một dòng sai</b> (lỗi biên dịch hoặc lỗi logic so với
        lời giải mẫu). Bấm vào dòng đó.
      </p>
      <div className="space-y-1.5">
        {item.lines.map((l, i) => {
          const state = !checked ? null : i === item.bad ? 'bad' : i === picked ? 'wrong' : null
          return (
            <button
              key={i}
              type="button"
              disabled={checked}
              onClick={() => setPicked(i)}
              className={cx(
                'flex min-h-11 w-full items-start gap-2 rounded-control border px-2 py-2 text-left font-code text-footnote',
                state === 'bad'
                  ? 'border-success/60 bg-success/10'
                  : state === 'wrong'
                    ? 'border-danger/60 bg-danger/10'
                    : 'border-line bg-surface active:bg-surface-2',
              )}
            >
              <span className="w-5 shrink-0 select-none text-right text-faint">{i + 1}</span>
              <span className="min-w-0 flex-1 whitespace-pre-wrap [overflow-wrap:anywhere]">{l || ' '}</span>
            </button>
          )
        })}
      </div>
      {checked && (
        <div
          className={cx(
            'space-y-2 rounded-card border p-3.5 text-body',
            picked === item.bad ? 'border-success/40 bg-success/5' : 'border-danger/40 bg-danger/5',
          )}
        >
          <p className={cx('font-semibold', picked === item.bad ? 'text-success' : 'text-danger')}>
            {picked === item.bad ? 'Chính xác!' : `Chưa đúng – dòng sai là dòng ${item.bad + 1}`}
          </p>
          <div className="flex flex-wrap items-center gap-1.5">
            <Chip tone={item.type === 'compile' ? 'warning' : 'accent'}>
              {item.type === 'compile' ? 'Lỗi biên dịch' : 'Lỗi logic'}
            </Chip>
            <code className="font-code text-caption text-muted">{item.message}</code>
          </div>
          {item.vi && <p className="leading-relaxed">{item.vi}</p>}
          <div className="text-caption text-muted">Lời giải mẫu viết:</div>
          <CodeBlock code={item.fixed.trim()} />
          <Button variant="primary" className="w-full" onClick={() => onDone(picked === item.bad)}>
            Tiếp tục
          </Button>
        </div>
      )}
    </div>
  )
}

// Câu xếp dòng kèm phản hồi và lời giải mẫu
function OrderQuestion({
  item,
  onDone,
}: {
  item: Extract<DrillItem, { kind: 'order' }>
  onDone: (ok: boolean) => void
}) {
  const [ok, setOk] = useState<boolean | null>(null)
  if (ok === null)
    return (
      <Parsons
        signature={item.signature}
        lines={item.step.lines}
        onCheck={(given) => setOk(checkDrillOrder(item, given))}
        onSkip={() => setOk(false)}
        skipLabel="Xem đáp án"
      />
    )
  return (
    <div
      className={cx(
        'space-y-2 rounded-card border p-3.5 text-body',
        ok ? 'border-success/40 bg-success/5' : 'border-danger/40 bg-danger/5',
      )}
    >
      <p className={cx('font-semibold', ok ? 'text-success' : 'text-danger')}>
        {ok ? 'Chính xác!' : 'Chưa đúng – thứ tự đúng:'}
      </p>
      <NumberedCode code={[`${item.signature} {`, ...item.step.lines.map((l) => `    ${l}`), '}'].join('\n')} />
      <p className="text-muted">{item.step.explanation}</p>
      <Button variant="primary" className="w-full" onClick={() => onDone(ok)}>
        Tiếp tục
      </Button>
    </div>
  )
}

export function Drill({ slug, name, exemplar }: { slug: string; name: string; exemplar: TrackFile[] }) {
  const commit = useApp((s) => s.commit)
  const [items, setItems] = useState<DrillItem[] | null>(null)
  const [i, setI] = useState(0)
  const [correct, setCorrect] = useState(0)
  const started = useRef(Date.now())
  const run = useRef('')
  const available = useMemo(() => drillFor(exemplar, 8, () => 0.5).length, [exemplar])

  const start = () => {
    started.current = Date.now()
    run.current = crypto.randomUUID()
    setItems(drillFor(exemplar, 8))
    setI(0)
    setCorrect(0)
  }

  if (!available)
    return (
      <Empty icon={<ListOrdered className="size-8" />}>Bài này không có đoạn code phù hợp để luyện xếp dòng.</Empty>
    )

  if (!items)
    return (
      <div className="space-y-3">
        <Card className="space-y-2">
          <h3 className="font-semibold">Luyện trên điện thoại</h3>
          <p className="text-body text-muted">
            Điện thoại không chạy được Java, nên bạn luyện bằng chính lời giải mẫu của bài:
          </p>
          <ul className="space-y-1.5 text-body">
            <li className="flex gap-2">
              <ListOrdered className="mt-0.5 size-4 shrink-0 text-accent" /> Xếp lại các dòng bị xáo trộn của một phương
              thức.
            </li>
            <li className="flex gap-2">
              <Bug className="mt-0.5 size-4 shrink-0 text-accent" /> Tìm dòng sai (lỗi biên dịch hay lỗi logic) kèm giải
              thích tiếng Việt.
            </li>
          </ul>
          <p className="text-caption text-faint">
            Nên làm sau khi đã thử tự viết, vì câu hỏi để lộ lời giải. Ngày luyện tính vào chuỗi ngày học (không cộng
            XP).
          </p>
        </Card>
        <Button variant="primary" size="lg" className="w-full" onClick={start}>
          Bắt đầu luyện
        </Button>
      </div>
    )

  if (i >= items.length)
    return (
      <Card padding="lg" className="flex flex-col items-center gap-3 text-center">
        <Trophy className="size-10 text-accent" />
        <div className="font-display text-display font-semibold">
          {correct}/{items.length}
        </div>
        <p className="text-body text-muted">
          {correct === items.length ? 'Tuyệt vời! ' : ''}Hoàn thành bài để nhận XP: chạy test trên ứng dụng máy tính.
        </p>
        <Button variant="primary" className="w-full" icon={<RotateCcw className="size-4" />} onClick={start}>
          Luyện lượt mới
        </Button>
      </Card>
    )

  const item = items[i]!
  const done = (ok: boolean) => {
    const draft = answer(
      'java-drill',
      'java',
      'choose',
      slug + ':' + item.id,
      javaTarget(slug),
      Number(ok),
      'answer',
      'code',
    )
    const rows = evidenceRows(useApp.getState().cache, [draft], new Date(), run.current + ':' + i)
    const c = correct + (ok ? 1 : 0)
    setCorrect(c)
    if (i + 1 >= items.length)
      rows.push(...drillActivityRows(slug, name, c, items.length, (Date.now() - started.current) / 1000, new Date()))
    commit(rows)
    setI(i + 1)
  }
  return (
    <div key={`${item.id}-${i}`} className="space-y-3">
      <div className="flex items-center gap-2 text-body">
        <span className="font-semibold">
          {i + 1}/{items.length}
        </span>
        <ProgressBar value={i / items.length} className="flex-1" />
        <span className="inline-flex items-center gap-1 font-mono text-muted">
          <CheckCircle2 className="size-3.5" />
          {correct}
          <XCircle className="ml-1 size-3.5" />
          {i - correct}
        </span>
      </div>
      <div className="flex items-center gap-1.5 text-body font-semibold">
        {item.kind === 'order' ? (
          <>
            <ListOrdered className="size-4 text-accent" /> Xếp dòng
          </>
        ) : (
          <>
            <Bug className="size-4 text-accent" /> Tìm dòng sai
          </>
        )}
      </div>
      {item.kind === 'order' ? <OrderQuestion item={item} onDone={done} /> : <BugQuestion item={item} onDone={done} />}
    </div>
  )
}

// Làm bài ISTQB trên điện thoại: đồng hồ, đánh dấu, lưới câu, vuốt chuyển câu; luyện có thể xem đáp án ngay
import { ChevronLeft, ChevronRight, Flag, Grid3x3, Send, Timer } from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type TouchEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { isCorrect } from '@modules/istqb/shared/analysis'
import { QUESTION_LANGS, type QuestionLang } from '@modules/istqb/shared/lang'
import { Button, Card, Chip, Empty, ProgressBar, Segmented, Sheet, cx } from '../../components/ui'
import { answerItem, clock, submitAttempt, type LocalAttempt } from '../../lib/istqb'
import { useApp } from '../../store'
import {
  clearRun,
  Explanation,
  ItemMeta,
  loadRun,
  LocalizedQuestion,
  OptionButton,
  optionState,
  saveRun,
} from './parts'

type Run = LocalAttempt & { revealed?: number[] }

export default function IstqbExam() {
  const navigate = useNavigate()
  const userId = useApp((s) => s.userId)
  const commit = useApp((s) => s.commit)
  const [a, setA] = useState<Run | null>(() => loadRun(userId))
  const [index, setIndex] = useState(() => {
    const r = loadRun(userId)
    const i = r ? r.items.findIndex((it) => !it.given.length) : 0
    return i < 0 ? 0 : i
  })
  const [, setTick] = useState(0)
  const [grid, setGrid] = useState(false)
  const [confirm, setConfirm] = useState(false)
  // Thời gian đã làm trước phiên này và mốc bắt đầu phiên (dừng khi app chạy nền)
  const base = useRef(a?.durationSec ?? 0)
  const since = useRef(Date.now())
  const qSince = useRef(Date.now())
  const submitting = useRef(false)
  const touch = useRef<{ x: number; y: number } | null>(null)
  const aRef = useRef(a)
  aRef.current = a

  const elapsed = () =>
    base.current + (document.visibilityState === 'visible' ? (Date.now() - since.current) / 1000 : 0)

  const persist = useCallback(
    (next: Run) => {
      if (!userId) return
      setA(next)
      saveRun(userId, next)
    },
    [userId],
  )

  // Ghi thời gian của câu đang xem và thời lượng bài
  const flush = useCallback(
    (i = index) => {
      const cur = aRef.current
      if (!cur) return
      const it = cur.items[i]
      if (!it) return
      const spent = it.timeSec + (Date.now() - qSince.current) / 1000
      qSince.current = Date.now()
      const next = answerItem(cur, {
        index: i,
        given: it.given,
        marked: it.marked,
        timeSec: spent,
        elapsedSec: elapsed(),
        now: new Date(),
      }) as Run
      persist({ ...next, revealed: cur.revealed })
    },

    [index, persist],
  )

  const submit = useCallback(() => {
    const cur = aRef.current
    if (!cur || !userId || submitting.current) return
    submitting.current = true
    const { record, rows } = submitAttempt(cur, elapsed(), new Date(), () => crypto.randomUUID())
    commit(rows)
    clearRun(userId)
    navigate(`/istqb/result/${record.id}`, { replace: true })
  }, [commit, navigate, userId])

  // Đồng hồ mỗi giây; hết giờ thì nộp (luyện xem đáp án ngay không giới hạn giờ)
  useEffect(() => {
    if (!a) return
    const t = window.setInterval(() => {
      setTick((x) => x + 1)
      const cur = aRef.current
      if (cur && !cur.instant && elapsed() >= cur.config.minutes * 60) submit()
    }, 1000)
    return () => window.clearInterval(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [!!a, submit])

  // Chạy nền: lưu và dừng đồng hồ; quay lại thì chạy tiếp
  useEffect(() => {
    const onVis = () => {
      if (document.visibilityState === 'hidden') {
        base.current += (Date.now() - since.current) / 1000
        flush()
      } else {
        since.current = Date.now()
        qSince.current = Date.now()
      }
    }
    document.addEventListener('visibilitychange', onVis)
    return () => document.removeEventListener('visibilitychange', onVis)
  }, [flush])

  // Rời trang: lưu lại
  useEffect(() => () => flush(), [flush])

  if (!a)
    return (
      <Empty
        action={
          <Link to="/istqb/practice" className="font-semibold text-accent">
            Chọn bài để làm
          </Link>
        }
      >
        Không có bài nào đang làm.
      </Empty>
    )

  const it = a.items[index]!
  const total = a.items.length
  const answered = a.items.filter((x) => x.given.length).length
  const marked = a.items.filter((x) => x.marked).length
  const revealed = !!a.instant && (a.revealed ?? []).includes(index)
  const sec = elapsed()
  const remaining = a.config.minutes * 60 - sec
  const multi = it.select > 1

  const go = (i: number) => {
    if (i < 0 || i >= total || i === index) return
    flush(index)
    setIndex(i)
    qSince.current = Date.now()
  }

  const choose = (key: string) => {
    if (revealed) return
    let given: string[]
    if (multi) {
      given = it.given.includes(key) ? it.given.filter((g) => g !== key) : [...it.given, key]
      if (given.length > it.select) return
    } else given = it.given[0] === key ? [] : [key]
    const spent = it.timeSec + (Date.now() - qSince.current) / 1000
    qSince.current = Date.now()
    persist({
      ...(answerItem(a, { index, given, marked: it.marked, timeSec: spent, elapsedSec: sec, now: new Date() }) as Run),
      revealed: a.revealed,
    })
  }

  const toggleMark = () =>
    persist({
      ...(answerItem(a, {
        index,
        given: it.given,
        marked: !it.marked,
        timeSec: it.timeSec,
        elapsedSec: sec,
        now: new Date(),
      }) as Run),
      revealed: a.revealed,
    })

  const reveal = () => persist({ ...a, revealed: [...(a.revealed ?? []), index] })

  // Vuốt ngang để chuyển câu
  const onTouchStart = (e: TouchEvent) => {
    const t = e.touches[0]
    touch.current = t ? { x: t.clientX, y: t.clientY } : null
  }
  const onTouchEnd = (e: TouchEvent) => {
    const s = touch.current
    const t = e.changedTouches[0]
    touch.current = null
    if (!s || !t) return
    const dx = t.clientX - s.x
    if (Math.abs(dx) > 70 && Math.abs(t.clientY - s.y) < 50) go(index + (dx < 0 ? 1 : -1))
  }

  return (
    <div className="flex min-h-full flex-col" onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
      <div className="sticky -top-3 z-[5] -mx-4 -mt-3 border-b border-line bg-bg/95 px-4 pb-2 pt-2.5 backdrop-blur">
        <div className="flex items-center gap-2">
          <span className="text-sm font-semibold">
            Câu {index + 1}/{total}
          </span>
          <span className="text-xs text-muted">· đã làm {answered}</span>
          <span className="flex-1" />
          <span
            className={cx(
              'inline-flex items-center gap-1 rounded-md px-2 py-1 font-mono text-sm',
              !a.instant && remaining < 300 ? 'bg-danger/15 text-danger' : 'bg-surface-2 text-text',
            )}
            aria-label={a.instant ? 'Thời gian đã làm' : 'Thời gian còn lại'}
          >
            <Timer className="size-4" />
            {a.instant ? clock(sec) : clock(remaining)}
          </span>
          <button
            onClick={() => {
              flush()
              setGrid(true)
            }}
            aria-label="Danh sách câu"
            className="inline-flex size-10 items-center justify-center rounded-md text-muted active:bg-surface-2"
          >
            <Grid3x3 className="size-5" />
          </button>
        </div>
        <ProgressBar value={answered / total} className="mt-2" />
      </div>

      <div className="flex-1 space-y-3 pt-3">
        <ItemMeta
          it={it}
          extra={
            multi ? (
              <Chip tone="warning">Chọn {it.select}</Chip>
            ) : it.seenBefore > 0 ? (
              <Chip>Đã gặp {it.seenBefore} lần</Chip>
            ) : null
          }
        />
        <LocalizedQuestion
          key={`${it.qid}:${a.lang ?? 'vi'}`}
          it={it}
          lang={a.lang ?? 'vi'}
          renderOptions={(options) => (
            <div className="space-y-2">
              {options.map((o) => (
                <OptionButton
                  key={o.key}
                  k={o.key}
                  text={o.text}
                  multi={multi}
                  selected={it.given.includes(o.key)}
                  state={revealed ? optionState(it, o.key) : null}
                  disabled={revealed}
                  onClick={() => choose(o.key)}
                />
              ))}
            </div>
          )}
        />
        {a.instant && !revealed && (
          <Button
            variant="primary"
            className="w-full"
            disabled={it.given.length !== it.select}
            onClick={() => {
              flush()
              reveal()
            }}
          >
            Kiểm tra
          </Button>
        )}
        {revealed && (
          <Card className={isCorrect(it) ? 'border-success/40' : 'border-danger/40'}>
            <p className={cx('mb-2 font-semibold', isCorrect(it) ? 'text-success' : 'text-danger')}>
              {isCorrect(it) ? 'Chính xác!' : `Chưa đúng – đáp án: ${it.correct.join(', ').toUpperCase()}`}
            </p>
            <Explanation it={it} />
          </Card>
        )}
        <p className="text-[0.6875rem] text-faint">{it.originLabel}</p>
      </div>

      <div className="sticky bottom-0 -mx-4 mt-4 grid grid-cols-[auto_1fr_auto] items-center gap-2 border-t border-line bg-layer px-4 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-2">
        <Button aria-label="Câu trước" className="w-12 px-0" disabled={index === 0} onClick={() => go(index - 1)}>
          <ChevronLeft className="size-5" />
        </Button>
        <Button
          variant={it.marked ? 'success' : 'ghost'}
          icon={<Flag className="size-4" />}
          onClick={toggleMark}
          className={it.marked ? '!border-warning/40 !bg-warning/15 !text-warning' : ''}
        >
          {it.marked ? 'Đã đánh dấu' : 'Đánh dấu xem lại'}
        </Button>
        {index < total - 1 ? (
          <Button aria-label="Câu sau" variant="primary" className="w-12 px-0" onClick={() => go(index + 1)}>
            <ChevronRight className="size-5" />
          </Button>
        ) : (
          <Button
            variant="primary"
            icon={<Send className="size-4" />}
            onClick={() => {
              flush()
              setConfirm(true)
            }}
          >
            Nộp
          </Button>
        )}
      </div>

      <Sheet open={grid} onClose={() => setGrid(false)} title={`${answered}/${total} câu đã làm · ${marked} đánh dấu`}>
        <div className="grid grid-cols-6 gap-2">
          {a.items.map((x, i) => (
            <button
              key={i}
              onClick={() => {
                go(i)
                setGrid(false)
              }}
              className={cx(
                'relative h-11 rounded-lg border text-sm font-semibold',
                i === index ? 'border-accent ring-2 ring-accent/40' : 'border-line',
                x.given.length ? 'bg-accent/15 text-accent' : 'bg-surface text-muted',
              )}
            >
              {i + 1}
              {x.marked && <Flag className="absolute right-1 top-1 size-3 text-warning" />}
            </button>
          ))}
        </div>
        <div className="mt-4">
          <div className="mb-1.5 text-xs font-semibold text-muted">Ngôn ngữ đề</div>
          <Segmented
            value={a.lang ?? 'vi'}
            options={QUESTION_LANGS.map((l) => ({ value: l.value, label: l.label }))}
            onChange={(v) => persist({ ...a, lang: v as QuestionLang })}
          />
        </div>
        <Button
          variant="primary"
          className="mt-4 w-full"
          icon={<Send className="size-4" />}
          onClick={() => {
            setGrid(false)
            setConfirm(true)
          }}
        >
          Nộp bài
        </Button>
      </Sheet>

      <Sheet open={confirm} onClose={() => setConfirm(false)} title="Nộp bài?">
        <div className="space-y-1 text-sm text-muted">
          <p>
            Đã trả lời {answered}/{total} câu.
            {total - answered > 0 && (
              <span className="text-warning"> Còn {total - answered} câu bỏ trống (tính là sai).</span>
            )}
          </p>
          {marked > 0 && <p>{marked} câu đang đánh dấu xem lại.</p>}
          <p>Sau khi nộp không sửa được nữa. Kết quả đồng bộ sang máy tính.</p>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-2">
          <Button onClick={() => setConfirm(false)}>Làm tiếp</Button>
          <Button variant="primary" onClick={submit} data-testid="istqb-submit">
            Nộp bài
          </Button>
        </div>
      </Sheet>
    </div>
  )
}

// Chặng 2 – Chép chính tả: nghe từng câu rồi gõ lại cả câu, hoặc điền từ vào chỗ trống (dễ hơn); chấm dễ tính như desktop
import { CheckCircle2, Eye, Play, RotateCcw, SkipForward, Turtle } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { ListeningTrack } from '@shared/content'
import { Button, Card, Chip, ProgressBar, Segmented, cx } from '../../../components/ui'
import {
  buildGaps,
  checkDictation,
  checkGap,
  lineSeed,
  type DictationCheck,
  type DiffToken,
  type GapResult,
} from '../../../lib/en-media/dictation'
import {
  dictationScore,
  freshLine,
  submitRows,
  type LineState,
  type SubmitResult,
} from '../../../lib/en-media/listening'
import { useApp } from '../../../store'
import { useStopwatch, type TrackPlayer } from './hooks'
import { StageResult } from './StageResult'

type Variant = 'dictation' | 'gap'

export function DictationStage({
  track,
  player,
  onNext,
}: {
  track: ListeningTrack
  player: TrackPlayer
  onNext: () => void
}) {
  const gaps = useMemo(() => track.lines.map((l, i) => buildGaps(l.text, lineSeed(track.id, i))), [track])
  const [variant, setVariant] = useState<Variant>('dictation')
  const [idx, setIdx] = useState(0)
  const [lines, setLines] = useState<LineState[]>(() => track.lines.map(freshLine))
  const [typed, setTyped] = useState('')
  const [check, setCheck] = useState<DictationCheck | null>(null)
  const [gapAnswers, setGapAnswers] = useState<string[]>([])
  const [gapResults, setGapResults] = useState<GapResult[] | null>(null)
  const [result, setResult] = useState<SubmitResult | null>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const watch = useStopwatch()

  const line = track.lines[idx]
  const gap = gaps[idx]
  const state = lines[idx] ?? freshLine()
  const speaker = track.speakers.find((s) => s.id === line?.speaker)

  const resetLine = () => {
    setTyped('')
    setCheck(null)
    setGapAnswers([])
    setGapResults(null)
  }

  const restart = (v: Variant = variant) => {
    setVariant(v)
    setIdx(0)
    setLines(track.lines.map(freshLine))
    setResult(null)
    resetLine()
    watch.reset()
  }

  const patch = (i: number, p: Partial<LineState>) => setLines((ls) => ls.map((l, j) => (j === i ? { ...l, ...p } : l)))

  // Câu không có ô trống (rất ngắn) được bỏ qua ở chế độ điền từ
  useEffect(() => {
    if (variant === 'gap' && gap && gap.blanks.length === 0 && !state.done)
      patch(idx, { done: true, accepted: true, accuracy: 1, correct: 0, total: 0 })
  }, [variant, gap, idx, state.done])

  const runCheck = () => {
    if (!line || state.done) return
    if (variant === 'dictation') {
      const c = checkDictation(line.text, typed)
      setCheck(c)
      patch(idx, {
        attempts: state.attempts + 1,
        accuracy: Math.max(state.accuracy, c.accuracy),
        ...(c.accepted ? { done: true, accepted: true } : {}),
      })
    } else if (gap) {
      const r = gap.blanks.map((b, i) => checkGap(b.answer, gapAnswers[i] ?? ''))
      setGapResults(r)
      const good = r.filter((x) => x !== 'wrong').length
      patch(idx, {
        attempts: state.attempts + 1,
        accuracy: Math.max(state.accuracy, good / Math.max(1, gap.blanks.length)),
        total: gap.blanks.length,
        ...(good === gap.blanks.length ? { done: true, accepted: true, correct: good } : {}),
      })
    }
  }

  // Xem đáp án: điền từ giữ điểm từng phần; câu chép đã xem đáp án được 0
  const reveal = () => {
    const partial = variant === 'gap' ? (gapResults?.filter((r) => r !== 'wrong').length ?? 0) : 0
    patch(idx, { done: true, revealed: true, total: gap?.blanks.length ?? 0, correct: partial })
  }

  const goNext = () => {
    if (idx < track.lines.length - 1) {
      const next = idx + 1
      setIdx(next)
      resetLine()
      void player.playLine(next)
      return
    }
    player.stop()
    const score = dictationScore(variant, lines)
    const st = useApp.getState()
    const res = submitRows(
      st.cache,
      track,
      { mode: variant, ...score, speed: player.speed, durationSec: watch.seconds() },
      new Date(),
    )
    st.commit(res.rows)
    setResult(res)
  }

  const retry = () => {
    setCheck(null)
    setGapResults(null)
    void player.playLine(idx)
    inputRef.current?.focus()
  }

  if (result)
    return (
      <StageResult
        result={result}
        title={variant === 'gap' ? 'Hoàn thành điền từ' : 'Hoàn thành chép chính tả'}
        onRetry={() => restart()}
        onNext={onNext}
        nextLabel="Nói đuổi & ôn lại"
      />
    )
  if (!line) return null

  const doneCount = lines.filter((l) => l.done).length
  const canCheck = variant === 'dictation' ? !!typed.trim() : gapAnswers.some((a) => a?.trim())

  return (
    <div className="space-y-3" data-testid="listening-dictation">
      <Segmented
        value={variant}
        onChange={(v) => v !== variant && restart(v)}
        options={[
          { value: 'dictation', label: 'Chép cả câu' },
          { value: 'gap', label: 'Điền từ (dễ hơn)' },
        ]}
      />
      <div className="flex items-center gap-3 px-1">
        <ProgressBar value={doneCount / Math.max(1, track.lines.length)} className="flex-1" />
        <span className="font-mono text-sm text-muted">
          {idx + 1}/{track.lines.length}
        </span>
      </div>

      <Card className="space-y-3 p-3">
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="primary"
            size="sm"
            icon={<Play className="size-4" />}
            onClick={() => void player.playLine(idx)}
            data-testid="dictation-play-line"
          >
            Nghe câu
          </Button>
          <Button
            size="sm"
            icon={<Turtle className="size-4" />}
            onClick={() => {
              player.setSpeed(Math.max(0.6, player.speed - 0.2))
              void player.playLine(idx)
            }}
          >
            Chậm hơn
          </Button>
          {speaker && track.speakers.length > 1 && <Chip>{speaker.name}</Chip>}
          {state.attempts > 0 && <span className="text-xs text-faint">Lần thử: {state.attempts}</span>}
        </div>

        {variant === 'dictation' ? (
          <textarea
            ref={inputRef}
            value={typed}
            maxLength={1000}
            onChange={(e) => setTyped(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault()
                if (state.done) goNext()
                else runCheck()
              }
            }}
            disabled={state.done}
            placeholder="Gõ những gì bạn nghe được…"
            enterKeyHint="done"
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
            aria-label="Bài chép của bạn"
            className="min-h-24 w-full rounded-control border border-line bg-surface-2 p-3 font-mono text-base text-text outline-none placeholder:text-faint focus:border-accent disabled:opacity-70"
            data-testid="dictation-input"
          />
        ) : (
          gap && (
            <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-3 text-[1.0625rem] leading-relaxed">
              {gap.tokens.map((tok, ti) => {
                const bi = gap.blanks.findIndex((b) => b.index === ti)
                const blank = gap.blanks[bi]
                if (!blank) return <span key={ti}>{tok}</span>
                const res = gapResults?.[bi]
                return (
                  <span key={ti} className="inline-flex items-baseline">
                    {blank.before}
                    {state.done ? (
                      <span
                        className={cx(
                          'rounded-control px-1 font-semibold',
                          res && res !== 'wrong' && !state.revealed
                            ? 'bg-success/15 text-success'
                            : 'bg-accent/15 text-accent',
                        )}
                      >
                        {blank.answer}
                      </span>
                    ) : (
                      <input
                        value={gapAnswers[bi] ?? ''}
                        maxLength={80}
                        onChange={(e) => setGapAnswers((a) => Object.assign([...a], { [bi]: e.target.value }))}
                        onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), runCheck())}
                        style={{ width: `${Math.max(4, blank.answer.length + 2)}ch` }}
                        autoCapitalize="off"
                        autoCorrect="off"
                        spellCheck={false}
                        enterKeyHint="done"
                        aria-label={`Ô trống ${bi + 1}`}
                        className={cx(
                          'h-10 max-w-full rounded-control border bg-surface-2 px-2 font-mono text-base text-text outline-none focus:border-accent',
                          res === 'wrong'
                            ? 'border-danger'
                            : res === 'typo'
                              ? 'border-warning'
                              : res === 'ok'
                                ? 'border-success'
                                : 'border-line',
                        )}
                      />
                    )}
                    {blank.after}
                  </span>
                )
              })}
            </div>
          )
        )}

        {variant === 'dictation' && check && (
          <div className="rounded-card border border-line bg-surface-2 p-3">
            <DiffView tokens={check.tokens} showExpected={state.done} />
            <p className={cx('mt-2 text-sm', check.accepted ? 'text-success' : 'text-muted')}>
              {check.accepted
                ? check.perfect
                  ? 'Hoàn hảo!'
                  : 'Được chấp nhận – xem lại chính tả các từ gạch chân.'
                : `Đúng ${Math.round(check.accuracy * 100)}% số từ. Nghe lại và sửa các chỗ được đánh dấu.`}
            </p>
          </div>
        )}

        {variant === 'gap' && gapResults && !state.done && (
          <p className="text-sm text-muted">
            Đúng {gapResults.filter((r) => r !== 'wrong').length}/{gapResults.length} ô – thử lại các ô màu đỏ.
          </p>
        )}

        {state.done && (
          <div className="rounded-card border border-line p-3">
            <div className="flex items-start gap-2 text-sm font-medium">
              {state.revealed ? (
                <Eye className="mt-0.5 size-4 shrink-0 text-warning" />
              ) : (
                <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" />
              )}
              {line.text}
            </div>
            <p className="mt-1 text-sm text-muted">{line.translationVi}</p>
          </div>
        )}
      </Card>

      <div className="pb-safe sticky bottom-0 -mx-4 border-t border-line bg-bg/95 px-4 pt-2 backdrop-blur">
        {!state.done ? (
          <div className="mb-2 grid grid-cols-[auto_auto_1fr] gap-2">
            <Button variant="ghost" icon={<Eye className="size-4" />} onClick={reveal} data-testid="dictation-reveal">
              Đáp án
            </Button>
            {check || gapResults ? (
              <Button icon={<RotateCcw className="size-4" />} onClick={retry}>
                Nghe lại
              </Button>
            ) : (
              <span />
            )}
            <Button variant="primary" disabled={!canCheck} onClick={runCheck} data-testid="dictation-check">
              Kiểm tra
            </Button>
          </div>
        ) : (
          <Button
            variant="primary"
            className="mb-2 w-full"
            icon={<SkipForward className="size-4" />}
            onClick={goNext}
            data-testid="dictation-next"
          >
            {idx < track.lines.length - 1 ? 'Câu tiếp' : 'Hoàn thành'}
          </Button>
        )}
      </div>
    </div>
  )
}

// Diff theo từ; từ đúng ẩn tới khi đúng hoặc xem đáp án
function DiffView({ tokens, showExpected }: { tokens: DiffToken[]; showExpected: boolean }) {
  return (
    <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-2 font-mono text-[0.9375rem] leading-relaxed">
      {tokens.map((t, i) => {
        if (t.status === 'ok')
          return (
            <span key={i} className="text-success">
              {t.typed}
            </span>
          )
        if (t.status === 'typo')
          return (
            <span key={i} className="text-warning underline decoration-wavy underline-offset-4">
              {t.typed}
              {showExpected && <span className="ml-1 text-xs text-muted">({t.expected})</span>}
            </span>
          )
        if (t.status === 'extra')
          return (
            <span key={i} className="text-faint line-through">
              {t.typed}
            </span>
          )
        if (t.status === 'wrong')
          return (
            <span key={i} className="inline-flex items-baseline gap-1">
              <span className="text-danger line-through">{t.typed}</span>
              <span
                className={cx(
                  'rounded-control border border-dashed px-1',
                  showExpected ? 'border-success/40 text-success' : 'border-danger/40 text-danger/60',
                )}
              >
                {showExpected ? t.expected : (t.expected ?? '').replace(/./g, '•')}
              </span>
            </span>
          )
        return (
          <span
            key={i}
            className={cx(
              'rounded-control border border-dashed px-1',
              showExpected ? 'border-success/40 text-success' : 'border-danger/50 text-danger/70',
            )}
          >
            {showExpected ? t.expected : '_'.repeat(Math.max(2, Math.min(10, (t.expected ?? '').length)))}
          </span>
        )
      })}
    </div>
  )
}

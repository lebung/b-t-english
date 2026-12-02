// One component per lesson step kind. Every practice step reports its state to the lesson page: solved, how many
// wrong tries, and whether the answer was revealed or skipped (a step solved with no wrong try and nothing revealed
// counts as "first try" for the lesson score). The learner is never blocked: after a few tries the answer can be
// shown, and code steps can be skipped when Java is not installed yet.
import { Bot, Eye, Lightbulb, Play, RotateCcw, SkipForward, Undo2, Wand2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { shuffled } from '@core/shuffle'
import { Badge, Button, cx } from '@/components/ui'
import { useL } from '@/i18n'
import { api, toApiError } from '@/lib/api'
import { checkChoice, checkFill, checkOrder, fillParts } from '../../shared/check'
import { readsInput } from '../../shared/explain'
import type {
  CheckResult,
  CodeExplanation,
  CodeStep,
  ExplainStep,
  FillStep,
  FixStep,
  JavaRuntimeStatus,
  OrderStep,
  PredictStep,
  QuizStep,
  RunResult,
  WriteStep,
} from '../../shared/types'
import { CodeBlock, CodeEditor } from './JavaCode'
import { ConsoleView, Feedback, problemText, RichText, RuntimeCard } from './parts'

export interface StepState {
  solved: boolean
  wrong: number
  revealed: boolean
  skipped?: boolean
}

export interface StepCtx {
  lessonId: string
  runtime: JavaRuntimeStatus
  aiAvailable: boolean
  streak: number
  installJava(): void
  refreshJava(): void
}

interface Props<S> {
  step: S
  ctx: StepCtx
  state: StepState | undefined
  onState(s: StepState): void
}

const fresh: StepState = { solved: false, wrong: 0, revealed: false }

/** Runs a program and shows the console (stdin box when the program reads input). */
function RunPanel({ code, ctx, defaultStdin = '' }: { code: string; ctx: StepCtx; defaultStdin?: string }) {
  const L = useL()
  const [stdin, setStdin] = useState(defaultStdin)
  const [result, setResult] = useState<RunResult | null>(null)
  const [running, setRunning] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const needsInput = readsInput(code)
  if (ctx.runtime.state !== 'ready')
    return <RuntimeCard status={ctx.runtime} onInstall={ctx.installJava} onRefresh={ctx.refreshJava} compact />
  const run = async () => {
    setRunning(true)
    setErr(null)
    try {
      setResult(await api('code:run', { code, stdin }))
    } catch (e) {
      setErr(toApiError(e).message)
    } finally {
      setRunning(false)
    }
  }
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-end gap-2">
        {needsInput && (
          <label className="min-w-0 flex-1 text-xs text-muted">
            {L('Input (what you would type)', 'Dữ liệu nhập (thay cho gõ bàn phím)')}
            <textarea
              value={stdin}
              onChange={(e) => setStdin(e.target.value)}
              rows={2}
              className="mt-1 block w-full rounded-md border border-line bg-surface-2 px-2 py-1 font-mono text-sm"
            />
          </label>
        )}
        <Button
          size="sm"
          icon={<Play className="size-4" />}
          loading={running}
          onClick={() => void run()}
          data-testid="code-run"
        >
          {L('Run', 'Chạy thử')}
        </Button>
      </div>
      {err && <div className="text-sm text-danger">{err}</div>}
      <ConsoleView result={result} running={running} />
    </div>
  )
}

// ---------- explain ----------
function ExplainView({ step, ctx }: Props<ExplainStep>) {
  return (
    <div className="space-y-4">
      <h2 className="font-display text-xl font-semibold">{step.title}</h2>
      <RichText text={step.body} />
      {step.code && <CodeBlock code={step.code} />}
      {step.code && step.runnable && <RunPanel code={step.code} ctx={ctx} />}
    </div>
  )
}

// ---------- choices (predict, quiz) ----------
function Choices({
  options,
  answer,
  multi,
  mono,
  ctx,
  state,
  onState,
  explanation,
}: {
  options: string[]
  answer: number[]
  multi: boolean
  mono: boolean
  ctx: StepCtx
  state: StepState | undefined
  onState(s: StepState): void
  explanation: string
}) {
  const L = useL()
  const st = state ?? fresh
  const [picked, setPicked] = useState<number[]>([])
  const [wrongPicks, setWrongPicks] = useState<number[]>([])
  const finished = st.solved || st.revealed
  const submit = (given: number[]) => {
    if (finished) return
    if (checkChoice(answer, given)) onState({ ...st, solved: true })
    else {
      setWrongPicks((w) => [...w, ...given.filter((g) => !answer.includes(g))])
      const wrong = st.wrong + 1
      onState({ ...st, wrong, revealed: wrong >= 2 })
      setPicked([])
    }
  }
  const click = (i: number) => {
    if (finished) return
    if (!multi) return submit([i])
    setPicked((p) => (p.includes(i) ? p.filter((x) => x !== i) : [...p, i]))
  }
  return (
    <div className="space-y-3">
      {multi && !finished && (
        <Badge tone="accent">{L(`Choose ${answer.length}`, `Chọn ${answer.length} đáp án`)}</Badge>
      )}
      <div className="grid gap-2">
        {options.map((o, i) => {
          const isAnswer = answer.includes(i)
          const show = finished && isAnswer
          const wrong = wrongPicks.includes(i) && !isAnswer
          return (
            <button
              key={i}
              type="button"
              onClick={() => click(i)}
              disabled={finished}
              data-testid={`code-option-${i}`}
              aria-pressed={picked.includes(i)}
              className={cx(
                'rounded-xl border px-4 py-3 text-left transition',
                mono ? 'font-mono text-sm whitespace-pre-wrap' : 'text-sm',
                show
                  ? 'border-success bg-success/10'
                  : wrong
                    ? 'border-warning/60 bg-warning/10 line-through opacity-70'
                    : picked.includes(i)
                      ? 'border-accent bg-accent/10'
                      : 'border-line bg-surface-2/40 hover:border-line-strong',
              )}
            >
              {o || ' '}
            </button>
          )
        })}
      </div>
      {multi && !finished && (
        <Button
          variant="primary"
          disabled={picked.length !== answer.length}
          onClick={() => submit(picked)}
          data-testid="code-check"
        >
          {L('Check', 'Kiểm tra')}
        </Button>
      )}
      {st.wrong > 0 && !finished && <Feedback ok={false} />}
      {finished && (
        <Feedback ok={st.solved} streak={ctx.streak}>
          {!st.solved && (
            <div className="mb-1 font-medium">{L('Here is the answer:', 'Đáp án đúng đã được tô xanh.')}</div>
          )}
          <RichText text={explanation} />
        </Feedback>
      )}
    </div>
  )
}

function PredictView({ step, ctx, state, onState }: Props<PredictStep>) {
  const L = useL()
  return (
    <div className="space-y-4">
      <RichText text={step.prompt} />
      <CodeBlock code={step.code} />
      <div className="text-sm font-medium text-muted">{L('What does it print?', 'Chương trình in ra gì?')}</div>
      <Choices
        options={step.options}
        answer={[step.answer]}
        multi={false}
        mono
        ctx={ctx}
        state={state}
        onState={onState}
        explanation={step.explanation}
      />
      {(state?.solved || state?.revealed) && <RunPanel code={step.code} ctx={ctx} defaultStdin={step.stdin ?? ''} />}
    </div>
  )
}

function QuizView({ step, ctx, state, onState }: Props<QuizStep>) {
  const L = useL()
  return (
    <div className="space-y-4">
      <Badge tone="neutral">{L('Exam-style question', 'Câu hỏi kiểu đề thi')}</Badge>
      <RichText text={step.prompt} />
      {step.code && <CodeBlock code={step.code} />}
      <Choices
        options={step.options}
        answer={step.answer}
        multi={step.answer.length > 1}
        mono={false}
        ctx={ctx}
        state={state}
        onState={onState}
        explanation={step.explanation}
      />
    </div>
  )
}

// ---------- order ----------
function OrderView({ step, ctx, state, onState }: Props<OrderStep>) {
  const L = useL()
  const st = state ?? fresh
  const pool0 = useMemo(() => {
    let s = shuffled(step.lines.map((l, i) => ({ l, i })))
    // Never start in the solved order.
    for (let n = 0; n < 5 && s.every((x, k) => x.i === k); n++) s = shuffled(s)
    return s
  }, [step])
  const [placed, setPlaced] = useState<{ l: string; i: number }[]>([])
  const [badAt, setBadAt] = useState<number | null>(null)
  const finished = st.solved || st.revealed
  const pool = pool0.filter((p) => !placed.some((x) => x.i === p.i))
  const check = () => {
    const given = placed.map((p) => p.l)
    if (checkOrder(step, given)) onState({ ...st, solved: true })
    else {
      setBadAt(given.findIndex((g, k) => g.trim() !== step.lines[k]?.trim()))
      onState({ ...st, wrong: st.wrong + 1 })
    }
  }
  const shown = finished && !st.solved ? step.lines.map((l, i) => ({ l, i })) : placed
  return (
    <div className="space-y-4">
      <RichText text={step.prompt} />
      <div className="text-xs text-muted">
        {L(
          'Tap the lines in order. Tap a placed line to take it back.',
          'Bấm vào các dòng theo đúng thứ tự. Bấm dòng đã xếp để trả lại.',
        )}
      </div>
      <div
        className="min-h-24 space-y-1 rounded-xl border border-dashed border-line p-2"
        data-testid="code-order-answer"
      >
        {shown.map((p, k) => (
          <button
            key={p.i}
            type="button"
            disabled={finished}
            onClick={() => {
              setPlaced((x) => x.filter((y) => y.i !== p.i))
              setBadAt(null)
            }}
            className={cx(
              'block w-full rounded-md border px-3 py-1.5 text-left font-mono text-sm whitespace-pre',
              finished
                ? 'border-success/40 bg-success/10'
                : badAt === k
                  ? 'border-warning bg-warning/10'
                  : 'border-line bg-surface-2',
            )}
          >
            {p.l}
          </button>
        ))}
        {!shown.length && (
          <div className="p-3 text-center text-sm text-faint">
            {L('Your program goes here', 'Chương trình của bạn sẽ hiện ở đây')}
          </div>
        )}
      </div>
      {!finished && (
        <div className="space-y-1">
          {pool.map((p) => (
            <button
              key={p.i}
              type="button"
              data-testid="code-order-line"
              onClick={() => {
                setPlaced((x) => [...x, p])
                setBadAt(null)
              }}
              className="block w-full rounded-md border border-line bg-surface px-3 py-1.5 text-left font-mono text-sm whitespace-pre hover:border-accent"
            >
              {p.l.trim()}
            </button>
          ))}
        </div>
      )}
      {!finished && (
        <div className="flex flex-wrap gap-2">
          <Button variant="primary" disabled={pool.length > 0} onClick={check} data-testid="code-check">
            {L('Check', 'Kiểm tra')}
          </Button>
          <Button
            variant="ghost"
            icon={<Undo2 className="size-4" />}
            onClick={() => setPlaced([])}
            disabled={!placed.length}
          >
            {L('Start over', 'Xếp lại')}
          </Button>
          {st.wrong >= 2 && (
            <Button
              variant="ghost"
              icon={<Eye className="size-4" />}
              onClick={() => onState({ ...st, revealed: true })}
            >
              {L('Show answer', 'Xem đáp án')}
            </Button>
          )}
        </div>
      )}
      {st.wrong > 0 && !finished && (
        <Feedback ok={false}>
          {L('The highlighted line is not in its place yet.', 'Dòng được tô vàng chưa đúng vị trí.')}
        </Feedback>
      )}
      {finished && (
        <Feedback ok={st.solved} streak={ctx.streak}>
          <RichText text={step.explanation} />
        </Feedback>
      )}
    </div>
  )
}

// ---------- fill ----------
function FillView({ step, ctx, state, onState }: Props<FillStep>) {
  const L = useL()
  const st = state ?? fresh
  const [given, setGiven] = useState<string[]>(() => step.blanks.map(() => ''))
  const [focus, setFocus] = useState(0)
  const [marks, setMarks] = useState<boolean[] | null>(null)
  const finished = st.solved || st.revealed
  const parts = fillParts(step.code)
  const set = (i: number, v: string) => {
    setGiven((g) => g.map((x, k) => (k === i ? v : x)))
    setMarks(null)
  }
  const check = () => {
    const res = checkFill(step, given)
    setMarks(res)
    if (res.every(Boolean)) onState({ ...st, solved: true })
    else onState({ ...st, wrong: st.wrong + 1 })
  }
  const value = (i: number) => (finished && !st.solved ? (step.blanks[i]?.answers[0] ?? '') : (given[i] ?? ''))
  const options = step.blanks[focus]?.options
  return (
    <div className="space-y-4">
      <RichText text={step.prompt} />
      <pre className="overflow-x-auto rounded-xl border border-line bg-surface-2/70 p-4 font-mono text-[13px] leading-7 whitespace-pre">
        {parts.map((p, k) =>
          typeof p === 'string' ? (
            <span key={k}>{p}</span>
          ) : (
            <input
              key={k}
              value={value(p.gap)}
              disabled={finished}
              onFocus={() => setFocus(p.gap)}
              onChange={(e) => set(p.gap, e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && check()}
              aria-label={L(`Gap ${p.gap + 1}`, `Ô trống ${p.gap + 1}`)}
              data-testid={`code-gap-${p.gap}`}
              spellCheck={false}
              size={Math.max(4, (step.blanks[p.gap]?.answers[0] ?? '').length + 1)}
              className={cx(
                'mx-0.5 rounded border-b-2 bg-surface px-1 text-center font-mono outline-none',
                finished
                  ? 'border-success text-success'
                  : marks
                    ? marks[p.gap]
                      ? 'border-success'
                      : 'border-warning'
                    : focus === p.gap
                      ? 'border-accent'
                      : 'border-line-strong',
              )}
            />
          ),
        )}
      </pre>
      {!finished && options?.length ? (
        <div className="flex flex-wrap gap-2">
          {options.map((o) => (
            <button
              key={o}
              type="button"
              onClick={() => {
                set(focus, o)
                if (focus < step.blanks.length - 1) setFocus(focus + 1)
              }}
              className="rounded-full border border-line bg-surface px-3 py-1 font-mono text-sm hover:border-accent"
            >
              {o}
            </button>
          ))}
        </div>
      ) : null}
      {!finished && (
        <div className="flex flex-wrap gap-2">
          <Button variant="primary" onClick={check} disabled={given.some((g) => !g.trim())} data-testid="code-check">
            {L('Check', 'Kiểm tra')}
          </Button>
          {st.wrong >= 2 && (
            <Button
              variant="ghost"
              icon={<Eye className="size-4" />}
              onClick={() => onState({ ...st, revealed: true })}
            >
              {L('Show answer', 'Xem đáp án')}
            </Button>
          )}
        </div>
      )}
      {st.wrong > 0 && !finished && <Feedback ok={false} />}
      {finished && (
        <Feedback ok={st.solved} streak={ctx.streak}>
          <RichText text={step.explanation} />
        </Feedback>
      )}
    </div>
  )
}

// ---------- fix & write ----------
function CodeTask({
  kind,
  step,
  ctx,
  state,
  onState,
}: {
  kind: 'fix' | 'write'
  step: FixStep | WriteStep
  ctx: StepCtx
  state: StepState | undefined
  onState(s: StepState): void
}) {
  const L = useL()
  const st = state ?? fresh
  const initial = step.kind === 'fix' ? step.code : step.starter
  const [code, setCode] = useState(initial)
  const [check, setCheck] = useState<CheckResult | null>(null)
  const [checking, setChecking] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [hints, setHints] = useState(0)
  const [ai, setAi] = useState<CodeExplanation | null>(null)
  const [aiLoading, setAiLoading] = useState(false)
  const finished = st.solved || st.revealed || !!st.skipped
  const hintList = step.kind === 'fix' ? [step.hint] : step.hints
  const ready = ctx.runtime.state === 'ready'
  const marks = check?.run.compileErrors.map((e) => e.line ?? 0).filter(Boolean) ?? []

  const runCheck = async () => {
    setChecking(true)
    setErr(null)
    setAi(null)
    try {
      const res = await api('code:check', { lessonId: ctx.lessonId, stepId: step.id, code })
      setCheck(res)
      if (res.passed) onState({ ...st, solved: true })
      else onState({ ...st, wrong: st.wrong + 1 })
    } catch (e) {
      setErr(toApiError(e).message)
    } finally {
      setChecking(false)
    }
  }
  const askAi = async () => {
    if (!check) return
    setAiLoading(true)
    try {
      const failed = check.tests.find((t) => !t.passed)
      const problem =
        problemText(check.run) ||
        (failed
          ? `Wrong output.\nExpected:\n${failed.expected}\nActual:\n${failed.actual}${failed.stdin ? `\nInput:\n${failed.stdin}` : ''}`
          : '')
      setAi(await api('code:explain', { lessonId: ctx.lessonId, stepId: step.id, code, problem }))
    } catch (e) {
      setErr(toApiError(e).message)
    } finally {
      setAiLoading(false)
    }
  }
  const visibleTests = step.kind === 'write' ? step.tests.filter((t) => !t.hidden) : []

  return (
    <div className="space-y-4">
      <Badge tone="accent">{kind === 'fix' ? L('Fix the bug', 'Sửa lỗi') : L('Write code', 'Tự viết code')}</Badge>
      <RichText text={step.prompt} />
      {step.kind === 'fix' && (
        <div className="text-sm">
          <span className="text-muted">{L('It should print:', 'Kết quả cần in ra:')}</span>
          <pre className="mt-1 rounded-lg bg-surface-2 px-3 py-2 font-mono text-sm whitespace-pre-wrap">
            {step.expectedOutput}
          </pre>
        </div>
      )}
      {visibleTests.length > 0 && (
        <div className="grid gap-2 sm:grid-cols-2">
          {visibleTests.map((t, i) => (
            <div key={i} className="rounded-lg bg-surface-2 px-3 py-2 text-xs">
              {t.stdin ? (
                <div className="mb-1">
                  <span className="text-muted">{L('Input', 'Nhập')}: </span>
                  <span className="font-mono whitespace-pre-wrap">{t.stdin}</span>
                </div>
              ) : null}
              <span className="text-muted">{L('Prints', 'In ra')}:</span>
              <pre className="font-mono whitespace-pre-wrap">{t.output}</pre>
            </div>
          ))}
        </div>
      )}
      <CodeEditor
        value={finished && st.revealed && !st.solved ? step.solution : code}
        onChange={(v) => {
          if (!finished) setCode(v)
        }}
        marks={marks}
        label={L('Your program', 'Chương trình của bạn')}
        onRun={() => ready && !finished && void runCheck()}
      />
      {!ready && <RuntimeCard status={ctx.runtime} onInstall={ctx.installJava} onRefresh={ctx.refreshJava} compact />}
      {!finished && (
        <div className="flex flex-wrap gap-2">
          <Button
            variant="primary"
            icon={<Wand2 className="size-4" />}
            loading={checking}
            disabled={!ready}
            onClick={() => void runCheck()}
            data-testid="code-check"
          >
            {L('Check', 'Kiểm tra')}
          </Button>
          {hints < hintList.length && (
            <Button variant="ghost" icon={<Lightbulb className="size-4" />} onClick={() => setHints(hints + 1)}>
              {L(`Hint ${hints + 1}/${hintList.length}`, `Gợi ý ${hints + 1}/${hintList.length}`)}
            </Button>
          )}
          <Button variant="ghost" icon={<RotateCcw className="size-4" />} onClick={() => setCode(initial)}>
            {L('Reset', 'Làm lại')}
          </Button>
          {st.wrong >= 2 && (
            <Button
              variant="ghost"
              icon={<Eye className="size-4" />}
              onClick={() => onState({ ...st, revealed: true })}
            >
              {L('Show solution', 'Xem lời giải')}
            </Button>
          )}
          {!ready && (
            <Button
              variant="ghost"
              icon={<SkipForward className="size-4" />}
              onClick={() => onState({ ...st, skipped: true })}
            >
              {L('Skip for now', 'Tạm bỏ qua')}
            </Button>
          )}
        </div>
      )}
      {hints > 0 && !finished && (
        <div className="space-y-2">
          {hintList.slice(0, hints).map((h, i) => (
            <div key={i} className="flex gap-2 rounded-lg bg-accent/10 p-3 text-sm">
              <Lightbulb className="mt-0.5 size-4 shrink-0 text-accent" />
              <RichText text={h} />
            </div>
          ))}
        </div>
      )}
      {err && <div className="text-sm text-danger">{err}</div>}
      {check && !st.solved && (
        <div className="space-y-2">
          <ConsoleView result={check.run} running={false} />
          {!check.run.compileErrors.length &&
            check.tests.map((t, i) => (
              <div
                key={i}
                className={cx(
                  'rounded-lg border px-3 py-2 text-xs',
                  t.passed ? 'border-success/40' : 'border-warning/50',
                )}
              >
                <span className="font-medium">
                  {t.passed ? '✓' : '✗'} {L(`Test ${i + 1}`, `Kiểm tra ${i + 1}`)}
                  {t.hidden ? L(' (hidden)', ' (ẩn)') : ''}
                </span>
                {!t.passed && !t.hidden && (
                  <div className="mt-1 grid gap-2 sm:grid-cols-2">
                    <div>
                      <div className="text-muted">{L('Expected', 'Cần in')}</div>
                      <pre className="font-mono whitespace-pre-wrap">{t.expected}</pre>
                    </div>
                    <div>
                      <div className="text-muted">{L('Your program printed', 'Chương trình của bạn in')}</div>
                      <pre className="font-mono whitespace-pre-wrap">{t.actual || '∅'}</pre>
                    </div>
                  </div>
                )}
              </div>
            ))}
          {ctx.aiAvailable && !finished && (
            <Button
              size="sm"
              variant="ghost"
              icon={<Bot className="size-4" />}
              loading={aiLoading}
              onClick={() => void askAi()}
            >
              {L('Ask the AI tutor why', 'Hỏi gia sư AI vì sao sai')}
            </Button>
          )}
          {ai && (
            <div className="space-y-1 rounded-lg border border-accent/30 bg-accent/5 p-3 text-sm">
              <RichText text={ai.explanationVi} />
              <div className="font-medium text-accent">👉 {ai.hint}</div>
            </div>
          )}
        </div>
      )}
      {(st.solved || st.revealed) && (
        <Feedback ok={st.solved} streak={ctx.streak}>
          <RichText text={step.explanation} />
        </Feedback>
      )}
      {st.skipped && (
        <div className="rounded-lg bg-surface-2 p-3 text-sm text-muted">
          {L('Skipped – install Java later to practise this step.', 'Đã bỏ qua – cài Java sau để luyện bước này.')}
        </div>
      )}
    </div>
  )
}

export function StepView({ step, ctx, state, onState }: Props<CodeStep>) {
  switch (step.kind) {
    case 'explain':
      return <ExplainView step={step} ctx={ctx} state={state} onState={onState} />
    case 'predict':
      return <PredictView step={step} ctx={ctx} state={state} onState={onState} />
    case 'quiz':
      return <QuizView step={step} ctx={ctx} state={state} onState={onState} />
    case 'order':
      return <OrderView step={step} ctx={ctx} state={state} onState={onState} />
    case 'fill':
      return <FillView step={step} ctx={ctx} state={state} onState={onState} />
    case 'fix':
      return <CodeTask kind="fix" step={step} ctx={ctx} state={state} onState={onState} />
    case 'write':
      return <CodeTask kind="write" step={step} ctx={ctx} state={state} onState={onState} />
  }
}

/** The learner may move on: explanations always, practice steps once solved, revealed or skipped. */
export const canContinue = (step: CodeStep, s: StepState | undefined): boolean =>
  step.kind === 'explain' || !!(s && (s.solved || s.revealed || s.skipped))

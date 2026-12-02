// Small building blocks of the Code module: lesson text, the console (output, errors explained in Vietnamese,
// input box), the Java runtime card and the feedback banner.
import { CheckCircle2, Coffee, Download, Loader2, RefreshCw, Sparkles, TerminalSquare, XCircle } from 'lucide-react'
import { Fragment, type ReactNode } from 'react'
import { Button, Card, ProgressBar, cx } from '@/components/ui'
import { useL } from '@/i18n'
import { describeRun, explainCompileError, explainRuntimeError } from '../../shared/explain'
import type { JavaRuntimeStatus, RunResult } from '../../shared/types'

// ---------- text ----------
function inline(text: string): ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g).map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**')) return <strong key={i}>{part.slice(2, -2)}</strong>
    if (part.startsWith('`') && part.endsWith('`'))
      return (
        <code key={i} className="rounded bg-surface-3 px-1 py-px font-mono text-[0.9em]">
          {part.slice(1, -1)}
        </code>
      )
    return <Fragment key={i}>{part}</Fragment>
  })
}

/** Paragraphs (blank line), `- ` bullets, **bold** and `code`. */
export function RichText({ text, className }: { text: string; className?: string }) {
  const blocks = text.trim().split(/\n\s*\n/)
  return (
    <div className={cx('space-y-2 leading-relaxed', className)}>
      {blocks.map((b, i) => {
        const lines = b.split('\n')
        if (lines.every((l) => /^\s*- /.test(l)))
          return (
            <ul key={i} className="list-disc space-y-1 pl-5">
              {lines.map((l, j) => (
                <li key={j}>{inline(l.replace(/^\s*- /, ''))}</li>
              ))}
            </ul>
          )
        return (
          <p key={i}>
            {lines.map((l, j) => (
              <Fragment key={j}>
                {j > 0 && <br />}
                {inline(l)}
              </Fragment>
            ))}
          </p>
        )
      })}
    </div>
  )
}

// ---------- console ----------
/** Output of a run, with compile/runtime errors translated into plain Vietnamese under the original text. */
export function ConsoleView({ result, running }: { result: RunResult | null; running: boolean }) {
  const L = useL()
  if (running)
    return (
      <div className="flex items-center gap-2 rounded-xl bg-[#14161c] p-4 font-mono text-sm text-[#c8ccd4]">
        <Loader2 className="size-4 animate-spin" /> {L('Compiling and running…', 'Đang biên dịch và chạy…')}
      </div>
    )
  if (!result) return null
  const rt = !result.compileErrors.length ? explainRuntimeError(result.stderr) : null
  return (
    <div
      className="overflow-hidden rounded-xl bg-[#14161c] font-mono text-sm text-[#e6e6e6]"
      data-testid="code-console"
    >
      <div className="flex items-center gap-2 border-b border-white/10 px-4 py-1.5 text-xs text-[#8b93a1]">
        <TerminalSquare className="size-3.5" /> Console
        <span className="ml-auto">{(result.ms / 1000).toFixed(1)}s</span>
      </div>
      <div className="max-h-72 space-y-3 overflow-auto p-4">
        {result.compileErrors.length > 0 ? (
          result.compileErrors.map((e, i) => (
            <div key={i}>
              <div className="text-[#ff7b72]">
                {e.line ? `Main.java:${e.line}: ` : ''}error: {e.message}
              </div>
              {explainCompileError(e) && (
                <div className="mt-1 font-sans text-[13px] text-[#f0c674]">💡 {explainCompileError(e)}</div>
              )}
            </div>
          ))
        ) : (
          <>
            {result.stdout ? (
              <pre className="whitespace-pre-wrap">{result.stdout}</pre>
            ) : (
              !rt &&
              !result.timedOut && (
                <div className="text-[#8b93a1] italic">
                  {L('(the program printed nothing)', '(chương trình không in ra gì)')}
                </div>
              )
            )}
            {rt && (
              <div>
                <pre className="whitespace-pre-wrap text-[#ff7b72]">
                  {rt.title}
                  {rt.line ? ` (dòng ${rt.line})` : ''}
                </pre>
                {rt.vi && <div className="mt-1 font-sans text-[13px] text-[#f0c674]">💡 {rt.vi}</div>}
              </div>
            )}
            {result.timedOut && (
              <div className="font-sans text-[13px] text-[#f0c674]">
                ⏱{' '}
                {L(
                  'Stopped after 10 seconds: an endless loop, or the program is waiting for input?',
                  'Đã dừng sau 10 giây: có vòng lặp vô tận, hoặc chương trình đang chờ nhập dữ liệu?',
                )}
              </div>
            )}
            {result.truncated && (
              <div className="font-sans text-[13px] text-[#f0c674]">
                {L('Output cut off (too long).', 'Kết quả quá dài nên đã bị cắt bớt.')}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  )
}

export function problemText(r: RunResult): string {
  return describeRun(r)
}

// ---------- runtime ----------
const mb = (b: number | null) => (b ? `${Math.round(b / 1048576)} MB` : '')

/** Java runtime status with the one-time install button. `compact` for inside a lesson. */
export function RuntimeCard({
  status,
  onInstall,
  onRefresh,
  compact,
}: {
  status: JavaRuntimeStatus
  onInstall: () => void
  onRefresh: () => void
  compact?: boolean
}) {
  const L = useL()
  if (status.state === 'ready' && compact) return null
  const body = (() => {
    switch (status.state) {
      case 'checking':
        return (
          <div className="flex items-center gap-2 text-sm text-muted">
            <Loader2 className="size-4 animate-spin" /> {L('Looking for Java…', 'Đang tìm Java trên máy…')}
          </div>
        )
      case 'ready':
        return (
          <div className="flex items-center gap-2 text-sm">
            <CheckCircle2 className="size-4 text-success" />
            {status.source === 'system'
              ? L(`Java ${status.version} found on this PC`, `Dùng Java ${status.version} có sẵn trên máy`)
              : L(`Java ${status.version} installed`, `Đã cài Java ${status.version}`)}
          </div>
        )
      case 'installing':
        return (
          <div className="space-y-2">
            <div className="text-sm">
              {status.phase === 'download'
                ? L(
                    `Downloading Java… ${status.percent ?? 0}% of ${mb(status.downloadBytes)}`,
                    `Đang tải Java… ${status.percent ?? 0}% / ${mb(status.downloadBytes)}`,
                  )
                : status.phase === 'verify'
                  ? L('Checking the download…', 'Đang kiểm tra file tải về…')
                  : L('Unpacking…', 'Đang giải nén…')}
            </div>
            <ProgressBar value={status.phase === 'download' ? (status.percent ?? 0) : 100} max={100} />
          </div>
        )
      case 'missing':
      case 'error':
        return (
          <div className="space-y-3">
            <p className="text-sm text-muted">
              {status.error ??
                L(
                  `To run programs, B&T English needs Java (OpenJDK 21 from Adoptium, about ${mb(status.downloadBytes)}, downloaded once). Exercises that do not run code work without it.`,
                  `Để chạy chương trình, B&T English cần Java (OpenJDK 21 của Adoptium, khoảng ${mb(status.downloadBytes)}, chỉ tải một lần). Các bài không cần chạy code vẫn làm được ngay.`,
                )}
            </p>
            <div className="flex flex-wrap gap-2">
              <Button
                variant="primary"
                size="sm"
                icon={<Download className="size-4" />}
                onClick={onInstall}
                data-testid="code-install-java"
              >
                {status.state === 'error' ? L('Try again', 'Thử lại') : L('Install Java', 'Cài Java')}
              </Button>
              <Button size="sm" icon={<RefreshCw className="size-4" />} onClick={onRefresh}>
                {L('I installed a JDK myself', 'Tôi đã tự cài JDK')}
              </Button>
            </div>
          </div>
        )
    }
  })()
  return (
    <Card className={cx(compact ? 'p-4' : '')} data-testid="code-runtime">
      <div className="flex items-start gap-3">
        <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-accent/15 text-accent">
          <Coffee className="size-5" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="mb-1 font-medium">{L('Java runtime', 'Bộ chạy Java')}</div>
          {body}
        </div>
      </div>
    </Card>
  )
}

// ---------- feedback ----------
const PRAISE = ['Chuẩn luôn!', 'Tuyệt vời!', 'Đúng rồi!', 'Quá đỉnh!', 'Chính xác!', 'Làm tốt lắm!']

export function Feedback({ ok, streak, children }: { ok: boolean; streak?: number; children?: ReactNode }) {
  const L = useL()
  return (
    <div
      role="status"
      data-testid={ok ? 'code-feedback-ok' : 'code-feedback-wrong'}
      className={cx(
        'rounded-xl border p-4 text-sm',
        ok ? 'border-success/40 bg-success/10' : 'border-warning/40 bg-warning/10',
      )}
    >
      <div className="mb-1 flex items-center gap-2 font-semibold">
        {ok ? <CheckCircle2 className="size-4 text-success" /> : <XCircle className="size-4 text-warning" />}
        {ok ? PRAISE[(streak ?? 0) % PRAISE.length] : L('Not quite – try again!', 'Chưa đúng – thử lại nhé!')}
        {ok && (streak ?? 0) >= 3 && (
          <span className="ml-auto inline-flex items-center gap-1 text-accent">
            <Sparkles className="size-4" /> {L(`${streak} in a row`, `${streak} câu đúng liên tiếp`)}
          </span>
        )}
      </div>
      {children}
    </div>
  )
}

// Thành phần nhỏ của mode Code: văn bản bài học và thẻ runtime Java
import { CheckCircle2, Coffee, Download, Loader2, RefreshCw } from 'lucide-react'
import { Fragment, type ReactNode } from 'react'
import { Button, Card, ProgressBar, cx } from '@/components/ui'
import { useL } from '@/i18n'
import type { JavaRuntimeStatus } from '../../shared/types'

// Tô đậm và mã trong một dòng
function inline(text: string): ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g).map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**')) return <strong key={i}>{part.slice(2, -2)}</strong>
    if (part.startsWith('`') && part.endsWith('`'))
      return (
        <code key={i} className="rounded-control bg-surface-3 px-1 py-px font-code text-[0.9em]">
          {part.slice(1, -1)}
        </code>
      )
    return <Fragment key={i}>{part}</Fragment>
  })
}

// Đoạn văn (dòng trống), gạch đầu dòng, **đậm** và `mã`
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

const mb = (b: number | null) => (b ? `${Math.round(b / 1048576)} MB` : '')

// Trạng thái runtime Java kèm nút cài một lần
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
  if (compact) return <RuntimeStrip status={status} onInstall={onInstall} onRefresh={onRefresh} />
  const body = (() => {
    switch (status.state) {
      case 'checking':
        return (
          <div className="flex items-center gap-2 text-body text-muted">
            <Loader2 className="size-4 animate-spin" /> {L('Looking for Java…', 'Đang tìm Java trên máy…')}
          </div>
        )
      case 'ready':
        return (
          <div className="flex items-center gap-2 text-body">
            <CheckCircle2 className="size-4 text-success" />
            {status.source === 'system'
              ? L(`Java ${status.version} found on this PC`, `Dùng Java ${status.version} có sẵn trên máy`)
              : L(`Java ${status.version} installed`, `Đã cài Java ${status.version}`)}
          </div>
        )
      case 'installing':
        return (
          <div className="space-y-2">
            <div className="text-body">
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
            <p className="text-body text-muted">
              {status.error ??
                L(
                  `To run programs, B&T English needs Java (OpenJDK 21 from Adoptium, about ${mb(status.downloadBytes)}, downloaded once). Exercises that do not run code work without it.`,
                  `Để chạy chương trình, B&T English cần Java (OpenJDK 21 của Adoptium, khoảng ${mb(status.downloadBytes)}, chỉ tải một lần). Các bài không cần chạy code vẫn làm được ngay.`,
                )}
            </p>
            <div className="flex flex-wrap gap-2">
              {/* Trang Hôm nay: nút thường (nút chính duy nhất là thẻ Việc tiếp theo, d-code-03) */}
              <Button
                variant="secondary"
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
    <Card padding={compact ? 'sm' : 'md'} data-testid="code-runtime">
      <div className="flex items-start gap-3">
        <div className="flex size-9 shrink-0 items-center justify-center rounded-control bg-accent/15 text-accent">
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

// Lý do nút "Chạy kiểm tra" đang khóa, theo trạng thái Java (null khi chạy được)
export function runtimeBlockReason(status: JavaRuntimeStatus, L: ReturnType<typeof useL>): string | null {
  switch (status.state) {
    case 'ready':
      return null
    case 'checking':
      return L('Looking for Java…', 'Đang tìm Java trên máy…')
    case 'installing':
      return L('Java is being installed', 'Đang cài Java')
    default:
      return L('Needs Java to run', 'Cần cài Java để chạy')
  }
}

// Dải mảnh phía trên trình soạn trong bài tập (d-code-02): một dòng trạng thái Java kèm nút cài, thay thẻ
// "Bộ chạy Java" chen giữa trình soạn và hàng nút chạy. Java đã sẵn sàng thì không hiện gì.
export function RuntimeStrip({
  status,
  onInstall,
  onRefresh,
}: {
  status: JavaRuntimeStatus
  onInstall: () => void
  onRefresh: () => void
}) {
  const L = useL()
  if (status.state === 'ready') return null
  const needsJava = status.state === 'missing' || status.state === 'error'
  return (
    <div
      className={cx(
        'flex shrink-0 flex-wrap items-center gap-x-3 gap-y-2 rounded-card border px-3 py-2 text-body',
        needsJava ? 'border-warning/40 bg-warning/5' : 'border-line bg-surface',
      )}
      data-testid="code-runtime"
    >
      {status.state === 'checking' || status.state === 'installing' ? (
        <Loader2 className="size-4 shrink-0 animate-spin text-muted" />
      ) : (
        <Coffee className="size-4 shrink-0 text-warning" />
      )}
      <span className="min-w-0 flex-1">
        {status.state === 'checking'
          ? L('Looking for Java…', 'Đang tìm Java trên máy…')
          : status.state === 'installing'
            ? status.phase === 'download'
              ? L(
                  `Downloading Java… ${status.percent ?? 0}% of ${mb(status.downloadBytes)}`,
                  `Đang tải Java… ${status.percent ?? 0}% / ${mb(status.downloadBytes)}`,
                )
              : status.phase === 'verify'
                ? L('Checking the download…', 'Đang kiểm tra file tải về…')
                : L('Unpacking…', 'Đang giải nén…')
            : (status.error ??
              L(
                `Running the tests needs Java (${mb(status.downloadBytes) || 'about 200 MB'}, one download).`,
                `Cần cài Java (${mb(status.downloadBytes) || 'khoảng 200 MB'}) để chạy kiểm tra.`,
              ))}
      </span>
      {status.state === 'installing' && (
        <ProgressBar className="w-32" value={status.phase === 'download' ? (status.percent ?? 0) : 100} max={100} />
      )}
      {needsJava && (
        <span className="flex shrink-0 gap-2">
          {/* Trong bài tập, cài Java là việc phải làm trước khi chạy nên là nút chính (d-code-03); nút "Chạy kiểm tra"
              lúc này đang khóa nên màn vẫn chỉ có một nút chính bấm được */}
          <Button
            size="sm"
            variant="primary"
            icon={<Download className="size-4" />}
            onClick={onInstall}
            data-testid="code-install-java"
          >
            {status.state === 'error' ? L('Try again', 'Thử lại') : L('Install Java', 'Cài Java')}
          </Button>
          <Button size="sm" variant="ghost" icon={<RefreshCw className="size-4" />} onClick={onRefresh}>
            {L('I installed a JDK myself', 'Tôi đã tự cài JDK')}
          </Button>
        </span>
      )}
    </div>
  )
}

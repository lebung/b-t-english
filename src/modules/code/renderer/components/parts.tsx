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
  if (status.state === 'ready' && compact) return null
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
              {/* Trang Hôm nay: nút thường (nút chính duy nhất là thẻ Việc tiếp theo, d-code-03); trong bài tập
                  (compact) cài Java là việc phải làm trước khi chạy nên vẫn là nút chính */}
              <Button
                variant={compact ? 'primary' : 'secondary'}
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

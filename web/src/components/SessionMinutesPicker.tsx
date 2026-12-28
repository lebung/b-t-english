// Bộ chọn 10 / 20 / 40 phút cho buổi học trên điện thoại (mỗi nút tối thiểu 44px).
// Không dùng data-variant="primary" để trang Hôm nay luôn giữ đúng một nút chính.
import { SESSION_MINUTES, type SessionMinutes } from '@shared/session'
import { SESSION_UI_TEXT } from '@shared/sessionUi'
import { cx } from './ui'
import { useApp } from '../store'

export function SessionMinutesPicker({
  value,
  onChange,
  disabled,
  tone = 'surface',
  className,
}: {
  value: SessionMinutes
  onChange: (minutes: SessionMinutes) => void
  disabled?: boolean
  tone?: 'stage' | 'surface'
  className?: string
}) {
  const lang = useApp((s) => s.lang)
  const T = SESSION_UI_TEXT[lang]
  const onStage = tone === 'stage'

  return (
    <div
      role="group"
      aria-label={T.minutesLabel}
      data-testid="session-minutes"
      className={cx(
        'inline-flex max-w-full flex-wrap items-center gap-0.5 rounded-control p-0.5',
        onStage ? 'border border-stage-ink/20 bg-stage-2' : 'border border-line bg-surface-2',
        className,
      )}
    >
      {SESSION_MINUTES.map((m) => {
        const active = m === value
        return (
          <button
            key={m}
            type="button"
            disabled={disabled}
            aria-pressed={active}
            data-testid={`session-minutes-${m}`}
            onClick={() => m !== value && onChange(m)}
            className={cx(
              'inline-flex min-h-11 min-w-16 items-center justify-center rounded-control px-2.5 text-caption font-semibold tabular-nums transition-colors disabled:opacity-50',
              onStage
                ? active
                  ? 'bg-stage-ink text-stage'
                  : 'text-stage-muted active:bg-stage-ink/15 active:text-stage-ink'
                : active
                  ? 'bg-accent text-accent-ink'
                  : 'text-muted active:bg-surface-3 active:text-text',
            )}
          >
            {T.minutesOpt(m)}
          </button>
        )
      })}
    </div>
  )
}

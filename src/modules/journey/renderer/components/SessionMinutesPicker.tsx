// Bộ chọn 10 / 20 / 40 phút cho buổi học (dùng trên thẻ Hôm nay và trang /session).
// Không dùng data-variant="primary" để màn Hôm nay luôn giữ đúng một nút chính.
import { SESSION_MINUTES, type SessionMinutes } from '@shared/session'
import { SESSION_UI_TEXT } from '@shared/sessionUi'
import { useLang } from '@/lib/store'
import { cx } from '@/components/ui'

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
  const lang = useLang()
  const T = SESSION_UI_TEXT[lang]
  const onStage = tone === 'stage'

  return (
    <div
      role="group"
      aria-label={T.minutesLabel}
      data-testid="session-minutes"
      className={cx(
        'inline-flex shrink-0 items-center gap-0.5 rounded-control p-0.5',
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
              'inline-flex h-8 min-w-16 items-center justify-center rounded-control px-2.5 text-caption font-semibold tabular-nums transition-colors disabled:opacity-50',
              onStage
                ? active
                  ? 'bg-stage-ink text-stage'
                  : 'text-stage-muted hover:bg-stage-ink/10 hover:text-stage-ink'
                : active
                  ? 'bg-accent text-accent-ink'
                  : 'text-muted hover:bg-surface-3 hover:text-text',
            )}
          >
            {T.minutesOpt(m)}
          </button>
        )
      })}
    </div>
  )
}

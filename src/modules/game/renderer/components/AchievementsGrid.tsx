// Thành tích: đã đạt, sắp đạt, chưa mở (ô nhỏ); màu bậc chỉ khi đã đạt
import { Lock, Trophy } from 'lucide-react'
import { useMemo } from 'react'
import type { Achievement } from '@shared/types'
import { EmptyState, ErrorState, LoadingBlock, cx } from '@/components/ui'
import { useFormat, useL, useTx } from '@/i18n'
import type { ApiError } from '@/lib/api'
import { resolveAchievementIcon } from '../lib/achievementIcons'
import { achievementProgressText, groupAchievements } from '../lib/meta'
import { FirstStudyButton } from '@/components/learning'

// Màu theo bậc: màu huy chương là màu minh hoạ
const TIERS: Record<Achievement['tier'], { label: { en: string; vi: string }; ring: string; text: string }> = {
  bronze: {
    label: { en: 'Bronze', vi: 'Đồng' },
    ring: '#b87333',
    text: '#e2a26b',
  },
  silver: {
    label: { en: 'Silver', vi: 'Bạc' },
    ring: '#a0a7b4',
    text: '#c9cfdb',
  },
  gold: {
    label: { en: 'Gold', vi: 'Vàng' },
    ring: '#d4a017',
    text: '#f5c84c',
  },
  legend: {
    label: { en: 'Legend', vi: 'Huyền thoại' },
    ring: 'var(--accent)',
    text: 'var(--accent-2)',
  },
}

// Vòng huy hiệu: màu bậc chỉ khi đã đạt; chưa đạt là vòng xám rõ ràng
function Crest({ a, size }: { a: Achievement; size: 'md' | 'sm' }) {
  const Icon = resolveAchievementIcon(a.icon)
  const unlocked = !!a.unlockedAt
  const tier = TIERS[a.tier] ?? TIERS.bronze
  return (
    <div className="relative shrink-0">
      <div
        className={cx(
          'flex items-center justify-center rounded-full p-[3px]',
          size === 'md' ? 'size-12' : 'size-10',
          !unlocked && 'bg-line-strong',
        )}
        style={unlocked ? { background: tier.ring } : undefined}
      >
        <div className="flex size-full items-center justify-center rounded-full bg-surface">
          <Icon
            className={size === 'md' ? 'size-5' : 'size-4'}
            style={{ color: unlocked ? tier.text : 'var(--faint)' }}
            aria-hidden
          />
        </div>
      </div>
      {!unlocked && (
        <span className="absolute -right-1 -bottom-1 flex size-5 items-center justify-center rounded-full border border-line bg-surface-2">
          <Lock className="size-2.5 text-muted" aria-hidden />
        </span>
      )}
    </div>
  )
}

// Thẻ thành tích đầy đủ (đã đạt hoặc sắp đạt): một hàng ngang, không cao như lưới cũ
function AchievementCard({ a }: { a: Achievement }) {
  const L = useL()
  const tx = useTx()
  const fmt = useFormat()
  const unlocked = !!a.unlockedAt
  const tier = TIERS[a.tier] ?? TIERS.bronze
  return (
    <li
      className={cx(
        'flex min-w-0 items-start gap-3 rounded-card border p-3',
        unlocked ? 'border-line-strong bg-surface-2/70' : 'border-line bg-surface',
      )}
      data-testid={`achievement-${a.key}`}
      data-unlocked={unlocked ? 'true' : 'false'}
      aria-label={`${tx({ en: a.title, vi: a.titleVi })} – ${tx(tier.label)} – ${unlocked ? L('unlocked', 'đã mở khóa') : L('locked', 'chưa mở khóa')}`}
    >
      <Crest a={a} size="md" />
      <div className="min-w-0 flex-1">
        <div className="text-body leading-tight font-semibold">{tx({ en: a.title, vi: a.titleVi })}</div>
        <div className="mt-0.5 text-caption leading-snug text-muted">
          {tx({ en: a.description, vi: a.descriptionVi })}
        </div>
        {unlocked ? (
          <div className="mt-1.5 text-caption text-muted">
            <span className="font-semibold" style={{ color: tier.text }}>
              {tx(tier.label)}
            </span>{' '}
            · {fmt.date(a.unlockedAt as string, { day: 'numeric', month: 'short', year: 'numeric' })}
          </div>
        ) : (
          <div className="mt-2 flex items-center gap-2">
            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-3">
              <div className="h-full rounded-full bg-accent" style={{ width: `${Math.round(a.progress * 100)}%` }} />
            </div>
            <span className="shrink-0 text-caption text-muted tabular-nums" data-testid="achievement-progress">
              {tx(achievementProgressText(a, (n) => fmt.number(n)))}
            </span>
          </div>
        )}
      </div>
    </li>
  )
}

// Huy hiệu chưa mở dạng ô nhỏ: chi tiết trong chú thích (title) và nhãn đọc màn hình
function LockedTile({ a }: { a: Achievement }) {
  const L = useL()
  const tx = useTx()
  const fmt = useFormat()
  const tier = TIERS[a.tier] ?? TIERS.bronze
  const detail = `${tx({ en: a.description, vi: a.descriptionVi })} · ${tx(achievementProgressText(a, (n) => fmt.number(n)))} · ${tx(tier.label)}`
  return (
    <li
      className="flex min-w-0 flex-col items-center gap-1.5 rounded-card p-2 text-center hover:bg-surface-2"
      data-testid={`achievement-${a.key}`}
      data-unlocked="false"
      title={detail}
      tabIndex={0}
      aria-label={`${tx({ en: a.title, vi: a.titleVi })} – ${L('locked', 'chưa mở khóa')} – ${detail}`}
    >
      <Crest a={a} size="sm" />
      <span className="line-clamp-2 text-caption leading-snug text-muted">{tx({ en: a.title, vi: a.titleVi })}</span>
    </li>
  )
}

// Thành tích: đã đạt trước, rồi sắp đạt, các huy hiệu chưa mở còn lại thu thành lưới ô nhỏ (PLAN 4.3)
export function AchievementsGrid({
  data,
  error,
  loading,
  onRetry,
}: {
  data: Achievement[] | undefined
  error: ApiError | null
  loading: boolean
  onRetry: () => void
}) {
  const L = useL()
  const groups = useMemo(() => groupAchievements(data ?? []), [data])

  if (error && !data) return <ErrorState error={error} onRetry={onRetry} />
  if (!data) return loading ? <LoadingBlock rows={2} /> : null
  const total = data.length
  const sub = 'mb-2 text-body font-semibold text-muted'

  return (
    <div data-testid="achievements" className="@container space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-body font-semibold text-muted tabular-nums" data-testid="achievements-count">
          {L(`${groups.unlocked.length}/${total} unlocked`, `Đã đạt ${groups.unlocked.length}/${total}`)}
        </p>
        <div className="flex items-center gap-3 text-caption text-muted">
          {(Object.keys(TIERS) as Achievement['tier'][]).map((t) => (
            <span key={t} className="inline-flex items-center gap-1.5">
              <span className="size-2.5 rounded-full" style={{ background: TIERS[t].ring }} />
              {L(TIERS[t].label.en, TIERS[t].label.vi)}
            </span>
          ))}
        </div>
      </div>

      {groups.unlocked.length === 0 && groups.near.length === 0 ? (
        <EmptyState
          icon={<Trophy />}
          title={L('No badges yet', 'Chưa có huy hiệu')}
          body={L(
            'Finish a lesson, save words or keep a streak to earn your first badge.',
            'Hoàn thành bài học, lưu từ hoặc giữ chuỗi ngày học để nhận huy hiệu đầu tiên.',
          )}
          action={<FirstStudyButton />}
        />
      ) : (
        <>
          {groups.unlocked.length > 0 && (
            <div>
              <ul className="grid gap-3 @xl:grid-cols-2 @4xl:grid-cols-3" data-testid="achievements-unlocked">
                {groups.unlocked.map((a) => (
                  <AchievementCard key={a.key} a={a} />
                ))}
              </ul>
            </div>
          )}
          {groups.near.length > 0 && (
            <div>
              <h3 className={sub}>{L('Almost there', 'Sắp đạt')}</h3>
              <ul className="grid gap-3 @xl:grid-cols-2 @4xl:grid-cols-3" data-testid="achievements-near">
                {groups.near.map((a) => (
                  <AchievementCard key={a.key} a={a} />
                ))}
              </ul>
            </div>
          )}
        </>
      )}

      {groups.rest.length > 0 && (
        <div>
          <h3 className={sub}>{L(`Not yet unlocked (${groups.rest.length})`, `Chưa mở (${groups.rest.length})`)}</h3>
          <ul
            className="grid grid-cols-4 gap-1 @xl:grid-cols-6 @4xl:grid-cols-8 @6xl:grid-cols-10"
            data-testid="achievements-locked"
          >
            {groups.rest.map((a) => (
              <LockedTile key={a.key} a={a} />
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}

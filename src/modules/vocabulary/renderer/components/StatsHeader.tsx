// Thống kê sổ từ và dự báo ôn 14 ngày (cột SVG tự vẽ)
import { Brain, CalendarDays, Flame, Layers, Repeat, Sprout, Target, TriangleAlert } from 'lucide-react'
import type { VocabStats } from '@shared/types'
import { ChartText, StatTile, useElementWidth } from '@/components/ui'
import { useFormat, useL } from '@/i18n'
import { forecastBars } from '../lib/practice'

// Các ô thống kê sổ từ
export function StatsHeader({ stats }: { stats: VocabStats }) {
  const L = useL()
  const fmt = useFormat()
  return (
    <div className="grid gap-3 xl:grid-cols-[1fr_320px]" data-testid="vocab-stats">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatTile icon={<Layers />} label={L('Words', 'Số từ')} value={fmt.number(stats.total)} />
        <StatTile
          icon={<Target />}
          label={L('Due now', 'Đến hạn')}
          value={fmt.number(stats.dueNow)}
          sub={L(`${stats.dueToday} due today`, `${stats.dueToday} từ trong hôm nay`)}
        />
        <StatTile icon={<Sprout />} label={L('Learning', 'Đang học')} value={fmt.number(stats.learning)} />
        <StatTile
          icon={<Brain />}
          label={L('Mature', 'Nhớ lâu')}
          value={fmt.number(stats.mature)}
          sub={L('interval ≥ 21 days', 'khoảng ôn ≥ 21 ngày')}
        />
        <StatTile icon={<TriangleAlert />} label={L('Difficult', 'Khó nhớ')} value={fmt.number(stats.difficult)} />
        <StatTile
          icon={<Flame />}
          label={L('Retention', 'Tỉ lệ nhớ')}
          value={stats.total ? `${Math.round(stats.averageRetention * 100)}%` : '–'}
          sub={L('average recall chance', 'xác suất nhớ trung bình')}
        />
        <StatTile
          icon={<Repeat />}
          label={L('Reviews today', 'Lượt ôn hôm nay')}
          value={fmt.number(stats.reviewsToday)}
        />
        <StatTile
          icon={<CalendarDays />}
          label={L('Next 7 days', '7 ngày tới')}
          value={fmt.number(stats.forecast.slice(0, 7).reduce((s, f) => s + f.count, 0))}
          sub={L('cards to review', 'thẻ cần ôn')}
        />
      </div>
      <ForecastChart forecast={stats.forecast} />
    </div>
  )
}

// Biểu đồ cột dự báo số thẻ đến hạn
function ForecastChart({ forecast }: { forecast: VocabStats['forecast'] }) {
  const L = useL()
  const fmt = useFormat()
  // Vẽ 1:1 theo bề rộng thật: số trên cột và nhãn ngày là caption 12px, có lề trên nên số không bị cắt
  const { ref, width: W } = useElementWidth<HTMLDivElement>(280)
  const H = 112
  const TOP = 18
  const BOTTOM = 20
  const days = forecast.slice(0, 14)
  const bars = forecastBars(days, H - TOP - BOTTOM)
  const gap = 4
  const bw = days.length ? (W - gap * (days.length - 1)) / days.length : 0
  const total = days.reduce((s, d) => s + d.count, 0)
  return (
    <div className="rounded-card border border-line bg-surface p-4" data-testid="vocab-forecast">
      <div className="mb-2 flex items-center justify-between text-caption font-semibold text-muted">
        <span>{L('14-day forecast', 'Dự báo 14 ngày')}</span>
        <span className="font-normal normal-case">{L(`${total} reviews`, `${total} lượt ôn`)}</span>
      </div>
      <div ref={ref}>
        {days.length ? (
          <svg
            width={W}
            height={H}
            viewBox={`0 0 ${W} ${H}`}
            className="block"
            role="img"
            aria-label={L('Reviews due per day for the next 14 days', 'Số thẻ đến hạn mỗi ngày trong 14 ngày tới')}
          >
            {bars.map((b, i) => {
              const x = i * (bw + gap)
              const y = H - BOTTOM - b.h
              return (
                <g key={b.date}>
                  <title>{`${fmt.date(b.date)}: ${b.count}`}</title>
                  <rect
                    x={x}
                    y={y}
                    width={bw}
                    height={b.h}
                    rx={3}
                    style={{
                      fill: i === 0 ? 'var(--accent)' : 'var(--accent-2)',
                      opacity: b.count ? (i === 0 ? 1 : 0.7) : 0.25,
                    }}
                  />
                  {b.count > 0 && (
                    <ChartText x={x + bw / 2} y={y - 4} textAnchor="middle">
                      {b.count}
                    </ChartText>
                  )}
                  {(i === 0 || i === 7 || i === days.length - 1) && (
                    <ChartText
                      x={i === 0 ? x : i === days.length - 1 ? x + bw : x + bw / 2}
                      y={H - 4}
                      textAnchor={i === 0 ? 'start' : i === days.length - 1 ? 'end' : 'middle'}
                    >
                      {i === 0 ? L('Today', 'Hôm nay') : fmt.date(b.date, { day: 'numeric', month: 'numeric' })}
                    </ChartText>
                  )}
                </g>
              )
            })}
          </svg>
        ) : (
          <p className="py-8 text-center text-body text-muted">{L('No reviews scheduled.', 'Chưa có lịch ôn.')}</p>
        )}
      </div>
    </div>
  )
}

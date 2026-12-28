import { lazy, useMemo, useState } from 'react'
import { Target } from 'lucide-react'
import { localDateKey, parseDateKey, weekStart } from '@core/dates'
import { MASTERY_PATH } from '@shared/mastery'
import { MASTERY_UI_TEXT, masterySummaryLine } from '@shared/masteryUi'
import { useDay } from '@shared/useDay'
import { BarChart, Card, ErrorState, ListCard, LoadingState, RowLink, Segmented, SectionTitle } from '../components/ui'
import { useT } from '../i18n'
import { useMasteryEngine } from '../lib/useMastery'
import { activities, dailySeries, monthlySeries, sumBuckets, weeklySeries, type Bucket } from '../lib/stats'
import { useApp } from '../store'

type Range = 'day' | 'week' | 'month'
type Metric = 'minutes' | 'words' | 'reviews' | 'xp'

// Nhãn trục: ngày/tháng hoặc tháng viết tắt
function label(range: Range, key: string, lang: 'vi' | 'en'): string {
  if (range === 'month') {
    const m = Number(key.slice(5, 7))
    return lang === 'vi' ? `T${m}` : new Date(2000, m - 1, 1).toLocaleString('en', { month: 'short' })
  }
  const d = parseDateKey(key)
  return `${d.getDate()}/${d.getMonth() + 1}`
}

// Thống kê chi tiết tải khi mở tab (biểu đồ, lịch học, kỹ năng)
const StatsDetail = lazy(() => import('./en/adventure/StatsPage'))

// Tab Tiến độ của Tiếng Anh (PLAN UX Q3, 3.6): một trang thay hai trang Thống kê và Thống kê chi tiết.
// Đầu tab có khối tóm tắt Năng lực dẫn tới /progress (GĐ7, không thêm tab dưới).
export function Stats() {
  return <StatsDetail header={<MasterySummaryLink />} period={<PeriodStats />} />
}

// Khối tóm tắt năng lực nạp chậm qua useMasteryEngine() ở đầu tab Tiến độ
function MasterySummaryLink() {
  const day = useDay()
  const cache = useApp((s) => s.cache)
  const lang = useApp((s) => s.lang)
  const T = MASTERY_UI_TEXT[lang]
  const { engine, failed, retry } = useMasteryEngine()

  const overview = useMemo(() => {
    if (!cache || !day || !engine) return null
    return engine.masteryOf(cache, new Date())
  }, [cache, day, engine])

  if (failed && !engine) {
    return (
      <div className="mb-4" data-testid="stats-mastery-error">
        <ErrorState title={T.loadErrorTitle} message={T.loadErrorOffline} onRetry={retry} retryLabel={T.retryLoadBtn} />
      </div>
    )
  }

  if (!overview) {
    return (
      <div className="mb-4">
        <LoadingState cards={1} lines={1} label={T.loadingLabel} />
      </div>
    )
  }

  return (
    <ListCard className="mb-4" data-testid="stats-mastery-entry">
      <RowLink to={MASTERY_PATH.overview} data-testid="stats-mastery-link">
        <div className="flex items-start gap-3">
          <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-control bg-accent/15 text-accent">
            <Target className="size-4" aria-hidden />
          </span>
          <div className="min-w-0 flex-1 space-y-0.5">
            <div className="text-body font-semibold">{T.statsCardTitle}</div>
            <p className="text-caption text-muted">{masterySummaryLine(overview, lang)}</p>
          </div>
        </div>
      </RowLink>
    </ListCard>
  )
}

// Thống kê theo ngày/tuần/tháng cho từng chỉ số
function PeriodStats() {
  const t = useT()
  const cache = useApp((s) => s.cache)
  const lang = useApp((s) => s.lang)
  const [range, setRange] = useState<Range>('day')
  const [metric, setMetric] = useState<Metric>('minutes')

  const data = useMemo(() => {
    if (!cache) return null
    const acts = activities(cache)
    const today = localDateKey()
    const series: Bucket[] =
      range === 'day'
        ? dailySeries(acts, today, 14)
        : range === 'week'
          ? weeklySeries(acts, today, 8)
          : monthlySeries(acts, today, 6)
    const currentKey = range === 'day' ? today : range === 'week' ? weekStart(today) : today.slice(0, 7)
    return {
      series,
      current: series.find((b) => b.key === currentKey) ?? sumBuckets([]),
      total: sumBuckets(series),
      any: acts.length > 0,
      currentKey,
    }
  }, [cache, range])

  // Chưa có hoạt động: phần trên của trang đã có lời mời học, không lặp lại ở đây
  if (!data || !data.any) return null

  const metrics: { key: Metric; label: string }[] = [
    { key: 'minutes', label: t('stats.minutes') },
    { key: 'words', label: t('stats.words') },
    { key: 'reviews', label: t('stats.reviews') },
    { key: 'xp', label: t('stats.xp') },
  ]
  const rangeTitle = range === 'day' ? t('stats.last14') : range === 'week' ? t('stats.last8w') : t('stats.last6m')

  return (
    <div data-testid="stats-period">
      <SectionTitle>{t('stats.byPeriod')}</SectionTitle>
      <Segmented
        value={range}
        onChange={setRange}
        options={[
          { value: 'day', label: t('stats.day') },
          { value: 'week', label: t('stats.week') },
          { value: 'month', label: t('stats.month') },
        ]}
      />

      <div className="mt-3 grid grid-cols-2 gap-3">
        {metrics.map((m) => (
          <button
            key={m.key}
            onClick={() => setMetric(m.key)}
            className={`rounded-card border bg-surface p-3 text-left shadow-card ${metric === m.key ? 'border-accent' : 'border-line'}`}
            aria-pressed={metric === m.key}
          >
            <div className="text-footnote text-muted">{m.label}</div>
            <div className="mt-0.5 font-mono text-title font-semibold">{data.current[m.key]}</div>
            <div className="font-mono text-caption text-faint">Σ {data.total[m.key]}</div>
          </button>
        ))}
      </div>

      <SectionTitle>
        {metrics.find((m) => m.key === metric)?.label} · {rangeTitle}
      </SectionTitle>
      <Card>
        <BarChart
          data={data.series.map((b) => ({
            label: label(range, b.key, lang),
            value: b[metric],
            highlight: b.key === data.currentKey,
          }))}
          showEvery={range === 'day' ? 3 : 1}
        />
      </Card>
    </div>
  )
}

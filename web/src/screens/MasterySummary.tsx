import { useMemo, type ReactNode } from 'react'
import { Target } from 'lucide-react'
import { MASTERY_PATH } from '@shared/mastery'
import { MASTERY_UI_TEXT, masterySummaryLine } from '@shared/masteryUi'
import { useDay } from '@shared/useDay'
import { ErrorState, ListCard, LoadingState, RowLink } from '../components/ui'
import { useMasteryEngine } from '../lib/useMastery'
import { useApp } from '../store'

// Khối tóm tắt năng lực nạp chậm qua useMasteryEngine() ở đầu tab Tiến độ
export default function MasterySummary(): ReactNode {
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

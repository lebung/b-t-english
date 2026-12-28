// Màn /progress/mistakes (điện thoại): toàn bộ lỗi mở (tối đa 20). Lỗi AI hiện "Không lặp lại x/y bài",
// có nút xóa kèm xác nhận qua mistakeDismissRows.
import { CheckCircle2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { MASTERY_PATH, type Mistake } from '@shared/mastery'
import { MASTERY_UI_TEXT } from '@shared/masteryUi'
import { useDay } from '@shared/useDay'
import { MistakeDetailCard } from '../components/MasteryParts'
import { ConfirmDialog, Empty, ErrorState, LinkButton, LoadingState, Segmented } from '../components/ui'
import { useMasteryEngine } from '../lib/useMastery'
import { useApp } from '../store'

type MistakeFilter = 'all' | 'retry' | 'ai'

export default function ProgressMistakes() {
  const day = useDay()
  const cache = useApp((s) => s.cache)
  const lang = useApp((s) => s.lang)
  const commit = useApp((s) => s.commit)
  const T = MASTERY_UI_TEXT[lang]
  const { engine, failed, retry } = useMasteryEngine()

  const [filter, setFilter] = useState<MistakeFilter>('all')
  const [confirmItem, setConfirmItem] = useState<Mistake | null>(null)

  const overview = useMemo(() => {
    if (!cache || !day || !engine) return null
    return engine.masteryOf(cache, new Date())
  }, [cache, day, engine])

  if (failed && !engine) {
    return (
      <div data-testid="page-progress-mistakes" className="pb-6">
        <ErrorState title={T.loadErrorTitle} message={T.loadErrorOffline} onRetry={retry} retryLabel={T.retryLoadBtn} />
      </div>
    )
  }

  if (!overview) {
    return (
      <div data-testid="page-progress-mistakes" className="pb-6">
        <LoadingState cards={3} label={T.loadingLabel} />
      </div>
    )
  }

  const mistakes = overview.mistakes
  const retryCount = mistakes.filter((m) => m.retry).length
  const aiCount = mistakes.filter((m) => m.source === 'ai').length
  const shown =
    filter === 'retry'
      ? mistakes.filter((m) => m.retry)
      : filter === 'ai'
        ? mistakes.filter((m) => m.source === 'ai')
        : mistakes

  const confirmDismiss = () => {
    if (!confirmItem || !engine) return
    const rows = engine.mistakeDismissRows(useApp.getState().cache, confirmItem.id, new Date())
    if (rows.length) commit(rows)
    setConfirmItem(null)
  }

  return (
    <div data-testid="page-progress-mistakes" className="space-y-4 pb-6">
      <p className="px-1 text-body text-muted">{T.mistakesPageSub}</p>

      {mistakes.length === 0 ? (
        <Empty
          icon={<CheckCircle2 className="size-8" />}
          title={T.mistakesEmptyTitle}
          description={T.mistakesEmptyBody}
          primary={
            <LinkButton to={MASTERY_PATH.overview} variant="primary" size="lg">
              {T.backToProgress}
            </LinkButton>
          }
        />
      ) : (
        <>
          {(retryCount > 0 || aiCount > 0) && (
            <Segmented<MistakeFilter>
              label={T.mistakesPageTitle}
              value={filter}
              onChange={setFilter}
              options={[
                { value: 'all', label: `${T.filterAll} (${mistakes.length})` },
                { value: 'retry', label: `${T.filterRetry} (${retryCount})` },
                { value: 'ai', label: `${T.filterAi} (${aiCount})` },
              ]}
            />
          )}

          {shown.length === 0 ? (
            <Empty description={T.filterEmpty} />
          ) : (
            <div className="space-y-3" data-testid="mistakes-list">
              {shown.map((m) => (
                <MistakeDetailCard
                  key={m.id}
                  mistake={m}
                  today={day}
                  showTopicLink
                  onDismiss={(item) => setConfirmItem(item)}
                />
              ))}
            </div>
          )}

          {aiCount > 0 && <p className="border-t border-line pt-3 text-caption text-muted">{T.aiNote}</p>}
        </>
      )}

      <ConfirmDialog
        open={confirmItem !== null}
        title={T.dismissTitle}
        body={T.dismissBody}
        confirmLabel={T.dismissConfirm}
        cancelLabel={T.dismissCancel}
        danger
        onConfirm={confirmDismiss}
        onCancel={() => setConfirmItem(null)}
      />
    </div>
  )
}

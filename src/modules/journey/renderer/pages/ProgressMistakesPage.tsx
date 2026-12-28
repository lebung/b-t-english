// Trang /progress/mistakes (máy tính): toàn bộ lỗi đang mở (tối đa 20). Lỗi AI hiện "Không lặp lại x/y bài",
// có nút xóa kèm xác nhận qua kênh journey:mistakeDismiss.
import { CheckCircle2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { MASTERY_PATH, type Mistake } from '@shared/mastery'
import { MASTERY_UI_TEXT } from '@shared/masteryUi'
import { useDay } from '@shared/useDay'
import {
  BackLink,
  Button,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  FilterChips,
  LoadingBlock,
  PageHeader,
} from '@/components/ui'
import { api, toApiError, useApi } from '@/lib/api'
import { useApp, useLang } from '@/lib/store'
import { MistakeDetailCard, useOnlineRetry } from '../components/MasteryParts'

type MistakeFilter = 'all' | 'retry' | 'ai'

export default function ProgressMistakesPage() {
  const lang = useLang()
  const T = MASTERY_UI_TEXT[lang]
  const day = useDay()
  const navigate = useNavigate()
  const toast = useApp((s) => s.toast)

  const [filter, setFilter] = useState<MistakeFilter>('all')
  const [confirmItem, setConfirmItem] = useState<Mistake | null>(null)
  const [dismissing, setDismissing] = useState(false)

  // Gọi đúng kênh journey:mastery của GPT
  const query = useApi('journey:mastery', undefined, [day])
  useOnlineRetry(!!query.error, () => void query.reload())
  const mistakes = useMemo(() => query.data?.mistakes ?? [], [query.data])

  const retryCount = useMemo(() => mistakes.filter((m) => m.retry).length, [mistakes])
  const aiCount = useMemo(() => mistakes.filter((m) => m.source === 'ai').length, [mistakes])
  const shown = useMemo(() => {
    if (filter === 'retry') return mistakes.filter((m) => m.retry)
    if (filter === 'ai') return mistakes.filter((m) => m.source === 'ai')
    return mistakes
  }, [mistakes, filter])

  const confirmDismiss = async () => {
    if (!confirmItem) return
    setDismissing(true)
    try {
      await api('journey:mistakeDismiss', { id: confirmItem.id })
      setConfirmItem(null)
      toast({ kind: 'success', title: T.dismissDone })
      await query.reload()
    } catch (err) {
      toast({ kind: 'error', title: toApiError(err).message })
    } finally {
      setDismissing(false)
    }
  }

  return (
    <div data-testid="page-progress-mistakes" className="max-w-4xl space-y-6">
      <PageHeader
        back={{ to: MASTERY_PATH.overview, label: T.backToProgress }}
        title={T.mistakesPageTitle}
        subtitle={T.mistakesPageSub}
      />

      {query.loading && !query.data && (
        <div className="space-y-3">
          <BackLink to={MASTERY_PATH.overview} label={T.backToProgress} className="sr-only" />
          <LoadingBlock rows={4} />
        </div>
      )}

      {query.error && !query.data && <ErrorState error={query.error} onRetry={query.reload} />}

      {query.error && query.data && <ErrorState error={query.error} onRetry={query.reload} compact />}

      {query.data && mistakes.length === 0 && (
        <EmptyState
          icon={<CheckCircle2 />}
          title={T.mistakesEmptyTitle}
          body={T.mistakesEmptyBody}
          action={
            <Button variant="primary" onClick={() => navigate(MASTERY_PATH.overview)}>
              {T.backToProgress}
            </Button>
          }
        />
      )}

      {query.data && mistakes.length > 0 && (
        <>
          {(retryCount > 0 || aiCount > 0) && (
            <FilterChips<MistakeFilter>
              value={filter}
              onChange={setFilter}
              label={T.mistakesPageTitle}
              items={[
                { value: 'all', label: T.filterAll, count: mistakes.length, testId: 'mistakes-filter-all' },
                { value: 'retry', label: T.filterRetry, count: retryCount, testId: 'mistakes-filter-retry' },
                { value: 'ai', label: T.filterAi, count: aiCount, testId: 'mistakes-filter-ai' },
              ]}
            />
          )}

          {shown.length === 0 ? (
            <EmptyState
              title={T.filterEmpty}
              action={
                <Button variant="secondary" onClick={() => setFilter('all')}>
                  {T.filterAll}
                </Button>
              }
            />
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

          {aiCount > 0 && <p className="border-t border-line pt-4 text-caption text-muted">{T.aiNote}</p>}
        </>
      )}

      <ConfirmDialog
        open={confirmItem !== null}
        title={T.dismissTitle}
        body={T.dismissBody}
        confirmLabel={T.dismissConfirm}
        cancelLabel={T.dismissCancel}
        danger
        loading={dismissing}
        confirmTestId="mistake-dismiss-confirm"
        onConfirm={() => void confirmDismiss()}
        onCancel={() => {
          if (!dismissing) setConfirmItem(null)
        }}
      />
    </div>
  )
}

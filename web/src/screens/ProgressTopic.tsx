// Màn /progress/topic/:id (điện thoại): trạng thái và lý do, lỗi còn mở, câu đã làm, nút học lại.
// Đọc `id` từ useParams (đã tự giải mã, không giải mã lần hai).
import { ArrowRight, CheckCircle2, Sparkles } from 'lucide-react'
import { useMemo } from 'react'
import { useParams } from 'react-router-dom'
import { MASTERY_PATH } from '@shared/mastery'
import { formatShortDate, MASTERY_UI_TEXT, masteryNeedText, masterySkillLabel } from '@shared/masteryUi'
import { useDay } from '@shared/useDay'
import { attemptBasisLabel, AttemptOutcomeChip, MasteryStateChip, MistakeDetailCard } from '../components/MasteryParts'
import { StatStrip } from '../components/NextStep'
import { usePageTitle } from '../components/Page'
import {
  Card,
  Chip,
  Empty,
  ErrorState,
  LinkButton,
  ListCard,
  LoadingState,
  NotFoundState,
  Notice,
  SectionTitle,
} from '../components/ui'
import { phoneRoute } from '../lib/routes'
import { useMasteryEngine } from '../lib/useMastery'
import { useApp } from '../store'

export default function ProgressTopic() {
  const { id = '' } = useParams()
  const day = useDay()
  const cache = useApp((s) => s.cache)
  const lang = useApp((s) => s.lang)
  const T = MASTERY_UI_TEXT[lang]
  const { engine, failed, retry } = useMasteryEngine()

  const detail = useMemo(() => {
    if (!cache || !day || !engine || !id) return null
    return engine.masteryTopicOf(cache, id, new Date())
  }, [cache, day, engine, id])

  usePageTitle(detail ? detail.topic.title[lang] : T.pageTitle, { back: MASTERY_PATH.overview })

  if (failed && !engine) {
    return (
      <div data-testid="page-progress-topic" className="pb-6">
        <ErrorState title={T.loadErrorTitle} message={T.loadErrorOffline} onRetry={retry} retryLabel={T.retryLoadBtn} />
      </div>
    )
  }

  if (!engine || !cache) {
    return (
      <div data-testid="page-progress-topic" className="pb-6">
        <LoadingState cards={3} label={T.loadingLabel} />
      </div>
    )
  }

  if (!detail) {
    return (
      <div data-testid="page-progress-topic" className="pb-6">
        <NotFoundState
          title={T.topicNotFoundTitle}
          message={T.topicNotFoundBody}
          backTo={MASTERY_PATH.overview}
          backLabel={T.backToProgress}
        />
      </div>
    )
  }

  const { topic, mistakes, attempts } = detail

  return (
    <div data-testid="page-progress-topic" className="space-y-4 pb-6">
      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <Chip tone="neutral">{masterySkillLabel(topic.skill, lang)}</Chip>
          <MasteryStateChip state={topic.state} />
        </div>
        <h2 className="font-display text-title leading-tight font-semibold [overflow-wrap:anywhere]">
          {topic.title[lang]}
        </h2>
        <p className="text-body text-muted">{masteryNeedText(topic.need, day, lang)}</p>
      </div>

      {topic.to ? (
        <LinkButton
          to={phoneRoute(topic.to)}
          variant="primary"
          size="lg"
          className="w-full"
          icon={<ArrowRight className="size-4" />}
          data-testid="topic-relearn-btn"
        >
          {T.topicRelearn}
        </LinkButton>
      ) : (
        <Notice tone="info">
          <span className="flex items-center gap-2">
            <Sparkles className="size-4 shrink-0" aria-hidden />
            <span>{T.topicRemovedNote}</span>
          </span>
        </Notice>
      )}

      <StatStrip
        items={[
          {
            label: T.topicScore,
            value: topic.answered > 0 ? `${topic.correct}/${topic.answered}` : '–',
          },
          {
            label: T.openMistakes,
            value: topic.openMistakes,
            tone: topic.openMistakes > 0 ? 'danger' : 'success',
          },
          {
            label: T.topicLastAt,
            value: formatShortDate(topic.lastAt, day, lang),
          },
        ]}
      />

      <section>
        <SectionTitle>{`${T.mistakesSectionTitle} (${mistakes.length})`}</SectionTitle>
        {mistakes.length === 0 ? (
          <Card padding="sm">
            <p className="flex items-center gap-2 text-body text-muted">
              <CheckCircle2 className="size-4 shrink-0 text-success" aria-hidden />
              <span>{T.topicMistakesEmpty}</span>
            </p>
          </Card>
        ) : (
          <div className="space-y-3" data-testid="topic-mistakes-list">
            {mistakes.map((m) => (
              <MistakeDetailCard key={m.id} mistake={m} today={day} />
            ))}
          </div>
        )}
      </section>

      <section>
        <SectionTitle>{T.topicAttemptsTitle}</SectionTitle>
        {attempts.length === 0 ? (
          <Empty description={T.topicAttemptsEmpty} />
        ) : (
          <ListCard data-testid="topic-attempts-list">
            {attempts.map((a) => (
              <div key={a.id} className="space-y-1.5 px-4 py-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <AttemptOutcomeChip outcome={a.outcome} />
                    <Chip tone="neutral">{attemptBasisLabel(a.basis, lang)}</Chip>
                    {a.fresh && <Chip tone="accent">{T.freshTag}</Chip>}
                  </div>
                  <span className="text-caption text-faint tabular-nums">{formatShortDate(a.at, day, lang)}</span>
                </div>
                {a.prompt && <p className="text-body text-text [overflow-wrap:anywhere]">{a.prompt}</p>}
              </div>
            ))}
          </ListCard>
        )}
      </section>
    </div>
  )
}

// Trang /progress/topic/:id (máy tính): trạng thái và lý do, lỗi còn mở, lịch sử lượt làm bài gần đây, nút học lại.
// Đọc `id` từ useParams (đã tự giải mã, không giải mã lần hai).
import { ArrowRight, CheckCircle2, Sparkles } from 'lucide-react'
import { useNavigate, useParams } from 'react-router-dom'
import { MASTERY_PATH } from '@shared/mastery'
import { formatShortDate, MASTERY_UI_TEXT, masteryNeedText, masterySkillLabel } from '@shared/masteryUi'
import { useDay } from '@shared/useDay'
import { StatStrip } from '@/components/learning'
import {
  BackLink,
  Badge,
  Button,
  Callout,
  Card,
  EmptyState,
  ErrorState,
  LoadingBlock,
  NotFoundState,
  PageHeader,
  Section,
} from '@/components/ui'
import { useApi } from '@/lib/api'
import { useLang } from '@/lib/store'
import {
  attemptBasisLabel,
  AttemptOutcomeBadge,
  MasteryStateBadge,
  MistakeDetailCard,
  useOnlineRetry,
} from '../components/MasteryParts'

export default function ProgressTopicPage() {
  const { id = '' } = useParams()
  const lang = useLang()
  const T = MASTERY_UI_TEXT[lang]
  const day = useDay()
  const navigate = useNavigate()

  // Gọi đúng kênh journey:masteryTopic của GPT
  const query = useApi('journey:masteryTopic', id ? { id } : null, [id, day])
  useOnlineRetry(!!query.error, () => void query.reload())
  const detail = query.data

  if (!id) {
    return (
      <div data-testid="page-progress-topic" className="max-w-4xl space-y-4">
        <NotFoundState
          to={MASTERY_PATH.overview}
          title={T.topicNotFoundTitle}
          body={T.topicNotFoundBody}
          backLabel={T.backToProgress}
        />
      </div>
    )
  }

  if (query.loading && detail === undefined) {
    return (
      <div data-testid="page-progress-topic" className="max-w-4xl space-y-4">
        <BackLink to={MASTERY_PATH.overview} label={T.backToProgress} />
        <LoadingBlock rows={4} />
      </div>
    )
  }

  if (query.error && detail === undefined) {
    return (
      <div data-testid="page-progress-topic" className="max-w-4xl space-y-4">
        <BackLink to={MASTERY_PATH.overview} label={T.backToProgress} />
        <ErrorState error={query.error} onRetry={query.reload} backTo={MASTERY_PATH.overview} />
      </div>
    )
  }

  if (!detail) {
    return (
      <div data-testid="page-progress-topic" className="max-w-4xl space-y-4">
        <NotFoundState
          to={MASTERY_PATH.overview}
          title={T.topicNotFoundTitle}
          body={T.topicNotFoundBody}
          backLabel={T.backToProgress}
        />
      </div>
    )
  }

  const { topic, mistakes, attempts } = detail

  return (
    <div data-testid="page-progress-topic" className="max-w-4xl space-y-6">
      <PageHeader
        back={{ to: MASTERY_PATH.overview, label: T.backToProgress }}
        meta={
          <>
            <Badge tone="neutral">{masterySkillLabel(topic.skill, lang)}</Badge>
            <MasteryStateBadge state={topic.state} />
          </>
        }
        title={topic.title[lang]}
        subtitle={masteryNeedText(topic.need, day, lang)}
        actions={
          topic.to ? (
            <Button
              variant="primary"
              icon={<ArrowRight className="size-4" />}
              onClick={() => navigate(topic.to!)}
              data-testid="topic-relearn-btn"
            >
              {T.topicRelearn}
            </Button>
          ) : undefined
        }
      />

      {query.error && <ErrorState error={query.error} onRetry={query.reload} compact />}

      {!topic.to && (
        <Callout tone="neutral" icon={Sparkles}>
          <p className="text-body text-muted">{T.topicRemovedNote}</p>
        </Callout>
      )}

      <StatStrip
        label={topic.title[lang]}
        items={[
          {
            label: T.topicScore,
            value: topic.answered > 0 ? T.answeredCount(topic.correct, topic.answered) : T.noObjectiveYet,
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

      <Section title={`${T.mistakesSectionTitle} (${mistakes.length})`}>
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
      </Section>

      <Section title={T.topicAttemptsTitle}>
        {attempts.length === 0 ? (
          <EmptyState title={T.topicAttemptsEmpty} />
        ) : (
          <ol
            data-testid="topic-attempts-list"
            className="divide-y divide-line overflow-hidden rounded-card border border-line bg-surface"
          >
            {attempts.map((a) => (
              <li key={a.id} className="flex flex-wrap items-start justify-between gap-3 px-4 py-3">
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <AttemptOutcomeBadge outcome={a.outcome} />
                    <Badge tone="neutral">{attemptBasisLabel(a.basis, lang)}</Badge>
                    {a.fresh && <Badge tone="accent">{T.freshTag}</Badge>}
                  </div>
                  {a.prompt && <p className="text-body text-text [overflow-wrap:anywhere]">{a.prompt}</p>}
                </div>
                <span className="shrink-0 text-caption text-faint tabular-nums">
                  {formatShortDate(a.at, day, lang)}
                </span>
              </li>
            ))}
          </ol>
        )}
      </Section>
    </div>
  )
}

// Trang /progress (máy tính): một câu tóm tắt đọc ngay, rồi các kỹ năng với chủ đề theo thứ tự
// Đang vướng -> Cần củng cố -> Đã kiểm chứng -> Đã luyện. Nhiều chủ đề thì thu gọn.
import { ArrowRight, BarChart3, ChevronDown, ChevronRight, Sparkles } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { MASTERY_PATH, type MasterySkill } from '@shared/mastery'
import {
  groupMasteryBySkill,
  MASTERY_TOPICS_COLLAPSE_AT,
  MASTERY_UI_TEXT,
  masteryCounts,
  masteryNeedText,
  masterySkillLabel,
  masteryStateLabel,
  masterySummaryLine,
} from '@shared/masteryUi'
import { useDay } from '@shared/useDay'
import { StatStrip } from '@/components/learning'
import { SectionTabs } from '@/components/shell/SectionTabs'
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  LoadingBlock,
  PageHeader,
  Section,
  StretchedButton,
  cx,
} from '@/components/ui'
import { useApi } from '@/lib/api'
import { useLang } from '@/lib/store'
import { MasteryStateBadge, useOnlineRetry } from '../components/MasteryParts'

export default function ProgressPage() {
  const lang = useLang()
  const T = MASTERY_UI_TEXT[lang]
  const day = useDay()
  const navigate = useNavigate()
  const [expandedSkills, setExpandedSkills] = useState<Partial<Record<MasterySkill, boolean>>>({})

  // Gọi đúng kênh journey:mastery của GPT
  const query = useApi('journey:mastery', undefined, [day])
  useOnlineRetry(!!query.error, () => void query.reload())
  const overview = query.data

  const grouped = useMemo(() => (overview ? groupMasteryBySkill(overview.topics) : []), [overview])
  const counts = useMemo(() => (overview ? masteryCounts(overview.topics) : null), [overview])

  const toggleSkill = (skill: MasterySkill) => {
    setExpandedSkills((prev) => ({ ...prev, [skill]: !prev[skill] }))
  }

  return (
    <div data-testid="page-progress" className="max-w-5xl space-y-6">
      <SectionTabs section="progress" />

      <PageHeader
        icon={<BarChart3 />}
        title={T.pageTitle}
        subtitle={overview ? masterySummaryLine(overview, lang) : T.loadingLabel}
      />

      {query.loading && !overview && <LoadingBlock rows={4} />}

      {query.error && !overview && <ErrorState error={query.error} onRetry={query.reload} />}

      {query.error && overview && <ErrorState error={query.error} onRetry={query.reload} compact />}

      {overview && overview.topics.length === 0 && overview.mistakes.length === 0 && (
        <EmptyState
          icon={<Sparkles />}
          title={T.emptyTitle}
          body={T.emptyBody}
          action={
            <Button variant="primary" onClick={() => navigate('/journey/course')}>
              {T.emptyAction}
            </Button>
          }
        />
      )}

      {overview && (overview.topics.length > 0 || overview.mistakes.length > 0) && counts && (
        <>
          <StatStrip
            label={T.pageTitle}
            testId="progress-summary-strip"
            items={[
              { label: masteryStateLabel('verified', lang), value: counts.verified, tone: 'success' },
              { label: masteryStateLabel('reinforce', lang), value: counts.reinforce, tone: 'warning' },
              { label: masteryStateLabel('stuck', lang), value: counts.stuck, tone: 'danger' },
              { label: T.openMistakes, value: overview.mistakes.length },
              { label: T.fixedThisWeek, value: overview.fixedThisWeek },
            ]}
          />

          {overview.mistakes.length > 0 && (
            <Card padding="sm" data-testid="progress-mistakes-banner">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0 flex-1 space-y-0.5">
                  <h2 className="text-body-lg font-semibold">
                    {T.mistakesSectionTitle} ({overview.mistakes.length})
                  </h2>
                  <p className="text-body text-muted">{T.mistakesPageSub}</p>
                </div>
                <Button
                  variant="secondary"
                  icon={<ArrowRight className="size-4" />}
                  onClick={() => navigate(MASTERY_PATH.mistakes)}
                  data-testid="progress-mistakes-link"
                >
                  {T.seeAll}
                </Button>
              </div>
            </Card>
          )}

          {grouped.map(({ skill, topics }) => {
            const expanded = !!expandedSkills[skill]
            const hiddenCount = Math.max(0, topics.length - MASTERY_TOPICS_COLLAPSE_AT)
            const shown = expanded ? topics : topics.slice(0, MASTERY_TOPICS_COLLAPSE_AT)

            return (
              <Section
                key={skill}
                title={
                  <span className="flex items-center gap-2">
                    <span>{masterySkillLabel(skill, lang)}</span>
                    <Badge tone="neutral">{topics.length}</Badge>
                  </span>
                }
              >
                <div className="divide-y divide-line overflow-hidden rounded-card border border-line bg-surface">
                  {shown.map((topic) => (
                    <div
                      key={topic.id}
                      data-testid="progress-topic-row"
                      className="relative flex flex-wrap items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-surface-2"
                    >
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <StretchedButton
                            onClick={() => navigate(MASTERY_PATH.topic(topic.id))}
                            className="text-body-lg font-semibold text-text [overflow-wrap:anywhere]"
                            data-testid="progress-topic-link"
                          >
                            {topic.title[lang]}
                          </StretchedButton>
                          <MasteryStateBadge state={topic.state} />
                        </div>
                        <p className="text-body text-muted">{masteryNeedText(topic.need, day, lang)}</p>
                      </div>

                      <div className="flex shrink-0 items-center gap-3 text-caption text-muted tabular-nums">
                        <div className="text-right">
                          <div>
                            {topic.answered > 0 ? T.answeredCount(topic.correct, topic.answered) : T.noObjectiveYet}
                          </div>
                          {topic.openMistakes > 0 && (
                            <div className="font-semibold text-danger">{T.openMistakeCount(topic.openMistakes)}</div>
                          )}
                        </div>
                        <ChevronRight className="size-4 text-faint" aria-hidden />
                      </div>
                    </div>
                  ))}
                </div>

                {hiddenCount > 0 && (
                  <div className="mt-2">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => toggleSkill(skill)}
                      data-testid={`progress-toggle-${skill}`}
                      aria-expanded={expanded}
                    >
                      <span>{expanded ? T.showLessTopics : T.showMoreTopics(hiddenCount)}</span>
                      <ChevronDown
                        className={cx('size-4 transition-transform', expanded && 'rotate-180')}
                        aria-hidden
                      />
                    </Button>
                  </div>
                )}
              </Section>
            )
          })}

          <div className="space-y-1 border-t border-line pt-4 text-caption text-muted">
            <p>{T.ruleNote}</p>
            <p>{T.aiNote}</p>
          </div>
        </>
      )}
    </div>
  )
}

// Màn /progress (điện thoại): một câu tóm tắt đọc ngay, rồi các kỹ năng với chủ đề theo thứ tự
// Đang vướng -> Cần củng cố -> Đã kiểm chứng -> Đã luyện. Nhiều chủ đề thì thu gọn.
import { ArrowRight, ChevronDown, Sparkles } from 'lucide-react'
import { useMemo, useState } from 'react'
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
import { MasteryStateChip } from '../components/MasteryParts'
import { StatStrip } from '../components/NextStep'
import {
  Button,
  Card,
  Chip,
  Empty,
  ErrorState,
  LinkButton,
  ListCard,
  LoadingState,
  RowLink,
  SectionTitle,
  cx,
} from '../components/ui'
import { useMasteryEngine } from '../lib/useMastery'
import { useApp } from '../store'

export default function Progress() {
  const day = useDay()
  const cache = useApp((s) => s.cache)
  const lang = useApp((s) => s.lang)
  const T = MASTERY_UI_TEXT[lang]
  const { engine, failed, retry } = useMasteryEngine()
  const [expandedSkills, setExpandedSkills] = useState<Partial<Record<MasterySkill, boolean>>>({})

  const overview = useMemo(() => {
    if (!cache || !day || !engine) return null
    return engine.masteryOf(cache, new Date())
  }, [cache, day, engine])

  if (failed && !engine) {
    return (
      <div data-testid="page-progress" className="pb-6">
        <ErrorState title={T.loadErrorTitle} message={T.loadErrorOffline} onRetry={retry} retryLabel={T.retryLoadBtn} />
      </div>
    )
  }

  if (!overview) {
    return (
      <div data-testid="page-progress" className="pb-6">
        <LoadingState cards={3} label={T.loadingLabel} />
      </div>
    )
  }

  const grouped = groupMasteryBySkill(overview.topics)
  const counts = masteryCounts(overview.topics)

  const toggleSkill = (skill: MasterySkill) => {
    setExpandedSkills((prev) => ({ ...prev, [skill]: !prev[skill] }))
  }

  return (
    <div data-testid="page-progress" className="space-y-4 pb-6">
      <p className="px-1 text-body text-text" data-testid="progress-summary-line">
        {masterySummaryLine(overview, lang)}
      </p>

      {overview.topics.length === 0 && overview.mistakes.length === 0 ? (
        <Empty
          icon={<Sparkles className="size-8" />}
          title={T.emptyTitle}
          description={T.emptyBody}
          primary={
            <LinkButton to="/journey/course" variant="primary" size="lg">
              {T.emptyAction}
            </LinkButton>
          }
        />
      ) : (
        <>
          <StatStrip
            testId="progress-summary-strip"
            items={[
              { label: masteryStateLabel('verified', lang), value: counts.verified, tone: 'success' },
              { label: masteryStateLabel('reinforce', lang), value: counts.reinforce, tone: 'warning' },
              { label: masteryStateLabel('stuck', lang), value: counts.stuck, tone: 'danger' },
              { label: T.openMistakes, value: overview.mistakes.length },
            ]}
          />

          {overview.mistakes.length > 0 && (
            <Card padding="sm" data-testid="progress-mistakes-banner">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="text-body-lg font-semibold">
                    {T.mistakesSectionTitle} ({overview.mistakes.length})
                  </div>
                  <p className="text-caption text-muted">
                    {overview.fixedThisWeek > 0 ? `${T.fixedThisWeek}: ${overview.fixedThisWeek}` : T.mistakesPageSub}
                  </p>
                </div>
                <LinkButton
                  to={MASTERY_PATH.mistakes}
                  variant="secondary"
                  size="sm"
                  icon={<ArrowRight className="size-4" />}
                  data-testid="progress-mistakes-link"
                >
                  {T.seeAll}
                </LinkButton>
              </div>
            </Card>
          )}

          {grouped.map(({ skill, topics }) => {
            const expanded = !!expandedSkills[skill]
            const hiddenCount = Math.max(0, topics.length - MASTERY_TOPICS_COLLAPSE_AT)
            const shown = expanded ? topics : topics.slice(0, MASTERY_TOPICS_COLLAPSE_AT)

            return (
              <section key={skill}>
                <SectionTitle action={<Chip tone="neutral">{topics.length}</Chip>}>
                  {masterySkillLabel(skill, lang)}
                </SectionTitle>
                <ListCard>
                  {shown.map((topic) => (
                    <RowLink key={topic.id} to={MASTERY_PATH.topic(topic.id)} data-testid="progress-topic-row">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-body font-semibold [overflow-wrap:anywhere]">{topic.title[lang]}</span>
                          <MasteryStateChip state={topic.state} />
                        </div>
                        <p className="text-caption text-muted">{masteryNeedText(topic.need, day, lang)}</p>
                        <div className="flex flex-wrap items-center gap-x-2 text-caption text-faint tabular-nums">
                          <span>
                            {topic.answered > 0 ? T.answeredCount(topic.correct, topic.answered) : T.noObjectiveYet}
                          </span>
                          {topic.openMistakes > 0 && (
                            <span className="font-semibold text-danger">{T.openMistakeCount(topic.openMistakes)}</span>
                          )}
                        </div>
                      </div>
                    </RowLink>
                  ))}
                </ListCard>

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
              </section>
            )
          })}

          <div className="space-y-1 border-t border-line pt-3 text-caption text-muted">
            <p>{T.ruleNote}</p>
            <p>{T.aiNote}</p>
          </div>
        </>
      )}
    </div>
  )
}

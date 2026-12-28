// Thành phần hiển thị dùng chung cho Tiến độ năng lực & Lỗi cần sửa lại (điện thoại).
import { AlertCircle, ArrowRight, CheckCircle2, Clock, RefreshCw, Sparkles, Trash2, XCircle } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { MASTERY_PATH, type MasteryAttempt, type MasteryState, type Mistake } from '@shared/mastery'
import {
  formatShortDate,
  MASTERY_STATE_TONE,
  MASTERY_UI_TEXT,
  masterySkillLabel,
  masteryStateLabel,
  mistakeCleanLabel,
  truncateMistakePrompt,
} from '@shared/masteryUi'
import { phoneRoute } from '../lib/routes'
import { useApp } from '../store'
import { Button, Card, Chip } from './ui'

const STATE_ICON: Record<MasteryState, typeof CheckCircle2> = {
  stuck: AlertCircle,
  reinforce: RefreshCw,
  verified: CheckCircle2,
  practiced: Clock,
}

/** Nhãn trạng thái có cả biểu tượng và chữ (không chỉ màu). */
export function MasteryStateChip({ state }: { state: MasteryState }) {
  const lang = useApp((s) => s.lang)
  const Icon = STATE_ICON[state]
  return (
    <Chip tone={MASTERY_STATE_TONE[state]} className="whitespace-nowrap">
      <Icon className="size-3.5 shrink-0" aria-hidden />
      <span>{masteryStateLabel(state, lang)}</span>
    </Chip>
  )
}

/** Nhãn kết quả một lượt làm bài. */
export function AttemptOutcomeChip({ outcome }: { outcome: MasteryAttempt['outcome'] }) {
  const lang = useApp((s) => s.lang)
  const T = MASTERY_UI_TEXT[lang]
  switch (outcome) {
    case 'correct':
      return (
        <Chip tone="success">
          <CheckCircle2 className="size-3.5 shrink-0" aria-hidden />
          <span>{T.outcomeCorrect}</span>
        </Chip>
      )
    case 'wrong':
      return (
        <Chip tone="danger">
          <XCircle className="size-3.5 shrink-0" aria-hidden />
          <span>{T.outcomeWrong}</span>
        </Chip>
      )
    case 'partial':
      return (
        <Chip tone="warning">
          <RefreshCw className="size-3.5 shrink-0" aria-hidden />
          <span>{T.outcomePartial}</span>
        </Chip>
      )
    case 'practiced':
      return (
        <Chip tone="neutral">
          <Clock className="size-3.5 shrink-0" aria-hidden />
          <span>{T.outcomePracticed}</span>
        </Chip>
      )
  }
}

export function attemptBasisLabel(basis: MasteryAttempt['basis'], lang: 'vi' | 'en'): string {
  const T = MASTERY_UI_TEXT[lang]
  switch (basis) {
    case 'answer':
      return T.basisAnswer
    case 'measurement':
      return T.basisMeasurement
    case 'ai':
      return T.basisAi
    case 'self':
      return T.basisSelf
  }
}

/** Dòng gọn cho mục "Lỗi cần sửa lại" trên màn Hôm nay (tối đa 3 lỗi). */
export function TodayMistakeRow({ mistake }: { mistake: Mistake }) {
  const lang = useApp((s) => s.lang)
  const T = MASTERY_UI_TEXT[lang]
  const navigate = useNavigate()
  const preview = truncateMistakePrompt(mistake.prompt, 72)
  const canRetry = mistake.retry
  const canRelearn = !canRetry && !!mistake.to

  const onAction = () => {
    if (canRetry) navigate(MASTERY_PATH.retry(mistake.id))
    else if (mistake.to) navigate(phoneRoute(mistake.to))
    else if (mistake.topicId) navigate(MASTERY_PATH.topic(mistake.topicId))
  }

  return (
    <li data-testid="today-mistake-item" className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
      <div className="min-w-0 flex-1 space-y-0.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-body font-semibold [overflow-wrap:anywhere]">{mistake.title[lang]}</span>
          <Chip tone="neutral">{masterySkillLabel(mistake.skill, lang)}</Chip>
        </div>
        {preview && <p className="truncate text-caption text-muted">{preview}</p>}
        {mistake.source === 'ai' && <p className="text-caption text-info">{mistakeCleanLabel(mistake, lang)}</p>}
      </div>

      {(canRetry || canRelearn || mistake.topicId) && (
        <Button
          size="sm"
          variant="secondary"
          icon={<ArrowRight className="size-3.5" />}
          onClick={onAction}
          data-testid="today-mistake-action"
        >
          {canRetry ? T.retryBtn : canRelearn ? T.relearnBtn : T.viewTopicBtn}
        </Button>
      )}
    </li>
  )
}

/** Thẻ chi tiết một lỗi (dùng trên /progress/mistakes và /progress/topic/:id). */
export function MistakeDetailCard({
  mistake,
  today,
  showTopicLink = false,
  onDismiss,
}: {
  mistake: Mistake
  today: string
  showTopicLink?: boolean
  onDismiss?: (mistake: Mistake) => void
}) {
  const lang = useApp((s) => s.lang)
  const T = MASTERY_UI_TEXT[lang]
  const navigate = useNavigate()
  const isAi = mistake.source === 'ai'

  return (
    <Card padding="sm" data-testid="mistake-card">
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-body-lg font-semibold [overflow-wrap:anywhere]">{mistake.title[lang]}</span>
          <Chip tone="neutral">{masterySkillLabel(mistake.skill, lang)}</Chip>
          {isAi ? (
            <Chip tone="accent">
              <Sparkles className="size-3 shrink-0" aria-hidden />
              <span>{T.sourceAi}</span>
            </Chip>
          ) : (
            <Chip tone="danger">
              <XCircle className="size-3 shrink-0" aria-hidden />
              <span>{T.sourceAnswer}</span>
            </Chip>
          )}
          {mistake.times > 1 && <Chip tone="warning">{T.repeatedTimes(mistake.times)}</Chip>}
        </div>

        {isAi && (
          <p className="text-body font-medium text-accent" data-testid="mistake-ai-clean">
            {mistakeCleanLabel(mistake, lang)}
          </p>
        )}

        {mistake.prompt && (
          <p className="rounded-control bg-surface-2 px-3 py-2 text-body text-text [overflow-wrap:anywhere]">
            {mistake.prompt}
          </p>
        )}

        {mistake.correction && (
          <p className="text-body text-text [overflow-wrap:anywhere]">
            <span className="font-semibold text-muted">{T.correctionLabel}: </span>
            <span className="font-medium text-success">{mistake.correction}</span>
          </p>
        )}

        {mistake.explain && (
          <p className="text-body text-muted [overflow-wrap:anywhere]">
            <span className="font-semibold">{T.explainLabel}: </span>
            {mistake.explain[lang]}
          </p>
        )}

        <p className="text-caption text-faint">
          {T.topicLastAt}: {formatShortDate(mistake.lastAt, today, lang)}
        </p>

        <div className="flex flex-wrap items-center gap-2 pt-1">
          {mistake.retry && (
            <Button
              size="sm"
              variant="secondary"
              icon={<ArrowRight className="size-4" />}
              onClick={() => navigate(MASTERY_PATH.retry(mistake.id))}
              data-testid="mistake-retry-btn"
            >
              {T.retryBtn}
            </Button>
          )}
          {!mistake.retry && mistake.to && (
            <Button
              size="sm"
              variant="secondary"
              icon={<ArrowRight className="size-4" />}
              onClick={() => navigate(phoneRoute(mistake.to!))}
              data-testid="mistake-relearn-btn"
            >
              {T.relearnBtn}
            </Button>
          )}
          {showTopicLink && mistake.topicId && (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => navigate(MASTERY_PATH.topic(mistake.topicId!))}
              data-testid="mistake-topic-btn"
            >
              {T.viewTopicBtn}
            </Button>
          )}
          {isAi && onDismiss && (
            <Button
              size="sm"
              variant="ghost"
              icon={<Trash2 className="size-4" />}
              onClick={() => onDismiss(mistake)}
              data-testid="mistake-dismiss-btn"
            >
              {T.dismissBtn}
            </Button>
          )}
        </div>
      </div>
    </Card>
  )
}

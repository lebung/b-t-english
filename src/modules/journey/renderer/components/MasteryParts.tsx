// Thành phần hiển thị dùng chung cho Tiến độ năng lực & Lỗi cần sửa lại (máy tính).
import { AlertCircle, ArrowRight, CheckCircle2, Clock, RefreshCw, Sparkles, Trash2, XCircle } from 'lucide-react'
import { useEffect } from 'react'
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
import { Badge, Button, Card } from '@/components/ui'
import { useLang } from '@/lib/store'

const STATE_ICON: Record<MasteryState, typeof CheckCircle2> = {
  stuck: AlertCircle,
  reinforce: RefreshCw,
  verified: CheckCircle2,
  practiced: Clock,
}

/** Tự tải lại khi đang lỗi và mạng vừa kết nối lại. */
export function useOnlineRetry(hasError: boolean, reload: () => void) {
  useEffect(() => {
    if (!hasError) return
    const onOnline = () => reload()
    window.addEventListener('online', onOnline)
    return () => window.removeEventListener('online', onOnline)
  }, [hasError, reload])
}

/** Huy hiệu trạng thái có cả biểu tượng và chữ (không chỉ màu). */
export function MasteryStateBadge({ state }: { state: MasteryState }) {
  const lang = useLang()
  const Icon = STATE_ICON[state]
  return (
    <Badge tone={MASTERY_STATE_TONE[state]} className="shrink-0 whitespace-nowrap">
      <Icon className="size-3.5" aria-hidden />
      <span>{masteryStateLabel(state, lang)}</span>
    </Badge>
  )
}

/** Huy hiệu kết quả của một lượt làm bài. */
export function AttemptOutcomeBadge({ outcome }: { outcome: MasteryAttempt['outcome'] }) {
  const lang = useLang()
  const T = MASTERY_UI_TEXT[lang]
  switch (outcome) {
    case 'correct':
      return (
        <Badge tone="success" className="shrink-0">
          <CheckCircle2 className="size-3.5" aria-hidden />
          <span>{T.outcomeCorrect}</span>
        </Badge>
      )
    case 'wrong':
      return (
        <Badge tone="danger" className="shrink-0">
          <XCircle className="size-3.5" aria-hidden />
          <span>{T.outcomeWrong}</span>
        </Badge>
      )
    case 'partial':
      return (
        <Badge tone="warning" className="shrink-0">
          <RefreshCw className="size-3.5" aria-hidden />
          <span>{T.outcomePartial}</span>
        </Badge>
      )
    case 'practiced':
      return (
        <Badge tone="neutral" className="shrink-0">
          <Clock className="size-3.5" aria-hidden />
          <span>{T.outcomePracticed}</span>
        </Badge>
      )
  }
}

/** Nhãn căn cứ chấm điểm của một lượt làm bài. */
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

/** Dòng gọn cho mục "Lỗi cần sửa lại" trên màn Hôm nay (tối đa 3 lỗi, không tranh nút primary). */
export function TodayMistakeRow({ mistake }: { mistake: Mistake }) {
  const lang = useLang()
  const T = MASTERY_UI_TEXT[lang]
  const navigate = useNavigate()
  const preview = truncateMistakePrompt(mistake.prompt)
  const canRetry = mistake.retry
  const canRelearn = !canRetry && !!mistake.to

  const onAction = () => {
    if (canRetry) navigate(MASTERY_PATH.retry(mistake.id))
    else if (mistake.to) navigate(mistake.to)
    else if (mistake.topicId) navigate(MASTERY_PATH.topic(mistake.topicId))
  }

  return (
    <li
      data-testid="today-mistake-item"
      className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-2 last:pb-2"
    >
      <div className="min-w-0 flex-1 space-y-0.5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-body font-semibold [overflow-wrap:anywhere]">{mistake.title[lang]}</span>
          <Badge tone="neutral">{masterySkillLabel(mistake.skill, lang)}</Badge>
          {mistake.source === 'ai' && (
            <Badge tone="info">
              <Sparkles className="size-3" aria-hidden />
              <span>{mistakeCleanLabel(mistake, lang)}</span>
            </Badge>
          )}
        </div>
        {preview && <p className="truncate text-caption text-muted">{preview}</p>}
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
  const lang = useLang()
  const T = MASTERY_UI_TEXT[lang]
  const navigate = useNavigate()
  const isAi = mistake.source === 'ai'

  return (
    <Card padding="sm" data-testid="mistake-card">
      <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-body-lg font-semibold [overflow-wrap:anywhere]">{mistake.title[lang]}</span>
            <Badge tone="neutral">{masterySkillLabel(mistake.skill, lang)}</Badge>
            {isAi ? (
              <Badge tone="info">
                <Sparkles className="size-3" aria-hidden />
                <span>{T.sourceAi}</span>
              </Badge>
            ) : (
              <Badge tone="danger">
                <XCircle className="size-3" aria-hidden />
                <span>{T.sourceAnswer}</span>
              </Badge>
            )}
            {mistake.times > 1 && <Badge tone="warning">{T.repeatedTimes(mistake.times)}</Badge>}
          </div>

          {isAi && (
            <p className="text-body font-medium text-info" data-testid="mistake-ai-clean">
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
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {mistake.retry && (
            <Button
              variant="secondary"
              size="sm"
              icon={<ArrowRight className="size-4" />}
              onClick={() => navigate(MASTERY_PATH.retry(mistake.id))}
              data-testid="mistake-retry-btn"
            >
              {T.retryBtn}
            </Button>
          )}
          {!mistake.retry && mistake.to && (
            <Button
              variant="secondary"
              size="sm"
              icon={<ArrowRight className="size-4" />}
              onClick={() => navigate(mistake.to!)}
              data-testid="mistake-relearn-btn"
            >
              {T.relearnBtn}
            </Button>
          )}
          {showTopicLink && mistake.topicId && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => navigate(MASTERY_PATH.topic(mistake.topicId!))}
              data-testid="mistake-topic-btn"
            >
              {T.viewTopicBtn}
            </Button>
          )}
          {isAi && onDismiss && (
            <Button
              variant="ghost"
              size="sm"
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

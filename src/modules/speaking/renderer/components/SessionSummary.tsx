// Màn hoàn thành chung cho mọi dạng luyện nói (PLAN UX 4.8, d-en-productive-04): số câu đã nói, điểm, câu cần luyện
// lại và Bước tiếp theo (NextStepCard). Theo mẫu tổng kết của Ngữ pháp; chỉ hiển thị, không đổi dữ liệu đã lưu.
import { CheckCircle2, Mic, RotateCcw } from 'lucide-react'
import { useMemo, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import type { Cefr } from '@shared/content'
import { NextStepCard, pickLibraryItems, type NextStepLink } from '@/components/learning'
import { Badge, Button, Card, ProgressRing } from '@/components/ui'
import { useL, useTx } from '@/i18n'
import { useApi } from '@/lib/api'
import type { SpeakingPromptView } from '../../contract'
import { KIND_META, formatClock } from '../lib/shared'
import { promptTitle } from '../lib/displayText'

/** Ngưỡng "đạt" của một câu khi chấm khớp từ (giống màu vạch tiến độ). */
export const SPEAK_PASS = 0.8

export interface SummaryItem {
  key: string
  /** Câu mẫu (hoặc câu đã nói khi có sửa lỗi) */
  text: string
  /** Điểm 0..1; null là chưa chấm (không có khóa AI) */
  score: number | null
  /** Chưa nói câu này */
  missed?: boolean
  /** Dòng phụ, ví dụ cách nói đúng hơn */
  note?: string
  onRetry?: () => void
}

type Unit = 'sentence' | 'turn' | 'answer'
const UNIT = {
  sentence: { en: 'sentences', vi: 'câu' },
  turn: { en: 'turns', vi: 'lượt' },
  answer: { en: 'answers', vi: 'bài nói' },
} as const

// Bài nói tiếp theo: chưa luyện, hợp trình độ nói (cùng luật với ContinueCard của Phòng nói), bỏ bài đang làm
function useNextPrompt(currentId: string, aiReady: boolean): SpeakingPromptView | null {
  const prompts = useApi('speaking:prompts', undefined, [])
  const skills = useApi('learner:skills', undefined, [])
  const level: Cefr = skills.data?.find((s) => s.skill === 'speaking')?.cefr ?? 'A1'
  return useMemo(() => {
    const list = (prompts.data ?? []).filter(
      (p) =>
        p.id !== currentId &&
        (aiReady || !(p.source === 'builtin' && (p.kind === 'roleplay' || p.kind === 'real-world'))),
    )
    return (
      pickLibraryItems(list, level, (p) => ({ cefr: p.cefr, inProgress: false, done: p.attempts > 0 }), 1).items[0] ??
      null
    )
  }, [prompts.data, currentId, aiReady, level])
}

export function SessionSummary({
  promptId,
  unit,
  total,
  spoken,
  score,
  pass = SPEAK_PASS,
  xp,
  items,
  aiReady,
  onRestart,
  onRetryWeak,
  children,
}: {
  promptId: string
  unit: Unit
  total: number
  spoken: number
  /** Điểm trung bình 0..1; null khi không chấm được */
  score: number | null
  pass?: number
  xp: number
  /** Câu cần luyện lại (điểm thấp hoặc chưa nói) */
  items: SummaryItem[]
  aiReady: boolean
  onRestart: () => void
  /** Luyện lại từ câu yếu đầu tiên; không có thì nút phụ là "Làm lại bài này" */
  onRetryWeak?: () => void
  /** Chi tiết phiên (số đo, nhận xét) đặt dưới phần tổng kết */
  children?: ReactNode
}) {
  const L = useL()
  const tx = useTx()
  const navigate = useNavigate()
  const next = useNextPrompt(promptId, aiReady)
  const unitText = tx(UNIT[unit])
  const passed = score !== null && score >= pass && spoken >= total

  const links: NextStepLink[] = [
    items.length > 0 && onRetryWeak
      ? { label: L('Practise weak ones', 'Luyện lại câu yếu'), onClick: onRetryWeak, testId: 'speaking-retry-weak' }
      : { label: L('Do it again', 'Làm lại bài này'), onClick: onRestart, testId: 'speaking-restart' },
    ...(next ? [{ label: L('Back to Speaking', 'Về Phòng nói'), onClick: () => navigate('/speaking') }] : []),
  ]

  return (
    <div className="space-y-4" data-testid="speaking-summary">
      <Card>
        <div className="flex flex-wrap items-center gap-5">
          {/* Nói chưa đủ câu thì vòng tròn là số câu đã nói, không phải điểm khớp (duyệt GĐ4: "100%" cạnh "còn 5 câu") */}
          {spoken > 0 && spoken < total ? (
            <ProgressRing value={spoken / total} size={76}>
              <span className="text-subtitle tabular-nums">
                {spoken}/{total}
              </span>
            </ProgressRing>
          ) : score !== null ? (
            <ProgressRing value={score} size={76}>
              <span className="text-body-lg">{Math.round(score * 100)}%</span>
            </ProgressRing>
          ) : (
            <span className="flex size-14 shrink-0 items-center justify-center rounded-full bg-accent/15 text-accent">
              <Mic className="size-6" />
            </span>
          )}
          <div className="min-w-64 flex-1">
            <h2 className="flex items-center gap-2 text-subtitle font-semibold" data-testid="speaking-summary-title">
              {passed && <CheckCircle2 className="size-5 text-success" />}
              {spoken === 0
                ? L('Nothing recorded yet', 'Chưa nói câu nào')
                : spoken < total
                  ? L(
                      `Partly done – ${total - spoken} left to say`,
                      `Đã nói một phần – còn ${total - spoken} ${unitText} chưa nói`,
                    )
                  : score === null
                    ? L('Practice complete', 'Đã xong bài nói')
                    : passed
                      ? L('Well done – practice complete', 'Hoàn thành tốt bài nói')
                      : L('Practice complete – a few to redo', 'Đã xong – còn vài câu nên luyện lại')}
            </h2>
            <p className="mt-1 text-body text-muted" data-testid="speaking-summary-stats">
              {L(`${spoken}/${total} ${unitText} spoken`, `Đã nói ${spoken}/${total} ${unitText}`)}
              {score !== null &&
                L(` · ${Math.round(score * 100)}% matched`, ` · khớp trung bình ${Math.round(score * 100)}%`)}
              {xp > 0 && <span className="text-accent"> · +{xp} XP</span>}
            </p>
            {score === null && spoken > 0 && !aiReady && (
              <p className="mt-1 text-caption text-muted">
                {L(
                  'Word matching needs an AI key; your recordings and timing are saved.',
                  'Chấm khớp từ cần khóa AI; bản ghi và thời lượng nói đã được lưu.',
                )}
              </p>
            )}
          </div>
        </div>
      </Card>

      <NextStepCard
        kind="plan"
        eyebrow={L('Next step', 'Bước tiếp theo')}
        testId="speaking-next"
        title={
          next
            ? L(`Next: ${promptTitle(next.title)}`, `Bài tiếp theo: ${promptTitle(next.title)}`)
            : L('Pick another practice', 'Chọn bài nói khác')
        }
        why={
          next
            ? `${next.cefr} · ${tx(KIND_META[next.source === 'cadence' ? 'scenario' : next.kind])}`
            : L('Your sessions are saved in History.', 'Các lượt nói đã lưu trong Lịch sử.')
        }
        duration={next ? formatClock(next.durationSec) : undefined}
        action={
          next
            ? {
                label: L('Next practice', 'Bài tiếp theo'),
                onClick: () => navigate(`/speaking/practice/${next.id}`),
                testId: 'speaking-next-action',
              }
            : { label: L('Back to Speaking', 'Về Phòng nói'), onClick: () => navigate('/speaking') }
        }
        links={links}
      />

      {items.length > 0 && (
        <Card padding="sm" data-testid="speaking-summary-weak">
          <h3 className="mb-2 text-body font-semibold">
            {L(`To practise again (${items.length})`, `Câu cần luyện lại (${items.length})`)}
          </h3>
          <ul className="space-y-2">
            {items.map((it) => (
              <li key={it.key} className="flex items-center gap-3 rounded-control bg-surface-2 px-3 py-1.5 text-body">
                <div className="min-w-0 flex-1">
                  <p>{it.text}</p>
                  {it.note && <p className="mt-0.5 text-caption text-success">{it.note}</p>}
                </div>
                {it.missed ? (
                  <Badge tone="neutral">{L('Not spoken', 'Chưa nói')}</Badge>
                ) : (
                  it.score !== null && (
                    <Badge tone={it.score >= pass ? 'success' : 'warning'}>{Math.round(it.score * 100)}%</Badge>
                  )
                )}
                {it.onRetry && (
                  <Button size="sm" variant="ghost" icon={<RotateCcw className="size-4" />} onClick={it.onRetry}>
                    {L('Redo', 'Luyện lại')}
                  </Button>
                )}
              </li>
            ))}
          </ul>
        </Card>
      )}

      {children}
    </div>
  )
}

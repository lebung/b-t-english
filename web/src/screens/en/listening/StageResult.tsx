// Kết quả khi nộp một chặng: điểm, số câu đúng, phút học, XP, luyện lại / chặng tiếp
import { ArrowRight, RotateCcw, Zap } from 'lucide-react'
import { Button, Card, ProgressBar } from '../../../components/ui'
import type { SubmitResult } from '../../../lib/en-media/listening'

export function StageResult({
  result,
  title,
  onRetry,
  onNext,
  nextLabel,
}: {
  result: SubmitResult
  title: string
  onRetry: () => void
  onNext?: () => void
  nextLabel?: string
}) {
  const acc = result.attempt.accuracy ?? 0
  return (
    <Card className="space-y-3">
      <div className="flex items-center gap-3">
        <div className="font-display text-display font-semibold tabular-nums">{Math.round(acc * 100)}%</div>
        <div className="min-w-0 flex-1">
          <div className="font-semibold">{title}</div>
          <p className="text-body text-muted">
            Đúng {result.attempt.correct}/{result.attempt.total} · {result.minutes} phút
          </p>
          {result.xp > 0 && (
            <p className="inline-flex items-center gap-1 text-body font-semibold text-accent">
              <Zap className="size-4" />+{result.xp} XP
            </p>
          )}
        </div>
      </div>
      <ProgressBar value={acc} tone={acc >= 0.7 ? 'success' : 'warning'} />
      <p className="text-caption text-faint">
        Trình độ nghe: {result.skill.cefr} · {Math.round(result.skill.score)}/100 điểm tiến bộ trong bậc
      </p>
      <div className="grid grid-cols-2 gap-2">
        <Button icon={<RotateCcw className="size-4" />} onClick={onRetry} className={onNext ? '' : 'col-span-2'}>
          Luyện lại
        </Button>
        {onNext && (
          <Button variant="primary" icon={<ArrowRight className="size-4" />} onClick={onNext}>
            {nextLabel ?? 'Chặng tiếp'}
          </Button>
        )}
      </div>
    </Card>
  )
}

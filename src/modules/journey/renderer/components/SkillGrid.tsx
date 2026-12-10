// Tổng quan sáu kỹ năng
import type { SkillLevel } from '@shared/types'
import { CefrBadge, ProgressBar, cx } from '@/components/ui'
import { useL, useTx } from '@/i18n'
import { SKILL_META } from '../shared'

// Lưới CEFR và tiến độ từng kỹ năng
export function SkillGrid({ skills, compact }: { skills: SkillLevel[]; compact?: boolean }) {
  const L = useL()
  const tx = useTx()
  const sourceLabel = (s: SkillLevel) =>
    s.source === 'assessment'
      ? s.estimated
        ? L('test · estimated', 'kiểm tra · ước lượng')
        : L('placement test', 'bài kiểm tra')
      : s.source === 'progress'
        ? L('from practice', 'từ luyện tập')
        : L('self-reported', 'tự đánh giá')
  // Số cột theo bề rộng khung chứa (không theo cửa sổ): thẻ không bao giờ hẹp tới mức cắt nhãn CEFR
  return (
    <div className="@container">
      <div
        className={cx('grid gap-3', compact ? 'grid-cols-2 @md:grid-cols-3' : 'grid-cols-2 @lg:grid-cols-3')}
        data-testid="journey-skills"
      >
        {skills.map((s) => {
          const meta = SKILL_META[s.skill]
          const Icon = meta.icon
          return (
            <div key={s.skill} className="rounded-card border border-line bg-surface-2/60 p-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2 text-body font-medium">
                  <Icon className="size-4 shrink-0 text-accent" />
                  <span className="truncate">{tx(meta.label)}</span>
                </div>
                <CefrBadge level={s.cefr} className="shrink-0" />
              </div>
              <ProgressBar value={s.score} max={100} className="mt-2.5 h-1.5" />
              <div className="mt-1.5 flex justify-between text-caption text-faint">
                <span>{sourceLabel(s)}</span>
                <span className="tabular-nums">{Math.round(s.score)}%</span>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

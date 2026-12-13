// Hiện XP nhận được và nhiệm vụ ngày dạng toast; chỉ cột mốc lớn (lên cấp, thành tích) mới bật thẻ chúc mừng che màn hình.
// Nhiệm vụ ngày hay xong ngay giữa phiên ôn thẻ: chặn bằng hộp phải bấm 'Tiếp tục' làm đứt nhịp học (PLAN UX 6.3, d-shell-ds-21).
import { AnimatePresence, motion } from 'framer-motion'
import { Award, Check, PartyPopper, ScrollText, Star } from 'lucide-react'
import { useCallback, useEffect, useRef } from 'react'
import { useL } from '../../i18n'
import { usePrefersReducedMotion } from '../../lib/motion'
import { useApp } from '../../lib/store'
import type { Reward } from '@shared/types'
import { Button, useEscapeLayer } from '../ui'

const CONFETTI_COLORS = ['var(--accent)', 'var(--accent-2)', '#fbbf24', '#f472b6', '#4ade80']

// Hiệu ứng pháo giấy
function Confetti() {
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" data-testid="reward-confetti">
      {Array.from({ length: 36 }, (_, i) => (
        <motion.span
          key={i}
          className="absolute top-1/2 left-1/2 block size-2 rounded-control"
          style={{ background: CONFETTI_COLORS[i % CONFETTI_COLORS.length] }}
          initial={{ x: 0, y: 0, opacity: 1, rotate: 0 }}
          animate={{
            x: Math.cos((i / 36) * Math.PI * 2) * (120 + (i % 5) * 30),
            y: Math.sin((i / 36) * Math.PI * 2) * (90 + (i % 7) * 20) + 60,
            opacity: 0,
            rotate: 360,
          }}
          transition={{ duration: 1.4, ease: 'easeOut' }}
        />
      ))}
    </div>
  )
}

// Cột mốc lớn: lên cấp hoặc mở thành tích. Nhiệm vụ ngày đi cùng cột mốc vẫn được liệt kê trong thẻ.
const isBig = (r: Reward) => r.levelUp !== null || r.achievementsUnlocked.length > 0

// Toast XP và thẻ chúc mừng
export function RewardCelebration() {
  const L = useL()
  const rewards = useApp((s) => s.rewards)
  const shift = useApp((s) => s.shiftReward)
  const clearRewards = useApp((s) => s.clearRewards)
  const toast = useApp((s) => s.toast)
  const lang = useApp((s) => s.settings?.uiLanguage ?? 'vi')
  const current = rewards[0]
  const big = !!current && isBig(current)
  // Giảm chuyển động: thẻ và nền hiện thẳng (không qua khung hình đầu mờ/thu nhỏ), không pháo giấy; đóng cũng tức thì
  // nhờ skipAnimations ở App.tsx
  const still = usePrefersReducedMotion()

  // Nhấp đúp hoặc giữ Esc không được bỏ thẻ kế khi chưa thấy: mỗi thẻ bỏ qua đóng trong 400 ms đầu
  const shownAt = useRef(0)
  useEffect(() => {
    shownAt.current = Date.now()
  }, [current])
  const next = useCallback(() => {
    if (Date.now() - shownAt.current >= 400) shift()
  }, [shift])
  useEscapeLayer(big, next)
  // Số thẻ chúc mừng còn chờ sau thẻ này (có thể nhiều thành tựu cùng lúc)
  const remaining = rewards.slice(1).filter(isBig).length

  // Thẻ nhỏ: hiện toast (nhiệm vụ ngày vừa xong, hoặc XP) rồi chuyển thẻ kế – không chặn bài đang làm
  useEffect(() => {
    if (current && !big) {
      if (current.questsCompleted.length > 0) {
        const names = current.questsCompleted.map((q) => (lang === 'vi' ? q.titleVi : q.title)).join(', ')
        toast({
          kind: 'xp',
          title: `${L('Quest complete', 'Xong nhiệm vụ')}: ${names}`,
          body: `+${current.xpGained} XP`,
        })
      } else if (current.xpGained >= 5) toast({ kind: 'xp', title: `+${current.xpGained} XP` })
      shift()
    }
  }, [current, big, shift, toast, lang, L])

  return (
    <AnimatePresence>
      {current && big && (
        <motion.div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/50"
          initial={still ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={next}
          data-testid="reward-backdrop"
        >
          <motion.div
            className="relative max-h-[90vh] w-full max-w-sm overflow-x-hidden overflow-y-auto rounded-card border border-line-strong bg-surface p-8 text-center shadow-card"
            initial={still ? false : { scale: 0.8, y: 20 }}
            animate={{ scale: 1, y: 0 }}
            transition={{ type: 'spring', stiffness: 260, damping: 18 }}
            onClick={(e) => e.stopPropagation()}
            data-testid="reward-card"
          >
            {!still && <Confetti />}
            <div className="relative">
              <div className="mx-auto mb-4 flex size-16 items-center justify-center rounded-card bg-accent text-accent-ink">
                {current.levelUp ? (
                  <PartyPopper className="size-8" />
                ) : current.achievementsUnlocked.length ? (
                  <Award className="size-8" />
                ) : (
                  <ScrollText className="size-8" />
                )}
              </div>
              {current.levelUp && (
                <h2 className="font-display text-title font-semibold">
                  {L('Level', 'Cấp')} <span className="text-accent">{current.levelUp}</span>!
                </h2>
              )}
              {current.achievementsUnlocked.map((a) => (
                <div key={a.key} className="mt-3">
                  <div className="text-caption font-semibold text-warning">
                    {L('Achievement unlocked', 'Mở khóa thành tích')}
                  </div>
                  <div className="font-display text-subtitle font-semibold">{lang === 'vi' ? a.titleVi : a.title}</div>
                  <div className="text-body text-muted">{lang === 'vi' ? a.descriptionVi : a.description}</div>
                </div>
              ))}
              {current.questsCompleted.map((q) => (
                <div key={q.id} className="mt-3 text-body">
                  <Check className="mr-1 inline size-4 text-success" /> {lang === 'vi' ? q.titleVi : q.title}{' '}
                  <span className="text-warning">+{q.xpReward} XP</span>
                </div>
              ))}
              <div className="mt-4 flex items-center justify-center gap-1 text-body-lg font-bold text-warning">
                <Star className="size-5 fill-warning" />+{current.xpGained} XP
              </div>
              <Button variant="primary" className="mt-6 w-full" onClick={next} autoFocus data-testid="reward-continue">
                {L('Keep going', 'Tiếp tục')}
              </Button>
              {remaining > 0 && (
                <div className="mt-3 flex items-center justify-between text-caption text-muted">
                  <span data-testid="reward-remaining">
                    {L(`${remaining} more waiting`, `Còn ${remaining} thành tích nữa`)}
                  </span>
                  <button
                    className="font-semibold text-accent hover:underline"
                    onClick={clearRewards}
                    data-testid="reward-skip-all"
                  >
                    {L('Skip all', 'Bỏ qua tất cả')}
                  </button>
                </div>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

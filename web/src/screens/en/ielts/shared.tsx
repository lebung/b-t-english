// Phần dùng chung của màn IELTS: nạp gói đề lười, nhãn kỹ năng, đồng hồ thi, thanh dưới cố định
import { BookOpen, Clock, Headphones, Mic, PenLine, type LucideIcon } from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { Button, Card, cx, Spinner } from '../../../components/ui'
import { examClock, loadPack, type IeltsPack, type IeltsSkill } from '../../../lib/en-produce/ielts'

export const SKILL_META: Record<IeltsSkill, { icon: LucideIcon; en: string; vi: string; minutes: number }> = {
  listening: { icon: Headphones, en: 'Listening', vi: 'Nghe', minutes: 30 },
  reading: { icon: BookOpen, en: 'Reading', vi: 'Đọc', minutes: 60 },
  writing: { icon: PenLine, en: 'Writing', vi: 'Viết', minutes: 60 },
  speaking: { icon: Mic, en: 'Speaking', vi: 'Nói', minutes: 14 },
}

// Gói đề (~1.8 MB) chỉ nạp khi mở IELTS
export function usePack(): { pack: IeltsPack | null; error: boolean; retry: () => void } {
  const [pack, setPack] = useState<IeltsPack | null>(null)
  const [error, setError] = useState(false)
  const [n, setN] = useState(0)
  useEffect(() => {
    let alive = true
    setError(false)
    loadPack()
      .then((p) => alive && setPack(p))
      .catch(() => alive && setError(true))
    return () => {
      alive = false
    }
  }, [n])
  return { pack, error, retry: () => setN((x) => x + 1) }
}

// Khung chờ / lỗi khi nạp gói đề
export function PackGate({
  state,
  children,
}: {
  state: ReturnType<typeof usePack>
  children: (p: IeltsPack) => ReactNode
}) {
  if (state.pack) return <>{children(state.pack)}</>
  if (state.error)
    return (
      <Card className="space-y-3 text-center">
        <p className="text-sm text-muted">Không nạp được bộ đề IELTS. Kiểm tra bộ nhớ máy rồi thử lại.</p>
        <Button onClick={state.retry}>Thử lại</Button>
      </Card>
    )
  return (
    <div className="flex flex-col items-center gap-2 py-16 text-sm text-muted">
      <Spinner />
      Đang mở bộ đề IELTS…
    </div>
  )
}

// Đồng hồ thi: chỉ chạy khi màn hình đang mở; báo hết giờ một lần
export function useExamTimer(minutes: number, initial: number, onTimeUp?: () => void) {
  const base = useRef(initial)
  const since = useRef(Date.now())
  const [, setTick] = useState(0)
  const fired = useRef(false)
  const cb = useRef(onTimeUp)
  cb.current = onTimeUp
  const elapsed = useCallback(
    () => base.current + (document.visibilityState === 'visible' ? (Date.now() - since.current) / 1000 : 0),
    [],
  )
  useEffect(() => {
    const onVis = () => {
      if (document.visibilityState === 'hidden') base.current += (Date.now() - since.current) / 1000
      since.current = Date.now()
    }
    document.addEventListener('visibilitychange', onVis)
    const t = window.setInterval(() => {
      setTick((x) => x + 1)
      if (!fired.current && minutes > 0 && elapsed() >= minutes * 60) {
        fired.current = true
        cb.current?.()
      }
    }, 1000)
    return () => {
      document.removeEventListener('visibilitychange', onVis)
      window.clearInterval(t)
    }
  }, [elapsed, minutes])
  const e = Math.floor(elapsed())
  return { elapsed: e, left: minutes * 60 - e, now: elapsed }
}

// Đồng hồ còn lại (đỏ khi dưới 5 phút)
export function TimeLeft({ left }: { left: number }) {
  return (
    <span
      className={cx(
        'inline-flex items-center gap-1 font-mono text-sm tabular-nums',
        left < 300 ? 'text-danger' : 'text-muted',
      )}
      aria-label="Thời gian còn lại"
    >
      <Clock className="size-4" /> {examClock(left)}
    </span>
  )
}

// Thanh hành động cố định dưới màn hình (chế độ tập trung)
export function BottomBar({ children }: { children: ReactNode }) {
  return (
    <>
      <div className="h-20" aria-hidden />
      <div className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t border-line bg-layer/95 backdrop-blur">
        <div className="mx-auto flex max-w-xl items-center gap-2 px-4 py-2">{children}</div>
      </div>
    </>
  )
}

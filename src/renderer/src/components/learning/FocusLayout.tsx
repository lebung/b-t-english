// Chế độ tập trung (PLAN 2.1): khung màn làm bài khi Shell ở bố cục `focus` (không thanh bên, thanh trên, ô tìm).
// Thanh trên mảnh: Thoát · tên bài · trạng thái (đồng hồ, tiến độ) · một nút phụ. Thân câu hỏi bên trái, cột phụ
// (lưới câu) bên phải từ 1024px. Hàng nút dính đáy nên Trước/Sau luôn thấy mà không cần cuộn.
// Dùng chung cho ISTQB (GĐ2), IELTS và bài tập Java (GĐ5).
import { LogOut } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { requestFocusExit, setFocusExitHandler, type FocusExitRequest } from '../../lib/focusExit'
import { scrollMainToTop } from '../../lib/scroll'
import { Button, cx, Modal } from '../ui'

/** Lời hộp thoại Thoát, giống nhau trên hai nền tảng (PLAN 2.1). */
export const FOCUS_EXIT_TEXT = {
  exit: 'Thoát',
  title: 'Bài đã được lưu. Bạn muốn làm gì?',
  body: 'Lần sau mở lại, bạn làm tiếp đúng câu đang dừng. Đồng hồ dừng cho tới khi bạn quay lại.',
  resume: 'Tiếp tục làm bài',
  saveExit: 'Lưu và thoát',
  discard: 'Hủy bài này',
  discardTitle: 'Hủy bài đang làm?',
  discardBody: 'Bài chưa nộp sẽ bị xóa và không được tính vào lịch sử.',
  discardConfirm: 'Hủy bài',
  back: 'Quay lại',
} as const

export interface FocusExitOptions {
  /** Trang về khi "Lưu và thoát" */
  to: string
  /** false: chưa có gì để lưu (đang tải, lỗi) nên Thoát đi luôn, không hỏi */
  confirm?: boolean
  /** Lưu phần đang làm trước khi rời */
  onSave?: () => Promise<unknown> | void
  /** Có thì hộp thoại có "Hủy bài này" (hỏi lại một lần). Tự điều hướng sau khi hủy. */
  onDiscard?: () => Promise<unknown> | void
}

// Hộp thoại Thoát: Tiếp tục làm bài · Lưu và thoát (mặc định, nhận focus) · Hủy bài này (nguy hiểm, hỏi lại)
export function FocusExitDialog({
  open,
  canDiscard,
  busy,
  onResume,
  onSaveExit,
  onDiscard,
}: {
  open: boolean
  canDiscard: boolean
  busy?: boolean
  onResume: () => void
  onSaveExit: () => void
  onDiscard: () => void
}) {
  const [stage, setStage] = useState<'menu' | 'discard'>('menu')
  const safe = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (!open) setStage('menu')
  }, [open])
  // Đổi bước trong cùng hộp thoại thì focus về nút an toàn của bước đó
  useEffect(() => {
    if (open && stage === 'discard') safe.current?.focus()
  }, [open, stage])
  const discarding = stage === 'discard'
  return (
    <Modal
      open={open}
      onClose={discarding ? () => setStage('menu') : onResume}
      title={discarding ? FOCUS_EXIT_TEXT.discardTitle : FOCUS_EXIT_TEXT.title}
      footer={
        discarding ? (
          <>
            <Button ref={safe} variant="ghost" onClick={() => setStage('menu')}>
              {FOCUS_EXIT_TEXT.back}
            </Button>
            <Button variant="danger" loading={busy} onClick={onDiscard} data-testid="focus-exit-discard-confirm">
              {FOCUS_EXIT_TEXT.discardConfirm}
            </Button>
          </>
        ) : (
          <>
            {canDiscard && (
              <Button
                variant="danger"
                className="mr-auto"
                onClick={() => setStage('discard')}
                data-testid="focus-exit-discard"
              >
                {FOCUS_EXIT_TEXT.discard}
              </Button>
            )}
            <Button variant="ghost" onClick={onResume} data-testid="focus-exit-resume">
              {FOCUS_EXIT_TEXT.resume}
            </Button>
            <Button
              variant="primary"
              loading={busy}
              onClick={onSaveExit}
              data-autofocus=""
              data-testid="focus-exit-save"
            >
              {FOCUS_EXIT_TEXT.saveExit}
            </Button>
          </>
        )
      }
    >
      <p className="text-body text-muted" data-testid="focus-exit-dialog">
        {discarding ? FOCUS_EXIT_TEXT.discardBody : FOCUS_EXIT_TEXT.body}
      </p>
    </Modal>
  )
}

// Khung màn tập trung
export function FocusLayout({
  title,
  status,
  action,
  progress,
  aside,
  footer,
  exit,
  scrollKey,
  children,
  testId,
}: {
  /** Tên bài, một dòng (cắt bớt, đủ tên trong title) */
  title: string
  /** Trạng thái giữa thanh trên: đồng hồ, "3/40 đã trả lời" */
  status?: ReactNode
  /** Một nút phụ ở cuối thanh trên (ví dụ "Nộp bài") */
  action?: ReactNode
  /** Vạch tiến độ mảnh ở mép dưới thanh trên, 0–1 */
  progress?: { value: number; label: string; now: number; max: number }
  /** Cột phụ bên phải từ 1024px (lưới câu); dưới 1024px xuống dưới thân bài */
  aside?: ReactNode
  /** Hàng nút dính đáy: Trước · Đánh dấu · Sau */
  footer?: ReactNode
  exit: FocusExitOptions
  /** Đổi giá trị (sang câu khác) thì cuộn vùng chính về đầu */
  scrollKey?: string | number
  children: ReactNode
  testId?: string
}) {
  const navigate = useNavigate()
  const [pending, setPending] = useState<FocusExitRequest | null>(null)
  const [busy, setBusy] = useState(false)
  const opts = useRef(exit)
  useEffect(() => {
    opts.current = exit
  })

  // Rời màn: tới trang được yêu cầu (phím tắt) hoặc trang mặc định
  const leave = (req: FocusExitRequest) => {
    navigate(req.to ?? opts.current.to)
    req.then?.()
  }
  const leaveRef = useRef(leave)
  useEffect(() => {
    leaveRef.current = leave
  })

  // Nhận phím tắt toàn cục của Shell: hỏi qua hộp thoại Thoát (hoặc đi luôn khi chưa có gì để lưu)
  useEffect(
    () =>
      setFocusExitHandler((req) => {
        if (opts.current.confirm === false) leaveRef.current(req)
        else setPending(req)
      }),
    [],
  )

  // Sang câu mới thì về đầu câu
  const firstScroll = useRef(true)
  useEffect(() => {
    if (firstScroll.current) {
      firstScroll.current = false
      return
    }
    scrollMainToTop()
  }, [scrollKey])

  const saveExit = async () => {
    const req = pending ?? {}
    setBusy(true)
    try {
      await opts.current.onSave?.()
    } finally {
      setBusy(false)
    }
    setPending(null)
    leave(req)
  }
  const discard = async () => {
    setBusy(true)
    try {
      await opts.current.onDiscard?.()
    } finally {
      setBusy(false)
      setPending(null)
    }
  }

  return (
    <div className="flex min-h-full flex-col" data-testid={testId} data-layout="focus">
      <header className="sticky top-0 z-20 shrink-0 border-b border-line bg-layer">
        <div className="mx-auto flex h-14 w-full max-w-6xl items-center gap-4 px-6 max-[900px]:gap-2 max-[900px]:px-4">
          <Button
            variant="ghost"
            icon={<LogOut className="size-4 -scale-x-100" />}
            onClick={() => (exit.confirm === false ? leave({}) : requestFocusExit({}))}
            data-testid="focus-exit"
          >
            {FOCUS_EXIT_TEXT.exit}
          </Button>
          <h1 className="min-w-0 flex-1 truncate font-display text-subtitle font-semibold" title={title}>
            {title}
          </h1>
          {status && <div className="flex shrink-0 items-center gap-3">{status}</div>}
          {action}
        </div>
        {progress && (
          <div
            className="absolute inset-x-0 -bottom-px h-0.5"
            role="progressbar"
            aria-label={progress.label}
            aria-valuenow={progress.now}
            aria-valuemin={0}
            aria-valuemax={progress.max}
          >
            <div className="h-full bg-accent" style={{ width: `${Math.min(1, Math.max(0, progress.value)) * 100}%` }} />
          </div>
        )}
      </header>

      <div
        className={cx(
          'mx-auto grid w-full max-w-6xl flex-1 items-start gap-5 px-6 py-4 max-[900px]:px-4',
          aside ? 'lg:grid-cols-[minmax(0,1fr)_260px]' : undefined,
        )}
      >
        <div className="min-w-0">{children}</div>
        {aside && (
          <aside className="lg:sticky lg:top-[calc(4.5rem+1px)] lg:max-h-[calc(100vh-9.5rem-2px)] lg:overflow-y-auto">
            {aside}
          </aside>
        )}
      </div>

      {footer && (
        <footer className="sticky bottom-0 z-20 shrink-0 border-t border-line bg-layer">
          <div className="mx-auto flex min-h-16 w-full max-w-6xl flex-wrap items-center gap-2 px-6 py-3 max-[900px]:px-4">
            {footer}
          </div>
        </footer>
      )}

      <FocusExitDialog
        open={pending !== null}
        canDiscard={!!exit.onDiscard}
        busy={busy}
        onResume={() => setPending(null)}
        onSaveExit={() => void saveExit()}
        onDiscard={() => void discard()}
      />
    </div>
  )
}

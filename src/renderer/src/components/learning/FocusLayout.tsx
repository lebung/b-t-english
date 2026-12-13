// Chế độ tập trung (PLAN 2.1): khung màn làm bài khi Shell ở bố cục `focus` (không thanh bên, thanh trên, ô tìm).
// Thanh trên mảnh: Thoát · tên bài · trạng thái (đồng hồ, tiến độ) · một nút phụ. Thân câu hỏi bên trái, cột phụ
// (lưới câu) bên phải từ 1024px. Hàng nút dính đáy nên Trước/Sau luôn thấy mà không cần cuộn.
// Dùng chung cho ISTQB (GĐ2), IELTS và bài tập Java (GĐ5).
import { FOCUS_EXIT } from '@shared/focusExit'
import { LogOut } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { requestFocusExit, setFocusExitHandler, type FocusExitRequest } from '../../lib/focusExit'
import { scrollMainToTop } from '../../lib/scroll'
import { Button, ConfirmDialog, cx, Modal } from '../ui'

/** Lời hộp thoại Thoát, giống nhau trên hai nền tảng (PLAN 2.1): lấy từ `src/shared/focusExit.ts`. */
export const FOCUS_EXIT_TEXT = {
  exit: 'Thoát',
  title: FOCUS_EXIT.message.vi,
  body: 'Lần sau mở lại, bạn làm tiếp đúng câu đang dừng. Đồng hồ dừng cho tới khi bạn quay lại.',
  resume: FOCUS_EXIT.continue.vi,
  saveExit: FOCUS_EXIT.saveExit.vi,
  discard: FOCUS_EXIT.discard.vi,
  discardTitle: FOCUS_EXIT.discardTitle.vi,
  discardBody: FOCUS_EXIT.discardMessage.vi,
  discardConfirm: FOCUS_EXIT.discardConfirm.vi,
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

// Hộp thoại Thoát: Tiếp tục làm bài · Lưu và thoát (mặc định, nhận focus) · Hủy bài này (nguy hiểm). "Hủy bài này"
// mở ConfirmDialog (PLAN 2.5): "Tiếp tục làm bài" (nút an toàn, nhận focus) · "Xóa bài làm" (nguy hiểm)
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
  useEffect(() => {
    if (!open) setStage('menu')
  }, [open])
  return (
    <>
      <Modal
        open={open && stage === 'menu'}
        onClose={onResume}
        title={FOCUS_EXIT_TEXT.title}
        footer={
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
        }
      >
        <p className="text-body text-muted" data-testid="focus-exit-dialog">
          {FOCUS_EXIT_TEXT.body}
        </p>
      </Modal>
      <ConfirmDialog
        open={open && stage === 'discard'}
        title={FOCUS_EXIT_TEXT.discardTitle}
        body={FOCUS_EXIT_TEXT.discardBody}
        cancelLabel={FOCUS_EXIT_TEXT.resume}
        confirmLabel={FOCUS_EXIT_TEXT.discardConfirm}
        danger
        loading={busy}
        confirmTestId="focus-exit-discard-confirm"
        onConfirm={onDiscard}
        onCancel={onResume}
      />
    </>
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
  fill,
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
  /** Không gian làm việc cao bằng cửa sổ (bài tập Java, PLAN 5.3): thân trải hết bề ngang, không cuộn cả trang;
   *  con tự chia cột và tự cuộn từng cột. Bỏ qua `aside`. */
  fill?: boolean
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
    <div className={cx('flex flex-col', fill ? 'h-full' : 'min-h-full')} data-testid={testId} data-layout="focus">
      <header className="sticky top-0 z-20 shrink-0 border-b border-line bg-layer">
        <div
          className={cx(
            'mx-auto flex h-14 w-full items-center gap-4 px-6 max-[900px]:gap-2 max-[900px]:px-4',
            !fill && 'max-w-6xl',
          )}
        >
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

      {fill ? (
        <div className="flex min-h-0 w-full flex-1 flex-col px-6 py-4 max-[900px]:px-4">{children}</div>
      ) : (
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
      )}

      {footer && (
        <footer className="sticky bottom-0 z-20 shrink-0 border-t border-line bg-layer">
          {/* Cùng bề ngang với thanh trên và thân bài (fill: trải hết; duyệt GĐ5 Reading/Writing 1280) */}
          <div
            className={cx(
              'mx-auto flex min-h-16 w-full flex-wrap items-center gap-2 px-6 py-3 max-[900px]:px-4',
              !fill && 'max-w-6xl',
            )}
          >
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

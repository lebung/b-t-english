// Chế độ tập trung trên điện thoại (PLAN UX 2.1): màn làm bài thay thanh trên của khung app bằng header thu gọn
// "lùi · tên bài · đồng hồ" (không có nút đổi chế độ, đồng bộ, Cài đặt). Nút lùi mở hộp thoại Thoát.
// Cùng tên và cùng lời với bản máy tính: FocusLayout, ExitDialog, lời trong src/shared/focusExit.ts.
import { ChevronLeft } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router-dom'
import { create } from 'zustand'
import { focusExitText } from '@shared/focusExit'
import { useApp } from '../store'
import { Button, Sheet } from './ui'

// Chỗ gắn header tập trung trong khung app và số FocusLayout đang hiện
interface FocusSlotState {
  el: HTMLElement | null
  count: number
}
export const useFocusSlot = create<FocusSlotState>(() => ({ el: null, count: 0 }))

/** Còn trang trước trong app (idx của react-router); mở thẳng link hoặc vừa mở app thì không. */
export const canGoBack = () => ((window.history.state as { idx?: number } | null)?.idx ?? 0) > 0

/** Lời hộp thoại Thoát theo ngôn ngữ giao diện. */
export function useFocusExitText() {
  const lang = useApp((s) => s.lang)
  return focusExitText(lang)
}

/**
 * Khung màn tập trung. Header (portal vào khung app): nút lùi, tên bài, `meta` (đồng hồ) và vạch tiến độ.
 * onExit: nút lùi gọi hàm này (mở ExitDialog); không có thì quay lại như trang chi tiết.
 */
export function FocusLayout({
  title,
  meta,
  progress,
  onExit,
  back,
  children,
}: {
  title: string
  meta?: ReactNode
  /** 0..1, vẽ vạch mảnh ở mép dưới header. */
  progress?: number
  onExit?: () => void
  /** Đường quay lại khi không có onExit và không còn lịch sử. */
  back?: string
  children: ReactNode
}) {
  const slot = useFocusSlot((s) => s.el)
  const navigate = useNavigate()
  const text = useFocusExitText()
  useEffect(() => {
    useFocusSlot.setState((s) => ({ count: s.count + 1 }))
    return () => useFocusSlot.setState((s) => ({ count: Math.max(0, s.count - 1) }))
  }, [])
  const goBack = () => (canGoBack() ? navigate(-1) : navigate(back ?? '/', { replace: true }))
  const header = (
    <>
      <div className="flex h-12 items-center gap-1 pl-1 pr-3">
        <button
          type="button"
          onClick={onExit ?? goBack}
          aria-label={onExit ? text.title : 'Quay lại'}
          className="inline-flex size-11 shrink-0 items-center justify-center rounded-control text-muted active:bg-surface-2"
          data-testid="focus-exit"
        >
          <ChevronLeft className="size-6" />
        </button>
        <h1 className="min-w-0 flex-1 truncate text-body-lg font-semibold">{title}</h1>
        {meta}
      </div>
      {progress !== undefined && (
        <div className="h-0.5 bg-surface-3" aria-hidden>
          <div
            className="h-full bg-accent"
            style={{ width: `${Math.round(Math.min(1, Math.max(0, progress)) * 100)}%` }}
          />
        </div>
      )}
    </>
  )
  return (
    <>
      {slot && createPortal(header, slot)}
      {children}
    </>
  )
}

/**
 * Hộp thoại Thoát (PLAN 2.1): "Lưu và thoát" là nút chính và có focus; "Tiếp tục làm bài" đóng hộp thoại;
 * "Hủy bài này" (nguy hiểm) sang bước xác nhận "Xóa bài làm" (PLAN 2.5).
 */
export function ExitDialog({
  open,
  onContinue,
  onSaveExit,
  onDiscard,
  discardMessage,
}: {
  open: boolean
  onContinue: () => void
  onSaveExit: () => void
  onDiscard: () => void
  /** Lời bước xác nhận xóa riêng của màn (ví dụ lượt luyện OCP: câu đã kiểm tra vẫn tính). */
  discardMessage?: string
}) {
  const text = useFocusExitText()
  const [step, setStep] = useState<'ask' | 'discard'>('ask')
  useEffect(() => {
    if (open) setStep('ask')
  }, [open])
  return (
    <Sheet open={open} onClose={onContinue} title={step === 'ask' ? text.title : text.discardTitle}>
      {step === 'ask' ? (
        <div className="space-y-3" data-testid="exit-dialog">
          <p className="text-muted">{text.message}</p>
          <div className="grid gap-2">
            <Button variant="primary" size="lg" autoFocus onClick={onSaveExit} data-testid="exit-save">
              {text.saveExit}
            </Button>
            <Button onClick={onContinue} data-testid="exit-continue">
              {text.continue}
            </Button>
            <Button variant="danger" className="mt-2" onClick={() => setStep('discard')} data-testid="exit-discard">
              {text.discard}
            </Button>
          </div>
        </div>
      ) : (
        <div className="space-y-3" data-testid="exit-discard-confirm">
          <p className="text-muted">{discardMessage ?? text.discardMessage}</p>
          <div className="grid grid-cols-2 gap-2">
            <Button autoFocus onClick={onContinue}>
              {text.continue}
            </Button>
            <Button variant="danger" onClick={onDiscard} data-testid="exit-discard-confirm-button">
              {text.discardConfirm}
            </Button>
          </div>
        </div>
      )}
    </Sheet>
  )
}

// Bắt đầu một bài ISTQB khi có thể đang có bài dở (PLAN 2.5, d-istqb-12): nút bắt đầu không bị làm mờ; bấm mà còn
// bài chưa nộp thì hỏi "Làm tiếp bài cũ" (mặc định) hoặc "Hủy bài cũ và bắt đầu đề này". Không đổi cách lưu bài:
// main vẫn chỉ cho một bài dở, hủy bài cũ dùng đúng istqb:discard như hộp thoại Thoát.
import { RUNNING_ATTEMPT, runningAttemptText } from '@shared/focusExit'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Button, ErrorState, Modal } from '@/components/ui'
import { api, toApiError } from '@/lib/api'

/** Lời chung hai nền tảng (`src/shared/focusExit.ts`, RUNNING_ATTEMPT). */
export const IN_PROGRESS_TEXT = {
  title: RUNNING_ATTEMPT.title.vi,
  body: (title: string) => runningAttemptText('vi', title).message,
  resume: RUNNING_ATTEMPT.resume.vi,
  replace: RUNNING_ATTEMPT.replace.vi,
} as const

interface Running {
  attemptId: string
  title: string
}

/**
 * `start(fn)`: kiểm bài dở trước (không gọi AI hay dựng đề khi đang có bài dở), không có thì chạy `fn` (trả về id bài
 * mới) rồi mở màn thi. Lỗi khác ném lại cho nơi gọi hiện. Đặt `dialog` vào trang.
 */
export function useExamStart() {
  const navigate = useNavigate()
  const [pending, setPending] = useState<{ running: Running; fn: () => Promise<string> } | null>(null)
  const [busy, setBusy] = useState<'resume' | 'replace' | null>(null)
  const [err, setErr] = useState<string | null>(null)

  const open = (fn: () => Promise<string>, running: Running) => {
    setErr(null)
    setPending({ running, fn })
  }

  const start = async (fn: () => Promise<string>, known?: Running | null) => {
    const running = known === undefined ? (await api('istqb:overview', undefined)).inProgress : known
    if (running) return open(fn, running)
    try {
      navigate(`/istqb/exam/${await fn()}`)
    } catch (e) {
      // Bài dở vừa được tạo ở nơi khác (đồng bộ, cửa sổ khác): vẫn hỏi thay vì báo lỗi
      if (toApiError(e).code !== 'in_progress') throw e
      const now = (await api('istqb:overview', undefined)).inProgress
      if (!now) throw e
      open(fn, now)
    }
  }

  const close = () => {
    if (!busy) setPending(null)
  }
  const resume = () => {
    if (!pending) return
    setBusy('resume')
    navigate(`/istqb/exam/${pending.running.attemptId}`)
  }
  const replace = async () => {
    if (!pending) return
    setBusy('replace')
    setErr(null)
    try {
      await api('istqb:discard', { attemptId: pending.running.attemptId })
      const id = await pending.fn()
      setPending(null)
      navigate(`/istqb/exam/${id}`)
    } catch (e) {
      setErr(toApiError(e).message)
    } finally {
      setBusy(null)
    }
  }

  const dialog = (
    <Modal
      open={pending !== null}
      onClose={close}
      title={IN_PROGRESS_TEXT.title}
      footer={
        <>
          <Button
            variant="danger"
            className="mr-auto"
            loading={busy === 'replace'}
            disabled={busy === 'resume'}
            onClick={() => void replace()}
            data-testid="istqb-inprogress-replace"
          >
            {IN_PROGRESS_TEXT.replace}
          </Button>
          <Button
            variant="primary"
            loading={busy === 'resume'}
            disabled={busy === 'replace'}
            onClick={resume}
            data-autofocus=""
            data-testid="istqb-inprogress-resume"
          >
            {IN_PROGRESS_TEXT.resume}
          </Button>
        </>
      }
    >
      <p className="text-body text-muted" data-testid="istqb-inprogress-dialog">
        {pending && IN_PROGRESS_TEXT.body(pending.running.title)}
      </p>
      {err && (
        <div className="mt-2">
          <ErrorState compact error={err} />
        </div>
      )}
    </Modal>
  )

  return { start, dialog }
}

// Báo bản dịch một câu chưa ổn (cùng nội dung với app điện thoại): chọn loại lỗi, ghi chú ngắn, gửi qua đồng bộ
import { MessageSquareWarning } from 'lucide-react'
import { useState } from 'react'
import { Button, ChoiceCard, ErrorState, Field, Input, Modal } from '@/components/ui'
import { api, toApiError, type ApiError } from '@/lib/api'

export const TRANSLATION_ISSUES = [
  { value: 'meaning', label: 'Sai hoặc lệch nghĩa' },
  { value: 'hint', label: 'Lộ hoặc gợi ý đáp án' },
  { value: 'unclear', label: 'Khó hiểu, đọc gượng' },
  { value: 'term', label: 'Dịch sai thuật ngữ' },
] as const
type Issue = (typeof TRANSLATION_ISSUES)[number]['value']

export function ReportTranslation({ qid, hash }: { qid: string; hash: string }) {
  const [open, setOpen] = useState(false)
  const [issue, setIssue] = useState<Issue>('meaning')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<ApiError | null>(null)
  const [sent, setSent] = useState(false)
  if (sent)
    return (
      <span className="text-caption text-success" role="status" data-testid="istqb-report-translation-sent">
        Đã gửi báo lỗi dịch, cảm ơn bạn!
      </span>
    )
  const send = async () => {
    setBusy(true)
    setErr(null)
    try {
      await api('istqb:reportTranslation', { qid, hash, issue, note })
      setSent(true)
      setOpen(false)
    } catch (e) {
      setErr(toApiError(e))
    } finally {
      setBusy(false)
    }
  }
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex items-center gap-1 text-muted hover:text-text hover:underline"
        data-testid="istqb-report-translation"
      >
        <MessageSquareWarning className="size-3.5" /> Báo dịch chưa ổn
      </button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Bản dịch câu này chưa ổn?"
        footer={
          <>
            <Button variant="ghost" onClick={() => setOpen(false)}>
              Quay lại
            </Button>
            <Button
              variant="primary"
              loading={busy}
              onClick={() => void send()}
              data-testid="istqb-report-translation-send"
            >
              Gửi báo lỗi
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-2" role="group" aria-label="Loại lỗi dịch">
            {TRANSLATION_ISSUES.map((x) => (
              <ChoiceCard
                key={x.value}
                selected={issue === x.value}
                onClick={() => setIssue(x.value)}
                className="p-3"
                testId={`istqb-report-issue-${x.value}`}
              >
                <span className="text-body">{x.label}</span>
              </ChoiceCard>
            ))}
          </div>
          <Field label="Ghi chú (không bắt buộc)">
            <Input
              value={note}
              maxLength={500}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Ví dụ: nên dịch là…"
            />
          </Field>
          {err && <ErrorState compact error={err} onRetry={() => void send()} />}
          <p className="text-caption text-faint">
            Báo lỗi chỉ gửi mã câu và nội dung bạn ghi, không kèm đáp án bạn chọn. Gửi lên ở lần đồng bộ tới (cần đăng
            nhập tài khoản).
          </p>
        </div>
      </Modal>
    </>
  )
}

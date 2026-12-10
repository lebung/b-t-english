// Xoá quá trình học của chế độ đang dùng, và xoá tài khoản: xác nhận 3 bước (đọc → gõ chữ → chờ đếm ngược)
import { AlertTriangle, Eraser, UserX } from 'lucide-react'
import { useEffect, useState } from 'react'
import { MODE_LABEL_VI, RESET_KEEPS_VI, RESET_LOSES_VI } from '@shared/resetScope'
import type { AppMode } from '@shared/types'
import { Button, Card, Input, Modal } from '../../components/ui'
import { api, toApiError } from '../../lib/api'
import { useApp } from '../../lib/store'

const WAIT_SECONDS = 5

// Hộp xác nhận nguy hiểm: bước 1 đọc danh sách sẽ mất, bước 2 gõ đúng cụm chữ, nút xoá mở sau vài giây
export function DangerConfirm({
  open,
  title,
  loses,
  keeps,
  phrase,
  confirmLabel,
  busy,
  onConfirm,
  onCancel,
}: {
  open: boolean
  title: string
  loses: string[]
  keeps: string
  phrase: string
  confirmLabel: string
  busy: boolean
  onConfirm: () => void
  onCancel: () => void
}) {
  const [step, setStep] = useState<1 | 2>(1)
  const [typed, setTyped] = useState('')
  const [left, setLeft] = useState(WAIT_SECONDS)
  useEffect(() => {
    if (!open) {
      setStep(1)
      setTyped('')
      setLeft(WAIT_SECONDS)
    }
  }, [open])
  useEffect(() => {
    if (step !== 2 || left <= 0) return
    const t = setTimeout(() => setLeft((n) => n - 1), 1000)
    return () => clearTimeout(t)
  }, [step, left])
  const matches = typed.trim().toUpperCase() === phrase
  return (
    <Modal
      open={open}
      onClose={busy ? () => undefined : onCancel}
      title={title}
      footer={
        <>
          <Button variant="ghost" onClick={onCancel} disabled={busy}>
            Huỷ
          </Button>
          {step === 1 ? (
            <Button variant="danger" onClick={() => setStep(2)} data-testid="danger-next">
              Tôi hiểu, tiếp tục
            </Button>
          ) : (
            <Button
              variant="danger"
              disabled={!matches || left > 0}
              loading={busy}
              onClick={onConfirm}
              data-testid="danger-confirm"
            >
              {left > 0 ? `${confirmLabel} (${left})` : confirmLabel}
            </Button>
          )}
        </>
      }
    >
      <div className="space-y-3 text-body">
        <p className="flex items-start gap-2 rounded-control border border-danger/40 bg-danger/10 p-3 font-medium text-danger">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" />
          Không thể hoàn tác và không có bản sao lưu. Dữ liệu bị xoá trên máy này, trên tài khoản online và trên mọi máy
          khác khi chúng đồng bộ.
        </p>
        {step === 1 ? (
          <>
            <p className="font-medium">Sẽ bị xoá vĩnh viễn:</p>
            <ul className="list-disc space-y-1 pl-5 text-muted">
              {loses.map((x) => (
                <li key={x}>{x}</li>
              ))}
            </ul>
            <p className="text-muted">{keeps}</p>
          </>
        ) : (
          <label className="block space-y-2">
            <span>
              Gõ <b className="font-mono">{phrase}</b> để xác nhận:
            </span>
            <Input
              autoFocus
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              placeholder={phrase}
              data-testid="danger-phrase"
            />
          </label>
        )}
      </div>
    </Modal>
  )
}

// Thẻ "Xoá quá trình học" của chế độ đang dùng
export function ResetProgressCard() {
  const toast = useApp((s) => s.toast)
  const mode: AppMode = useApp((s) => s.settings?.appMode) ?? 'english'
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const label = MODE_LABEL_VI[mode]
  return (
    <Card data-testid="reset-progress">
      <h3 className="flex items-center gap-2 font-semibold text-danger">
        <Eraser className="size-4" />
        Xoá quá trình học – chế độ {label}
      </h3>
      <p className="mt-1 text-body text-muted">
        Đưa chế độ {label} về con số 0 trên máy này và trên tài khoản online (nếu đã đăng nhập). Các chế độ khác giữ
        nguyên. Muốn xoá chế độ khác thì chuyển sang chế độ đó trước.
      </p>
      <Button className="mt-4" variant="danger" onClick={() => setOpen(true)} data-testid="reset-progress-open">
        Xoá quá trình học {label}
      </Button>
      <DangerConfirm
        open={open}
        title={`Xoá toàn bộ quá trình học ${label}?`}
        loses={RESET_LOSES_VI[mode]}
        keeps={RESET_KEEPS_VI}
        phrase="XOA DU LIEU"
        confirmLabel="Xoá vĩnh viễn"
        busy={busy}
        onCancel={() => setOpen(false)}
        onConfirm={() => {
          setBusy(true)
          void api('data:resetMode', { mode })
            .then((r) => {
              toast({
                kind: 'success',
                title: r.cloud
                  ? `Đã xoá quá trình học ${label} trên máy này và tài khoản`
                  : `Đã xoá quá trình học ${label} trên máy này (chưa đăng nhập nên không có gì trên tài khoản)`,
              })
              // Nạp lại để mọi màn hình đọc dữ liệu mới
              setTimeout(() => window.location.reload(), 800)
            })
            .catch((err: unknown) => toast({ kind: 'error', title: `Chưa xoá gì: ${toApiError(err).message}` }))
            .finally(() => {
              setBusy(false)
              setOpen(false)
            })
        }}
      />
    </Card>
  )
}

// Nút "Xoá tài khoản": xoá mọi chế độ, tài khoản online và dữ liệu trên máy rồi khởi động lại
export function DeleteAccountButton() {
  const toast = useApp((s) => s.toast)
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  return (
    <>
      <Button
        className="mt-4"
        variant="danger"
        icon={<UserX className="size-4" />}
        onClick={() => setOpen(true)}
        data-testid="account-delete-open"
      >
        Xoá tài khoản
      </Button>
      <DangerConfirm
        open={open}
        title="Xoá tài khoản và toàn bộ dữ liệu?"
        loses={[
          'Tài khoản đăng nhập online (email này phải đăng ký lại từ đầu)',
          'Quá trình học của MỌI chế độ: Tiếng Anh, ISTQB, Lập trình',
          'Hồ sơ, mục tiêu, cài đặt học tập, thiết bị, bản sao lưu đám mây, liên kết Telegram',
          'Toàn bộ dữ liệu học trên máy này',
        ]}
        keeps="Chỉ giữ địa chỉ máy chủ và khoá AI trên máy này. App sẽ khởi động lại như mới cài."
        phrase="XOA TAI KHOAN"
        confirmLabel="Xoá tài khoản vĩnh viễn"
        busy={busy}
        onCancel={() => setOpen(false)}
        onConfirm={() => {
          setBusy(true)
          void api('cloud:deleteAccount')
            .then(() => toast({ kind: 'success', title: 'Đã xoá tài khoản. App đang khởi động lại…' }))
            .catch((err: unknown) => {
              toast({ kind: 'error', title: `Chưa xoá: ${toApiError(err).message}` })
              setBusy(false)
              setOpen(false)
            })
        }}
      />
    </>
  )
}

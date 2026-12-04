// Vùng nguy hiểm trên điện thoại: xoá quá trình học của chế độ đang dùng, xoá tài khoản
// Xác nhận 3 bước như desktop: đọc những gì sẽ mất → gõ đúng cụm chữ → nút mở sau vài giây
import { AlertTriangle, Eraser, UserX } from 'lucide-react'
import { useEffect, useState } from 'react'
import { MODE_LABEL_VI, RESET_KEEPS_VI, RESET_LOSES_VI } from '@shared/resetScope'
import { CloudError } from '../lib/supabase'
import { useApp } from '../store'
import { Button, Card, Input, Notice, SectionTitle, Sheet } from './ui'

const WAIT_SECONDS = 5

const errorText = (e: unknown) =>
  e instanceof CloudError && e.code === 'network'
    ? 'Không có mạng. Chưa xoá gì cả, hãy thử lại khi có mạng.'
    : `Chưa xoá gì cả: ${e instanceof Error ? e.message : String(e)}`

function DangerSheet({
  open,
  title,
  loses,
  keeps,
  phrase,
  confirmLabel,
  onConfirm,
  onClose,
}: {
  open: boolean
  title: string
  loses: string[]
  keeps: string
  phrase: string
  confirmLabel: string
  onConfirm: () => Promise<void>
  onClose: () => void
}) {
  const [step, setStep] = useState<1 | 2>(1)
  const [typed, setTyped] = useState('')
  const [left, setLeft] = useState(WAIT_SECONDS)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    if (!open) {
      setStep(1)
      setTyped('')
      setLeft(WAIT_SECONDS)
      setError(null)
    }
  }, [open])
  useEffect(() => {
    if (step !== 2 || left <= 0) return
    const t = setTimeout(() => setLeft((n) => n - 1), 1000)
    return () => clearTimeout(t)
  }, [step, left])
  const matches = typed.trim().toUpperCase() === phrase
  return (
    <Sheet open={open} onClose={busy ? () => undefined : onClose} title={title}>
      <div className="space-y-3 pb-safe text-sm">
        <Notice tone="danger">
          <span className="flex items-start gap-2 font-medium">
            <AlertTriangle className="mt-0.5 size-4 shrink-0 text-danger" />
            Không thể hoàn tác, không có bản sao lưu. Dữ liệu bị xoá trên điện thoại, trên tài khoản và trên mọi máy
            khác khi đồng bộ.
          </span>
        </Notice>
        {step === 1 ? (
          <>
            <p className="font-medium">Sẽ bị xoá vĩnh viễn:</p>
            <ul className="list-disc space-y-1 pl-5 text-muted">
              {loses.map((x) => (
                <li key={x}>{x}</li>
              ))}
            </ul>
            <p className="text-muted">{keeps}</p>
            <Button variant="danger" size="lg" className="w-full" onClick={() => setStep(2)}>
              Tôi hiểu, tiếp tục
            </Button>
          </>
        ) : (
          <>
            <Input
              label={`Gõ ${phrase} để xác nhận`}
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              placeholder={phrase}
              autoCapitalize="characters"
              autoCorrect="off"
              autoComplete="off"
              className="text-base"
            />
            {error && <Notice tone="warning">{error}</Notice>}
            <Button
              variant="danger"
              size="lg"
              className="w-full"
              disabled={!matches || left > 0}
              loading={busy}
              onClick={() => {
                setBusy(true)
                setError(null)
                onConfirm()
                  .then(onClose)
                  .catch((e: unknown) => setError(errorText(e)))
                  .finally(() => setBusy(false))
              }}
            >
              {left > 0 ? `${confirmLabel} (${left})` : confirmLabel}
            </Button>
          </>
        )}
        <Button variant="ghost" size="lg" className="w-full" onClick={onClose} disabled={busy}>
          Huỷ
        </Button>
      </div>
    </Sheet>
  )
}

export function DangerZone() {
  const mode = useApp((s) => s.mode)
  const resetMode = useApp((s) => s.resetMode)
  const deleteAccount = useApp((s) => s.deleteAccount)
  const [open, setOpen] = useState<'reset' | 'account' | null>(null)
  const [done, setDone] = useState<string | null>(null)
  const label = MODE_LABEL_VI[mode]
  return (
    <Card className="space-y-3">
      <SectionTitle>Vùng nguy hiểm</SectionTitle>
      {done && <Notice tone="info">{done}</Notice>}
      <p className="text-sm text-muted">
        Xoá quá trình học chỉ xoá chế độ đang dùng ({label}). Muốn xoá chế độ khác thì chuyển sang chế độ đó trước.
      </p>
      <Button
        variant="danger"
        size="lg"
        className="w-full"
        icon={<Eraser className="size-4" />}
        onClick={() => setOpen('reset')}
      >
        Xoá quá trình học {label}
      </Button>
      <Button
        variant="secondary"
        size="lg"
        className="w-full text-danger"
        icon={<UserX className="size-4" />}
        onClick={() => setOpen('account')}
      >
        Xoá tài khoản
      </Button>
      <DangerSheet
        open={open === 'reset'}
        title={`Xoá quá trình học ${label}?`}
        loses={RESET_LOSES_VI[mode]}
        keeps={RESET_KEEPS_VI}
        phrase="XOA DU LIEU"
        confirmLabel="Xoá vĩnh viễn"
        onClose={() => setOpen(null)}
        onConfirm={async () => {
          await resetMode(mode)
          setDone(`Đã xoá quá trình học ${label} trên điện thoại và tài khoản.`)
        }}
      />
      <DangerSheet
        open={open === 'account'}
        title="Xoá tài khoản?"
        loses={[
          'Tài khoản đăng nhập (email này phải đăng ký lại từ đầu)',
          'Quá trình học của MỌI chế độ: Tiếng Anh, ISTQB, Lập trình',
          'Hồ sơ, mục tiêu, cài đặt, thiết bị, bản sao lưu đám mây, liên kết Telegram',
          'Mọi dữ liệu học trên điện thoại này',
        ]}
        keeps="Máy tính đang đăng nhập tài khoản này sẽ bị đăng xuất; dữ liệu trên máy tính chỉ mất khi bạn cũng xoá tài khoản ở đó."
        phrase="XOA TAI KHOAN"
        confirmLabel="Xoá tài khoản vĩnh viễn"
        onClose={() => setOpen(null)}
        onConfirm={deleteAccount}
      />
    </Card>
  )
}

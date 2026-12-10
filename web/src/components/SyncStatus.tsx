// Trạng thái đồng bộ trong khung app (PLAN UX 3.5): biểu tượng ở header, bảng "Đồng bộ", dải báo mạng.
// Cùng một mô hình (lib/syncStatus.ts) cho header, Cài đặt và Hôm nay: cùng câu, cùng số việc.
import { AlertTriangle, Cloud, CloudOff, Loader2, RefreshCw } from 'lucide-react'
import { useState } from 'react'
import { needsNetwork, useOnline } from '@shared/useOnline'
import { syncStatus, type SyncStatus } from '../lib/syncStatus'
import { useApp } from '../store'
import { Button, IconButton, Sheet, cx } from './ui'

/** Trạng thái đồng bộ hiện tại (mạng theo useOnline()). */
export function useSyncStatus(): SyncStatus {
  const online = useOnline()
  const storeOnline = useApp((s) => s.online)
  const syncing = useApp((s) => s.syncing)
  const error = useApp((s) => s.error)
  const queue = useApp((s) => s.queue)
  const lastPullAt = useApp((s) => s.cache?.lastPullAt ?? null)
  const lang = useApp((s) => s.lang)
  return syncStatus({ online: online && storeOnline, syncing, error, queue, lastPullAt }, lang)
}

const TITLE = { vi: 'Đồng bộ', en: 'Sync' }
const SYNC_NOW = { vi: 'Đồng bộ ngay', en: 'Sync now' }
const RETRY = { vi: 'Thử lại', en: 'Retry' }
const pendingLabel = (n: number, lang: 'vi' | 'en') =>
  lang === 'vi' ? `${n} việc chờ gửi` : `${n} ${n === 1 ? 'item' : 'items'} waiting`

// Biểu tượng theo trạng thái; chấm nhỏ khi còn việc chờ gửi (trung tính) hoặc chưa gửi được (cảnh báo)
function StatusIcon({ st }: { st: SyncStatus }) {
  if (st.kind === 'syncing') return <Loader2 className="size-5 animate-spin" />
  if (st.kind === 'offline') return <CloudOff className="size-5" />
  if (st.kind === 'failed') return <AlertTriangle className="size-5 text-warning" />
  return <Cloud className="size-5" />
}

/** Các dòng chi tiết của trạng thái (dùng ở bảng Đồng bộ và Cài đặt). */
export function SyncDetails({ st, className }: { st: SyncStatus; className?: string }) {
  const lang = useApp((s) => s.lang)
  return (
    <div className={cx('flex items-start gap-3', className)} data-testid="sync-status" data-sync={st.kind}>
      <span className={cx('mt-0.5', st.tone === 'warning' ? 'text-warning' : 'text-muted')}>
        <StatusIcon st={st} />
      </span>
      <div className="min-w-0 flex-1">
        {/* Có nút Thử lại ngay dưới nên bỏ phần "· Thử lại" của câu */}
        <div className="text-body">{st.kind === 'failed' ? st.text.split(' · ')[0] : st.text}</div>
        {st.kind !== 'ok' && (
          <div className="text-caption text-muted">
            {st.kind === 'failed' && st.pending > 0 ? `${pendingLabel(st.pending, lang)} · ${st.last}` : st.last}
          </div>
        )}
      </div>
    </div>
  )
}

/** Nút "Đồng bộ ngay" (khi ngoại tuyến: khóa và ghi "Cần mạng"). */
export function SyncNowButton({ st, className }: { st: SyncStatus; className?: string }) {
  const lang = useApp((s) => s.lang)
  const sync = useApp((s) => s.sync)
  const net = needsNetwork(useOnline(), lang)
  return (
    <Button
      className={className}
      icon={<RefreshCw className="size-4" />}
      loading={st.kind === 'syncing'}
      disabled={net.disabled}
      title={net.title}
      onClick={() => void sync()}
    >
      {st.kind === 'failed' ? RETRY[lang] : SYNC_NOW[lang]}
    </Button>
  )
}

/** Biểu tượng đồng bộ ở header; bấm mở bảng Đồng bộ. */
export function SyncButton({ st }: { st: SyncStatus }) {
  const lang = useApp((s) => s.lang)
  const [open, setOpen] = useState(false)
  const online = useOnline()
  // Huy hiệu số việc chờ gửi (trung tính); lỗi đã có biểu tượng cảnh báo riêng
  const dot = st.kind === 'pending' || (st.kind === 'offline' && st.pending > 0)
  return (
    <>
      <IconButton
        label={`${TITLE[lang]}: ${st.text}`}
        data-testid="sync-button"
        data-sync={st.kind}
        className="relative"
        onClick={() => setOpen(true)}
        icon={
          <>
            <StatusIcon st={st} />
            {/* Số việc chờ gửi: cùng số với Cài đặt và bảng Đồng bộ (duyệt GĐ3, tiêu chí 3b "cùng câu, cùng số") */}
            {dot && (
              <span
                aria-hidden
                data-testid="sync-pending-count"
                className="absolute right-0.5 top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-accent px-1 text-caption font-semibold leading-none text-accent-ink ring-2 ring-layer tabular-nums"
              >
                {st.pending > 9 ? '9+' : st.pending}
              </span>
            )}
          </>
        }
      />
      <Sheet open={open} onClose={() => setOpen(false)} title={TITLE[lang]}>
        <SyncDetails st={st} />
        <SyncNowButton st={st} className="mt-4 w-full" />
        {!online && <p className="mt-2 text-caption text-muted">{needsNetwork(false, lang).note}</p>}
      </Sheet>
    </>
  )
}

/** Dải báo duy nhất trong khung app: mất mạng (trung tính) hoặc chưa gửi được (có nút Thử lại). */
export function SyncBanner({ st }: { st: SyncStatus }) {
  const lang = useApp((s) => s.lang)
  const sync = useApp((s) => s.sync)
  if (!st.banner) return null
  const failed = st.kind === 'failed'
  return (
    <div
      role="status"
      data-testid="sync-banner"
      data-sync={st.kind}
      className={cx(
        'flex min-h-11 items-center gap-2 border-b border-line pl-4 pr-1 text-footnote',
        failed ? 'bg-warning/10 text-text' : 'bg-surface text-muted',
      )}
    >
      {failed ? <AlertTriangle className="size-4 shrink-0 text-warning" /> : <CloudOff className="size-4 shrink-0" />}
      <span className="min-w-0 flex-1 py-1.5">{failed ? st.text.split(' · ')[0] : st.text}</span>
      {failed && (
        <Button variant="ghost" size="sm" className="text-accent" onClick={() => void sync()}>
          {RETRY[lang]}
        </Button>
      )}
    </div>
  )
}

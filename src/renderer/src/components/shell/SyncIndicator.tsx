// Biểu tượng trạng thái đồng bộ tài khoản trên thanh trên máy tính (PLAN UX 3.4, d-shell-ds-17): cùng mô hình và
// cùng câu với app điện thoại (lib/syncStatus.ts). Chỉ hiện khi đã đăng nhập tài khoản; bấm mở bảng nhỏ "Đồng bộ"
// (câu trạng thái, lần đồng bộ cuối, số việc chờ gửi, Đồng bộ ngay, Cài đặt tài khoản). Chỉ đọc sync:status;
// "Đồng bộ ngay" gọi đúng lệnh có sẵn của Cài đặt, không đổi cách đồng bộ.
import { AlertTriangle, Cloud, CloudOff, Loader2, RefreshCw, Settings } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import type { SyncStatusView } from '@shared/kernelContract'
import { needsNetwork, useOnline } from '@shared/useOnline'
import { useL } from '../../i18n'
import { api, toApiError } from '../../lib/api'
import { useApp, useLang } from '../../lib/store'
import { pendingLabel, statusHeadline, syncStatusOf, type SyncStatus } from '../../lib/syncStatus'
import { Button, cx, IconButton, useEscapeLayer } from '../ui'

/** Đọc lại trạng thái mỗi 30 giây khi cửa sổ đang hiện; ngoài ra khi quay lại cửa sổ, có/mất mạng, kéo dữ liệu. */
const POLL_MS = 30_000

/** Trạng thái đồng bộ của máy tính (null khi chưa đăng nhập hoặc chưa đọc được). */
export function useDesktopSync(): {
  view: SyncStatusView | null
  status: SyncStatus | null
  syncNow: () => Promise<void>
  busy: boolean
} {
  const lang = useLang()
  const online = useOnline()
  const toast = useApp((s) => s.toast)
  const [view, setView] = useState<SyncStatusView | null>(null)
  const [busy, setBusy] = useState(false)
  const alive = useRef(true)

  const reload = useCallback(async () => {
    try {
      const v = await api('sync:status')
      if (alive.current) setView(v)
    } catch {
      // Không đọc được thì giữ trạng thái cũ; thanh trên không báo lỗi riêng
    }
  }, [])

  useEffect(() => {
    alive.current = true
    void reload()
    const tick = () => {
      if (document.visibilityState === 'visible') void reload()
    }
    const every = window.setInterval(tick, POLL_MS)
    window.addEventListener('focus', tick)
    window.addEventListener('online', tick)
    window.addEventListener('offline', tick)
    const offData = window.lq?.on('data-changed', (p) => {
      if ((p as { module?: string } | null)?.module === 'sync') void reload()
    })
    return () => {
      alive.current = false
      window.clearInterval(every)
      window.removeEventListener('focus', tick)
      window.removeEventListener('online', tick)
      window.removeEventListener('offline', tick)
      offData?.()
    }
  }, [reload])

  const syncNow = useCallback(async () => {
    setBusy(true)
    setView((v) => (v ? { ...v, running: true } : v))
    try {
      const v = await api('sync:now')
      if (alive.current) setView(v)
      void useApp.getState().refreshGame()
    } catch (err) {
      // Lỗi mạng là trạng thái ngoại tuyến bình thường: câu trạng thái đã nói, không cần thông báo lỗi
      await reload()
      const e = toApiError(err)
      if (e.code !== 'cloud_network') toast({ kind: 'error', title: e.message })
    } finally {
      if (alive.current) setBusy(false)
    }
  }, [reload, toast])

  const status = syncStatusOf(view && busy ? { ...view, running: true } : view, online, lang)
  return { view, status, syncNow, busy }
}

// Biểu tượng theo trạng thái (giống app điện thoại)
function StatusIcon({ st, className }: { st: SyncStatus; className?: string }) {
  if (st.kind === 'syncing') return <Loader2 className={cx('size-5 animate-spin', className)} />
  if (st.kind === 'offline') return <CloudOff className={cx('size-5', className)} />
  if (st.kind === 'failed') return <AlertTriangle className={cx('size-5 text-warning', className)} />
  return <Cloud className={cx('size-5', className)} />
}

/** Biểu tượng đồng bộ trên thanh trên; bấm mở bảng Đồng bộ ngay dưới biểu tượng. */
export function SyncIndicator() {
  const L = useL()
  const lang = useLang()
  const navigate = useNavigate()
  const online = useOnline()
  const { status: st, syncNow } = useDesktopSync()
  // Thanh trên cắt phần tràn (overflow-y-hidden) nên bảng dùng vị trí fixed tính từ biểu tượng
  const [pos, setPos] = useState<{ top: number; right: number } | null>(null)
  const open = pos !== null
  const box = useRef<HTMLDivElement>(null)
  // Đặt bảng ngay dưới biểu tượng, canh lề phải
  const place = useCallback(() => {
    const r = box.current?.getBoundingClientRect()
    if (r) setPos({ top: r.bottom + 8, right: Math.max(8, window.innerWidth - r.right) })
  }, [])
  const panel = useRef<HTMLDivElement>(null)
  useEscapeLayer(open, () => setPos(null))

  // Bấm ra ngoài thì đóng
  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => {
      const t = e.target as Node
      if (!box.current?.contains(t) && !panel.current?.contains(t)) setPos(null)
    }
    // Cửa sổ đổi cỡ thì đặt lại chỗ
    window.addEventListener('mousedown', onDown)
    window.addEventListener('resize', place)
    return () => {
      window.removeEventListener('mousedown', onDown)
      window.removeEventListener('resize', place)
    }
  }, [open, place])

  if (!st) return null
  const title = L('Sync', 'Đồng bộ')
  // Chấm trung tính khi còn việc chờ gửi; lỗi đã có biểu tượng cảnh báo riêng
  const dot = st.kind === 'pending' || (st.kind === 'offline' && st.pending > 0)
  const net = needsNetwork(online, lang)
  return (
    <div ref={box} className="relative shrink-0">
      <IconButton
        label={`${title}: ${st.text}`}
        aria-expanded={open}
        aria-haspopup="dialog"
        data-testid="sync-button"
        data-sync={st.kind}
        className="relative"
        onClick={() => (open ? setPos(null) : place())}
      >
        <StatusIcon st={st} />
        {dot && <span aria-hidden className="absolute right-1.5 top-1.5 size-2 rounded-full bg-accent ring-2 ring-bg" />}
      </IconButton>
      {pos && (
        <div
          ref={panel}
          role="dialog"
          aria-label={title}
          data-testid="sync-popover"
          style={{ top: pos.top, right: pos.right }}
          className="fixed z-50 w-80 rounded-card border border-line bg-surface p-4 shadow-[var(--shadow-flyout)]"
        >
          <h2 className="text-body font-semibold">{title}</h2>
          <div className="mt-3 flex items-start gap-3" data-testid="sync-popover-status" data-sync={st.kind}>
            <span className={cx('mt-0.5', st.tone === 'warning' ? 'text-warning' : 'text-muted')}>
              <StatusIcon st={st} />
            </span>
            <div className="min-w-0 flex-1">
              {/* Có nút Thử lại ngay dưới nên bỏ phần "· Thử lại" của câu */}
              <p className="text-body">{statusHeadline(st)}</p>
              {st.kind !== 'ok' && (
                <p className="mt-0.5 text-caption text-muted">
                  {st.kind === 'failed' && st.pending > 0 ? `${pendingLabel(st.pending, lang)} · ${st.last}` : st.last}
                </p>
              )}
            </div>
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant="primary"
              icon={<RefreshCw className="size-4" />}
              loading={st.kind === 'syncing'}
              disabled={net.disabled}
              title={net.title}
              onClick={() => void syncNow()}
              data-testid="sync-popover-now"
            >
              {st.kind === 'failed' ? L('Retry', 'Thử lại') : L('Sync now', 'Đồng bộ ngay')}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              icon={<Settings className="size-4" />}
              onClick={() => {
                setPos(null)
                navigate('/settings/account')
              }}
            >
              {L('Account settings', 'Cài đặt tài khoản')}
            </Button>
          </div>
          {net.disabled && <p className="mt-2 text-caption text-muted">{net.note}</p>}
        </div>
      )}
    </div>
  )
}

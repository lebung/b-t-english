// Self-update UI: the banner at the top of every page when a newer version exists, and the "App updates" card in
// Settings → About. The work happens in the main process (UpdateService); these only show its status.
import { AlertTriangle, Download, RefreshCw, Rocket, Sparkles, X } from 'lucide-react'
import { useState } from 'react'
import type { UpdateStatus } from '@shared/types'
import { useL } from '../../i18n'
import { api } from '../../lib/api'
import { useApp } from '../../lib/store'
import { useUpdates } from '../../lib/updates'
import { Button, Card, Modal, ProgressBar, Toggle } from '../ui'

const RELEASES_URL = 'https://github.com/lebung/b-t-english-releases/releases/latest'

function ReleaseNotes({ status, open, onClose }: { status: UpdateStatus; open: boolean; onClose: () => void }) {
  const L = useL()
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={L(`What's new in ${status.version ?? ''}`, `Có gì mới trong bản ${status.version ?? ''}`)}
      wide
    >
      <pre
        className="max-h-[55vh] overflow-auto font-sans text-sm leading-relaxed whitespace-pre-wrap text-muted"
        data-testid="update-notes"
      >
        {status.notes || L('No release notes.', 'Bản này không kèm ghi chú.')}
      </pre>
    </Modal>
  )
}

/** One line describing where the update stands. */
function useStatusText(s: UpdateStatus): string {
  const L = useL()
  switch (s.state) {
    case 'unsupported':
      return s.reason === 'portable'
        ? L(
            'The portable version cannot update itself. Install the Setup version to get automatic updates.',
            'Bản Portable không tự cập nhật được. Cài bản Setup để được cập nhật tự động.',
          )
        : L('Development builds do not update themselves.', 'Bản phát triển không tự cập nhật.')
    case 'idle':
      return L('Not checked yet.', 'Chưa kiểm tra.')
    case 'checking':
      return L('Checking for updates…', 'Đang kiểm tra bản mới…')
    case 'none':
      return L('You have the latest version.', 'Bạn đang dùng bản mới nhất.')
    case 'available':
      return L(`Version ${s.version} is available.`, `Đã có bản ${s.version}.`)
    case 'downloading':
      return s.installWhenReady
        ? L(
            `Downloading ${s.version}… ${s.percent ?? 0}%. B&T English restarts when it is done.`,
            `Đang tải bản ${s.version}… ${s.percent ?? 0}%. Tải xong ứng dụng sẽ tự khởi động lại.`,
          )
        : L(`Downloading ${s.version}… ${s.percent ?? 0}%`, `Đang tải bản ${s.version}… ${s.percent ?? 0}%`)
    case 'ready':
      return L(
        `Version ${s.version} is ready. Restart to install it (your data is kept).`,
        `Bản ${s.version} đã sẵn sàng. Khởi động lại để cài (dữ liệu học được giữ nguyên).`,
      )
    case 'error':
      return s.error ?? L('The update failed.', 'Cập nhật bị lỗi.')
  }
}

function InstallButton({ status, size = 'md' }: { status: UpdateStatus; size?: 'sm' | 'md' }) {
  const L = useL()
  const install = useUpdates((s) => s.install)
  const busy = status.installWhenReady && status.state !== 'ready' && status.state !== 'error'
  return (
    <Button
      variant="primary"
      size={size}
      loading={busy}
      icon={status.state === 'ready' ? <Rocket className="size-4" /> : <Download className="size-4" />}
      onClick={() => void install()}
      data-testid="update-install"
    >
      {status.state === 'ready'
        ? L('Restart & update', 'Khởi động lại để cập nhật')
        : busy
          ? L('Updating…', 'Đang cập nhật…')
          : L('Update now', 'Cập nhật ngay')}
    </Button>
  )
}

/** Banner above the page content while a newer version is available, downloading or ready. */
export function UpdateBanner() {
  const L = useL()
  const status = useUpdates((s) => s.status)
  const dismissed = useUpdates((s) => s.dismissed)
  const attempted = useUpdates((s) => s.attempted)
  const dismiss = useUpdates((s) => s.dismiss)
  const install = useUpdates((s) => s.install)
  const [notesOpen, setNotesOpen] = useState(false)
  const text = useStatusText(status ?? EMPTY)
  if (!status) return null
  const active = status.state === 'available' || status.state === 'downloading' || status.state === 'ready'
  const failed = status.state === 'error' && attempted
  if (!active && !failed) return null
  if (!attempted && !status.installWhenReady && dismissed && dismissed === status.version) return null

  return (
    <div
      className="flex flex-wrap items-center gap-3 border-b border-line bg-accent/10 px-5 py-2.5 text-sm"
      role="status"
      data-testid="update-banner"
    >
      {failed ? (
        <AlertTriangle className="size-4 shrink-0 text-warning" />
      ) : (
        <Sparkles className="size-4 shrink-0 text-accent" />
      )}
      <div className="min-w-0 flex-1">
        <div className="font-medium">{text}</div>
        {status.state === 'downloading' && (
          <ProgressBar value={status.percent ?? 0} max={100} className="mt-1.5 h-1.5 max-w-sm" />
        )}
      </div>
      {status.notes && !failed && (
        <Button size="sm" variant="ghost" onClick={() => setNotesOpen(true)}>
          {L("What's new", 'Xem thay đổi')}
        </Button>
      )}
      {failed ? (
        <Button size="sm" variant="primary" icon={<RefreshCw className="size-4" />} onClick={() => void install()}>
          {L('Try again', 'Thử lại')}
        </Button>
      ) : (
        <InstallButton status={status} size="sm" />
      )}
      {!status.installWhenReady && (
        <button
          type="button"
          className="rounded p-1 text-muted hover:bg-surface-2 hover:text-text"
          aria-label={L('Later', 'Để sau')}
          title={L('Later', 'Để sau')}
          onClick={dismiss}
        >
          <X className="size-4" />
        </button>
      )}
      <ReleaseNotes status={status} open={notesOpen} onClose={() => setNotesOpen(false)} />
    </div>
  )
}

const EMPTY: UpdateStatus = {
  state: 'idle',
  currentVersion: '',
  version: null,
  notes: null,
  releaseDate: null,
  percent: null,
  reason: null,
  error: null,
  lastCheckedAt: null,
  installWhenReady: false,
}

/** Settings → About: current version, manual check, the update button and the "update automatically" switch. */
export function UpdateCard() {
  const L = useL()
  const status = useUpdates((s) => s.status)
  const actionError = useUpdates((s) => s.actionError)
  const check = useUpdates((s) => s.check)
  const settings = useApp((s) => s.settings)
  const updateSettings = useApp((s) => s.updateSettings)
  const [notesOpen, setNotesOpen] = useState(false)
  const s = status ?? EMPTY
  const text = useStatusText(s)
  if (!status) return null
  const supported = s.state !== 'unsupported'
  const hasUpdate = s.state === 'available' || s.state === 'downloading' || s.state === 'ready'

  return (
    <Card data-testid="update-card">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h3 className="flex items-center gap-2 font-semibold">
            <Rocket className="size-4 text-accent" />
            {L('App updates', 'Cập nhật ứng dụng')}
          </h3>
          <p className="mt-1 text-sm text-muted">
            {L('Current version', 'Phiên bản hiện tại')}: <span className="font-mono">{s.currentVersion}</span>
          </p>
          <p
            className={`mt-1 text-sm ${s.state === 'error' ? 'text-warning' : hasUpdate ? 'text-accent' : 'text-muted'}`}
            data-testid="update-status"
          >
            {text}
          </p>
          {actionError && <p className="mt-1 text-sm text-warning">{actionError}</p>}
          {s.lastCheckedAt && (
            <p className="mt-1 text-xs text-faint">
              {L('Last checked', 'Kiểm tra lần cuối')}: {new Date(s.lastCheckedAt).toLocaleString()}
            </p>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          {supported && (
            <Button
              size="sm"
              icon={<RefreshCw className="size-4" />}
              loading={s.state === 'checking'}
              disabled={s.state === 'downloading' || s.state === 'ready'}
              onClick={() => void check()}
              data-testid="update-check"
            >
              {L('Check for updates', 'Kiểm tra cập nhật')}
            </Button>
          )}
          {s.reason === 'portable' && (
            <Button
              size="sm"
              icon={<Download className="size-4" />}
              onClick={() => api('app:openExternal', { url: RELEASES_URL }).catch(() => undefined)}
            >
              {L('Download Setup', 'Tải bản Setup')}
            </Button>
          )}
        </div>
      </div>

      {hasUpdate && (
        <div className="mt-4 rounded-xl border border-accent/30 bg-accent/10 p-4">
          {s.state === 'downloading' && <ProgressBar value={s.percent ?? 0} max={100} className="mb-3" />}
          <div className="flex flex-wrap items-center gap-2">
            <InstallButton status={s} />
            {s.notes && (
              <Button variant="ghost" onClick={() => setNotesOpen(true)}>
                {L("What's new", 'Xem thay đổi')}
              </Button>
            )}
          </div>
        </div>
      )}

      {supported && settings && (
        <div className="mt-4 flex items-center justify-between gap-6 border-t border-line pt-4">
          <div>
            <div className="text-sm font-medium">{L('Update automatically', 'Tự động cập nhật')}</div>
            <div className="mt-0.5 text-xs text-muted">
              {L(
                'Checks every few hours and downloads new versions in the background; they install when you click Restart or quit the app.',
                'Kiểm tra vài giờ một lần và tải bản mới ở chế độ nền; bản mới được cài khi bạn bấm Khởi động lại hoặc thoát ứng dụng.',
              )}
            </div>
          </div>
          <Toggle
            checked={settings.autoUpdate}
            onChange={(v) => void updateSettings({ autoUpdate: v })}
            label={L('Update automatically', 'Tự động cập nhật')}
          />
        </div>
      )}
      <ReleaseNotes status={s} open={notesOpen} onClose={() => setNotesOpen(false)} />
    </Card>
  )
}

// Tài khoản online tùy chọn (Supabase): đăng nhập, đồng bộ, backup cloud; app vẫn chạy offline
import {
  Cloud,
  CloudOff,
  CloudUpload,
  History,
  LogOut,
  Mail,
  MonitorSmartphone,
  RefreshCw,
  Server,
  ShieldAlert,
  Trash2,
} from 'lucide-react'
import { useState } from 'react'
import type { CloudBackupView, CloudStatusView, SyncStatusView } from '@shared/kernelContract'
import { useOnline } from '@shared/useOnline'
import {
  Badge,
  Button,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  Field,
  Input,
  LoadingBlock,
  SettingRow,
  SettingsCard,
  Toggle,
} from '../../components/ui'
import { useFormat, useL } from '../../i18n'
import { api, toApiError, useApi } from '../../lib/api'
import { useApp, useLang } from '../../lib/store'
import { statusHeadline, syncStatusOf } from '../../lib/syncStatus'
import { DeleteAccountButton } from './ResetCards'

const size = (b: number) =>
  b > 1_048_576 ? `${(b / 1_048_576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`

// Trang tài khoản online
export function AccountSettings() {
  const L = useL()
  const status = useApi('cloud:status', undefined)
  const st = status.data

  if (status.loading && !st) return <LoadingBlock rows={4} />
  if (status.error && !st) return <ErrorState error={status.error} onRetry={status.reload} />
  if (!st) return null

  return (
    <div className="space-y-6" data-testid="account-settings">
      <SettingsCard
        icon={<Cloud />}
        title={L('Online account', 'Tài khoản online')}
        badge={
          st.signedIn ? (
            <Badge tone="success">{L('Signed in', 'Đã đăng nhập')}</Badge>
          ) : st.configured ? (
            <Badge>{L('Not signed in', 'Chưa đăng nhập')}</Badge>
          ) : (
            <Badge>{L('Not set up', 'Chưa thiết lập')}</Badge>
          )
        }
        desc={L(
          'Optional. B&T English keeps working offline without an account. Signed in, your words, reviews and progress sync between your PCs, the Telegram bot and the phone app, and you can keep backups in the cloud. Your settings and AI keys follow your account: sign in on another PC and everything is set up as before.',
          'Không bắt buộc. Không có tài khoản, B&T English vẫn chạy đầy đủ, không cần mạng. Khi đăng nhập, từ vựng, lượt ôn và tiến độ được đồng bộ giữa các máy, bot Telegram và app điện thoại, và bạn có thể sao lưu lên cloud. Cài đặt và API key AI đi theo tài khoản: đăng nhập máy khác là mọi thứ được thiết lập như cũ, không phải cài lại.',
        )}
      />

      {!st.builtIn && <ServerCard status={st} onChange={status.setData} />}
      {st.configured && <SignInCard status={st} onChange={status.setData} />}
      {st.signedIn && (
        <>
          <SyncCard />
          <BackupsCard />
          <DevicesCard />
          <DangerCard onChange={status.setData} />
        </>
      )}
    </div>
  )
}

// Cấu hình server Supabase
function ServerCard({ status, onChange }: { status: CloudStatusView; onChange: (s: CloudStatusView) => void }) {
  const L = useL()
  const toast = useApp((s) => s.toast)
  const [editing, setEditing] = useState(!status.configured)
  const [url, setUrl] = useState(status.url ?? '')
  const [key, setKey] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Lưu cấu hình server
  const save = async () => {
    setBusy(true)
    setError(null)
    try {
      onChange(await api('cloud:configure', { url: url.trim(), anonKey: key.trim() }))
      setKey('')
      setEditing(false)
      toast({ kind: 'success', title: L('Server saved', 'Đã lưu máy chủ') })
    } catch (err) {
      setError(toApiError(err).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <SettingsCard icon={<Server />} title={L('Server (Supabase)', 'Máy chủ (Supabase)')} testId="account-server">
      {!editing ? (
        <div className="flex flex-wrap items-center gap-3 text-body">
          <span className="min-w-0 flex-1 truncate font-medium" data-testid="account-server-url">
            {status.url}
          </span>
          <Button size="sm" variant="ghost" onClick={() => setEditing(true)} data-testid="account-server-edit">
            {L('Change server', 'Đổi máy chủ')}
          </Button>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="rounded-control border border-line bg-surface-2 p-3 text-body text-muted">
            <p>
              {L(
                'Create a free project at supabase.com (region Singapore), run the SQL in supabase/migrations, then open Project Settings → API and copy:',
                'Tạo project miễn phí tại supabase.com (chọn region Singapore), chạy SQL trong supabase/migrations, rồi mở Project Settings → API và sao chép:',
              )}
            </p>
            <ul className="mt-1.5 list-disc space-y-0.5 pl-5">
              <li>
                <b className="text-text">Project URL</b> – {L('e.g. ', 'ví dụ ')}
                <code className="rounded-control bg-surface-3 px-1">https://abcd1234.supabase.co</code>
              </li>
              <li>
                <b className="text-text">anon public key</b> –{' '}
                {L(
                  'this is a public key: it is safe to paste here. Your data is protected by Row Level Security and your sign-in.',
                  'đây là khóa công khai, dán vào app là an toàn. Dữ liệu của bạn được bảo vệ bằng Row Level Security và việc đăng nhập.',
                )}
              </li>
            </ul>
            <p className="mt-1.5 text-caption text-faint">
              {L(
                'Never paste the service_role key – it is secret and only belongs in the server functions.',
                'Đừng bao giờ dán khóa service_role – đó là khóa bí mật, chỉ dùng trong các function trên server.',
              )}
            </p>
          </div>
          <Field label="Project URL">
            <Input
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://xxxx.supabase.co"
              spellCheck={false}
              data-testid="account-config-url"
            />
          </Field>
          <Field
            label={L('Anon key (public)', 'Anon key (khóa công khai)')}
            hint={
              status.configured
                ? L('Enter the key again to change the server.', 'Nhập lại key để đổi máy chủ.')
                : undefined
            }
          >
            <Input
              value={key}
              onChange={(e) => setKey(e.target.value)}
              placeholder="eyJhbGciOi…"
              spellCheck={false}
              autoComplete="off"
              data-testid="account-config-key"
            />
          </Field>
          {error && <ErrorState error={error} compact />}
          <div className="flex gap-2">
            <Button
              variant="primary"
              loading={busy}
              disabled={!url.trim() || key.trim().length < 20}
              onClick={() => void save()}
              data-testid="account-config-save"
            >
              {L('Save server', 'Lưu máy chủ')}
            </Button>
            {status.configured && (
              <Button variant="ghost" onClick={() => setEditing(false)}>
                {L('Cancel', 'Hủy')}
              </Button>
            )}
          </div>
        </div>
      )}
    </SettingsCard>
  )
}

// Đăng nhập bằng mã gửi qua e-mail
function SignInCard({ status, onChange }: { status: CloudStatusView; onChange: (s: CloudStatusView) => void }) {
  const L = useL()
  const toast = useApp((s) => s.toast)
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [sent, setSent] = useState(false)
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [askOut, setAskOut] = useState(false)

  // Chạy một thao tác đăng nhập và báo lỗi
  const run = async (id: string, fn: () => Promise<void>) => {
    setBusy(id)
    setError(null)
    try {
      await fn()
    } catch (err) {
      setError(toApiError(err).message)
    } finally {
      setBusy(null)
    }
  }

  if (status.signedIn)
    return (
      <SettingsCard icon={<Cloud />} title={L('Account', 'Tài khoản')} testId="account-signed-in">
        <SettingRow
          title={
            <span className="block truncate" data-testid="account-email">
              {status.email}
            </span>
          }
          desc={L('This PC is registered as a sync device.', 'Máy này đã được đăng ký là thiết bị đồng bộ.')}
        />
        {/* Đăng xuất là hàng riêng, bấm mở hộp xác nhận (PLAN 3.8, cùng mô hình p-shell-core-06) */}
        <SettingRow
          title={L('Sign out of this PC', 'Đăng xuất khỏi máy này')}
          desc={L(
            'What you studied stays on this PC. Signing in again needs the internet and a code sent by e-mail.',
            'Bài đã học vẫn nằm trên máy này. Đăng nhập lại cần mạng và mã gửi qua email.',
          )}
        >
          <Button
            icon={<LogOut className="size-4" />}
            loading={busy === 'out'}
            data-testid="account-signout"
            onClick={() => setAskOut(true)}
          >
            {L('Sign out…', 'Đăng xuất…')}
          </Button>
        </SettingRow>
        {error && (
          <div className="mt-3">
            <ErrorState error={error} compact />
          </div>
        )}
        <SignOutDialog
          open={askOut}
          onCancel={() => setAskOut(false)}
          onConfirm={() => {
            setAskOut(false)
            void run('out', async () => {
              onChange(await api('cloud:signOut'))
              toast({ kind: 'success', title: L('Signed out', 'Đã đăng xuất') })
            })
          }}
        />
      </SettingsCard>
    )

  return (
    <SettingsCard
      icon={<Mail />}
      title={L('Sign in with your e-mail', 'Đăng nhập bằng email')}
      desc={L(
        'We e-mail you a sign-in code – no password needed. The same e-mail signs you in on the phone app.',
        'Bạn sẽ nhận một mã số qua email, không cần mật khẩu. Dùng cùng email này để đăng nhập trên app điện thoại.',
      )}
      testId="account-signin"
    >
      <p className="text-body text-muted" data-testid="account-join-note">
        {L(
          "If the account already has progress, this PC switches to the account's data; what you studied here is backed up first. A new account takes this PC's progress. ISTQB progress syncs too; imported questions stay on this PC.",
          'Nếu tài khoản đã có tiến độ học, máy này sẽ dùng dữ liệu của tài khoản; dữ liệu đang học trên máy được sao lưu trước. Tài khoản mới sẽ nhận tiến độ của máy này. Tiến độ ISTQB cũng được đồng bộ; câu bạn tự nhập chỉ lưu trên máy này.',
        )}
      </p>
      <div className="mt-4 space-y-3">
        <div className="flex flex-wrap items-end gap-2">
          <div className="min-w-60 flex-1">
            <Field label="Email">
              <Input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="ban@example.com"
                data-testid="account-email-input"
              />
            </Field>
          </div>
          <Button
            variant={sent ? 'secondary' : 'primary'}
            loading={busy === 'send'}
            disabled={!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())}
            data-testid="account-send-code"
            onClick={() =>
              void run('send', async () => {
                await api('cloud:sendCode', { email: email.trim() })
                setSent(true)
                toast({ kind: 'success', title: L('Code sent – check your inbox', 'Đã gửi mã – kiểm tra hộp thư') })
              })
            }
          >
            {sent ? L('Send again', 'Gửi lại mã') : L('Send code', 'Gửi mã')}
          </Button>
        </div>
        {sent && (
          <div className="flex flex-wrap items-end gap-2">
            <div className="w-48">
              <Field label={L('Code from the e-mail', 'Mã trong email')}>
                <Input
                  className="w-48 text-center font-mono tracking-[0.2em]"
                  inputMode="numeric"
                  maxLength={10}
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
                  placeholder="000000"
                  data-testid="account-code-input"
                />
              </Field>
            </div>
            <Button
              variant="primary"
              loading={busy === 'verify'}
              disabled={code.length < 6}
              data-testid="account-verify"
              onClick={() =>
                void run('verify', async () => {
                  const next = await api('cloud:verifyCode', { email: email.trim(), code })
                  onChange(next)
                  setCode('')
                  toast({ kind: 'success', title: L('Signed in', 'Đã đăng nhập') })
                  // Lần đồng bộ đầu: tài khoản có tiến độ thì lấy toàn bộ, tài khoản trống thì nhận dữ liệu máy
                  void api('sync:now').catch(() => undefined)
                })
              }
            >
              {L('Sign in', 'Đăng nhập')}
            </Button>
          </div>
        )}
        {error && <ErrorState error={error} compact />}
      </div>
    </SettingsCard>
  )
}

// Thẻ đồng bộ nhiều thiết bị
function SyncCard() {
  const L = useL()
  const f = useFormat()
  const toast = useApp((s) => s.toast)
  const sync = useApi('sync:status', undefined)
  const [busy, setBusy] = useState(false)
  const s = sync.data
  const lang = useLang()
  const st = syncStatusOf(s && busy ? { ...s, running: true } : s, useOnline(), lang)

  // Đồng bộ ngay
  const syncNow = async () => {
    setBusy(true)
    try {
      sync.setData(await api('sync:now'))
      toast({ kind: 'success', title: L('Synced', 'Đã đồng bộ') })
      void useApp.getState().refreshGame()
    } catch (err) {
      toast({ kind: 'error', title: toApiError(err).message })
      await sync.reload()
    } finally {
      setBusy(false)
    }
  }

  // Đổi một cài đặt đồng bộ
  const setSetting = async (patch: { autoSync?: boolean; dailyCloudBackup?: boolean }) => {
    try {
      const next = await api('sync:settings', patch)
      sync.setData((prev) => ({ ...(prev as SyncStatusView), ...next }))
    } catch (err) {
      toast({ kind: 'error', title: toApiError(err).message })
    }
  }

  return (
    <SettingsCard
      icon={<RefreshCw />}
      title={L('Sync between devices', 'Đồng bộ giữa các thiết bị')}
      testId="sync-panel"
      actions={
        <Button
          variant="primary"
          size="sm"
          icon={<RefreshCw className="size-4" />}
          loading={busy || s?.running}
          onClick={() => void syncNow()}
          data-testid="sync-now"
        >
          {L('Sync now', 'Đồng bộ ngay')}
        </Button>
      }
    >
      {!s ? (
        sync.error ? (
          <div>
            <ErrorState error={sync.error} compact onRetry={sync.reload} />
          </div>
        ) : (
          <LoadingBlock rows={2} />
        )
      ) : (
        <>
          <dl className="grid gap-3 text-body sm:grid-cols-3" data-testid="sync-status">
            <div className="rounded-control border border-line bg-surface-2 p-3">
              <dt className="text-caption text-faint">{L('Status', 'Trạng thái')}</dt>
              {/* Cùng câu với biểu tượng đồng bộ trên thanh trên và app điện thoại (PLAN UX 3.4) */}
              <dd className="mt-0.5 font-medium" data-testid="sync-state" data-sync={st?.kind}>
                {st ? statusHeadline(st) : '—'}
              </dd>
            </div>
            <div className="rounded-control border border-line bg-surface-2 p-3">
              <dt className="text-caption text-faint">{L('Last sync', 'Lần đồng bộ cuối')}</dt>
              <dd className="mt-0.5 font-medium" data-testid="sync-last">
                {s.lastSyncAt ? `${f.relative(s.lastSyncAt)} · ${f.time(s.lastSyncAt)}` : '—'}
              </dd>
            </div>
            <div className="rounded-control border border-line bg-surface-2 p-3">
              <dt className="text-caption text-faint">{L('Waiting to upload', 'Việc chờ gửi')}</dt>
              <dd className="mt-0.5 font-medium" data-testid="sync-pending">
                {L(`${f.number(s.pending)} ${s.pending === 1 ? 'item' : 'items'}`, `${f.number(s.pending)} việc`)}
              </dd>
            </div>
          </dl>
          {/* Lỗi mạng là ngoại tuyến (trung tính, đã nói ở Trạng thái); chỉ lỗi khác mới hiện hộp lỗi */}
          {s.lastError && st?.kind === 'failed' && (
            <div className="mt-3" data-testid="sync-error">
              <ErrorState error={s.lastError} compact />
            </div>
          )}
          <div className="mt-3">
            <SettingRow
              title={L('Sync automatically', 'Tự động đồng bộ')}
              desc={L(
                'When the app starts, every 5 minutes and when it closes.',
                'Khi mở app, mỗi 5 phút và khi đóng app.',
              )}
            >
              <span data-testid="sync-auto-toggle">
                <Toggle
                  checked={s.autoSync}
                  onChange={(v) => void setSetting({ autoSync: v })}
                  label={L('Sync automatically', 'Tự động đồng bộ')}
                />
              </span>
            </SettingRow>
            <SettingRow
              title={L('Daily cloud backup', 'Sao lưu cloud hằng ngày')}
              desc={L('Keeps the last 20 backups in your account.', 'Giữ 20 bản sao lưu gần nhất trong tài khoản.')}
            >
              <span data-testid="sync-backup-toggle">
                <Toggle
                  checked={s.dailyCloudBackup}
                  onChange={(v) => void setSetting({ dailyCloudBackup: v })}
                  label={L('Daily cloud backup', 'Sao lưu cloud hằng ngày')}
                />
              </span>
            </SettingRow>
          </div>
        </>
      )}
    </SettingsCard>
  )
}

// Thẻ backup cloud
function BackupsCard() {
  const L = useL()
  const f = useFormat()
  const toast = useApp((s) => s.toast)
  const backups = useApi('cloud:backups', undefined)
  const [busy, setBusy] = useState<string | null>(null)
  const [restore, setRestore] = useState<CloudBackupView | null>(null)
  const [remove, setRemove] = useState<CloudBackupView | null>(null)

  // Chạy một thao tác backup và báo lỗi
  const run = async (id: string, fn: () => Promise<void>) => {
    setBusy(id)
    try {
      await fn()
    } catch (err) {
      toast({ kind: 'error', title: toApiError(err).message })
    } finally {
      setBusy(null)
    }
  }

  return (
    <SettingsCard
      icon={<CloudUpload />}
      title={L('Cloud backups', 'Sao lưu cloud')}
      desc={L(
        'The same file as a local backup, stored privately in your account. API keys are never included.',
        'Cùng loại file với bản sao lưu trên máy, lưu riêng tư trong tài khoản của bạn. API key không bao giờ nằm trong đó.',
      )}
      testId="cloud-backups"
      actions={
        <Button
          size="sm"
          variant="primary"
          loading={busy === 'create'}
          data-testid="cloud-backup-create"
          onClick={() =>
            void run('create', async () => {
              await api('cloud:createBackup')
              toast({ kind: 'success', title: L('Backup uploaded', 'Đã tải bản sao lưu lên cloud') })
              await backups.reload()
            })
          }
        >
          {L('Back up to cloud', 'Sao lưu lên cloud')}
        </Button>
      }
    >
      <div>
        {backups.loading && !backups.data ? (
          <LoadingBlock rows={2} />
        ) : backups.error ? (
          <ErrorState error={backups.error} compact onRetry={backups.reload} />
        ) : !backups.data?.length ? (
          <EmptyState
            icon={<History />}
            title={L('No cloud backups yet', 'Chưa có bản sao lưu cloud')}
            body={L(
              'Press “Back up to cloud” above to make the first one.',
              'Bấm “Sao lưu lên cloud” ở trên để tạo bản đầu tiên.',
            )}
          />
        ) : (
          <ul className="divide-y divide-line rounded-control border border-line" data-testid="cloud-backup-list">
            {backups.data.map((b) => (
              <li key={b.name} className="flex items-center gap-3 px-4 py-3 text-body">
                <div className="min-w-0 flex-1">
                  <div className="truncate font-medium">{b.name}</div>
                  <div className="text-caption text-muted">
                    {b.createdAt
                      ? f.date(b.createdAt, {
                          day: 'numeric',
                          month: 'short',
                          year: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                        })
                      : ''}{' '}
                    · {size(b.sizeBytes)}
                  </div>
                </div>
                <Button size="sm" onClick={() => setRestore(b)} disabled={busy !== null}>
                  {L('Restore', 'Khôi phục')}
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  aria-label={L('Delete backup', 'Xóa bản sao lưu')}
                  onClick={() => setRemove(b)}
                  disabled={busy !== null}
                >
                  <Trash2 className="size-4" />
                </Button>
              </li>
            ))}
          </ul>
        )}
      </div>
      <ConfirmDialog
        open={restore !== null}
        title={L('Restore this cloud backup?', 'Khôi phục bản sao lưu cloud này?')}
        body={L(
          'Your current data will be replaced by the backup. A safety copy of the current data is saved on this PC first, then the app restarts. Newer changes from your other devices sync back afterwards.',
          'Dữ liệu hiện tại sẽ được thay bằng bản sao lưu. Ứng dụng lưu một bản an toàn của dữ liệu hiện tại trên máy trước, sau đó khởi động lại. Các thay đổi mới hơn từ thiết bị khác sẽ được đồng bộ lại sau đó.',
        )}
        confirmLabel={L('Restore and restart', 'Khôi phục và khởi động lại')}
        danger
        onCancel={() => setRestore(null)}
        onConfirm={() => {
          const target = restore
          setRestore(null)
          if (target) void run('restore', async () => void (await api('cloud:restoreBackup', { name: target.name })))
        }}
      />
      <ConfirmDialog
        open={remove !== null}
        title={L('Delete this cloud backup?', 'Xóa bản sao lưu cloud này?')}
        body={remove?.name ?? ''}
        confirmLabel={L('Delete', 'Xóa')}
        danger
        onCancel={() => setRemove(null)}
        onConfirm={() => {
          const target = remove
          setRemove(null)
          if (target)
            void run('delete', async () => backups.setData(await api('cloud:deleteBackup', { name: target.name })))
        }}
      />
    </SettingsCard>
  )
}

// Thẻ danh sách thiết bị
function DevicesCard() {
  const L = useL()
  const f = useFormat()
  const devices = useApi('cloud:devices', undefined)
  return (
    <SettingsCard icon={<MonitorSmartphone />} title={L('Devices', 'Thiết bị')} testId="account-devices">
      <div>
        {devices.loading && !devices.data ? (
          <LoadingBlock rows={1} />
        ) : devices.error ? (
          <ErrorState error={devices.error} compact onRetry={devices.reload} />
        ) : !devices.data?.length ? (
          <p className="text-body text-muted">
            {L('No device registered yet – press "Sync now".', 'Chưa có thiết bị nào – bấm "Đồng bộ ngay".')}
          </p>
        ) : (
          <ul className="divide-y divide-line rounded-control border border-line">
            {devices.data.map((d) => (
              <li key={d.id} className="flex items-center gap-3 px-4 py-2.5 text-body">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 truncate font-medium">
                    {d.name}
                    {d.current && <Badge tone="success">{L('This PC', 'Máy này')}</Badge>}
                  </div>
                  <div className="text-caption text-faint">
                    {d.platform}
                    {d.appVersion ? ` · v${d.appVersion}` : ''}
                    {d.lastSeenAt ? ` · ${f.relative(d.lastSeenAt)}` : ''}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </SettingsCard>
  )
}

// Vùng nguy hiểm: xóa dữ liệu cloud, đăng xuất
function DangerCard({ onChange }: { onChange: (s: CloudStatusView) => void }) {
  const L = useL()
  const toast = useApp((s) => s.toast)
  const [confirm, setConfirm] = useState(false)
  const [busy, setBusy] = useState(false)
  return (
    <SettingsCard
      icon={<ShieldAlert />}
      danger
      title={L('Privacy', 'Quyền riêng tư')}
      desc={L(
        'Deletes everything stored for your account on the server: synced data, devices, cloud backups, Telegram link and bot history. The data on this PC is kept.',
        'Xóa mọi thứ lưu cho tài khoản của bạn trên server: dữ liệu đồng bộ, thiết bị, bản sao lưu cloud, liên kết Telegram và lịch sử bot. Dữ liệu trên máy này vẫn được giữ.',
      )}
      testId="account-danger"
    >
      <Button
        variant="danger"
        icon={<CloudOff className="size-4" />}
        loading={busy}
        onClick={() => setConfirm(true)}
        data-testid="cloud-delete-data"
      >
        {L('Delete all cloud data', 'Xóa toàn bộ dữ liệu cloud')}
      </Button>
      <DeleteAccountButton />
      <ConfirmDialog
        open={confirm}
        title={L('Delete all cloud data?', 'Xóa toàn bộ dữ liệu cloud?')}
        body={L(
          'This cannot be undone. You will be signed out on every device.',
          'Không thể hoàn tác. Bạn sẽ bị đăng xuất trên mọi thiết bị.',
        )}
        confirmLabel={L('Delete everything', 'Xóa tất cả')}
        danger
        onCancel={() => setConfirm(false)}
        onConfirm={() => {
          setConfirm(false)
          setBusy(true)
          void api('cloud:deleteMyData')
            .then((s) => {
              onChange(s)
              toast({ kind: 'success', title: L('Cloud data deleted', 'Đã xóa dữ liệu cloud') })
            })
            .catch((err: unknown) => toast({ kind: 'error', title: toApiError(err).message }))
            .finally(() => setBusy(false))
        }}
      />
    </SettingsCard>
  )
}

// Hộp xác nhận đăng xuất: nêu số việc chưa gửi và việc cần mạng để đăng nhập lại (PLAN 3.8)
function SignOutDialog({ open, onCancel, onConfirm }: { open: boolean; onCancel: () => void; onConfirm: () => void }) {
  const L = useL()
  const f = useFormat()
  const online = useOnline()
  const sync = useApi('sync:status', undefined, [open])
  const pending = sync.data?.pending ?? 0
  return (
    <ConfirmDialog
      open={open}
      title={L('Sign out of this PC?', 'Đăng xuất khỏi máy này?')}
      body={
        <ul className="list-disc space-y-1 pl-5" data-testid="signout-facts">
          {pending > 0 ? (
            <li data-testid="signout-pending">
              {L(
                `${f.number(pending)} ${pending === 1 ? 'item has' : 'items have'} not been sent yet. They stay on this PC but will not reach your other devices until you sign in again.`,
                `${f.number(pending)} việc chưa gửi. Chúng vẫn nằm trên máy này nhưng chưa tới các thiết bị khác cho tới khi bạn đăng nhập lại.`,
              )}
            </li>
          ) : (
            <li>{L('Everything has been sent.', 'Mọi việc đã được gửi.')}</li>
          )}
          <li>{L('What you studied stays on this PC.', 'Bài đã học vẫn nằm trên máy này.')}</li>
          <li className={online ? undefined : 'font-medium text-text'} data-testid="signout-network">
            {online
              ? L(
                  'Signing in again needs the internet and a code sent by e-mail.',
                  'Đăng nhập lại cần mạng và mã gửi qua email.',
                )
              : L(
                  'You are offline: you will need the internet to sign in again.',
                  'Bạn đang ngoại tuyến: sẽ cần mạng để đăng nhập lại.',
                )}
          </li>
        </ul>
      }
      confirmLabel={L('Sign out', 'Đăng xuất')}
      danger
      confirmTestId="account-signout-confirm"
      onConfirm={onConfirm}
      onCancel={onCancel}
    />
  )
}

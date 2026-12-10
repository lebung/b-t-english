import { LogOut, RefreshCw } from 'lucide-react'
import { useState } from 'react'
import { DangerZone } from '../components/DangerZone'
import { Button, Card, Input, Notice, Segmented, SectionTitle, Toggle } from '../components/ui'
import { FONT_SCALES } from '../lib/prefs'
import { applyReminder, notificationPlugin, type ReminderResult } from '../lib/reminder'
import { usePrefs } from '../usePrefs'
import { errorKey, useT } from '../i18n'
import { ADD_SOURCE_URL, ALTSTORE_SOURCE_URL, isNativeApp } from '../lib/update'
import { APP_VERSION, client, useApp, type Theme } from '../store'

// Cài đặt: ngôn ngữ, giao diện, đồng bộ, đăng xuất
export function Settings() {
  const t = useT()
  const lang = useApp((s) => s.lang)
  const theme = useApp((s) => s.theme)
  const setLang = useApp((s) => s.setLang)
  const setTheme = useApp((s) => s.setTheme)
  const email = useApp((s) => s.email)
  const queue = useApp((s) => s.queue.length)
  const lastPullAt = useApp((s) => s.cache?.lastPullAt ?? null)
  const syncing = useApp((s) => s.syncing)
  const error = useApp((s) => s.error)
  const sync = useApp((s) => s.sync)
  const signOut = useApp((s) => s.signOut)
  const [leaving, setLeaving] = useState(false)
  const [prefs, setPrefs] = usePrefs()
  const [remind, setRemind] = useState<ReminderResult | null>(null)
  const native = !!notificationPlugin()
  const saveReminder = (time: string | null) => {
    setPrefs({ reminderTime: time })
    void applyReminder(time)
      .then(setRemind)
      .catch(() => setRemind('unsupported'))
  }

  const last = lastPullAt
    ? new Date(lastPullAt).toLocaleString(lang === 'vi' ? 'vi-VN' : 'en-GB', { dateStyle: 'short', timeStyle: 'short' })
    : t('settings.never')

  return (
    <div>
      <SectionTitle>{t('settings.language')}</SectionTitle>
      <Segmented
        value={lang}
        onChange={setLang}
        options={[
          { value: 'vi', label: 'Tiếng Việt' },
          { value: 'en', label: 'English' },
        ]}
      />

      <SectionTitle>{t('settings.theme')}</SectionTitle>
      <Segmented<Theme>
        value={theme}
        onChange={setTheme}
        options={[
          { value: 'dark', label: t('settings.theme.dark') },
          { value: 'light', label: t('settings.theme.light') },
          { value: 'system', label: t('settings.theme.system') },
        ]}
      />

      <SectionTitle>Cỡ chữ</SectionTitle>
      <Segmented
        value={String(prefs.fontScale)}
        onChange={(v) => setPrefs({ fontScale: Number(v) })}
        options={FONT_SCALES.map((f) => ({ value: String(f.value), label: f.label }))}
      />
      <p className="mt-1 text-caption text-faint">Lưu theo tài khoản, áp dụng cho mọi máy bạn đăng nhập.</p>

      <SectionTitle>Nhắc học mỗi ngày</SectionTitle>
      <Card padding="rows">
        <Toggle
          checked={!!prefs.reminderTime}
          onChange={(on) => saveReminder(on ? (prefs.reminderTime ?? '20:00') : null)}
          label="Nhắc tôi học"
          hint={
            native
              ? 'Thông báo trên iPhone vào giờ bạn chọn, kể cả khi không mở app.'
              : 'Trên trình duyệt: hiện dải nhắc khi bạn mở app sau giờ này mà hôm nay chưa học.'
          }
        />
        {prefs.reminderTime && (
          <div className="pb-3">
            <Input
              label="Giờ nhắc"
              type="time"
              value={prefs.reminderTime}
              onChange={(e) => e.target.value && saveReminder(e.target.value)}
            />
          </div>
        )}
      </Card>
      {remind === 'denied' && (
        <Notice tone="warning">iPhone đang chặn thông báo của B&T. Bật trong Cài đặt → Thông báo → B&T English.</Notice>
      )}
      {remind === 'scheduled' && (
        <p className="mt-1 text-caption text-success">Đã đặt nhắc học lúc {prefs.reminderTime}.</p>
      )}

      <SectionTitle>{t('settings.account')}</SectionTitle>
      <Card className="space-y-3">
        <div>
          <div className="font-semibold break-all">{email}</div>
          <div className="text-caption break-all text-faint">
            {t('settings.server')}: {client.config()?.url}
          </div>
        </div>
        <div className="text-sm text-muted">
          <div>{t('settings.lastSync', { t: last })}</div>
          {queue > 0 && <div>{t('settings.pending', { n: queue })}</div>}
        </div>
        {error && <Notice tone="warning">{t(errorKey(error))}</Notice>}
        <div className="flex flex-wrap gap-2">
          <Button
            className="flex-1"
            icon={<RefreshCw className="size-4" />}
            loading={syncing}
            onClick={() => void sync()}
          >
            {t('settings.syncNow')}
          </Button>
          <Button
            variant="danger"
            className="flex-1"
            icon={<LogOut className="size-4" />}
            loading={leaving}
            onClick={() => {
              setLeaving(true)
              void signOut().finally(() => setLeaving(false))
            }}
          >
            {t('settings.signOut')}
          </Button>
        </div>
        <p className="text-caption text-faint">{t('settings.privacy')}</p>
      </Card>

      <div className="mt-4">
        <DangerZone />
      </div>

      {/* Trong app iOS thì đã cài rồi, không cần gợi ý thêm vào màn hình chính */}
      {window.location.protocol !== 'capacitor:' && (
        <p className="mt-4 px-1 text-caption text-faint">{t('settings.install')}</p>
      )}
      <p className="mt-1 px-1 text-caption text-faint">{t('settings.version', { v: APP_VERSION })}</p>
      {isNativeApp() && (
        <p className="mt-1 px-1 text-caption text-muted">
          Cập nhật app: bấm{' '}
          <a href={ADD_SOURCE_URL} className="font-semibold text-accent underline">
            thêm nguồn B&amp;T vào SideStore
          </a>{' '}
          (một lần; dùng AltStore thì bấm{' '}
          <a href={ALTSTORE_SOURCE_URL} className="font-semibold text-accent underline">
            vào đây
          </a>
          ). Sau đó khi có bản mới, tab Updates có nút Update.
        </p>
      )}
    </div>
  )
}

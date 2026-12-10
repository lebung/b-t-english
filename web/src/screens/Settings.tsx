import { LogOut } from 'lucide-react'
import { useState } from 'react'
import { DangerZone } from '../components/DangerZone'
import { SyncDetails, SyncNowButton, useSyncStatus } from '../components/SyncStatus'
import { Button, Card, Input, Notice, Segmented, SectionTitle, Toggle } from '../components/ui'
import { FONT_SCALES } from '../lib/prefs'
import { applyReminder, notificationPlugin, type ReminderResult } from '../lib/reminder'
import { usePrefs } from '../usePrefs'
import { useT } from '../i18n'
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

  const st = useSyncStatus()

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
        {/* Cùng câu, cùng số việc với biểu tượng ở header và dải báo (lib/syncStatus.ts) */}
        <SyncDetails st={st} />
        <div className="flex flex-wrap gap-2">
          <SyncNowButton st={st} className="flex-1" />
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

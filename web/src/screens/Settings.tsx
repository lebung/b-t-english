import { Bell, Bot, LogOut } from 'lucide-react'
import { useState } from 'react'
import { NAMES } from '@shared/names'
import { useOnline } from '@shared/useOnline'
import { DangerZone } from '../components/DangerZone'
import { SyncDetails, SyncNowButton, useSyncStatus } from '../components/SyncStatus'
import {
  Card,
  ConfirmDialog,
  Input,
  ListCard,
  Notice,
  RowLink,
  Segmented,
  SectionTitle,
  Toggle,
} from '../components/ui'
import { FONT_SCALES } from '../lib/prefs'
import { applyReminder, notificationPlugin, type ReminderResult } from '../lib/reminder'
import { signOutLines, unfinishedExams } from '../lib/signOut'
import { usePrefs } from '../usePrefs'
import { useT } from '../i18n'
import { ADD_SOURCE_URL, ALTSTORE_SOURCE_URL, isNativeApp } from '../lib/update'
import { APP_VERSION, client, kv, useApp, type Mode, type Theme } from '../store'

// Cài đặt chia nhóm (PLAN UX 3.8): Tài khoản và đồng bộ · Học tập · Giao diện · Thông báo · Dữ liệu, rồi Thông tin
export function Settings() {
  const t = useT()
  const lang = useApp((s) => s.lang)
  const theme = useApp((s) => s.theme)
  const mode = useApp((s) => s.mode)
  const setLang = useApp((s) => s.setLang)
  const setTheme = useApp((s) => s.setTheme)
  const setMode = useApp((s) => s.setMode)
  const email = useApp((s) => s.email)
  const userId = useApp((s) => s.userId)
  const signOut = useApp((s) => s.signOut)
  const online = useOnline()
  const [confirmOut, setConfirmOut] = useState(false)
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
  const outLines = confirmOut
    ? signOutLines({ pending: st.pending, online, exams: unfinishedExams((k) => kv.get(k), userId, lang) }, lang)
    : []

  return (
    <div>
      <SectionTitle>{t('settings.group.account')}</SectionTitle>
      <Card className="space-y-3" data-testid="settings-account">
        <div>
          <div className="font-semibold break-all">{email}</div>
          <div className="text-caption break-all text-faint">
            {t('settings.server')}: {client.config()?.url}
          </div>
        </div>
        {/* Cùng câu, cùng số việc với biểu tượng ở header và dải báo (lib/syncStatus.ts) */}
        <SyncDetails st={st} />
        <SyncNowButton st={st} className="w-full" />
        <p className="text-caption text-faint">{t('settings.privacy')}</p>
      </Card>
      {/* Đăng xuất là hàng riêng, xa nút Đồng bộ ngay; bấm mở hộp xác nhận */}
      <ListCard className="mt-2">
        <button
          type="button"
          className="flex min-h-12 w-full items-center gap-3 px-4 py-2.5 text-left text-danger active:bg-surface-2"
          onClick={() => setConfirmOut(true)}
          disabled={leaving}
          data-testid="settings-sign-out"
        >
          <LogOut className="size-4 shrink-0" />
          <span className="flex-1 font-semibold">{t('settings.signOut')}</span>
        </button>
      </ListCard>
      <ConfirmDialog
        open={confirmOut}
        title={t('settings.signOut.title')}
        body={
          <ul className="list-disc space-y-1.5 pl-4" data-testid="sign-out-facts">
            {outLines.map((l) => (
              <li key={l}>{l}</li>
            ))}
          </ul>
        }
        confirmLabel={t('settings.signOut')}
        danger
        onCancel={() => setConfirmOut(false)}
        onConfirm={() => {
          setConfirmOut(false)
          setLeaving(true)
          void signOut().finally(() => setLeaving(false))
        }}
      />

      <SectionTitle>{t('settings.group.study')}</SectionTitle>
      <Card>
        <div className="mb-2 text-body">{t('mode.switch')}</div>
        <Segmented<Mode>
          value={mode}
          onChange={setMode}
          options={[
            { value: 'english', label: t('mode.english') },
            { value: 'istqb', label: t('mode.istqb') },
            { value: 'code', label: t('mode.code') },
          ]}
        />
        <p className="mt-2 text-caption text-faint">{t('settings.modeHint')}</p>
      </Card>
      {/* Thông tin AI (trước là một bước của onboarding, PLAN UX 4.4) */}
      <Card className="mt-2" data-testid="settings-ai">
        <div className="flex items-center gap-2 text-body font-semibold">
          <Bot className="size-4 text-accent" /> {t('settings.ai.title')}
        </div>
        <p className="mt-1 text-caption text-muted">{t('settings.ai.body')}</p>
      </Card>

      <SectionTitle>{t('settings.group.display')}</SectionTitle>
      <Card className="space-y-4">
        <div>
          <div className="mb-2 text-body">{t('settings.language')}</div>
          <Segmented
            value={lang}
            onChange={setLang}
            options={[
              { value: 'vi', label: 'Tiếng Việt' },
              { value: 'en', label: 'English' },
            ]}
          />
        </div>
        <div>
          <div className="mb-2 text-body">{t('settings.theme')}</div>
          <Segmented<Theme>
            value={theme}
            onChange={setTheme}
            options={[
              { value: 'dark', label: t('settings.theme.dark') },
              { value: 'light', label: t('settings.theme.light') },
              { value: 'system', label: t('settings.theme.system') },
            ]}
          />
        </div>
        <div>
          <div className="mb-2 text-body">{t('settings.fontSize')}</div>
          <Segmented
            value={String(prefs.fontScale)}
            onChange={(v) => setPrefs({ fontScale: Number(v) })}
            options={FONT_SCALES.map((f) => ({ value: String(f.value), label: f.label }))}
          />
          <p className="mt-1 text-caption text-faint">{t('settings.fontSize.hint')}</p>
        </div>
      </Card>

      <SectionTitle>{t('settings.group.notify')}</SectionTitle>
      <Card padding="rows">
        <Toggle
          checked={!!prefs.reminderTime}
          onChange={(on) => saveReminder(on ? (prefs.reminderTime ?? '20:00') : null)}
          label={t('settings.remind')}
          hint={native ? t('settings.remind.native') : t('settings.remind.web')}
        />
        {prefs.reminderTime && (
          <div className="pb-3">
            <Input
              label={t('settings.remind.time')}
              type="time"
              value={prefs.reminderTime}
              onChange={(e) => e.target.value && saveReminder(e.target.value)}
            />
          </div>
        )}
      </Card>
      {remind === 'denied' && <Notice tone="warning">{t('settings.remind.denied')}</Notice>}
      {remind === 'scheduled' && (
        <p className="mt-1 text-caption text-success">
          {t('settings.remind.scheduled', { time: prefs.reminderTime ?? '' })}
        </p>
      )}
      <ListCard className="mt-2">
        <RowLink to="/coach/schedule" right={<Bell className="size-4 shrink-0 text-faint" />}>
          <div className="text-body font-semibold">{NAMES.english.coachSchedule[lang]}</div>
          <div className="text-caption text-muted">{t('settings.schedule.hint')}</div>
        </RowLink>
      </ListCard>

      <SectionTitle>{t('settings.group.data')}</SectionTitle>
      <DangerZone />

      <SectionTitle>{t('settings.group.about')}</SectionTitle>
      <Card className="space-y-1 text-caption text-faint">
        <p>{t('settings.version', { v: APP_VERSION })}</p>
        {/* Trong app iOS thì đã cài rồi, không cần gợi ý thêm vào màn hình chính */}
        {window.location.protocol !== 'capacitor:' && <p>{t('settings.install')}</p>}
        {isNativeApp() && (
          <p className="text-muted">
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
      </Card>
    </div>
  )
}

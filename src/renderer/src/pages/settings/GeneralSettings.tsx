import { GraduationCap, Lock, MonitorCog, Palette, Volume2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { ACCENT_UNLOCKS } from '@core/game'
import type { AppSettings } from '@shared/types'
import { ReadSizePicker } from '../../components/learning'
import { Button, cx, Select, SettingRow, SettingsCard, TimeInput, Toggle } from '../../components/ui'
import { useL } from '../../i18n'
import { api, toApiError } from '../../lib/api'
import { speak, systemVoices } from '../../lib/audio'
import { READ_SIZE_LABEL } from '../../lib/readSize'
import { useApp } from '../../lib/store'

// Ô màu lấy đúng --accent của theme đang dùng (biến --swatch-* trong styles.css); tên màu tiếng Việt thay khóa nội bộ
const ACCENT_NAME: Record<string, { en: string; vi: string }> = {
  aurora: { en: 'Blue', vi: 'Xanh dương' },
  ember: { en: 'Orange', vi: 'Cam' },
  jade: { en: 'Green', vi: 'Xanh lá' },
  royal: { en: 'Purple', vi: 'Tím' },
  sunset: { en: 'Pink', vi: 'Hồng' },
}

// Trang cài đặt chung: Học tập, Giao diện, Giọng đọc, Hệ thống (PLAN 3.8, d-shell-ds-10)
export function GeneralSettings() {
  const L = useL()
  const settings = useApp((s) => s.settings)
  const game = useApp((s) => s.game)
  const update = useApp((s) => s.updateSettings)
  const toast = useApp((s) => s.toast)
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>(() => systemVoices())
  const { hash } = useLocation()
  const ready = !!settings

  useEffect(() => {
    const refresh = () => setVoices(systemVoices())
    speechSynthesis.addEventListener('voiceschanged', refresh)
    return () => speechSynthesis.removeEventListener('voiceschanged', refresh)
  }, [])

  // Liên kết từ tab Telegram (/settings/general#system) cuộn tới nhóm Hệ thống
  useEffect(() => {
    if (ready && hash) document.getElementById(hash.slice(1))?.scrollIntoView({ block: 'start' })
  }, [ready, hash])

  if (!settings) return null
  const set = <K extends keyof AppSettings>(key: K, value: AppSettings[K]) =>
    void update({ [key]: value } as Partial<AppSettings>)
  const level = game?.level ?? 1

  return (
    <div className="space-y-6">
      <SettingsCard
        icon={<GraduationCap />}
        title={L('Learning', 'Học tập')}
        desc={L('Goals, reminders and how lessons are shown.', 'Mục tiêu, nhắc học và cách hiện bài học.')}
        testId="settings-learning"
      >
        <SettingRow
          title={L('Daily XP goal', 'Mục tiêu XP mỗi ngày')}
          desc={L(
            'English mode. The ISTQB goal (questions per day) is set on the ISTQB Today page.',
            'Chế độ Tiếng Anh. Mục tiêu ISTQB (số câu mỗi ngày) đặt ở trang Hôm nay của ISTQB.',
          )}
        >
          <Select
            value={settings.dailyGoalXp}
            onChange={(e) => set('dailyGoalXp', Number(e.target.value))}
            className="w-32"
            aria-label={L('Daily XP goal', 'Mục tiêu XP mỗi ngày')}
          >
            {[30, 50, 80, 120, 200].map((n) => (
              <option key={n} value={n}>
                {n} XP
              </option>
            ))}
          </Select>
        </SettingRow>
        <SettingRow
          title={L('Daily reminder', 'Nhắc học hằng ngày')}
          desc={L(
            'A Windows notification if you have not studied yet that day.',
            'Thông báo Windows nếu hôm đó bạn chưa học.',
          )}
        >
          <Toggle
            checked={settings.notificationsEnabled}
            onChange={(v) => set('notificationsEnabled', v)}
            label={L('Daily reminder', 'Nhắc học hằng ngày')}
          />
        </SettingRow>
        <SettingRow title={L('Reminder time', 'Giờ nhắc')}>
          <TimeInput
            value={settings.reminderTime}
            onChange={(t) => set('reminderTime', t)}
            className="w-24"
            aria-label={L('Reminder time', 'Giờ nhắc')}
          />
          <Button
            size="sm"
            onClick={() =>
              api('app:testNotification').catch((err) => toast({ kind: 'error', title: toApiError(err).message }))
            }
          >
            {L('Test', 'Thử')}
          </Button>
        </SettingRow>
        <SettingRow
          title={L('Exam and reading text size', READ_SIZE_LABEL)}
          desc={L(
            'Questions, options and lessons. Can also be changed during an exam.',
            'Đề, phương án và bài học. Đổi được cả trong lúc làm bài.',
          )}
        >
          <ReadSizePicker />
        </SettingRow>
        <SettingRow
          title={L('Vietnamese hints', 'Gợi ý tiếng Việt')}
          desc={L(
            'Show translations and Vietnamese explanations where available.',
            'Hiện bản dịch và giải thích tiếng Việt khi có.',
          )}
        >
          <Toggle
            checked={settings.showVietnameseHints}
            onChange={(v) => set('showVietnameseHints', v)}
            label={L('Vietnamese hints', 'Gợi ý tiếng Việt')}
          />
        </SettingRow>
      </SettingsCard>

      <SettingsCard icon={<Palette />} title={L('Appearance', 'Giao diện')} testId="settings-appearance">
        <SettingRow title={L('Interface language', 'Ngôn ngữ giao diện')}>
          <Select
            value={settings.uiLanguage}
            onChange={(e) => set('uiLanguage', e.target.value as AppSettings['uiLanguage'])}
            className="w-44"
            aria-label={L('Interface language', 'Ngôn ngữ giao diện')}
          >
            <option value="vi">Tiếng Việt</option>
            <option value="en">English</option>
          </Select>
        </SettingRow>
        <SettingRow
          title={L('Theme', 'Chủ đề')}
          desc={L(
            'Dark is designed first; light is fully supported.',
            'Giao diện tối là mặc định; giao diện sáng được hỗ trợ đầy đủ.',
          )}
        >
          <Select
            value={settings.theme}
            onChange={(e) => set('theme', e.target.value as AppSettings['theme'])}
            className="w-44"
            aria-label={L('Theme', 'Chủ đề')}
          >
            <option value="dark">{L('Dark', 'Tối')}</option>
            <option value="light">{L('Light', 'Sáng')}</option>
            <option value="system">{L('Follow Windows', 'Theo Windows')}</option>
          </Select>
        </SettingRow>
        <SettingRow
          title={L('Accent colour', 'Màu nhấn')}
          desc={L(
            'English mode. New colours unlock as you level up; Programming and ISTQB have their own colours.',
            'Chế độ Tiếng Anh. Màu mới mở khóa khi bạn lên cấp; Lập trình và ISTQB có màu riêng.',
          )}
        >
          <div className="flex gap-2" role="radiogroup" aria-label={L('Accent colour', 'Màu nhấn')}>
            {ACCENT_UNLOCKS.map((a) => {
              const locked = level < a.level
              const name = L(ACCENT_NAME[a.key]?.en ?? a.key, ACCENT_NAME[a.key]?.vi ?? a.key)
              return (
                <button
                  key={a.key}
                  role="radio"
                  aria-checked={settings.accent === a.key}
                  disabled={locked}
                  onClick={() => set('accent', a.key)}
                  title={
                    locked ? L(`${name} – unlocks at level ${a.level}`, `${name} – mở khóa ở cấp ${a.level}`) : name
                  }
                  aria-label={name}
                  data-testid={`accent-${a.key}`}
                  className={cx(
                    'relative size-8 rounded-full ring-offset-2 ring-offset-surface transition',
                    settings.accent === a.key && 'ring-2 ring-text',
                    locked && 'opacity-30',
                  )}
                  style={{ background: `var(--swatch-${a.key})` }}
                >
                  {locked && <Lock className="absolute inset-0 m-auto size-3.5 text-accent-ink" />}
                </button>
              )
            })}
          </div>
        </SettingRow>
        <SettingRow
          title={L('Reduce motion', 'Giảm chuyển động')}
          desc={L('Fewer animations when pages and dialogs open.', 'Ít hiệu ứng hơn khi mở trang và hộp thoại.')}
        >
          <Toggle
            checked={settings.reduceMotion}
            onChange={(v) => set('reduceMotion', v)}
            label={L('Reduce motion', 'Giảm chuyển động')}
          />
        </SettingRow>
      </SettingsCard>

      <SettingsCard icon={<Volume2 />} title={L('Voice & audio', 'Giọng đọc & âm thanh')} testId="settings-voice">
        <SettingRow
          title={L('Voice engine', 'Bộ đọc')}
          desc={L(
            'Windows voices work offline. OpenAI / Gemini voices sound more natural and need an API key.',
            'Giọng Windows chạy trên máy, không cần mạng. Giọng OpenAI / Gemini tự nhiên hơn và cần API key.',
          )}
        >
          <Select
            value={settings.ttsEngine}
            onChange={(e) => set('ttsEngine', e.target.value as AppSettings['ttsEngine'])}
            className="w-48"
            aria-label={L('Voice engine', 'Bộ đọc')}
          >
            <option value="system">{L('Windows voices (offline)', 'Giọng Windows (trên máy)')}</option>
            <option value="openai">OpenAI TTS</option>
            <option value="gemini">Gemini TTS</option>
          </Select>
        </SettingRow>
        {settings.ttsEngine === 'system' && (
          <SettingRow
            title={L('Preferred Windows voice', 'Giọng Windows ưu tiên')}
            desc={
              voices.length
                ? undefined
                : L(
                    'No English voices found. Install one in Windows Settings → Time & language → Speech.',
                    'Không thấy giọng tiếng Anh. Cài thêm trong Windows Settings → Time & language → Speech.',
                  )
            }
          >
            <Select
              value={settings.systemVoiceUri}
              onChange={(e) => set('systemVoiceUri', e.target.value)}
              className="w-64"
              aria-label={L('Preferred Windows voice', 'Giọng Windows ưu tiên')}
            >
              <option value="">{L('Automatic (fast offline voice)', 'Tự động (giọng trên máy, phát ngay)')}</option>
              {voices.map((v) => (
                <option key={v.voiceURI} value={v.voiceURI}>
                  {v.name} ({v.lang})
                  {v.localService ? '' : L(' – online, slower to start', ' – trực tuyến, phát chậm hơn')}
                </option>
              ))}
            </Select>
          </SettingRow>
        )}
        <SettingRow title={L('Speech speed', 'Tốc độ đọc')} desc={`${settings.speechRate.toFixed(2)}×`}>
          <input
            type="range"
            min={0.5}
            max={1.5}
            step={0.05}
            value={settings.speechRate}
            onChange={(e) => set('speechRate', Number(e.target.value))}
            aria-label={L('Speech speed', 'Tốc độ đọc')}
            className="w-40 accent-[var(--accent)]"
          />
          <Button size="sm" onClick={() => speak('Welcome to B&T English. Every day is a new adventure.')}>
            {L('Test', 'Thử')}
          </Button>
        </SettingRow>
      </SettingsCard>

      {/* Công tắc khay hệ thống chỉ ở đây; tab Telegram chỉ hiện trạng thái và liên kết tới nhóm này */}
      <SettingsCard
        id="system"
        icon={<MonitorCog />}
        title={L('System', 'Hệ thống')}
        desc={L(
          'Reminders, reports and the Telegram bot on this PC only work while B&T English runs.',
          'Nhắc học, báo cáo và bot Telegram trên máy này chỉ hoạt động khi B&T English đang chạy.',
        )}
        testId="settings-system"
      >
        <SettingRow
          title={L('Keep running when the window is closed', 'Chạy ngầm khi đóng cửa sổ')}
          desc={L('B&T English stays in the system tray.', 'B&T English nằm ở khay hệ thống.')}
          testId="settings-run-in-background"
        >
          <Toggle
            checked={settings.runInBackground}
            onChange={(v) => set('runInBackground', v)}
            label={L('Keep running when the window is closed', 'Chạy ngầm khi đóng cửa sổ')}
          />
        </SettingRow>
        <SettingRow
          title={L('Start with Windows', 'Khởi động cùng Windows')}
          desc={L('Starts hidden in the tray when you sign in.', 'Tự chạy ẩn trong khay khi bạn đăng nhập Windows.')}
          testId="settings-launch-at-login"
        >
          <Toggle
            checked={settings.launchAtLogin}
            onChange={(v) => set('launchAtLogin', v)}
            label={L('Start with Windows', 'Khởi động cùng Windows')}
          />
        </SettingRow>
      </SettingsCard>
    </div>
  )
}

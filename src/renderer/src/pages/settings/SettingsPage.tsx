// Trang cài đặt: chung, AI, Telegram, tài khoản, dữ liệu, chẩn đoán
import { Bot, Cloud, Database, Info, Send, SlidersHorizontal } from 'lucide-react'
import { useEffect, useState } from 'react'
import { NavLink, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { PageHeader, TabList, cx } from '../../components/ui'
import { useL } from '../../i18n'
import { AboutSettings } from './AboutSettings'
import { AccountSettings } from './AccountSettings'
import { AiSettings } from './AiSettings'
import { DataSettings } from './DataSettings'
import { GeneralSettings } from './GeneralSettings'
import { TelegramSettings } from './TelegramSettings'

// Cửa sổ từ 1200px mới đủ chỗ cho cột mục cài đặt bên trái; hẹp hơn thì mục cài đặt là thanh tab trên đầu
const WIDE = '(min-width: 1200px)'

function useWide(): boolean {
  const [wide, setWide] = useState(() => window.matchMedia(WIDE).matches)
  useEffect(() => {
    const mq = window.matchMedia(WIDE)
    const on = () => setWide(mq.matches)
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [])
  return wide
}

// Trang cài đặt với các tab
export function SettingsPage() {
  const L = useL()
  const wide = useWide()
  const { pathname } = useLocation()
  const navigate = useNavigate()
  // short: nhãn của thanh tab khi cửa sổ hẹp (bỏ biểu tượng, rút tên dài để sáu tab vừa một hàng ở 1024px)
  const tabs = [
    { to: '/settings/general', label: L('General', 'Chung'), icon: SlidersHorizontal },
    { to: '/settings/ai', label: L('AI providers', 'Nhà cung cấp AI'), icon: Bot },
    { to: '/settings/telegram', label: L('Telegram', 'Telegram'), icon: Send },
    { to: '/settings/account', label: L('Account & sync', 'Tài khoản'), icon: Cloud },
    {
      to: '/settings/data',
      label: L('Data & backup', 'Dữ liệu & sao lưu'),
      short: L('Data', 'Dữ liệu'),
      icon: Database,
    },
    {
      to: '/settings/about',
      label: L('Updates & about', 'Cập nhật & giới thiệu'),
      short: L('Updates', 'Cập nhật'),
      icon: Info,
    },
  ]
  const label = L('Settings sections', 'Mục cài đặt')
  const current = tabs.find((t) => pathname.startsWith(t.to))?.to ?? '/settings/general'
  return (
    <div data-testid="page-settings">
      <PageHeader
        title={L('Settings', 'Cài đặt')}
        subtitle={L('Make B&T English yours.', 'Tùy chỉnh B&T English theo cách của bạn.')}
      />
      {!wide && (
        <TabList
          className="mb-5"
          label={label}
          value={current}
          onChange={(to) => navigate(to)}
          items={tabs.map((t) => ({
            value: t.to,
            testId: `settings-tab-${t.to.split('/').pop()}`,
            label: t.short ?? t.label,
          }))}
        />
      )}
      <div className="flex gap-8">
        {wide && (
          <nav className="w-56 shrink-0 space-y-1" aria-label={label}>
            {tabs.map((t) => (
              <NavLink
                key={t.to}
                to={t.to}
                data-testid={`settings-tab-${t.to.split('/').pop()}`}
                className={({ isActive }) =>
                  cx(
                    // Mục đang chọn có vạch nhấn như mục của thanh bên chính
                    'relative flex h-9 items-center gap-2.5 rounded-control px-3 text-body',
                    isActive
                      ? 'bg-surface-2 font-semibold text-text before:absolute before:top-1/2 before:left-0 before:h-4 before:w-[3px] before:-translate-y-1/2 before:rounded-full before:bg-accent'
                      : 'text-muted hover:bg-surface-2 hover:text-text',
                  )
                }
              >
                <t.icon className="size-4" />
                {t.label}
              </NavLink>
            ))}
          </nav>
        )}
        <div className="max-w-4xl min-w-0 flex-1">
          <Routes>
            <Route index element={<Navigate to="general" replace />} />
            <Route path="general" element={<GeneralSettings />} />
            <Route path="ai" element={<AiSettings />} />
            <Route path="telegram" element={<TelegramSettings />} />
            <Route path="account" element={<AccountSettings />} />
            <Route path="data" element={<DataSettings />} />
            <Route path="about" element={<AboutSettings />} />
          </Routes>
        </div>
      </div>
    </div>
  )
}

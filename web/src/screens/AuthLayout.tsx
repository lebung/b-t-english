import type { ReactNode } from 'react'
import { useT } from '../i18n'
import { useApp } from '../store'

// Khung thẻ giữa màn hình cho thiết lập và đăng nhập, kèm nút đổi ngôn ngữ
export function AuthLayout({ title, desc, children }: { title: string; desc: string; children: ReactNode }) {
  const t = useT()
  const lang = useApp((s) => s.lang)
  const setLang = useApp((s) => s.setLang)
  return (
    <div className="pt-safe pb-safe mx-auto flex min-h-full max-w-md flex-col justify-center overflow-y-auto px-5 py-8">
      <div className="mb-6 flex items-center gap-3">
        <img src="./icons/icon-192.png" alt="" className="size-12 rounded-control" />
        <div className="flex-1">
          <div className="text-body-lg font-semibold">{t('appName')}</div>
          <div className="text-caption text-muted">{t('login.tagline')}</div>
        </div>
        <button
          onClick={() => setLang(lang === 'vi' ? 'en' : 'vi')}
          className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-control border border-line px-2.5 text-caption text-muted active:bg-surface-2"
        >
          {lang === 'vi' ? 'EN' : 'VI'}
        </button>
      </div>
      <div className="rounded-card border border-line bg-surface p-5 shadow-card">
        <h1 className="text-subtitle font-semibold">{title}</h1>
        <p className="mt-1 mb-5 text-body text-muted">{desc}</p>
        {children}
      </div>
    </div>
  )
}

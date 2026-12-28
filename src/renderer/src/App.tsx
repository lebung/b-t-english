// Gốc ứng dụng: khởi tạo state, áp theme, cổng onboarding, dựng shell với route module
import { MotionConfig } from 'framer-motion'
import { Suspense, useEffect, useState } from 'react'
import { matchRoutes, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { clearAllLessonSteps } from '@modules/journey/renderer/lessonSteps'
import { MODULES_RENDERER } from '@modules/registry.renderer'
import { applyModeTheme, modeEntry } from './lib/modes'
import { announceModeSwitch } from './lib/modeSwitch'
import { usePrefersReducedMotion } from './lib/motion'
import { applyReadSize, readReadSize } from './lib/readSize'
import type { Reward } from '@shared/types'
import { ErrorBoundary } from './components/shell/ErrorBoundary'
import { modeHomePath, modeOfPath, Shell, type ShellLayout } from './components/shell/Shell'
import { Button, Modal, Spinner } from './components/ui'
import { useL } from './i18n'
import { api, toApiError } from './lib/api'
import { useApp } from './lib/store'
import { useUpdateSubscription } from './lib/updates'
import { LibraryPage } from './pages/LibraryPage'
import { NotFoundPage } from './pages/NotFoundPage'
import { SettingsPage } from './pages/settings/SettingsPage'

// Áp theme, accent và chế độ lên trang
function useThemeSync() {
  const settings = useApp((s) => s.settings)
  const game = useApp((s) => s.game)
  // Cỡ chữ đề thi và bài đọc lưu ở máy (PLAN 2.5)
  useEffect(() => applyReadSize(readReadSize()), [])
  // Áp theme khi cài đặt đã nạp
  useEffect(() => {
    if (!settings) return
    const root = document.documentElement
    // Áp thiết lập hiện tại
    const apply = () => {
      const dark =
        settings.theme === 'dark' ||
        (settings.theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches)
      root.dataset.theme = dark ? 'dark' : 'light'
      // Ngôn ngữ thiết kế của chế độ do module của nó khai báo
      applyModeTheme(root, settings.appMode, dark)
    }
    apply()
    const accent = game && !game.unlockedAccents.includes(settings.accent) ? 'aurora' : settings.accent
    root.dataset.accent = accent
    root.dataset.reduceMotion = String(settings.reduceMotion)
    root.lang = settings.uiLanguage
    const mq = window.matchMedia('(prefers-color-scheme: dark)')
    mq.addEventListener('change', apply)
    return () => mq.removeEventListener('change', apply)
  }, [settings, game])
}

// Lắng nghe sự kiện push từ main (thưởng, đổi dữ liệu, cập nhật)
function usePushEvents() {
  const navigate = useNavigate()
  const pushReward = useApp((s) => s.pushReward)
  const refreshGame = useApp((s) => s.refreshGame)
  const reloadData = useApp((s) => s.reloadData)
  const toast = useApp((s) => s.toast)
  const L = useL()
  // Đăng ký các sự kiện push từ main
  useEffect(() => {
    if (!window.lq) return
    const offReward = window.lq.on('reward', (r) => {
      pushReward(r as Reward)
      void refreshGame()
    })
    const offNav = window.lq.on('navigate', (route) => typeof route === 'string' && navigate(route))
    // Dữ liệu kéo từ tài khoản: vào tài khoản thì tải lại trang, kéo nền chỉ làm mới hồ sơ và tiến độ
    const offData = window.lq.on('data-changed', (p) => {
      const ev = p as { module?: string; what?: string; mode?: string; backup?: string | null } | null
      if (ev?.module !== 'sync') return
      // Dữ liệu máy vừa được thay bằng của tài khoản: bài đang dở của người dùng trước không còn đúng
      if (ev.what === 'join' && ev.mode === 'replaced') clearAllLessonSteps()
      void reloadData(ev.what === 'join')
      // Lần đầu vào tài khoản: báo đã lấy dữ liệu tài khoản và nơi giữ bản sao dữ liệu cũ của máy
      if (ev.what === 'join' && ev.mode === 'replaced')
        toast({
          kind: 'success',
          title: L("Loaded your account's progress", 'Đã tải tiến độ học của tài khoản'),
          body: ev.backup
            ? L(
                'What you studied on this PC before signing in was saved as a backup (Data & backup).',
                'Dữ liệu học trên máy trước khi đăng nhập đã được sao lưu (Dữ liệu & sao lưu).',
              )
            : undefined,
          action: ev.backup ? { label: L('View backups', 'Xem bản sao lưu'), route: '/settings/data' } : undefined,
        })
      else if (ev.what === 'join' && ev.mode === 'uploaded')
        toast({
          kind: 'success',
          title: L('Your progress is now in your account', 'Đã đưa tiến độ học lên tài khoản'),
        })
    })
    return () => {
      offReward()
      offNav()
      offData()
    }
  }, [navigate, pushReward, refreshGame, reloadData, toast, L])
}

// Hiện một lần sau khi khởi động nếu file dữ liệu hỏng và đã phục hồi (B26)
function DataRecoveryNotice() {
  const L = useL()
  const navigate = useNavigate()
  const recovery = useApp((s) => s.boot?.dataRecovery ?? null)
  const [open, setOpen] = useState(true)
  if (!recovery) return null
  const close = () => setOpen(false)
  return (
    <Modal
      open={open}
      onClose={close}
      title={L('Your data was repaired', 'Dữ liệu đã được khôi phục')}
      footer={
        <>
          <Button variant="ghost" onClick={close}>
            {L('OK', 'Đã hiểu')}
          </Button>
          <Button
            variant="primary"
            onClick={() => {
              close()
              navigate('/settings/data')
            }}
          >
            {L('Open backups', 'Mở sao lưu')}
          </Button>
        </>
      }
    >
      <p className="text-body text-muted" data-testid="data-recovery">
        {recovery.kind === 'backup'
          ? L(
              'The data file was damaged, so B&T English opened the latest saved copy. The last few changes may be missing.',
              'Dữ liệu bị hỏng nên B&T English đã mở bản lưu gần nhất; vài thay đổi cuối có thể bị mất.',
            )
          : L(
              'The data file was damaged and no usable copy was found. Go to Settings → Data to restore a backup.',
              'Dữ liệu bị hỏng và không có bản lưu dùng được. Vào Cài đặt → Dữ liệu để khôi phục bản sao lưu.',
            )}
      </p>
    </Modal>
  )
}

const moduleRoutes = MODULES_RENDERER.flatMap((m) => m.routes.map((r) => ({ ...r, moduleId: m.id })))
// Trang khai báo bố cục tập trung (PLAN 2.1). Tìm đúng route sẽ hiện (xếp hạng như <Routes>), không chỉ "khớp mẫu":
// `/code/:slug` (bài tập, tập trung) cũng khớp `/code/cert` nhưng `/code/cert` là trang thường
const layoutRoutes = [
  ...moduleRoutes.map((r) => ({ path: r.path })),
  { path: '/settings/*' },
  { path: '/library' },
  { path: '*' },
]
const focusRoutes = new Set<object>(layoutRoutes.filter((_, i) => moduleRoutes[i]?.layout === 'focus'))

// Bố cục Shell của một đường dẫn
function shellLayoutOf(pathname: string): ShellLayout {
  if (pathname.startsWith('/onboarding')) return 'bare'
  const hit = matchRoutes(layoutRoutes, pathname)?.at(-1)?.route
  return hit && focusRoutes.has(hit) ? 'focus' : 'app'
}
const moduleBackgrounds = MODULES_RENDERER.flatMap((m) =>
  m.Background ? [{ id: m.id, Background: m.Background }] : [],
)

// Gốc ứng dụng
export function App() {
  const boot = useApp((s) => s.boot)
  const setBoot = useApp((s) => s.setBoot)
  const profile = useApp((s) => s.profile)
  const dataEpoch = useApp((s) => s.dataEpoch)
  const appMode = useApp((s) => modeEntry(s.settings?.appMode).id)
  const [error, setError] = useState<string | null>(null)
  const location = useLocation()
  const updateSettings = useApp((s) => s.updateSettings)
  // Giảm chuyển động áp cho mọi hoạt ảnh framer-motion: theo cài đặt của app, không thì theo Windows.
  // reducedMotion của framer chỉ bỏ transform (mờ dần, chiều cao cột biểu đồ… vẫn chạy) nên dùng thêm skipAnimations:
  // mọi giá trị nhảy thẳng tới cuối – không chuyển trang, hộp chúc mừng không bung ra (PLAN UX 6.3)
  const reduceMotion = useApp((s) => s.settings?.reduceMotion ?? false)
  const motionOff = usePrefersReducedMotion()
  // Mở trang của chế độ khác thì đổi sidebar theo; chỉ khi đổi trang, không khi đổi chế độ
  const routeMode = modeOfPath(location.pathname)
  const settingsLoaded = useApp((s) => s.settings !== null)
  // Đổi chế độ vì mở trang (thông báo, khay, liên kết, Ctrl+R cũ…) thì báo "Đã chuyển sang chế độ …" (PLAN 3.3)
  useEffect(() => {
    const current = useApp.getState().settings?.appMode
    if (routeMode && current && routeMode !== current) {
      void updateSettings({ appMode: routeMode })
      announceModeSwitch(routeMode)
    }
  }, [routeMode, settingsLoaded, updateSettings])
  useThemeSync()
  usePushEvents()
  useUpdateSubscription()

  const load = () => {
    setError(null)
    api('app:bootstrap')
      .then(setBoot)
      .catch((err) => setError(toApiError(err).message))
  }
  useEffect(load, [setBoot])

  if (error)
    return (
      <div className="flex h-full flex-col items-center justify-center gap-4 p-8 text-center">
        <h1 className="font-display text-subtitle font-normal">B&T English</h1>
        <p className="max-w-md text-muted">{error}</p>
        <Button variant="primary" onClick={load}>
          Thử lại / Retry
        </Button>
      </div>
    )
  if (!boot || !profile)
    return (
      <div className="flex h-full items-center justify-center" aria-busy="true">
        <Spinner className="size-8" />
      </div>
    )

  // '/' mở trang chủ của chế độ hiện tại (dashboard tiếng Anh nằm ở '/')
  if (location.pathname === '/' && modeHomePath(appMode) !== '/') return <Navigate to={modeHomePath(appMode)} replace />

  const needsOnboarding = !profile.onboardingCompletedAt
  if (needsOnboarding && !location.pathname.startsWith('/onboarding') && !location.pathname.startsWith('/settings')) {
    return <Navigate to="/onboarding" replace />
  }

  return (
    <MotionConfig reducedMotion={reduceMotion ? 'always' : 'user'} skipAnimations={motionOff}>
      <ErrorBoundary>
        <Shell layout={shellLayoutOf(location.pathname)}>
          <DataRecoveryNotice />
          {moduleBackgrounds.map(({ id, Background }) => (
            <Background key={id} />
          ))}
          <Suspense
            fallback={
              <div className="flex h-64 items-center justify-center">
                <Spinner className="size-7" />
              </div>
            }
          >
            <Routes key={dataEpoch}>
              {moduleRoutes.map(({ path, Component, moduleId }) => (
                <Route
                  key={`${moduleId}:${path}`}
                  path={path}
                  element={
                    <ErrorBoundary key={path}>
                      <Component />
                    </ErrorBoundary>
                  }
                />
              ))}
              <Route path="/settings/*" element={<SettingsPage />} />
              <Route path="/library" element={<LibraryPage />} />
              <Route path="*" element={<NotFoundPage />} />
            </Routes>
          </Suspense>
        </Shell>
      </ErrorBoundary>
    </MotionConfig>
  )
}

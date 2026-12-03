// App root: bootstraps state, applies theme, gates onboarding and renders the shell with module routes.
import { Suspense, useEffect, useState } from 'react'
import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { MODULES_RENDERER } from '@modules/registry.renderer'
import { applyModeTheme, modeEntry } from './lib/modes'
import type { Reward } from '@shared/types'
import { ErrorBoundary } from './components/shell/ErrorBoundary'
import { modeHomePath, modeOfPath, Shell } from './components/shell/Shell'
import { Button, Modal, Spinner } from './components/ui'
import { useL } from './i18n'
import { api, toApiError } from './lib/api'
import { useApp } from './lib/store'
import { useUpdateSubscription } from './lib/updates'
import { LibraryPage } from './pages/LibraryPage'
import { NotFoundPage } from './pages/NotFoundPage'
import { SettingsPage } from './pages/settings/SettingsPage'

function useThemeSync() {
  const settings = useApp((s) => s.settings)
  const game = useApp((s) => s.game)
  useEffect(() => {
    if (!settings) return
    const root = document.documentElement
    const apply = () => {
      const dark =
        settings.theme === 'dark' ||
        (settings.theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches)
      root.dataset.theme = dark ? 'dark' : 'light'
      // The mode's design language (accent, heading face, logo colours), declared by the module that brings it.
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

function usePushEvents() {
  const navigate = useNavigate()
  const pushReward = useApp((s) => s.pushReward)
  const refreshGame = useApp((s) => s.refreshGame)
  const reloadData = useApp((s) => s.reloadData)
  useEffect(() => {
    if (!window.lq) return
    const offReward = window.lq.on('reward', (r) => {
      pushReward(r as Reward)
      void refreshGame()
    })
    const offNav = window.lq.on('navigate', (route) => typeof route === 'string' && navigate(route))
    // Data pulled from the account (another PC, the bot): show it without a restart. After joining an account
    // the open page reloads too; a background pull only refreshes the profile and progress, so an exercise in
    // progress is never reset under the learner.
    const offData = window.lq.on('data-changed', (p) => {
      const ev = p as { module?: string; what?: string } | null
      if (ev?.module === 'sync') void reloadData(ev.what === 'join')
    })
    return () => {
      offReward()
      offNav()
      offData()
    }
  }, [navigate, pushReward, refreshGame, reloadData])
}

/** Shown once after start-up when the data file was damaged and the app had to recover (see B26). */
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
      <p className="text-sm text-muted" data-testid="data-recovery">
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
const moduleBackgrounds = MODULES_RENDERER.flatMap((m) =>
  m.Background ? [{ id: m.id, Background: m.Background }] : [],
)

export function App() {
  const boot = useApp((s) => s.boot)
  const setBoot = useApp((s) => s.setBoot)
  const profile = useApp((s) => s.profile)
  const dataEpoch = useApp((s) => s.dataEpoch)
  const appMode = useApp((s) => modeEntry(s.settings?.appMode).id)
  const [error, setError] = useState<string | null>(null)
  const location = useLocation()
  const updateSettings = useApp((s) => s.updateSettings)
  // Opening a page of the other mode (search, a link, a notification) switches the sidebar and top bar with it.
  // Only a change of page does this – never a change of mode, or it would undo the learner's own switch.
  // It also runs once the settings have loaded (the app may start on such a page).
  const routeMode = modeOfPath(location.pathname)
  const settingsLoaded = useApp((s) => s.settings !== null)
  useEffect(() => {
    const current = useApp.getState().settings?.appMode
    if (routeMode && current && routeMode !== current) void updateSettings({ appMode: routeMode })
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
        <h1 className="font-display text-2xl">B&T English</h1>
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

  // The programming mode has its own home page.
  // '/' opens the current mode's start page (the English dashboard lives at '/' itself)
  if (location.pathname === '/' && modeHomePath(appMode) !== '/') return <Navigate to={modeHomePath(appMode)} replace />

  const needsOnboarding = !profile.onboardingCompletedAt
  if (needsOnboarding && !location.pathname.startsWith('/onboarding') && !location.pathname.startsWith('/settings')) {
    return <Navigate to="/onboarding" replace />
  }

  return (
    <ErrorBoundary>
      <Shell bare={location.pathname.startsWith('/onboarding')}>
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
  )
}

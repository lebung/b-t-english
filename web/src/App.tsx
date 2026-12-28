import {
  AlarmClock,
  BarChart3,
  BookA,
  BookOpen,
  Bot,
  Check,
  ChevronDown,
  ChevronLeft,
  ClipboardCheck,
  Code2,
  GraduationCap,
  Home,
  Languages,
  Layers,
  Map as MapIcon,
  Loader2,
  Search as SearchIcon,
  Settings as SettingsIcon,
  Sparkles,
  Target,
} from 'lucide-react'
import { lazy, Suspense, useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { HashRouter, Link, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { useFocusSlot } from './components/Focus'
import { SessionBar } from './components/SessionBar'
import { SyncBanner, SyncButton, useSyncStatus } from './components/SyncStatus'
import { useActionSlot, usePage } from './components/Page'
import { Banner, Button, buttonClass, cx, Sheet } from './components/ui'
import { useT, type MsgKey } from './i18n'
import { localDay, studyDays } from './lib/daily'
import { CoachHabitTracker } from './lib/en-path/coachTracker'
import { nextStep } from './lib/en-path/journey'
import { fadeInPage } from './lib/motion'
import { reminderDue } from './lib/reminder'
import { PHONE_REDIRECTS } from './lib/routes'
import {
  OPEN_SIDESTORE_URL,
  UPDATE_SEEN_KEY,
  isNativeApp,
  latestIosRelease,
  shouldShowUpdate,
  type IosRelease,
} from './lib/update'
import { usePrefs } from './usePrefs'
import { LearnHub } from './screens/LearnHub'
import { Login } from './screens/Login'
import { Review } from './screens/Review'
import { Settings } from './screens/Settings'
import { Setup } from './screens/Setup'
import { Stats } from './screens/Stats'
import { Today } from './screens/Today'
import { Tutor } from './screens/Tutor'
import { APP_VERSION, client, kv, useApp, type Mode } from './store'

// Màn ISTQB và Code tải khi cần (đề, bài học khá nặng)
const IstqbHome = lazy(() => import('./screens/istqb/Home'))
const IstqbPractice = lazy(() => import('./screens/istqb/Practice'))
const IstqbExam = lazy(() => import('./screens/istqb/Exam'))
const IstqbResult = lazy(() => import('./screens/istqb/Result'))
const IstqbLearn = lazy(() => import('./screens/istqb/Learn'))
const IstqbLesson = lazy(() => import('./screens/istqb/Lesson'))
const IstqbGlossary = lazy(() => import('./screens/istqb/Glossary'))
const IstqbHistory = lazy(() => import('./screens/istqb/History'))
const CodeHome = lazy(() => import('./screens/code/Home'))
const CodeLearn = lazy(() => import('./screens/code/Learn'))
const CodeLesson = lazy(() => import('./screens/code/Lesson'))
const CodePractice = lazy(() => import('./screens/code/Practice'))
const CodeMock = lazy(() => import('./screens/code/Mock'))
const CodeResult = lazy(() => import('./screens/code/Result'))
const CodeHistory = lazy(() => import('./screens/code/History'))
const CodeCourse = lazy(() => import('./screens/code/course'))
const IstqbDashboard = lazy(() => import('./screens/istqb/Dashboard'))
const IstqbReports = lazy(() => import('./screens/istqb/Reports'))
const IstqbTutor = lazy(() => import('./screens/istqb/Tutor'))
const IstqbBank = lazy(() => import('./screens/istqb/Bank'))
const Search = lazy(() => import('./screens/Search'))
const Session = lazy(() => import('./screens/Session'))
const SessionCheck = lazy(() => import('./screens/SessionCheck'))
const Progress = lazy(() => import('./screens/Progress'))
const ProgressTopic = lazy(() => import('./screens/ProgressTopic'))
const ProgressMistakes = lazy(() => import('./screens/ProgressMistakes'))
const ProgressRetry = lazy(() => import('./screens/ProgressRetry'))

// Các mảng học tiếng Anh: mỗi mảng một thư mục, tự khai báo route con
const EN_MODULES = {
  vocab: lazy(() => import('./screens/en/vocab')),
  grammar: lazy(() => import('./screens/en/grammar')),
  reading: lazy(() => import('./screens/en/reading')),
  listening: lazy(() => import('./screens/en/listening')),
  voa: lazy(() => import('./screens/en/voa')),
  stories: lazy(() => import('./screens/en/stories')),
  speaking: lazy(() => import('./screens/en/speaking')),
  writing: lazy(() => import('./screens/en/writing')),
  ielts: lazy(() => import('./screens/en/ielts')),
  journey: lazy(() => import('./screens/en/journey')),
  adventure: lazy(() => import('./screens/en/adventure')),
  coach: lazy(() => import('./screens/en/coach')),
} as const
const EN_PREFIXES = Object.keys(EN_MODULES).map((k) => `/${k}`)

interface Tab {
  to: string
  key: MsgKey
  icon: ReactNode
  /** Các đường dẫn con cũng làm tab này sáng lên. */
  also?: string[]
}

const icon = (C: typeof Home) => <C className="size-[22px]" />

// Thanh tab dưới của từng chế độ học, cùng một khung cho ba chế độ (PLAN UX Q3, 3.6): tab 1 luôn là
// "Hôm nay", tab 5 luôn là "Tiến độ". Tab Học của tiếng Anh mở danh sách mọi mảng như máy tính.
const TABS: Record<Mode, Tab[]> = {
  english: [
    { to: '/', key: 'tab.today', icon: icon(Home) },
    { to: '/learn', key: 'tab.study', icon: icon(GraduationCap), also: EN_PREFIXES },
    { to: '/review', key: 'tab.review', icon: icon(Layers) },
    { to: '/tutor', key: 'tab.tutor', icon: icon(Bot) },
    // Nội dung Thống kê chi tiết; /adventure/stats chuyển về đây
    { to: '/stats', key: 'tab.progress', icon: icon(BarChart3), also: ['/progress'] },
  ],
  istqb: [
    // Gia sư mở từ câu hỏi và bài học, vẫn thuộc tab Hôm nay
    { to: '/istqb', key: 'tab.today', icon: icon(Home), also: ['/istqb/tutor'] },
    { to: '/istqb/practice', key: 'tab.practice', icon: icon(Target), also: ['/istqb/exam', '/istqb/bank'] },
    { to: '/istqb/learn', key: 'tab.learn', icon: icon(BookOpen) },
    { to: '/istqb/glossary', key: 'tab.glossary', icon: icon(BookA) },
    // Tiến độ: tab con Lịch sử · Phân tích · Báo cáo, cả kết quả bài làm
    {
      to: '/istqb/history',
      key: 'tab.progress',
      icon: icon(BarChart3),
      also: ['/istqb/result', '/istqb/dashboard', '/istqb/reports'],
    },
  ],
  code: [
    { to: '/code', key: 'tab.today', icon: icon(Home) },
    { to: '/code/course', key: 'tab.course', icon: icon(MapIcon) },
    { to: '/code/learn', key: 'tab.ocpLessons', icon: icon(BookOpen) },
    { to: '/code/practice', key: 'tab.drill', icon: icon(Target), also: ['/code/mock'] },
    { to: '/code/history', key: 'tab.progress', icon: icon(BarChart3), also: ['/code/result'] },
  ],
}

const MODE_HOME: Record<Mode, string> = { english: '/', istqb: '/istqb', code: '/code' }
const NUDGE_SNOOZE_KEY = 'lq.nudge.snoozed'
const MODE_ICON: Record<Mode, typeof Home> = { english: Languages, istqb: ClipboardCheck, code: Code2 }
const MODES: Mode[] = ['english', 'istqb', 'code']

// Chế độ suy ra từ đường dẫn; trang dùng chung (Cài đặt, Tìm kiếm) giữ chế độ đang chọn
const modeOfPath = (path: string): Mode | null =>
  path.startsWith('/istqb')
    ? 'istqb'
    : path.startsWith('/code')
      ? 'code'
      : path === '/settings' || path === '/search'
        ? null
        : 'english'

// Tab sáng khi đúng trang hoặc trang con của nó (tab trang chủ chỉ khớp đúng đường dẫn)
const tabActive = (tab: Tab, path: string) => {
  if (path === tab.to) return true
  const home = tab.to === '/' || tab.to === '/istqb' || tab.to === '/code'
  return [...(home ? [] : [tab.to]), ...(tab.also ?? [])].some((p) => path === p || path.startsWith(`${p}/`))
}

// Trang chi tiết: tiêu đề riêng và nút quay lại; trang làm bài ẩn thanh tab để tập trung.
// compact: header thu gọn của FocusLayout (PLAN UX 2.1) ngay từ khung đầu, không nháy thanh trên thường.
const DETAIL: { prefix: string; key: MsgKey; back: string; focus?: boolean; compact?: boolean }[] = [
  { prefix: '/session/check', key: 'title.sessionCheck', back: '/session', focus: true },
  { prefix: '/session', key: 'title.session', back: '/' },
  { prefix: '/progress/retry/', key: 'title.retry', back: '/progress/mistakes', focus: true },
  { prefix: '/progress/mistakes', key: 'title.mistakes', back: '/progress' },
  { prefix: '/progress/topic/', key: 'title.masteryTopic', back: '/progress' },
  { prefix: '/progress', key: 'title.progress', back: '/stats' },
  { prefix: '/istqb/exam', key: 'title.exam', back: '/istqb/practice', focus: true, compact: true },
  { prefix: '/istqb/result/', key: 'title.result', back: '/istqb/history' },
  { prefix: '/istqb/learn/', key: 'title.lesson', back: '/istqb/learn' },
  { prefix: '/code/learn/', key: 'title.lesson', back: '/code/learn' },
  { prefix: '/code/mock/run', key: 'tab.mock', back: '/code/mock', focus: true, compact: true },
  { prefix: '/code/practice/run', key: 'tab.drill', back: '/code/practice', focus: true, compact: true },
  { prefix: '/code/practice/result', key: 'title.result', back: '/code/practice' },
  { prefix: '/code/result/', key: 'title.result', back: '/code/history' },
]

// Áp giao diện sáng/tối, màu chế độ (luật :root[data-mode] trong styles.css) và ngôn ngữ lên tài liệu
function useThemeAndLang() {
  const theme = useApp((s) => s.theme)
  const mode = useApp((s) => s.mode)
  const lang = useApp((s) => s.lang)
  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: light)')
    const apply = () => {
      const resolved = theme === 'system' ? (media.matches ? 'light' : 'dark') : theme
      document.documentElement.dataset.theme = resolved
      // Cùng hiệu ứng với theme để đổi sáng/tối không giữ màu nhấn cũ; Tiếng Anh giữ màu xanh mặc định
      document.documentElement.dataset.mode = mode
      // Thanh trạng thái theo màu nền của giao diện vừa đặt (token --bg, một nguồn với styles.css)
      const bg = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim()
      if (bg) document.querySelector('meta[name="theme-color"]')?.setAttribute('content', bg)
    }
    apply()
    media.addEventListener('change', apply)
    return () => media.removeEventListener('change', apply)
  }, [theme, mode])
  useEffect(() => {
    document.documentElement.lang = lang
  }, [lang])
}

// Theo dõi online/offline, sync mỗi 5 phút và làm mới token khi app đang mở
function useBackgroundSync() {
  const phase = useApp((s) => s.phase)
  useEffect(() => {
    const on = () => useApp.getState().setOnline(true)
    const off = () => useApp.getState().setOnline(false)
    window.addEventListener('online', on)
    window.addEventListener('offline', off)
    return () => {
      window.removeEventListener('online', on)
      window.removeEventListener('offline', off)
    }
  }, [])
  useEffect(() => {
    if (phase !== 'ready') return
    const tick = () => {
      if (document.visibilityState !== 'visible' || !useApp.getState().online) return
      client.accessToken().catch(() => undefined)
      void useApp.getState().sync()
    }
    const timer = window.setInterval(tick, 5 * 60_000)
    const onVisible = () => document.visibilityState === 'visible' && tick()
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [phase])
}

// Bảng chọn chế độ học
function ModeSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const t = useT()
  const navigate = useNavigate()
  const mode = useApp((s) => s.mode)
  const setMode = useApp((s) => s.setMode)
  return (
    <Sheet open={open} onClose={onClose} title={t('mode.switch')}>
      <div className="space-y-2">
        {MODES.map((m) => {
          const Icon = MODE_ICON[m]
          const active = m === mode
          return (
            <button
              key={m}
              onClick={() => {
                setMode(m)
                onClose()
                navigate(MODE_HOME[m])
              }}
              className={cx(
                'flex w-full items-center gap-3 rounded-card border p-3 text-left active:bg-surface-2',
                active ? 'border-accent bg-accent/10' : 'border-line bg-surface',
              )}
              data-testid={`mode-${m}`}
            >
              <span
                className={cx(
                  'inline-flex size-10 shrink-0 items-center justify-center rounded-control',
                  active ? 'bg-accent text-accent-ink' : 'bg-surface-3 text-muted',
                )}
              >
                <Icon className="size-5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">{t(`mode.${m}`)}</span>
                <span className="block text-caption text-muted">{t(`mode.${m}.desc`)}</span>
              </span>
              {active && <Check className="size-5 shrink-0 text-accent" />}
            </button>
          )
        })}
      </div>
      {/* Ghi chú Java chỉ nói về Lập trình: đặt ngay dưới thẻ cuối (Lập trình), không phải lời chung */}
      <p className="mt-2 flex items-start gap-2 px-1 text-caption text-muted">
        <GraduationCap className="mt-px size-4 shrink-0" /> {t('mode.desktopOnly')}
      </p>
    </Sheet>
  )
}

// Khung app: thanh tiêu đề (chế độ + trang), nội dung và thanh tab dưới
function Shell({ children }: { children: ReactNode }) {
  const t = useT()
  const navigate = useNavigate()
  const location = useLocation()
  const path = location.pathname
  const mode = useApp((s) => s.mode)
  const setMode = useApp((s) => s.setMode)
  const [picker, setPicker] = useState(false)
  const mainRef = useRef<HTMLElement>(null)
  const [prefs] = usePrefs()
  const cache = useApp((s) => s.cache)
  const today = localDay(new Date())
  // "Để sau" của dải nhắc học: ẩn tới hết hôm nay, nhớ trong máy (không đồng bộ)
  const [snoozed, setSnoozed] = useState(() => kv.get(NUDGE_SNOOZE_KEY) === today)
  const [update, setUpdate] = useState<IosRelease | null>(null)
  // App iOS: kiểm tra bản mới mỗi lần mở; bản đã bấm "Để sau" thì không báo lại (một lần cho mỗi bản)
  useEffect(() => {
    if (!isNativeApp()) return
    void latestIosRelease().then((r) => {
      if (r && shouldShowUpdate(r.version, APP_VERSION, kv.get(UPDATE_SEEN_KEY))) setUpdate(r)
    })
  }, [])
  const dismissUpdate = () => {
    if (update) kv.set(UPDATE_SEEN_KEY, update.version)
    setUpdate(null)
  }
  const nudge = !snoozed && reminderDue(prefs.reminderTime, studyDays(cache).has(today), new Date())
  const snooze = () => {
    kv.set(NUDGE_SNOOZE_KEY, today)
    setSnoozed(true)
  }
  // "Học ngay": bước tiếp theo của Hôm nay (Tiếng Anh) hoặc trang Hôm nay của chế độ đang dùng
  const studyNow = () => {
    setSnoozed(true)
    navigate(mode === 'english' ? nextStep(cache, new Date()).route : MODE_HOME[mode])
  }

  // Cỡ chữ theo tài khoản: mọi kích thước rem trong app co giãn theo
  useEffect(() => {
    document.documentElement.style.fontSize = prefs.fontScale === 1 ? '' : `${prefs.fontScale * 100}%`
    // Cỡ chữ lớn hơn mặc định: styles.css cho nút xuống dòng thay vì tràn khỏi màn hẹp (PLAN UX 6.5)
    if (prefs.fontScale > 1) document.documentElement.dataset.fontLarge = ''
    else delete document.documentElement.dataset.fontLarge
  }, [prefs.fontScale])

  // Mở app ở trang chủ của chế độ đã chọn; đi tới trang của chế độ khác thì đổi chế độ
  const first = useRef(true)
  useEffect(() => {
    if (first.current) {
      first.current = false
      if (path === '/' && mode !== 'english') {
        navigate(MODE_HOME[mode], { replace: true })
        return
      }
    }
    const m = modeOfPath(path)
    if (m && m !== mode) setMode(m)
  }, [path, mode, navigate, setMode])

  // Trang mới bắt đầu từ đầu, mờ dần vào (PLAN UX 6.3: chỉ opacity, 150ms; tắt khi hệ thống giảm chuyển động)
  const shown = useRef(false)
  useEffect(() => {
    mainRef.current?.scrollTo({ top: 0 })
    if (shown.current) fadeInPage(mainRef.current)
    shown.current = true
  }, [path])

  const page = usePage()
  // ActionBar của trang gắn vào đây (portal); có thanh thì <main> bỏ đệm đáy lớn
  const bars = useActionSlot((x) => x.count)
  const slotRef = useCallback((el: HTMLDivElement | null) => useActionSlot.setState({ el }), [])
  // Header tập trung (FocusLayout gắn vào đây): lùi · tên bài · đồng hồ; ẩn đổi chế độ, đồng bộ, Cài đặt
  const focusCount = useFocusSlot((x) => x.count)
  const focusRef = useCallback((el: HTMLDivElement | null) => useFocusSlot.setState({ el }), [])
  const sync = useSyncStatus()
  const found = DETAIL.find((d) => path.startsWith(d.prefix))
  // Màn tự đặt tiêu đề (usePageTitle) được coi như trang chi tiết: có nút quay lại, có thể ẩn thanh tab
  const detail =
    found ??
    (page.title
      ? { prefix: path, key: 'appName' as MsgKey, back: page.back ?? MODE_HOME[mode], focus: page.focus }
      : undefined)
  const tabs = TABS[mode]
  const titleKey: MsgKey =
    found?.key ??
    tabs.find((x) => tabActive(x, path))?.key ??
    (path === '/settings' ? 'tab.settings' : path === '/search' ? 'search.title' : 'appName')
  const titleText = found ? t(found.key) : (page.title ?? t(titleKey))
  const ModeIcon = MODE_ICON[mode]
  const back = () => (window.history.length > 1 ? navigate(-1) : navigate(detail?.back ?? MODE_HOME[mode]))
  const compact = focusCount > 0 || !!found?.compact
  // Chip đổi chế độ chỉ ở trang đầu của chế độ; nút kính lúp ở cả 5 màn gốc của mỗi chế độ
  const modeHome = !detail && path === MODE_HOME[mode]
  const rootTab = !detail && tabs.some((x) => x.to === path)
  const showBack = !!detail || path === '/settings' || path === '/search'
  return (
    <div className="mx-auto flex h-full max-w-xl flex-col bg-bg">
      {compact ? (
        <header
          className="pt-safe sticky top-0 z-10 border-b border-line bg-layer"
          data-testid="focus-header"
          data-sync={sync.kind}
        >
          <div ref={focusRef} className="min-h-12" />
        </header>
      ) : (
        <header className="pt-safe sticky top-0 z-10 bg-layer" data-testid="app-header" data-sync={sync.kind}>
          {/* Một dòng: [Quay lại] [Tiêu đề] [chip chế độ ở trang đầu] … [Tìm kiếm] [đồng bộ] [Cài đặt] */}
          {/* Cỡ chữ lớn (PLAN UX 6.5): nút biểu tượng giữ 44px thay vì phóng theo rem, chip chế độ chỉ còn biểu tượng,
              để tiêu đề (Hôm nay, Ngữ pháp…) không bị cắt còn "Hôm …" */}
          <div className="flex h-14 items-center gap-1 border-b border-line px-1 in-data-font-large:gap-0.5 in-data-font-large:px-[2px] in-data-font-large:[&>.size-11]:size-[44px]">
            {showBack ? (
              <button
                onClick={back}
                aria-label={t('common.back')}
                className="inline-flex size-11 shrink-0 items-center justify-center rounded-control text-muted active:bg-surface-2"
              >
                <ChevronLeft className="size-6" />
              </button>
            ) : (
              <span className="w-2 shrink-0 in-data-font-large:w-1" />
            )}
            {/* Dưới 360px (và ở cỡ chữ lớn) chip chế độ chỉ còn biểu tượng để tiêu đề (tên tab) đủ chữ */}
            <h1 className="min-w-0 truncate text-body-lg font-semibold leading-6">{titleText}</h1>
            {modeHome && (
              <button
                onClick={() => setPicker(true)}
                className="group inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center px-0.5"
                aria-label={`${t('mode.switch')}: ${t(`mode.${mode}`)}`}
                aria-haspopup="dialog"
                data-testid="mode-switch"
              >
                <span className="inline-flex h-8 items-center gap-1 rounded-control border border-line px-2 text-footnote font-semibold text-accent group-active:bg-surface-2 in-data-font-large:gap-0.5 in-data-font-large:px-1.5">
                  <ModeIcon className="size-4 in-data-font-large:size-[16px]" />
                  <span className="max-[359px]:sr-only in-data-font-large:sr-only">{t(`mode.${mode}`)}</span>
                  <ChevronDown className="size-4 in-data-font-large:size-[16px]" />
                </span>
              </button>
            )}
            <span className="flex-1" />
            {rootTab && (
              <Link
                to="/search"
                aria-label={t('search.title')}
                data-testid="header-search"
                className="inline-flex size-11 shrink-0 items-center justify-center rounded-control text-muted active:bg-surface-2"
              >
                <SearchIcon className="size-5" />
              </Link>
            )}
            <SyncButton st={sync} />
            <Link
              to="/settings"
              aria-label={t('tab.settings')}
              className={cx(
                'inline-flex size-11 shrink-0 items-center justify-center rounded-control active:bg-surface-2',
                path === '/settings' ? 'text-accent' : 'text-muted',
              )}
            >
              <SettingsIcon className="size-5" />
            </Link>
          </div>
          <SyncBanner st={sync} />
        </header>
      )}
      <SessionBar />
      <main
        ref={mainRef}
        className={cx(
          'flex-1 overflow-y-auto overscroll-contain px-4 pt-3',
          bars > 0 ? 'pb-4' : detail?.focus ? 'pb-0' : 'pb-8',
        )}
      >
        <Suspense
          fallback={
            <div className="flex justify-center py-16">
              <Loader2 className="size-6 animate-spin text-muted" />
            </div>
          }
        >
          {update && !detail?.focus && (
            <Banner
              icon={<Sparkles className="size-4 text-accent" />}
              dismissLabel={t('banner.later')}
              onDismiss={dismissUpdate}
              testId="update-banner"
              primary={
                <a href={OPEN_SIDESTORE_URL} className={buttonClass('primary', 'sm')}>
                  {t('update.open')}
                </a>
              }
            >
              <div className="font-semibold">{t('update.title', { v: update.version })}</div>
              {update.notes.length > 0 && (
                <ul className="mt-1 list-disc space-y-0.5 pl-4 text-muted">
                  {update.notes.map((n, i) => (
                    <li key={i}>{n}</li>
                  ))}
                </ul>
              )}
              <div className="mt-1 text-caption text-muted">{t('update.how')}</div>
            </Banner>
          )}
          {nudge && !detail?.focus && (
            <Banner
              tone="warning"
              icon={<AlarmClock className="size-4 text-warning" />}
              dismissLabel={t('banner.later')}
              onDismiss={snooze}
              testId="study-nudge"
              primary={
                <Button variant="primary" size="sm" onClick={studyNow}>
                  {t('nudge.go')}
                </Button>
              }
            >
              {t('nudge.text', { time: prefs.reminderTime ?? '' })}
            </Banner>
          )}
          {children}
        </Suspense>
      </main>
      {/* Chỗ của ActionBar: sát thanh tab, không hở khe; ở chế độ tập trung thì sát đáy và thêm đệm vùng an toàn.
          Cột flex để thanh có order-first (dock trình phát) luôn nằm trên thanh hành động của chặng. */}
      <div
        ref={slotRef}
        className={cx('flex flex-col', bars > 0 && 'bg-layer', bars > 0 && detail?.focus && 'pb-safe')}
      />
      {!detail?.focus && (
        <nav className="pb-safe border-t border-line bg-layer" aria-label="Main">
          <div className="grid grid-cols-5">
            {tabs.map((tab) => {
              const active = tabActive(tab, path)
              return (
                <Link
                  key={tab.to}
                  to={tab.to}
                  aria-current={active ? 'page' : undefined}
                  className={cx(
                    'flex h-[58px] flex-col items-center justify-center gap-0.5 text-tab',
                    active ? 'font-semibold text-accent' : 'text-muted',
                  )}
                >
                  <span
                    className={cx(
                      'inline-flex h-7 w-14 max-w-full items-center justify-center rounded-full transition-colors',
                      active && 'bg-accent/15',
                    )}
                  >
                    {tab.icon}
                  </span>
                  {/* Đệm 3px cố định (không theo cỡ chữ) để nhãn dài nhất ("Thuật ngữ", "Luyện tập") đủ chữ ở "Rất lớn" */}
                  <span className="max-w-full truncate px-[3px]">{t(tab.key)}</span>
                </Link>
              )
            })}
          </div>
        </nav>
      )}
      <ModeSheet open={picker} onClose={() => setPicker(false)} />
    </div>
  )
}

// Chọn màn hình theo pha đăng nhập
function Gate() {
  const phase = useApp((s) => s.phase)
  if (phase === 'boot')
    return (
      <div className="flex h-full items-center justify-center">
        <Loader2 className="size-6 animate-spin text-muted" />
      </div>
    )
  if (phase === 'setup') return <Setup />
  if (phase === 'signedOut') return <Login />
  return (
    <Shell>
      <Routes>
        <Route path="/" element={<Today />} />
        <Route path="/session" element={<Session />} />
        <Route path="/session/check" element={<SessionCheck />} />
        <Route path="/progress" element={<Progress />} />
        <Route path="/progress/topic/:id" element={<ProgressTopic />} />
        <Route path="/progress/mistakes" element={<ProgressMistakes />} />
        <Route path="/progress/retry/:id" element={<ProgressRetry />} />
        <Route path="/learn" element={<LearnHub />} />
        {Object.entries(EN_MODULES).map(([k, C]) => (
          <Route key={k} path={`/${k}/*`} element={<C />} />
        ))}
        <Route path="/review" element={<Review />} />
        <Route path="/stats" element={<Stats />} />
        {/* Trang đã gộp: đường cũ vẫn mở đúng trang mới (PLAN UX 3.6) */}
        {Object.entries(PHONE_REDIRECTS).map(([from, to]) => (
          <Route key={from} path={from} element={<Navigate to={to} replace />} />
        ))}
        <Route path="/tutor" element={<Tutor />} />
        <Route path="/search" element={<Search />} />
        <Route path="/settings" element={<Settings />} />
        <Route path="/istqb" element={<IstqbHome />} />
        <Route path="/istqb/practice" element={<IstqbPractice />} />
        <Route path="/istqb/exam" element={<IstqbExam />} />
        <Route path="/istqb/result/:id" element={<IstqbResult />} />
        <Route path="/istqb/learn" element={<IstqbLearn />} />
        <Route path="/istqb/learn/:lo" element={<IstqbLesson />} />
        <Route path="/istqb/glossary" element={<IstqbGlossary />} />
        <Route path="/istqb/history" element={<IstqbHistory />} />
        <Route path="/istqb/dashboard" element={<IstqbDashboard />} />
        <Route path="/istqb/reports/*" element={<IstqbReports />} />
        <Route path="/istqb/tutor" element={<IstqbTutor />} />
        <Route path="/istqb/bank" element={<IstqbBank />} />
        <Route path="/code" element={<CodeHome />} />
        <Route path="/code/learn" element={<CodeLearn />} />
        <Route path="/code/learn/:area" element={<CodeLesson />} />
        <Route path="/code/practice" element={<CodePractice />} />
        <Route path="/code/practice/run" element={<CodePractice />} />
        <Route path="/code/practice/result" element={<CodePractice />} />
        <Route path="/code/mock" element={<CodeMock />} />
        <Route path="/code/mock/run" element={<CodeMock />} />
        <Route path="/code/result/:key" element={<CodeResult />} />
        <Route path="/code/history" element={<CodeHistory />} />
        <Route path="/code/course/*" element={<CodeCourse />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Shell>
  )
}

// Gốc ứng dụng
export function App() {
  useThemeAndLang()
  useBackgroundSync()
  useEffect(() => {
    void useApp.getState().boot()
  }, [])
  return (
    <HashRouter>
      <CoachHabitTracker />
      <Gate />
    </HashRouter>
  )
}

// Khung app: sidebar từ manifest module, thanh trên (tìm kiếm, streak, XP), toast, chúc mừng, phím tắt
import { AnimatePresence, motion } from 'framer-motion'
import { Check, ChevronsUpDown, Flame, Heart, Keyboard, Menu, PanelLeftClose, Search, Settings } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from 'react'
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom'
import { MODULES_RENDERER } from '@modules/registry.renderer'
import type { ModuleNavItem } from '@modules/types.renderer'
import type { AppMode } from '@shared/types'
import { useL, useTx } from '../../i18n'
import { isGuardedShortcut, requestFocusExit } from '../../lib/focusExit'
import { usePrefersReducedMotion } from '../../lib/motion'
import { useApp } from '../../lib/store'
import { DEFAULT_MODE, MODES, modeEntry, shortcutsFor } from '../../lib/modes'
import { activeNavPath } from '../../lib/navSections'
import { Button, cx, IconButton, Kbd, Modal, useEscapeLayer } from '../ui'
import { BrandMark } from './BrandMark'
import { SyncIndicator } from './SyncIndicator'
import { TopBarIndicator } from './TopBarIndicator'
import { CommandPalette } from './CommandPalette'
import { RewardCelebration } from './RewardCelebration'
import { SessionBar } from './SessionBar'
import { Toaster } from './Toaster'
import { UpdateBanner } from './Updates'

const GROUP_LABEL = {
  home: { en: '', vi: '' },
  learn: { en: 'Learn', vi: 'Học' },
  practice: { en: 'Practice', vi: 'Luyện' },
  skills: { en: 'Skills', vi: 'Kỹ năng' },
  play: { en: 'Play & practice', vi: 'Luyện tập' },
  progress: { en: 'Progress', vi: 'Tiến độ' },
}

// Chế độ học hiện tại (mỗi chế độ do một module mang tới, có sidebar, trang chủ, giao diện riêng)
export function useAppMode(): AppMode {
  return useApp((s) => modeEntry(s.settings?.appMode).id)
}

// Trang chủ của một chế độ
export function modeHomePath(mode: AppMode): string {
  return modeEntry(mode).path
}

// Chế độ của một trang (chuyển sang lib/modes để bảng Ctrl+K dùng chung)
export { modeOfPath } from '../../lib/modes'

// Danh sách mục điều hướng của chế độ hiện tại
function useNav(): ModuleNavItem[] {
  const mode = useAppMode()
  return useMemo(
    () =>
      MODULES_RENDERER.flatMap((m) => m.nav ?? [])
        .filter((n) => (n.mode ?? DEFAULT_MODE) === mode)
        .sort((a, b) => a.order - b.order),
    [mode],
  )
}

// Thương hiệu kiêm nút đổi chế độ: hiện chế độ hiện tại, bấm mở menu các chế độ
function ModeSwitcher({ compact = true }: { compact?: boolean }) {
  const tx = useTx()
  const L = useL()
  const mode = useAppMode()
  const updateSettings = useApp((s) => s.updateSettings)
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const current = modeEntry(mode).look
  // Esc đóng menu và trả focus về nút chế độ (không rơi về đầu trang)
  useEscapeLayer(open, () => {
    setOpen(false)
    trigger.current?.focus()
  })
  // Đóng menu khi bấm ra ngoài
  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false)
    }
    window.addEventListener('mousedown', onDown)
    // Chuyển focus bàn phím vào menu ở chế độ hiện tại
    box.current?.querySelector<HTMLButtonElement>('[aria-checked="true"]')?.focus()
    return () => window.removeEventListener('mousedown', onDown)
  }, [open])
  const choose = (m: AppMode) => {
    setOpen(false)
    if (m !== mode) void updateSettings({ appMode: m })
    navigate(modeHomePath(m))
  }
  // Phím mũi tên di chuyển trong menu chế độ
  const onMenuKey = (e: ReactKeyboardEvent) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return
    e.preventDefault()
    const items = [...(box.current?.querySelectorAll<HTMLButtonElement>('[role="menuitemradio"]') ?? [])]
    const i = items.indexOf(document.activeElement as HTMLButtonElement)
    items[(i + (e.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length]?.focus()
  }
  return (
    <div ref={box} className="relative mb-3">
      <button
        ref={trigger}
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={L(`Mode: ${current.name.en}. Switch mode`, `Chế độ: ${current.name.vi}. Đổi chế độ`)}
        title={L('Switch mode', 'Đổi chế độ')}
        data-testid="mode-switcher"
        data-mode={mode}
        className={cx(
          'flex w-full items-center gap-2.5 rounded-control px-2 py-1.5 text-left transition-colors hover:bg-surface-2',
          compact && 'max-[900px]:justify-center max-[900px]:px-0',
          open && 'bg-surface-2',
        )}
      >
        <BrandMark className="size-8 shrink-0" mode={mode} />
        <span className={cx('min-w-0 flex-1', compact && 'max-[900px]:hidden')}>
          {/* B&T cố định (luôn Segoe UI); từ chế độ dùng font heading của chế độ */}
          <span className="block truncate text-body-lg leading-tight font-semibold">
            <span className="font-[Segoe_UI_Variable_Display,Segoe_UI,sans-serif]">B&amp;T</span>{' '}
            <span className="font-display text-accent">{current.word}</span>
          </span>
          <span className="block truncate text-caption text-faint">{tx(current.tag)}</span>
        </span>
        <ChevronsUpDown className={cx('size-4 shrink-0 text-faint', compact && 'max-[900px]:hidden')} />
      </button>
      {open && (
        <div
          role="menu"
          aria-label={L('Mode', 'Chế độ học')}
          onKeyDown={onMenuKey}
          className="absolute top-full left-0 z-50 mt-1 w-72 rounded-card border border-line bg-surface p-1.5 shadow-[var(--shadow-flyout)]"
        >
          <div className="px-2.5 pt-1 pb-1.5 text-caption font-semibold text-faint">
            {L('Learning mode', 'Chế độ học')}
          </div>
          {MODES.map((m) => {
            const on = m.id === mode
            const ModeIcon = m.look.icon
            return (
              <button
                key={m.id}
                type="button"
                role="menuitemradio"
                aria-checked={on}
                onClick={() => choose(m.id)}
                data-testid={`mode-${m.id}`}
                className={cx(
                  'focus-ring-inset flex w-full items-center gap-3 rounded-control px-2.5 py-2 text-left transition-colors hover:bg-surface-2 focus-visible:bg-surface-2',
                  on && 'bg-surface-2',
                )}
              >
                <BrandMark className="size-9 shrink-0" mode={m.id} />
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-1.5 text-body font-semibold">
                    <ModeIcon className="size-3.5" style={{ color: `var(--mode-${m.id})` }} />
                    {tx(m.look.name)}
                  </span>
                  {/* Mô tả xuống dòng thay vì bị cắt (bản tiếng Anh dài hơn khung 288px, PLAN UX 6.5) */}
                  <span className="block text-caption text-muted">{tx(m.look.desc)}</span>
                </span>
                {on && <Check className="size-4 shrink-0 text-accent" />}
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}

// Cột trang (PLAN 4.3): rộng tối đa max-w-6xl, lề 24px ở cửa sổ 1024, 32px từ 1280; dưới 900px còn 16px.
// Thanh trên dùng cùng cột để ô tìm kiếm thẳng mép tiêu đề trang.
const PAGE_COLUMN = 'mx-auto w-full max-w-6xl px-6 min-[1280px]:px-8 max-[900px]:px-4'

// Sidebar điều hướng (PLAN 3.2): hàng cao 32px, nhóm sát nhau để thanh bên Tiếng Anh vừa 1024×680 không cuộn;
// mục sáng theo tiền tố dài nhất (trang con sáng mục cha) và luôn được cuộn vào tầm nhìn.
// Dưới 900px thanh bên thành dải icon; nút ☰ ở đầu mở lại đủ nhãn dạng lớp phủ.
function Sidebar() {
  const tx = useTx()
  const L = useL()
  const nav = useNav()
  const mode = useAppMode()
  const dueCards = useApp((s) => s.dueCards)
  const { pathname } = useLocation()
  const navRef = useRef<HTMLElement>(null)
  const [expanded, setExpanded] = useState(false)
  const active = activeNavPath(nav, pathname)
  const groups = (['home', 'learn', 'practice', 'skills', 'play', 'progress'] as const).map((g) => ({
    g,
    items: nav.filter((n) => n.group === g),
  }))
  // Đổi trang thì đóng lớp phủ của dải icon
  useEffect(() => setExpanded(false), [pathname])
  useEscapeLayer(expanded, () => setExpanded(false))
  // Mục đang sáng luôn nằm trong tầm nhìn của thanh bên (khi thanh bên còn phải cuộn: cửa sổ thấp, dải icon)
  // Tự cuộn thay vì scrollIntoView: scrollIntoView dời điểm bắt đầu Tab của Chromium vào mục đó, nên Tab đầu tiên
  // sau khi mở app bỏ qua "Bỏ qua tới nội dung" (PLAN UX 6.2)
  useEffect(() => {
    const box = navRef.current
    const item = box?.querySelector<HTMLElement>('[aria-current="page"]')
    if (!box || !item) return
    const b = box.getBoundingClientRect()
    const r = item.getBoundingClientRect()
    if (r.top < b.top) box.scrollTop -= b.top - r.top
    else if (r.bottom > b.bottom) box.scrollTop += r.bottom - b.bottom
  }, [active, expanded])
  // Class của một mục điều hướng; dải icon (dưới 900px, chưa mở) chỉ hiện icon
  const linkCls = (isActive: boolean) =>
    cx(
      // Windows 11 NavigationView: nền nhẹ cho mục chọn và vạch nhấn ngắn bên trái
      'group focus-ring-inset relative flex h-8 items-center gap-3 rounded-control px-3 text-body text-text transition-colors',
      !expanded && 'max-[900px]:justify-center max-[900px]:px-0',
      isActive
        ? 'bg-surface-2 font-semibold before:absolute before:top-1/2 before:left-0 before:h-4 before:w-[3px] before:-translate-y-1/2 before:rounded-full before:bg-accent'
        : 'hover:bg-surface-2',
    )
  const labelCls = cx('flex-1 truncate', !expanded && 'max-[900px]:sr-only')
  return (
    <>
      {expanded && (
        // Lớp mờ sau thanh bên mở rộng (chỉ dưới 900px): bấm ra ngoài để đóng
        <div className="fixed inset-0 z-30 bg-black/30 min-[901px]:hidden" onClick={() => setExpanded(false)} />
      )}
      {/* Giữ chỗ của dải icon khi thanh bên mở thành lớp phủ, để nội dung không nhảy */}
      <div className={cx('hidden w-16 shrink-0', expanded && 'max-[900px]:block')} />
      <aside
        className={cx(
          'flex w-60 shrink-0 flex-col px-3 py-4',
          expanded
            ? 'max-[900px]:fixed max-[900px]:w-64 max-[900px]:inset-y-0 max-[900px]:left-0 max-[900px]:z-40 max-[900px]:border-r max-[900px]:border-line max-[900px]:bg-layer max-[900px]:shadow-[var(--shadow-flyout)]'
            : 'max-[900px]:w-16 max-[900px]:px-2',
        )}
        data-testid="sidebar"
        data-expanded={expanded || undefined}
      >
        {/* Mở rộng: nút thu gọn nằm cùng hàng với nút đổi chế độ để danh sách không phải cuộn */}
        <div className={cx(expanded && 'max-[900px]:flex max-[900px]:items-start max-[900px]:gap-1')}>
          <div className="min-w-0 flex-1">
            <ModeSwitcher compact={!expanded} />
          </div>
          {/* Nút ☰ chỉ có dưới 900px: mở dải icon thành thanh bên đủ nhãn (lớp phủ), bấm lần nữa để thu gọn */}
          <div className={cx('hidden max-[900px]:flex', expanded ? 'mt-1' : 'mb-2 justify-center')}>
            <IconButton
              type="button"
              onClick={() => setExpanded((e) => !e)}
              aria-expanded={expanded}
              label={
                expanded ? L('Collapse navigation', 'Thu gọn thanh bên') : L('Expand navigation', 'Mở rộng thanh bên')
              }
              className="focus-ring-inset"
              data-testid="sidebar-expand"
            >
              {expanded ? <PanelLeftClose className="size-[18px]" /> : <Menu className="size-[18px]" />}
            </IconButton>
          </div>
        </div>
        <nav
          ref={navRef}
          // Dải icon hẹp: thanh cuộn ẩn (chiếm chỗ của icon); mục đang sáng vẫn tự cuộn vào tầm nhìn
          className={cx('flex-1 space-y-3 overflow-y-auto', !expanded && 'max-[900px]:[scrollbar-width:none]')}
          aria-label="Main"
        >
          {groups.map(({ g, items }) => {
            if (!items.length) return null
            // Nhóm chỉ có một mục trùng tên nhóm (Tiếng Anh: "Tiến độ") thì bỏ tiêu đề nhóm
            const heading = GROUP_LABEL[g].en && !(items.length === 1 && items[0]!.label.en === GROUP_LABEL[g].en)
            return (
              <div
                key={g}
                className={cx(
                  !heading &&
                    g !== 'home' &&
                    !expanded &&
                    'max-[900px]:border-t max-[900px]:border-line max-[900px]:pt-3',
                )}
              >
                {heading ? (
                  <div
                    className={cx(
                      'mb-0.5 px-3 text-caption font-semibold text-faint',
                      // Dải icon: nhãn nhóm thành vạch mảnh để vẫn thấy ranh giới nhóm
                      !expanded &&
                        'max-[900px]:mx-2 max-[900px]:mb-2 max-[900px]:h-px max-[900px]:overflow-hidden max-[900px]:bg-line max-[900px]:px-0 max-[900px]:text-transparent',
                    )}
                  >
                    {tx(GROUP_LABEL[g])}
                  </div>
                ) : null}
                <div className="space-y-0.5">
                  {items.map((n) => {
                    const on = n.path === active
                    return (
                      <Link
                        key={n.path}
                        to={n.path}
                        aria-current={on ? 'page' : undefined}
                        className={linkCls(on)}
                        title={tx(n.label)}
                      >
                        <n.icon className="size-[18px] shrink-0" />
                        <span className={labelCls}>{tx(n.label)}</span>
                        {n.badge === 'dueCards' && dueCards > 0 && (
                          <span
                            className={cx(
                              'rounded-full bg-accent px-1.5 text-caption font-bold text-accent-ink',
                              !expanded && 'max-[900px]:absolute max-[900px]:top-0 max-[900px]:right-0',
                            )}
                          >
                            {dueCards > 99 ? '99+' : dueCards}
                          </span>
                        )}
                      </Link>
                    )
                  })}
                </div>
              </div>
            )
          })}
        </nav>
        <div className="mt-3 space-y-0.5 border-t border-line pt-3">
          {/* Yêu thích chỉ ở chế độ có nội dung lưu được (PLAN 3.3); ISTQB và Lập trình chưa có */}
          {modeEntry(mode).shell.favorites && (
            <NavLink to="/library" className={({ isActive }) => linkCls(isActive)} title={L('Favorites', 'Yêu thích')}>
              <Heart className="size-[18px] shrink-0" />
              <span className={labelCls}>{L('Favorites', 'Yêu thích')}</span>
            </NavLink>
          )}
          <NavLink to="/settings" className={({ isActive }) => linkCls(isActive)} title={L('Settings', 'Cài đặt')}>
            <Settings className="size-[18px] shrink-0" />
            <span className={labelCls}>{L('Settings', 'Cài đặt')}</span>
          </NavLink>
        </div>
      </aside>
    </>
  )
}

// Thanh trên: tìm kiếm, streak, XP
function TopBar({ onSearch, onShortcuts }: { onSearch: () => void; onShortcuts: () => void }) {
  const L = useL()
  const tx = useTx()
  const game = useApp((s) => s.game)
  const navigate = useNavigate()
  const mode = useAppMode()
  const ModeLevel = modeEntry(mode).TopBar
  return (
    // Thanh trên thẳng lề với cột nội dung (d-shell-ds-16): cùng max-w-6xl và lề trang, cùng viền trái 1px và
    // khe thanh cuộn như vùng cuộn chính
    <header className="h-14 shrink-0 overflow-y-hidden border-l border-transparent [scrollbar-gutter:stable]">
      <div className={cx(PAGE_COLUMN, 'flex h-full items-center gap-4 max-[900px]:gap-2')}>
        <button
          onClick={onSearch}
          aria-label={L('Search', 'Tìm kiếm')}
          className="flex h-10 w-full max-w-md min-w-10 items-center gap-2 rounded-control border border-line bg-surface-2 px-3 text-body text-faint transition hover:border-line-strong"
        >
          <Search className="size-4 shrink-0" />
          <span className="min-w-0 flex-1 truncate text-left">{tx(modeEntry(mode).shell.search)}</span>
          <span className="max-[700px]:hidden">
            <Kbd>Ctrl K</Kbd>
          </span>
        </button>
        <div className="flex-1" />
        {/* Thanh trên chỉ giữ (PLAN UX 3.4): trạng thái đồng bộ (khi đã đăng nhập), phím tắt và một chỉ báo nhỏ của
            chế độ (Tiếng Anh chuỗi ngày, ISTQB mức sẵn sàng, Lập trình tiến độ khóa). Cấp, XP và mục tiêu ngày đã ở
            Hôm nay nên không lặp lại ở đây. */}
        <SyncIndicator />
        <IconButton label={L('Keyboard shortcuts (F1)', 'Phím tắt (F1)')} onClick={onShortcuts}>
          <Keyboard className="size-5" />
        </IconButton>
        {ModeLevel ? (
          <ModeLevel />
        ) : (
          game && (
            <TopBarIndicator
              icon={<Flame className={cx(game.streak.activeToday && 'fill-warning/30')} />}
              iconClass={game.streak.activeToday ? 'bg-warning/15 text-warning' : 'bg-surface-2 text-faint'}
              label={L('Streak', 'Chuỗi ngày')}
              value={L(
                `${game.streak.current} ${game.streak.current === 1 ? 'day' : 'days'}`,
                `${game.streak.current} ngày`,
              )}
              title={
                game.streak.activeToday
                  ? L(
                      `${game.streak.current}-day streak · studied today`,
                      `Chuỗi ${game.streak.current} ngày · hôm nay đã học`,
                    )
                  : L(
                      `${game.streak.current}-day streak · study today to keep it`,
                      `Chuỗi ${game.streak.current} ngày · học hôm nay để giữ chuỗi`,
                    )
              }
              onClick={mode === DEFAULT_MODE ? () => navigate('/game') : undefined}
              testId="topbar-streak"
            />
          )
        )}
      </div>
    </header>
  )
}

/**
 * Bố cục của Shell:
 * - `app`: thanh bên, thanh trên, cột trang;
 * - `bare`: chỉ nội dung (onboarding);
 * - `focus`: chế độ tập trung (PLAN 2.1) – không thanh bên, thanh trên, ô tìm, chuỗi ngày; trang tự dựng khung bằng
 *   `FocusLayout`. Phím tắt toàn cục không rời trang ngay mà đi qua hộp thoại Thoát của trang.
 */
export type ShellLayout = 'app' | 'bare' | 'focus'

// Khung app gồm sidebar, thanh trên, nội dung và phím tắt
export function Shell({ children, layout = 'app' }: { children: ReactNode; layout?: ShellLayout }) {
  const L = useL()
  const bare = layout !== 'app'
  const motionOff = usePrefersReducedMotion()
  const navigate = useNavigate()
  const nav = useNav()
  const mode = useAppMode()
  // Ctrl+R mở trang ôn của chế độ; chế độ không có trang ôn thì phím không làm gì (không kéo sang Tiếng Anh)
  const reviewPath = modeEntry(mode).shell.review?.path
  const [paletteOpen, setPaletteOpen] = useState(false)
  const [shortcutsOpen, setShortcutsOpen] = useState(false)

  useEffect(() => {
    // Phím tắt toàn cục
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement
      const typing = target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable
      // Chế độ tập trung: Ctrl+K, Ctrl+,, Ctrl+R, Ctrl+1–9 hỏi qua hộp thoại Thoát rồi mới đi (F1 vẫn mở bảng phím tắt)
      if (layout === 'focus' && isGuardedShortcut(e)) {
        e.preventDefault()
        if (e.repeat) return
        const k = e.key.toLowerCase()
        const item = /^[1-9]$/.test(k) ? nav[Number(k) - 1] : undefined
        if (k === 'r' && !reviewPath) return
        requestFocusExit(
          k === 'k'
            ? {
                then: () => {
                  setShortcutsOpen(false)
                  setPaletteOpen(true)
                },
              }
            : k === ','
              ? { to: '/settings' }
              : k === 'r'
                ? { to: reviewPath }
                : { to: item?.path },
        )
        return
      }
      // Bảng lệnh và bảng phím tắt thay thế nhau, không chồng
      if (e.ctrlKey && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setShortcutsOpen(false)
        setPaletteOpen(true)
      } else if (e.key === 'F1') {
        e.preventDefault()
        setPaletteOpen(false)
        setShortcutsOpen(true)
      } else if (e.ctrlKey && e.key === ',') {
        e.preventDefault()
        navigate('/settings')
      } else if (e.ctrlKey && e.key.toLowerCase() === 'r' && !typing) {
        e.preventDefault()
        if (reviewPath) navigate(reviewPath)
      } else if (e.ctrlKey && /^[1-9]$/.test(e.key) && !bare) {
        const item = nav[Number(e.key) - 1]
        if (item) {
          e.preventDefault()
          navigate(item.path)
        }
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [navigate, nav, bare, layout, reviewPath])

  return (
    <div className="flex h-full" data-shell-layout={layout}>
      {/* Điểm dừng Tab đầu tiên (PLAN UX 6.2): nhảy qua thanh bên và thanh trên vào nội dung trang, chỉ hiện khi có
          focus; nút phụ (không phải nút chính của trang) */}
      {!bare && (
        <Button
          className="fixed top-2 left-2 z-50 -translate-y-20 shadow-card focus-visible:translate-y-0"
          onClick={() => document.getElementById('main-scroll')?.focus()}
          data-testid="skip-to-content"
        >
          {L('Skip to content', 'Bỏ qua tới nội dung')}
        </Button>
      )}
      {!bare && <Sidebar />}
      <div className="flex min-w-0 flex-1 flex-col">
        {!bare && <TopBar onSearch={() => setPaletteOpen(true)} onShortcuts={() => setShortcutsOpen(true)} />}
        {!bare && <UpdateBanner />}
        {layout === 'app' && <SessionBar />}
        {/* Nội dung nằm trên lớp phía trên nền Mica, như Settings của Windows 11 */}
        <main
          className={cx(
            'flex-1 overflow-y-auto outline-none',
            !bare && 'rounded-tl-card border-t border-l border-line bg-layer',
          )}
          id="main-scroll"
          // Đích của "Bỏ qua tới nội dung": nhận focus bằng code, Tab tiếp theo vào điều khiển đầu tiên của trang
          tabIndex={-1}
        >
          <AnimatePresence mode="wait">
            <motion.div
              key={layout}
              // Giảm chuyển động: không chuyển trang – trang mới hiện thẳng, không qua một khung hình mờ (PLAN UX 6.3)
              initial={motionOff ? false : { opacity: 0 }}
              animate={{ opacity: 1 }}
              className={bare ? 'h-full' : cx(PAGE_COLUMN, 'py-8 max-[900px]:py-5')}
            >
              {children}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>
      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        onShortcuts={() => {
          setPaletteOpen(false)
          setShortcutsOpen(true)
        }}
      />
      <Modal open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} title={L('Keyboard shortcuts', 'Phím tắt')}>
        <ul className="space-y-2">
          {shortcutsFor(mode, nav.length).map((s) => (
            <li key={s.en} className="flex items-center justify-between gap-4 text-body">
              <span className="text-muted">{L(s.en, s.vi)}</span>
              <span className="flex gap-1">
                {s.keys.map((k) => (
                  <Kbd key={k}>{k}</Kbd>
                ))}
              </span>
            </li>
          ))}
        </ul>
      </Modal>
      <Toaster />
      <RewardCelebration />
    </div>
  )
}

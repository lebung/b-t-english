// Bảng Ctrl+K: tìm theo chế độ (PLAN 3.3). Kết quả của chế độ đang dùng trước, phần còn lại thành nhóm "Chế độ khác"
// có nhãn chế độ; ô còn trống thì hiện "Mở gần đây" và lệnh nhanh
import { AnimatePresence, motion } from 'framer-motion'
import {
  ArrowLeftRight,
  BookA,
  BookOpen,
  Code2,
  CornerDownLeft,
  FileQuestion,
  FileText,
  Film,
  GraduationCap,
  Headphones,
  Home,
  Keyboard,
  LayoutGrid,
  Mic,
  PenLine,
  Repeat,
  Search,
  Settings,
  Shield,
  Spline,
  Trophy,
  type LucideIcon,
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import type { AppMode, SearchResult } from '@shared/types'
import { useL, useTx } from '../../i18n'
import { api } from '../../lib/api'
import { announceModeSwitch } from '../../lib/modeSwitch'
import { MODES, modeEntry, modeName } from '../../lib/modes'
import { pushRecent, readRecent } from '../../lib/paletteRecent'
import { resultMode, resultSource, SOURCE_LABEL, splitByMode, type ResultSource } from '../../lib/paletteResults'
import { useApp } from '../../lib/store'
import { Badge, cx, Kbd, useEscapeLayer } from '../ui'

const ICONS: Record<ResultSource, LucideIcon> = {
  page: LayoutGrid,
  reading: BookOpen,
  listening: Headphones,
  story: Film,
  grammar: Shield,
  vocab: Spline,
  dictionary: FileText,
  'writing-prompt': PenLine,
  'speaking-prompt': Mic,
  'istqb-lo': GraduationCap,
  'istqb-term': BookA,
  'istqb-q': FileQuestion,
  'code-ex': Code2,
  'code-ocp': Trophy,
}

// Một dòng chọn được của bảng
interface Item {
  key: string
  icon: LucideIcon
  title: string
  sub?: string
  /** Chế độ khác: hiện nhãn chế độ bên phải */
  modeLabel?: string
  testId?: string
  run: () => void
}

interface Group {
  id: string
  label?: string
  items: Item[]
}

// Bảng lệnh Ctrl+K
export function CommandPalette({
  open,
  onClose,
  onShortcuts,
}: {
  open: boolean
  onClose: () => void
  /** Lệnh nhanh "Phím tắt": đóng bảng và mở bảng phím tắt */
  onShortcuts: () => void
}) {
  const L = useL()
  const tx = useTx()
  const navigate = useNavigate()
  const mode = useApp((s) => modeEntry(s.settings?.appMode).id)
  const updateSettings = useApp((s) => s.updateSettings)
  const [q, setQ] = useState('')
  const [results, setResults] = useState<SearchResult[]>([])
  const [searched, setSearched] = useState(false)
  const [recent, setRecent] = useState<SearchResult[]>([])
  const [active, setActive] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)
  const listRef = useRef<HTMLUListElement>(null)
  // Enter gõ khi kết quả của chữ vừa gõ chưa về (debounce + IPC): nhớ lại, mở dòng đầu khi kết quả về
  const enterPending = useRef(false)
  const [resultsFor, setResultsFor] = useState('')
  const entry = modeEntry(mode)

  // Mở bảng thì xóa ô tìm, đọc "Mở gần đây" và focus vào input
  useEffect(() => {
    if (open) {
      setQ('')
      setResults([])
      setSearched(false)
      setRecent(readRecent())
      setActive(0)
      enterPending.current = false
      setTimeout(() => inputRef.current?.focus(), 30)
    }
  }, [open])

  // Esc đóng bảng ngay cả khi input chưa focus (và chỉ bảng khi nó nằm trên dialog)
  useEscapeLayer(open, onClose)

  // Tìm khi gõ, có debounce
  useEffect(() => {
    if (!q.trim()) {
      setResults([])
      setSearched(false)
      return
    }
    let alive = true
    const t = setTimeout(() => {
      api('search:query', { q })
        .then((r) => {
          if (alive) {
            setResults(r)
            setResultsFor(q)
            setSearched(true)
            setActive(0)
          }
        })
        .catch(() => undefined)
    }, 120)
    return () => {
      alive = false
      clearTimeout(t)
    }
  }, [q])

  // Mở một trang: trang của chế độ khác thì đổi chế độ trước rồi báo (trang "/" mới mở đúng Hôm nay của chế độ đó)
  const openRoute = (route: string, target: AppMode | null) => {
    onClose()
    if (target && target !== mode) {
      void updateSettings({ appMode: target })
      announceModeSwitch(target)
    }
    navigate(route)
  }

  // Dòng của một kết quả tìm kiếm
  const resultItem = (r: SearchResult, other?: AppMode): Item => {
    const src = resultSource(r)
    const page = src === 'page'
    const label = tx(SOURCE_LABEL[src])
    return {
      key: `${r.kind}:${r.id}`,
      icon: ICONS[src],
      // Trang: tên theo ngôn ngữ giao diện (title tiếng Anh, subtitle tiếng Việt)
      title: page ? L(r.title, r.subtitle) : r.title,
      sub: page ? label : r.subtitle ? `${label} · ${r.subtitle}` : label,
      modeLabel: other ? tx(modeName(other)) : undefined,
      run: () => {
        setRecent(pushRecent(r))
        openRoute(r.route, resultMode(r))
      },
    }
  }

  const groups: Group[] = useMemo(() => {
    if (!q.trim()) {
      // Ô trống: Mở gần đây, rồi lệnh nhanh của chế độ
      const recentItems = recent.map((r) => {
        const m = resultMode(r)
        return resultItem(r, m && m !== mode ? m : undefined)
      })
      const quick: Item[] = [
        ...(entry.shell.review
          ? [
              {
                key: 'cmd:review',
                icon: Repeat,
                title: tx(entry.shell.review.label),
                sub: 'Ctrl+R',
                run: () => openRoute(entry.shell.review!.path, mode),
              },
            ]
          : []),
        {
          key: 'cmd:home',
          icon: Home,
          title: L(`Today · ${modeName(mode).en}`, `Hôm nay · ${modeName(mode).vi}`),
          sub: 'Ctrl+1',
          run: () => openRoute(entry.path, mode),
        },
        ...MODES.filter((m) => m.id !== mode).map((m) => ({
          key: `cmd:mode:${m.id}`,
          icon: ArrowLeftRight,
          title: L(`Switch to ${modeName(m.id).en}`, `Chuyển sang ${modeName(m.id).vi}`),
          sub: tx(m.look.desc),
          testId: `palette-mode-${m.id}`,
          run: () => openRoute(m.path, m.id),
        })),
        {
          key: 'cmd:settings',
          icon: Settings,
          title: L('Settings', 'Cài đặt'),
          sub: 'Ctrl+,',
          run: () => openRoute('/settings', null),
        },
        {
          key: 'cmd:shortcuts',
          icon: Keyboard,
          title: L('Keyboard shortcuts', 'Phím tắt'),
          sub: 'F1',
          run: onShortcuts,
        },
      ]
      return [
        ...(recentItems.length
          ? [{ id: 'recent', label: L('Recently opened', 'Mở gần đây'), items: recentItems }]
          : []),
        { id: 'quick', label: L('Quick actions', 'Lệnh nhanh'), items: quick },
      ]
    }
    // Có chữ: nhóm của chế độ đang dùng (kể cả trang chung) rồi nhóm "Chế độ khác" có nhãn chế độ
    const { current, other } = splitByMode(results, mode)
    const out: Group[] = []
    if (current.length)
      out.push({
        id: 'current',
        label: other.length ? L(`${modeName(mode).en} mode`, `Chế độ ${modeName(mode).vi}`) : undefined,
        items: current.map((r) => resultItem(r)),
      })
    if (other.length)
      out.push({
        id: 'other',
        label: L('Other modes', 'Chế độ khác'),
        items: other.map(({ r, mode: m }) => resultItem(r, m)),
      })
    return out
    // resultItem và openRoute đổi theo mode, L, tx (đã có trong phụ thuộc)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, results, recent, mode, L, tx, entry])

  const items = groups.flatMap((g) => g.items)
  const stale = !!q.trim() && resultsFor !== q

  useEffect(() => {
    if (!enterPending.current || stale) return
    enterPending.current = false
    items[0]?.run()
    // Chỉ chạy khi kết quả của chữ đang gõ vừa về
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stale, results])

  // Giữ dòng đang chọn trong tầm nhìn khi đi bằng phím mũi tên
  useEffect(() => {
    listRef.current?.querySelector('[data-active="true"]')?.scrollIntoView({ block: 'nearest' })
  }, [active])

  let index = -1
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-50 flex items-start justify-center bg-black/50 pt-[12vh]"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onMouseDown={(e) => e.target === e.currentTarget && onClose()}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={L('Search', 'Tìm kiếm')}
            // Tab xoay vòng trong bảng, không rơi xuống trang bên dưới
            onKeyDown={(e) => {
              if (e.key !== 'Tab') return
              const stops = Array.from(e.currentTarget.querySelectorAll<HTMLElement>('input, button:not([disabled])'))
              const edge = e.shiftKey ? stops[0] : stops[stops.length - 1]
              if (document.activeElement !== edge) return
              e.preventDefault()
              ;(e.shiftKey ? stops[stops.length - 1] : stops[0])?.focus()
            }}
            data-testid="command-palette"
            data-mode={mode}
            className="w-full max-w-xl overflow-hidden rounded-card border border-line-strong bg-surface shadow-card"
            initial={{ y: -10 }}
            animate={{ y: 0 }}
          >
            <div className="flex items-center gap-3 border-b border-line px-4">
              <Search className="size-5 text-faint" />
              <input
                ref={inputRef}
                // Focus ngay khi bảng hiện: gõ liền sau Ctrl+K không rơi chữ vào trang bên dưới
                autoFocus
                value={q}
                maxLength={100}
                onChange={(e) => setQ(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowDown') {
                    e.preventDefault()
                    setActive((a) => Math.min(items.length - 1, a + 1))
                  } else if (e.key === 'ArrowUp') {
                    e.preventDefault()
                    setActive((a) => Math.max(0, a - 1))
                  } else if (e.key === 'Enter') {
                    if (stale) enterPending.current = true
                    else items[active]?.run()
                  }
                }}
                placeholder={tx(entry.shell.search)}
                aria-label={L('Search', 'Tìm kiếm')}
                className="h-14 flex-1 bg-transparent text-body-lg outline-none placeholder:text-faint"
              />
              <Kbd>Esc</Kbd>
            </div>
            <ul ref={listRef} className="max-h-[60vh] overflow-y-auto p-2" data-testid="palette-results">
              {q.trim() && searched && items.length === 0 && (
                <li className="px-3 py-6 text-center text-body text-muted">{L('No results', 'Không có kết quả')}</li>
              )}
              {groups.map((g) => (
                <li key={g.id} data-testid={`palette-group-${g.id}`}>
                  {g.label && (
                    <div className="px-3 pt-2 pb-1 text-caption font-semibold text-muted" role="presentation">
                      {g.label}
                    </div>
                  )}
                  <ul>
                    {g.items.map((it) => {
                      index++
                      const i = index
                      const on = i === active
                      return (
                        <li key={it.key}>
                          <button
                            type="button"
                            onMouseEnter={() => setActive(i)}
                            onClick={it.run}
                            data-active={on || undefined}
                            data-testid={it.testId}
                            className={cx(
                              'flex w-full items-center gap-3 rounded-control px-3 py-2 text-left',
                              on ? 'bg-surface-3' : 'hover:bg-surface-2',
                            )}
                          >
                            <it.icon className="size-4 shrink-0 text-accent" />
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-body font-medium">{it.title}</span>
                              {it.sub && <span className="block truncate text-caption text-muted">{it.sub}</span>}
                            </span>
                            {it.modeLabel && <Badge className="shrink-0">{it.modeLabel}</Badge>}
                            {on && <CornerDownLeft className="size-4 shrink-0 text-faint" />}
                          </button>
                        </li>
                      )
                    })}
                  </ul>
                </li>
              ))}
            </ul>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

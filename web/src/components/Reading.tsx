// Bài đọc dài trên điện thoại (PLAN UX 2.9, mẫu màn 4.6 số 5): ReadingLayout cùng tên và cùng lời với máy tính.
// Mục lục gập được dựng từ heading trong vùng đọc, thanh tiến độ đọc dính đầu vùng cuộn, nhớ chỗ đọc trên máy
// ("Đọc tiếp từ mục 3"), thanh đáy có "Mục lục" và nút chính "Luyện phần này". Dùng lại cho OCP ở GĐ5.
import { ChevronDown, List, X } from 'lucide-react'
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import {
  canResume,
  parseSpots,
  progressText,
  putSpot,
  READING_TEXT,
  readingRatio,
  readingSectionId,
  readingStoreKey,
  resumeText,
  sectionAt,
  type ReadingSection,
  type ReadingSpot,
} from '@shared/reading'
import { kv, useApp } from '../store'
import { ActionBar, Button, Card, IconButton, Sheet, cx } from './ui'

/** Hành động chính dính đáy của bài đọc (mặc định "Luyện phần này"). */
export interface ReadingAction {
  label?: string
  icon?: ReactNode
  onClick: () => void
  disabled?: boolean
}

export interface ReadingLayoutProps {
  /** Mã bài (readingDocId): khóa nhớ chỗ đọc. Đổi bài thì đặt key={docId} để dựng lại. */
  docId: string
  /** Phần đầu bài (tiêu đề, chip, nút phụ): đứng trước mục lục, không vào mục lục. */
  header?: ReactNode
  /** Nội dung bài: mọi heading (h2, h3, role=heading) ở đây thành mục của mục lục. */
  children: ReactNode
  /** Cuối bài: "Bài tiếp theo", tự kiểm tra. Heading ở đây cũng vào mục lục. */
  footer?: ReactNode
  action?: ReadingAction
}

// Vùng cuộn của khung app là <main>; ngoài khung (test riêng) thì là tài liệu
const scrollerOf = (el: HTMLElement | null): HTMLElement | null =>
  (el?.closest('main') as HTMLElement | null) ?? (document.scrollingElement as HTMLElement | null)

const levelOf = (el: Element) =>
  /^H[1-6]$/.test(el.tagName) ? Number(el.tagName[1]) : Number(el.getAttribute('aria-level') ?? 2)

// Mục lục: các heading trong vùng đọc, giữ hai cấp trên cùng
function collect(root: HTMLElement): { sections: ReadingSection[]; els: HTMLElement[] } {
  const all = [...root.querySelectorAll<HTMLElement>('h2, h3, [role="heading"]')].filter(
    (el) => !el.closest('[data-reading-skip]') && (el.textContent ?? '').trim().length > 0,
  )
  if (!all.length) return { sections: [], els: [] }
  const top = Math.min(...all.map(levelOf))
  const els = all.filter((el) => levelOf(el) <= top + 1)
  const sections = els.map((el, i) => {
    el.id = readingSectionId(i)
    // Cuộn tới mục: chừa chỗ cho thanh tiến độ dính
    el.style.scrollMarginTop = '12px'
    return { id: el.id, title: (el.textContent ?? '').trim(), level: levelOf(el) > top ? 3 : 2 }
  })
  return { sections, els }
}

function loadSpot(userId: string | null, docId: string): ReadingSpot | null {
  return parseSpots(kv.get(readingStoreKey(userId)))[docId] ?? null
}
function saveSpot(userId: string | null, docId: string, spot: ReadingSpot) {
  const key = readingStoreKey(userId)
  kv.set(key, JSON.stringify(putSpot(parseSpots(kv.get(key)), docId, spot)))
}

// Danh sách mục (dùng ở mục lục gập trong bài và ở Sheet)
function TocList({
  sections,
  current,
  onPick,
}: {
  sections: ReadingSection[]
  current: number
  onPick: (i: number) => void
}) {
  return (
    <ol className="space-y-0.5" data-testid="reading-toc-list">
      {sections.map((s, i) => (
        <li key={s.id}>
          <button
            type="button"
            onClick={() => onPick(i)}
            aria-current={i === current ? 'location' : undefined}
            className={cx(
              'flex min-h-11 w-full items-center gap-2 rounded-control px-2 text-left text-body active:bg-surface-2',
              s.level > 2 && 'pl-6',
              i === current ? 'bg-accent/10 font-semibold text-accent' : 'text-text',
            )}
          >
            <span className="w-5 shrink-0 text-caption tabular-nums text-faint">{s.level > 2 ? '' : i + 1}</span>
            <span className="min-w-0 flex-1">{s.title}</span>
          </button>
        </li>
      ))}
    </ol>
  )
}

/**
 * Đầu mục do màn tự thêm vào bài (ví dụ "Bẫy thường gặp", "Tự kiểm tra"): cùng cấp với heading "###" của Markdown
 * (aria-level 4) để mục lục xếp ngang hàng với các mục của bài.
 */
export function ReadingHeading({
  children,
  icon,
  level = 4,
}: {
  children: ReactNode
  icon?: ReactNode
  level?: number
}) {
  return (
    <div role="heading" aria-level={level} className="mt-5 flex items-center gap-1.5 text-body-lg font-semibold">
      {icon}
      <span>{children}</span>
    </div>
  )
}

export function ReadingLayout({ docId, header, children, footer, action }: ReadingLayoutProps) {
  const userId = useApp((s) => s.userId)
  const rootRef = useRef<HTMLDivElement>(null)
  const bodyRef = useRef<HTMLDivElement>(null)
  const elsRef = useRef<HTMLElement[]>([])
  const [sections, setSections] = useState<ReadingSection[]>([])
  const [ratio, setRatio] = useState(0)
  const [current, setCurrent] = useState(-1)
  const [sheet, setSheet] = useState(false)
  // Chỗ đọc lần trước: chỉ đọc một lần lúc mở bài, mời "Đọc tiếp" cho tới khi bấm hoặc đóng
  const [resume, setResume] = useState<ReadingSpot | null>(() => {
    const s = loadSpot(userId, docId)
    return canResume(s) ? s : null
  })

  // Dựng mục lục sau khi nội dung vẽ xong; nội dung đổi (bài khác, khối mở thêm) thì dựng lại
  useLayoutEffect(() => {
    const body = bodyRef.current
    if (!body) return
    const build = () => {
      const { sections: list, els } = collect(body)
      elsRef.current = els
      setSections((old) =>
        old.length === list.length && old.every((s, i) => s.title === list[i]!.title && s.level === list[i]!.level)
          ? old
          : list,
      )
    }
    build()
    const mo = new MutationObserver(build)
    mo.observe(body, { childList: true, subtree: true })
    return () => mo.disconnect()
  }, [docId])

  // Người dùng đã tự cuộn hoặc chọn mục: chỉ từ lúc đó mới lưu chỗ đọc (khung app cuộn về đầu khi mở trang,
  // cú cuộn đó không được ghi đè chỗ đọc cũ)
  const intentRef = useRef(false)

  // Theo dõi cuộn: tiến độ, mục đang đọc; lưu chỗ đọc sau khi người dùng tự cuộn
  useEffect(() => {
    const scroller = scrollerOf(rootRef.current)
    if (!scroller) return
    const mark = () => {
      intentRef.current = true
    }
    const INTENT = ['touchstart', 'wheel', 'keydown', 'pointerdown'] as const
    let frame = 0
    let timer = 0
    const measure = () => {
      frame = 0
      const r = readingRatio(scroller.scrollTop, scroller.scrollHeight, scroller.clientHeight)
      const base = scroller.getBoundingClientRect().top
      const tops = elsRef.current.map((el) => el.getBoundingClientRect().top - base)
      const cur = sectionAt(tops, scroller.clientHeight * 0.3)
      setRatio(r)
      setCurrent(cur)
      return { r, cur }
    }
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(measure)
      if (!intentRef.current) return
      window.clearTimeout(timer)
      timer = window.setTimeout(() => {
        const { r, cur } = measure()
        saveSpot(userId, docId, {
          section: cur,
          ratio: r,
          at: new Date().toISOString(),
          title: cur >= 0 ? (elsRef.current[cur]?.textContent ?? '').trim() : undefined,
        })
      }, 400)
    }
    measure()
    scroller.addEventListener('scroll', onScroll, { passive: true })
    for (const e of INTENT) scroller.addEventListener(e, mark, { passive: true })
    return () => {
      scroller.removeEventListener('scroll', onScroll)
      for (const e of INTENT) scroller.removeEventListener(e, mark)
      if (frame) cancelAnimationFrame(frame)
      window.clearTimeout(timer)
    }
  }, [docId, userId, sections])

  const goTo = useCallback((i: number) => {
    intentRef.current = true
    setSheet(false)
    setResume(null)
    // Sheet đóng xong mới cuộn, để vùng cuộn không bị khóa
    requestAnimationFrame(() => elsRef.current[i]?.scrollIntoView({ block: 'start' }))
  }, [])

  const pct = Math.round(ratio * 100)
  const hasToc = sections.length >= 2
  const resumeTitle = resume ? sections[resume.section]?.title : undefined

  return (
    <div ref={rootRef} className="space-y-3" data-testid="reading-layout">
      {/* Thanh tiến độ đọc: dính ở đầu vùng cuộn, ngay dưới thanh trên */}
      <div
        className="sticky top-0 z-[5] -mx-4 -mt-3 h-1 bg-surface-2"
        role="progressbar"
        aria-label={READING_TEXT.progress}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct}
        data-testid="reading-progress"
      >
        <div className="h-full bg-accent transition-[width] duration-100" style={{ width: `${pct}%` }} />
      </div>

      {header}

      {resume && (
        <Card padding="sm" tone="outline" className="flex items-center gap-2" data-testid="reading-resume">
          <p className="min-w-0 flex-1 text-body">{resumeText(resume, resumeTitle)}</p>
          <Button size="sm" onClick={() => (resumeTitle ? goTo(resume.section) : setResume(null))}>
            {READING_TEXT.resumeFrom}
          </Button>
          <IconButton label="Đóng" icon={<X className="size-4" />} onClick={() => setResume(null)} />
        </Card>
      )}

      {hasToc && (
        <details className="group rounded-card border border-line bg-surface" data-testid="reading-toc">
          <summary className="flex min-h-12 cursor-pointer list-none items-center gap-2 px-4 text-body font-semibold [&::-webkit-details-marker]:hidden">
            <List className="size-4 shrink-0 text-accent" />
            <span className="flex-1">
              {READING_TEXT.toc} · {sections.filter((s) => s.level === 2).length} mục
            </span>
            <ChevronDown className="size-4 shrink-0 text-faint transition-transform group-open:rotate-180" />
          </summary>
          <div className="border-t border-line px-2 py-1.5">
            <TocList sections={sections} current={current} onPick={goTo} />
          </div>
        </details>
      )}

      <div ref={bodyRef} className="space-y-3">
        {children}
        {footer}
      </div>

      {(action || hasToc) && (
        <ActionBar>
          {hasToc && (
            <Button
              size="lg"
              icon={<List className="size-4" />}
              onClick={() => setSheet(true)}
              className={cx('gap-1.5', !action && 'flex-1')}
              aria-label={`${READING_TEXT.toc} · ${progressText(ratio)}`}
              data-testid="reading-toc-open"
            >
              <span className="max-[359px]:sr-only">{READING_TEXT.toc}</span>
            </Button>
          )}
          {action && (
            <Button
              variant="primary"
              size="lg"
              className="flex-1 gap-1.5"
              icon={action.icon}
              onClick={action.onClick}
              disabled={action.disabled}
              data-testid="reading-practice"
            >
              {action.label ?? READING_TEXT.practice}
            </Button>
          )}
        </ActionBar>
      )}

      <Sheet open={sheet} onClose={() => setSheet(false)} title={READING_TEXT.toc}>
        <p className="mb-2 text-caption text-muted" data-testid="reading-progress-text">
          {progressText(ratio)}
        </p>
        <TocList sections={sections} current={current} onPick={goTo} />
      </Sheet>
    </div>
  )
}

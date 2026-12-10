// Khung bài đọc dài dùng chung (PLAN 2.9, mẫu màn 4.6 mục 5): mục lục gập được dựng từ heading, thanh tiến độ đọc,
// nhớ chỗ đọc trên máy ("Đọc tiếp từ mục 3"), nút hành động dính đáy ("Luyện phần này") và khối cuối bài
// (bài tiếp theo, tự kiểm tra). Vùng nội dung rộng tối đa `max-w-page-reading`; chữ chạy dài nên đặt `max-w-reading`
// và `text-body-read` ở nơi dùng. Từ 1280px mục lục là cột phải dính; hẹp hơn là khối gập ở đầu bài.
// ISTQB (bài học) dùng ở GĐ2; OCP ở GĐ5. Phần không có React ở ./reading.
import { BookmarkCheck, ChevronDown, ListTree } from 'lucide-react'
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { Button, cx } from '../ui'
import {
  currentSection,
  loadReadingPos,
  READING_TEXT,
  readingProgress,
  saveReadingPos,
  sectionNumbers,
  shouldOfferResume,
  type ReadingPos,
} from './reading'

/** Một mục của mục lục. */
export interface ReadingSection {
  title: string
  /** 1: mục lớn (h2, khối có data-reading-section); 2: mục con (heading trong Markdown) */
  level: 1 | 2
  /** Số hiển thị: "3" hoặc "2.1" */
  num: string
}

export interface ReadingLayoutProps {
  /** Khóa nhớ chỗ đọc, dạng "<phạm vi>/<loại>/<mã>", ví dụ "istqb/lesson/FL-1.1.1" */
  storageKey: string
  /** Đầu trang (BackLink, PageHeader, thẻ thông tin): nằm trên mục lục, không tính vào tiến độ đọc */
  header?: ReactNode
  /** Nội dung bài; mục lục dựng từ các phần tử khớp `tocSelector` bên trong */
  children: ReactNode
  /** Khối cuối bài: tự kiểm tra, bài tiếp theo. Khi khối này hiện ra thì thanh dính đáy ẩn đi */
  end?: ReactNode
  /** Thanh dính đáy (thường một nút chính "Luyện phần này" kèm một câu) */
  action?: ReactNode
  /** Bộ chọn heading; khối có `data-reading-title` dùng tên đó, `data-reading-toc="skip"` thì bỏ qua */
  tocSelector?: string
  /** Đổi khi nội dung đổi để dựng lại mục lục (ví dụ mã bài) */
  contentKey?: string
  testId?: string
}

const DEFAULT_SELECTOR = '[data-reading-section], h2, [role="heading"]'

// Khung cuộn của trang: <main id="main-scroll"> của Shell
const scroller = (): HTMLElement | null =>
  document.getElementById('main-scroll') ?? (document.scrollingElement as HTMLElement | null)

// Vị trí của phần tử tính theo nội dung khung cuộn
const offsetIn = (el: Element, sc: HTMLElement) =>
  el.getBoundingClientRect().top - sc.getBoundingClientRect().top + sc.scrollTop

// Mục lục: danh sách mục, mục đang đọc tô đậm; gập được
function Toc({
  sections,
  active,
  pct,
  onGo,
  defaultOpen,
  compact,
  className,
  testId,
}: {
  sections: ReadingSection[]
  active: number
  pct: number
  onGo: (i: number) => void
  defaultOpen: boolean
  /** Cột hẹp: đầu mục lục chỉ ghi phần trăm đã đọc */
  compact?: boolean
  className?: string
  testId: string
}) {
  const [open, setOpen] = useState(defaultOpen)
  return (
    <nav aria-label={READING_TEXT.toc} className={cx('rounded-card border border-line bg-surface', className)}>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        title={open ? READING_TEXT.tocHide : READING_TEXT.tocShow}
        className="flex min-h-11 w-full items-center gap-2 px-3 text-left"
        data-testid={`${testId}-toggle`}
      >
        <ListTree className="size-4 shrink-0 text-muted" aria-hidden />
        <span className="shrink-0 font-semibold">{READING_TEXT.toc}</span>
        <span className="min-w-0 truncate text-caption text-faint tabular-nums">
          {compact
            ? READING_TEXT.progressPct(pct)
            : `${READING_TEXT.tocCount(sections.length)} · ${READING_TEXT.progressPct(pct)}`}
        </span>
        <ChevronDown
          className={cx('ml-auto size-4 shrink-0 text-muted transition-transform', open && 'rotate-180')}
          aria-hidden
        />
      </button>
      {open && (
        <ol className="space-y-0.5 border-t border-line px-1.5 py-2" data-testid={testId}>
          {sections.map((s, i) => (
            <li key={i}>
              <button
                type="button"
                onClick={() => onGo(i)}
                aria-current={i === active ? 'location' : undefined}
                className={cx(
                  'flex w-full gap-2 rounded-control px-2 py-1.5 text-left text-caption transition-colors hover:bg-surface-2',
                  s.level === 2 && 'pl-6',
                  i === active ? 'bg-accent/10 font-semibold text-text' : 'text-muted',
                )}
              >
                <span className="shrink-0 text-faint tabular-nums">{s.num}</span>
                <span className="min-w-0">{s.title}</span>
              </button>
            </li>
          ))}
        </ol>
      )}
    </nav>
  )
}

export function ReadingLayout({
  storageKey,
  header,
  children,
  end,
  action,
  tocSelector = DEFAULT_SELECTOR,
  contentKey,
  testId = 'reading',
}: ReadingLayoutProps) {
  const articleRef = useRef<HTMLDivElement>(null)
  const endRef = useRef<HTMLDivElement>(null)
  const elsRef = useRef<HTMLElement[]>([])
  const [sections, setSections] = useState<ReadingSection[]>([])
  const [active, setActive] = useState(-1)
  const [pct, setPct] = useState(0)
  const [endVisible, setEndVisible] = useState(false)
  // Chỗ đọc lần trước (đọc một lần khi mở bài); mời đọc tiếp cho tới khi bấm hoặc bỏ qua
  const [saved, setSaved] = useState<ReadingPos | null>(() => loadReadingPos(storageKey))
  const [offer, setOffer] = useState(() => shouldOfferResume(loadReadingPos(storageKey)))

  // Dựng mục lục từ heading trong bài
  useLayoutEffect(() => {
    const root = articleRef.current
    if (!root) return
    const els = Array.from(root.querySelectorAll<HTMLElement>(tocSelector)).filter(
      (el) => !el.closest('[data-reading-toc="skip"]') && (el.dataset.readingTitle ?? el.textContent ?? '').trim(),
    )
    // Khối có data-reading-section chứa heading của chính nó: bỏ heading trùng bên trong
    const list = els.filter(
      (el) => !els.some((o) => o !== el && o.hasAttribute('data-reading-section') && o.contains(el)),
    )
    for (const el of list) el.style.scrollMarginTop = '1.5rem'
    elsRef.current = list
    const levels = list.map((el): 1 | 2 => (el.matches('[data-reading-section], h2') ? 1 : 2))
    const nums = sectionNumbers(levels)
    setSections(
      list.map((el, i) => ({
        title: (el.dataset.readingTitle ?? el.textContent ?? '').trim(),
        level: levels[i]!,
        num: nums[i]!,
      })),
    )
  }, [tocSelector, contentKey])

  // Mở lại bài khác trong cùng khung (đổi khóa): đọc lại chỗ đọc của bài đó
  useEffect(() => {
    const pos = loadReadingPos(storageKey)
    setSaved(pos)
    setOffer(shouldOfferResume(pos))
  }, [storageKey])

  // Theo dõi cuộn: tiến độ, mục đang đọc, lưu chỗ đọc khi người đọc đã tới một mục
  useEffect(() => {
    const sc = scroller()
    const article = articleRef.current
    if (!sc || !article) return
    let frame = 0
    let timer: ReturnType<typeof setTimeout> | undefined
    const measure = () => {
      frame = 0
      const top = offsetIn(article, sc)
      const progress = readingProgress({
        scrollTop: sc.scrollTop,
        viewport: sc.clientHeight,
        top,
        height: article.offsetHeight,
      })
      const p = Math.round(progress * 100)
      const sec = currentSection(
        elsRef.current.map((el) => offsetIn(el, sc)),
        sc.scrollTop,
      )
      setPct(p)
      setActive(sec)
      if (sec < 0) return
      clearTimeout(timer)
      timer = setTimeout(() => {
        const el = elsRef.current[sec]
        const prev = loadReadingPos(storageKey)
        saveReadingPos(storageKey, {
          section: sec,
          title: (el?.dataset.readingTitle ?? el?.textContent ?? '').trim(),
          pct: p,
          done: p >= 98 || !!prev?.done,
          at: new Date().toISOString(),
        })
      }, 400)
    }
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(measure)
    }
    measure()
    sc.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      sc.removeEventListener('scroll', onScroll)
      if (frame) cancelAnimationFrame(frame)
      clearTimeout(timer)
    }
  }, [storageKey, contentKey])

  // Khối cuối bài hiện ra: ẩn thanh dính đáy (nút chính của khối cuối thay nó)
  useEffect(() => {
    const el = endRef.current
    if (!el || typeof IntersectionObserver === 'undefined') return
    const io = new IntersectionObserver(([e]) => setEndVisible(!!e?.isIntersecting), {
      root: document.getElementById('main-scroll'),
      rootMargin: '0px 0px -48px 0px',
    })
    io.observe(el)
    return () => io.disconnect()
  }, [end])

  // Cuộn tới một mục
  const go = useCallback((i: number) => {
    elsRef.current[i]?.scrollIntoView({ block: 'start' })
    setOffer(false)
  }, [])

  const resumeAt = saved && offer && saved.section < sections.length ? saved.section : null
  return (
    <div
      className="max-w-page-reading xl:grid xl:max-w-[64rem] xl:grid-cols-[minmax(0,1fr)_13rem] xl:gap-6"
      data-testid={testId}
    >
      <div className="min-w-0">
        {header}
        {resumeAt !== null && (
          <div
            className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-card border border-line bg-surface px-4 py-3"
            data-testid={`${testId}-resume-offer`}
          >
            <BookmarkCheck className="size-4 shrink-0 text-accent" aria-hidden />
            <p className="min-w-48 flex-1 text-body">
              {READING_TEXT.resumeWhere(sections[resumeAt]!.num, sections[resumeAt]!.title || saved!.title)}
            </p>
            <Button size="sm" variant="secondary" onClick={() => go(resumeAt)} data-testid={`${testId}-resume`}>
              {READING_TEXT.resume(sections[resumeAt]!.num)}
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setOffer(false)}>
              {READING_TEXT.resumeDismiss}
            </Button>
          </div>
        )}
        {sections.length > 1 && (
          <Toc
            sections={sections}
            active={active}
            pct={pct}
            onGo={go}
            defaultOpen={false}
            className="mb-4 xl:hidden"
            testId={`${testId}-toc-inline`}
          />
        )}
        {/* Thanh tiến độ đọc: dính mép trên khung cuộn khi cuộn qua */}
        <div className="sticky top-0 z-20 -mx-1 bg-layer px-1 py-1">
          <div
            role="progressbar"
            aria-label={READING_TEXT.progress}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={pct}
            className="h-1 overflow-hidden rounded-full bg-surface-3"
            data-testid={`${testId}-progress`}
          >
            <div className="h-full rounded-full bg-accent transition-[width]" style={{ width: `${pct}%` }} />
          </div>
        </div>
        <div ref={articleRef} className="mt-3 space-y-6">
          {children}
        </div>
        {end && (
          <div ref={endRef} className="mt-6 space-y-4" data-testid={`${testId}-end`}>
            {end}
          </div>
        )}
        {/* Thanh dính đáy nằm sau khối cuối bài: khi đọc thì dính đáy khung nhìn; tới khối cuối thì mờ đi, chỗ của nó
            ở cuối trang làm đệm đáy, không để khoảng trống giữa bài và khối cuối */}
        {action && (
          <div
            className={cx(
              'sticky bottom-0 z-20 mt-6 -mx-1 border-t border-line bg-layer/95 px-1 py-3 backdrop-blur transition-opacity',
              endVisible && 'pointer-events-none opacity-0',
            )}
            inert={endVisible}
            data-testid={`${testId}-action`}
          >
            {action}
          </div>
        )}
      </div>
      {sections.length > 1 && (
        <aside className="hidden xl:block">
          <Toc
            sections={sections}
            active={active}
            pct={pct}
            onGo={go}
            defaultOpen
            compact
            className="sticky top-4"
            testId={`${testId}-toc`}
          />
        </aside>
      )}
    </div>
  )
}

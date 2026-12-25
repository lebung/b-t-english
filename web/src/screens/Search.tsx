// Màn tìm kiếm ngoại tuyến trên điện thoại: tải lười nội dung máy, giữ từ khóa trên URL khi quay lại, lưu "Mở gần đây"
import {
  BookA,
  BookOpen,
  ChevronRight,
  Clock,
  Code2,
  Film,
  GraduationCap,
  Headphones,
  LayoutGrid,
  Loader2,
  Search as SearchIcon,
  Shield,
  Spline,
  Trophy,
  X,
  type LucideIcon,
} from 'lucide-react'
import { useDeferredValue, useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { groupByActiveMode, searchItems } from '@shared/search'
import { Button, Chip, Empty, ErrorState, IconButton, Input, ListCard, SectionTitle } from '../components/ui'
import { useT, type MsgKey } from '../i18n'
import {
  APP_SCREENS,
  buildLiveSearchItems,
  clearPhoneRecent,
  loadPhoneSearchCatalog,
  pushPhoneRecent,
  readPhoneRecent,
  type PhoneSearchItem,
  type PhoneSearchKind,
} from '../lib/phoneSearch'
import { useApp, type Mode } from '../store'

const KIND_ICON: Record<PhoneSearchKind, LucideIcon> = {
  page: LayoutGrid,
  course: GraduationCap,
  listening: Headphones,
  reading: BookOpen,
  story: Film,
  grammar: Shield,
  vocab: Spline,
  'istqb-lo': GraduationCap,
  'istqb-term': BookA,
  'code-ex': Code2,
  'code-ocp': Trophy,
}

const KIND_KEY: Record<PhoneSearchKind, MsgKey> = {
  page: 'search.kind.page',
  course: 'search.kind.course',
  listening: 'search.kind.listening',
  reading: 'search.kind.reading',
  story: 'search.kind.story',
  grammar: 'search.kind.grammar',
  vocab: 'search.kind.vocab',
  'istqb-lo': 'search.kind.istqb-lo',
  'istqb-term': 'search.kind.istqb-term',
  'code-ex': 'search.kind.code-ex',
  'code-ocp': 'search.kind.code-ocp',
}

const MODE_KEY: Record<Mode, MsgKey> = {
  english: 'mode.english',
  istqb: 'mode.istqb',
  code: 'mode.code',
}

export default function Search() {
  const t = useT()
  const lang = useApp((s) => s.lang)
  const mode = useApp((s) => s.mode)
  const cache = useApp((s) => s.cache)
  const [params, setParams] = useSearchParams()
  // URL chỉ là giá trị ban đầu (quay lại màn này thì dựng lại từ đầu); chép ngược URL vào ô khi đang gõ sẽ làm mất chữ,
  // vì router cập nhật URL chậm hơn ô nhập
  const [query, setQuery] = useState(() => params.get('q') ?? '')
  const deferredQuery = useDeferredValue(query)

  const [catalog, setCatalog] = useState<PhoneSearchItem[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState(false)
  const [recent, setRecent] = useState<PhoneSearchItem[]>(() => readPhoneRecent())

  const load = () => {
    setLoading(true)
    setLoadError(false)
    loadPhoneSearchCatalog()
      .then((items) => {
        setCatalog(items)
        setLoading(false)
      })
      .catch(() => {
        setLoadError(true)
        setLoading(false)
      })
  }

  useEffect(() => {
    let alive = true
    loadPhoneSearchCatalog()
      .then((items) => {
        if (alive) {
          setCatalog(items)
          setLoading(false)
        }
      })
      .catch(() => {
        if (alive) {
          setLoadError(true)
          setLoading(false)
        }
      })
    return () => {
      alive = false
    }
  }, [])

  // Cập nhật URL kiểu replace để nút Quay lại từ kết quả trả về đúng từ khóa
  const updateQuery = (value: string) => {
    setQuery(value)
    const next = new URLSearchParams(params)
    if (value) next.set('q', value)
    else next.delete('q')
    setParams(next, { replace: true })
  }

  const liveItems = useMemo(() => buildLiveSearchItems(cache), [cache])
  const allItems = useMemo(() => [...APP_SCREENS, ...liveItems, ...catalog], [liveItems, catalog])

  const trimmed = deferredQuery.trim()
  const { current, other } = useMemo(() => {
    if (!trimmed) return { current: [] as PhoneSearchItem[], other: [] as PhoneSearchItem[] }
    const ranked = searchItems(allItems, trimmed, { perKind: 8, max: 60 }).map((r) => r.item)
    return groupByActiveMode(ranked, mode, 12)
  }, [allItems, trimmed, mode])

  const onPick = (item: PhoneSearchItem) => {
    setRecent(pushPhoneRecent(item))
  }

  const renderRow = (item: PhoneSearchItem, showMode: boolean) => {
    const Icon = KIND_ICON[item.kind]
    const label = t(KIND_KEY[item.kind])
    const displayTitle = lang === 'en' && item.titleEn ? item.titleEn : item.title
    const sub = item.subtitle ? `${label} · ${item.subtitle}` : label
    return (
      <Link
        key={`${item.kind}:${item.id}`}
        to={item.route}
        onClick={() => onPick(item)}
        className="flex min-h-12 items-center gap-3 px-4 py-2.5 active:bg-surface-2"
        data-testid="search-result"
      >
        <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-control bg-accent/12 text-accent">
          <Icon className="size-4" aria-hidden />
        </span>
        <span className="min-w-0 flex-1">
          <span className="line-clamp-2 text-body font-medium">{displayTitle}</span>
          <span className="block truncate text-caption text-muted">{sub}</span>
        </span>
        {/* Cỡ chữ lớn: ẩn nhãn chế độ để tên bài đủ chỗ (dòng phụ đã ghi loại nội dung) */}
        {showMode && item.mode && <Chip className="in-data-font-large:hidden">{t(MODE_KEY[item.mode])}</Chip>}
        <ChevronRight className="size-4 shrink-0 text-faint" aria-hidden />
      </Link>
    )
  }

  return (
    <div className="space-y-3" data-testid="page-search">
      <div className="sticky top-0 z-[5] -mx-4 bg-bg px-4 py-2">
        <div className="relative">
          <SearchIcon
            className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-faint"
            aria-hidden
          />
          <Input
            type="search"
            autoFocus
            enterKeyHint="search"
            value={query}
            maxLength={100}
            onChange={(e) => updateQuery(e.target.value)}
            placeholder={t('search.placeholder')}
            aria-label={t('search.title')}
            className="pl-9 pr-12 [&::-webkit-search-cancel-button]:hidden"
            data-testid="search-input"
          />
          {query && (
            <span className="absolute right-0 top-0">
              <IconButton
                label={t('search.clear')}
                icon={<X className="size-4" />}
                onClick={() => updateQuery('')}
                data-testid="search-clear"
              />
            </span>
          )}
        </div>
      </div>

      {loading && (
        <p className="flex items-center gap-2 px-1 text-caption text-muted" role="status">
          <Loader2 className="size-4 animate-spin" aria-hidden />
          {t('search.loading')}
        </p>
      )}
      {loadError && <ErrorState onRetry={load} />}

      {!trimmed ? (
        <div className="space-y-3">
          {recent.length > 0 && (
            <section data-testid="search-recent">
              <SectionTitle
                action={
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      clearPhoneRecent()
                      setRecent([])
                    }}
                    data-testid="search-clear-recent"
                  >
                    {t('search.clearRecent')}
                  </Button>
                }
              >
                <span className="inline-flex items-center gap-1.5">
                  <Clock className="size-4" aria-hidden />
                  {t('search.recent')}
                </span>
              </SectionTitle>
              <ListCard>{recent.map((it) => renderRow(it, it.mode !== null && it.mode !== mode))}</ListCard>
            </section>
          )}
          <p className="px-1 text-caption text-muted">{t('search.hint')}</p>
        </div>
      ) : current.length === 0 && other.length === 0 ? (
        loading ? null : (
          <Empty
            icon={<SearchIcon className="size-8" />}
            title={t('search.empty')}
            description={t('search.emptyHint')}
          />
        )
      ) : (
        <div className="space-y-3" data-testid="search-results">
          {current.length > 0 && (
            <section data-testid="search-group-current">
              {other.length > 0 && <SectionTitle>{t('search.currentMode', { mode: t(MODE_KEY[mode]) })}</SectionTitle>}
              <ListCard>{current.map((it) => renderRow(it, false))}</ListCard>
            </section>
          )}
          {other.length > 0 && (
            <section data-testid="search-group-other">
              <SectionTitle>{t('search.otherModes')}</SectionTitle>
              <ListCard>{other.map((it) => renderRow(it, true))}</ListCard>
            </section>
          )}
        </div>
      )}
    </div>
  )
}

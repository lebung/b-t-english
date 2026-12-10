// Kho từ (VocabularyPage + StatsHeader + WordBank của desktop): thống kê, dự báo ôn, tìm và lọc từ
import { BookA, Layers, ListChecks, Plus, Puzzle, Search } from 'lucide-react'
import { useMemo, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { CEFR_LEVELS, type Cefr } from '@shared/content'
import { usePageTitle } from '../../../components/Page'
import { BarChart, Button, Card, Empty, Input, Stat } from '../../../components/ui'
import {
  filterVocab,
  SOURCE_LABEL,
  topicsOf,
  vocabItems,
  vocabStats,
  type Sort,
  type StateFilter,
} from '../../../lib/en-core/vocab'
import { useApp } from '../../../store'
import { ChipRow, FilterChip, HelpButton, WordRow } from './parts'

const STATES: [StateFilter, string][] = [
  ['', 'Tất cả'],
  ['due', 'Đến hạn'],
  ['new', 'Mới'],
  ['learning', 'Đang học'],
  ['review', 'Ôn tập'],
  ['difficult', 'Khó nhớ'],
  ['favorite', 'Yêu thích'],
]

const SORTS: [Sort, string][] = [
  ['recent', 'Mới thêm'],
  ['due', 'Sắp đến hạn'],
  ['alpha', 'A → Z'],
  ['difficulty', 'Khó trước'],
]

const SELECT =
  'h-11 w-full min-w-0 rounded-control border border-line bg-surface-2 px-2 text-base text-text outline-none focus:border-accent'

const PAGE = 50

export default function VocabHome() {
  usePageTitle('Từ vựng', { back: '/learn' })
  const cache = useApp((s) => s.cache)
  const now = useMemo(() => new Date(), [cache]) // eslint-disable-line react-hooks/exhaustive-deps
  const items = useMemo(() => vocabItems(cache, now), [cache, now])
  const stats = useMemo(() => vocabStats(cache, items, now), [cache, items, now])
  const topics = useMemo(() => topicsOf(items), [items])
  const sources = useMemo(() => [...new Set(items.map((v) => v.sourceModule).filter(Boolean))].sort(), [items])
  const [query, setQuery] = useState('')
  const [state, setState] = useState<StateFilter>('')
  const [cefr, setCefr] = useState<Cefr | ''>('')
  const [topic, setTopic] = useState('')
  const [source, setSource] = useState('')
  const [sort, setSort] = useState<Sort>('recent')
  const [limit, setLimit] = useState(PAGE)
  const list = useMemo(
    () => filterVocab(items, { query, state, cefr, topic, sourceModule: source, sort }, now),
    [items, query, state, cefr, topic, source, sort, now],
  )
  const filtered = !!(query || state || cefr || topic || source)
  const clear = () => {
    setQuery('')
    setState('')
    setCefr('')
    setTopic('')
    setSource('')
  }

  return (
    <div className="space-y-3">
      <Card>
        <div className="flex items-start gap-2">
          <div className="min-w-0 flex-1">
            <div className="text-sm text-muted">Đến hạn ôn bây giờ</div>
            <div className="font-display text-3xl font-semibold">{stats.dueNow}</div>
            <div className="text-caption text-faint">
              Hôm nay: {stats.dueToday} từ · đã ôn {stats.reviewsToday} lượt
            </div>
          </div>
          <HelpButton title="Lịch ôn từ (SRS)">
            <p>
              Mỗi từ bạn lưu có một lịch ôn riêng (thuật toán FSRS, giống app trên máy tính). Ôn đúng lúc sắp quên giúp
              nhớ lâu với ít lần ôn nhất.
            </p>
            <p>
              <b>Tỉ lệ nhớ</b>: ước tính phần trăm từ bạn còn nhớ lúc này. <b>Nhớ lâu</b>: từ có độ bền trí nhớ từ 21
              ngày trở lên. <b>Khó nhớ</b>: từ quên từ 2 lần hoặc độ khó cao.
            </p>
          </HelpButton>
        </div>
        <Link to="/review" className="mt-3 block">
          <Button variant="primary" size="lg" className="w-full" icon={<Layers className="size-5" />}>
            {stats.dueNow ? `Ôn ${stats.dueNow} thẻ đến hạn` : 'Mở phần ôn thẻ'}
          </Button>
        </Link>
      </Card>

      <div className="grid grid-cols-2 gap-2">
        <Stat label="Tổng số từ" value={stats.total} />
        <Stat
          label="Tỉ lệ nhớ"
          value={stats.total ? `${Math.round(stats.averageRetention * 100)}%` : '—'}
          hint="Trung bình từ đã ôn"
        />
        <Stat label="Nhớ lâu" value={stats.mature} hint="≥ 21 ngày" />
        <Stat label="Khó nhớ" value={stats.difficult} hint={`Đang học: ${stats.learning}`} />
      </div>

      {stats.total > 0 && (
        <Card>
          <div className="mb-1 text-sm font-semibold">Dự báo ôn 14 ngày</div>
          <BarChart
            height={90}
            showEvery={3}
            data={stats.forecast.map((f, i) => ({
              label: i === 0 ? 'Nay' : f.date.slice(8),
              value: f.count,
              highlight: i === 0,
            }))}
          />
        </Card>
      )}

      <div className="grid grid-cols-2 gap-2">
        <NavTile to="/vocab/add" icon={<Plus className="size-5" />} title="Thêm từ" hint="Tra từ điển, tự nhập" />
        <NavTile to="/vocab/levels" icon={<ListChecks className="size-5" />} title="Từ theo cấp" hint="Gói A1 → C2" />
        <NavTile to="/vocab/practice" icon={<Puzzle className="size-5" />} title="Luyện tập" hint="4 kiểu bài nhanh" />
        <NavTile to="/vocab/dictionary" icon={<BookA className="size-5" />} title="Từ điển" hint="Tra offline + AI" />
      </div>

      <h2 className="px-1 pt-2 text-footnote font-semibold text-muted">Kho từ của bạn</h2>
      {items.length === 0 ? (
        <Empty
          icon={<BookA className="size-8" />}
          action={
            <Link to="/vocab/levels">
              <Button variant="primary">Thêm từ theo cấp độ</Button>
            </Link>
          }
        >
          Kho từ còn trống. Lưu từ khi đọc, nghe, tra từ điển, hoặc thêm cả gói từ theo trình độ để bắt đầu ôn.
        </Empty>
      ) : (
        <>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-3 size-5 text-faint" />
            <Input
              value={query}
              onChange={(e) => {
                setQuery(e.target.value)
                setLimit(PAGE)
              }}
              placeholder="Tìm từ hoặc nghĩa"
              className="pl-10"
              type="search"
              aria-label="Tìm từ"
            />
          </div>
          <ChipRow>
            {STATES.map(([v, label]) => (
              <FilterChip
                key={v || 'all'}
                active={state === v}
                onClick={() => {
                  setState(v)
                  setLimit(PAGE)
                }}
              >
                {label}
              </FilterChip>
            ))}
          </ChipRow>
          <div className="grid grid-cols-2 gap-2">
            <select
              aria-label="Cấp độ"
              className={SELECT}
              value={cefr}
              onChange={(e) => setCefr(e.target.value as Cefr | '')}
            >
              <option value="">Mọi cấp độ</option>
              {CEFR_LEVELS.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <select
              aria-label="Sắp xếp"
              className={SELECT}
              value={sort}
              onChange={(e) => setSort(e.target.value as Sort)}
            >
              {SORTS.map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </select>
            {topics.length > 0 && (
              <select aria-label="Chủ đề" className={SELECT} value={topic} onChange={(e) => setTopic(e.target.value)}>
                <option value="">Mọi chủ đề</option>
                {topics.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            )}
            {sources.length > 1 && (
              <select aria-label="Nguồn" className={SELECT} value={source} onChange={(e) => setSource(e.target.value)}>
                <option value="">Mọi nguồn</option>
                {sources.map((s) => (
                  <option key={s} value={s}>
                    {SOURCE_LABEL[s] ?? s}
                  </option>
                ))}
              </select>
            )}
          </div>
          <div className="flex items-center justify-between px-1 text-caption text-faint">
            <span>{list.length} từ</span>
            {filtered && (
              <button className="h-11 px-2 text-sm text-accent" onClick={clear}>
                Bỏ lọc
              </button>
            )}
          </div>
          {list.length === 0 ? (
            <Empty>Không có từ nào khớp bộ lọc. Thử bỏ bớt điều kiện lọc.</Empty>
          ) : (
            <Card className="divide-y divide-line overflow-hidden p-0">
              {list.slice(0, limit).map((v) => (
                <WordRow key={v.key} item={v} now={now} />
              ))}
            </Card>
          )}
          {list.length > limit && (
            <Button className="w-full" onClick={() => setLimit((l) => l + PAGE)}>
              Xem thêm ({list.length - limit} từ)
            </Button>
          )}
        </>
      )}
    </div>
  )
}

function NavTile({ to, icon, title, hint }: { to: string; icon: ReactNode; title: string; hint: string }) {
  return (
    <Link
      to={to}
      className="flex min-h-16 items-center gap-3 rounded-card border border-line bg-surface p-3 shadow-card active:bg-surface-2"
    >
      <span className="text-accent">{icon}</span>
      <span className="min-w-0">
        <span className="block truncate text-sm font-semibold">{title}</span>
        <span className="block truncate text-caption text-faint">{hint}</span>
      </span>
    </Link>
  )
}

// Kho từ (VocabularyPage + StatsHeader + WordBank của desktop): thống kê, dự báo ôn, tìm và lọc từ
import { BookA, Layers, ListChecks, Plus, Puzzle, Search } from 'lucide-react'
import { useMemo, useState, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { vocabNextStep, type VocabNextKind } from '@shared/vocabHome'
import { CEFR_LEVELS, type Cefr } from '@shared/content'
import { usePageTitle } from '../../../components/Page'
import { NextStepCard, StatStrip } from '../../../components/NextStep'
import { BarChart, Button, Card, Empty, Input, ListCard } from '../../../components/ui'
import {
  filterVocab,
  SOURCE_LABEL,
  topicsOf,
  vocabItems,
  vocabStats,
  type Sort,
  type StateFilter,
  type VocabItem,
} from '../../../lib/en-core/vocab'
import { useApp } from '../../../store'
import { ChipRow, FilterChip, HelpButton, WordRow } from './parts'

const STATES: [StateFilter, string][] = [
  ['', 'Tất cả'],
  ['due', 'Cần ôn'],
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

const NEXT_ROUTE: Record<VocabNextKind, string> = {
  review: '/review',
  learn: '/vocab/levels',
  practice: '/vocab/practice',
  add: '/vocab/add',
}

/** Mili giây tới thẻ gần nhất chưa đến hạn (dòng "Lần ôn kế sau …"); null khi không có. */
function nextDueIn(items: VocabItem[], now: Date): number | null {
  let best: number | null = null
  for (const v of items) {
    const ms = new Date(v.review.dueAt).getTime() - now.getTime()
    if (Number.isFinite(ms) && ms > 0 && (best === null || ms < best)) best = ms
  }
  return best
}

export default function VocabHome() {
  usePageTitle('Từ vựng', { back: '/learn' })
  const cache = useApp((s) => s.cache)
  const now = useMemo(() => new Date(), [cache]) // eslint-disable-line react-hooks/exhaustive-deps
  const items = useMemo(() => vocabItems(cache, now), [cache, now])
  const stats = useMemo(() => vocabStats(cache, items, now), [cache, items, now])
  const lang = useApp((s) => s.lang)
  const navigate = useNavigate()
  const plan = useMemo(
    () => vocabNextStep({ ...stats, nextDueInMs: nextDueIn(items, now) }, lang),
    [stats, items, now, lang],
  )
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
      <NextStepCard
        plan={plan}
        testId="vocab-next"
        icon={plan.kind === 'review' ? <Layers className="size-5" /> : <ListChecks className="size-5" />}
        onAction={(k) => navigate(NEXT_ROUTE[k])}
      />

      {stats.total > 0 && (
        <>
          <div className="flex items-center gap-1 px-1">
            <h2 className="flex-1 text-footnote font-semibold text-muted">Số liệu kho từ</h2>
            <HelpButton title="Lịch ôn từ (SRS)">
              <p>
                Mỗi từ bạn lưu có một lịch ôn riêng (thuật toán FSRS, giống app trên máy tính). Ôn đúng lúc sắp quên
                giúp nhớ lâu với ít lần ôn nhất.
              </p>
              <p>
                <b>Tỉ lệ nhớ</b>: ước tính phần trăm từ bạn còn nhớ lúc này. <b>Nhớ lâu</b>: từ có độ bền trí nhớ từ 21
                ngày trở lên. <b>Khó nhớ</b>: từ quên từ 2 lần hoặc độ khó cao.
              </p>
            </HelpButton>
          </div>
          <StatStrip
            testId="vocab-stats"
            items={[
              { label: 'Số từ', value: stats.total },
              { label: 'Tỉ lệ nhớ', value: `${Math.round(stats.averageRetention * 100)}%` },
              { label: 'Nhớ lâu', value: stats.mature, tone: stats.mature ? 'success' : undefined },
              { label: 'Khó nhớ', value: stats.difficult, tone: stats.difficult ? 'warning' : undefined },
            ]}
          />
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
        </>
      )}

      <div className="grid grid-cols-2 gap-2">
        <NavTile to="/vocab/add" icon={<Plus className="size-5" />} title="Thêm từ" hint="Tra từ điển, tự nhập" />
        <NavTile to="/vocab/levels" icon={<ListChecks className="size-5" />} title="Từ theo cấp" hint="Gói A1 → C2" />
        <NavTile to="/vocab/practice" icon={<Puzzle className="size-5" />} title="Luyện tập" hint="4 kiểu bài nhanh" />
        <NavTile to="/vocab/dictionary" icon={<BookA className="size-5" />} title="Từ điển" hint="Tra trong máy + AI" />
      </div>

      <h2 className="px-1 pt-2 text-footnote font-semibold text-muted">Kho từ của bạn</h2>
      {items.length === 0 ? (
        <Empty icon={<BookA className="size-8" />}>
          Từ bạn lưu khi đọc, nghe, tra từ điển hay học theo cấp độ sẽ hiện ở đây.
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
            <ListCard>
              {list.slice(0, limit).map((v) => (
                <WordRow key={v.key} item={v} now={now} />
              ))}
            </ListCard>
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

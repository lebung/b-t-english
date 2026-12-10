// Phiêu lưu đọc (LibraryPage của desktop): bài có sẵn + bài AI, đọc tiếp, gợi ý, lọc, lịch sử; tab Sách của tôi
import { BookMarked, BookOpen, Clock, Search, Star, Trash2, Wand2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { CEFR_LEVELS, type Cefr, type ReadingPassage } from '@shared/content'
import { usePageTitle } from '../../../components/Page'
import {
  BarChart,
  Button,
  Card,
  Chip,
  Empty,
  Input,
  Notice,
  Segmented,
  Sheet,
  Spinner,
  Stat,
} from '../../../components/ui'
import { aiErrorText } from '../../../lib/ai'
import { generatePassageAi } from '../../../lib/en-core/ai'
import { bookDb } from '../../../lib/en-core/books'
import {
  aiPassage,
  bookmarks,
  CATEGORIES,
  CATEGORY_LABEL,
  favoriteRefs,
  library,
  type PassageSummary,
} from '../../../lib/en-core/reading'
import { client, useApp } from '../../../store'
import { ChipRow, FilterChip, HelpButton, shortDate } from '../vocab/parts'
import { BooksTab } from './Books'
import { useAiPassages } from './hooks'

type Status = 'all' | 'unread' | 'read' | 'favorites' | 'ai'
const STATUS: [Status, string][] = [
  ['all', 'Tất cả'],
  ['unread', 'Chưa đọc'],
  ['read', 'Đã đọc'],
  ['favorites', 'Yêu thích'],
  ['ai', 'Bài AI'],
]
const SELECT =
  'h-11 w-full min-w-0 rounded-control border border-line bg-surface-2 px-2 text-base text-text outline-none focus:border-accent'
const PAGE = 30

export default function ReadingLibrary() {
  usePageTitle('Phiêu lưu đọc', { back: '/learn' })
  const [params, setParams] = useSearchParams()
  const tab = params.get('tab') === 'books' ? 'books' : 'passages'
  return (
    <div className="space-y-3">
      <Segmented
        value={tab}
        options={[
          { value: 'passages', label: 'Bài đọc' },
          { value: 'books', label: 'Sách của tôi' },
        ]}
        onChange={(v) => setParams(v === 'books' ? { tab: 'books' } : {}, { replace: true })}
      />
      {tab === 'books' ? <BooksTab /> : <Passages />}
    </div>
  )
}

function Passages() {
  const navigate = useNavigate()
  const cache = useApp((s) => s.cache)
  const [ai, reloadAi, aiError] = useAiPassages()
  const lib = useMemo(() => library(cache, ai ?? []), [cache, ai])
  const favs = useMemo(() => favoriteRefs(cache), [cache])
  const [status, setStatus] = useState<Status>('all')
  const [level, setLevel] = useState<Cefr | ''>('')
  const [category, setCategory] = useState<ReadingPassage['category'] | ''>('')
  const [query, setQuery] = useState('')
  const [limit, setLimit] = useState(PAGE)
  const [genOpen, setGenOpen] = useState(false)
  const [toDelete, setToDelete] = useState<PassageSummary | null>(null)

  const byId = useMemo(() => new Map(lib.passages.map((p) => [p.id, p])), [lib.passages])
  const q = query.trim().toLowerCase()
  const filtered = lib.passages.filter((p) => {
    if (level && p.cefr !== level) return false
    if (category && p.category !== category) return false
    if (status === 'unread' && p.readCount > 0) return false
    if (status === 'read' && p.readCount === 0) return false
    if (status === 'favorites' && !favs.has(p.id)) return false
    if (status === 'ai' && p.source !== 'ai') return false
    if (q && !`${p.title} ${p.topicTags.join(' ')} ${p.summaryVi}`.toLowerCase().includes(q)) return false
    return true
  })
  const continueList = useMemo(() => {
    const seen = new Set<string>()
    return bookmarks(cache)
      .filter((b) => byId.has(b.ref) && !seen.has(b.ref) && seen.add(b.ref))
      .slice(0, 3)
  }, [cache, byId])
  const recommended = lib.recommended.map((id) => byId.get(id)).filter((p): p is PassageSummary => !!p)
  const wpmSeries = [...lib.history].reverse().slice(-14)

  const remove = async (p: PassageSummary) => {
    setToDelete(null)
    await bookDb.deletePassage(p.id).catch(() => undefined)
    reloadAi()
  }

  if (!ai)
    return (
      <Card className="flex items-center gap-3">
        <Spinner /> <span className="text-sm text-muted">Đang mở thư viện…</span>
      </Card>
    )

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2">
        <Stat label="Trình độ đọc" value={lib.level.cefr} hint={`${Math.round(lib.level.score)}/100 tới cấp kế`} />
        <Stat label="Đã đọc" value={lib.stats.completed} hint="lượt hoàn thành" />
        <Stat label="Tốc độ TB" value={lib.stats.averageWpm ?? '—'} hint="từ mỗi phút" />
        <Stat
          label="Độ chính xác"
          value={lib.stats.averageScore === null ? '—' : `${Math.round(lib.stats.averageScore * 100)}%`}
          hint="câu hỏi đọc hiểu"
        />
      </div>
      {aiError && <Notice tone="warning">{aiError}</Notice>}

      {continueList.length > 0 && (
        <Card>
          <div className="mb-1 text-sm font-semibold">Đọc tiếp</div>
          {continueList.map((b) => (
            <Link
              key={b.key}
              to={`/reading/${b.ref}`}
              className="flex min-h-11 items-center gap-2 text-sm active:bg-surface-2"
            >
              <BookMarked className="size-4 shrink-0 text-accent" />
              <span className="truncate">{byId.get(b.ref)?.title ?? b.title}</span>
            </Link>
          ))}
        </Card>
      )}

      {recommended.length > 0 && (
        <>
          <h2 className="px-1 pt-1 text-footnote font-semibold text-muted">Gợi ý cho bạn · {lib.level.cefr}</h2>
          <div className="-mx-4 flex snap-x gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none]">
            {recommended.map((p) => (
              <Link
                key={p.id}
                to={`/reading/${p.id}`}
                className="w-60 shrink-0 snap-start rounded-card border border-line bg-surface p-3 shadow-card active:bg-surface-2"
              >
                <div className="flex items-center gap-1.5 text-caption text-muted">
                  <Chip tone="accent">{p.cefr}</Chip> {CATEGORY_LABEL[p.category]}
                </div>
                <div className="mt-1 line-clamp-2 font-semibold">{p.title}</div>
                <div className="mt-1 flex items-center gap-1 text-caption text-faint">
                  <Clock className="size-3" /> {p.minutes} phút · {p.words} từ
                </div>
              </Link>
            ))}
          </div>
        </>
      )}

      <Button variant="primary" className="w-full" icon={<Wand2 className="size-4" />} onClick={() => setGenOpen(true)}>
        Tạo bài đọc mới bằng AI
      </Button>

      <div className="relative pt-1">
        <Search className="pointer-events-none absolute left-3 top-4 size-5 text-faint" />
        <Input
          type="search"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value)
            setLimit(PAGE)
          }}
          placeholder="Tìm tiêu đề hoặc chủ đề"
          className="pl-10"
          aria-label="Tìm trong thư viện bài đọc"
        />
      </div>
      <ChipRow>
        {STATUS.map(([v, l]) => (
          <FilterChip key={v} active={status === v} onClick={() => setStatus(v)}>
            {l}
          </FilterChip>
        ))}
      </ChipRow>
      <div className="grid grid-cols-2 gap-2">
        <select
          aria-label="Trình độ"
          className={SELECT}
          value={level}
          onChange={(e) => setLevel(e.target.value as Cefr | '')}
        >
          <option value="">Mọi cấp</option>
          {CEFR_LEVELS.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
        <select
          aria-label="Thể loại"
          className={SELECT}
          value={category}
          onChange={(e) => setCategory(e.target.value as ReadingPassage['category'] | '')}
        >
          <option value="">Mọi thể loại</option>
          {CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {CATEGORY_LABEL[c]}
            </option>
          ))}
        </select>
      </div>

      {filtered.length === 0 ? (
        <Empty icon={<BookOpen className="size-8" />}>
          Không có bài phù hợp. Bỏ bớt bộ lọc hoặc tạo bài mới bằng AI.
        </Empty>
      ) : (
        <Card className="divide-y divide-line p-0">
          {filtered.slice(0, limit).map((p) => (
            <div key={p.id} className="flex items-center">
              <button
                type="button"
                onClick={() => navigate(`/reading/${p.id}`)}
                className="min-h-16 min-w-0 flex-1 px-4 py-2.5 text-left active:bg-surface-2"
              >
                <div className="flex items-center gap-1.5 text-caption text-muted">
                  <Chip tone="accent">{p.cefr}</Chip>
                  <span className="truncate">{CATEGORY_LABEL[p.category]}</span>
                  {p.source === 'ai' && <Chip>AI</Chip>}
                  {favs.has(p.id) && <Star className="size-3.5 fill-warning text-warning" />}
                </div>
                <div className="mt-0.5 truncate font-medium">{p.title}</div>
                <div className="text-caption text-faint">
                  {p.minutes} phút · {p.words} từ
                  {p.readCount > 0 &&
                    ` · đã đọc ${p.readCount} lần${p.bestScore !== null ? ` · tốt nhất ${Math.round(p.bestScore * 100)}%` : ''}`}
                </div>
              </button>
              {p.source === 'ai' && (
                <button
                  type="button"
                  aria-label="Xoá bài đọc AI"
                  onClick={() => setToDelete(p)}
                  className="inline-flex size-11 shrink-0 items-center justify-center text-muted active:bg-surface-2"
                >
                  <Trash2 className="size-4" />
                </button>
              )}
            </div>
          ))}
        </Card>
      )}
      {filtered.length > limit && (
        <Button className="w-full" onClick={() => setLimit((l) => l + PAGE)}>
          Xem thêm ({filtered.length - limit} bài)
        </Button>
      )}

      <h2 className="px-1 pt-2 text-footnote font-semibold text-muted">Lịch sử đọc</h2>
      {lib.history.length === 0 ? (
        <Empty>Chưa có bài nào. Đọc xong một bài và trả lời câu hỏi để thấy tốc độ đọc ở đây.</Empty>
      ) : (
        <Card>
          {wpmSeries.length > 1 && (
            <>
              <div className="mb-1 flex items-center text-sm font-semibold">
                <span className="flex-1">Tốc độ đọc (từ/phút)</span>
                <HelpButton title="Từ mỗi phút (WPM)">
                  <p>
                    Số từ bạn đọc được trong một phút. Người bản ngữ đọc khoảng 200–250 từ/phút; người học B1 thường
                    100–150. Đọc chậm mà hiểu đúng tốt hơn đọc nhanh mà sai.
                  </p>
                </HelpButton>
              </div>
              <BarChart
                height={80}
                data={wpmSeries.map((h) => ({ label: shortDate(h.createdAt), value: h.wpm }))}
                showEvery={3}
              />
            </>
          )}
          <ul className="mt-2 divide-y divide-line">
            {lib.history.slice(0, 8).map((h) => (
              <li key={h.key}>
                <Link to={`/reading/${h.passageId}`} className="flex min-h-11 items-center gap-2 py-1.5 text-sm">
                  <span className="min-w-0 flex-1 truncate">{byId.get(h.passageId)?.title ?? h.passageId}</span>
                  <span className="text-caption text-muted">
                    {h.wpm} từ/ph · {h.quizCorrect}/{h.quizTotal} · {shortDate(h.createdAt)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <GenerateSheet
        open={genOpen}
        onClose={() => setGenOpen(false)}
        level={lib.level.cefr}
        taken={new Set(lib.passages.map((p) => p.id))}
        avoid={lib.passages.filter((p) => p.source === 'ai').map((p) => p.title)}
        onCreated={(id) => {
          reloadAi()
          navigate(`/reading/${id}`)
        }}
      />
      <Sheet open={!!toDelete} onClose={() => setToDelete(null)} title="Xoá bài đọc AI này?">
        <p className="text-sm text-muted">
          “{toDelete?.title}” sẽ bị xoá khỏi máy này. Lịch sử đọc của bài vẫn được giữ.
        </p>
        <div className="mt-4 grid grid-cols-2 gap-2">
          <Button onClick={() => setToDelete(null)}>Huỷ</Button>
          <Button variant="danger" onClick={() => toDelete && void remove(toDelete)}>
            Xoá
          </Button>
        </div>
      </Sheet>
      <FavoriteHint />
    </div>
  )
}

function FavoriteHint() {
  return <p className="px-1 text-caption text-faint">Mẹo: bấm ngôi sao trong bài đọc để thêm vào Yêu thích.</p>
}

const TOPIC_IDEAS = ['travel', 'health', 'technology', 'environment', 'work', 'education', 'food', 'sports']

function GenerateSheet({
  open,
  onClose,
  level,
  taken,
  avoid,
  onCreated,
}: {
  open: boolean
  onClose: () => void
  level: Cefr
  taken: Set<string>
  avoid: string[]
  onCreated: (id: string) => void
}) {
  const [cefr, setCefr] = useState<Cefr>(level)
  const [category, setCategory] = useState<ReadingPassage['category']>('article')
  const [topic, setTopic] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const generate = async () => {
    setBusy(true)
    setError(null)
    try {
      const data = await generatePassageAi(client, {
        cefr,
        category,
        topic: topic.trim(),
        avoidTitles: avoid.slice(0, 30),
      })
      const now = new Date()
      const passage = aiPassage(data, now, taken)
      await bookDb.putPassage({ passage, createdAt: now.toISOString() })
      onClose()
      onCreated(passage.id)
    } catch (e) {
      setError(e instanceof Error && /kho sách|lưu/i.test(e.message) ? e.message : aiErrorText(e))
    } finally {
      setBusy(false)
    }
  }
  return (
    <Sheet open={open} onClose={onClose} title="Tạo bài đọc bằng AI">
      <div className="space-y-3">
        <div>
          <div className="mb-1 text-sm text-muted">Trình độ</div>
          <div className="grid grid-cols-6 gap-1">
            {CEFR_LEVELS.map((c) => (
              <FilterChip key={c} active={cefr === c} onClick={() => setCefr(c)}>
                {c}
              </FilterChip>
            ))}
          </div>
        </div>
        <label className="block">
          <span className="mb-1 block text-sm text-muted">Thể loại</span>
          <select
            className={SELECT}
            value={category}
            onChange={(e) => setCategory(e.target.value as ReadingPassage['category'])}
          >
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {CATEGORY_LABEL[c]}
              </option>
            ))}
          </select>
        </label>
        <Input
          label="Chủ đề (không bắt buộc)"
          value={topic}
          maxLength={120}
          onChange={(e) => setTopic(e.target.value)}
          placeholder="ví dụ: remote work"
        />
        <div className="flex flex-wrap gap-1.5">
          {TOPIC_IDEAS.map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTopic(t)}
              className="h-9 rounded-full bg-surface-2 px-3 text-sm text-muted"
            >
              {t}
            </button>
          ))}
        </div>
        {error && <Notice tone="danger">{error}</Notice>}
        <p className="text-caption text-faint">
          Bài AI lưu trên máy này (không đồng bộ sang máy khác), dùng 1 lượt AI.
        </p>
        <Button
          variant="primary"
          size="lg"
          className="w-full"
          loading={busy}
          icon={<Wand2 className="size-4" />}
          onClick={() => void generate()}
        >
          Tạo bài
        </Button>
      </div>
    </Sheet>
  )
}

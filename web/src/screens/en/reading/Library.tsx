// Phiêu lưu đọc (LibraryPage của desktop): bài có sẵn + bài AI, đọc tiếp, gợi ý, lọc, lịch sử; tab Sách của tôi
import { BookOpen, Star, Trash2, Wand2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { CEFR_LEVELS, type Cefr, type ReadingPassage } from '@shared/content'
import { aboveLevel, continueLabel, topicLabel } from '@shared/library'
import { needsNetwork, useOnline } from '@shared/useOnline'
import { ContinueCard, LibraryHeader, LibraryRow } from '../../../components/Library'
import { usePageTitle } from '../../../components/Page'
import {
  BarChart,
  Button,
  Card,
  Empty,
  IconButton,
  Input,
  ListCard,
  LoadingState,
  Notice,
  Segmented,
  Sheet,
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
import { FilterChip, HelpButton, shortDate } from '../vocab/parts'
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
  'h-11 w-full min-w-0 rounded-control border border-line bg-surface-2 px-2 text-body-lg text-text outline-none focus:border-accent'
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

// Dòng phụ của một bài đọc: thể loại · chủ đề · thời lượng (· AI)
const passageMeta = (p: PassageSummary) =>
  [
    CATEGORY_LABEL[p.category],
    p.topicTags[0] ? topicLabel(p.topicTags[0]) : '',
    `${p.minutes} phút`,
    p.source === 'ai' ? 'AI' : '',
  ]
    .filter(Boolean)
    .join(' · ')

function Passages() {
  const navigate = useNavigate()
  // Tạo bài cần AI: ngoại tuyến thì khóa nút và ghi lý do (PLAN 3.7)
  const net = needsNetwork(useOnline())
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
  // Thẻ đầu thư viện (PLAN UX 4.5): bài đang đọc dở trước, không có thì 1–3 bài gợi ý đúng trình độ
  const resume = continueList.map((b) => byId.get(b.ref)).filter((p): p is PassageSummary => !!p)
  const pickMode: 'continue' | 'suggest' = resume.length ? 'continue' : 'suggest'
  const picked = (resume.length ? resume : recommended).slice(0, 3)
  const filterCount = [level, category].filter(Boolean).length
  const browsing = status === 'all' && !q && filterCount === 0
  // Bài đã gợi ý ở thẻ đầu không lặp lại ở đầu danh sách khi đang xem tất cả (p-en-a-17)
  const listed = browsing ? filtered.filter((p) => !picked.some((x) => x.id === p.id)) : filtered

  const remove = async (p: PassageSummary) => {
    setToDelete(null)
    await bookDb.deletePassage(p.id).catch(() => undefined)
    reloadAi()
  }

  if (!ai) return <LoadingState label="Đang mở thư viện…" />

  const [first, ...rest] = picked
  return (
    <div className="space-y-3">
      <LibraryHeader
        continueCard={
          first && (
            <ContinueCard
              label={continueLabel(pickMode, lib.level.cefr)}
              title={first.title}
              meta={passageMeta(first)}
              action={pickMode === 'continue' ? 'Đọc tiếp' : 'Đọc bài này'}
              icon={<BookOpen className="size-5" />}
              onAction={() => navigate(`/reading/${first.id}`)}
              more={rest.map((p) => ({
                key: p.id,
                title: p.title,
                meta: passageMeta(p),
                onOpen: () => navigate(`/reading/${p.id}`),
              }))}
              testId="reading-continue"
            />
          )
        }
        stats={[
          { label: 'Trình độ đọc', value: lib.level.cefr, tone: 'accent' },
          { label: 'Đã đọc', value: lib.stats.completed },
          { label: 'Từ/phút', value: lib.stats.averageWpm ?? '—' },
          {
            label: 'Đúng',
            value: lib.stats.averageScore === null ? '—' : `${Math.round(lib.stats.averageScore * 100)}%`,
          },
        ]}
        notice={aiError ? <Notice tone="warning">{aiError}</Notice> : undefined}
        search={{
          value: query,
          onChange: (v) => {
            setQuery(v)
            setLimit(PAGE)
          },
          placeholder: 'Tìm tiêu đề hoặc chủ đề',
          label: 'Tìm trong thư viện bài đọc',
        }}
        filter={{
          title: 'Lọc bài đọc',
          active: filterCount > 0,
          count: filterCount,
          onClear: () => {
            setLevel('')
            setCategory('')
          },
          resultText: `Xem ${filtered.length} bài`,
          testId: 'reading-filter',
          children: (
            <>
              <label className="block">
                <span className="mb-1.5 block text-footnote text-muted">Trình độ</span>
                <select className={SELECT} value={level} onChange={(e) => setLevel(e.target.value as Cefr | '')}>
                  <option value="">Mọi cấp</option>
                  {CEFR_LEVELS.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="mb-1.5 block text-footnote text-muted">Thể loại</span>
                <select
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
              </label>
            </>
          ),
        }}
        chips={{
          value: status,
          options: STATUS.map(([value, label]) => ({ value, label })),
          onChange: setStatus,
          label: 'Trạng thái',
        }}
        listTitle={browsing ? `Bài khác (${listed.length})` : `Bài đọc (${listed.length})`}
        listNote={net.note}
        listAction={
          <Button
            variant="ghost"
            size="sm"
            icon={<Wand2 className="size-4" />}
            onClick={() => setGenOpen(true)}
            disabled={net.disabled}
            title={net.title}
            data-testid="reading-generate"
          >
            Tạo bằng AI
          </Button>
        }
      />

      {listed.length === 0 ? (
        <Empty icon={<BookOpen className="size-8" />}>
          Không có bài phù hợp. Bỏ bớt bộ lọc hoặc tạo bài mới bằng AI.
        </Empty>
      ) : (
        <ListCard>
          {listed.slice(0, limit).map((p) => (
            <LibraryRow
              key={p.id}
              title={p.title}
              cefr={p.cefr}
              above={aboveLevel(p.cefr, lib.level.cefr)}
              meta={passageMeta(p)}
              status={
                p.readCount > 0
                  ? {
                      label: p.bestScore !== null ? `Tốt nhất ${Math.round(p.bestScore * 100)}%` : 'Đã đọc',
                      tone: 'success',
                    }
                  : null
              }
              onOpen={() => navigate(`/reading/${p.id}`)}
              trailing={
                <>
                  {favs.has(p.id) && <Star className="size-4 fill-warning text-warning" aria-label="Yêu thích" />}
                  {p.source === 'ai' && (
                    <IconButton
                      label="Xóa bài đọc AI"
                      icon={<Trash2 className="size-4" />}
                      onClick={() => setToDelete(p)}
                    />
                  )}
                </>
              }
            />
          ))}
        </ListCard>
      )}
      {listed.length > limit && (
        <Button className="w-full" onClick={() => setLimit((l) => l + PAGE)}>
          Xem thêm ({listed.length - limit} bài)
        </Button>
      )}

      <h2 className="px-1 pt-2 text-footnote font-semibold text-muted">Lịch sử đọc</h2>
      {lib.history.length === 0 ? (
        <Empty>Chưa có bài nào. Đọc xong một bài và trả lời câu hỏi để thấy tốc độ đọc ở đây.</Empty>
      ) : (
        <Card>
          {wpmSeries.length > 1 && (
            <>
              <div className="mb-1 flex items-center text-body font-semibold">
                <span className="flex-1">Tốc độ đọc (từ/phút)</span>
                <HelpButton title="Tốc độ đọc">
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
                <Link to={`/reading/${h.passageId}`} className="flex min-h-11 items-center gap-2 py-1.5 text-body">
                  <span className="min-w-0 flex-1 truncate">{byId.get(h.passageId)?.title ?? h.passageId}</span>
                  <span className="text-caption text-muted">
                    {h.wpm} từ/phút · {h.quizCorrect}/{h.quizTotal} · {shortDate(h.createdAt)}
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
      <Sheet open={!!toDelete} onClose={() => setToDelete(null)} title="Xóa bài đọc AI này?">
        <p className="text-body text-muted">
          “{toDelete?.title}” sẽ bị xóa khỏi máy này. Lịch sử đọc của bài vẫn được giữ.
        </p>
        <div className="mt-4 grid grid-cols-2 gap-2">
          <Button onClick={() => setToDelete(null)}>Huỷ</Button>
          <Button variant="danger" onClick={() => toDelete && void remove(toDelete)}>
            Xóa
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
          <div className="mb-1 text-body text-muted">Trình độ</div>
          <div className="grid grid-cols-6 gap-1">
            {CEFR_LEVELS.map((c) => (
              <FilterChip key={c} active={cefr === c} onClick={() => setCefr(c)}>
                {c}
              </FilterChip>
            ))}
          </div>
        </div>
        <label className="block">
          <span className="mb-1 block text-body text-muted">Thể loại</span>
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
              className="min-h-11 rounded-full bg-surface-2 px-3 text-body text-muted"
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

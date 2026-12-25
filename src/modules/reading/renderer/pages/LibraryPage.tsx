// Thư viện Reading Adventure (PLAN UX 4.5): Đọc tiếp / Gợi ý theo trình độ đọc → số liệu một dòng → sách riêng →
// bộ lọc → danh sách (trình độ của người học lên trước) → lịch sử
import { BookOpen, Clock, Play, Search, Sparkles, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { CEFR_LEVELS, type Cefr, type ReadingPassage } from '@shared/content'
import {
  AiBadge,
  ContinueCard,
  FavoriteButton,
  LibraryCard,
  LibraryHeader,
  aboveLevel,
  continueLabel,
} from '@/components/learning'
import {
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  FilterBar,
  FilterChips,
  IconButton,
  Input,
  LoadingBlock,
  Section,
  Select,
} from '@/components/ui'
import { SectionTabs } from '@/components/shell/SectionTabs'
import { useFormat, useL, useTx } from '@/i18n'
import { api, toApiError, useApi } from '@/lib/api'
import { useApp, useLang } from '@/lib/store'
import type { PassageSummary } from '../../contract'
import { BooksSection } from '../components/BooksSection'
import { GenerateModal } from '../components/GenerateModal'
import { CATEGORIES, CATEGORY_META, CategoryCover, formatClock, Sparkline } from '../components/shared'

const RANK: readonly Cefr[] = CEFR_LEVELS
// Khoảng cách tới trình độ người học: đúng cấp trước, rồi cao hơn một bậc, thấp hơn một bậc… (như luật gợi ý)
const levelDistance = (c: Cefr, level: Cefr) => {
  const d = RANK.indexOf(c) - RANK.indexOf(level)
  return d >= 0 ? d * 2 - (d > 0 ? 1 : 0) : -d * 2
}

type StatusFilter = 'all' | 'unread' | 'read' | 'favorites' | 'ai'

// Thư viện bài đọc: gợi ý, sách riêng, bộ lọc, lịch sử
export default function LibraryPage() {
  const L = useL()
  const tx = useTx()
  const fmt = useFormat()
  const navigate = useNavigate()
  const lang = useLang()
  const toast = useApp((s) => s.toast)
  const lib = useApi('reading:library', undefined)
  const history = useApi('reading:history', { limit: 30 })
  const favorites = useApi('library:favorites', { kind: 'reading' })
  const bookmarks = useApi('library:bookmarks', { kind: 'reading' })
  const [status, setStatus] = useState<StatusFilter>('all')
  const [level, setLevel] = useState<Cefr | 'all'>('all')
  const [category, setCategory] = useState<ReadingPassage['category'] | 'all'>('all')
  const [query, setQuery] = useState('')
  const [genOpen, setGenOpen] = useState(false)
  const [toDelete, setToDelete] = useState<PassageSummary | null>(null)

  const favSet = useMemo(() => new Set((favorites.data ?? []).map((f) => f.ref)), [favorites.data])
  const passages = useMemo(() => lib.data?.passages ?? [], [lib.data])
  const byId = useMemo(() => new Map(passages.map((p) => [p.id, p])), [passages])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    const list = passages.filter((p) => {
      if (level !== 'all' && p.cefr !== level) return false
      if (category !== 'all' && p.category !== category) return false
      if (status === 'unread' && p.readCount > 0) return false
      if (status === 'read' && p.readCount === 0) return false
      if (status === 'favorites' && !favSet.has(p.id)) return false
      if (status === 'ai' && p.source !== 'ai') return false
      if (q && !`${p.title} ${p.topicTags.join(' ')} ${p.summaryVi}`.toLowerCase().includes(q)) return false
      return true
    })
    // Mọi cấp: bài đúng trình độ đọc lên trước (d-en-receptive-20), giữ thứ tự gốc trong cùng một cấp
    const mine = lib.data?.readingLevel
    if (level !== 'all' || !mine) return list
    return list
      .map((p, i) => ({ p, i, d: levelDistance(p.cefr, mine) }))
      .sort((x, y) => x.d - y.d || x.i - y.i)
      .map((x) => x.p)
  }, [passages, level, category, status, query, favSet, lib.data?.readingLevel])

  const continueList = useMemo(() => {
    const seen = new Set<string>()
    return (bookmarks.data ?? []).filter((b) => byId.has(b.ref) && !seen.has(b.ref) && seen.add(b.ref)).slice(0, 3)
  }, [bookmarks.data, byId])

  const deleteGenerated = async (p: PassageSummary) => {
    setToDelete(null)
    try {
      await api('reading:deleteGenerated', { id: p.id })
      toast({ kind: 'success', title: L('Passage deleted', 'Đã xóa bài đọc') })
      void lib.reload()
    } catch (err) {
      toast({ kind: 'error', title: toApiError(err).message })
    }
  }

  if (lib.error)
    return (
      <div data-testid="page-reading">
        <SectionTabs section="skills" />
        <ErrorState error={lib.error} onRetry={lib.reload} />
      </div>
    )

  const data = lib.data
  const recommended = (data?.recommended ?? []).map((id) => byId.get(id)).filter((p): p is PassageSummary => !!p)
  const wpmSeries = [...(history.data ?? [])].reverse().map((h) => h.wpm)

  // Thẻ đầu: bài đang đọc dở (đánh dấu chỗ đọc) trước, không có thì bài gợi ý hợp trình độ đọc
  const continuing = continueList.map((b) => byId.get(b.ref)).filter((p): p is PassageSummary => !!p)
  const mode = continuing.length ? 'continue' : recommended.length ? 'suggest' : 'none'
  const [first, ...rest] = mode === 'continue' ? continuing : recommended
  const passageMeta = (p: PassageSummary) =>
    `${p.cefr} · ${tx(CATEGORY_META[p.category])} · ${L(`${p.minutes} min`, `${p.minutes} phút`)}`

  return (
    <div data-testid="page-reading">
      <LibraryHeader
        top={<SectionTabs section="skills" />}
        header={{
          icon: <BookOpen />,
          title: L('Reading', 'Đọc'),
          subtitle: L(
            'Reading Adventure · Read original stories and articles, tap any word to look it up, then test your understanding.',
            'Phiêu lưu đọc · Đọc truyện và bài viết gốc, bấm vào từ bất kỳ để tra nghĩa, rồi kiểm tra mức hiểu bài.',
          ),
          actions: (
            <Button
              icon={<Sparkles className="size-4" />}
              onClick={() => setGenOpen(true)}
              data-testid="reading-generate"
            >
              {L('New passage with AI', 'Tạo bài bằng AI')}
            </Button>
          ),
        }}
        continueCard={
          data &&
          first && (
            <ContinueCard
              label={continueLabel(mode, data.readingLevel, lang)}
              title={first.title}
              meta={passageMeta(first)}
              action={mode === 'continue' ? L('Keep reading', 'Đọc tiếp') : L('Read this', 'Đọc bài này')}
              icon={<Play className="size-4" />}
              onAction={() => navigate(`/reading/${first.id}`)}
              more={rest.slice(0, 2).map((p) => ({
                key: p.id,
                title: p.title,
                meta: passageMeta(p),
                onOpen: () => navigate(`/reading/${p.id}`),
              }))}
              testId="reading-recommended"
            />
          )
        }
        stats={
          data
            ? [
                { label: L('Reading level', 'Trình độ đọc'), value: data.readingLevel },
                { label: L('Completed', 'Đã đọc'), value: fmt.number(data.stats.completed) },
                {
                  label: L('Average speed', 'Tốc độ trung bình'),
                  value: data.stats.averageWpm
                    ? L(`${data.stats.averageWpm} wpm`, `${data.stats.averageWpm} từ/phút`)
                    : '—',
                },
                {
                  label: L('Quiz accuracy', 'Độ chính xác'),
                  value: data.stats.averageScore !== null ? `${Math.round(data.stats.averageScore * 100)}%` : '—',
                },
              ]
            : undefined
        }
      />

      {!data ? (
        <LoadingBlock rows={4} />
      ) : (
        <>
          <BooksSection />

          <Section title={L('Library', 'Thư viện')}>
            <FilterBar
              search={
                <div className="relative min-w-48 flex-1">
                  <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-faint" />
                  <Input
                    className="pl-9"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder={L('Search title or topic…', 'Tìm tiêu đề hoặc chủ đề…')}
                    aria-label={L('Search the reading library', 'Tìm trong thư viện bài đọc')}
                  />
                </div>
              }
              chips={
                <FilterChips<StatusFilter>
                  value={status}
                  onChange={setStatus}
                  items={[
                    { value: 'all', label: L('All', 'Tất cả'), count: passages.length },
                    { value: 'unread', label: L('Unread', 'Chưa đọc') },
                    { value: 'read', label: L('Read', 'Đã đọc') },
                    { value: 'favorites', label: L('Favorites', 'Yêu thích') },
                    { value: 'ai', label: 'AI' },
                  ]}
                />
              }
              selects={[
                <Select
                  key="s0"
                  value={level}
                  onChange={(e) => setLevel(e.target.value as Cefr | 'all')}
                  aria-label={L('Level', 'Trình độ')}
                >
                  <option value="all">{L('All levels', 'Mọi cấp')}</option>
                  {CEFR_LEVELS.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </Select>,
                <Select
                  key="s1"
                  value={category}
                  onChange={(e) => setCategory(e.target.value as ReadingPassage['category'] | 'all')}
                  aria-label={L('Category', 'Thể loại')}
                >
                  <option value="all">{L('All categories', 'Mọi thể loại')}</option>
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {tx(CATEGORY_META[c])}
                    </option>
                  ))}
                </Select>,
              ]}
            />

            {filtered.length === 0 ? (
              <EmptyState
                icon={<BookOpen />}
                title={L('No passages match', 'Không có bài phù hợp')}
                body={L(
                  'Try another filter, or create a new passage with AI.',
                  'Thử bộ lọc khác, hoặc tạo bài mới bằng AI.',
                )}
                action={
                  <Button variant="secondary" icon={<Sparkles className="size-4" />} onClick={() => setGenOpen(true)}>
                    {L('New passage with AI', 'Tạo bài bằng AI')}
                  </Button>
                }
              />
            ) : (
              <div className="grid gap-3 md:grid-cols-2" data-testid="reading-list">
                {filtered.map((p) => (
                  <LibraryCard
                    key={p.id}
                    testId={`reading-item-${p.id}`}
                    title={p.title}
                    cefr={p.cefr}
                    above={aboveLevel(p.cefr, data.readingLevel)}
                    kind={
                      <>
                        {tx(CATEGORY_META[p.category])}
                        {p.source === 'ai' && <AiBadge estimated={false} />}
                      </>
                    }
                    leading={<CategoryCover category={p.category} className="size-16" />}
                    description={p.summaryVi}
                    meta={
                      <span className="inline-flex items-center gap-1">
                        <Clock className="size-3.5" />
                        {L(`${p.minutes} min`, `${p.minutes} phút`)} · {p.words} {L('words', 'từ')}
                      </span>
                    }
                    status={
                      p.readCount > 0
                        ? {
                            label:
                              p.bestScore !== null
                                ? L(
                                    `Best ${Math.round(p.bestScore * 100)}%`,
                                    `Tốt nhất ${Math.round(p.bestScore * 100)}%`,
                                  )
                                : L('Read', 'Đã đọc'),
                          }
                        : null
                    }
                    trailing={
                      <>
                        <FavoriteButton kind="reading" refId={p.id} title={p.title} />
                        {p.source === 'ai' && (
                          <IconButton label={L('Delete passage', 'Xóa bài đọc')} onClick={() => setToDelete(p)}>
                            <Trash2 className="size-4" />
                          </IconButton>
                        )}
                      </>
                    }
                    onOpen={() => navigate(`/reading/${p.id}`)}
                  />
                ))}
              </div>
            )}
          </Section>

          <Section title={L('Recent reading', 'Lịch sử đọc')}>
            {history.error ? (
              <ErrorState error={history.error} compact onRetry={history.reload} />
            ) : !history.data ? (
              <LoadingBlock rows={2} />
            ) : history.data.length === 0 ? (
              <EmptyState
                icon={<Clock />}
                title={L('Nothing read yet', 'Chưa có bài nào')}
                body={L(
                  'Finish a passage and its quiz to see your speed here.',
                  'Hoàn thành một bài và phần câu hỏi để xem tốc độ đọc ở đây.',
                )}
              />
            ) : (
              <Card padding="sm">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                  <span className="text-body text-muted">
                    {L('Reading speed trend (wpm)', 'Xu hướng tốc độ đọc (từ/phút)')}
                  </span>
                  <Sparkline values={wpmSeries} width={220} label={L('Reading speed trend', 'Xu hướng tốc độ đọc')} />
                </div>
                <ul className="divide-y divide-line">
                  {history.data.slice(0, 8).map((h) => (
                    <li key={h.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-body">
                      <button
                        className="font-medium hover:text-accent"
                        onClick={() => navigate(`/reading/${h.passageId}`)}
                      >
                        {h.title}
                      </button>
                      <span className="flex items-center gap-3 text-muted tabular-nums">
                        <span>{L(`${h.wpm} wpm`, `${h.wpm} từ/phút`)}</span>
                        <span>{formatClock(h.seconds)}</span>
                        <span>
                          {h.quizCorrect}/{h.quizTotal}
                        </span>
                        <span className="text-faint">{fmt.relative(h.createdAt)}</span>
                      </span>
                    </li>
                  ))}
                </ul>
              </Card>
            )}
          </Section>
        </>
      )}

      <GenerateModal open={genOpen} onClose={() => setGenOpen(false)} defaultLevel={data?.readingLevel ?? 'A2'} />
      <ConfirmDialog
        open={toDelete !== null}
        danger
        title={L('Delete this AI passage?', 'Xóa bài đọc AI này?')}
        body={L(
          'Its highlights will be deleted too. Reading history is kept.',
          'Các đoạn đánh dấu cũng bị xóa. Lịch sử đọc vẫn được giữ.',
        )}
        confirmLabel={L('Delete', 'Xóa')}
        onConfirm={() => toDelete && void deleteGenerated(toDelete)}
        onCancel={() => setToDelete(null)}
      />
    </div>
  )
}

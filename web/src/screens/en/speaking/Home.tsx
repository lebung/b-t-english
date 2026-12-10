// Trang chủ Phòng nói: lộ trình phát âm, thư viện đề lọc theo dạng, tìm kiếm, lịch sử
import { AudioLines, ChevronRight, Clock, History, Mic, Search } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, Navigate, useSearchParams } from 'react-router-dom'
import { usePageTitle } from '../../../components/Page'
import { Card, Chip, Empty, SectionTitle, cx } from '../../../components/ui'
import { formatClock } from '../../../lib/en-produce/audio'
import {
  KIND_LABEL,
  kindOf,
  pronOverview,
  pronPack,
  type PromptItem,
  type PromptKind,
} from '../../../lib/en-produce/speaking'
import { useApp } from '../../../store'
import { usePrompts } from './actions'
import { AiNote } from './parts'

type Filter = 'all' | PromptKind
const FILTERS: Filter[] = ['all', 'shadowing', 'repeat', 'roleplay', 'real-world', 'challenge', 'ielts', 'scenario']

// Có ?prompt=<id> (link từ trang khác) thì mở thẳng đề đó, không thì trang chủ
export default function HomeRoute() {
  const [params] = useSearchParams()
  const id = params.get('prompt')
  if (id && /^[a-z0-9][a-z0-9-]*$/.test(id)) return <Navigate to={`/speaking/practice/${id}`} replace />
  return <Home />
}

function Home() {
  usePageTitle('Phòng nói')
  const cache = useApp((s) => s.cache)
  const prompts = usePrompts()
  const [filter, setFilter] = useState<Filter>('all')
  const [q, setQ] = useState('')
  const pron = useMemo(() => {
    const pack = pronPack()
    return pack ? pronOverview(pack, cache) : null
  }, [cache])
  const lessons = pron?.modules.flatMap((m) => m.lessons) ?? []
  const done = lessons.filter((l) => l.completed).length

  const count = (f: Filter) => (f === 'all' ? prompts.length : prompts.filter((p) => kindOf(p) === f).length)
  const needle = q.trim().toLowerCase()
  const shown = prompts.filter(
    (p) =>
      (filter === 'all' || kindOf(p) === filter) &&
      (!needle || p.title.toLowerCase().includes(needle) || p.instructionsVi.toLowerCase().includes(needle)),
  )

  return (
    <div className="space-y-3 pb-6">
      <Link to="/speaking/pronunciation" className="block">
        <Card className="flex items-center gap-3 active:bg-surface-2">
          <div className="flex size-12 shrink-0 items-center justify-center rounded-card bg-accent/15 text-accent">
            <AudioLines className="size-6" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-caption font-semibold text-accent">Lộ trình phát âm</div>
            <div className="font-semibold">10 chặng · mọi âm tiếng Anh</div>
            <p className="line-clamp-2 text-caption text-muted">
              Nguyên âm ngắn, TH, V/W, R/L, phụ âm cuối, nối âm, âm schwa – kèm mẹo cho người Việt.
            </p>
          </div>
          <div className="text-right">
            <div className="font-display text-lg font-semibold tabular-nums">
              {done}/{lessons.length || '–'}
            </div>
            <div className="text-caption text-muted">bài</div>
          </div>
        </Card>
      </Link>

      <Link to="/speaking/history" className="flex min-h-11 items-center gap-2 px-1 text-sm text-muted">
        <History className="size-4" /> Lịch sử luyện nói
        <ChevronRight className="ml-auto size-4 text-faint" />
      </Link>

      <SectionTitle>Luyện tập</SectionTitle>
      <label className="relative block">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-faint" />
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Tìm bài luyện…"
          aria-label="Tìm bài luyện"
          className="h-11 w-full rounded-control border border-line bg-surface-2 pl-9 pr-3 text-base text-text outline-none placeholder:text-faint focus:border-b-2 focus:border-b-accent"
        />
      </label>
      <div className="-mx-4 flex gap-1.5 overflow-x-auto px-4 pb-1">
        {FILTERS.map((f) => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            className={cx(
              'min-h-11 shrink-0 rounded-full border px-3 text-sm',
              f === filter ? 'border-accent bg-accent/15 font-semibold text-accent' : 'border-line text-muted',
            )}
          >
            {f === 'all' ? 'Tất cả' : KIND_LABEL[f]} <span className="text-faint">{count(f)}</span>
          </button>
        ))}
      </div>

      {shown.length === 0 ? (
        <Empty icon={<Mic className="size-8" />}>
          Không có bài nào khớp. Thử bỏ bớt từ tìm kiếm hoặc chọn “Tất cả”.
        </Empty>
      ) : (
        <div className="space-y-2">
          {shown.map((p) => (
            <PromptCard key={p.id} p={p} />
          ))}
        </div>
      )}
      {filter === 'scenario' && (
        <p className="px-1 text-caption text-faint">Kịch bản hội thoại chuyển thể từ Cadence (MIT).</p>
      )}
      <AiNote />
    </div>
  )
}

// Thẻ một đề trong thư viện
function PromptCard({ p }: { p: PromptItem }) {
  const needsAi = p.source === 'builtin' && (p.kind === 'roleplay' || p.kind === 'real-world')
  return (
    <Link to={`/speaking/practice/${p.id}`} className="block">
      <Card className="active:bg-surface-2">
        <div className="mb-1.5 flex flex-wrap items-center gap-1">
          <Chip tone="accent">{p.cefr}</Chip>
          <Chip>{KIND_LABEL[kindOf(p)]}</Chip>
          {p.source === 'cadence' && <Chip>Cadence</Chip>}
          {needsAi && <Chip tone="warning">AI</Chip>}
        </div>
        <h3 className="font-semibold leading-snug">{p.title}</h3>
        <p className="mt-0.5 line-clamp-2 text-sm text-muted">{p.scenario?.summary ?? p.instructionsVi}</p>
        <div className="mt-2 flex items-center justify-between text-caption text-faint">
          <span className="inline-flex items-center gap-1">
            <Clock className="size-3.5" />
            {formatClock(p.durationSec)}
            {p.source === 'builtin' && p.sentences.length > 0 && ` · ${p.sentences.length} câu`}
            {p.scenario && ` · ${p.scenario.turns.length} lượt`}
          </span>
          <span className={cx('font-semibold', p.attempts ? 'text-text' : '')}>
            {p.attempts
              ? `${p.bestScore !== null ? `${Math.round(p.bestScore * 100)}% · ` : ''}${p.attempts} lần`
              : 'Mới'}
          </span>
        </div>
      </Card>
    </Link>
  )
}

// Xưởng viết: gợi ý đề theo trình độ viết, lọc theo dạng bài/cấp, tìm kiếm; mở trình soạn hoặc viết tự do
import { History, PenLine, Search, Sparkles, Trophy } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { usePageTitle } from '../../../components/Page'
import { Button, Card, Chip, cx, Empty, Notice, SectionTitle } from '../../../components/ui'
import { CEFR_LEVELS, skillLevel, type Cefr } from '../../../lib/en-produce/learner'
import {
  catalog,
  filterPrompts,
  recommend,
  submissions,
  type TaskType,
  type WritingPromptInfo,
} from '../../../lib/en-produce/writing'
import { useApp } from '../../../store'
import { PROMPTS } from './data'
import { CefrChip, OfflineCheckHelp, TASK_META, TASK_TYPES } from './shared'

export default function Catalog() {
  usePageTitle('Xưởng viết')
  const navigate = useNavigate()
  const cache = useApp((s) => s.cache)
  const [type, setType] = useState<TaskType | 'all'>('all')
  const [level, setLevel] = useState<Cefr | 'all'>('all')
  const [query, setQuery] = useState('')
  const subs = useMemo(() => submissions(cache), [cache])
  const prompts = useMemo(() => catalog(PROMPTS, subs), [subs])
  const writingLevel = skillLevel(cache, 'writing').cefr
  const recommended = useMemo(
    () =>
      recommend(prompts, writingLevel)
        .map((id) => prompts.find((p) => p.id === id))
        .filter((p): p is WritingPromptInfo => !!p),
    [prompts, writingLevel],
  )
  const filtered = useMemo(() => filterPrompts(prompts, { type, level, query }), [prompts, type, level, query])

  return (
    <div className="space-y-1 pb-6">
      <p className="px-1 text-sm text-muted">
        Viết bài, nhận nhận xét chi tiết, tự sửa lỗi và theo dõi điểm số tiến bộ.
      </p>
      <div className="grid grid-cols-2 gap-2 pt-2">
        <Button
          variant="primary"
          className="w-full"
          icon={<PenLine className="size-4" />}
          onClick={() => navigate('/writing/write?free=1')}
        >
          Viết tự do
        </Button>
        <Button className="w-full" icon={<History className="size-4" />} onClick={() => navigate('/writing/history')}>
          Lịch sử{subs.length ? ` (${subs.length})` : ''}
        </Button>
      </div>

      <div className="pt-3">
        <Notice>
          <span className="flex items-start gap-2">
            <Sparkles className="mt-0.5 size-4 shrink-0 text-accent" />
            <span>
              AI nhận xét cần mạng và dùng một lượt AI mỗi bài. Không có mạng bạn vẫn lưu bài và nhận danh sách tự kiểm
              tra ngay trong máy (thay cho LanguageTool của máy tính).
            </span>
          </span>
        </Notice>
      </div>

      {recommended.length > 0 && (
        <>
          <SectionTitle>Gợi ý · trình độ viết {writingLevel}</SectionTitle>
          <div className="space-y-2">
            {recommended.map((p) => (
              <PromptCard key={p.id} p={p} featured />
            ))}
          </div>
        </>
      )}

      <SectionTitle action={<OfflineCheckHelp />}>Tất cả đề bài ({filtered.length})</SectionTitle>
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-faint" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Tìm đề bài…"
          aria-label="Tìm đề bài viết"
          className="h-11 w-full rounded-control border border-line bg-surface-2 pl-9 pr-3 text-base text-text outline-none placeholder:text-faint focus:border-accent"
        />
      </div>
      <FilterRow
        value={type}
        onChange={setType}
        options={[
          { value: 'all', label: 'Mọi dạng' },
          ...TASK_TYPES.map((t) => ({ value: t, label: TASK_META[t].vi })),
        ]}
      />
      <FilterRow
        value={level}
        onChange={setLevel}
        options={[{ value: 'all', label: 'Mọi cấp' }, ...CEFR_LEVELS.map((c) => ({ value: c, label: c }))]}
      />
      {filtered.length === 0 ? (
        <Empty
          icon={<PenLine className="size-8" />}
          action={
            <Button
              onClick={() => {
                setType('all')
                setLevel('all')
                setQuery('')
              }}
            >
              Bỏ lọc
            </Button>
          }
        >
          Không có đề phù hợp. Thử bộ lọc khác hoặc viết tự do.
        </Empty>
      ) : (
        <div className="space-y-2 pt-2">
          {filtered.map((p) => (
            <PromptCard key={p.id} p={p} />
          ))}
        </div>
      )}
    </div>
  )
}

// Hàng chip lọc cuộn ngang
function FilterRow<T extends string>({
  value,
  onChange,
  options,
}: {
  value: T
  onChange: (v: T) => void
  options: { value: T; label: string }[]
}) {
  return (
    <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pt-2 [scrollbar-width:none]">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={o.value === value}
          onClick={() => onChange(o.value)}
          className={cx(
            'min-h-11 min-w-11 shrink-0 rounded-full border px-3 text-sm',
            o.value === value ? 'border-accent bg-accent/15 font-semibold text-accent' : 'border-line text-muted',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

// Thẻ một đề viết
function PromptCard({ p, featured }: { p: WritingPromptInfo; featured?: boolean }) {
  const meta = TASK_META[p.taskType]
  const Icon = meta.icon
  return (
    <Link to={`/writing/write?prompt=${encodeURIComponent(p.id)}`} className="block">
      <Card tone={featured ? 'outline' : null} className="active:bg-surface-2">
        <div className="mb-1.5 flex items-center justify-between gap-2">
          <span className="flex items-center gap-2 text-caption font-semibold text-muted">
            <span className="flex size-7 items-center justify-center rounded-control bg-accent/15 text-accent">
              <Icon className="size-4" />
            </span>
            {meta.vi}
          </span>
          <CefrChip level={p.cefr} />
        </div>
        <h3 className="font-semibold leading-snug">{p.title}</h3>
        <p className="mt-1 line-clamp-2 text-sm text-muted">{p.instructionsVi}</p>
        <div className="mt-2 flex flex-wrap items-center gap-2 text-caption text-faint">
          <span>
            {p.minWords}–{p.maxWords} từ
          </span>
          {meta.timerMinutes && <span>· bấm giờ {meta.timerMinutes} phút</span>}
          {p.attempts > 0 && (
            <Chip tone="success">
              <Trophy className="size-3" />
              {p.bestScore !== null ? `${p.bestScore}/10` : `${p.attempts} lần`}
            </Chip>
          )}
        </div>
      </Card>
    </Link>
  )
}

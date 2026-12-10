// Danh sách bài VOA: Cấp 1 (A1) và Cấp 2 (A2), bài đã học có dấu, nút học tiếp
import { CheckCircle2, ExternalLink, Play, Search } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { usePageTitle } from '../../../components/Page'
import { Button, Card, Chip, Empty, Input, ListCard, ProgressBar, Segmented, cx } from '../../../components/ui'
import { VOA_CREDIT, VOA_SOURCE, voaOverview } from '../../../lib/en-media/voa'
import { useApp } from '../../../store'
import { NAMES } from '@shared/names'

type Filter = 'all' | 'todo' | 'done'

export default function VoaList() {
  usePageTitle(NAMES.english.voa.vi, { back: '/learn' })
  const navigate = useNavigate()
  const cache = useApp((s) => s.cache)
  const data = useMemo(() => voaOverview(cache), [cache])
  const [level, setLevel] = useState<'1' | '2'>(() => (data.next?.level === 2 ? '2' : '1'))
  const [filter, setFilter] = useState<Filter>('all')
  const [query, setQuery] = useState('')
  const lv = data.levels.find((l) => String(l.level) === level) ?? data.levels[0]!
  const q = query.trim().toLowerCase()
  const lessons = lv.lessons.filter(
    (l) =>
      (filter === 'all' || (filter === 'done' ? l.done : !l.done)) &&
      (!q || l.title.toLowerCase().includes(q) || String(l.n) === q),
  )

  return (
    <div className="space-y-3">
      <Card>
        <p className="text-sm text-muted">
          Phim ngắn cho người mới bắt đầu (A1–A2): xem video, đọc lời thoại, học từ mới. Đã học{' '}
          <span className="font-semibold text-text">
            {data.doneCount}/{data.total}
          </span>{' '}
          bài.
        </p>
        {data.next ? (
          <Button
            variant="primary"
            className="mt-3 w-full"
            icon={<Play className="size-4" />}
            onClick={() => navigate(`/voa/${data.next?.id}`)}
            data-testid="voa-continue"
          >
            <span className="truncate">
              Học tiếp: Bài {data.next.n} · {data.next.title}
            </span>
          </Button>
        ) : (
          <p className="mt-2 text-sm font-semibold text-success">Bạn đã học hết các bài. Tuyệt vời!</p>
        )}
      </Card>

      <Segmented
        value={level}
        onChange={setLevel}
        options={data.levels.map((l) => ({
          value: String(l.level) as '1' | '2',
          label: `Cấp ${l.level} · ${l.cefr} (${l.done}/${l.lessons.length})`,
        }))}
      />
      <div className="flex items-center gap-3 px-1">
        <ProgressBar value={lv.done / Math.max(1, lv.lessons.length)} tone="success" className="flex-1" />
        <span className="font-mono text-caption text-muted">
          {lv.done}/{lv.lessons.length}
        </span>
      </div>

      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-faint" />
        <Input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Tìm bài theo tên hoặc số"
          aria-label="Tìm bài"
          className="pl-9"
        />
      </div>
      <div className="flex gap-2">
        {(
          [
            ['all', 'Tất cả'],
            ['todo', 'Chưa học'],
            ['done', 'Đã học'],
          ] as const
        ).map(([v, label]) => (
          <button
            key={v}
            type="button"
            onClick={() => setFilter(v)}
            className={cx(
              'min-h-11 rounded-full border px-3 text-sm',
              filter === v ? 'border-accent bg-accent/15 font-semibold text-accent' : 'border-line text-muted',
            )}
          >
            {label}
          </button>
        ))}
      </div>

      {lessons.length === 0 ? (
        <Empty>Không có bài nào khớp. Thử bỏ bộ lọc hoặc đổi từ khóa tìm kiếm.</Empty>
      ) : (
        <ListCard>
          {lessons.map((l) => (
            <Link
              key={l.id}
              to={`/voa/${l.id}`}
              className="flex min-h-14 items-center gap-3 px-3 py-2.5 active:bg-surface-2"
              data-testid={`voa-lesson-${l.id}`}
            >
              <span
                className={cx(
                  'flex size-9 shrink-0 items-center justify-center rounded-control font-semibold tabular-nums',
                  l.done ? 'bg-success/15 text-success' : 'bg-surface-2',
                )}
              >
                {l.n}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{l.title}</span>
                <span className="text-caption text-muted">{l.keyWords} từ mới</span>
              </span>
              {l.done && <CheckCircle2 className="size-5 shrink-0 text-success" aria-label="Đã học" />}
            </Link>
          ))}
        </ListCard>
      )}

      <p className="flex flex-wrap items-center gap-1 px-1 text-caption text-faint">
        <Chip>Public domain</Chip> {VOA_CREDIT}
        <a
          href={VOA_SOURCE}
          target="_blank"
          rel="noreferrer"
          className="inline-flex min-h-11 items-center gap-1 text-accent"
        >
          learningenglish.voanews.com <ExternalLink className="size-3" />
        </a>
      </p>
    </div>
  )
}

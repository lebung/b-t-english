// Danh sách bài VOA: Cấp 1 (A1) và Cấp 2 (A2), bài đã học có dấu, nút học tiếp
import { CheckCircle2, ExternalLink, Play } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ContinueCard, LibraryHeader } from '../../../components/Library'
import { usePageTitle } from '../../../components/Page'
import { VOA_CREDIT_VI } from '@shared/roomText'
import { Card, Empty, ListCard, Segmented, cx } from '../../../components/ui'
import { VOA_SOURCE, voaOverview } from '../../../lib/en-media/voa'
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

  const next = data.next
  return (
    <div className="space-y-3">
      <LibraryHeader
        continueCard={
          next ? (
            <ContinueCard
              label={data.doneCount ? 'Học tiếp' : 'Bắt đầu'}
              title={`Bài ${next.n} · ${next.title}`}
              meta={`Cấp ${next.level} · ${next.keyWords.length} từ mới · đã học ${data.doneCount}/${data.total} bài`}
              action={data.doneCount ? 'Học tiếp' : 'Học bài đầu tiên'}
              icon={<Play className="size-5" />}
              onAction={() => navigate(`/voa/${next.id}`)}
              testId="voa-list-next"
              actionTestId="voa-continue"
            />
          ) : (
            <Card tone="success">
              <p className="text-body font-semibold text-success">Bạn đã học hết {data.total} bài. Tuyệt vời!</p>
            </Card>
          )
        }
        search={{ value: query, onChange: setQuery, placeholder: 'Tìm bài theo tên hoặc số', label: 'Tìm bài' }}
        chips={{
          value: filter,
          options: [
            { value: 'all', label: 'Tất cả' },
            { value: 'todo', label: 'Chưa học' },
            { value: 'done', label: 'Đã học' },
          ],
          onChange: setFilter,
          label: 'Trạng thái',
        }}
      />
      <Segmented
        value={level}
        onChange={setLevel}
        options={data.levels.map((l) => ({
          value: String(l.level) as '1' | '2',
          label: `Cấp ${l.level} · ${l.cefr} (${l.done}/${l.lessons.length})`,
        }))}
      />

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
        {VOA_CREDIT_VI}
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

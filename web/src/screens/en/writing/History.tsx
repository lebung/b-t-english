// Lịch sử bài viết: thống kê, xu hướng điểm AI, tìm kiếm + lọc, mở kết quả, xóa bài
import { PenLine, Search, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { usePageTitle } from '../../../components/Page'
import { Button, Card, Chip, cx, Empty, SectionTitle, Sheet, Stat } from '../../../components/ui'
import {
  deleteRow,
  historyStats,
  scoreOf,
  submissions,
  submissionTitle,
  type Submission,
} from '../../../lib/en-produce/writing'
import { useApp } from '../../../store'
import { promptById } from './data'
import { CefrChip, fmtDate, ScoreTrend, taskMeta } from './shared'

type Filter = 'all' | 'ai' | 'offline' | 'revised'
const FILTERS: { value: Filter; label: string }[] = [
  { value: 'all', label: 'Tất cả' },
  { value: 'ai', label: 'Có AI chấm' },
  { value: 'offline', label: 'Chưa chấm' },
  { value: 'revised', label: 'Đã tự sửa' },
]

export default function HistoryScreen() {
  usePageTitle('Lịch sử bài viết', { back: '/writing' })
  const navigate = useNavigate()
  const cache = useApp((s) => s.cache)
  const subs = useMemo(() => submissions(cache), [cache])
  const stats = useMemo(() => historyStats(subs), [subs])
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<Filter>('all')
  const [toDelete, setToDelete] = useState<Submission | null>(null)

  const scored = useMemo(
    () =>
      [...subs]
        .reverse()
        .map((s) => ({ score: scoreOf(s), label: fmtDate(s.createdAt) }))
        .filter((p): p is { score: number; label: string } => p.score !== null),
    [subs],
  )
  const list = useMemo(() => {
    const q = query.trim().toLowerCase()
    return subs.filter((s) => {
      if (filter === 'ai' && !s.feedback) return false
      if (filter === 'offline' && s.feedback) return false
      if (filter === 'revised' && s.selfCorrectedText === null) return false
      if (!q) return true
      return `${submissionTitle(s, promptById(s.promptId))} ${s.originalText}`.toLowerCase().includes(q)
    })
  }, [subs, query, filter])

  const remove = (s: Submission) => {
    setToDelete(null)
    const st = useApp.getState()
    st.commit([deleteRow(st.cache, s, new Date())])
  }

  if (!subs.length)
    return (
      <Empty
        icon={<PenLine className="size-8" />}
        action={
          <Button variant="primary" onClick={() => navigate('/writing')}>
            Bắt đầu viết
          </Button>
        }
      >
        Chưa có bài viết. Chọn một đề hoặc viết tự do – bài của bạn (cả bài viết trên máy tính) sẽ hiện ở đây.
      </Empty>
    )

  return (
    <div className="pb-6">
      <div className="grid grid-cols-2 gap-2">
        <Stat label="Số bài" value={stats.total} />
        <Stat label="Số từ đã viết" value={stats.words.toLocaleString('vi-VN')} />
        <Stat
          label="Điểm TB"
          value={stats.avg !== null ? `${stats.avg}/10` : '—'}
          hint={stats.avg === null ? 'cần AI nhận xét' : 'điểm AI'}
        />
        <Stat label="Band IELTS cao nhất" value={stats.bestBand !== null ? stats.bestBand.toFixed(1) : '—'} />
      </div>

      <SectionTitle>Xu hướng điểm</SectionTitle>
      <Card>
        {scored.length === 0 ? (
          <p className="text-body text-muted">Điểm sẽ hiện khi có nhận xét từ AI.</p>
        ) : (
          <ScoreTrend points={scored} />
        )}
      </Card>

      <SectionTitle>Tất cả bài viết ({list.length})</SectionTitle>
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-faint" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Tìm theo đề hoặc nội dung…"
          aria-label="Tìm bài viết"
          className="h-11 w-full rounded-control border border-line bg-surface-2 pl-9 pr-3 text-body-lg text-text outline-none placeholder:text-faint focus:border-accent"
        />
      </div>
      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 py-2 [scrollbar-width:none]">
        {FILTERS.map((f) => (
          <button
            key={f.value}
            type="button"
            aria-pressed={f.value === filter}
            onClick={() => setFilter(f.value)}
            className={cx(
              'min-h-11 shrink-0 rounded-full border px-3 text-body',
              f.value === filter ? 'border-accent bg-accent/15 font-semibold text-accent' : 'border-line text-muted',
            )}
          >
            {f.label}
          </button>
        ))}
      </div>

      {list.length === 0 ? (
        <Empty>Không có bài nào khớp. Thử từ khóa hoặc bộ lọc khác.</Empty>
      ) : (
        <ul className="space-y-2">
          {list.map((s) => {
            const meta = taskMeta(s.taskType)
            const score = scoreOf(s)
            return (
              <li key={s.key}>
                <Card padding="sm" className="flex items-center gap-3">
                  <Link
                    to={`/writing/result/${encodeURIComponent(s.key)}`}
                    className="flex min-w-0 flex-1 items-center gap-3"
                  >
                    <span className="flex size-10 shrink-0 items-center justify-center rounded-control bg-accent/15 text-accent">
                      <meta.icon className="size-5" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-medium">{submissionTitle(s, promptById(s.promptId))}</div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-caption text-faint">
                        <span>{fmtDate(s.createdAt)}</span>·<span>{s.metrics.words} từ</span>
                        {s.selfCorrectedText !== null && <Chip tone="success">Đã tự sửa</Chip>}
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5 text-body">
                      {score !== null ? (
                        <>
                          {s.feedback && <CefrChip level={s.feedback.cefrEstimate} />}
                          <span className="text-body-lg font-semibold tabular-nums">{score}</span>
                        </>
                      ) : (
                        <>
                          <CefrChip level={s.metrics.heuristicCefr} />
                          <Chip>thô</Chip>
                        </>
                      )}
                    </div>
                  </Link>
                  <button
                    type="button"
                    aria-label="Xóa bài viết"
                    onClick={() => setToDelete(s)}
                    className="inline-flex size-11 shrink-0 items-center justify-center rounded-control text-muted active:bg-surface-2"
                  >
                    <Trash2 className="size-4" />
                  </button>
                </Card>
              </li>
            )
          })}
        </ul>
      )}

      <Sheet open={toDelete !== null} onClose={() => setToDelete(null)} title="Xóa bài viết này?">
        <p className="text-body text-muted">
          Bài viết và nhận xét sẽ bị xóa trên mọi thiết bị đã đồng bộ. XP đã nhận vẫn được giữ.
        </p>
        <div className="mt-4 grid grid-cols-2 gap-2">
          <Button onClick={() => setToDelete(null)}>Huỷ</Button>
          <Button variant="danger" onClick={() => toDelete && remove(toDelete)}>
            Xóa
          </Button>
        </div>
      </Sheet>
    </div>
  )
}

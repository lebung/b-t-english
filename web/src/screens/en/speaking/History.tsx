// Lịch sử luyện nói: các phiên đã lưu (mọi máy) kèm số đo và nhận xét AI (như desktop HistoryPage)
import { ChevronDown, Mic, Search } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { speakingTitle } from '@shared/roomText'
import { usePageTitle } from '../../../components/Page'
import { buttonClass, Chip, cx, Empty, Stat } from '../../../components/ui'
import { historySummary, MODE_LABEL, type PromptItem, type SessionView } from '../../../lib/en-produce/speaking'
import { usePrompts, useSessions } from './actions'
import { FeedbackPanel, MetricsPanel } from './parts'

const fmtDate = (iso: string) => {
  const d = new Date(iso)
  return Number.isNaN(d.getTime())
    ? ''
    : `${d.toLocaleDateString('vi-VN', { day: 'numeric', month: 'numeric' })} ${d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}`
}

export default function History() {
  usePageTitle('Lịch sử luyện nói', { back: '/speaking' })
  const sessions = useSessions()
  const prompts = usePrompts()
  const byId = useMemo(() => new Map(prompts.map((p) => [p.id, p])), [prompts])
  const [mode, setMode] = useState<string>('all')
  const [q, setQ] = useState('')
  const [open, setOpen] = useState<string | null>(null)

  const modes = useMemo(() => [...new Set(sessions.map((s) => s.mode))], [sessions])
  const needle = q.trim().toLowerCase()
  const shown = sessions.filter(
    (s) =>
      (mode === 'all' || s.mode === mode) &&
      (!needle ||
        s.transcript.toLowerCase().includes(needle) ||
        s.prompt.toLowerCase().includes(needle) ||
        (byId
          .get(s.promptId ?? '')
          ?.title.toLowerCase()
          .includes(needle) ??
          false)),
  )
  const sum = historySummary(sessions)

  if (!sessions.length)
    return (
      <Empty
        icon={<Mic className="size-8" />}
        action={
          <Link to="/speaking" className={buttonClass('primary')}>
            Bắt đầu luyện nói
          </Link>
        }
      >
        Chưa có lượt luyện nói nào. Chọn một bài ở Phòng nói, ghi âm và lượt đó sẽ hiện ở đây (cả lượt làm trên thiết bị
        khác).
      </Empty>
    )

  return (
    <div className="space-y-3 pb-6">
      <div className="grid grid-cols-3 gap-2">
        <Stat label="Số lượt" value={sum.count} />
        <Stat label="Thời gian nói" value={`${sum.minutes} ph`} />
        <Stat label="Tốc độ TB" value={sum.avgWpm !== null ? sum.avgWpm : '—'} hint="từ/phút" />
      </div>
      <label className="relative block">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-faint" />
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Tìm theo lời nói hoặc tên bài…"
          aria-label="Tìm lượt luyện"
          className="h-11 w-full rounded-control border border-line bg-surface-2 pl-9 pr-3 text-body-lg text-text outline-none placeholder:text-faint"
        />
      </label>
      <div className="-mx-4 flex gap-1.5 overflow-x-auto px-4 pb-1">
        {['all', ...modes].map((m) => (
          <button
            key={m}
            onClick={() => setMode(m)}
            className={cx(
              'min-h-11 shrink-0 rounded-full border px-3 text-body',
              m === mode ? 'border-accent bg-accent/15 font-semibold text-accent' : 'border-line text-muted',
            )}
          >
            {m === 'all' ? 'Tất cả' : (MODE_LABEL[m] ?? m)}
          </button>
        ))}
      </div>

      {shown.length === 0 ? (
        <Empty>Không có lượt nào khớp bộ lọc.</Empty>
      ) : (
        <div className="space-y-2">
          {shown.map((s) => (
            <SessionCard
              key={s.key}
              s={s}
              prompt={byId.get(s.promptId ?? '') ?? null}
              open={open === s.key}
              onToggle={() => setOpen(open === s.key ? null : s.key)}
            />
          ))}
        </div>
      )}
    </div>
  )
}

// Thẻ một phiên, bấm để xem số đo và nhận xét
function SessionCard({
  s,
  prompt,
  open,
  onToggle,
}: {
  s: SessionView
  prompt: PromptItem | null
  open: boolean
  onToggle: () => void
}) {
  return (
    <div className="rounded-card border border-line bg-surface">
      <button className="flex min-h-14 w-full items-start gap-2 px-3 py-2.5 text-left" onClick={onToggle}>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1 text-caption text-muted">
            <span>{fmtDate(s.createdAt)}</span>
            <Chip>{MODE_LABEL[s.mode] ?? s.mode}</Chip>
            {s.feedback && <Chip tone="accent">{s.feedback.cefrEstimate}</Chip>}
          </div>
          <div className="mt-0.5 truncate text-body font-medium">{prompt ? speakingTitle(prompt.title) : s.prompt.split('\n')[0]}</div>
          <div className="truncate text-body text-muted">{s.transcript || '(chưa có chữ nhận dạng)'}</div>
        </div>
        <div className="shrink-0 text-right">
          {s.measured.wordAccuracy !== null && (
            <div className="text-body font-semibold tabular-nums">{Math.round(s.measured.wordAccuracy * 100)}%</div>
          )}
          <div className="text-caption text-muted tabular-nums">{s.measured.speakingSec}s</div>
          <ChevronDown className={cx('ml-auto size-4 text-muted transition', open && 'rotate-180')} />
        </div>
      </button>
      {open && (
        <div className="space-y-3 border-t border-line p-3">
          {s.prompt && <p className="whitespace-pre-wrap text-body text-muted">{s.prompt}</p>}
          <MetricsPanel measured={s.measured} transcript={s.transcript || null} />
          <FeedbackPanel session={s} prompt={prompt} />
        </div>
      )}
    </div>
  )
}

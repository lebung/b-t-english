// "Your books" on the reading library: import an EPUB or .txt book from this PC, continue where you stopped, and
// see how much you have read (chapters, words, time, speed – all books together).
import {
  BellRing,
  BookCheck,
  BookText,
  BookUp,
  CalendarCheck,
  CheckCircle2,
  Clock,
  Flame,
  Gauge,
  Layers,
  Target,
  Trash2,
  type LucideIcon,
} from 'lucide-react'
import { useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Badge,
  Button,
  Card,
  CefrBadge,
  ConfirmDialog,
  IconButton,
  Input,
  ProgressBar,
  ProgressRing,
  Section,
  Toggle,
} from '@/components/ui'
import { useFormat, useL } from '@/i18n'
import { api, toApiError, useApi } from '@/lib/api'
import { useApp } from '@/lib/store'
import type { BookGoal, BookStats, BookSummary } from '../../contract'

/** Same limit as the main process (BOOK_LIMITS.fileBytes). */
const MAX_FILE_BYTES = 30 * 1024 * 1024

const toBase64 = (file: File) =>
  new Promise<string>((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => resolve(String(r.result).split(',')[1] ?? '')
    r.onerror = () => reject(new Error('Không đọc được file.'))
    r.readAsDataURL(file)
  })

export function BooksSection() {
  const L = useL()
  const fmt = useFormat()
  const navigate = useNavigate()
  const toast = useApp((s) => s.toast)
  const books = useApi('reading:books', undefined)
  const stats = useApi('reading:bookStats', undefined)
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [toDelete, setToDelete] = useState<BookSummary | null>(null)

  const onFile = async (file: File | undefined) => {
    if (!file) return
    if (file.size > MAX_FILE_BYTES) {
      toast({ kind: 'error', title: L('The file is larger than 30 MB.', 'File lớn hơn 30 MB.') })
      return
    }
    setBusy(true)
    try {
      const b = await api('reading:importBook', { name: file.name, base64: await toBase64(file) })
      toast({
        kind: 'success',
        title: L(`Added “${b.title}”`, `Đã thêm “${b.title}”`),
        body: L(`${b.chapters} chapters · ${b.words} words`, `${b.chapters} chương · ${b.words} từ`),
      })
      books.reload()
      stats.reload()
      navigate(`/reading/book/${encodeURIComponent(b.id)}`)
    } catch (err) {
      toast({ kind: 'error', title: toApiError(err).message })
    } finally {
      setBusy(false)
      if (input.current) input.current.value = ''
    }
  }

  const remove = async (b: BookSummary) => {
    setToDelete(null)
    try {
      await api('reading:deleteBook', { id: b.id })
      books.reload()
      stats.reload()
    } catch (err) {
      toast({ kind: 'error', title: toApiError(err).message })
    }
  }

  const list = books.data ?? []
  return (
    <Section
      title={L('Your books', 'Sách của bạn')}
      actions={
        <>
          <input
            ref={input}
            type="file"
            accept=".epub,.txt,application/epub+zip,text/plain"
            className="hidden"
            data-testid="book-file-input"
            onChange={(e) => void onFile(e.target.files?.[0])}
          />
          <Button
            size="sm"
            variant="secondary"
            icon={<BookUp className="size-4" />}
            loading={busy}
            onClick={() => input.current?.click()}
            data-testid="book-import"
          >
            {L('Import EPUB / TXT', 'Nhập sách EPUB / TXT')}
          </Button>
        </>
      }
    >
      {list.length === 0 ? (
        <Card className="flex flex-wrap items-center gap-3 p-4 text-sm text-muted" data-testid="books-empty">
          <BookText className="size-5 shrink-0 text-accent" />
          <span className="min-w-0 flex-1">
            {L(
              'Read real books in English: import an EPUB or .txt file (for example a free classic from Project Gutenberg or Standard Ebooks). Tap any word to look it up and save it, select a sentence to have it explained, and track your progress chapter by chapter. Books stay on this PC.',
              'Đọc sách tiếng Anh thật: nhập file EPUB hoặc .txt (ví dụ sách kinh điển miễn phí từ Project Gutenberg hay Standard Ebooks). Bấm vào từ để tra và lưu, bôi đen câu để được giải thích, theo dõi tiến độ từng chương. Sách chỉ lưu trên máy này.',
            )}
          </span>
        </Card>
      ) : (
        <>
          {stats.data && stats.data.chaptersRead > 0 && <BookStatsStrip stats={stats.data} onChange={stats.reload} />}
          <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3" data-testid="books-list">
            {list.map((b) => (
              <Card
                key={b.id}
                interactive
                className="flex flex-col gap-2 p-4"
                onClick={() => navigate(`/reading/book/${encodeURIComponent(b.id)}`)}
                data-testid={`book-card-${b.id}`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="truncate font-display text-lg leading-snug font-semibold" title={b.title}>
                      {b.title}
                    </h3>
                    {b.author && <p className="truncate text-xs text-muted">{b.author}</p>}
                  </div>
                  <IconButton
                    label={L('Delete book', 'Xóa sách')}
                    onClick={(e) => {
                      e.stopPropagation()
                      setToDelete(b)
                    }}
                    onKeyDown={(e) => e.stopPropagation()}
                    className="size-8 shrink-0"
                  >
                    <Trash2 className="size-4" />
                  </IconButton>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
                  <CefrBadge level={b.cefr} />
                  <Badge>{b.format.toUpperCase()}</Badge>
                  <span>
                    {fmt.number(b.words)} {L('words', 'từ')}
                  </span>
                </div>
                <ProgressBar
                  value={b.chaptersDone}
                  max={b.chapters}
                  tone={b.chaptersDone === b.chapters ? 'success' : 'accent'}
                />
                <p className="text-xs text-faint tabular-nums">
                  {L(`${b.chaptersDone}/${b.chapters} chapters read`, `Đã đọc ${b.chaptersDone}/${b.chapters} chương`)}
                  {b.lastOpenedAt ? ` · ${fmt.relative(b.lastOpenedAt)}` : ''}
                </p>
              </Card>
            ))}
          </div>
        </>
      )}
      <ConfirmDialog
        open={toDelete !== null}
        danger
        title={L('Delete this book?', 'Xóa cuốn sách này?')}
        body={L(
          'The book, its reading progress and its highlights are removed from this PC. Saved words and XP stay.',
          'Sách, tiến độ đọc và các đoạn đánh dấu trong sách sẽ bị xóa khỏi máy. Từ đã lưu và XP vẫn giữ nguyên.',
        )}
        confirmLabel={L('Delete', 'Xóa')}
        onConfirm={() => toDelete && void remove(toDelete)}
        onCancel={() => setToDelete(null)}
      />
    </Section>
  )
}

function BookStatsStrip({ stats, onChange }: { stats: BookStats; onChange: () => void }) {
  const L = useL()
  const fmt = useFormat()
  const hours = Math.floor(stats.minutes / 60)
  const mins = stats.minutes % 60
  const time =
    hours > 0
      ? L(`${hours} h ${mins} min`, `${hours} giờ ${mins} phút`)
      : L(`${stats.minutes} min`, `${stats.minutes} phút`)
  const tiles: { icon: LucideIcon; label: string; value: string; sub?: string; testid: string }[] = [
    {
      icon: Layers,
      label: L('Chapters read', 'Chương đã đọc'),
      value: fmt.number(stats.chaptersRead),
      sub:
        stats.chaptersThisWeek > 0
          ? L(`+${stats.chaptersThisWeek} this week`, `+${stats.chaptersThisWeek} tuần này`)
          : undefined,
      testid: 'book-stats-chapters',
    },
    {
      icon: BookText,
      label: L('Words read', 'Từ đã đọc'),
      value: fmt.number(stats.wordsRead),
      sub:
        stats.wordsThisWeek > 0
          ? L(`+${fmt.number(stats.wordsThisWeek)} this week`, `+${fmt.number(stats.wordsThisWeek)} tuần này`)
          : undefined,
      testid: 'book-stats-words',
    },
    { icon: Clock, label: L('Reading time', 'Thời gian đọc'), value: time, testid: 'book-stats-time' },
    {
      icon: Gauge,
      label: L('Average speed', 'Tốc độ trung bình'),
      value: stats.averageWpm !== null ? `${stats.averageWpm} wpm` : '—',
      sub:
        stats.quizTotal > 0
          ? L(
              `quizzes ${Math.round((stats.quizCorrect / stats.quizTotal) * 100)}% correct`,
              `câu hỏi đúng ${Math.round((stats.quizCorrect / stats.quizTotal) * 100)}%`,
            )
          : undefined,
      testid: 'book-stats-speed',
    },
    {
      icon: BookCheck,
      label: L('Books finished', 'Sách đã đọc xong'),
      value: `${stats.booksFinished}/${stats.books}`,
      testid: 'book-stats-finished',
    },
  ]
  return (
    <div className="mb-3 space-y-2" data-testid="book-stats">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
        {tiles.map((t) => (
          <div key={t.testid} className="rounded-xl border border-line bg-surface-2 px-3 py-2" data-testid={t.testid}>
            <div className="flex items-center gap-1.5 text-xs text-muted">
              <t.icon className="size-3.5" />
              {t.label}
            </div>
            <div className="mt-0.5 font-display text-lg font-semibold tabular-nums">{t.value}</div>
            {t.sub && <div className="text-[11px] text-faint">{t.sub}</div>}
          </div>
        ))}
      </div>
      <ReadingDays stats={stats} onChange={onChange} />
    </div>
  )
}

/** The last 14 days as small bars (words of the chapters finished each day) and the reading streak. */
/** The evening nudge that keeps the streak: on/off and its time (Telegram, and Windows when notifications are on). */
function StreakReminder() {
  const L = useL()
  const toast = useApp((s) => s.toast)
  const q = useApi('reading:bookReminder', undefined)
  const [saving, setSaving] = useState(false)
  if (!q.data) return null
  const r = q.data
  const save = async (patch: { enabled: boolean; time?: string; weekly?: boolean }) => {
    setSaving(true)
    try {
      q.setData(await api('reading:setBookReminder', patch))
    } catch (err) {
      toast({ kind: 'error', title: toApiError(err).message })
    } finally {
      setSaving(false)
    }
  }
  return (
    <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px] text-muted" data-testid="book-reminder">
      <BellRing className="size-3.5" />
      <span>{L('Remind me at', 'Nhắc lúc')}</span>
      <Input
        type="time"
        value={r.time}
        disabled={!r.enabled || saving}
        onChange={(e) => {
          if (/^([01]\d|2[0-3]):[0-5]\d$/.test(e.target.value)) void save({ enabled: true, time: e.target.value })
        }}
        className="!h-7 w-32 px-1.5 text-xs"
        aria-label={L('Reminder time', 'Giờ nhắc')}
        data-testid="book-reminder-time"
      />
      <Toggle
        checked={r.enabled}
        label={L('Remind me when my reading streak is at risk', 'Nhắc khi chuỗi ngày đọc sắp đứt')}
        onChange={(v) => void save({ enabled: v })}
      />
      <span
        title={r.telegram ? undefined : L('Connect the Telegram bot in Settings', 'Kết nối bot Telegram trong Cài đặt')}
      >
        {r.telegram ? L('Telegram + Windows', 'Telegram + Windows') : L('Windows only', 'chỉ trên Windows')}
      </span>
      <label className="flex w-full items-center gap-1.5" data-testid="book-weekly">
        <CalendarCheck className="size-3.5" />
        <span>{L('Weekly summary (Sunday 20:00)', 'Tổng kết tuần (CN 20:00)')}</span>
        <Toggle
          checked={r.weekly}
          label={L('Send a summary of my reading week', 'Gửi tổng kết tuần đọc sách')}
          onChange={(v) => void save({ enabled: r.enabled, weekly: v })}
        />
      </label>
    </div>
  )
}

/** Today's progress towards the daily goal, and the goal itself (minutes or chapters a day). */
function DailyGoal({ stats, onChange }: { stats: BookStats; onChange: () => void }) {
  const L = useL()
  const toast = useApp((s) => s.toast)
  const [editing, setEditing] = useState(false)
  const today = stats.days.at(-1) ?? { minutes: 0, chapters: 0 }
  const goal = stats.goal
  const done = goal.kind === 'minutes' ? today.minutes : today.chapters
  const unit = (n: number) =>
    goal.kind === 'minutes' ? L(`${n} min`, `${n} phút`) : L(`${n} ${n === 1 ? 'chapter' : 'chapters'}`, `${n} chương`)
  const save = async (kind: BookGoal['kind'], value: number) => {
    const max = kind === 'minutes' ? 240 : 20
    if (!Number.isInteger(value) || value < 1 || value > max) return
    try {
      await api('reading:setBookGoal', { kind, value })
      onChange()
    } catch (err) {
      toast({ kind: 'error', title: toApiError(err).message })
    }
  }
  return (
    <div className="flex items-center gap-3" data-testid="book-goal" data-met={stats.goalMet ? 'true' : 'false'}>
      <ProgressRing value={done / Math.max(1, goal.value)} size={48} stroke={5}>
        {stats.goalMet ? <CheckCircle2 className="size-5 text-success" /> : <Target className="size-5 text-muted" />}
      </ProgressRing>
      <div className="min-w-0 text-xs">
        <div className="text-muted">{L('Today’s goal', 'Mục tiêu hôm nay')}</div>
        <div className="font-display text-lg font-semibold tabular-nums" data-testid="book-goal-progress">
          {done}/{unit(goal.value)}
        </div>
        {editing ? (
          <div className="mt-1 flex items-center gap-1">
            <Input
              type="number"
              min={1}
              max={goal.kind === 'minutes' ? 240 : 20}
              key={`${goal.kind}:${goal.value}`}
              defaultValue={goal.value}
              onBlur={(e) => void save(goal.kind, Number(e.target.value))}
              onKeyDown={(e) => {
                if (e.key === 'Enter') void save(goal.kind, Number((e.target as HTMLInputElement).value))
              }}
              className="!h-7 w-16 px-1.5 text-xs"
              aria-label={L('Daily goal', 'Mục tiêu mỗi ngày')}
              data-testid="book-goal-value"
            />
            <select
              value={goal.kind}
              onChange={(e) => {
                const kind = e.target.value as BookGoal['kind']
                void save(kind, kind === 'minutes' ? 15 : 1)
              }}
              className="h-7 rounded-md border border-line bg-surface px-1 text-xs"
              aria-label={L('Goal type', 'Loại mục tiêu')}
              data-testid="book-goal-kind"
            >
              <option value="minutes">{L('minutes', 'phút')}</option>
              <option value="chapters">{L('chapters', 'chương')}</option>
            </select>
            <Button size="sm" variant="ghost" onClick={() => setEditing(false)}>
              {L('Done', 'Xong')}
            </Button>
          </div>
        ) : (
          <button
            className="text-faint underline-offset-2 hover:text-text hover:underline"
            onClick={() => setEditing(true)}
            data-testid="book-goal-edit"
          >
            {L(
              `${stats.days.slice(-7).filter((d) => d.met).length}/7 days this week · change`,
              `đạt ${stats.days.slice(-7).filter((d) => d.met).length}/7 ngày tuần này · đổi`,
            )}
          </button>
        )}
      </div>
    </div>
  )
}

function ReadingDays({ stats, onChange }: { stats: BookStats; onChange: () => void }) {
  const L = useL()
  const fmt = useFormat()
  const max = Math.max(1, ...stats.days.map((d) => d.words))
  return (
    <div className="flex flex-wrap items-end gap-x-6 gap-y-2 rounded-xl border border-line bg-surface-2 px-3 py-2">
      <div className="min-w-36" data-testid="book-stats-streak">
        <div className="flex items-center gap-1.5 text-xs text-muted">
          <Flame className={stats.readToday ? 'size-3.5 text-warning' : 'size-3.5 text-faint'} />
          {L('Reading streak', 'Chuỗi ngày đọc')}
        </div>
        <div className="mt-0.5 font-display text-lg font-semibold tabular-nums">
          {L(`${stats.streak} ${stats.streak === 1 ? 'day' : 'days'}`, `${stats.streak} ngày`)}
        </div>
        <div className="text-[11px] text-faint">
          {stats.readToday
            ? L('You read today. Nice!', 'Hôm nay bạn đã đọc. Tốt lắm!')
            : stats.streak > 0
              ? L('Finish a chapter today to keep it.', 'Đọc xong 1 chương hôm nay để giữ chuỗi.')
              : L('Finish a chapter to start one.', 'Đọc xong 1 chương để bắt đầu chuỗi.')}
        </div>
        <StreakReminder />
      </div>
      <DailyGoal stats={stats} onChange={onChange} />
      <div className="min-w-0 flex-1">
        <div className="mb-1 text-xs text-muted">{L('Last 14 days', '14 ngày qua')}</div>
        <div
          className="flex h-12 items-end gap-1"
          role="img"
          aria-label={L('Words read per day in the last 14 days', 'Số từ đọc mỗi ngày trong 14 ngày qua')}
          data-testid="book-stats-days"
        >
          {stats.days.map((d, i) => (
            <div
              key={d.date}
              title={`${fmt.date(d.date, { weekday: 'short', day: 'numeric', month: 'short' })}: ${fmt.number(d.words)} ${L('words', 'từ')} · ${d.minutes} ${L('min', 'phút')}${d.met ? L(' · goal reached', ' · đạt mục tiêu') : ''}`}
              className="flex h-full min-w-0 flex-1 items-end"
            >
              <div
                className={
                  d.words > 0
                    ? d.met
                      ? 'w-full rounded-sm bg-success'
                      : i === stats.days.length - 1
                        ? 'w-full rounded-sm bg-accent'
                        : 'w-full rounded-sm bg-accent/60'
                    : 'w-full rounded-sm bg-surface-3'
                }
                style={{ height: d.words > 0 ? `${Math.max(12, (d.words / max) * 100)}%` : '3px' }}
                data-words={d.words}
                data-met={d.met ? 'true' : undefined}
              />
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

// Sách của tôi (BooksSection của desktop): nhập EPUB/TXT, thống kê đọc, mục tiêu ngày, chuỗi, tuần đọc
import { BookOpen, Flame, Target, Upload } from 'lucide-react'
import { useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { BOOK_GOAL_MAX, type BookGoal } from '@modules/reading/contract'
import { goalLabel, goalProgress, readingWeek } from '@modules/reading/shared/week'
import {
  BarChart,
  Button,
  Card,
  Chip,
  Empty,
  Notice,
  ProgressBar,
  Segmented,
  Sheet,
  Spinner,
  Stat,
} from '../../../components/ui'
import { BookError, parseBook } from '../../../lib/en-core/bookParse'
import { bookDb, bookStats, newBookRecords, sortBooks, summarizeBook } from '../../../lib/en-core/books'
import { HelpButton } from '../vocab/parts'
import { bumpBooks, useBooks } from './hooks'

export function BooksTab() {
  const { data, error } = useBooks()
  const fileRef = useRef<HTMLInputElement>(null)
  const [importing, setImporting] = useState(false)
  const [message, setMessage] = useState<{ tone: 'info' | 'danger'; text: string } | null>(null)
  const [goalOpen, setGoalOpen] = useState(false)
  const stats = useMemo(() => (data ? bookStats(data.books, data.chapters, data.goal, new Date()) : null), [data])
  const books = useMemo(() => (data ? sortBooks(data.books.map((b) => summarizeBook(b, data.chapters))) : []), [data])
  const week = stats ? readingWeek(stats.days) : null
  const today = stats?.days.at(-1)

  const importFile = async (file: File) => {
    setImporting(true)
    setMessage(null)
    try {
      const buf = new Uint8Array(await file.arrayBuffer())
      const parsed = await parseBook(file.name, buf)
      const existing = await bookDb.books()
      const rec = newBookRecords(parsed, existing, new Date())
      await bookDb.add(rec.book, rec.chapters, rec.bodies)
      bumpBooks()
      setMessage({
        tone: 'info',
        text: `Đã nhập “${rec.book.title}”: ${rec.chapters.length} chương, khoảng ${rec.book.words.toLocaleString('vi-VN')} từ, trình độ ước tính ${rec.book.cefr}.${parsed.truncated ? ' Sách quá dài nên chỉ lấy phần đầu.' : ''}`,
      })
    } catch (e) {
      setMessage({
        tone: 'danger',
        text: e instanceof BookError || e instanceof Error ? e.message : 'Không nhập được sách này.',
      })
    } finally {
      setImporting(false)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  if (!data || !stats)
    return (
      <Card className="flex items-center gap-3">
        <Spinner /> <span className="text-sm text-muted">Đang mở kho sách…</span>
      </Card>
    )

  return (
    <div className="space-y-3">
      {error && <Notice tone="danger">{error}</Notice>}
      <input
        ref={fileRef}
        type="file"
        accept=".epub,.txt,application/epub+zip,text/plain"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0]
          if (f) void importFile(f)
        }}
      />

      <Card>
        <div className="flex items-start gap-2">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 text-sm text-muted">
              <Flame className={stats.readToday ? 'size-4 text-warning' : 'size-4 text-faint'} />
              Chuỗi {stats.streak} ngày đọc
            </div>
            <div className="mt-1 text-sm">
              Hôm nay: {today?.minutes ?? 0} phút · {today?.chapters ?? 0} chương / mục tiêu {goalLabel(stats.goal)}
            </div>
            <ProgressBar
              value={today ? goalProgress(stats.goal, today) : 0}
              tone={stats.goalMet ? 'success' : 'accent'}
              className="mt-2"
            />
          </div>
          <Button size="sm" icon={<Target className="size-4" />} onClick={() => setGoalOpen(true)}>
            Mục tiêu
          </Button>
        </div>
        <div className="mt-3">
          <BarChart
            height={70}
            showEvery={2}
            data={stats.days.map((d, i) => ({
              label: i === stats.days.length - 1 ? 'Nay' : d.date.slice(8),
              value: stats.goal.kind === 'minutes' ? d.minutes : d.chapters,
              highlight: d.met,
            }))}
            format={(v) => (stats.goal.kind === 'minutes' ? `${v} phút` : `${v} chương`)}
          />
        </div>
        {week && (
          <p className="mt-2 text-caption text-muted">
            7 ngày qua: {week.chapters} chương, {week.words.toLocaleString('vi-VN')} từ, {week.minutes} phút · đạt mục
            tiêu {week.goalDays}/7 ngày
            {week.prevWords > 0 &&
              ` · ${week.words >= week.prevWords ? 'nhiều' : 'ít'} hơn tuần trước ${Math.abs(week.words - week.prevWords).toLocaleString('vi-VN')} từ`}
          </p>
        )}
      </Card>

      <div className="grid grid-cols-3 gap-2">
        <Stat label="Sách" value={stats.books} hint={`${stats.booksFinished} đọc xong`} />
        <Stat label="Chương đã đọc" value={stats.chaptersRead} hint={`${stats.minutes} phút`} />
        <Stat label="Tốc độ" value={stats.averageWpm ?? '—'} hint="từ/phút" />
      </div>
      {stats.quizTotal > 0 && (
        <p className="px-1 text-caption text-faint">
          Câu hỏi chương: đúng {stats.quizCorrect}/{stats.quizTotal} (
          {Math.round((stats.quizCorrect / stats.quizTotal) * 100)}%)
        </p>
      )}

      <div className="flex items-center gap-2">
        <Button
          variant="primary"
          size="lg"
          className="flex-1"
          icon={<Upload className="size-5" />}
          loading={importing}
          onClick={() => fileRef.current?.click()}
        >
          Nhập sách EPUB hoặc TXT
        </Button>
        <HelpButton title="Nhập sách">
          <p>
            Chọn file .epub hoặc .txt trên điện thoại (ví dụ sách miễn phí từ Project Gutenberg). Sách có DRM (mua từ
            Kindle, Apple Books…) không nhập được.
          </p>
          <p>
            Sách lưu trên máy này (tối đa 40 cuốn, file tới 30 MB), không đồng bộ sang máy khác. Highlight, từ đã lưu,
            XP và chuỗi ngày đọc vẫn đồng bộ với tài khoản.
          </p>
          <p>
            Nhắc đọc buổi tối qua Windows/Telegram chỉ có trên app máy tính. Trên điện thoại, hãy dùng mục tiêu ngày ở
            đây và nhắc nhở của Hôm nay.
          </p>
        </HelpButton>
      </div>
      {message && <Notice tone={message.tone}>{message.text}</Notice>}

      {books.length === 0 ? (
        <Empty icon={<BookOpen className="size-8" />}>
          Chưa có sách nào. Nhập một cuốn EPUB hoặc TXT để đọc từng chương, tra từ khó, làm câu hỏi đọc hiểu và giữ
          chuỗi ngày đọc.
        </Empty>
      ) : (
        <Card className="divide-y divide-line p-0">
          {books.map((b) => (
            <Link
              key={b.id}
              to={`/reading/book/${encodeURIComponent(b.id)}`}
              className="block px-4 py-3 active:bg-surface-2"
            >
              <div className="flex items-center gap-2">
                <span className="min-w-0 flex-1 truncate font-semibold">{b.title}</span>
                <Chip tone="accent">{b.cefr}</Chip>
              </div>
              {b.author && <div className="truncate text-caption text-muted">{b.author}</div>}
              <div className="mt-1.5 flex items-center gap-2">
                <ProgressBar
                  value={b.chapters ? b.chaptersDone / b.chapters : 0}
                  tone={b.chaptersDone >= b.chapters ? 'success' : 'accent'}
                  className="flex-1"
                />
                <span className="text-caption text-muted">
                  {b.chaptersDone}/{b.chapters} chương
                </span>
              </div>
            </Link>
          ))}
        </Card>
      )}

      <GoalSheet
        key={`${stats.goal.kind}-${stats.goal.value}`}
        open={goalOpen}
        goal={stats.goal}
        onClose={() => setGoalOpen(false)}
      />
    </div>
  )
}

function GoalSheet({ open, goal, onClose }: { open: boolean; goal: BookGoal; onClose: () => void }) {
  const [kind, setKind] = useState<BookGoal['kind']>(goal.kind)
  const [value, setValue] = useState(goal.value)
  const max = BOOK_GOAL_MAX[kind]
  const options = kind === 'minutes' ? [5, 10, 15, 20, 30, 45, 60] : [1, 2, 3, 5]
  const save = async () => {
    await bookDb.setGoal({ kind, value: Math.min(max, Math.max(1, value)) }).catch(() => undefined)
    bumpBooks()
    onClose()
  }
  return (
    <Sheet open={open} onClose={onClose} title="Mục tiêu đọc mỗi ngày">
      <div className="space-y-3">
        <Segmented
          value={kind}
          options={[
            { value: 'minutes', label: 'Theo phút' },
            { value: 'chapters', label: 'Theo chương' },
          ]}
          onChange={(k) => {
            setKind(k)
            setValue(k === 'minutes' ? 15 : 1)
          }}
        />
        <div className="flex flex-wrap gap-2">
          {options.map((o) => (
            <button
              key={o}
              type="button"
              aria-pressed={value === o}
              onClick={() => setValue(o)}
              className={
                value === o
                  ? 'h-11 rounded-full border border-accent bg-accent/15 px-4 text-sm font-semibold text-accent'
                  : 'h-11 rounded-full border border-line bg-surface-2 px-4 text-sm text-muted'
              }
            >
              {kind === 'minutes' ? `${o} phút` : `${o} chương`}
            </button>
          ))}
        </div>
        <p className="text-caption text-faint">Chỉ tính chương đọc xong trong sách. Mục tiêu lưu trên máy này.</p>
        <Button variant="primary" size="lg" className="w-full" onClick={() => void save()}>
          Lưu mục tiêu
        </Button>
      </div>
    </Sheet>
  )
}

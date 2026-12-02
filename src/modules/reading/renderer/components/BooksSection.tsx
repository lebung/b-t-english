// "Your books" on the reading library: import an EPUB or .txt book from this PC, continue where you stopped, and
// see how much you have read (chapters, words, time, speed – all books together).
import { BookCheck, BookText, BookUp, Clock, Gauge, Layers, Trash2, type LucideIcon } from 'lucide-react'
import { useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Badge, Button, Card, CefrBadge, ConfirmDialog, IconButton, ProgressBar, Section } from '@/components/ui'
import { useFormat, useL } from '@/i18n'
import { api, toApiError, useApi } from '@/lib/api'
import { useApp } from '@/lib/store'
import type { BookStats, BookSummary } from '../../contract'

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
          {stats.data && stats.data.chaptersRead > 0 && <BookStatsStrip stats={stats.data} />}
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

function BookStatsStrip({ stats }: { stats: BookStats }) {
  const L = useL()
  const fmt = useFormat()
  const hours = Math.floor(stats.minutes / 60)
  const time = hours > 0 ? `${hours} h ${stats.minutes % 60} min` : `${stats.minutes} min`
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
    <div className="mb-3 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5" data-testid="book-stats">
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
  )
}

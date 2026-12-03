// One imported book: its table of contents with per-chapter progress and where to continue, the book's notebook
// (highlights, notes and saved words) and search inside the whole book.
import { ArrowLeft, Bookmark, BookOpen, CheckCircle2, Circle, Layers, PlayCircle, TriangleAlert } from 'lucide-react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { Badge, Button, Card, CefrBadge, cx, ErrorState, LoadingBlock, ProgressBar, Tabs } from '@/components/ui'
import { useFormat, useL } from '@/i18n'
import { useApi } from '@/lib/api'
import { BookNotebookPanel, BookSearchPanel, bookReviewRoute } from '../components/BookNotebook'

type BookTab = 'toc' | 'notes' | 'search'
const isTab = (t: string | null): t is BookTab => t === 'toc' || t === 'notes' || t === 'search'

export default function BookPage() {
  const { id = '' } = useParams()
  const L = useL()
  const fmt = useFormat()
  const navigate = useNavigate()
  const view = useApi('reading:book', { id }, [id])
  const [params, setParams] = useSearchParams()
  const rawTab = params.get('tab')
  const tab: BookTab = isTab(rawTab) ? rawTab : 'toc'
  const setTab = (t: BookTab) => setParams(t === 'toc' ? {} : { tab: t }, { replace: true })
  const back = (
    <Button variant="ghost" icon={<ArrowLeft className="size-4" />} onClick={() => navigate('/reading')}>
      {L('Library', 'Thư viện')}
    </Button>
  )
  if (view.error)
    return (
      <div data-testid="page-reading-book" className="mx-auto max-w-3xl space-y-4">
        {back}
        <ErrorState error={view.error} onRetry={view.reload} />
      </div>
    )
  if (!view.data || view.data.book.id !== id)
    return (
      <div data-testid="page-reading-book" className="mx-auto max-w-3xl">
        <LoadingBlock rows={6} />
      </div>
    )
  const { book, chapters, wordsDue } = view.data
  const open = (idx: number) => navigate(`/reading/book/${encodeURIComponent(book.id)}/${idx}`)
  const finished = book.chaptersDone === book.chapters
  const cont = Math.min(book.lastChapter, book.chapters - 1)

  return (
    <div data-testid="page-reading-book" className="mx-auto max-w-3xl space-y-5">
      {back}
      <Card className="space-y-4">
        <div className="flex items-start gap-4">
          <div className="flex size-14 shrink-0 items-center justify-center rounded-2xl bg-accent/15 text-accent">
            <BookOpen className="size-7" />
          </div>
          <div className="min-w-0 flex-1">
            <h1 className="font-display text-3xl leading-tight font-semibold tracking-tight" data-testid="book-title">
              {book.title}
            </h1>
            {book.author && <p className="mt-1 text-muted">{book.author}</p>}
            <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted">
              <CefrBadge level={book.cefr} />
              <span title={L('Estimated from sentence length and vocabulary', 'Ước tính theo độ dài câu và từ vựng')}>
                {L('estimated level', 'trình độ ước tính')}
              </span>
              <span>·</span>
              <Badge>{book.format.toUpperCase()}</Badge>
              <span>
                {fmt.number(book.words)} {L('words', 'từ')} · {book.chapters} {L('chapters', 'chương')}
              </span>
            </div>
          </div>
        </div>
        <div className="space-y-1">
          <ProgressBar value={book.chaptersDone} max={book.chapters} tone={finished ? 'success' : 'accent'} />
          <p className="text-xs text-muted tabular-nums">
            {L(
              `${book.chaptersDone}/${book.chapters} chapters · ${fmt.number(book.wordsRead)} words read`,
              `${book.chaptersDone}/${book.chapters} chương · đã đọc ${fmt.number(book.wordsRead)} từ`,
            )}
          </p>
        </div>
        {book.truncated && (
          <p className="flex items-center gap-2 rounded-xl bg-warning/10 p-3 text-sm text-warning">
            <TriangleAlert className="size-4 shrink-0" />
            {L('This book is very long: only its first part was imported.', 'Sách rất dài nên chỉ phần đầu được nhập.')}
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          <Button
            variant="primary"
            icon={<PlayCircle className="size-4" />}
            onClick={() => open(cont)}
            data-testid="book-continue"
          >
            {book.chaptersDone === 0 && !book.lastOpenedAt
              ? L('Start reading', 'Bắt đầu đọc')
              : L(`Continue: ${chapters[cont]?.title ?? ''}`, `Đọc tiếp: ${chapters[cont]?.title ?? ''}`)}
          </Button>
          {wordsDue > 0 && (
            <Button
              variant="secondary"
              icon={<Layers className="size-4" />}
              onClick={() => navigate(bookReviewRoute(book.id, book.title))}
              data-testid="book-review"
            >
              {L(`Review ${wordsDue} words from this book`, `Ôn ${wordsDue} từ của sách`)}
            </Button>
          )}
        </div>
      </Card>

      <Tabs
        value={tab}
        onChange={setTab}
        items={[
          { value: 'toc', label: L('Contents', 'Mục lục') },
          { value: 'notes', label: L('Notebook', 'Sổ tay') },
          { value: 'search', label: L('Search in book', 'Tìm trong sách') },
        ]}
      />
      {tab === 'notes' && <BookNotebookPanel bookId={book.id} />}
      {tab === 'search' && <BookSearchPanel bookId={book.id} />}
      {tab === 'toc' && (
        <Card className="p-2">
          <ol className="divide-y divide-line" data-testid="book-chapters">
            {chapters.map((c) => (
              <li key={c.idx}>
                <button
                  className={cx(
                    'flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition hover:bg-surface-2',
                    c.idx === cont && 'bg-accent/5',
                  )}
                  onClick={() => open(c.idx)}
                  data-testid={`book-chapter-${c.idx}`}
                >
                  {c.completedAt ? (
                    <CheckCircle2 className="size-4 shrink-0 text-success" aria-label={L('Read', 'Đã đọc')} />
                  ) : (
                    <Circle className="size-4 shrink-0 text-faint" />
                  )}
                  <span className="min-w-0 flex-1 truncate font-medium">{c.title}</span>
                  {c.position !== null && !c.completedAt && (
                    <span
                      className="flex shrink-0 items-center gap-1 rounded-full bg-accent/10 px-2 py-0.5 text-xs text-accent"
                      title={L(`You stopped at paragraph ${c.position + 1}`, `Bạn dừng ở đoạn ${c.position + 1}`)}
                      data-testid={`book-chapter-pos-${c.idx}`}
                    >
                      <Bookmark className="size-3" />
                      {L(`para ${c.position + 1}`, `đoạn ${c.position + 1}`)}
                    </span>
                  )}
                  <span className="shrink-0 text-xs text-muted tabular-nums">
                    {c.quizTotal ? `${L('quiz', 'câu hỏi')} ${c.quizCorrect}/${c.quizTotal} · ` : ''}
                    {c.wpm ? `${c.wpm} wpm · ` : ''}
                    {fmt.number(c.words)} {L('words', 'từ')}
                  </span>
                </button>
              </li>
            ))}
          </ol>
        </Card>
      )}
    </div>
  )
}

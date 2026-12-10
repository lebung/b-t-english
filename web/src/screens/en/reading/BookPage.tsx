// Một cuốn sách (BookPage + BookNotebook của desktop): mục lục và tiến độ, sổ tay (xuất .md), tìm trong sách, xoá
import { BookOpenCheck, Check, Copy, Search, Share2, Trash2 } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { notebookFileName, notebookMarkdown } from '@modules/reading/shared/notebook'
import { localDateKey } from '@core/dates'
import { usePageTitle } from '../../../components/Page'
import {
  Button,
  Card,
  Chip,
  cx,
  Empty,
  Input,
  Notice,
  ProgressBar,
  Segmented,
  Sheet,
  Spinner,
} from '../../../components/ui'
import {
  bookDb,
  bookNotebook,
  bookWordsDue,
  searchBook,
  summarizeBook,
  type BodyRecord,
} from '../../../lib/en-core/books'
import { deleteHighlightRow, highlightsOf } from '../../../lib/en-core/reading'
import { STATE_LABEL, wordKey } from '../../../lib/en-core/vocab'
import { useApp } from '../../../store'
import { bumpBooks, useBook } from './hooks'
import { HIGHLIGHT_CLASS } from './Text'

type Tab = 'toc' | 'notes' | 'search'

export default function BookPage() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const cache = useApp((s) => s.cache)
  const { data } = useBook(id)
  const [tab, setTab] = useState<Tab>('toc')
  const [bodies, setBodies] = useState<BodyRecord[] | null>(null)
  const [confirm, setConfirm] = useState(false)
  usePageTitle(data?.book.title ?? 'Sách', { back: '/reading?tab=books' })

  // Nội dung chương chỉ cần cho sổ tay và tìm kiếm
  useEffect(() => {
    if ((tab === 'notes' || tab === 'search') && !bodies)
      void bookDb
        .bodies(id)
        .then(setBodies)
        .catch(() => setBodies([]))
  }, [tab, bodies, id])

  const summary = useMemo(() => (data ? summarizeBook(data.book, data.chapters) : null), [data])
  const wordsDue = useMemo(() => bookWordsDue(cache, id, new Date()), [cache, id])

  if (data === undefined)
    return (
      <Card className="flex items-center gap-3">
        <Spinner /> <span className="text-sm text-muted">Đang mở sách…</span>
      </Card>
    )
  if (!data || !summary)
    return (
      <Empty action={<Button onClick={() => navigate('/reading?tab=books')}>Về sách của tôi</Button>}>
        Không tìm thấy sách này trên máy. Sách nhập trên máy tính hoặc máy khác không tự có ở đây.
      </Empty>
    )

  const { book, chapters } = data
  const resume = chapters.find((c) => c.idx === book.lastChapter) ?? chapters[0]
  const remove = async () => {
    const now = new Date()
    const rows = highlightsOf(cache, undefined, `book:${book.id}:`).map((h) => deleteHighlightRow(cache, h.key, now))
    if (rows.length) useApp.getState().commit(rows)
    await bookDb.remove(book.id).catch(() => undefined)
    bumpBooks()
    navigate('/reading?tab=books', { replace: true })
  }

  return (
    <div className="space-y-3">
      <Card>
        <div className="flex items-center gap-1.5">
          <Chip tone="accent">{book.cefr}</Chip>
          <Chip>{book.format.toUpperCase()}</Chip>
          {book.truncated && <Chip tone="warning">đã cắt bớt</Chip>}
        </div>
        <h1 className="mt-2 font-display text-subtitle font-semibold">{book.title}</h1>
        {book.author && <div className="text-sm text-muted">{book.author}</div>}
        <div className="mt-3 flex items-center gap-2">
          <ProgressBar value={book.chapters ? summary.chaptersDone / book.chapters : 0} className="flex-1" />
          <span className="text-caption text-muted">
            {summary.chaptersDone}/{book.chapters} chương
          </span>
        </div>
        <div className="mt-1 text-caption text-faint">
          {summary.wordsRead.toLocaleString('vi-VN')}/{book.words.toLocaleString('vi-VN')} từ đã đọc
        </div>
        {resume && (
          <Link to={`/reading/book/${encodeURIComponent(book.id)}/${resume.idx}`} className="mt-3 block">
            <Button variant="primary" size="lg" className="w-full" icon={<BookOpenCheck className="size-5" />}>
              {summary.chaptersDone || resume.position ? 'Đọc tiếp' : 'Bắt đầu đọc'}: {resume.title.slice(0, 40)}
            </Button>
          </Link>
        )}
        {wordsDue > 0 && (
          <Link to="/review" className="mt-2 flex min-h-11 items-center text-sm text-accent">
            {wordsDue} từ lưu từ sách này đang đến hạn ôn →
          </Link>
        )}
      </Card>

      <Segmented
        value={tab}
        options={[
          { value: 'toc', label: 'Mục lục' },
          { value: 'notes', label: 'Sổ tay' },
          { value: 'search', label: 'Tìm' },
        ]}
        onChange={setTab}
      />

      {tab === 'toc' && (
        <Card className="divide-y divide-line p-0">
          {chapters.map((c) => (
            <Link
              key={c.idx}
              to={`/reading/book/${encodeURIComponent(book.id)}/${c.idx}`}
              className="flex min-h-14 items-center gap-3 px-4 py-2 active:bg-surface-2"
            >
              <span
                className={cx(
                  'flex size-7 shrink-0 items-center justify-center rounded-full text-caption',
                  c.completedAt ? 'bg-success/15 text-success' : 'bg-surface-3 text-muted',
                )}
              >
                {c.completedAt ? <Check className="size-4" /> : c.idx + 1}
              </span>
              <span className="min-w-0 flex-1">
                <span className={cx('block truncate text-sm', c.idx === book.lastChapter && 'font-semibold')}>
                  {c.title}
                </span>
                <span className="block text-caption text-faint">
                  {c.words} từ
                  {c.wpm ? ` · ${c.wpm} từ/ph` : ''}
                  {c.quizTotal !== null ? ` · quiz ${c.quizCorrect}/${c.quizTotal}` : ''}
                  {c.position && !c.completedAt ? ' · đang đọc dở' : ''}
                </span>
              </span>
            </Link>
          ))}
        </Card>
      )}

      {tab === 'notes' &&
        (bodies ? <Notebook bookId={book.id} bodies={bodies} chapters={chapters} summary={summary} /> : <Spinner />)}
      {tab === 'search' && (bodies ? <BookSearch bookId={book.id} bodies={bodies} chapters={chapters} /> : <Spinner />)}

      <Button
        variant="ghost"
        className="w-full text-danger"
        icon={<Trash2 className="size-4" />}
        onClick={() => setConfirm(true)}
      >
        Xoá sách khỏi máy
      </Button>
      <Sheet open={confirm} onClose={() => setConfirm(false)} title="Xoá sách này?">
        <p className="text-sm text-muted">
          Sách, tiến độ chương và các đoạn tô sáng trong sách sẽ bị xoá. Từ đã lưu vào kho từ và XP vẫn được giữ.
        </p>
        <div className="mt-4 grid grid-cols-2 gap-2">
          <Button onClick={() => setConfirm(false)}>Huỷ</Button>
          <Button variant="danger" onClick={() => void remove()}>
            Xoá sách
          </Button>
        </div>
      </Sheet>
    </div>
  )
}

function Notebook({
  bookId,
  bodies,
  chapters,
  summary,
}: {
  bookId: string
  bodies: BodyRecord[]
  chapters: { idx: number; title: string }[]
  summary: ReturnType<typeof summarizeBook>
}) {
  const cache = useApp((s) => s.cache)
  const [status, setStatus] = useState<string | null>(null)
  const nb = useMemo(() => {
    const titles = new Map(chapters.map((c) => [c.idx, c.title]))
    return bookNotebook(
      cache,
      summary,
      bodies.map((b) => ({ idx: b.idx, title: titles.get(b.idx) ?? '', body: b.body })),
      new Date(),
    )
  }, [cache, summary, bodies, chapters])
  const md = () => notebookMarkdown(nb, localDateKey(new Date()))

  const share = async () => {
    const name = notebookFileName(summary.title)
    const file = new File([md()], name, { type: 'text/markdown' })
    try {
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: summary.title })
        return
      }
    } catch {
      return
    }
    // Không chia sẻ được file: tải xuống
    const url = URL.createObjectURL(file)
    const a = document.createElement('a')
    a.href = url
    a.download = name
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 2000)
    setStatus(`Đã lưu ${name}.`)
  }
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(md())
      setStatus('Đã chép sổ tay (Markdown).')
    } catch {
      setStatus('Máy không cho chép. Hãy dùng nút Chia sẻ.')
    }
  }

  if (!nb.notes.length && !nb.words.length)
    return (
      <Empty>
        Sổ tay còn trống. Khi đọc, bật “Tô sáng” để lưu câu hay và ghi chú, hoặc chạm từ để lưu vào kho từ – mọi thứ của
        cuốn sách này sẽ gom ở đây.
      </Empty>
    )
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2">
        <Button icon={<Share2 className="size-4" />} onClick={() => void share()}>
          Chia sẻ .md
        </Button>
        <Button icon={<Copy className="size-4" />} onClick={() => void copy()}>
          Chép Markdown
        </Button>
      </div>
      {status && <Notice tone="info">{status}</Notice>}
      {nb.notes.length > 0 && (
        <Card>
          <div className="mb-2 text-sm font-semibold">Ghi chú và tô sáng ({nb.notes.length})</div>
          <ul className="space-y-3">
            {nb.notes.map((n) => (
              <li key={`${n.passageId}-${n.id}`}>
                <Link to={`/reading/book/${encodeURIComponent(bookId)}/${n.idx}?p=${n.para}`} className="block">
                  <div className="text-caption text-faint">
                    Chương {n.idx + 1}: {n.chapterTitle}
                  </div>
                  <div className={cx('mt-0.5 rounded-control text-sm', HIGHLIGHT_CLASS[n.color])}>{n.text}</div>
                  {n.note && <div className="mt-0.5 text-caption text-accent">{n.note}</div>}
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      )}
      {nb.words.length > 0 && (
        <Card>
          <div className="mb-2 text-sm font-semibold">
            Từ đã lưu ({nb.words.length})
            {nb.wordsDue > 0 && <span className="text-danger"> · {nb.wordsDue} đến hạn</span>}
          </div>
          <ul className="divide-y divide-line">
            {nb.words.map((w) => (
              <li key={`${w.word}-${w.idx}`}>
                <Link
                  to={`/vocab/word/${encodeURIComponent(wordKey(w.word))}`}
                  className="flex min-h-12 items-center gap-2 py-1.5"
                >
                  <span className="min-w-0 flex-1">
                    <span className="font-medium">{w.word}</span>{' '}
                    <span className="text-sm text-muted">{w.meaningVi}</span>
                  </span>
                  <Chip>{STATE_LABEL[w.state]}</Chip>
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  )
}

function BookSearch({
  bookId,
  bodies,
  chapters,
}: {
  bookId: string
  bodies: BodyRecord[]
  chapters: { idx: number; title: string }[]
}) {
  const [q, setQ] = useState('')
  const result = useMemo(() => {
    if (q.trim().length < 2) return null
    const titles = new Map(chapters.map((c) => [c.idx, c.title]))
    return searchBook(
      bodies.map((b) => ({ idx: b.idx, title: titles.get(b.idx) ?? '', body: b.body })),
      q,
    )
  }, [q, bodies, chapters])
  return (
    <div className="space-y-3">
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-3 size-5 text-faint" />
        <Input
          type="search"
          value={q}
          maxLength={80}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Tìm từ hoặc cụm trong cả sách"
          className="pl-10"
          aria-label="Tìm trong sách"
          autoCapitalize="none"
        />
      </div>
      {result &&
        (result.total === 0 ? (
          <Empty>Không thấy “{result.query}” trong sách.</Empty>
        ) : (
          <>
            <div className="px-1 text-caption text-faint">
              {result.total} kết quả trong {result.chapters} chương
              {result.total > result.hits.length ? ` (hiện ${result.hits.length} đầu tiên)` : ''}
            </div>
            <Card className="divide-y divide-line p-0">
              {result.hits.map((h, i) => (
                <Link
                  key={`${h.idx}-${h.para}-${i}`}
                  to={`/reading/book/${encodeURIComponent(bookId)}/${h.idx}?p=${h.para}`}
                  className="block px-4 py-2.5 active:bg-surface-2"
                >
                  <div className="text-caption text-faint">
                    Chương {h.idx + 1}: {h.chapterTitle}
                  </div>
                  <div className="text-sm">
                    {h.before}
                    <mark className="rounded-control bg-warning/30 text-inherit">{h.match}</mark>
                    {h.after}
                  </div>
                </Link>
              ))}
            </Card>
          </>
        ))}
    </div>
  )
}

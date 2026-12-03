// A book's notebook (every highlight, note and saved word, in reading order, with Markdown export) and search
// inside the whole book. Both open the chapter at the right paragraph (`?para=N`).
import { ClipboardCopy, Download, Layers, NotebookPen, Search, SearchX } from 'lucide-react'
import { Fragment, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Badge, Button, Card, cx, EmptyState, ErrorState, Input, LoadingBlock } from '@/components/ui'
import { useL } from '@/i18n'
import { useApi } from '@/lib/api'
import { copyText } from '@/lib/clipboard'
import { useApp } from '@/lib/store'
import type { BookNotebook, BookSavedWord } from '../../contract'
import { downloadText } from '../lib/notebook'
import { notebookFileName, notebookMarkdown } from '../../shared/notebook'
import { HIGHLIGHT_DOT } from './SelectionMenu'

/** The flashcard review limited to the words saved from one book, coming back to its notebook. */
export const bookReviewRoute = (bookId: string, title: string) =>
  `/vocabulary/review?${new URLSearchParams({
    source: `book:${bookId}:`,
    title: title.slice(0, 120),
    back: `/reading/book/${encodeURIComponent(bookId)}?tab=notes`,
  }).toString()}`

/** Route of a chapter opened at one paragraph. */
export const chapterAt = (bookId: string, idx: number, para: number) =>
  `/reading/book/${encodeURIComponent(bookId)}/${idx}?para=${para}`

const STATE_LABEL: Record<BookSavedWord['state'], [string, string]> = {
  new: ['New', 'Mới'],
  learning: ['Learning', 'Đang học'],
  review: ['Reviewing', 'Đang ôn'],
  relearning: ['Relearning', 'Học lại'],
}

const localToday = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export function BookNotebookPanel({ bookId }: { bookId: string }) {
  const L = useL()
  const nb = useApi('reading:bookNotebook', { id: bookId }, [bookId])
  if (nb.error) return <ErrorState error={nb.error} onRetry={nb.reload} />
  if (!nb.data) return <LoadingBlock rows={4} />
  return <Notebook nb={nb.data} L={L} />
}

function Notebook({ nb, L }: { nb: BookNotebook; L: ReturnType<typeof useL> }) {
  const navigate = useNavigate()
  const toast = useApp((s) => s.toast)
  if (!nb.notes.length && !nb.words.length)
    return (
      <EmptyState
        icon={<NotebookPen className="size-6" />}
        title={L('Nothing kept from this book yet', 'Chưa có gì trong sổ tay của cuốn này')}
        body={L(
          'While reading, select text to highlight it or add a note, and save the hard words – they all gather here.',
          'Khi đọc, bôi đen một đoạn để tô sáng hoặc ghi chú, và bấm "Lưu từ khó". Mọi thứ sẽ được gom về đây.',
        )}
      />
    )
  const markdown = () => notebookMarkdown(nb, localToday())
  let chapter = -1
  return (
    <div className="space-y-4" data-testid="book-notebook">
      <div className="flex flex-wrap items-center gap-2">
        <p className="mr-auto text-sm text-muted" data-testid="notebook-summary">
          {L(
            `${nb.notes.length} highlights and notes · ${nb.words.length} saved words`,
            `${nb.notes.length} đoạn tô sáng và ghi chú · ${nb.words.length} từ đã lưu`,
          )}
        </p>
        {nb.wordsDue > 0 && (
          <Button
            size="sm"
            variant="primary"
            icon={<Layers className="size-4" />}
            onClick={() => navigate(bookReviewRoute(nb.book.id, nb.book.title))}
            data-testid="notebook-review"
          >
            {L(`Review ${nb.wordsDue} words from this book`, `Ôn ${nb.wordsDue} từ của sách`)}
          </Button>
        )}
        <Button
          size="sm"
          variant="secondary"
          icon={<ClipboardCopy className="size-4" />}
          onClick={async () => {
            const ok = await copyText(markdown())
            toast(
              ok
                ? { kind: 'success', title: L('Notebook copied as Markdown', 'Đã chép sổ tay (Markdown)') }
                : { kind: 'error', title: L('Could not copy', 'Không chép được') },
            )
          }}
          data-testid="notebook-copy"
        >
          {L('Copy', 'Chép')}
        </Button>
        <Button
          size="sm"
          variant="secondary"
          icon={<Download className="size-4" />}
          onClick={() => downloadText(notebookFileName(nb.book.title), markdown())}
          data-testid="notebook-export"
        >
          {L('Save .md', 'Lưu file .md')}
        </Button>
      </div>

      {nb.notes.length > 0 && (
        <Card className="space-y-1 p-4">
          <h3 className="font-semibold">{L('Highlights and notes', 'Đoạn tô sáng và ghi chú')}</h3>
          <div className="space-y-3">
            {nb.notes.map((n) => {
              const head = n.idx !== chapter
              chapter = n.idx
              return (
                <Fragment key={n.id}>
                  {head && (
                    <p className="pt-2 text-xs font-semibold tracking-wide text-muted uppercase">
                      {L(`Chapter ${n.idx + 1}`, `Chương ${n.idx + 1}`)} · {n.chapterTitle}
                    </p>
                  )}
                  <button
                    className="group flex w-full gap-3 rounded-xl p-2 text-left transition hover:bg-surface-2"
                    onClick={() => navigate(chapterAt(nb.book.id, n.idx, n.para))}
                    title={L('Open at this place', 'Mở đúng chỗ này')}
                    data-testid={`notebook-note-${n.id}`}
                  >
                    <span className={cx('mt-1 w-1 shrink-0 self-stretch rounded-full', HIGHLIGHT_DOT[n.color])} />
                    <span className="min-w-0 flex-1 space-y-1">
                      <span className="line-clamp-4 block text-sm leading-relaxed">“{n.text}”</span>
                      {n.note.trim() && (
                        <span className="block rounded-lg bg-surface-2 px-2 py-1 text-sm text-muted">
                          <NotebookPen className="mr-1 inline size-3.5" />
                          {n.note}
                        </span>
                      )}
                    </span>
                  </button>
                </Fragment>
              )
            })}
          </div>
        </Card>
      )}

      {nb.words.length > 0 && (
        <Card className="p-4">
          <h3 className="mb-2 font-semibold">{L('Saved words', 'Từ đã lưu')}</h3>
          <ul className="divide-y divide-line">
            {nb.words.map((w) => (
              <li key={w.id} className="flex items-start gap-3 py-2" data-testid={`notebook-word-${w.id}`}>
                <div className="min-w-0 flex-1">
                  <p>
                    <span className="font-semibold">{w.word}</span>
                    {w.ipa && <span className="ml-2 text-xs text-muted">{w.ipa}</span>}
                    <span className="ml-2 text-sm">{w.meaningVi}</span>
                  </p>
                  {w.example && <p className="mt-0.5 line-clamp-2 text-xs text-muted italic">{w.example}</p>}
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1 text-xs text-muted">
                  <Badge>{L(...STATE_LABEL[w.state])}</Badge>
                  <span>{L(`ch. ${w.idx + 1}`, `chương ${w.idx + 1}`)}</span>
                </div>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  )
}

export function BookSearchPanel({ bookId }: { bookId: string }) {
  const L = useL()
  const navigate = useNavigate()
  const [text, setText] = useState('')
  const [q, setQ] = useState('')
  useEffect(() => {
    const t = window.setTimeout(() => setQ(text.trim()), 300)
    return () => window.clearTimeout(t)
  }, [text])
  const res = useApi('reading:searchBook', q.length >= 2 ? { id: bookId, q } : null, [bookId, q])
  const data = q.length >= 2 && res.data?.query.toLowerCase() === q.replace(/\s+/g, ' ').toLowerCase() ? res.data : null
  return (
    <div className="space-y-3" data-testid="book-search">
      <form
        className="relative"
        onSubmit={(e) => {
          e.preventDefault()
          setQ(text.trim())
        }}
      >
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" />
        <Input
          autoFocus
          value={text}
          maxLength={80}
          onChange={(e) => setText(e.target.value)}
          placeholder={L('A word or phrase in this book…', 'Từ hoặc cụm từ trong cuốn sách…')}
          className="w-full pl-9"
          aria-label={L('Search in this book', 'Tìm trong sách')}
          data-testid="book-search-input"
        />
      </form>
      {res.error && q.length >= 2 && <ErrorState error={res.error} onRetry={res.reload} />}
      {q.length >= 2 && !data && !res.error && <LoadingBlock rows={3} />}
      {data && data.total === 0 && (
        <EmptyState
          icon={<SearchX className="size-6" />}
          title={L(`No "${data.query}" in this book`, `Không thấy "${data.query}" trong sách`)}
        />
      )}
      {data && data.total > 0 && (
        <>
          <p className="text-sm text-muted" data-testid="book-search-summary">
            {L(`${data.total} matches in ${data.chapters} chapters`, `${data.total} chỗ ở ${data.chapters} chương`)}
            {data.total > data.hits.length &&
              L(` – showing the first ${data.hits.length}`, ` – hiện ${data.hits.length} chỗ đầu`)}
          </p>
          <Card className="p-2">
            <ol className="divide-y divide-line" data-testid="book-search-results">
              {data.hits.map((h, i) => (
                <li key={`${h.idx}:${h.para}:${i}`}>
                  <button
                    className="w-full rounded-xl px-3 py-2 text-left transition hover:bg-surface-2"
                    onClick={() => navigate(chapterAt(bookId, h.idx, h.para))}
                    data-testid={`book-search-hit-${i}`}
                  >
                    <span className="block text-xs text-muted">
                      {L(`Chapter ${h.idx + 1}`, `Chương ${h.idx + 1}`)} · {h.chapterTitle} ·{' '}
                      {L(`paragraph ${h.para + 1}`, `đoạn ${h.para + 1}`)}
                    </span>
                    <span className="text-sm">
                      {h.before}
                      <mark className="rounded bg-amber-400/40 px-0.5 text-text">{h.match}</mark>
                      {h.after}
                    </span>
                  </button>
                </li>
              ))}
            </ol>
          </Card>
        </>
      )}
    </div>
  )
}

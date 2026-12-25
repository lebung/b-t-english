// Sổ tay của sách (highlight, ghi chú, từ đã lưu, xuất Markdown) và tìm trong sách
import { ClipboardCopy, Download, Layers, NotebookPen, Pencil, Search, SearchX, Trash2 } from 'lucide-react'
import { Fragment, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  cx,
  EmptyState,
  ErrorState,
  IconButton,
  Input,
  LoadingBlock,
  Textarea,
} from '@/components/ui'
import { useL } from '@/i18n'
import { api, toApiError, useApi } from '@/lib/api'
import { copyText } from '@/lib/clipboard'
import { useApp } from '@/lib/store'
import type { BookNote, BookNotebook, BookSavedWord } from '../../contract'
import { en } from '../lib/plural'
import { downloadText } from '../lib/notebook'
import { notebookFileName, notebookMarkdown } from '../../shared/notebook'
import { HIGHLIGHT_DOT } from './SelectionMenu'

// Ôn flashcard riêng các từ của một sách
export const bookReviewRoute = (bookId: string, title: string) =>
  `/vocabulary/review?${new URLSearchParams({
    source: `book:${bookId}:`,
    title: title.slice(0, 120),
    back: `/reading/book/${encodeURIComponent(bookId)}?tab=notes`,
  }).toString()}`

// Route mở chương tại một đoạn
export const chapterAt = (bookId: string, idx: number, para: number) =>
  `/reading/book/${encodeURIComponent(bookId)}/${idx}?para=${para}`

// Nhãn trạng thái từ đã lưu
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

// Panel sổ tay của sách
export function BookNotebookPanel({ bookId }: { bookId: string }) {
  const L = useL()
  const nb = useApi('reading:bookNotebook', { id: bookId }, [bookId])
  if (nb.error) return <ErrorState error={nb.error} onRetry={nb.reload} />
  if (!nb.data) return <LoadingBlock rows={4} />
  return <Notebook nb={nb.data} L={L} onChanged={nb.reload} />
}

// Nội dung sổ tay theo chương, kèm xuất Markdown
function Notebook({ nb, L, onChanged }: { nb: BookNotebook; L: ReturnType<typeof useL>; onChanged: () => void }) {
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
        <p className="mr-auto text-body text-muted" data-testid="notebook-summary">
          {L(
            `${en(nb.notes.length, 'highlight or note', 'highlights and notes')} · ${en(nb.words.length, 'saved word')}`,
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
        <Card className="space-y-1" padding="sm">
          <h3 className="font-semibold">{L('Highlights and notes', 'Đoạn tô sáng và ghi chú')}</h3>
          <div className="space-y-3">
            {nb.notes.map((n) => {
              const head = n.idx !== chapter
              chapter = n.idx
              return (
                <Fragment key={n.id}>
                  {head && (
                    <p className="pt-2 text-caption font-semibold text-muted">
                      {L(`Chapter ${n.idx + 1}`, `Chương ${n.idx + 1}`)} · {n.chapterTitle}
                    </p>
                  )}
                  <NoteRow bookId={nb.book.id} note={n} onChanged={onChanged} />
                </Fragment>
              )
            })}
          </div>
        </Card>
      )}

      {nb.words.length > 0 && (
        <Card padding="sm">
          <h3 className="mb-2 font-semibold">{L('Saved words', 'Từ đã lưu')}</h3>
          <ul className="divide-y divide-line">
            {nb.words.map((w) => (
              <li key={w.id} className="flex items-start gap-3 py-2" data-testid={`notebook-word-${w.id}`}>
                <div className="min-w-0 flex-1">
                  <p>
                    <span className="font-semibold">{w.word}</span>
                    {w.ipa && <span className="ml-2 font-mono text-caption text-muted">{w.ipa}</span>}
                    <span className="ml-2 text-body">{w.meaningVi}</span>
                  </p>
                  {w.example && <p className="mt-0.5 line-clamp-2 text-caption text-muted italic">{w.example}</p>}
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1 text-caption text-muted">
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

// Tìm trong cả cuốn sách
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
          action={
            <Button
              onClick={() => {
                setText('')
                setQ('')
              }}
            >
              {L('Clear search', 'Xóa tìm kiếm')}
            </Button>
          }
        />
      )}
      {data && data.total > 0 && (
        <>
          <p className="text-body text-muted" data-testid="book-search-summary">
            {L(
              `${en(data.total, 'match', 'matches')} in ${en(data.chapters, 'chapter')}`,
              `${data.total} chỗ ở ${data.chapters} chương`,
            )}
            {data.total > data.hits.length &&
              L(` – showing the first ${data.hits.length}`, ` – hiện ${data.hits.length} chỗ đầu`)}
          </p>
          <Card padding="sm">
            <ol className="divide-y divide-line" data-testid="book-search-results">
              {data.hits.map((h, i) => (
                <li key={`${h.idx}:${h.para}:${i}`}>
                  <button
                    className="w-full rounded-control px-3 py-2 text-left transition hover:bg-surface-2"
                    onClick={() => navigate(chapterAt(bookId, h.idx, h.para))}
                    data-testid={`book-search-hit-${i}`}
                  >
                    <span className="block text-caption text-muted">
                      {L(`Chapter ${h.idx + 1}`, `Chương ${h.idx + 1}`)} · {h.chapterTitle} ·{' '}
                      {L(`paragraph ${h.para + 1}`, `đoạn ${h.para + 1}`)}
                    </span>
                    <span className="text-body">
                      {h.before}
                      <mark className="rounded-control bg-amber-400/40 px-0.5 text-text">{h.match}</mark>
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

// Một highlight trong sổ tay: mở chương, sửa ghi chú, xóa
function NoteRow({ bookId, note, onChanged }: { bookId: string; note: BookNote; onChanged: () => void }) {
  const L = useL()
  const navigate = useNavigate()
  const toast = useApp((s) => s.toast)
  const [editing, setEditing] = useState(false)
  const [text, setText] = useState(note.note)
  const [confirm, setConfirm] = useState(false)
  const [busy, setBusy] = useState(false)
  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true)
    try {
      await fn()
      onChanged()
    } catch (err) {
      toast({ kind: 'error', title: toApiError(err).message })
    } finally {
      setBusy(false)
    }
  }
  return (
    <div
      className="group flex gap-1 rounded-card transition hover:bg-surface-2"
      data-testid={`notebook-row-${note.id}`}
    >
      <button
        className="flex min-w-0 flex-1 gap-3 rounded-control p-2 text-left"
        onClick={() => navigate(chapterAt(bookId, note.idx, note.para))}
        title={L('Open at this place', 'Mở đúng chỗ này')}
        data-testid={`notebook-note-${note.id}`}
      >
        <span className={cx('mt-1 w-1 shrink-0 self-stretch rounded-full', HIGHLIGHT_DOT[note.color])} />
        <span className="min-w-0 flex-1 space-y-1">
          <span className="line-clamp-4 block text-body leading-relaxed">“{note.text}”</span>
          {note.note.trim() && !editing && (
            <span className="block rounded-control bg-surface-2 px-2 py-1 text-body text-muted">
              <NotebookPen className="mr-1 inline size-3.5" />
              {note.note}
            </span>
          )}
        </span>
      </button>
      {editing ? (
        <div className="flex w-72 shrink-0 flex-col gap-1 p-2">
          <Textarea
            autoFocus
            rows={3}
            maxLength={2000}
            value={text}
            onChange={(e) => setText(e.target.value)}
            aria-label={L('Note', 'Ghi chú')}
            data-testid={`notebook-text-${note.id}`}
          />
          <div className="flex justify-end gap-1">
            <Button size="sm" variant="ghost" onClick={() => (setEditing(false), setText(note.note))}>
              {L('Cancel', 'Hủy')}
            </Button>
            <Button
              size="sm"
              variant="primary"
              disabled={busy}
              onClick={() =>
                void run(async () => {
                  await api('reading:updateHighlight', { id: note.id, note: text })
                  setEditing(false)
                })
              }
              data-testid={`notebook-save-${note.id}`}
            >
              {L('Save', 'Lưu')}
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex shrink-0 flex-col opacity-60 transition group-focus-within:opacity-100 group-hover:opacity-100">
          <IconButton
            label={note.note.trim() ? L('Edit note', 'Sửa ghi chú') : L('Add a note', 'Thêm ghi chú')}
            onClick={() => setEditing(true)}
            className="size-8"
            data-testid={`notebook-edit-${note.id}`}
          >
            <Pencil className="size-4" />
          </IconButton>
          <IconButton
            label={L('Remove highlight', 'Bỏ đoạn tô sáng')}
            onClick={() => setConfirm(true)}
            className="size-8"
            data-testid={`notebook-delete-${note.id}`}
          >
            <Trash2 className="size-4" />
          </IconButton>
        </div>
      )}
      <ConfirmDialog
        open={confirm}
        title={L('Remove this highlight?', 'Bỏ đoạn tô sáng này?')}
        body={L(
          'The highlight and its note are removed from the chapter and the notebook.',
          'Đoạn tô sáng và ghi chú của nó sẽ bị xóa khỏi chương và sổ tay.',
        )}
        confirmLabel={L('Remove', 'Bỏ')}
        danger
        onCancel={() => setConfirm(false)}
        onConfirm={() => {
          setConfirm(false)
          void run(() => api('reading:deleteHighlight', { id: note.id }))
        }}
      />
    </div>
  )
}

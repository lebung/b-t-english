// Reading one chapter of an imported book: the same comfortable reader as passages (tap a word to look it up and
// save it, select text to highlight or have it explained, listen to a paragraph), a timer for reading speed, and
// "chapter finished" → progress, XP the first time, on to the next chapter. "Listen to the chapter" reads it aloud
// paragraph by paragraph and highlights the paragraph being read, so the learner can read along (and pause/resume).
// The paragraph at the top of the screen is remembered, so the chapter (here or on the phone) continues there.
import { motion } from 'framer-motion'
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  CheckCircle2,
  Clock,
  Flag,
  Gauge,
  Headphones,
  List,
  Pause,
  Play,
  Trophy,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { InteractiveText, SpeakButton, type WordSeed } from '@/components/learning'
import { Button, Card, cx, ErrorState, IconButton, LoadingBlock, ProgressBar, Tabs } from '@/components/ui'
import { useL } from '@/i18n'
import { api, toApiError, useAction, useApi } from '@/lib/api'
import { stopSpeaking } from '@/lib/audio'
import { useApp } from '@/lib/store'
import {
  bookPassageId,
  type BookChapterResult,
  type BookChapterView,
  type HighlightColor,
  type ReadingHighlight,
  type SentenceExplanation,
} from '../../contract'
import { ChapterQuizPanel, HardWordsPanel } from '../components/ChapterExtras'
import { ExplainModal, NotesPanel, RetellPanel } from '../components/Panels'
import { READER_THEMES, ReaderSettingsBar, useReaderPrefs } from '../components/ReaderSettings'
import { HIGHLIGHT_CLASS, SelectionMenu, type TextSelection } from '../components/SelectionMenu'
import { formatClock, splitParagraphs } from '../components/shared'
import { segmentByHighlights } from '../lib/highlights'
import { useChapterPosition } from '../lib/chapterPosition'
import { READ_ALONG_RATES, useReadAlong } from '../lib/readAlong'

/** From this many paragraphs on, paragraphs far off screen are not laid out until scrolled near (long chapters). */
const LONG_CHAPTER = 80

export default function BookChapterPage() {
  const { id = '', idx: rawIdx = '0' } = useParams()
  const idx = Math.max(0, Number.parseInt(rawIdx, 10) || 0)
  const L = useL()
  const navigate = useNavigate()
  const view = useApi('reading:bookChapter', { id, idx }, [id, idx])
  if (view.error)
    return (
      <div data-testid="page-reading-chapter" className="mx-auto max-w-3xl space-y-4">
        <Button variant="ghost" icon={<ArrowLeft className="size-4" />} onClick={() => navigate('/reading')}>
          {L('Library', 'Thư viện')}
        </Button>
        <ErrorState error={view.error} onRetry={view.reload} />
      </div>
    )
  if (!view.data || view.data.book.id !== id || view.data.chapter.idx !== idx)
    return (
      <div data-testid="page-reading-chapter" className="mx-auto max-w-3xl">
        <LoadingBlock rows={8} />
      </div>
    )
  return <Chapter key={`${id}:${idx}`} view={view.data} />
}

function Chapter({ view }: { view: BookChapterView }) {
  const L = useL()
  const navigate = useNavigate()
  const toast = useApp((s) => s.toast)
  const pushReward = useApp((s) => s.pushReward)
  const refreshGame = useApp((s) => s.refreshGame)
  const { book, chapter } = view
  const passageId = bookPassageId(book.id, chapter.idx)
  const [prefs, updatePrefs] = useReaderPrefs()
  const paragraphs = useMemo(() => splitParagraphs(chapter.body), [chapter.body])
  const saved = useApi('reading:savedWords', undefined)
  const savedWords = useMemo(() => new Set(saved.data ?? []), [saved.data])
  // hard words are marked in the text and open with their Vietnamese meaning
  const glossary: WordSeed[] = useMemo(
    () =>
      view.hardWords.flatMap((w) => {
        const seed = { ipa: w.ipa ?? undefined, pos: w.pos ?? undefined, meaningVi: w.vi.join('; '), cefr: w.cefr }
        return w.form === w.word.toLowerCase()
          ? [{ word: w.word, ...seed }]
          : [
              { word: w.word, ...seed },
              { word: w.form, ...seed },
            ]
      }),
    [view.hardWords],
  )
  const [side, setSide] = useState<'words' | 'notes'>('words')
  const readAlong = useReadAlong(paragraphs)
  const [highlights, setHighlights] = useState<ReadingHighlight[]>(view.highlights)
  const bookUrl = `/reading/book/${encodeURIComponent(book.id)}`
  const goChapter = (i: number) => navigate(`${bookUrl}/${i}`)

  useEffect(() => {
    document.getElementById('main-scroll')?.scrollTo({ top: 0 })
    return () => stopSpeaking()
  }, [])

  // Alt+← / Alt+→: previous / next chapter (not while typing)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return
      const t = e.target as HTMLElement | null
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable))
        return
      const to = e.key === 'ArrowLeft' ? view.prev : e.key === 'ArrowRight' ? view.next : null
      if (to === null) return
      e.preventDefault()
      navigate(`/reading/book/${encodeURIComponent(view.book.id)}/${to}`)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [view.prev, view.next, view.book.id, navigate])

  // ---------- timer (only while the window is visible) ----------
  const [elapsed, setElapsed] = useState(0)
  const [paused, setPaused] = useState(false)
  const [result, setResult] = useState<BookChapterResult | null>(null)
  const position = useChapterPosition(book.id, chapter.idx, chapter.position, !result)
  // `?para=N` (from the notebook or a search) opens the chapter at that paragraph instead of offering to resume
  const [params] = useSearchParams()
  const [jump] = useState<number | null>(() => {
    const n = Number.parseInt(params.get('para') ?? '', 10)
    return Number.isInteger(n) && n >= 0 && n < paragraphs.length ? n : null
  })
  const [flash, setFlash] = useState<number | null>(jump)
  useEffect(() => {
    if (jump === null) return
    const t = window.setTimeout(
      () => document.getElementById(`para-${jump}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }),
      60,
    )
    const t2 = window.setTimeout(() => setFlash(null), 2600)
    return () => {
      window.clearTimeout(t)
      window.clearTimeout(t2)
    }
  }, [jump])
  const [resumeAt, setResumeAt] = useState<number | null>(() =>
    jump === null && chapter.position && chapter.position > 0 && chapter.position < paragraphs.length
      ? chapter.position
      : null,
  )
  const resume = () => {
    if (resumeAt === null) return
    document.getElementById(`para-${resumeAt}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    setResumeAt(null)
  }
  useEffect(() => {
    if (paused || result) return
    const t = window.setInterval(() => {
      if (document.visibilityState === 'visible') setElapsed((e) => e + 1)
    }, 1000)
    return () => window.clearInterval(t)
  }, [paused, result])

  // ---------- selection → highlight / explain ----------
  const articleRef = useRef<HTMLDivElement>(null)
  const [sel, setSel] = useState<TextSelection | null>(null)
  const onMouseUp = useCallback(() => {
    window.setTimeout(() => {
      const s = window.getSelection()
      const root = articleRef.current
      if (!s || s.rangeCount === 0 || !root || !s.anchorNode || !root.contains(s.anchorNode)) return
      const text = s.toString().replace(/\s+/g, ' ').trim()
      if (text.length < 2 || text.length > 2000) return
      const rect = s.getRangeAt(0).getBoundingClientRect()
      const box = root.getBoundingClientRect()
      const para = (s.anchorNode.parentElement?.closest('[data-para]') as HTMLElement | null)?.innerText ?? ''
      setSel({ text, context: para, x: rect.left - box.left + rect.width / 2, y: rect.top - box.top })
    }, 0)
  }, [])
  useEffect(() => {
    if (!sel) return
    const close = (e: MouseEvent) => !(e.target as HTMLElement).closest('[data-selection-menu]') && setSel(null)
    window.addEventListener('mousedown', close)
    return () => window.removeEventListener('mousedown', close)
  }, [sel])

  const addHighlight = useAction(async (color: HighlightColor, note: string) => {
    if (!sel) return
    const h = await api('reading:addHighlight', { passageId, text: sel.text, note, color })
    setHighlights((prev) => [...prev, h])
    setSel(null)
    window.getSelection()?.removeAllRanges()
  })
  useEffect(() => {
    if (addHighlight.error) toast({ kind: 'error', title: addHighlight.error.message })
  }, [addHighlight.error, toast])
  const updateHighlight = async (hid: number, patch: { note?: string; color?: HighlightColor }) => {
    try {
      const h = await api('reading:updateHighlight', { id: hid, ...patch })
      setHighlights((prev) => prev.map((x) => (x.id === hid ? h : x)))
    } catch (err) {
      toast({ kind: 'error', title: toApiError(err).message })
    }
  }
  const deleteHighlight = async (hid: number) => {
    try {
      await api('reading:deleteHighlight', { id: hid })
      setHighlights((prev) => prev.filter((x) => x.id !== hid))
    } catch (err) {
      toast({ kind: 'error', title: toApiError(err).message })
    }
  }
  const jumpToHighlight = (h: ReadingHighlight) => {
    const i = paragraphs.findIndex((p) => p.toLowerCase().includes(h.text.toLowerCase()))
    if (i >= 0) document.getElementById(`para-${i}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }

  const [explainOpen, setExplainOpen] = useState(false)
  const [explanation, setExplanation] = useState<SentenceExplanation | null>(null)
  const explain = useAction((sentence: string, context: string) =>
    api('reading:explainSentence', { passageId, sentence: sentence.slice(0, 1200), context: context.slice(0, 3000) }),
  )
  const openExplain = async () => {
    if (!sel) return
    const { text, context } = sel
    setSel(null)
    setExplanation(null)
    setExplainOpen(true)
    const res = await explain.run(text, context)
    if (res) setExplanation(res)
  }

  // ---------- finish ----------
  const complete = useAction(() =>
    api('reading:completeChapter', { id: book.id, idx: chapter.idx, seconds: Math.max(1, elapsed) }),
  )
  const finish = async () => {
    position.discard()
    const res = await complete.run()
    if (!res) return
    setResult(res)
    if (res.reward) {
      pushReward(res.reward)
      void refreshGame()
    }
    window.setTimeout(
      () => document.getElementById('chapter-result')?.scrollIntoView({ behavior: 'smooth', block: 'center' }),
      50,
    )
  }

  const segmentsByParagraph = useMemo(
    () => paragraphs.map((p) => segmentByHighlights(p, highlights)),
    [paragraphs, highlights],
  )
  const highlightById = useMemo(() => new Map(highlights.map((h) => [h.id, h])), [highlights])
  const textStyle = { fontSize: `${prefs.fontSize}px`, lineHeight: prefs.lineHeight }
  const done = result?.book.chaptersDone ?? book.chaptersDone

  return (
    <div data-testid="page-reading-chapter" className="mx-auto max-w-6xl">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1">
          <Button variant="ghost" icon={<List className="size-4" />} onClick={() => navigate(bookUrl)}>
            {L('Contents', 'Mục lục')}
          </Button>
          <IconButton
            label={L('Previous chapter (Alt+←)', 'Chương trước (Alt+←)')}
            disabled={view.prev === null}
            onClick={() => view.prev !== null && goChapter(view.prev)}
            data-testid="chapter-prev"
          >
            <ArrowLeft className="size-4" />
          </IconButton>
          <span className="px-1 text-sm text-muted tabular-nums">
            {chapter.idx + 1}/{book.chapters}
          </span>
          <IconButton
            label={L('Next chapter (Alt+→)', 'Chương sau (Alt+→)')}
            disabled={view.next === null}
            onClick={() => view.next !== null && goChapter(view.next)}
            data-testid="chapter-next"
          >
            <ArrowRight className="size-4" />
          </IconButton>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div
            className="flex items-center gap-1 rounded-xl border border-line bg-surface-2 px-2 py-1 text-sm tabular-nums"
            data-testid="chapter-timer"
          >
            <Clock className="size-4 text-muted" />
            {formatClock(elapsed)}
            {!result && (
              <IconButton
                label={paused ? L('Resume timer', 'Tiếp tục bấm giờ') : L('Pause timer', 'Tạm dừng')}
                onClick={() => setPaused((p) => !p)}
                className="size-7"
              >
                {paused ? <Play className="size-3.5" /> : <Pause className="size-3.5" />}
              </IconButton>
            )}
          </div>
          <ReaderSettingsBar prefs={prefs} update={updatePrefs} />
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_280px]">
        <div className="min-w-0 space-y-6">
          <div
            style={READER_THEMES[prefs.theme]}
            className="relative rounded-3xl border border-line bg-surface px-6 py-8 text-text shadow-card sm:px-12"
            ref={articleRef}
            onMouseUp={onMouseUp}
          >
            <header className="mx-auto mb-6 max-w-[68ch]">
              <p className="mb-2 truncate text-xs text-muted">
                {book.title}
                {book.author ? ` · ${book.author}` : ''}
              </p>
              <div className="flex items-start justify-between gap-3">
                <h1
                  className="font-display text-3xl leading-tight font-semibold tracking-tight"
                  data-testid="chapter-title"
                >
                  {chapter.title}
                </h1>
                {chapter.completedAt && (
                  <CheckCircle2 className="mt-2 size-5 shrink-0 text-success" aria-label={L('Read', 'Đã đọc')} />
                )}
              </div>
              <p className="mt-1 text-xs text-faint">
                {chapter.words} {L('words', 'từ')} ·{' '}
                {L(
                  `about ${Math.max(1, Math.round(chapter.words / 120))} min`,
                  `khoảng ${Math.max(1, Math.round(chapter.words / 120))} phút`,
                )}
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <Button
                  variant={readAlong.playing ? 'primary' : 'secondary'}
                  size="sm"
                  icon={readAlong.playing ? <Pause className="size-4" /> : <Headphones className="size-4" />}
                  onClick={() => (readAlong.playing ? readAlong.pause() : readAlong.play(readAlong.current ?? 0))}
                  data-testid="chapter-listen"
                  data-playing={readAlong.playing ? 'true' : 'false'}
                >
                  {readAlong.playing
                    ? L('Pause', 'Tạm dừng')
                    : readAlong.current !== null && readAlong.current > 0
                      ? L(
                          `Continue from paragraph ${readAlong.current + 1}`,
                          `Nghe tiếp từ đoạn ${readAlong.current + 1}`,
                        )
                      : L('Listen to the chapter', 'Nghe cả chương')}
                </Button>
                <select
                  aria-label={L('Reading speed', 'Tốc độ đọc')}
                  title={L('Reading speed', 'Tốc độ đọc')}
                  className="h-8 rounded-md border border-line bg-surface-2 px-2 text-xs text-text"
                  value={readAlong.rate}
                  onChange={(e) => readAlong.setRate(Number(e.target.value))}
                  data-testid="chapter-listen-rate"
                >
                  {READ_ALONG_RATES.map((r) => (
                    <option key={r} value={r}>
                      {r}×
                    </option>
                  ))}
                </select>
                {readAlong.current !== null && (
                  <span className="text-xs text-faint tabular-nums" data-testid="chapter-listen-pos">
                    {L(
                      `paragraph ${readAlong.current + 1}/${paragraphs.length}`,
                      `đoạn ${readAlong.current + 1}/${paragraphs.length}`,
                    )}
                  </span>
                )}
              </div>
              {resumeAt !== null && (
                <div
                  className="mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-accent/30 bg-accent/5 px-3 py-2 text-sm"
                  data-testid="chapter-resume-bar"
                >
                  <Bookmark className="size-4 shrink-0 text-accent" />
                  <span className="min-w-0 flex-1 text-muted">
                    {L(
                      `Last time you stopped at paragraph ${resumeAt + 1} of ${paragraphs.length}.`,
                      `Lần trước bạn dừng ở đoạn ${resumeAt + 1}/${paragraphs.length}.`,
                    )}
                  </span>
                  <Button size="sm" variant="primary" onClick={resume} data-testid="chapter-resume">
                    {L('Continue from there', 'Đọc tiếp từ đó')}
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setResumeAt(null)}>
                    {L('From the start', 'Đọc từ đầu')}
                  </Button>
                </div>
              )}
            </header>

            <article
              className={cx('mx-auto max-w-[68ch] space-y-5', prefs.serif ? 'font-display' : '')}
              style={textStyle}
              data-testid="chapter-body"
            >
              {segmentsByParagraph.map((segments, i) => (
                <div
                  key={i}
                  id={`para-${i}`}
                  data-para={i}
                  data-reading-now={readAlong.current === i ? 'true' : undefined}
                  data-flash={flash === i ? 'true' : undefined}
                  className={cx(
                    'group relative scroll-mt-24 rounded-lg transition-colors duration-700',
                    paragraphs.length > LONG_CHAPTER && '[contain-intrinsic-size:auto_7rem] [content-visibility:auto]',
                    readAlong.current === i && '-mx-2 bg-accent/10 px-2 ring-1 ring-accent/30',
                    flash === i && readAlong.current !== i && '-mx-2 bg-amber-400/15 px-2 ring-2 ring-amber-400/50',
                  )}
                >
                  <div className="absolute top-0 -left-11 hidden flex-col opacity-0 transition group-hover:opacity-100 sm:flex">
                    <SpeakButton text={paragraphs[i] ?? ''} label={L('Listen to paragraph', 'Nghe đoạn này')} />
                    <IconButton
                      label={L('Listen from here to the end', 'Nghe từ đoạn này đến hết')}
                      onClick={() => readAlong.play(i)}
                      className="size-8"
                      data-testid={`para-listen-${i}`}
                    >
                      <Headphones className="size-4" />
                    </IconButton>
                  </div>
                  <p className="text-pretty">
                    {segments.map((seg, k) => {
                      const h = seg.highlightId !== null ? highlightById.get(seg.highlightId) : undefined
                      const inner = (
                        <InteractiveText
                          text={seg.text}
                          sourceModule="reading"
                          sourceRef={passageId}
                          glossary={glossary}
                          savedWords={savedWords}
                        />
                      )
                      return h ? (
                        <mark
                          key={k}
                          title={h.note || undefined}
                          className={cx(
                            'rounded px-0.5 text-inherit box-decoration-clone',
                            HIGHLIGHT_CLASS[h.color],
                            h.note && 'underline decoration-dotted underline-offset-4',
                          )}
                        >
                          {inner}
                        </mark>
                      ) : (
                        <span key={k}>{inner}</span>
                      )
                    })}
                  </p>
                </div>
              ))}
            </article>
            {sel && (
              <SelectionMenu
                sel={sel}
                busy={addHighlight.pending}
                onHighlight={(c, n) => void addHighlight.run(c, n)}
                onExplain={() => void openExplain()}
              />
            )}

            {!result && (
              <div className="mx-auto mt-10 flex max-w-[68ch] flex-wrap items-center justify-between gap-3 border-t border-line pt-6">
                <p className="text-sm text-muted">
                  {L(
                    'Tap a word to look it up; select a sentence to highlight it or ask AI to explain it.',
                    'Bấm vào từ để tra nghĩa; bôi đen câu để đánh dấu hoặc nhờ AI giải thích.',
                  )}
                </p>
                {complete.error && <ErrorState error={complete.error} compact onRetry={() => void finish()} />}
                <Button
                  variant="primary"
                  size="lg"
                  icon={<Flag className="size-4" />}
                  loading={complete.pending}
                  onClick={() => void finish()}
                  data-testid="chapter-finish"
                >
                  {L("I've finished this chapter", 'Tôi đã đọc xong chương này')}
                </Button>
              </div>
            )}
          </div>

          {result && (
            <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} id="chapter-result">
              <Card className="space-y-4 border-accent/40" data-testid="chapter-result">
                {result.tooFast ? (
                  <p className="text-sm text-warning" data-testid="chapter-too-fast">
                    {L(
                      `${result.wpm} words per minute is faster than careful reading, so this chapter was not counted. Read it again at your own pace to earn XP.`,
                      `${result.wpm} từ/phút là nhanh hơn tốc độ đọc hiểu, nên chương này chưa được tính. Hãy đọc lại theo tốc độ của bạn để nhận XP.`,
                    )}
                  </p>
                ) : (
                  <div className="grid gap-4 sm:grid-cols-3">
                    <Stat
                      icon={<Gauge className="size-5 text-accent" />}
                      label={L('Speed', 'Tốc độ')}
                      value={`${result.wpm} wpm`}
                    />
                    <Stat
                      icon={<Clock className="size-5 text-muted" />}
                      label={L('Time', 'Thời gian')}
                      value={formatClock(result.seconds)}
                    />
                    <Stat
                      icon={<Trophy className="size-5 text-warning" />}
                      label="XP"
                      value={result.reward ? `+${result.reward.xpGained}` : '—'}
                      sub={result.firstTime ? undefined : L('Read before: no new XP', 'Đã đọc trước đó: không cộng XP')}
                    />
                  </div>
                )}
                <div className="space-y-1">
                  <ProgressBar value={done} max={book.chapters} tone={done === book.chapters ? 'success' : 'accent'} />
                  <p className="text-xs text-muted tabular-nums">
                    {done === book.chapters
                      ? L('You have finished the whole book. Well done!', 'Bạn đã đọc hết cả cuốn sách. Tuyệt vời!')
                      : L(`${done}/${book.chapters} chapters read`, `Đã đọc ${done}/${book.chapters} chương`)}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {result.next !== null && (
                    <Button
                      variant="primary"
                      icon={<ArrowRight className="size-4" />}
                      onClick={() => result.next !== null && goChapter(result.next)}
                      data-testid="chapter-next-after"
                    >
                      {L('Next chapter', 'Chương tiếp')}
                    </Button>
                  )}
                  <Button variant="secondary" onClick={() => navigate(bookUrl)}>
                    {L('Contents', 'Mục lục')}
                  </Button>
                </div>
              </Card>
            </motion.div>
          )}

          {result && view.aiAvailable && (
            <>
              <ChapterQuizPanel bookId={book.id} idx={chapter.idx} />
              <RetellPanel passageId={passageId} />
            </>
          )}
        </div>

        <aside className="space-y-4 lg:sticky lg:top-4 lg:max-h-[calc(100vh-2rem)] lg:self-start lg:overflow-y-auto">
          <Tabs<'words' | 'notes'>
            value={side}
            onChange={setSide}
            items={[
              { value: 'words', label: L('Hard words', 'Từ khó'), count: view.hardWords.length },
              { value: 'notes', label: L('Notes', 'Ghi chú'), count: highlights.length },
            ]}
          />
          {side === 'words' ? (
            <HardWordsPanel
              words={view.hardWords}
              sourceRef={passageId}
              savedWords={savedWords}
              bookId={book.id}
              idx={chapter.idx}
              onSaved={saved.reload}
            />
          ) : (
            <NotesPanel
              highlights={highlights}
              onUpdate={updateHighlight}
              onDelete={deleteHighlight}
              onJump={jumpToHighlight}
            />
          )}
        </aside>
      </div>

      <ExplainModal
        open={explainOpen}
        onClose={() => setExplainOpen(false)}
        loading={explain.pending}
        result={explanation}
        error={explain.error}
      />
    </div>
  )
}

function Stat({ icon, label, value, sub }: { icon: ReactNode; label: string; value: string; sub?: string }) {
  return (
    <div>
      <div className="flex items-center gap-1.5 text-xs font-semibold text-muted">
        {icon}
        {label}
      </div>
      <div className="mt-1 font-display text-2xl font-semibold">{value}</div>
      {sub && <div className="text-xs text-faint">{sub}</div>}
    </div>
  )
}

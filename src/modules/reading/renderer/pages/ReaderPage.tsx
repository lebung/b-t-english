// Trình đọc bài: tra từ, highlight, nghe, bấm giờ → WPM, quiz, giải thích, kể lại
import { motion } from 'framer-motion'
import {
  Bookmark,
  BookmarkCheck,
  CheckCircle2,
  Clock,
  Flag,
  Gauge,
  Languages,
  PanelRight,
  Pause,
  Play,
  Trophy,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { permutation } from '@core/shuffle'
import type { Bookmark as BookmarkRow } from '@shared/types'
import {
  AiBadge,
  FavoriteButton,
  InteractiveText,
  NextStepCard,
  QuizQuestion,
  SpeakButton,
  hasMarkedWord,
  type WordSeed,
} from '@/components/learning'
import {
  BackLink,
  Badge,
  Button,
  Card,
  CefrBadge,
  ErrorState,
  IconButton,
  LoadingBlock,
  SegmentedControl,
  cx,
} from '@/components/ui'
import { useL, useTx } from '@/i18n'
import { api, toApiError, useAction, useApi } from '@/lib/api'
import { stopSpeaking } from '@/lib/audio'
import { useApp } from '@/lib/store'
import type {
  HighlightColor,
  PassageSummary,
  PassageView,
  ReadingHighlight,
  ReadingResult,
  SentenceExplanation,
} from '../../contract'
import { ExplainModal, GlossaryPanel, NotesPanel, RetellPanel } from '../components/Panels'
import { READER_THEMES, ReaderSettingsBar, SavedMarkLegend, useReaderPrefs } from '../components/ReaderSettings'
import { HIGHLIGHT_CLASS, SelectionMenu, type TextSelection } from '../components/SelectionMenu'
import { CATEGORY_META, formatClock, splitParagraphs } from '../components/shared'
import { segmentByHighlights } from '../lib/highlights'
import { scrollBehavior } from '@/lib/motion'

const LEVEL_WPM = { A1: 70, A2: 90, B1: 120, B2: 150, C1: 180, C2: 210 } as const

// Tải bài rồi hiện trình đọc
export default function ReaderPage() {
  const { id = '' } = useParams()
  const L = useL()
  const view = useApi('reading:get', { id }, [id])
  if (view.error)
    return (
      <div data-testid="page-reading" className="max-w-page-reading space-y-4">
        <BackLink to="/reading" label={L('Library', 'Thư viện')} />
        <ErrorState backTo="/reading" error={view.error} onRetry={view.reload} />
      </div>
    )
  if (!view.data || view.data.passage.id !== id)
    return (
      <div data-testid="page-reading" className="max-w-page-reading">
        <LoadingBlock rows={6} />
      </div>
    )
  return <Reader key={id} view={view.data} />
}

type Phase = 'reading' | 'quiz' | 'done'

// Trình đọc bài: tra từ, highlight, bấm giờ, quiz, giải thích, kể lại
function Reader({ view }: { view: PassageView }) {
  const L = useL()
  const tx = useTx()
  const navigate = useNavigate()
  const toast = useApp((s) => s.toast)
  const refreshGame = useApp((s) => s.refreshGame)
  const { passage } = view
  const [prefs, updatePrefs] = useReaderPrefs()
  const paragraphs = useMemo(() => splitParagraphs(passage.body), [passage.body])
  const glossary: WordSeed[] = useMemo(
    () =>
      passage.glossary.map((g) => ({
        word: g.word,
        ipa: g.ipa,
        pos: g.pos,
        meaningVi: g.meaningVi,
        meaningEn: g.meaningEn,
        example: g.example,
        cefr: g.cefr,
      })),
    [passage.glossary],
  )
  const saved = useApi('reading:savedWords', undefined)
  const savedWords = useMemo(() => new Set(saved.data ?? []), [saved.data])
  const showLegend = useMemo(
    () => prefs.markSaved && hasMarkedWord(passage.body, savedWords),
    [prefs.markSaved, passage.body, savedWords],
  )
  const [highlights, setHighlights] = useState<ReadingHighlight[]>(view.highlights)
  const [bookmark, setBookmark] = useState<BookmarkRow | null>(null)
  const [side, setSide] = useState<'glossary' | 'notes'>('glossary')
  const [sideOpen, setSideOpen] = useState(false)

  // bấm giờ đọc
  const [phase, setPhase] = useState<Phase>('reading')
  const [elapsed, setElapsed] = useState(0)
  const [paused, setPaused] = useState(false)
  useEffect(() => {
    if (phase !== 'reading' || paused) return
    const t = window.setInterval(() => {
      if (document.visibilityState === 'visible') setElapsed((e) => e + 1)
    }, 1000)
    return () => window.clearInterval(t)
  }, [phase, paused])
  useEffect(() => () => stopSpeaking(), [])

  useEffect(() => {
    api('library:bookmarks', { kind: 'reading', ref: passage.id }).then(
      (rows) => setBookmark(rows[0] ?? null),
      () => undefined,
    )
  }, [passage.id])
  const bookmarkParagraph = async (idx: number) => {
    try {
      const existing = await api('library:bookmarks', { kind: 'reading', ref: passage.id })
      for (const b of existing) await api('library:removeBookmark', { id: b.id })
      const rows = await api('library:addBookmark', {
        kind: 'reading',
        ref: passage.id,
        title: passage.title,
        note: '',
        position: `p${idx}`,
      })
      setBookmark(rows.find((b) => b.ref === passage.id) ?? null)
      toast({ kind: 'success', title: L(`Bookmarked paragraph ${idx + 1}`, `Đã đánh dấu đoạn ${idx + 1}`) })
    } catch (err) {
      toast({ kind: 'error', title: toApiError(err).message })
    }
  }
  const bookmarkIdx = bookmark ? Number(bookmark.position.replace(/^p/, '')) : -1
  const jumpTo = (idx: number) =>
    document.getElementById(`para-${idx}`)?.scrollIntoView({ behavior: scrollBehavior(), block: 'center' })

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
    const h = await api('reading:addHighlight', { passageId: passage.id, text: sel.text, note, color })
    setHighlights((prev) => [...prev, h])
    setSel(null)
    window.getSelection()?.removeAllRanges()
    if (note) setSide('notes')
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
    const idx = paragraphs.findIndex((p) => p.toLowerCase().includes(h.text.toLowerCase()))
    if (idx >= 0) jumpTo(idx)
  }

  const [explainOpen, setExplainOpen] = useState(false)
  const [explanation, setExplanation] = useState<SentenceExplanation | null>(null)
  const explain = useAction((sentence: string, context: string) =>
    api('reading:explainSentence', {
      passageId: passage.id,
      sentence: sentence.slice(0, 1200),
      context: context.slice(0, 3000),
    }),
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

  // quiz cuối bài
  const [answers, setAnswers] = useState<(number | null)[]>(() => passage.questions.map(() => null))
  const [result, setResult] = useState<ReadingResult | null>(null)
  // Bài đọc tiếp cho "Bước tiếp theo" (PLAN UX 4.5): bài gợi ý hợp trình độ khác bài này, chỉ tải khi đã có kết quả
  const [nextPassage, setNextPassage] = useState<PassageSummary | null>(null)
  useEffect(() => {
    if (!result) return
    let live = true
    api('reading:library', undefined)
      .then((lib) => {
        const id = lib.recommended.find((x) => x !== passage.id)
        if (live) setNextPassage(lib.passages.find((p) => p.id === id) ?? null)
      })
      .catch(() => undefined)
    return () => {
      live = false
    }
  }, [result, passage.id])
  const [runId] = useState(() => crypto.randomUUID())
  const complete = useAction(() =>
    api('reading:complete', {
      runId,
      id: passage.id,
      seconds: Math.min(4 * 3600, Math.max(1, elapsed)),
      answers: answers.map((a) => (a === null ? -1 : a)),
    }),
  )
  const allAnswered = answers.every((a) => a !== null)
  // Câu hỏi xáo ngẫu nhiên mỗi lần vào; `answers` giữ thứ tự gốc để chấm
  const questionOrder = useMemo(() => permutation(passage.questions.length), [passage.questions])
  const finishReading = () => {
    setPhase('quiz')
    window.setTimeout(
      () => document.getElementById('reading-quiz')?.scrollIntoView({ behavior: scrollBehavior(), block: 'start' }),
      50,
    )
  }
  const submitQuiz = async () => {
    const res = await complete.run()
    if (!res) return
    setResult(res)
    setPhase('done')
    void refreshGame()
  }

  const segmentsByParagraph = useMemo(
    () => paragraphs.map((p) => segmentByHighlights(p, highlights)),
    [paragraphs, highlights],
  )
  const highlightById = useMemo(() => new Map(highlights.map((h) => [h.id, h])), [highlights])
  const themeStyle = READER_THEMES[prefs.theme]
  const textStyle = { fontSize: `${prefs.fontSize}px`, lineHeight: prefs.lineHeight }
  const correctCount = answers.filter((a, i) => a === passage.questions[i]?.answerIndex).length

  return (
    <div data-testid="page-reading" className="@container">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <BackLink to="/reading" label={L('Library', 'Thư viện')} />
        <div className="flex flex-wrap items-center gap-2">
          <div
            className="flex items-center gap-1 rounded-card border border-line bg-surface-2 px-2 py-1 text-body tabular-nums"
            data-testid="reading-timer"
          >
            <Clock className="size-4 text-muted" />
            {formatClock(elapsed)}
            {phase === 'reading' && (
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
          {/* Vùng hẹp (cửa sổ 1024): bảng bên gập lại sau nút này để cột chữ giữ ≥ 60 ký tự (PLAN UX 4.6, d-en-receptive-10) */}
          <Button
            size="sm"
            className="@4xl:hidden"
            icon={<PanelRight className="size-4" />}
            aria-expanded={sideOpen}
            onClick={() => setSideOpen((v) => !v)}
            data-testid="reader-side-toggle"
          >
            {L('Key words', 'Từ khóa')} ({passage.glossary.length})
          </Button>
        </div>
      </div>

      <div
        data-testid={phase !== 'reading' ? 'reading-split-pane' : undefined}
        className={cx(
          'grid gap-6',
          phase !== 'reading'
            ? 'min-[1280px]:h-[calc(100vh-11rem)] min-[1280px]:grid-cols-[minmax(0,65fr)_minmax(0,35fr)] min-[1280px]:items-stretch min-[1280px]:overflow-hidden'
            : '@4xl:grid-cols-[minmax(0,1fr)_300px]',
        )}
      >
        <div className={cx('min-w-0 space-y-6', phase !== 'reading' && 'min-[1280px]:contents')}>
          <div
            style={themeStyle}
            className={cx(
              'relative rounded-card border border-line bg-surface px-6 py-8 text-text shadow-card sm:px-12',
              phase !== 'reading' && 'min-[1280px]:min-h-0 min-[1280px]:overflow-y-auto min-[1280px]:pr-8',
            )}
            ref={articleRef}
            onMouseUp={onMouseUp}
          >
            <header className="mx-auto mb-6 max-w-[68ch]">
              <div className="mb-3 flex flex-wrap items-center gap-2 text-caption text-muted">
                <CefrBadge level={passage.cefr} />
                <span>{tx(CATEGORY_META[passage.category])}</span>
                <span>·</span>
                <span>
                  {view.words} {L('words', 'từ')}
                </span>
                {view.source === 'ai' && <AiBadge estimated={false} />}
                {passage.topicTags.map((t) => (
                  <Badge key={t}>{t}</Badge>
                ))}
                <SavedMarkLegend prefs={prefs} update={updatePrefs} show={showLegend} />
              </div>
              <div className="flex items-start justify-between gap-3">
                <h1 className="font-display text-display leading-tight font-semibold tracking-tight">
                  {passage.title}
                </h1>
                <div className="flex shrink-0 items-center">
                  <SpeakButton text={passage.title} />
                  <FavoriteButton kind="reading" refId={passage.id} title={passage.title} />
                  <IconButton
                    label={
                      prefs.showSummary
                        ? L('Hide Vietnamese summary', 'Ẩn tóm tắt tiếng Việt')
                        : L('Show Vietnamese summary', 'Hiện tóm tắt tiếng Việt')
                    }
                    onClick={() => updatePrefs({ showSummary: !prefs.showSummary })}
                    className={prefs.showSummary ? 'text-accent' : undefined}
                    data-testid="reading-summary-toggle"
                  >
                    <Languages className="size-4" />
                  </IconButton>
                </div>
              </div>
              {prefs.showSummary && (
                <motion.p
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  className="mt-3 rounded-card border border-line bg-surface-2 p-3 text-body text-muted"
                  data-testid="reading-summary"
                >
                  <span className="font-semibold text-text">{L('Summary: ', 'Tóm tắt: ')}</span>
                  {passage.summaryVi}
                </motion.p>
              )}
              {bookmarkIdx >= 0 && bookmarkIdx < paragraphs.length && phase === 'reading' && (
                <button
                  className="mt-3 inline-flex items-center gap-1.5 text-body text-accent hover:underline"
                  onClick={() => jumpTo(bookmarkIdx)}
                >
                  <BookmarkCheck className="size-4" />{' '}
                  {L(`Continue from paragraph ${bookmarkIdx + 1}`, `Đọc tiếp từ đoạn ${bookmarkIdx + 1}`)}
                </button>
              )}
            </header>

            <article
              className={cx('mx-auto max-w-[68ch] space-y-5', prefs.serif ? 'font-display' : '')}
              style={textStyle}
              data-testid="reading-body"
            >
              {segmentsByParagraph.map((segments, idx) => (
                <div key={idx} id={`para-${idx}`} data-para={idx} className="group relative scroll-mt-24">
                  <div className="absolute top-0 -left-11 hidden flex-col opacity-0 transition group-hover:opacity-100 sm:flex">
                    <SpeakButton text={paragraphs[idx] ?? ''} label={L('Listen to paragraph', 'Nghe đoạn này')} />
                    <IconButton
                      label={L('Bookmark this paragraph', 'Đánh dấu đoạn này')}
                      onClick={() => void bookmarkParagraph(idx)}
                      className={bookmarkIdx === idx ? 'text-accent' : undefined}
                    >
                      {bookmarkIdx === idx ? <BookmarkCheck className="size-4" /> : <Bookmark className="size-4" />}
                    </IconButton>
                  </div>
                  <p className="text-pretty">
                    {segments.map((seg, k) => {
                      const h = seg.highlightId !== null ? highlightById.get(seg.highlightId) : undefined
                      const inner = (
                        <InteractiveText
                          text={seg.text}
                          sourceModule="reading"
                          sourceRef={passage.id}
                          glossary={glossary}
                          savedWords={prefs.markSaved ? savedWords : undefined}
                        />
                      )
                      return h ? (
                        <mark
                          key={k}
                          title={h.note || undefined}
                          className={cx(
                            'rounded-control px-0.5 text-inherit box-decoration-clone',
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

            {phase === 'reading' && (
              <div className="mx-auto mt-10 flex max-w-[68ch] flex-wrap items-center justify-between gap-3 border-t border-line pt-6">
                <p className="text-body text-muted">
                  {L(
                    'Tip: select text to highlight, add a note or ask AI to explain it.',
                    'Mẹo: bôi đen câu để đánh dấu, ghi chú hoặc nhờ AI giải thích.',
                  )}
                </p>
                <Button
                  variant="primary"
                  size="lg"
                  icon={<Flag className="size-4" />}
                  onClick={finishReading}
                  data-testid="reading-finish"
                >
                  {L("I've finished reading", 'Tôi đã đọc xong')}
                </Button>
              </div>
            )}
          </div>

          {phase !== 'reading' && (
            <div className="min-w-0 space-y-6 min-[1280px]:min-h-0 min-[1280px]:overflow-y-auto min-[1280px]:pr-1">
              <section id="reading-quiz" className="scroll-mt-6 space-y-4" data-testid="reading-quiz">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-display text-subtitle font-semibold">
                    {L('Check your understanding', 'Kiểm tra mức hiểu bài')}
                  </h2>
                  <span className="text-body text-muted tabular-nums">
                    {answers.filter((a) => a !== null).length}/{passage.questions.length}
                  </span>
                </div>
                {questionOrder.map((i, shown) => {
                  const q = passage.questions[i]
                  if (!q) return null
                  return (
                    <QuizQuestion
                      key={q.id}
                      q={q}
                      index={shown}
                      answered={answers[i]}
                      onAnswer={(choice) =>
                        phase === 'quiz' && setAnswers((prev) => prev.map((a, k) => (k === i ? choice : a)))
                      }
                    />
                  )
                })}
                {phase === 'quiz' && (
                  <div className="flex flex-wrap items-center justify-end gap-3">
                    {complete.error && <ErrorState error={complete.error} compact onRetry={submitQuiz} />}
                    <Button
                      variant="primary"
                      size="lg"
                      disabled={!allAnswered}
                      loading={complete.pending}
                      icon={<Trophy className="size-4" />}
                      onClick={submitQuiz}
                      data-testid="reading-submit-quiz"
                    >
                      {L('See my results', 'Xem kết quả')}
                    </Button>
                  </div>
                )}
              </section>

              {result && (
                <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
                  <Card tone="accent" data-testid="reading-result">
                    <div className="grid gap-4 sm:grid-cols-4 min-[1280px]:grid-cols-2">
                      <ResultStat
                        icon={<CheckCircle2 className="size-5 text-success" />}
                        label={L('Quiz', 'Câu hỏi')}
                        value={`${correctCount}/${passage.questions.length}`}
                        sub={`${Math.round(result.accuracy * 100)}%`}
                      />
                      <ResultStat
                        icon={<Gauge className="size-5 text-accent" />}
                        label={L('Speed', 'Tốc độ')}
                        value={L(`${result.entry.wpm} wpm`, `${result.entry.wpm} từ/phút`)}
                        sub={
                          result.entry.wpm >= LEVEL_WPM[passage.cefr]
                            ? L(`On target for ${passage.cefr}`, `Đạt chuẩn ${passage.cefr}`)
                            : L(`Target ${LEVEL_WPM[passage.cefr]} wpm`, `Mục tiêu ${LEVEL_WPM[passage.cefr]} từ/phút`)
                        }
                      />
                      <ResultStat
                        icon={<Clock className="size-5 text-muted" />}
                        label={L('Time', 'Thời gian')}
                        value={formatClock(result.entry.seconds)}
                      />
                      <ResultStat
                        icon={<Trophy className="size-5 text-warning" />}
                        label="XP"
                        value={`+${result.reward.xpGained}`}
                        sub={L(
                          `Reading ${result.skill.cefr} · ${Math.round(result.skill.score)}%`,
                          `Kỹ năng đọc ${result.skill.cefr} · ${Math.round(result.skill.score)}%`,
                        )}
                      />
                    </div>
                  </Card>
                  {/* Bước tiếp theo: một nút chính sang bài gợi ý kế (cùng trình độ), thư viện là liên kết phụ */}
                  <div className="mt-4">
                    <NextStepCard
                      kind="plan"
                      eyebrow={L('Next step', 'Bước tiếp theo')}
                      title={
                        nextPassage
                          ? L(`Read next: ${nextPassage.title}`, `Đọc bài tiếp: ${nextPassage.title}`)
                          : L('Pick your next passage', 'Chọn bài đọc tiếp theo')
                      }
                      why={
                        nextPassage
                          ? `${nextPassage.cefr} · ${tx(CATEGORY_META[nextPassage.category])}`
                          : L('Your reading level and history are saved.', 'Trình độ và lịch sử đọc đã được lưu.')
                      }
                      duration={
                        nextPassage ? L(`${nextPassage.minutes} min`, `${nextPassage.minutes} phút`) : undefined
                      }
                      action={
                        nextPassage
                          ? {
                              label: L('Read next', 'Đọc bài tiếp'),
                              onClick: () => navigate(`/reading/${nextPassage.id}`),
                              testId: 'reading-next',
                            }
                          : { label: L('Back to the library', 'Về thư viện'), onClick: () => navigate('/reading') }
                      }
                      links={
                        nextPassage
                          ? [{ label: L('Back to the library', 'Về thư viện'), onClick: () => navigate('/reading') }]
                          : []
                      }
                      testId="reading-next-step"
                    />
                  </div>
                </motion.div>
              )}

              {phase === 'done' && <RetellPanel passageId={passage.id} />}
            </div>
          )}
        </div>

        <aside
          className={cx(
            'space-y-4',
            phase !== 'reading'
              ? cx('min-[1280px]:hidden', !sideOpen && 'hidden')
              : cx(
                  '@4xl:sticky @4xl:top-4 @4xl:max-h-[calc(100vh-2rem)] @4xl:self-start @4xl:overflow-y-auto',
                  // Vùng hẹp: mở bằng nút trên thanh công cụ, nằm trên bài đọc
                  '@max-4xl:order-first',
                  !sideOpen && '@max-4xl:hidden',
                ),
          )}
          data-testid="reader-side"
        >
          <SegmentedControl<'glossary' | 'notes'>
            value={side}
            onChange={setSide}
            items={[
              { value: 'glossary', label: L('Key words', 'Từ khóa'), count: passage.glossary.length },
              { value: 'notes', label: L('Notes', 'Ghi chú'), count: highlights.length },
            ]}
          />
          {side === 'glossary' ? (
            <GlossaryPanel glossary={passage.glossary} passageId={passage.id} />
          ) : (
            <NotesPanel
              highlights={highlights}
              onUpdate={updateHighlight}
              onDelete={deleteHighlight}
              onJump={jumpToHighlight}
            />
          )}
          {view.history.length > 0 && (
            <Card className="text-body" padding="sm">
              <div className="mb-2 text-caption font-semibold text-muted">
                {L('Your previous reads', 'Các lần đọc trước')}
              </div>
              <ul className="space-y-1 tabular-nums">
                {view.history.slice(0, 5).map((h) => (
                  <li key={h.id} className="flex justify-between text-muted">
                    <span>{L(`${h.wpm} wpm`, `${h.wpm} từ/phút`)}</span>
                    <span>
                      {h.quizCorrect}/{h.quizTotal}
                    </span>
                    <span>{formatClock(h.seconds)}</span>
                  </li>
                ))}
              </ul>
            </Card>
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

// Ô số liệu kết quả
function ResultStat({ icon, label, value, sub }: { icon: ReactNode; label: string; value: string; sub?: string }) {
  return (
    <div>
      <div className="flex items-center gap-1.5 text-caption font-semibold text-muted">
        {icon}
        {label}
      </div>
      <div className="mt-1 font-display text-subtitle font-semibold">{value}</div>
      {sub && <div className="text-caption text-faint">{sub}</div>}
    </div>
  )
}

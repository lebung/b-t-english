// Trình đọc một bài (ReaderPage của desktop): đọc có đồng hồ, chạm từ để tra, tô sáng/ghi chú/giải thích câu,
// đánh dấu đoạn, đọc to, từ vựng của bài, câu hỏi đọc hiểu → kết quả (WPM, XP), kể lại bằng AI
import { BookMarked, BookOpen, Clock, Highlighter, Star } from 'lucide-react'
import { useMemo, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import type { GlossaryEntry, ReadingPassage } from '@shared/content'
import { usePageTitle } from '../../../components/Page'
import {
  Button,
  Card,
  Chip,
  cx,
  LoadingState,
  NotFoundState,
  Notice,
  ProgressBar,
  SectionTitle,
  Sheet,
} from '../../../components/ui'
import { useStopSpeechOnLeave } from '../../../lib/media'
import {
  allPassages,
  bookmarkRows,
  bookmarks,
  CATEGORY_LABEL,
  completeRows,
  formatClock,
  highlightsOf,
  isFavorite,
  library,
  readingLevel,
  splitParagraphs,
  targetWpm,
  toggleFavoriteRow,
  type CompleteResult,
  type StoredPassage,
} from '../../../lib/en-core/reading'
import { useApp } from '../../../store'
import { BottomBar, HelpButton } from '../vocab/parts'
import { WordSheet, type WordTarget } from '../vocab/WordSheet'
import { QuizList, RetellPanel } from './Extras'
import { useAiPassages } from './hooks'
import {
  ReadAlongBar,
  ReadAlongDockButton,
  ReaderSettingsButton,
  ReaderText,
  scrollToParagraph,
  SentenceSheet,
  useReadAlong,
  useReaderPrefs,
  useReadingTimer,
  type Tap,
} from './Text'

type Phase = 'read' | 'quiz' | 'result'

export default function ReadingReader() {
  const { id = '' } = useParams()
  const [ai] = useAiPassages()
  const loaded = useMemo(() => (ai ? allPassages(ai).find((l) => l.passage.id === id) : undefined), [ai, id])
  const passage = loaded?.passage
  const [phase, setPhase] = useState<Phase>('read')
  usePageTitle(passage?.title ?? 'Bài đọc', { back: '/reading', focus: !!passage })
  useStopSpeechOnLeave()

  if (!ai) return <LoadingState cards={1} label="Đang mở bài" />
  if (!passage)
    return (
      <NotFoundState
        message="Bài đọc do AI tạo chỉ có trên máy đã tạo ra nó."
        backTo="/reading"
        backLabel="Về Phiêu lưu đọc"
      />
    )
  return <PassageReader key={passage.id} passage={passage} ai={ai} phase={phase} setPhase={setPhase} />
}

function PassageReader({
  passage,
  ai,
  phase,
  setPhase,
}: {
  passage: ReadingPassage
  ai: StoredPassage[]
  phase: Phase
  setPhase: (p: Phase) => void
}) {
  const navigate = useNavigate()
  const cache = useApp((s) => s.cache)
  const paragraphs = useMemo(() => splitParagraphs(passage.body), [passage.body])
  const highlights = useMemo(() => highlightsOf(cache, passage.id), [cache, passage.id])
  const mark = useMemo(() => bookmarks(cache, passage.id)[0] ?? null, [cache, passage.id])
  const fav = isFavorite(cache, passage.id)
  const level = readingLevel(cache).cefr
  const { prefs, update } = useReaderPrefs()
  const [showSummary, setShowSummary] = useState(prefs.showSummary)
  const [hlMode, setHlMode] = useState(false)
  const [word, setWord] = useState<WordTarget | null>(null)
  const [sentence, setSentence] = useState<Extract<Tap, { kind: 'sentence' | 'highlight' }> | null>(null)
  const [answers, setAnswers] = useState<number[]>(() => passage.questions.map(() => -1))
  const [quizIdx, setQuizIdx] = useState(0)
  const [docOpen, setDocOpen] = useState(false)
  const [result, setResult] = useState<CompleteResult | null>(null)
  const seconds = useReadingTimer(phase === 'read')
  const ra = useReadAlong(paragraphs)
  const textRef = useRef<HTMLDivElement>(null)
  const target = targetWpm(passage.cefr)
  // Bài gợi ý kế (cùng trình độ, chưa đọc, khác bài này) cho nút chính ở màn kết quả
  const nextPassage = useMemo(() => {
    if (phase !== 'result') return null
    const lib = library(cache, ai)
    const id = lib.recommended.find((x) => x !== passage.id)
    return id ? (lib.passages.find((p) => p.id === id) ?? null) : null
  }, [phase, cache, ai, passage.id])

  const onTap = (t: Tap) => {
    if (t.kind === 'word') {
      const g = passage.glossary.find((e) => e.word.toLowerCase() === t.word.toLowerCase())
      setWord({
        word: t.word,
        context: t.sentence,
        sourceModule: 'reading',
        sourceRef: passage.id,
        ...(g ? { entry: g } : {}),
      })
    } else setSentence(t)
  }
  const bookmark = (para: number) => useApp.getState().commit(bookmarkRows(cache, passage, para, new Date()))
  const toggleFav = () => useApp.getState().commit([toggleFavoriteRow(cache, passage.id, passage.title, new Date())])

  const submitted = useRef(false)
  const submit = () => {
    if (submitted.current) return
    ra.stop()
    const res = completeRows(cache, passage, seconds, answers, new Date())
    useApp.getState().commit(res.rows)
    submitted.current = true
    setResult(res)
    setPhase('result')
    textRef.current?.closest('main')?.scrollTo({ top: 0 })
  }

  if (phase === 'quiz') {
    const q = passage.questions[quizIdx]
    const totalQ = passage.questions.length
    const answeredCount = answers.filter((a) => a >= 0).length
    const isLastQ = quizIdx >= totalQ - 1
    return (
      <div className="space-y-3" data-testid="reading-quiz">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-body font-semibold text-muted tabular-nums">
            Câu {quizIdx + 1}/{totalQ} · đã trả lời {answeredCount}/{totalQ}
          </span>
          <Button
            size="sm"
            icon={<BookOpen className="size-4" />}
            onClick={() => setDocOpen(true)}
            data-testid="reading-doc-sheet-open"
          >
            Xem bài đọc
          </Button>
        </div>
        <ProgressBar value={(quizIdx + 1) / Math.max(1, totalQ)} />
        <Notice tone="info">Đồng hồ đã dừng ở {formatClock(seconds)}. Bạn có thể mở lại bài đọc bất cứ lúc nào.</Notice>
        {q && (
          <Card>
            <div className="mb-3 flex items-start gap-2">
              <Chip tone="accent">{quizIdx + 1}</Chip>
              <p className="flex-1 text-body-lg font-medium">{q.prompt}</p>
            </div>
            <div className="space-y-2">
              {q.options.map((o, oi) => {
                const chosen = answers[quizIdx] === oi
                return (
                  <button
                    key={`${o}-${oi}`}
                    type="button"
                    aria-pressed={chosen}
                    onClick={() => setAnswers((a) => a.map((x, k) => (k === quizIdx ? oi : x)))}
                    className={cx(
                      'flex min-h-12 w-full items-center gap-2 rounded-card border px-3.5 py-2.5 text-left text-body-lg transition-colors',
                      chosen
                        ? 'border-accent bg-accent/10 font-semibold'
                        : 'border-line bg-surface-2 active:bg-surface-3',
                    )}
                  >
                    <span className="flex-1">{o}</span>
                  </button>
                )
              })}
            </div>
          </Card>
        )}
        <Sheet open={docOpen} onClose={() => setDocOpen(false)} title={passage.title}>
          <div className="space-y-3 pb-2" data-testid="reading-doc-sheet">
            {showSummary && (
              <p className="rounded-control bg-surface-2 px-3 py-2 text-body text-muted">
                <b className="text-text">Tóm tắt:</b> {passage.summaryVi}
              </p>
            )}
            <ReaderText
              paragraphs={paragraphs}
              highlights={highlights}
              highlightMode={false}
              prefs={prefs}
              onTap={() => undefined}
            />
          </div>
        </Sheet>
        <BottomBar>
          <div className="grid grid-cols-[auto_1fr] gap-2">
            <Button
              size="lg"
              onClick={() => (quizIdx > 0 ? setQuizIdx((i) => Math.max(0, i - 1)) : setPhase('read'))}
              data-testid="reading-quiz-prev"
            >
              {quizIdx > 0 ? 'Câu trước' : 'Đọc lại'}
            </Button>
            {isLastQ ? (
              <Button
                variant="primary"
                size="lg"
                onClick={submit}
                disabled={answers.some((a) => a < 0)}
                data-testid="reading-quiz-submit"
              >
                Nộp bài ({answeredCount}/{totalQ})
              </Button>
            ) : (
              <Button
                variant="primary"
                size="lg"
                onClick={() => setQuizIdx((i) => Math.min(totalQ - 1, i + 1))}
                data-testid="reading-quiz-next"
              >
                Câu tiếp
              </Button>
            )}
          </div>
        </BottomBar>
      </div>
    )
  }

  const retry = () => {
    submitted.current = false
    setAnswers(passage.questions.map(() => -1))
    setQuizIdx(0)
    setDocOpen(false)
    setResult(null)
    setPhase('read')
  }

  if (phase === 'result' && result)
    return (
      <div className="space-y-3" ref={textRef}>
        <Card className="text-center">
          <div className="text-body text-muted">Kết quả</div>
          <div className="font-display text-display font-semibold">
            {result.count}/{result.total}
          </div>
          <div className="mt-2 grid grid-cols-3 gap-2 text-left">
            <Mini label="Thời gian" value={formatClock(result.seconds)} />
            <Mini label="Tốc độ" value={`${result.wpm} từ/phút`} />
            <Mini label="Mục tiêu" value={`${target} từ/phút`} />
          </div>
          <ProgressBar value={Math.min(1, result.wpm / (target * 1.5))} mark={1 / 1.5} className="mt-3" />
          <div className="mt-3 flex flex-wrap justify-center gap-1.5">
            {result.xp > 0 && <Chip tone="accent">+{result.xp} XP</Chip>}
            <Chip>
              Đọc {result.skill.cefr} · {Math.round(result.skill.score)}/100
            </Chip>
          </div>
        </Card>
        <SectionTitle>Đáp án</SectionTitle>
        <QuizList
          questions={passage.questions}
          answers={answers}
          setAnswer={() => undefined}
          checked={result.correct}
        />
        <RetellPanel passageId={passage.id} title={passage.title} body={passage.body} cefr={passage.cefr} />
        {/* Bước tiếp theo (PLAN UX 4.5): bài gợi ý kế cùng trình độ là nút chính, đọc lại là nút phụ */}
        <BottomBar>
          <div className="flex gap-2">
            <Button
              size="lg"
              className={nextPassage ? 'shrink-0' : 'flex-1'}
              onClick={() => (nextPassage ? retry() : navigate('/reading'))}
            >
              {nextPassage ? 'Đọc lại' : 'Thư viện'}
            </Button>
            <Button
              variant="primary"
              size="lg"
              className="min-w-0 flex-1"
              onClick={() => (nextPassage ? navigate(`/reading/${nextPassage.id}`) : retry())}
              data-testid="reading-next"
            >
              <span className="truncate">{nextPassage ? `Bài tiếp: ${nextPassage.title}` : 'Đọc lại bài'}</span>
            </Button>
          </div>
        </BottomBar>
      </div>
    )

  return (
    <div className="space-y-3" ref={textRef}>
      <div className="flex items-center gap-1.5 in-data-font-large:flex-wrap">
        <Chip tone="accent">{passage.cefr}</Chip>
        <Chip>{CATEGORY_LABEL[passage.category]}</Chip>
        <span className="ml-1 flex items-center gap-1 text-caption text-muted">
          <Clock className="size-3.5" /> {formatClock(seconds)}
        </span>
        <span className="flex-1" />
        <button
          type="button"
          aria-label={fav ? 'Bỏ yêu thích' : 'Yêu thích'}
          onClick={toggleFav}
          className="inline-flex size-11 items-center justify-center rounded-control active:bg-surface-2"
        >
          <Star className={fav ? 'size-5 fill-warning text-warning' : 'size-5 text-muted'} />
        </button>
        <ReaderSettingsButton prefs={prefs} update={update} withSummary />
      </div>

      {showSummary ? (
        <Card className="text-body text-muted">
          <b className="text-text">Tóm tắt:</b> {passage.summaryVi}
        </Card>
      ) : (
        <button type="button" className="min-h-11 px-1 text-body text-accent" onClick={() => setShowSummary(true)}>
          Xem tóm tắt tiếng Việt
        </button>
      )}

      {mark && (
        <button
          type="button"
          onClick={() => scrollToParagraph(textRef.current, Number(mark.position.slice(1)) || 0)}
          className="flex min-h-11 items-center gap-2 px-1 text-body text-accent"
        >
          <BookMarked className="size-4" /> Tới đoạn đã đánh dấu
        </button>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant={hlMode ? 'primary' : 'secondary'}
          icon={<Highlighter className="size-4" />}
          onClick={() => setHlMode((v) => !v)}
          aria-pressed={hlMode}
        >
          {hlMode ? 'Đang tô sáng' : 'Tô sáng'}
        </Button>
        <ReadAlongBar ra={ra} from={0} />
        <HelpButton title="Cách đọc trên điện thoại">
          <p>Chạm một từ để xem nghĩa, nghe phát âm và lưu vào kho từ.</p>
          <p>
            Bật <b>Tô sáng</b> rồi chạm một câu để tô màu, ghi chú, nhờ AI giải thích câu hoặc đánh dấu đoạn để đọc
            tiếp.
          </p>
          <p>Đồng hồ chỉ chạy khi màn hình đang mở; tốc độ đọc tính khi bạn nộp bài.</p>
        </HelpButton>
      </div>

      <ReaderText
        paragraphs={paragraphs}
        highlights={highlights}
        highlightMode={hlMode}
        prefs={prefs}
        activePara={ra.current}
        onTap={onTap}
      />

      {passage.glossary.length > 0 && (
        <Glossary
          list={passage.glossary}
          onPick={(g) => setWord({ word: g.word, entry: g, sourceModule: 'reading', sourceRef: passage.id })}
        />
      )}

      {highlights.length > 0 && (
        <Card>
          <div className="mb-2 text-body font-semibold">Ghi chú và tô sáng ({highlights.length})</div>
          <ul className="space-y-2">
            {highlights.map((h) => (
              <li key={h.key}>
                <button
                  type="button"
                  onClick={() => setSentence({ kind: 'highlight', highlight: h, para: 0 })}
                  className="w-full text-left"
                >
                  <span className={cx('text-body', h.note ? '' : 'text-muted')}>“{h.text}”</span>
                  {h.note && <span className="block text-caption text-accent">{h.note}</span>}
                </button>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <BottomBar>
        <div className="flex gap-2">
          <ReadAlongDockButton ra={ra} />
          <Button
            variant="primary"
            size="lg"
            className="min-w-0 flex-1"
            onClick={() => {
              ra.stop()
              setPhase('quiz')
              textRef.current?.closest('main')?.scrollTo({ top: 0 })
            }}
          >
            <span className="truncate">Đọc xong – làm {passage.questions.length} câu hỏi</span>
          </Button>
        </div>
      </BottomBar>

      <WordSheet target={word} level={level} onClose={() => setWord(null)} />
      <SentenceSheet
        tap={sentence}
        passageId={passage.id}
        context={passage.body.slice(0, 3000)}
        level={level}
        onClose={() => setSentence(null)}
        onBookmark={bookmark}
      />
    </div>
  )
}

function Glossary({ list, onPick }: { list: GlossaryEntry[]; onPick: (g: GlossaryEntry) => void }) {
  return (
    <Card>
      <div className="mb-1 text-body font-semibold">Từ vựng của bài</div>
      <ul className="divide-y divide-line">
        {list.map((g) => (
          <li key={g.word}>
            <button
              type="button"
              onClick={() => onPick(g)}
              className="flex min-h-12 w-full items-center gap-2 py-1.5 text-left"
            >
              <span className="font-medium">{g.word}</span>
              <span className="min-w-0 flex-1 truncate text-body text-muted">{g.meaningVi}</span>
              {g.cefr && <Chip>{g.cefr}</Chip>}
            </button>
          </li>
        ))}
      </ul>
    </Card>
  )
}

function Mini({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-card bg-surface-2 px-2 py-2">
      <div className="text-caption text-faint">{label}</div>
      <div className="truncate text-body font-semibold">{value}</div>
    </div>
  )
}

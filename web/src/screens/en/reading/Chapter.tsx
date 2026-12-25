import { bookQuiz } from '@shared/evidence'
import { evidenceRows } from '../../../lib/evidence'
// Đọc một chương sách (BookChapterPage + ChapterExtras của desktop): nhớ đoạn đang đọc, chạm từ, tô sáng,
// đọc to, từ khó (gói CEFR), hoàn thành chương (WPM, XP lần đầu), câu hỏi AI của chương, kể lại
import {
  ArrowLeft,
  ArrowRight,
  BookmarkPlus,
  CheckCircle2,
  Clock,
  Highlighter,
  ListChecks,
  Sparkles,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { bookPassageId, type BookWord } from '@modules/reading/contract'
import type { Question } from '@shared/content'
import { usePageTitle } from '../../../components/Page'
import { Button, Card, Chip, LoadingState, NotFoundState, Notice, SectionTitle, Spinner } from '../../../components/ui'
import { aiErrorText } from '../../../lib/ai'
import { chapterQuizAi } from '../../../lib/en-core/ai'
import {
  bookDb,
  chapterHardWords,
  chapterQuestions,
  checkChapterQuiz,
  clampPosition,
  completeChapter,
  hardWordRows,
  type BodyRecord,
  type BookRecord,
  type ChapterDone,
  type ChapterRecord,
  type QuizChecked,
} from '../../../lib/en-core/books'
import { loadCefrPack } from '../../../lib/en-core/cefr'
import { formatClock, highlightsOf, readingLevel, splitParagraphs } from '../../../lib/en-core/reading'
import { useStopSpeechOnLeave } from '../../../lib/media'
import { client, useApp } from '../../../store'
import { BottomBar, HelpButton } from '../vocab/parts'
import { WordSheet, type WordTarget } from '../vocab/WordSheet'
import { QuizList, RetellPanel } from './Extras'
import { bumpBooks } from './hooks'
import {
  ReadAlongBar,
  ReadAlongDockButton,
  ReaderSettingsButton,
  ReaderText,
  scrollToParagraph,
  SentenceSheet,
  topParagraph,
  useReadAlong,
  useReaderPrefs,
  useReadingTimer,
  type Tap,
} from './Text'

interface Loaded {
  book: BookRecord
  chapter: ChapterRecord
  body: BodyRecord
}

export default function ChapterPage() {
  const { id = '', idx: idxParam = '0' } = useParams()
  const idx = Math.max(0, Math.trunc(Number(idxParam)) || 0)
  const [data, setData] = useState<Loaded | null | undefined>(undefined)
  usePageTitle(data ? data.chapter.title : 'Chương sách', {
    back: `/reading/book/${encodeURIComponent(id)}`,
    focus: !!data,
  })
  useStopSpeechOnLeave()

  useEffect(() => {
    let alive = true
    setData(undefined)
    Promise.all([bookDb.book(id), bookDb.chapters(id), bookDb.body(id, idx)])
      .then(async ([book, chapters, body]) => {
        const chapter = chapters.find((c) => c.idx === idx)
        if (!alive) return
        if (!book || !chapter || !body) return setData(null)
        // mở chương: nhớ chương đang đọc
        const opened = { ...book, lastChapter: idx, lastOpenedAt: new Date().toISOString() }
        await bookDb.putBook(opened).catch(() => undefined)
        if (alive) setData({ book: opened, chapter, body })
      })
      .catch(() => alive && setData(null))
    return () => {
      alive = false
    }
  }, [id, idx])

  if (data === undefined) return <LoadingState cards={1} label="Đang mở chương" />
  if (!data)
    return <NotFoundState title="Không tìm thấy chương" backTo="/reading?tab=books" backLabel="Về sách của tôi" />
  return <ChapterReader key={`${id}:${idx}`} data={data} setData={setData} />
}

function ChapterReader({ data, setData }: { data: Loaded; setData: (d: Loaded) => void }) {
  const { book, chapter, body } = data
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const cache = useApp((s) => s.cache)
  const passageId = bookPassageId(book.id, chapter.idx)
  const paragraphs = useMemo(() => splitParagraphs(body.body), [body.body])
  const highlights = useMemo(() => highlightsOf(cache, passageId), [cache, passageId])
  const level = readingLevel(cache).cefr
  const { prefs, update } = useReaderPrefs()
  const [hlMode, setHlMode] = useState(false)
  const [word, setWord] = useState<WordTarget | null>(null)
  const [sentence, setSentence] = useState<Extract<Tap, { kind: 'sentence' | 'highlight' }> | null>(null)
  const [done, setDone] = useState<ChapterDone | null>(null)
  const seconds = useReadingTimer(!done)
  const ra = useReadAlong(paragraphs)
  const textRef = useRef<HTMLDivElement>(null)
  const prev = chapter.idx > 0 ? chapter.idx - 1 : null
  const next = chapter.idx + 1 < book.chapters ? chapter.idx + 1 : null
  const chapterUrl = (i: number) => `/reading/book/${encodeURIComponent(book.id)}/${i}`

  // Mở lại đúng đoạn đã dừng (hoặc đoạn từ sổ tay/tìm kiếm)
  useEffect(() => {
    const p = params.get('p')
    const at = p !== null ? Number(p) : (chapter.position ?? 0)
    if (at > 0) requestAnimationFrame(() => scrollToParagraph(textRef.current, at))
    // chỉ khi mở chương
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Lưu đoạn đang đọc khi cuộn (chậm 1,5 giây) và khi rời màn
  const lastSaved = useRef(chapter.position)
  const savePosition = useCallback(() => {
    if (done) return
    const para = clampPosition(body.body, topParagraph(textRef.current))
    if (para === lastSaved.current) return
    lastSaved.current = para
    void bookDb.putChapter({ ...chapter, position: para }).catch(() => undefined)
  }, [body.body, chapter, done])
  useEffect(() => {
    const main = textRef.current?.closest('main')
    if (!main) return
    let t: number | undefined
    const onScroll = () => {
      window.clearTimeout(t)
      t = window.setTimeout(savePosition, 1500)
    }
    main.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      main.removeEventListener('scroll', onScroll)
      window.clearTimeout(t)
      savePosition()
    }
  }, [savePosition])

  const onTap = (t: Tap) => {
    if (t.kind === 'word') setWord({ word: t.word, context: t.sentence, sourceModule: 'reading', sourceRef: passageId })
    else setSentence(t)
  }
  const keepPlace = (para: number) => {
    lastSaved.current = para || null
    void bookDb.putChapter({ ...chapter, position: clampPosition(body.body, para) }).catch(() => undefined)
  }

  const finish = async () => {
    ra.stop()
    const res = completeChapter(useApp.getState().cache, book, chapter, seconds, new Date())
    if (res.rows.length) useApp.getState().commit(res.rows)
    await Promise.all([bookDb.putChapter(res.chapter), bookDb.putBook(res.book)]).catch(() => undefined)
    bumpBooks()
    setDone(res)
    setData({ book: res.book, chapter: res.chapter, body })
    textRef.current?.closest('main')?.scrollTo({ top: 0 })
  }

  if (done)
    return (
      <div className="space-y-3" ref={textRef}>
        <Card className="text-center">
          <CheckCircle2 className="mx-auto size-10 text-success" />
          <h2 className="mt-2 font-display text-subtitle font-semibold">
            {done.tooFast ? 'Bạn đọc nhanh bất thường' : done.firstTime ? 'Đã đọc xong chương!' : 'Đọc lại xong chương'}
          </h2>
          <div className="mt-2 text-body text-muted">
            {formatClock(done.seconds)} · {done.wpm} từ/phút
          </div>
          {done.tooFast && (
            <p className="mt-2 text-body text-warning">
              Hơn 600 từ/phút thường là lướt qua, nên chương chưa được tính. Đọc kỹ rồi bấm hoàn thành lại nhé.
            </p>
          )}
          {done.xp > 0 && (
            <div className="mt-3">
              <Chip tone="accent">+{done.xp} XP</Chip>
            </div>
          )}
        </Card>
        <HardWords body={body.body} bookId={book.id} idx={chapter.idx} />
        <ChapterQuiz data={{ book, chapter: data.chapter, body }} onChanged={setData} />
        <RetellPanel
          passageId={`book:${chapter.bookId}:${chapter.idx}`}
          title={`${book.title} – ${chapter.title}`}
          body={body.body}
          cefr={book.cefr}
        />
        <BottomBar>
          <div className="grid grid-cols-2 gap-2">
            <Button size="lg" onClick={() => navigate(`/reading/book/${encodeURIComponent(book.id)}`)}>
              Mục lục
            </Button>
            {next !== null ? (
              <Button
                variant="primary"
                size="lg"
                icon={<ArrowRight className="size-4" />}
                onClick={() => navigate(chapterUrl(next))}
              >
                Chương kế
              </Button>
            ) : (
              <Button variant="primary" size="lg" onClick={() => setDone(null)}>
                Đọc lại
              </Button>
            )}
          </div>
        </BottomBar>
      </div>
    )

  return (
    <div className="space-y-3" ref={textRef}>
      <div className="flex items-center gap-1.5">
        <Chip tone="accent">{book.cefr}</Chip>
        <span className="truncate text-caption text-muted">
          {chapter.idx + 1}/{book.chapters} · {chapter.words} từ
        </span>
        <span className="ml-1 flex shrink-0 items-center gap-1 text-caption text-muted">
          <Clock className="size-3.5" /> {formatClock(seconds)}
        </span>
        <span className="flex-1" />
        <ReaderSettingsButton prefs={prefs} update={update} />
      </div>
      {chapter.completedAt && (
        <Notice tone="info">
          Bạn đã đọc xong chương này{chapter.wpm ? ` (${chapter.wpm} từ/phút)` : ''}. Đọc lại nhanh hơn sẽ cập nhật tốc
          độ.
        </Notice>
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
        <ReadAlongBar ra={ra} from={topParagraph(textRef.current)} />
        <HelpButton title="Đọc sách trên điện thoại">
          <p>App tự nhớ đoạn bạn đang đọc; lần sau mở chương sẽ cuộn tới đó.</p>
          <p>Chạm một từ để tra và lưu. Bật “Tô sáng” rồi chạm câu để tô màu, ghi chú, nhờ AI giải thích.</p>
          <p>
            Bấm “Hoàn thành chương” ở cuối để tính thời gian và tốc độ đọc. Lần đầu xong chương mới được XP; đọc nhanh
            hơn 600 từ/phút bị coi là lướt và không được tính.
          </p>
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

      <HardWords body={body.body} bookId={book.id} idx={chapter.idx} />

      <div className="grid grid-cols-2 gap-2">
        <Button
          icon={<ArrowLeft className="size-4" />}
          disabled={prev === null}
          onClick={() => prev !== null && navigate(chapterUrl(prev))}
        >
          Chương trước
        </Button>
        <Button disabled={next === null} onClick={() => next !== null && navigate(chapterUrl(next))}>
          Chương sau <ArrowRight className="size-4" />
        </Button>
      </div>

      <BottomBar>
        <div className="flex gap-2">
          <ReadAlongDockButton ra={ra} />
          <Button
            variant="primary"
            size="lg"
            className="min-w-0 flex-1"
            icon={<CheckCircle2 className="size-5" />}
            onClick={() => void finish()}
          >
            Hoàn thành chương
          </Button>
        </div>
      </BottomBar>

      <WordSheet target={word} level={level} onClose={() => setWord(null)} />
      <SentenceSheet
        tap={sentence}
        passageId={passageId}
        context={body.body.slice(0, 3000)}
        level={level}
        onClose={() => setSentence(null)}
        onBookmark={keepPlace}
      />
      <Link
        to={`/reading/book/${encodeURIComponent(book.id)}`}
        className="block py-2 text-center text-body text-accent"
      >
        Mục lục và sổ tay của sách
      </Link>
    </div>
  )
}

// Từ khó của chương (cao hơn trình độ đọc), lưu cả lượt vào kho từ kèm câu chứa từ
function HardWords({ body, bookId, idx }: { body: string; bookId: string; idx: number }) {
  const cache = useApp((s) => s.cache)
  const level = readingLevel(cache).cefr
  const [words, setWords] = useState<BookWord[] | null>(null)
  const [failed, setFailed] = useState(false)
  const [status, setStatus] = useState<string | null>(null)
  useEffect(() => {
    let alive = true
    loadCefrPack()
      .then((pack) => alive && setWords(chapterHardWords(body, pack.lookup, level)))
      .catch(() => alive && setFailed(true))
    return () => {
      alive = false
    }
  }, [body, level])
  const saveAll = () => {
    if (!words) return
    const res = hardWordRows(useApp.getState().cache, bookId, idx, body, words, new Date())
    if (res.rows.length) useApp.getState().commit(res.rows)
    setStatus(res.saved ? `Đã lưu ${res.saved}/${res.total} từ vào kho từ.` : 'Các từ này đã có trong kho từ.')
  }
  if (failed) return null
  if (!words)
    return (
      <Card className="flex items-center gap-2 text-body text-muted">
        <Spinner /> Đang tìm từ khó…
      </Card>
    )
  if (!words.length) return null
  return (
    <Card>
      <div className="mb-1 flex items-center gap-2">
        <span className="flex-1 text-body font-semibold">Từ khó trong chương ({words.length})</span>
        <HelpButton title="Từ khó">
          <p>Từ cao hơn trình độ đọc của bạn ({level}) theo danh sách từ CEFR, xếp theo thứ tự xuất hiện.</p>
          <p>“Lưu tất cả” thêm các từ vào kho từ kèm câu trong sách để ôn bằng thẻ.</p>
        </HelpButton>
      </div>
      <ul className="divide-y divide-line">
        {words.map((w) => (
          <li key={w.word} className="flex items-center gap-2 py-1.5 text-body">
            <span className="font-medium">{w.word}</span>
            <Chip>{w.cefr}</Chip>
            <span className="min-w-0 flex-1 truncate text-muted">{w.vi.join('; ')}</span>
            {w.count > 1 && <span className="text-caption text-faint">×{w.count}</span>}
          </li>
        ))}
      </ul>
      <Button className="mt-2 w-full" icon={<BookmarkPlus className="size-4" />} onClick={saveAll}>
        Lưu tất cả vào kho từ
      </Button>
      {status && (
        <div className="mt-2">
          <Notice tone="info">{status}</Notice>
        </div>
      )}
    </Card>
  )
}

// Câu hỏi đọc hiểu AI của chương: tạo một lần rồi lưu trên máy; chấm lần đầu mới cộng kỹ năng
function ChapterQuiz({ data, onChanged }: { data: Loaded; onChanged: (d: Loaded) => void }) {
  const { book, chapter, body } = data
  const [questions, setQuestions] = useState<Question[] | null>(body.quiz)
  const [answers, setAnswers] = useState<number[]>([])
  const [runId, setRunId] = useState(() => crypto.randomUUID())
  const [checked, setChecked] = useState<QuizChecked | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const make = async (fresh: boolean) => {
    if (questions && !fresh) return
    setBusy(true)
    setError(null)
    try {
      const out = await chapterQuizAi(client, {
        bookTitle: book.title,
        chapterTitle: chapter.title,
        body: body.body,
        cefr: book.cefr,
      })
      const qs = chapterQuestions(book.id, chapter.idx, out.questions)
      await bookDb.putBody({ ...body, quiz: qs }).catch(() => undefined)
      setQuestions(qs)
      setAnswers(qs.map(() => -1))
      setRunId(crypto.randomUUID())
      setChecked(null)
      onChanged({ book, chapter, body: { ...body, quiz: qs } })
    } catch (e) {
      setError(aiErrorText(e))
    } finally {
      setBusy(false)
    }
  }
  const check = async () => {
    if (!questions) return
    const res = checkChapterQuiz(useApp.getState().cache, chapter, questions, answers, new Date())
    res.rows.push(
      ...evidenceRows(useApp.getState().cache, bookQuiz(chapter.bookId, chapter.idx, res.correct), new Date(), runId),
    )
    if (res.rows.length) useApp.getState().commit(res.rows)
    await bookDb.putChapter(res.chapter).catch(() => undefined)
    bumpBooks()
    setChecked(res)
    onChanged({ book, chapter: res.chapter, body })
  }

  return (
    <div className="space-y-2">
      <SectionTitle>Câu hỏi đọc hiểu</SectionTitle>
      {!questions ? (
        <Card>
          <p className="text-body text-muted">
            AI tạo vài câu hỏi trắc nghiệm từ chương này để kiểm tra bạn hiểu bài (1 lượt AI).
          </p>
          <Button
            className="mt-2 w-full"
            icon={<Sparkles className="size-4" />}
            loading={busy}
            onClick={() => void make(false)}
          >
            Tạo câu hỏi
          </Button>
        </Card>
      ) : (
        <>
          {chapter.quizTotal !== null && !checked && (
            <p className="px-1 text-caption text-faint">
              Lần trước: {chapter.quizCorrect}/{chapter.quizTotal} câu đúng.
            </p>
          )}
          <QuizList
            questions={questions}
            answers={answers.length ? answers : questions.map(() => -1)}
            setAnswer={(i, v) =>
              setAnswers((a) => (a.length ? a : questions.map(() => -1)).map((x, k) => (k === i ? v : x)))
            }
            checked={checked ? checked.correct : null}
          />
          {checked ? (
            <Card className="text-center">
              <div className="font-display text-title font-semibold">
                {checked.score}/{checked.total}
              </div>
              {checked.skill && (
                <div className="mt-1 text-caption text-muted">
                  Kỹ năng đọc {checked.skill.cefr} · {Math.round(checked.skill.score)}/100
                </div>
              )}
              {!checked.firstTime && (
                <div className="mt-1 text-caption text-faint">Làm lại không cộng thêm tiến độ.</div>
              )}
              <Button
                className="mt-2 w-full"
                icon={<ListChecks className="size-4" />}
                onClick={() => {
                  setRunId(crypto.randomUUID())
                  setChecked(null)
                  setAnswers(questions.map(() => -1))
                }}
              >
                Làm lại
              </Button>
            </Card>
          ) : (
            <Button
              variant="primary"
              className="w-full"
              disabled={answers.length !== questions.length || answers.some((a) => a < 0)}
              onClick={() => void check()}
            >
              Chấm điểm
            </Button>
          )}
          <Button variant="ghost" className="w-full" loading={busy} onClick={() => void make(true)}>
            Tạo bộ câu hỏi mới
          </Button>
        </>
      )}
      {error && <Notice tone="danger">{error}</Notice>}
    </div>
  )
}

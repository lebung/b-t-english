// Bài học một Learning Objective (PLAN UX 2.9): khung bài đọc dài ReadingLayout (mục lục gập được, tiến độ đọc,
// nhớ chỗ đọc, "Luyện phần này" dính đáy); nội dung, bẫy thường gặp, cặp hay nhầm; thuật ngữ trong bài gom thành
// danh sách gập; cuối bài tự kiểm tra 3 câu có sẵn và "Bài tiếp theo" ghi tên tiếng Việt
import {
  AlertTriangle,
  ArrowLeftRight,
  BookA,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  ListChecks,
  MessageCircleQuestion,
  Stethoscope,
  Target,
  XCircle,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { LESSON_ORIGIN } from '@modules/istqb/main/content'
import { CONFIDENCE_VI } from '@modules/istqb/shared/analysis'
import type { GlossaryEntry, Question } from '@modules/istqb/shared/types'
import { readExamLang, type ExamLang } from '@shared/istqbExamLang'
import { chapterLabel, kLabel } from '@shared/istqbLabels'
import { mentionedTerms, pickSelfCheck, READING_TEXT, readingDocId, selfCheckScore } from '@shared/reading'
import { OptionList } from '../../components/ExamKit'
import { Markdown } from '../../components/Markdown'
import { usePageTitle } from '../../components/Page'
import { ReadingHeading, ReadingLayout } from '../../components/Reading'
import { Button, Card, Chip, Empty, LinkButton, NotFoundState, ProgressBar, Sheet } from '../../components/ui'
import { GLOSSARY } from '../../lib/glossary'
import { usePrefs } from '../../usePrefs'
import { bandLabel, BandChip, LESSONS, LocalizedQuestion, SYLLABUS, useIstqb, useRunning } from './parts'

// Tìm LO trên ISTQB Testing Body of Knowledge (trang web chính thức), như desktop openTbok
const tbokUrl = (q: string) => `https://tbok.istqb.org/search?q=${encodeURIComponent(q).replace(/%20/g, '+')}`

const sameSet = (a: string[], b: string[]) => a.length === b.length && a.every((x) => b.includes(x))

// Tự kiểm tra cuối bài: từng câu một, chọn rồi "Kiểm tra", hiện đúng/sai và lời giải. Không lưu, không tính thống kê.
function SelfCheck({ items, lang, onPractice }: { items: Question[]; lang: ExamLang; onPractice: () => void }) {
  const [i, setI] = useState(0)
  const [given, setGiven] = useState<string[]>([])
  const [checked, setChecked] = useState(false)
  const [right, setRight] = useState(0)
  const done = i >= items.length
  const q = items[i]
  if (done)
    return (
      <Card padding="sm" className="space-y-2" data-testid="istqb-self-check-done" data-reading-skip>
        <p className="font-semibold">
          {selfCheckScore(right, items.length)} câu tự kiểm tra
          {right === items.length ? ' – nắm chắc phần này.' : ' – nên luyện thêm phần này.'}
        </p>
        <div className="grid grid-cols-2 gap-2">
          <Button
            onClick={() => {
              setI(0)
              setGiven([])
              setChecked(false)
              setRight(0)
            }}
          >
            Làm lại
          </Button>
          <Button onClick={onPractice} icon={<Target className="size-4" />}>
            Luyện thêm
          </Button>
        </div>
      </Card>
    )
  if (!q) return null
  const multi = q.select > 1
  const ok = sameSet(given, q.answer)
  const choose = (k: string) => {
    if (checked) return
    setGiven((g) => (multi ? (g.includes(k) ? g.filter((x) => x !== k) : [...g, k]) : [k]))
  }
  const check = () => {
    setChecked(true)
    if (ok) setRight((r) => r + 1)
  }
  const next = () => {
    setI(i + 1)
    setGiven([])
    setChecked(false)
  }
  return (
    <Card padding="sm" className="space-y-3" data-testid="istqb-self-check" data-reading-skip>
      <div className="flex items-center gap-2 text-caption text-muted">
        <span className="font-semibold text-text tabular-nums">
          Câu {i + 1}/{items.length}
        </span>
        <ProgressBar value={i / items.length} className="flex-1" />
      </div>
      <LocalizedQuestion
        it={{ qid: q.id, stem: q.stem, options: q.options }}
        lang={lang}
        locked
        select={q.select}
        textClass="space-y-2 text-body leading-relaxed"
        renderOptions={(options) => (
          <OptionList
            options={options}
            given={given}
            correct={q.answer}
            multi={multi}
            revealed={checked}
            onChoose={choose}
          />
        )}
      />
      {checked && (
        <div className="space-y-1.5 text-body leading-relaxed" data-testid="istqb-self-check-result">
          <p className={ok ? 'font-semibold text-success' : 'font-semibold text-danger'}>
            {ok ? (
              <CheckCircle2 className="mr-1 inline size-4 align-[-3px]" />
            ) : (
              <XCircle className="mr-1 inline size-4 align-[-3px]" />
            )}
            {ok ? 'Đúng' : `Chưa đúng · Đáp án: ${q.answer.join(', ').toUpperCase()}`}
          </p>
          {q.explanation?.explanationVi && <p className="text-muted">{q.explanation.explanationVi}</p>}
        </div>
      )}
      {checked ? (
        <Button className="w-full" onClick={next}>
          {i + 1 < items.length ? 'Câu tiếp' : 'Xem kết quả'}
        </Button>
      ) : (
        <Button className="w-full" onClick={check} disabled={given.length < q.select}>
          Kiểm tra
        </Button>
      )}
    </Card>
  )
}

// Thuật ngữ trong bài: một dòng gập "Thuật ngữ trong bài · N", mở ra thì thuật ngữ được nhắc trong bài,
// rồi một dòng "Xem thêm M thuật ngữ chương X"
function LessonTerms({
  inLesson,
  rest,
  chapter,
  onOpen,
}: {
  inLesson: GlossaryEntry[]
  rest: GlossaryEntry[]
  chapter: number
  onOpen: (t: GlossaryEntry) => void
}) {
  const [more, setMore] = useState(false)
  const chip = (t: GlossaryEntry) => (
    <button
      key={t.slug}
      type="button"
      onClick={() => onOpen(t)}
      className="min-h-11 rounded-control border border-line bg-surface px-2 py-1 text-left text-caption active:bg-surface-2"
    >
      <span lang="en">{t.name}</span> <span className="text-faint">· {t.termVi}</span>
    </button>
  )
  const total = inLesson.length + rest.length
  return (
    <details className="group rounded-card border border-line bg-surface" data-testid="istqb-lesson-terms-box">
      <summary className="flex min-h-12 cursor-pointer list-none items-center gap-2 px-4 text-body font-semibold [&::-webkit-details-marker]:hidden">
        <BookA className="size-4 shrink-0 text-accent" />
        <span className="flex-1">
          {inLesson.length > 0
            ? `${READING_TEXT.terms} · ${inLesson.length}`
            : `Thuật ngữ chương ${chapter} · ${total}`}
        </span>
        <ChevronDown className="size-4 shrink-0 text-faint transition-transform group-open:rotate-180" />
      </summary>
      <div className="space-y-2 border-t border-line p-3">
        <div className="flex flex-wrap gap-1.5" data-testid="istqb-lesson-terms">
          {(inLesson.length > 0 ? inLesson : rest).map(chip)}
        </div>
        {inLesson.length > 0 && rest.length > 0 && (
          <>
            <button
              type="button"
              onClick={() => setMore((v) => !v)}
              aria-expanded={more}
              className="flex min-h-11 items-center gap-1 text-caption font-semibold text-accent"
              data-testid="istqb-lesson-terms-more"
            >
              {more ? 'Ẩn thuật ngữ khác' : `Xem thêm ${rest.length} thuật ngữ chương ${chapter}`}
              <ChevronDown className={more ? 'size-4 rotate-180' : 'size-4'} />
            </button>
            {more && <div className="flex flex-wrap gap-1.5">{rest.map(chip)}</div>}
          </>
        )}
        <Link to="/istqb/glossary" className="flex min-h-11 items-center text-caption font-semibold text-accent">
          Mở bảng thuật ngữ
        </Link>
      </div>
    </details>
  )
}

// Nút sang bài trước/sau: tên bài tiếng Việt là chính, mã LO là phụ (PLAN 2.8)
function LessonLink({ id, dir }: { id: string; dir: 'prev' | 'next' }) {
  const title = LESSONS[id]?.titleVi ?? SYLLABUS.los.find((x) => x.id === id)?.text ?? id
  const next = dir === 'next'
  return (
    <Link
      to={`/istqb/learn/${id}`}
      replace
      className={
        'flex min-h-14 items-center gap-2 rounded-card border border-line bg-surface px-3 py-2 active:bg-surface-2' +
        (next ? ' border-accent/40' : '')
      }
      data-testid={`istqb-lesson-${dir}`}
    >
      {!next && <ChevronLeft className="size-4 shrink-0 text-faint" />}
      <span className="min-w-0 flex-1">
        <span className="block text-caption text-muted">
          {next ? READING_TEXT.next : READING_TEXT.prev} · <span className="tabular-nums">{id}</span>
        </span>
        <span className="block text-body font-semibold">{title}</span>
      </span>
      {next && <ChevronRight className="size-4 shrink-0 text-faint" />}
    </Link>
  )
}

export default function IstqbLesson() {
  usePageTitle('Bài học', { back: '/istqb/learn' })
  const { lo = '' } = useParams()
  const navigate = useNavigate()
  const { mastery, questions } = useIstqb()
  const running = useRunning()
  const [acct] = usePrefs()
  const [term, setTerm] = useState<GlossaryEntry | null>(null)
  const chapterN = SYLLABUS.los.find((x) => x.id === lo)?.chapter
  const lesson = LESSONS[lo]
  const terms = useMemo(() => {
    const all = chapterN ? GLOSSARY.terms.filter((t) => t.chapters.includes(chapterN)) : []
    const text = lesson ? `${lesson.summaryVi}\n${lesson.bodyVi}\n${lesson.trapsVi.join('\n')}` : ''
    const inLesson = mentionedTerms(all, text)
    return { inLesson, rest: all.filter((t) => !inLesson.includes(t)) }
  }, [chapterN, lesson])
  const pool = useMemo(
    () => questions.filter((q) => q.lo === lo && q.status === 'approved' && !q.official),
    [questions, lo],
  )
  const selfCheck = useMemo(() => pickSelfCheck(pool, lo), [pool, lo])
  const i = SYLLABUS.los.findIndex((x) => x.id === lo)
  const info = SYLLABUS.los[i]
  if (!info) return <NotFoundState backTo="/istqb/learn" backLabel="Về danh sách bài học" />
  const m = mastery.find((x) => x.lo === lo)
  const prev = SYLLABUS.los[i - 1]
  const next = SYLLABUS.los[i + 1]
  const practice = () => navigate(`/istqb/practice?lo=${encodeURIComponent(lo)}`)
  // Ngôn ngữ đề thi đã chọn ở Luyện thi ('bi' cũ đọc như 'vi', PLAN 2.4)
  const lang = readExamLang(acct.istqbLang)

  const header = (
    <>
      <div>
        <div className="flex flex-wrap items-center gap-1.5">
          <Chip tone="accent">{info.id}</Chip>
          <Chip>{kLabel(info.k)}</Chip>
          <Chip>{chapterLabel(info.chapter)}</Chip>
        </div>
        <h2 className="mt-2 font-display text-title font-semibold leading-tight">{lesson?.titleVi ?? info.text}</h2>
        <p className="mt-1 text-body italic text-muted">{info.text}</p>
      </div>

      <Card padding="sm" className="space-y-2">
        {m && m.answered > 0 ? (
          <>
            <div className="flex flex-wrap items-center gap-2 text-body font-semibold">
              Mức nắm vững <BandChip band={m.shownBand} />
            </div>
            <div className="text-caption text-muted">
              {bandLabel(m.shownBand)} · {m.sessions} phiên · {CONFIDENCE_VI[m.confidence]}
              {m.recurringError ? ' · sai lặp lại' : ''}
            </div>
            <div>
              <div className="mb-1 flex justify-between text-caption text-muted">
                <span>Tỉ lệ đúng của bạn</span>
                <span className="tabular-nums">
                  {m.pct}% · {m.correct}/{m.answered} câu
                </span>
              </div>
              <ProgressBar value={m.pct / 100} mark={0.65} />
            </div>
          </>
        ) : (
          <p className="text-body text-muted">Bạn chưa làm câu nào thuộc LO này.</p>
        )}
        <p className="text-caption text-faint" data-testid="istqb-lesson-bank-count">
          {pool.length} câu luyện tập trong ngân hàng
        </p>
      </Card>

      <div className="grid grid-cols-2 gap-2">
        <LinkButton
          to={`/istqb/tutor?lo=${encodeURIComponent(lo)}`}
          className="w-full"
          icon={<MessageCircleQuestion className="size-4" />}
          data-testid="istqb-lesson-tutor"
        >
          Hỏi gia sư
        </LinkButton>
        <LinkButton
          to={`/istqb/practice?diag=${encodeURIComponent(lo)}`}
          className="w-full"
          icon={<Stethoscope className="size-4" />}
          data-testid="istqb-lesson-diagnose"
        >
          Chẩn đoán LO
        </LinkButton>
      </div>
    </>
  )

  const footer = (
    <>
      <ReadingHeading icon={<ListChecks className="size-4 text-accent" />}>{READING_TEXT.selfCheck}</ReadingHeading>
      {running ? (
        <p className="text-body text-muted" data-testid="istqb-self-check-hidden">
          Đang có bài làm dở: tự kiểm tra tạm ẩn để không lộ đáp án. Làm xong bài rồi quay lại nhé.
        </p>
      ) : selfCheck.length > 0 ? (
        <>
          <p className="text-caption text-faint">{READING_TEXT.selfCheckNote}</p>
          <SelfCheck key={lo} items={selfCheck} lang={lang} onPractice={practice} />
        </>
      ) : (
        <p className="text-body text-muted">
          Ngân hàng chưa có câu đã duyệt cho LO này. Bấm “{READING_TEXT.practice}” để luyện câu cùng chương.
        </p>
      )}
      <div className="space-y-2 pt-2">
        {next && <LessonLink id={next.id} dir="next" />}
        {prev && <LessonLink id={prev.id} dir="prev" />}
      </div>
    </>
  )

  return (
    <ReadingLayout
      key={lo}
      docId={readingDocId('istqb-lesson', lo)}
      header={header}
      footer={footer}
      action={{ icon: <Target className="size-4" />, onClick: practice }}
    >
      {!lesson ? (
        <Empty
          title="Bài học cho LO này chưa có"
          description="Bạn vẫn luyện được câu hỏi của LO này."
          primary={
            <Button variant="primary" onClick={practice}>
              Luyện LO này
            </Button>
          }
        />
      ) : (
        <>
          <Card tone="accent">
            <p className="text-body leading-relaxed">{lesson.summaryVi}</p>
          </Card>
          <Markdown text={lesson.bodyVi} className="space-y-3 text-body" />
          {lesson.trapsVi.length > 0 && (
            <>
              <ReadingHeading icon={<AlertTriangle className="size-4 text-warning" />}>
                Bẫy thường gặp trong đề
              </ReadingHeading>
              <Card className="space-y-2">
                {lesson.trapsVi.map((t) => (
                  <p key={t} className="flex gap-2 text-body leading-relaxed">
                    <span className="text-warning">•</span>
                    <span>{t}</span>
                  </p>
                ))}
              </Card>
            </>
          )}
          {lesson.confuseVi.length > 0 && (
            <>
              <ReadingHeading icon={<ArrowLeftRight className="size-4 text-accent" />}>Dễ nhầm</ReadingHeading>
              <div className="space-y-2">
                {lesson.confuseVi.map((c) => (
                  <Card key={c.a + c.b} padding="sm">
                    <div className="flex flex-wrap items-center gap-1.5 text-body font-semibold">
                      <span>{c.a}</span>
                      <span className="text-faint">↔</span>
                      <span>{c.b}</span>
                    </div>
                    <p className="mt-1 text-body text-muted">{c.noteVi}</p>
                  </Card>
                ))}
              </div>
            </>
          )}
          <p className="text-caption text-faint">
            Syllabus mục {lesson.syllabusRef}. {LESSON_ORIGIN[lesson.origin]}.
          </p>
        </>
      )}

      {terms.inLesson.length + terms.rest.length > 0 && (
        <LessonTerms inLesson={terms.inLesson} rest={terms.rest} chapter={info.chapter} onOpen={setTerm} />
      )}

      <a
        href={tbokUrl(info.text)}
        target="_blank"
        rel="noreferrer"
        className="flex min-h-11 items-center justify-center gap-1.5 rounded-control text-body font-semibold text-accent active:bg-surface-2"
        data-testid="istqb-lesson-tbok"
      >
        <ExternalLink className="size-4" /> Tra LO này trên ISTQB TBoK (trang chính thức)
      </a>

      {/* Sheet nằm trong vùng đọc: tiêu đề của nó không vào mục lục */}
      <div data-reading-skip>
        <Sheet open={!!term} onClose={() => setTerm(null)} title={term?.name ?? ''}>
          {term && (
            <div className="space-y-2.5 text-body leading-relaxed">
              <p className="text-muted">{term.termVi}</p>
              <blockquote lang="en" className="border-l-4 border-accent/50 pl-3 italic">
                {term.definition}
              </blockquote>
              {term.explainVi && <p>{term.explainVi}</p>}
              {term.exampleVi && (
                <p className="rounded-control bg-surface-2 px-3 py-2 text-muted">
                  <span className="font-semibold text-text">Ví dụ: </span>
                  {term.exampleVi}
                </p>
              )}
              <p className="text-caption text-faint">ISTQB Glossary (CC BY 4.0)</p>
            </div>
          )}
        </Sheet>
      </div>
    </ReadingLayout>
  )
}

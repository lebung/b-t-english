// Một bài học: LO, mức nắm vững, giải thích tiếng Việt, bẫy thi, cặp dễ nhầm, thuật ngữ và bài trước/sau.
// Khung đọc dùng chung ReadingLayout (PLAN 2.9): mục lục, tiến độ đọc, nhớ chỗ đọc, "Luyện phần này" dính đáy,
// cuối bài có "Tự kiểm tra" (3–4 câu chưa làm của LO, lấy từ ngân hàng) và bài tiếp theo kèm tên bài.
import {
  ArrowLeft,
  ArrowRight,
  BookA,
  ChevronDown,
  Dumbbell,
  ExternalLink,
  GraduationCap,
  Lightbulb,
  MessageCircleQuestion,
  Shuffle,
  Stethoscope,
  TriangleAlert,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { NAMES } from '@shared/names'
import { useOnline } from '@shared/useOnline'
import { READING_TEXT, ReadingLayout } from '@/components/learning'
import {
  Badge,
  Button,
  cx,
  EmptyState,
  ErrorState,
  isNotFound,
  LoadingBlock,
  NotFoundState,
  PageHeader,
} from '@/components/ui'
import { toApiError, useApi } from '@/lib/api'
import { Markdown } from '../../../code/renderer/components/Markdown'
import type { GlossaryEntry } from '../../shared/types'
import { BandBadge, CONFIDENCE, openTbok } from '../components/common'
import { BackLink, Callout, learnStatusOf, Meter, Panel, StatusPill } from '../components/kit'
import { nonNativePref, startDiagnostic } from '../diagnostic'
import { chapterLabel, kLabel } from '../labels'
import { LESSON_TEXT, lessonReadingKey, termsInLesson } from '../lesson'
import { useLoTitles } from '../loTitles'
import { useExamStart } from '../startGuard'

// Thuật ngữ của chương gom thành danh sách gập được (thay bức tường chip)
function TermList({ chapter, terms, inLesson }: { chapter: number; terms: GlossaryEntry[]; inLesson: Set<string> }) {
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const sorted = useMemo(
    () => [...terms].sort((a, b) => Number(inLesson.has(b.slug)) - Number(inLesson.has(a.slug))),
    [terms, inLesson],
  )
  const title = LESSON_TEXT.terms(chapter, terms.length)
  return (
    <section
      className="rounded-card border border-line bg-surface shadow-card"
      data-reading-section
      data-reading-title={`Thuật ngữ chương ${chapter}`}
      data-testid="istqb-lesson-terms"
    >
      <h2>
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
          className="flex min-h-14 w-full items-center gap-3 px-5 py-3 text-left"
          data-testid="istqb-lesson-terms-toggle"
        >
          <span className="flex size-9 shrink-0 items-center justify-center rounded-control bg-surface-2 text-muted">
            <BookA className="size-[18px]" aria-hidden />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block font-display text-body-lg leading-tight font-semibold">{title}</span>
            {inLesson.size > 0 && (
              <span className="mt-0.5 block text-caption text-muted">{LESSON_TEXT.termsInLesson(inLesson.size)}</span>
            )}
          </span>
          <ChevronDown
            className={cx('size-4 shrink-0 text-muted transition-transform', open && 'rotate-180')}
            aria-hidden
          />
        </button>
      </h2>
      {open && (
        <div className="border-t border-line px-5 pt-2 pb-4">
          <ul className="divide-y divide-line" data-testid="istqb-lesson-term-list">
            {sorted.map((t) => (
              <li key={t.slug} className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 py-2 text-body">
                <span className="font-semibold" lang="en">
                  {t.name}
                </span>
                <span className="text-muted">· {t.termVi}</span>
                {inLesson.has(t.slug) && <Badge tone="accent">{LESSON_TEXT.inLesson}</Badge>}
                <span className="w-full text-caption text-faint" lang="en">
                  {t.definition}
                </span>
              </li>
            ))}
          </ul>
          <Button size="sm" variant="ghost" className="mt-2" onClick={() => navigate('/istqb/glossary')}>
            Mở bảng thuật ngữ
          </Button>
        </div>
      )}
    </section>
  )
}

// Nút sang bài trước/sau: mã LO nhỏ, tên bài tiếng Việt
function LessonLink({ lo, dir, title }: { lo: string; dir: 'prev' | 'next'; title: string | undefined }) {
  const navigate = useNavigate()
  const next = dir === 'next'
  const Icon = next ? ArrowRight : ArrowLeft
  return (
    <button
      type="button"
      onClick={() => navigate(`/istqb/learn/${lo}`)}
      data-testid={next ? 'istqb-lesson-next' : 'istqb-lesson-prev'}
      className={cx(
        'flex min-h-16 items-center gap-3 rounded-card border border-line bg-surface p-4 transition-colors hover:border-line-strong',
        next ? 'justify-end text-right' : 'text-left',
      )}
    >
      {!next && <Icon className="size-4 shrink-0 text-muted" aria-hidden />}
      <span className="min-w-0">
        <span className="block text-caption text-muted">
          {next ? READING_TEXT.nextLesson : READING_TEXT.prevLesson} · <span className="tabular-nums">{lo}</span>
        </span>
        <span className="block font-semibold">{title ?? lo}</span>
      </span>
      {next && <Icon className="size-4 shrink-0 text-muted" aria-hidden />}
    </button>
  )
}

// Trang một bài học theo LO
export default function IstqbLessonPage() {
  const navigate = useNavigate()
  const { lo = '' } = useParams()
  const { data, error, reload } = useApi('istqb:lesson', { lo }, [lo])
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const guard = useExamStart()
  const online = useOnline()
  const titles = useLoTitles()
  const inLesson = useMemo(() => (data ? termsInLesson(data.terms, data.lesson) : new Set<string>()), [data])

  if (error)
    return isNotFound(error) ? (
      <NotFoundState to="/istqb/learn" title="Không tìm thấy bài học" />
    ) : (
      <ErrorState error={error} onRetry={() => void reload()} />
    )
  if (!data) return <LoadingBlock rows={6} />

  // Bắt đầu tự kiểm tra (chẩn đoán) trên LO này; ngoại tuyến thì chỉ dùng câu chưa làm có sẵn (PLAN 2.6)
  const diagnose = async () => {
    setBusy(true)
    setErr(null)
    try {
      await guard.start(() => startDiagnostic([data.lo], nonNativePref(), { offline: !online }))
    } catch (e) {
      setErr(toApiError(e).message)
    } finally {
      setBusy(false)
    }
  }
  const l = data.lesson
  const m = data.mastery

  const header = (
    <div className="mb-6 space-y-6">
      <div>
        <BackLink to={`/istqb/learn?chapter=${data.chapter}`} label={NAMES.istqb.lessons.vi} className="mb-2" />
        <PageHeader
          icon={<GraduationCap />}
          title={l?.titleVi ?? data.lo}
          subtitle={chapterLabel(data.chapter)}
          actions={
            <Button
              variant="ghost"
              icon={<MessageCircleQuestion className="size-4" />}
              onClick={() => navigate(`/istqb/tutor?lo=${data.lo}`)}
              data-testid="istqb-lesson-tutor"
            >
              Hỏi gia sư
            </Button>
          }
        />
      </div>
      <Panel>
        <div className="flex flex-wrap items-center gap-2">
          <Badge>{data.lo}</Badge>
          <Badge tone="info">{kLabel(data.k)}</Badge>
          {l && <span className="text-caption text-faint">Syllabus mục {l.syllabusRef}</span>}
          <Button
            size="sm"
            variant="ghost"
            className="ml-auto"
            icon={<ExternalLink className="size-3.5" />}
            onClick={() => openTbok(data.loText)}
            title="Tìm LO này trong ISTQB Testing Body of Knowledge (trang web chính thức)"
            data-testid="istqb-lesson-tbok"
          >
            Tra TBoK
          </Button>
        </div>
        <p className="mt-2 text-body" lang="en">
          {data.loText}
        </p>
        <div className="mt-4 border-t border-line pt-3" data-testid="istqb-lesson-mastery">
          {m ? (
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2 text-body">
                <StatusPill status={learnStatusOf(m.shownBand)} />
                <BandBadge band={m.shownBand} />
                <span className="text-muted">
                  {m.sessions} phiên · {CONFIDENCE[m.confidence]}
                </span>
                <span className="ml-auto text-caption text-faint">
                  {data.practiceQuestions} câu luyện tập trong ngân hàng
                </span>
              </div>
              <Meter label="Tỉ lệ đúng của bạn" value={m.pct} detail={`${m.correct}/${m.answered} câu`} />
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-2 text-body">
              <StatusPill status="new" />
              <span className="text-muted">Bạn chưa làm câu nào thuộc LO này.</span>
              <span className="ml-auto text-caption text-faint">
                {data.practiceQuestions} câu luyện tập trong ngân hàng
              </span>
            </div>
          )}
        </div>
      </Panel>
    </div>
  )

  const action = (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
      {err ? (
        <div className="min-w-48 flex-1">
          <ErrorState compact error={err} />
        </div>
      ) : (
        <p className="min-w-48 flex-1 text-body text-muted">{LESSON_TEXT.practiceWhy}</p>
      )}
      <Button
        variant="primary"
        icon={<Dumbbell className="size-4" />}
        loading={busy}
        onClick={() => void diagnose()}
        data-testid="istqb-lesson-practice"
      >
        {READING_TEXT.practice}
      </Button>
    </div>
  )

  const end = (
    <>
      <Panel title={READING_TEXT.selfCheck} icon={Stethoscope} testId="istqb-lesson-selfcheck">
        <p className="text-body text-muted">{LESSON_TEXT.selfCheckBody(data.practiceQuestions)}</p>
        {!online && <p className="mt-1 text-caption text-muted">{LESSON_TEXT.offlineNote}</p>}
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Button
            variant="primary"
            icon={<Stethoscope className="size-4" />}
            loading={busy}
            onClick={() => void diagnose()}
            data-testid="istqb-lesson-diagnose"
          >
            {LESSON_TEXT.selfCheckStart}
          </Button>
        </div>
        {err && (
          <div className="mt-2" data-testid="istqb-lesson-error">
            <ErrorState compact error={err} />
          </div>
        )}
      </Panel>
      {(data.prev || data.next) && (
        <nav className="grid grid-cols-2 gap-3" aria-label="Bài trước và bài sau">
          {data.prev ? <LessonLink lo={data.prev} dir="prev" title={titles.get(data.prev)} /> : <span />}
          {data.next && <LessonLink lo={data.next} dir="next" title={titles.get(data.next)} />}
        </nav>
      )}
      {data.originLabel && <p className="text-caption text-faint">{data.originLabel}</p>}
    </>
  )

  return (
    <div data-testid="page-istqb-lesson">
      {guard.dialog}
      <ReadingLayout
        key={data.lo}
        storageKey={lessonReadingKey(data.lo)}
        contentKey={data.lo}
        header={header}
        action={l ? action : undefined}
        end={end}
        testId="istqb-reading"
      >
        {!l ? (
          <EmptyState
            title="Chưa có bài học cho LO này"
            body="Hãy đọc mục tương ứng trong syllabus chính thức."
            action={<Button onClick={() => navigate('/istqb/learn')}>Về danh sách bài học</Button>}
          />
        ) : (
          <>
            {l.summaryVi && (
              <div data-reading-section data-reading-title="Ý chính">
                <Callout tone="accent" icon={Lightbulb} title="Ý chính" className="text-body-lg">
                  <p className="font-medium">{l.summaryVi}</p>
                </Callout>
              </div>
            )}
            <Panel title="Bài học" icon={GraduationCap}>
              <Markdown text={l.bodyVi} className="max-w-reading text-body-read" />
            </Panel>
            {l.trapsVi.length > 0 && (
              <Panel title="Bẫy thường gặp trong đề" icon={TriangleAlert} tone="warning">
                <ul className="max-w-reading space-y-2 text-body-read" data-testid="istqb-lesson-traps">
                  {l.trapsVi.map((t, i) => (
                    <li key={i} className="flex gap-2.5">
                      <span className="mt-1 flex size-5 shrink-0 items-center justify-center rounded-full bg-warning/15 text-caption font-bold text-warning">
                        {i + 1}
                      </span>
                      <span>{t}</span>
                    </li>
                  ))}
                </ul>
              </Panel>
            )}
            {l.confuseVi.length > 0 && (
              <Panel title="Dễ nhầm" icon={Shuffle} tone="info">
                <div className="grid gap-3 md:grid-cols-2">
                  {l.confuseVi.map((c, i) => (
                    <div key={i} className="rounded-card border border-line bg-surface-2/50 p-3 text-body">
                      <p className="flex flex-wrap items-center gap-1.5 font-semibold" lang="en">
                        <span className="rounded-control bg-surface-3 px-1.5">{c.a}</span>
                        <span className="text-faint">↔</span>
                        <span className="rounded-control bg-surface-3 px-1.5">{c.b}</span>
                      </p>
                      <p className="mt-1.5 text-muted">{c.noteVi}</p>
                    </div>
                  ))}
                </div>
              </Panel>
            )}
          </>
        )}
        {data.terms.length > 0 && <TermList chapter={data.chapter} terms={data.terms} inLesson={inLesson} />}
      </ReadingLayout>
    </div>
  )
}

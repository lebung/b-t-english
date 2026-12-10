// Bài học một Learning Objective: tóm tắt, nội dung, bẫy thường gặp, cặp hay nhầm, mức nắm vững, luyện riêng LO
import {
  AlertTriangle,
  ArrowLeftRight,
  BookA,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  MessageCircleQuestion,
  Stethoscope,
  Target,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { LESSON_ORIGIN } from '@modules/istqb/main/content'
import { CONFIDENCE_VI } from '@modules/istqb/shared/analysis'
import type { GlossaryEntry } from '@modules/istqb/shared/types'
import { Markdown } from '../../components/Markdown'
import { usePageTitle } from '../../components/Page'
import { Button, Card, Chip, Empty, ProgressBar, SectionTitle, Sheet } from '../../components/ui'
import { GLOSSARY } from '../../lib/glossary'
import { bandLabel, BandChip, LESSONS, SYLLABUS, useIstqb } from './parts'

// Tìm LO trên ISTQB Testing Body of Knowledge (trang web chính thức), như desktop openTbok
const tbokUrl = (q: string) => `https://tbok.istqb.org/search?q=${encodeURIComponent(q).replace(/%20/g, '+')}`

export default function IstqbLesson() {
  usePageTitle('Bài học', { back: '/istqb/learn' })
  const { lo = '' } = useParams()
  const navigate = useNavigate()
  const { mastery, questions } = useIstqb()
  const [term, setTerm] = useState<GlossaryEntry | null>(null)
  const chapterN = SYLLABUS.los.find((x) => x.id === lo)?.chapter
  const terms = useMemo(() => (chapterN ? GLOSSARY.terms.filter((t) => t.chapters.includes(chapterN)) : []), [chapterN])
  const i = SYLLABUS.los.findIndex((x) => x.id === lo)
  const info = SYLLABUS.los[i]
  const lesson = LESSONS[lo]
  if (!info) return <Empty>Không có Learning Objective này.</Empty>
  const m = mastery.find((x) => x.lo === lo)
  const prev = SYLLABUS.los[i - 1]
  const next = SYLLABUS.los[i + 1]
  const chapter = SYLLABUS.chapters.find((c) => c.n === info.chapter)
  const practiceQuestions = questions.filter((q) => q.lo === lo && q.status === 'approved' && !q.official).length

  return (
    <div className="space-y-3">
      <div>
        <div className="flex flex-wrap items-center gap-1.5">
          <Chip tone="accent">{info.id}</Chip>
          <Chip>K{info.k}</Chip>
          <Chip>
            Chương {info.chapter}
            {chapter ? ` · ${chapter.title}` : ''}
          </Chip>
        </div>
        <h2 className="mt-2 font-display text-title font-semibold leading-tight">{lesson?.titleVi ?? info.text}</h2>
        <p className="mt-1 text-sm italic text-muted">{info.text}</p>
      </div>

      <Card className="space-y-2 py-3">
        {m && m.answered > 0 ? (
          <>
            <div className="flex flex-wrap items-center gap-2 text-sm font-semibold">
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
          <p className="text-sm text-muted">Bạn chưa làm câu nào thuộc LO này.</p>
        )}
        <p className="text-caption text-faint" data-testid="istqb-lesson-bank-count">
          {practiceQuestions} câu luyện tập trong ngân hàng
        </p>
      </Card>

      <div className="grid grid-cols-2 gap-2">
        <Link to={`/istqb/tutor?lo=${encodeURIComponent(lo)}`}>
          <Button
            className="w-full"
            icon={<MessageCircleQuestion className="size-4" />}
            data-testid="istqb-lesson-tutor"
          >
            Hỏi gia sư
          </Button>
        </Link>
        <Link to={`/istqb/practice?diag=${encodeURIComponent(lo)}`}>
          <Button className="w-full" icon={<Stethoscope className="size-4" />} data-testid="istqb-lesson-diagnose">
            Chẩn đoán LO
          </Button>
        </Link>
      </div>

      {!lesson ? (
        <Empty>Bài học cho LO này chưa có.</Empty>
      ) : (
        <>
          <Card className="border-accent/30 bg-accent/5">
            <p className="text-body leading-relaxed">{lesson.summaryVi}</p>
          </Card>
          <Markdown text={lesson.bodyVi} className="space-y-3 text-body" />
          {lesson.trapsVi.length > 0 && (
            <>
              <SectionTitle>
                <span className="inline-flex items-center gap-1.5">
                  <AlertTriangle className="size-4 text-warning" /> Bẫy thường gặp trong đề
                </span>
              </SectionTitle>
              <Card className="space-y-2">
                {lesson.trapsVi.map((t) => (
                  <p key={t} className="flex gap-2 text-sm leading-relaxed">
                    <span className="text-warning">•</span>
                    <span>{t}</span>
                  </p>
                ))}
              </Card>
            </>
          )}
          {lesson.confuseVi.length > 0 && (
            <>
              <SectionTitle>
                <span className="inline-flex items-center gap-1.5">
                  <ArrowLeftRight className="size-4 text-accent" /> Dễ nhầm
                </span>
              </SectionTitle>
              <div className="space-y-2">
                {lesson.confuseVi.map((c) => (
                  <Card key={c.a + c.b} className="py-3">
                    <div className="flex flex-wrap items-center gap-1.5 text-sm font-semibold">
                      <span>{c.a}</span>
                      <span className="text-faint">↔</span>
                      <span>{c.b}</span>
                    </div>
                    <p className="mt-1 text-sm text-muted">{c.noteVi}</p>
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

      {terms.length > 0 && (
        <>
          <SectionTitle
            action={
              <Link to="/istqb/glossary" className="text-caption font-semibold text-accent">
                Mở bảng thuật ngữ
              </Link>
            }
          >
            <span className="inline-flex items-center gap-1.5">
              <BookA className="size-4 text-accent" /> Thuật ngữ chương {info.chapter}
            </span>
          </SectionTitle>
          <div className="flex flex-wrap gap-1.5" data-testid="istqb-lesson-terms">
            {terms.map((t) => (
              <button
                key={t.slug}
                type="button"
                onClick={() => setTerm(t)}
                className="min-h-9 rounded-control border border-line bg-surface px-2 py-1 text-left text-caption active:bg-surface-2"
              >
                <span lang="en">{t.name}</span> <span className="text-faint">· {t.termVi}</span>
              </button>
            ))}
          </div>
        </>
      )}

      <a
        href={tbokUrl(info.text)}
        target="_blank"
        rel="noreferrer"
        className="flex min-h-11 items-center justify-center gap-1.5 rounded-control text-sm font-semibold text-accent active:bg-surface-2"
        data-testid="istqb-lesson-tbok"
      >
        <ExternalLink className="size-4" /> Tra LO này trên ISTQB TBoK (trang chính thức)
      </a>

      <Button
        variant="primary"
        className="w-full"
        icon={<Target className="size-4" />}
        onClick={() => navigate(`/istqb/practice?lo=${encodeURIComponent(lo)}`)}
      >
        Luyện câu hỏi {lo}
      </Button>
      <Sheet open={!!term} onClose={() => setTerm(null)} title={term?.name ?? ''}>
        {term && (
          <div className="space-y-2.5 text-sm leading-relaxed">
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

      <div className="grid grid-cols-2 gap-2">
        {prev ? (
          <Link
            to={`/istqb/learn/${prev.id}`}
            replace
            className="flex min-h-12 items-center gap-1 rounded-card border border-line bg-surface px-3 text-sm active:bg-surface-2"
          >
            <ChevronLeft className="size-4 shrink-0 text-faint" />
            <span className="truncate">{prev.id}</span>
          </Link>
        ) : (
          <span />
        )}
        {next && (
          <Link
            to={`/istqb/learn/${next.id}`}
            replace
            className="flex min-h-12 items-center justify-end gap-1 rounded-card border border-line bg-surface px-3 text-sm active:bg-surface-2"
          >
            <span className="truncate">{next.id}</span>
            <ChevronRight className="size-4 shrink-0 text-faint" />
          </Link>
        )}
      </div>
    </div>
  )
}

// Bài học một Learning Objective: tóm tắt, nội dung, bẫy thường gặp, cặp hay nhầm, mức nắm vững, luyện riêng LO
import { AlertTriangle, ArrowLeftRight, ChevronLeft, ChevronRight, Target } from 'lucide-react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { LESSON_ORIGIN } from '@modules/istqb/main/content'
import { CONFIDENCE_VI } from '@modules/istqb/shared/analysis'
import { Markdown } from '../../components/Markdown'
import { Button, Card, Chip, Empty, SectionTitle } from '../../components/ui'
import { bandLabel, BandChip, LESSONS, SYLLABUS, useIstqb } from './parts'

export default function IstqbLesson() {
  const { lo = '' } = useParams()
  const navigate = useNavigate()
  const { mastery } = useIstqb()
  const i = SYLLABUS.los.findIndex((x) => x.id === lo)
  const info = SYLLABUS.los[i]
  const lesson = LESSONS[lo]
  if (!info) return <Empty>Không có Learning Objective này.</Empty>
  const m = mastery.find((x) => x.lo === lo)
  const prev = SYLLABUS.los[i - 1]
  const next = SYLLABUS.los[i + 1]
  const chapter = SYLLABUS.chapters.find((c) => c.n === info.chapter)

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
        <h2 className="mt-2 font-display text-2xl font-semibold leading-tight">{lesson?.titleVi ?? info.text}</h2>
        <p className="mt-1 text-sm italic text-muted">{info.text}</p>
      </div>

      {m && m.answered > 0 && (
        <Card className="flex items-center gap-3 py-3">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 text-sm font-semibold">
              Mức nắm vững <BandChip band={m.shownBand} />
            </div>
            <div className="text-xs text-muted">
              {bandLabel(m.shownBand)} · đúng {m.correct}/{m.answered} · {CONFIDENCE_VI[m.confidence]}
              {m.recurringError ? ' · sai lặp lại' : ''}
            </div>
          </div>
        </Card>
      )}

      {!lesson ? (
        <Empty>Bài học cho LO này chưa có.</Empty>
      ) : (
        <>
          <Card className="border-accent/30 bg-accent/5">
            <p className="text-[0.9375rem] leading-relaxed">{lesson.summaryVi}</p>
          </Card>
          <Markdown text={lesson.bodyVi} className="space-y-3 text-[0.9375rem]" />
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
          <p className="text-[0.6875rem] text-faint">
            Syllabus mục {lesson.syllabusRef}. {LESSON_ORIGIN[lesson.origin]}.
          </p>
        </>
      )}

      <Button
        variant="primary"
        className="w-full"
        icon={<Target className="size-4" />}
        onClick={() => navigate(`/istqb/practice?lo=${encodeURIComponent(lo)}`)}
      >
        Luyện câu hỏi {lo}
      </Button>
      <div className="grid grid-cols-2 gap-2">
        {prev ? (
          <Link
            to={`/istqb/learn/${prev.id}`}
            replace
            className="flex min-h-12 items-center gap-1 rounded-xl border border-line bg-surface px-3 text-sm active:bg-surface-2"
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
            className="flex min-h-12 items-center justify-end gap-1 rounded-xl border border-line bg-surface px-3 text-sm active:bg-surface-2"
          >
            <span className="truncate">{next.id}</span>
            <ChevronRight className="size-4 shrink-0 text-faint" />
          </Link>
        )}
      </div>
    </div>
  )
}

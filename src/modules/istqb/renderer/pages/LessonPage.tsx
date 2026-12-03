// One lesson: the Learning Objective (official English text), the Vietnamese explanation, exam traps, pairs that are
// easy to confuse, the glossary terms of its chapter, the learner's mastery, and a targeted diagnostic.
import {
  ArrowLeft,
  ArrowRight,
  BookA,
  ExternalLink,
  GraduationCap,
  MessageCircleQuestion,
  Stethoscope,
} from 'lucide-react'
import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { Badge, Button, Card, EmptyState, ErrorState, LoadingBlock, PageHeader, Section } from '@/components/ui'
import { toApiError, useApi } from '@/lib/api'
import { Markdown } from '../../../code/renderer/components/Markdown'
import { BandBadge, CONFIDENCE, openTbok, pct } from '../components/common'
import { nonNativePref, startDiagnostic } from '../diagnostic'

export default function IstqbLessonPage() {
  const navigate = useNavigate()
  const { lo = '' } = useParams()
  const { data, error, reload } = useApi('istqb:lesson', { lo }, [lo])
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  if (error) return <ErrorState error={error} onRetry={() => void reload()} />
  if (!data) return <LoadingBlock rows={6} />

  const diagnose = async () => {
    setBusy(true)
    setErr(null)
    try {
      navigate(`/istqb/exam/${await startDiagnostic([data.lo], nonNativePref())}`)
    } catch (e) {
      setErr(toApiError(e).message)
    } finally {
      setBusy(false)
    }
  }
  const l = data.lesson
  const m = data.mastery
  return (
    <div className="mx-auto max-w-4xl" data-testid="page-istqb-lesson">
      <Button
        variant="ghost"
        size="sm"
        icon={<ArrowLeft className="size-4" />}
        onClick={() => navigate('/istqb/learn')}
      >
        Bài học
      </Button>
      <PageHeader
        icon={<GraduationCap />}
        title={l?.titleVi ?? data.lo}
        subtitle={`Chương ${data.chapter} – ${data.chapterTitle}`}
        actions={
          <div className="flex flex-wrap gap-2">
            <Button
              variant="ghost"
              icon={<MessageCircleQuestion className="size-4" />}
              onClick={() => navigate(`/istqb/tutor?lo=${data.lo}`)}
              data-testid="istqb-lesson-tutor"
            >
              Hỏi gia sư
            </Button>
            <Button
              variant="primary"
              icon={<Stethoscope className="size-4" />}
              loading={busy}
              onClick={() => void diagnose()}
              data-testid="istqb-lesson-diagnose"
            >
              Làm câu chẩn đoán LO này
            </Button>
          </div>
        }
      />
      {err && <p className="mb-4 text-sm text-danger">{err}</p>}

      <Card className="mb-6 p-4">
        <div className="mb-1 flex flex-wrap items-center gap-2">
          <Badge>{data.lo}</Badge>
          <Badge tone="info">K{data.k}</Badge>
          {l && <span className="text-xs text-faint">Syllabus mục {l.syllabusRef}</span>}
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
        <p className="text-sm" lang="en">
          {data.loText}
        </p>
        <div
          className="mt-3 flex flex-wrap items-center gap-2 border-t border-line pt-3 text-sm"
          data-testid="istqb-lesson-mastery"
        >
          {m ? (
            <>
              <BandBadge band={m.shownBand} />
              <span className="text-muted">
                {m.correct}/{m.answered} câu đúng ({pct(m.pct)}) · {m.sessions} phiên · {CONFIDENCE[m.confidence]}
              </span>
            </>
          ) : (
            <span className="text-muted">Bạn chưa làm câu nào thuộc LO này.</span>
          )}
          <span className="ml-auto text-xs text-faint">{data.practiceQuestions} câu luyện tập trong ngân hàng</span>
        </div>
      </Card>

      {!l ? (
        <EmptyState title="Chưa có bài học cho LO này" body="Hãy đọc mục tương ứng trong syllabus chính thức." />
      ) : (
        <>
          {l.summaryVi && <p className="mb-4 rounded-xl bg-accent/10 p-4 text-[15px] font-medium">{l.summaryVi}</p>}
          <Section title="Bài học">
            <Markdown text={l.bodyVi} className="text-[15px] leading-relaxed" />
          </Section>
          {l.trapsVi.length > 0 && (
            <Section title="Bẫy thường gặp trong đề">
              <ul className="list-disc space-y-1 pl-5 text-sm" data-testid="istqb-lesson-traps">
                {l.trapsVi.map((t, i) => (
                  <li key={i}>{t}</li>
                ))}
              </ul>
            </Section>
          )}
          {l.confuseVi.length > 0 && (
            <Section title="Dễ nhầm">
              <div className="space-y-2">
                {l.confuseVi.map((c, i) => (
                  <Card key={i} className="p-3 text-sm">
                    <p className="font-semibold">
                      {c.a} ↔ {c.b}
                    </p>
                    <p className="mt-1 text-muted">{c.noteVi}</p>
                  </Card>
                ))}
              </div>
            </Section>
          )}
        </>
      )}

      {data.terms.length > 0 && (
        <Section
          title={`Thuật ngữ chương ${data.chapter}`}
          actions={
            <Button
              size="sm"
              variant="ghost"
              icon={<BookA className="size-4" />}
              onClick={() => navigate('/istqb/glossary')}
            >
              Mở bảng thuật ngữ
            </Button>
          }
        >
          <div className="flex flex-wrap gap-1.5">
            {data.terms.map((t) => (
              <span key={t.slug} title={t.definition} className="rounded-md border border-line px-2 py-0.5 text-xs">
                {t.name} <span className="text-faint">· {t.termVi}</span>
              </span>
            ))}
          </div>
        </Section>
      )}

      {data.originLabel && <p className="mb-6 text-xs text-faint">{data.originLabel}</p>}

      <div className="flex justify-between">
        {data.prev ? (
          <Button
            variant="ghost"
            icon={<ArrowLeft className="size-4" />}
            onClick={() => navigate(`/istqb/learn/${data.prev}`)}
          >
            {data.prev}
          </Button>
        ) : (
          <span />
        )}
        {data.next && (
          <Button variant="ghost" onClick={() => navigate(`/istqb/learn/${data.next}`)} data-testid="istqb-lesson-next">
            {data.next} <ArrowRight className="size-4" />
          </Button>
        )}
      </div>
    </div>
  )
}

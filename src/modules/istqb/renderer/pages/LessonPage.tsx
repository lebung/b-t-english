// Một bài học: LO, mức nắm vững, giải thích tiếng Việt, bẫy thi, cặp dễ nhầm, thuật ngữ và bài trước/sau
import {
  ArrowLeft,
  ArrowRight,
  BookA,
  ExternalLink,
  GraduationCap,
  Lightbulb,
  MessageCircleQuestion,
  Shuffle,
  Stethoscope,
  TriangleAlert,
} from 'lucide-react'
import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { Badge, Button, EmptyState, ErrorState, LoadingBlock, PageHeader } from '@/components/ui'
import { toApiError, useApi } from '@/lib/api'
import { Markdown } from '../../../code/renderer/components/Markdown'
import { BandBadge, CONFIDENCE, openTbok } from '../components/common'
import { BackLink, Callout, learnStatusOf, Meter, Panel, StatusPill } from '../components/kit'
import { nonNativePref, startDiagnostic } from '../diagnostic'
import { useExamStart } from '../startGuard'
import { chapterLabel, kLabel } from '../labels'

// Trang một bài học theo LO
export default function IstqbLessonPage() {
  const navigate = useNavigate()
  const { lo = '' } = useParams()
  const { data, error, reload } = useApi('istqb:lesson', { lo }, [lo])
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const guard = useExamStart()

  if (error) return <ErrorState error={error} onRetry={() => void reload()} />
  if (!data) return <LoadingBlock rows={6} />

  // Bắt đầu chẩn đoán trên LO này
  const diagnose = async () => {
    setBusy(true)
    setErr(null)
    try {
      await guard.start(() => startDiagnostic([data.lo], nonNativePref()))
    } catch (e) {
      setErr(toApiError(e).message)
    } finally {
      setBusy(false)
    }
  }
  const l = data.lesson
  const m = data.mastery
  return (
    <div className="max-w-page-reading space-y-6" data-testid="page-istqb-lesson">
      {guard.dialog}
      <div>
        <BackLink to={`/istqb/learn?chapter=${data.chapter}`} label="Lộ trình học" className="mb-2" />
        <PageHeader
          icon={<GraduationCap />}
          title={l?.titleVi ?? data.lo}
          subtitle={chapterLabel(data.chapter)}
          actions={
            <>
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
            </>
          }
        />
        {err && <p className="-mt-3 text-body text-danger">{err}</p>}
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

      {!l ? (
        <EmptyState title="Chưa có bài học cho LO này" body="Hãy đọc mục tương ứng trong syllabus chính thức." />
      ) : (
        <>
          {l.summaryVi && (
            <Callout tone="accent" icon={Lightbulb} title="Ý chính" className="text-body-lg">
              <p className="font-medium">{l.summaryVi}</p>
            </Callout>
          )}
          <Panel title="Bài học" icon={GraduationCap}>
            <Markdown text={l.bodyVi} className="max-w-[72ch] text-body-read" />
          </Panel>
          {l.trapsVi.length > 0 && (
            <Panel title="Bẫy thường gặp trong đề" icon={TriangleAlert} tone="warning">
              <ul className="space-y-2 text-body" data-testid="istqb-lesson-traps">
                {l.trapsVi.map((t, i) => (
                  <li key={i} className="flex gap-2.5">
                    <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-warning/15 text-caption font-bold text-warning">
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

      {data.terms.length > 0 && (
        <Panel
          title={`Thuật ngữ chương ${data.chapter}`}
          icon={BookA}
          tone="neutral"
          actions={
            <Button size="sm" variant="ghost" onClick={() => navigate('/istqb/glossary')}>
              Mở bảng thuật ngữ
            </Button>
          }
        >
          <div className="flex flex-wrap gap-1.5">
            {data.terms.map((t) => (
              <span
                key={t.slug}
                title={t.definition}
                className="rounded-control border border-line bg-surface-2/50 px-2 py-0.5 text-caption"
              >
                <span lang="en">{t.name}</span> <span className="text-faint">· {t.termVi}</span>
              </span>
            ))}
          </div>
        </Panel>
      )}

      {data.originLabel && <p className="text-caption text-faint">{data.originLabel}</p>}

      <nav className="grid grid-cols-2 gap-3" aria-label="Bài trước và bài sau">
        {data.prev ? (
          <button
            type="button"
            onClick={() => navigate(`/istqb/learn/${data.prev}`)}
            className="flex items-center gap-3 rounded-card border border-line bg-surface p-4 text-left transition-colors hover:border-line-strong"
          >
            <ArrowLeft className="size-4 shrink-0 text-muted" />
            <span>
              <span className="block text-caption text-muted">Bài trước</span>
              <span className="font-semibold tabular-nums">{data.prev}</span>
            </span>
          </button>
        ) : (
          <span />
        )}
        {data.next && (
          <button
            type="button"
            onClick={() => navigate(`/istqb/learn/${data.next}`)}
            data-testid="istqb-lesson-next"
            className="flex items-center justify-end gap-3 rounded-card border border-line bg-surface p-4 text-right transition-colors hover:border-line-strong"
          >
            <span>
              <span className="block text-caption text-muted">Bài tiếp theo</span>
              <span className="font-semibold tabular-nums">{data.next}</span>
            </span>
            <ArrowRight className="size-4 shrink-0 text-muted" />
          </button>
        )}
      </nav>
    </div>
  )
}

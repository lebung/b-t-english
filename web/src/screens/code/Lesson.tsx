// Bài học một mảng Java: nội dung Markdown, đánh dấu đã học (+XP), chuyển bài, luyện mảng này
import { CheckCircle2, ChevronLeft, ChevronRight, Target } from 'lucide-react'
import { useRef } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { CERT_AREAS, type CertAreaId } from '@modules/code/shared/cert'
import { Markdown } from '../../components/Markdown'
import { Button, Card, Chip, NotFoundState } from '../../components/ui'
import { BANK, CERT_XP, markReadRows } from '../../lib/cert'
import { useApp } from '../../store'
import { useCert, useNoteTrack } from './parts'

export default function CodeLesson() {
  useNoteTrack('cert')
  const { area = '' } = useParams()
  const navigate = useNavigate()
  const commit = useApp((s) => s.commit)
  const { state } = useCert()
  const opened = useRef(Date.now())
  const i = CERT_AREAS.findIndex((a) => a.id === area)
  const meta = CERT_AREAS[i]
  const content = BANK.areas.find((a) => a.id === area)
  if (!meta || !content) return <NotFoundState backTo="/code/learn" backLabel="Về Bài OCP" />
  const read = state.read.has(meta.id)
  const prev = CERT_AREAS[i - 1]
  const next = CERT_AREAS[i + 1]
  const questions = BANK.questions.filter((q) => q.area === meta.id).length

  const markRead = () =>
    commit(
      markReadRows(state, meta.id as CertAreaId, (Date.now() - opened.current) / 1000, new Date(), () =>
        crypto.randomUUID(),
      ),
    )

  return (
    <div className="space-y-3">
      <div>
        <div className="flex flex-wrap items-center gap-1.5">
          <Chip tone="accent">
            Bài {i + 1}/{CERT_AREAS.length}
          </Chip>
          <Chip>{questions} câu luyện</Chip>
          {read && (
            <Chip tone="success">
              <CheckCircle2 className="size-3" /> Đã học
            </Chip>
          )}
        </div>
        <h2 className="mt-2 font-display text-title font-semibold leading-tight">{content.lesson.title}</h2>
        <p className="text-sm italic text-muted">{content.lesson.titleEn}</p>
      </div>
      <Markdown text={content.lesson.md} className="space-y-3 text-body" />
      <Card className="space-y-2">
        {!read && (
          <Button variant="success" className="w-full" icon={<CheckCircle2 className="size-4" />} onClick={markRead}>
            Đã học xong (+{CERT_XP.lesson} XP)
          </Button>
        )}
        <Button
          variant="primary"
          className="w-full"
          icon={<Target className="size-4" />}
          onClick={() => navigate(`/code/practice?area=${meta.id}`)}
        >
          Luyện {questions} câu của mảng này
        </Button>
      </Card>
      <div className="grid grid-cols-2 gap-2">
        {prev ? (
          <Link
            to={`/code/learn/${prev.id}`}
            replace
            className="flex min-h-12 items-center gap-1 rounded-card border border-line bg-surface px-3 text-sm active:bg-surface-2"
          >
            <ChevronLeft className="size-4 shrink-0 text-faint" />
            <span className="truncate">{prev.title}</span>
          </Link>
        ) : (
          <span />
        )}
        {next && (
          <Link
            to={`/code/learn/${next.id}`}
            replace
            className="flex min-h-12 items-center justify-end gap-1 rounded-card border border-line bg-surface px-3 text-right text-sm active:bg-surface-2"
          >
            <span className="truncate">{next.title}</span>
            <ChevronRight className="size-4 shrink-0 text-faint" />
          </Link>
        )}
      </div>
    </div>
  )
}

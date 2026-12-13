// Bài học một mảng OCP (PLAN UX 5.4): khung bài đọc dài ReadingLayout như bài ISTQB (mục lục gập dựng từ các mục
// "##", tiến độ đọc, nhớ chỗ đọc trên máy, "Luyện phần này" dính đáy); "Bẫy thường gặp" thành khung cảnh báo;
// cuối bài đánh dấu đã học (+XP) và bài trước/sau
import { BookOpenCheck, CheckCircle2, Target } from 'lucide-react'
import { useRef } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { CERT_AREAS, type CertAreaId } from '@modules/code/shared/cert'
import { READING_TEXT, readingDocId } from '@shared/reading'
import { Markdown } from '../../components/Markdown'
import { ReadingHeading, ReadingLayout } from '../../components/Reading'
import { Button, Card, Chip, ListCard, NotFoundState, RowLink } from '../../components/ui'
import { BANK, CERT_XP, markReadRows } from '../../lib/cert'
import { useApp } from '../../store'
import { CERT_READING_SCOPE, useCert, useNoteTrack } from './parts'

const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()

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
  const practice = () => navigate(`/code/practice?area=${meta.id}`)

  const markRead = () =>
    commit(
      markReadRows(state, meta.id as CertAreaId, (Date.now() - opened.current) / 1000, new Date(), () =>
        crypto.randomUUID(),
      ),
    )

  const header = (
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
      <h2 className="mt-2 font-display text-title font-semibold leading-tight [text-wrap:balance]">
        {content.lesson.title}
      </h2>
      {!sameName(content.lesson.title, content.lesson.titleEn) && (
        <p className="mt-1 text-body italic text-muted" lang="en">
          {content.lesson.titleEn}
        </p>
      )}
    </div>
  )

  const footer = (
    <>
      <ReadingHeading icon={<BookOpenCheck className="size-4 text-accent" />}>Hoàn thành bài</ReadingHeading>
      <Card padding="sm" className="space-y-2" data-testid="code-lesson-done">
        {read ? (
          <p className="flex items-center gap-1.5 text-body font-semibold text-success">
            <CheckCircle2 className="size-4 shrink-0" /> Bạn đã học xong bài này.
          </p>
        ) : (
          <>
            <p className="text-body text-muted">Đọc xong thì đánh dấu để ghi tiến độ, rồi luyện {questions} câu.</p>
            <Button className="w-full" icon={<CheckCircle2 className="size-4" />} onClick={markRead}>
              Đã học xong (+{CERT_XP.lesson} XP)
            </Button>
          </>
        )}
      </Card>
      {(next || prev) && (
        <ListCard>
          {next && (
            <RowLink to={`/code/learn/${next.id}`} replace data-testid="code-lesson-next">
              <span className="block text-caption text-muted">{READING_TEXT.next}</span>
              <span className="block text-body font-semibold">{next.title}</span>
            </RowLink>
          )}
          {prev && (
            <RowLink to={`/code/learn/${prev.id}`} replace data-testid="code-lesson-prev">
              <span className="block text-caption text-muted">{READING_TEXT.prev}</span>
              <span className="block text-body font-semibold">{prev.title}</span>
            </RowLink>
          )}
        </ListCard>
      )}
    </>
  )

  return (
    <ReadingLayout
      key={meta.id}
      docId={readingDocId(CERT_READING_SCOPE, meta.id)}
      header={header}
      footer={footer}
      action={{ icon: <Target className="size-4" />, onClick: practice }}
    >
      <Markdown text={content.lesson.md} className="space-y-3 text-body" leads />
    </ReadingLayout>
  )
}

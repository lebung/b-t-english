// Một bài học chứng chỉ OCP (PLAN 5.4, d-code-06): khung đọc dài dùng chung ReadingLayout như bài ISTQB – mục lục
// dựng từ các mục "##", thanh tiến độ đọc, nhớ chỗ đọc trên máy ("Đọc tiếp từ mục 3"), vùng chữ max-w-reading
// (khối mã rộng hơn), "Bẫy thường gặp" thành khung cảnh báo; thanh dính đáy có "Đã đọc xong" và "Luyện tập";
// cuối bài có khối Xong bài, bài trước/bài sau và nguồn bài học.
import { ArrowLeft, ArrowRight, CheckCircle2, Dumbbell } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { NAMES } from '@shared/names'
import { ReadingLayout } from '@/components/learning'
import { Badge, Button, Card, ErrorState, LoadingBlock, PageHeader, Panel, cx } from '@/components/ui'
import { useL } from '@/i18n'
import { api, toApiError, useApi } from '@/lib/api'
import { useApp } from '@/lib/store'
import type { CertAreaId } from '../../shared/cert'
import { notifyCodeProgress } from '../components/CodeLevel'
import { Markdown } from '../components/Markdown'
import { noteTrack } from '../home'
import { CERT_LESSON_TEXT as T, CERT_SOURCE_VI, certLessonReadingKey } from '../lessonText'

// Liên kết sang bài trước hoặc bài sau, dạng thẻ hai cột như bài ISTQB
function LessonLink({ id, title, dir }: { id: string; title: string; dir: 'prev' | 'next' }) {
  const navigate = useNavigate()
  const next = dir === 'next'
  return (
    <Card
      padding="sm"
      onClick={() => navigate(`/code/cert/learn/${id}`)}
      className={cx('flex min-h-11 items-center gap-2', next ? 'col-start-2 justify-end text-right' : 'text-left')}
      data-testid={`cert-lesson-${dir}`}
    >
      {!next && <ArrowLeft className="size-4 shrink-0 text-muted" aria-hidden />}
      <span className="min-w-0">
        <span className="block text-caption text-muted">{next ? T.next : T.prev}</span>
        <span className="block font-medium">{title}</span>
      </span>
      {next && <ArrowRight className="size-4 shrink-0 text-muted" aria-hidden />}
    </Card>
  )
}

// Trang một bài học chứng chỉ
export default function CertLessonPage() {
  const { area = '' } = useParams()
  const L = useL()
  const navigate = useNavigate()
  const pushReward = useApp((s) => s.pushReward)
  const { data, error, loading, reload } = useApi('code:certLesson', { area: area as CertAreaId }, [area])
  const [read, setRead] = useState(false)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  const started = useRef(Date.now())

  // Lộ trình vừa làm gần nhất: trang Hôm nay ưu tiên lộ trình này (PLAN 5.1)
  useEffect(() => noteTrack('cert'), [])
  useEffect(() => {
    started.current = Date.now()
    setRead(false)
    document.getElementById('main-scroll')?.scrollTo({ top: 0 })
  }, [area])

  if (error) return <ErrorState backTo="/code/cert" error={error} onRetry={reload} />
  if (loading || !data) return <LoadingBlock rows={8} />

  const done = data.read || read
  // Đánh dấu đã đọc (XP một lần); luyện tập là bước tiếp theo
  const finish = async () => {
    setSaving(true)
    setSaveError(null)
    try {
      const res = await api('code:certRead', {
        area: data.area,
        seconds: Math.round((Date.now() - started.current) / 1000),
      })
      setRead(true)
      if (res.xp > 0) {
        pushReward({ xpGained: res.xp, levelUp: null, questsCompleted: [], achievementsUnlocked: [] })
        notifyCodeProgress()
      }
    } catch (e) {
      setSaveError(toApiError(e).message)
    } finally {
      setSaving(false)
    }
  }
  const practice = () => navigate(`/code/cert/practice/${data.area}`)

  const header = (
    <PageHeader
      size="detail"
      back={{ to: '/code/cert', label: L(NAMES.code.cert.en, NAMES.code.cert.vi) }}
      title={data.title}
      subtitle={data.titleEn}
      actions={
        done && (
          <Badge tone="success">
            <CheckCircle2 className="size-3.5" /> {L('Read', T.readBadge)}
          </Badge>
        )
      }
    />
  )

  // Thanh dính đáy: "Đã đọc xong" (nút thường) và "Luyện tập" (nút chính duy nhất)
  const action = (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
      {saveError ? (
        <div className="min-w-48 flex-1">
          <ErrorState compact error={saveError} />
        </div>
      ) : (
        <p className="min-w-48 flex-1 text-body text-muted">{done ? T.barHintDone : T.barHint}</p>
      )}
      {!done && (
        <Button
          variant="secondary"
          icon={<CheckCircle2 className="size-4" />}
          loading={saving}
          onClick={() => void finish()}
          data-testid="cert-mark-read"
        >
          {L('Mark as read', T.markRead)}
        </Button>
      )}
      <Button
        variant="primary"
        icon={<Dumbbell className="size-4" />}
        onClick={practice}
        disabled={!data.questions}
        data-testid="cert-lesson-practice"
      >
        {L(`Practise (${data.questions} questions)`, T.practice(data.questions))}
      </Button>
    </div>
  )

  // Cuối bài: khối Xong bài (thanh dính đáy ẩn đi khi khối này hiện ra), bài trước/sau, nguồn bài học
  const end = (
    <>
      <Panel title={T.endTitle} icon={CheckCircle2} testId="cert-lesson-end">
        <p className="text-body text-muted">{done ? T.endBodyDone(data.questions) : T.endBody(data.questions)}</p>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {done ? (
            <span className="text-body text-success">{L('Lesson done.', T.done)}</span>
          ) : (
            <Button
              variant="secondary"
              icon={<CheckCircle2 className="size-4" />}
              loading={saving}
              onClick={() => void finish()}
              data-testid="cert-lesson-end-read"
            >
              {L('I have read this lesson', T.markReadLong)}
            </Button>
          )}
          <Button
            variant="primary"
            icon={<Dumbbell className="size-4" />}
            onClick={practice}
            disabled={!data.questions}
            data-testid="cert-lesson-end-practice"
          >
            {L(`Practise (${data.questions} questions)`, T.practice(data.questions))}
          </Button>
        </div>
        {saveError && (
          <div className="mt-2">
            <ErrorState compact error={saveError} />
          </div>
        )}
      </Panel>
      {(data.prev || data.next) && (
        <nav className="grid grid-cols-2 gap-3" aria-label={`${T.prev} và ${T.next.toLowerCase()}`}>
          {data.prev ? <LessonLink id={data.prev.id} title={data.prev.title} dir="prev" /> : <span />}
          {data.next && <LessonLink id={data.next.id} title={data.next.title} dir="next" />}
        </nav>
      )}
      <p className="text-caption text-muted">{CERT_SOURCE_VI}</p>
    </>
  )

  return (
    <div data-testid="page-code-cert-lesson">
      <ReadingLayout
        key={data.area}
        storageKey={certLessonReadingKey(data.area)}
        contentKey={data.area}
        header={header}
        action={action}
        end={end}
        tocSelector="[data-reading-section]"
        testId="cert-reading"
      >
        <Markdown text={data.md} tocLevel={2} dropTitle prose="max-w-reading" className="space-y-4 text-body-read" />
      </ReadingLayout>
    </div>
  )
}

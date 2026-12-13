// Một bài học chứng chỉ: đọc, đánh dấu xong rồi luyện tập
import { ArrowLeft, ArrowRight, CheckCircle2, Dumbbell } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { noteTrack } from '../home'
import { useNavigate, useParams } from 'react-router-dom'
import { Badge, Button, Card, ErrorState, LoadingBlock, PageHeader } from '@/components/ui'
import { useL } from '@/i18n'
import { api, toApiError, useApi } from '@/lib/api'
import { useApp } from '@/lib/store'
import type { CertAreaId } from '../../shared/cert'
import { notifyCodeProgress } from '../components/CodeLevel'
import { Markdown } from '../components/Markdown'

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
  const top = useRef<HTMLDivElement>(null)

  // Lộ trình vừa làm gần nhất: trang Hôm nay ưu tiên lộ trình này (PLAN 5.1)
  useEffect(() => noteTrack('cert'), [])
  useEffect(() => {
    started.current = Date.now()
    setRead(false)
    top.current?.scrollIntoView({ block: 'start' })
  }, [area])

  if (error) return <ErrorState backTo="/code/cert" error={error} onRetry={reload} />
  if (loading || !data) return <LoadingBlock rows={8} />

  const done = data.read || read
  // Đánh dấu đã đọc rồi chuyển sang luyện tập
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

  return (
    <div className="max-w-page-reading space-y-4" data-testid="page-code-cert-lesson" ref={top}>
      <PageHeader
        size="detail"
        back={{ to: '/code/cert', label: L('Certification', 'Chứng chỉ') }}
        title={data.title}
        subtitle={data.titleEn}
        actions={
          done && (
            <Badge tone="success">
              <CheckCircle2 className="size-3.5" /> {L('Read', 'Đã đọc')}
            </Badge>
          )
        }
      />

      <Card>
        <Markdown text={data.md} className="space-y-3" />
      </Card>

      <Card className="flex flex-wrap items-center gap-2">
        {!done ? (
          <Button
            variant="primary"
            icon={<CheckCircle2 className="size-4" />}
            loading={saving}
            onClick={() => void finish()}
            data-testid="cert-mark-read"
          >
            {L('I have read this lesson', 'Tôi đã đọc xong bài này')}
          </Button>
        ) : (
          <span className="text-body text-success">{L('Lesson done.', 'Đã học xong bài này.')}</span>
        )}
        <Button
          variant={done ? 'primary' : 'ghost'}
          icon={<Dumbbell className="size-4" />}
          onClick={() => navigate(`/code/cert/practice/${data.area}`)}
          disabled={!data.questions}
          data-testid="cert-lesson-practice"
        >
          {L(`Practise (${data.questions} questions)`, `Luyện tập (${data.questions} câu)`)}
        </Button>
        <div className="ml-auto flex gap-2">
          {data.prev && (
            <Button
              size="sm"
              variant="ghost"
              icon={<ArrowLeft className="size-4" />}
              onClick={() => navigate(`/code/cert/learn/${data.prev?.id}`)}
            >
              {data.prev.title}
            </Button>
          )}
          {data.next && (
            <Button size="sm" variant="ghost" onClick={() => navigate(`/code/cert/learn/${data.next?.id}`)}>
              {data.next.title} <ArrowRight className="size-4" />
            </Button>
          )}
        </div>
        {saveError && (
          <div className="w-full">
            <ErrorState compact error={saveError} />
          </div>
        )}
      </Card>
    </div>
  )
}

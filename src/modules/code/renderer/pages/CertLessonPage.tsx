// Một bài học chứng chỉ: đọc, đánh dấu xong rồi luyện tập
import { ArrowLeft, ArrowRight, CheckCircle2, Dumbbell } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { Badge, Button, Card, ErrorState, LoadingBlock } from '@/components/ui'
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

  useEffect(() => {
    started.current = Date.now()
    setRead(false)
    top.current?.scrollIntoView({ block: 'start' })
  }, [area])

  if (error) return <ErrorState error={error} onRetry={reload} />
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
    <div className="mx-auto max-w-3xl space-y-4" data-testid="page-code-cert-lesson" ref={top}>
      <div className="flex flex-wrap items-center gap-3">
        <Button
          variant="ghost"
          size="sm"
          icon={<ArrowLeft className="size-4" />}
          onClick={() => navigate('/code/cert')}
        >
          {L('Certification', 'Chứng chỉ')}
        </Button>
        <div className="min-w-0 flex-1">
          <h1 className="font-display text-2xl font-semibold">{data.title}</h1>
          <div className="text-caption text-muted">{data.titleEn}</div>
        </div>
        {done && (
          <Badge tone="success">
            <CheckCircle2 className="size-3.5" /> {L('Read', 'Đã đọc')}
          </Badge>
        )}
      </div>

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
        {saveError && <p className="w-full text-body text-danger">{saveError}</p>}
      </Card>
    </div>
  )
}

// Một đề thi thử đủ: bốn phần theo thứ tự, cùng id lượt; có thể tạm dừng hoặc làm lại
import { ArrowLeft, CheckCircle2, Play, RotateCcw } from 'lucide-react'
import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { Badge, Button, Card, ConfirmDialog, ErrorState, LoadingBlock, PageHeader } from '@/components/ui'
import { useL } from '@/i18n'
import { useApi } from '@/lib/api'
import type { IeltsSkill } from '../../contract'
import { bandTone, currentRunId, fmtBand, newRunId, SKILL_META, SKILLS } from '../lib'

// Trang một đề thi thử
export default function MockPage() {
  const { n: rawN = '1' } = useParams()
  const n = Number(rawN)
  const L = useL()
  const navigate = useNavigate()
  const q = useApi('ielts:overview', undefined, [])
  const [runId, setRunId] = useState<string | null>(null)
  const [confirm, setConfirm] = useState(false)
  if (q.error) return <ErrorState error={q.error} onRetry={q.reload} />
  const o = q.data
  if (!o)
    return (
      <div data-testid="page-ielts-mock">
        <LoadingBlock rows={5} />
      </div>
    )
  const mock = o.mocks.find((m) => m.n === n)
  if (!mock)
    return (
      <div data-testid="page-ielts-mock">
        <Button variant="ghost" icon={<ArrowLeft className="size-4" />} onClick={() => navigate('/ielts')}>
          IELTS
        </Button>
        <p className="mt-4 text-muted">{L('This mock test does not exist.', 'Không có đề thi thử này.')}</p>
      </div>
    )
  const run = runId ?? currentRunId(o.format, n)
  const done = new Map(o.attempts.filter((a) => run && a.mockId === run).map((a) => [a.skill, a]))
  const finished = o.results.find((r) => r.mockId === run)
  const next = SKILLS.find((s) => !done.has(s))
  const needsAi = (s: IeltsSkill) => (s === 'writing' || s === 'speaking') && !o.aiAvailable
  const start = (s: IeltsSkill) => {
    const id = run ?? newRunId(o.format, n)
    if (!run) setRunId(id)
    const path =
      s === 'writing'
        ? `/ielts/test/writing/${mock.task1}?task2=${mock.task2}&mock=${id}`
        : `/ielts/test/${s}/${s === 'listening' ? mock.listening : s === 'reading' ? mock.reading : mock.speaking}?mock=${id}`
    navigate(path)
  }

  return (
    <div data-testid="page-ielts-mock" className="mx-auto max-w-3xl">
      <Button
        variant="ghost"
        size="sm"
        icon={<ArrowLeft className="size-4" />}
        onClick={() => navigate('/ielts')}
        className="mb-2"
      >
        IELTS
      </Button>
      <PageHeader
        title={L(`Mock test ${n}`, `Đề thi thử ${n}`)}
        subtitle={
          o.format === 'academic'
            ? L(
                'Academic · Listening 30 min · Reading 60 min · Writing 60 min · Speaking 11–14 min',
                'Học thuật · Nghe 30 phút · Đọc 60 phút · Viết 60 phút · Nói 11–14 phút',
              )
            : L(
                'General Training · Listening 30 min · Reading 60 min · Writing 60 min · Speaking 11–14 min',
                'Tổng quát · Nghe 30 phút · Đọc 60 phút · Viết 60 phút · Nói 11–14 phút',
              )
        }
        actions={
          run && done.size > 0 ? (
            <Button variant="ghost" icon={<RotateCcw className="size-4" />} onClick={() => setConfirm(true)}>
              {L('Start over', 'Làm lại từ đầu')}
            </Button>
          ) : undefined
        }
      />
      {finished && (
        <Card className="mb-4 flex items-center justify-between p-5" data-testid="ielts-mock-overall">
          <span className="font-medium">{L('Overall band', 'Band tổng')}</span>
          <span className="font-display text-4xl font-semibold text-accent">{fmtBand(finished.overall)}</span>
        </Card>
      )}
      <div className="space-y-3">
        {SKILLS.map((s, i) => {
          const M = SKILL_META[s]
          const a = done.get(s)
          return (
            <Card key={s} className="flex flex-wrap items-center gap-4 p-4" data-testid={`ielts-mock-step-${s}`}>
              <div className="flex size-10 items-center justify-center rounded-control bg-accent/15 text-accent">
                <M.icon className="size-5" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="font-semibold">
                  {i + 1}. {L(M.en, M.vi)}
                </div>
                <div className="text-caption text-muted">
                  {needsAi(s)
                    ? L('Needs an AI key for banding.', 'Cần khoá AI để chấm band.')
                    : L(`${M.minutes} minutes`, `${M.minutes} phút`)}
                </div>
              </div>
              {a ? (
                <>
                  <CheckCircle2 className="size-5 text-success" />
                  <Badge tone={bandTone(a.band, o.target)}>{fmtBand(a.band)}</Badge>
                  <Button size="sm" onClick={() => navigate(`/ielts/result/${a.id}`)}>
                    {L('Review', 'Xem lại')}
                  </Button>
                </>
              ) : (
                <Button
                  size="sm"
                  variant={s === next ? 'primary' : 'secondary'}
                  icon={<Play className="size-4" />}
                  disabled={needsAi(s)}
                  data-testid={`ielts-mock-start-${s}`}
                  onClick={() => start(s)}
                >
                  {L('Start', 'Bắt đầu')}
                </Button>
              )}
            </Card>
          )
        })}
      </div>
      <p className="mt-6 text-caption text-faint">
        {L(
          'Tip: take the sections in order without a break for a realistic score. You can stop between sections and come back later.',
          'Mẹo: làm liền 4 phần theo thứ tự để có điểm sát thực tế. Bạn có thể dừng giữa các phần và quay lại sau.',
        )}
      </p>
      <ConfirmDialog
        open={confirm}
        title={L('Start this mock again?', 'Làm lại đề này?')}
        body={L(
          'Finished sections stay in your history; the new attempt starts empty.',
          'Các phần đã làm vẫn lưu trong lịch sử; lượt mới bắt đầu từ đầu.',
        )}
        confirmLabel={L('Start over', 'Làm lại')}
        onCancel={() => setConfirm(false)}
        onConfirm={() => {
          setConfirm(false)
          setRunId(newRunId(o.format, n))
        }}
      />
    </div>
  )
}

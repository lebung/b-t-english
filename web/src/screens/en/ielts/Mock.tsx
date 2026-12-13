// Một đề thi thử đủ: bốn phần theo thứ tự cùng id lượt; dừng giữa các phần được, làm lại từ đầu được
import { CheckCircle2, Play, RotateCcw } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { usePageTitle } from '../../../components/Page'
import { Button, Card, Chip, Empty, Sheet } from '../../../components/ui'
import {
  attemptsOf,
  bandTone,
  fmtBand,
  mocksFor,
  mockSectionPath,
  overviewOf,
  SKILLS,
  type IeltsPack,
  type IeltsSkill,
} from '../../../lib/en-produce/ielts'
import { currentRun, loadFormat, startRun } from '../../../lib/en-produce/ielts-local'
import { targetIelts } from '../../../lib/en-produce/learner'
import { useApp } from '../../../store'
import { PackGate, SKILL_META, usePack } from './shared'

// Trang một đề thi thử
export default function MockPage() {
  const { n: rawN = '1' } = useParams()
  const n = Number(rawN)
  usePageTitle(`Đề thi thử ${n}`, { back: '/ielts' })
  const state = usePack()
  return <PackGate state={state}>{(pack) => <Mock pack={pack} n={n} />}</PackGate>
}

function Mock({ pack, n }: { pack: IeltsPack; n: number }) {
  const navigate = useNavigate()
  const user = useApp((s) => s.userId)
  const cache = useApp((s) => s.cache)
  const format = loadFormat(user)
  const [runId, setRunId] = useState<string | null>(() => currentRun(user, format, n))
  const [confirm, setConfirm] = useState(false)
  const mock = useMemo(() => mocksFor(pack, format).find((m) => m.n === n), [pack, format, n])
  const o = useMemo(() => overviewOf(attemptsOf(cache)), [cache])
  const target = targetIelts(cache)
  if (!mock)
    return (
      <Empty action={<Button onClick={() => navigate('/ielts')}>Về trang IELTS</Button>}>
        Không có đề thi thử này.
      </Empty>
    )

  const done = new Map(o.attempts.filter((a) => runId && a.mockId === runId).map((a) => [a.skill, a]))
  const finished = o.results.find((r) => r.mockId === runId)
  const next = SKILLS.find((s) => !done.has(s))
  const ids = {
    listening: mock.listening.id,
    reading: mock.reading.id,
    task1: mock.task1.id,
    task2: mock.task2.id,
    speaking: mock.speaking.id,
  }
  const start = (s: IeltsSkill) => {
    const id = runId ?? startRun(user, format, n)
    if (!runId) setRunId(id)
    navigate(mockSectionPath(ids, s, id))
  }

  return (
    <div className="space-y-3">
      <Card>
        <p className="text-body text-muted">
          {format === 'academic' ? 'Học thuật' : 'Tổng quát'} · Nghe 30 phút · Đọc 60 phút · Viết 60 phút · Nói 11–14
          phút. Mỗi phần mở toàn màn hình có đồng hồ; hết giờ tự nộp.
        </p>
      </Card>
      {finished && (
        <Card className="flex items-center justify-between">
          <span className="font-medium">Band tổng</span>
          <span className="font-display text-display font-semibold text-accent">{fmtBand(finished.overall)}</span>
        </Card>
      )}
      {SKILLS.map((s, i) => {
        const M = SKILL_META[s]
        const a = done.get(s)
        return (
          <Card key={s} className="flex items-center gap-3">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-control bg-accent/15 text-accent">
              <M.icon className="size-5" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="font-semibold">
                {i + 1}. {M.vi} {/* Dưới 360px tên tiếng Anh xuống dòng riêng, không treo dấu "·" cuối dòng */}
                <span className="whitespace-nowrap font-normal text-faint max-[359px]:block">
                  <span className="max-[359px]:hidden">· </span>
                  {M.en}
                </span>
              </div>
              <div className="text-caption text-muted">
                {s === 'writing' || s === 'speaking' ? `${M.minutes} phút · AI chấm band` : `${M.minutes} phút`}
              </div>
            </div>
            {a ? (
              <button
                onClick={() => navigate(`/ielts/result/${encodeURIComponent(a.key)}`)}
                className="flex min-h-11 items-center gap-1.5"
                aria-label={`Xem lại ${M.vi}`}
              >
                <CheckCircle2 className="size-5 text-success" />
                <Chip tone={bandTone(a.band, target)}>{fmtBand(a.band)}</Chip>
              </button>
            ) : (
              <Button
                variant={s === next ? 'primary' : 'secondary'}
                icon={<Play className="size-4" />}
                onClick={() => start(s)}
              >
                {s === next && done.size ? 'Tiếp' : 'Bắt đầu'}
              </Button>
            )}
          </Card>
        )
      })}
      {runId && done.size > 0 && (
        <Button
          variant="ghost"
          className="w-full"
          icon={<RotateCcw className="size-4" />}
          onClick={() => setConfirm(true)}
        >
          Làm lại từ đầu
        </Button>
      )}
      <p className="px-1 text-caption text-faint">
        Mẹo: làm liền 4 phần theo thứ tự để có điểm sát thực tế. Bạn có thể dừng giữa các phần và quay lại sau. Phần
        Nghe trong đề thi thử chỉ được nghe một lần.
      </p>
      <Sheet open={confirm} onClose={() => setConfirm(false)} title="Làm lại đề này?">
        <p className="text-body text-muted">Các phần đã làm vẫn lưu trong lịch sử; lượt mới bắt đầu từ đầu.</p>
        <div className="mt-4 grid grid-cols-2 gap-2">
          <Button onClick={() => setConfirm(false)}>Thôi</Button>
          <Button
            variant="primary"
            onClick={() => {
              setConfirm(false)
              setRunId(startRun(user, format, n))
            }}
          >
            Làm lại
          </Button>
        </div>
      </Sheet>
    </div>
  )
}

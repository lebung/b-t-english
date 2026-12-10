// Trang chủ IELTS: band mục tiêu và ước lượng, thi thử, luyện từng phần, lịch sử
import { Award, ClipboardList, GraduationCap, Info, Play, Target } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Badge,
  Button,
  Card,
  ErrorState,
  LoadingBlock,
  PageHeader,
  Section,
  SegmentedControl,
  Select,
  TabList,
  cx,
} from '@/components/ui'
import { useFormat, useL } from '@/i18n'
import { api, toApiError, useApi } from '@/lib/api'
import { useApp } from '@/lib/store'
import type { IeltsFormat, IeltsOverview, IeltsSkill } from '../../contract'
import { bandTone, fmtBand, SKILL_META, SKILLS } from '../lib'

// Trang chủ IELTS
export default function IeltsPage() {
  const L = useL()
  const q = useApi('ielts:overview', undefined, [])
  const [data, setData] = useState<IeltsOverview | null>(null)
  const o = data ?? q.data
  if (q.error) return <ErrorState error={q.error} onRetry={q.reload} />
  if (!o)
    return (
      <div data-testid="page-ielts">
        <LoadingBlock rows={6} />
      </div>
    )
  return (
    <div data-testid="page-ielts">
      <PageHeader
        title={L('IELTS mock tests', 'Thi thử IELTS')}
        subtitle={L(
          'Timed Listening, Reading, Writing and Speaking sections banded like the real test.',
          'Làm bài Nghe – Đọc – Viết – Nói có giờ, chấm band như kỳ thi thật.',
        )}
        icon={<GraduationCap />}
        actions={<FormatSwitch format={o.format} onChange={setData} />}
      />
      <BandSummary o={o} />
      {!o.aiAvailable && (
        <Card className="mb-6 flex items-start gap-3 text-body" tone="warning">
          <Info className="mt-0.5 size-4 shrink-0 text-warning" />
          {L(
            'Listening and Reading are marked offline. Writing and Speaking are banded by AI – add a key in Settings → AI.',
            'Nghe và Đọc được chấm ngay trên máy. Viết và Nói cần AI để chấm band – thêm khóa trong Cài đặt → AI.',
          )}
        </Card>
      )}
      <Mocks o={o} />
      <Practice o={o} />
      <History o={o} />
      <BandGuide />
      <p className="mt-8 text-caption text-faint">{o.credit}</p>
    </div>
  )
}

// Chọn Academic hoặc General Training
function FormatSwitch({ format, onChange }: { format: IeltsFormat; onChange: (o: IeltsOverview) => void }) {
  const L = useL()
  const toast = useApp((s) => s.toast)
  return (
    <SegmentedControl
      value={format}
      onChange={(f) =>
        api('ielts:setFormat', { format: f })
          .then(onChange)
          .catch((e) => toast({ kind: 'error', title: toApiError(e).message }))
      }
      items={[
        { value: 'academic', label: L('Academic', 'Học thuật') },
        { value: 'general', label: L('General Training', 'Tổng quát') },
      ]}
    />
  )
}

// Tóm tắt band mục tiêu và ước lượng
function BandSummary({ o }: { o: IeltsOverview }) {
  const L = useL()
  return (
    <div className="mb-6 grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
      <Card className="flex flex-col gap-1" padding="sm">
        <span className="flex items-center gap-1 text-caption text-muted">
          <Target className="size-3.5" /> {L('Target', 'Mục tiêu')}
        </span>
        <span className="font-display text-2xl font-semibold">{fmtBand(o.target)}</span>
      </Card>
      <Card className="flex flex-col gap-1" padding="sm">
        <span className="flex items-center gap-1 text-caption text-muted">
          <Award className="size-3.5" /> {L('Estimated overall', 'Band ước tính')}
        </span>
        <span
          data-testid="ielts-estimate"
          className={cx(
            'font-display text-2xl font-semibold',
            o.estimate !== null && o.target !== null && o.estimate >= o.target && 'text-success',
          )}
        >
          {fmtBand(o.estimate)}
        </span>
      </Card>
      {SKILLS.map((s) => {
        const M = SKILL_META[s]
        return (
          <Card key={s} className="flex flex-col gap-1" padding="sm">
            <span className="flex items-center gap-1 text-caption text-muted">
              <M.icon className="size-3.5" /> {L(M.en, M.vi)}
            </span>
            <span className="font-display text-2xl font-semibold">{fmtBand(o.latest[s])}</span>
          </Card>
        )
      })}
    </div>
  )
}

// Danh sách đề thi thử
function Mocks({ o }: { o: IeltsOverview }) {
  const L = useL()
  const navigate = useNavigate()
  return (
    <Section
      title={L(
        `Full mock tests (${o.format === 'academic' ? 'Academic' : 'General Training'})`,
        `Đề thi thử đầy đủ (${o.format === 'academic' ? 'Học thuật' : 'Tổng quát'})`,
      )}
    >
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {o.mocks.map((m) => (
          <Card
            key={m.n}
            data-testid={`ielts-mock-${m.n}`}
            interactive
            onClick={() => navigate(`/ielts/mock/${m.n}`)}
            className="flex flex-col gap-2"
            padding="sm"
          >
            <div className="flex items-center justify-between">
              <span className="font-semibold">{L(`Mock test ${m.n}`, `Đề số ${m.n}`)}</span>
              {m.lastOverall !== null && (
                <Badge tone={bandTone(m.lastOverall, o.target)}>{fmtBand(m.lastOverall)}</Badge>
              )}
            </div>
            <span className="text-caption text-muted">
              {L('4 skills · about 2h 45m', '4 kỹ năng · khoảng 2 giờ 45 phút')}
            </span>
          </Card>
        ))}
      </div>
    </Section>
  )
}

// Luyện từng phần
function Practice({ o }: { o: IeltsOverview }) {
  const L = useL()
  const navigate = useNavigate()
  const [skill, setSkill] = useState<IeltsSkill>('reading')
  const task1s = useMemo(
    () => o.practice.writing.filter((w) => w.task === (o.format === 'academic' ? 'ac1' : 'gt1')),
    [o],
  )
  const task2s = useMemo(() => o.practice.writing.filter((w) => w.task === 'task2'), [o])
  const [t1, setT1] = useState('')
  const [t2, setT2] = useState('')
  const reading = o.practice.reading.filter((r) => r.format === o.format)
  const list =
    skill === 'listening'
      ? o.practice.listening
      : skill === 'reading'
        ? reading
        : skill === 'speaking'
          ? o.practice.speaking
          : []
  const done = new Set(o.attempts.map((a) => `${a.skill}:${a.testId}`))
  return (
    <Section
      title={L('Practise one section', 'Luyện từng phần')}
      actions={
        <TabList
          value={skill}
          onChange={setSkill}
          items={SKILLS.map((s) => ({ value: s, label: L(SKILL_META[s].en, SKILL_META[s].vi) }))}
        />
      }
    >
      {skill === 'writing' ? (
        <Card className="space-y-3" padding="sm">
          <label className="block text-body">
            <span className="mb-1 block text-muted">Task 1</span>
            <Select value={t1} onChange={(e) => setT1(e.target.value)} className="w-full">
              <option value="">{L('Random', 'Ngẫu nhiên')}</option>
              {task1s.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.title.slice(0, 110)}
                </option>
              ))}
            </Select>
          </label>
          <label className="block text-body">
            <span className="mb-1 block text-muted">Task 2</span>
            <Select value={t2} onChange={(e) => setT2(e.target.value)} className="w-full">
              <option value="">{L('Random', 'Ngẫu nhiên')}</option>
              {task2s.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.title.slice(0, 110)}
                </option>
              ))}
            </Select>
          </label>
          <Button
            variant="primary"
            icon={<Play className="size-4" />}
            disabled={!o.aiAvailable || !task1s.length || !task2s.length}
            onClick={() => {
              const pick = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)]!
              const a = t1 || pick(task1s).id
              const b = t2 || pick(task2s).id
              navigate(`/ielts/test/writing/${a}?task2=${b}`)
            }}
          >
            {L('Start writing (60 min)', 'Bắt đầu viết (60 phút)')}
          </Button>
        </Card>
      ) : (
        <div className="grid gap-2 sm:grid-cols-2">
          {list.map((t) => (
            <button
              key={t.id}
              data-testid={`ielts-practice-${t.id}`}
              disabled={skill === 'speaking' && !o.aiAvailable}
              onClick={() => navigate(`/ielts/test/${skill}/${t.id}`)}
              className="flex items-center justify-between gap-2 rounded-control border border-line bg-surface px-3 py-2 text-left text-body hover:border-line-strong disabled:opacity-50"
            >
              <span className="line-clamp-1">{t.title}</span>
              {done.has(`${skill}:${t.id}`) && <Badge tone="success">{L('done', 'đã làm')}</Badge>}
            </button>
          ))}
        </div>
      )}
    </Section>
  )
}

// Lịch sử làm bài
function History({ o }: { o: IeltsOverview }) {
  const L = useL()
  const fmt = useFormat()
  const navigate = useNavigate()
  if (!o.attempts.length && !o.results.length) return null
  return (
    <Section title={L('History', 'Lịch sử')}>
      {o.results.length > 0 && (
        <div className="mb-3 grid gap-2 sm:grid-cols-2">
          {[...o.results].reverse().map((r) => (
            <Card key={r.mockId} className="flex items-center justify-between gap-3 text-body" padding="sm">
              <span className="font-medium">
                {L(`Mock ${r.n ?? '?'}`, `Đề ${r.n ?? '?'}`)} · {fmt.date(r.finishedAt, { dateStyle: 'short' })}
              </span>
              <span className="flex gap-1">
                {SKILLS.map((s) => (
                  <Badge key={s}>
                    {SKILL_META[s].en[0]} {fmtBand(r.bands[s])}
                  </Badge>
                ))}
                <Badge tone={bandTone(r.overall, o.target)}>{fmtBand(r.overall)}</Badge>
              </span>
            </Card>
          ))}
        </div>
      )}
      <Card className="divide-y divide-line" padding="none">
        {o.attempts.slice(0, 30).map((a) => {
          const M = SKILL_META[a.skill]
          return (
            <button
              key={a.id}
              onClick={() => navigate(`/ielts/result/${a.id}`)}
              className="flex w-full items-center gap-3 px-4 py-2 text-left text-body hover:bg-surface-2"
            >
              <M.icon className="size-4 text-muted" />
              <span className="line-clamp-1 flex-1">{a.title}</span>
              {a.raw !== null && (
                <span className="text-caption text-muted">
                  {a.raw}/{a.outOf}
                </span>
              )}
              <Badge tone={bandTone(a.band, o.target)}>{fmtBand(a.band)}</Badge>
              <span className="w-20 text-right text-caption text-faint">
                {fmt.date(a.createdAt, { dateStyle: 'short' })}
              </span>
            </button>
          )
        })}
      </Card>
    </Section>
  )
}

// Tóm tắt các band bằng lời của chúng tôi (không phải mô tả chính thức)
function BandGuide() {
  const L = useL()
  const [open, setOpen] = useState(false)
  const rows = [
    ['5', 'Hiểu ý chính nhưng hay sai; câu đơn là chủ yếu; ý còn ít và lặp.'],
    ['6', 'Làm đủ yêu cầu, có câu phức nhưng còn lỗi; ý có triển khai nhưng chưa sâu.'],
    ['6.5', 'Giữa 6 và 7: ổn định ở mức 6, có nhiều điểm đạt mức 7.'],
    ['7', 'Trôi chảy, ý rõ và được phát triển; nhiều câu không lỗi; dùng được từ ít phổ biến.'],
    ['8+', 'Gần như không lỗi, linh hoạt và tự nhiên ở mọi chủ đề.'],
  ]
  return (
    <Section
      title={L('How bands work', 'Cách tính band')}
      actions={
        <Button
          size="sm"
          variant="ghost"
          icon={<ClipboardList className="size-4" />}
          onClick={() => setOpen((v) => !v)}
        >
          {open ? L('Hide', 'Ẩn') : L('Show', 'Xem')}
        </Button>
      }
    >
      {open && (
        <Card className="space-y-3 text-body" padding="sm">
          <p>
            Nghe và Đọc: 40 câu, mỗi câu 1 điểm, quy đổi số câu đúng sang band theo bảng (vd. Nghe 30/40 ≈ 7.0; Đọc Học
            thuật 27/40 ≈ 6.5). Viết: Task 2 nặng gấp đôi Task 1. Nói và Viết chấm theo 4 tiêu chí ngang nhau.
          </p>
          <p>
            Band tổng là trung bình 4 kỹ năng, làm tròn đến 0.5 gần nhất (x.25 lên x.5, x.75 lên số nguyên kế tiếp).
          </p>
          <table className="w-full text-left">
            <tbody>
              {rows.map(([b, d]) => (
                <tr key={b} className="border-t border-line">
                  <td className="w-12 py-1 font-semibold">{b}</td>
                  <td className="py-1 text-muted">{d}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="text-caption text-faint">
            Đây là tóm tắt của B&T English, không phải bảng mô tả band chính thức. Band của Viết/Nói do AI ước lượng.
          </p>
        </Card>
      )}
    </Section>
  )
}

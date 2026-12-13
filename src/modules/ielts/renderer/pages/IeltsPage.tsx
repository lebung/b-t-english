// Trang chủ IELTS (PLAN UX 5.5; d-en-productive-14, p-en-b-04): một Việc tiếp theo (Làm tiếp bài dở / Bắt đầu bằng một
// bài Nghe / luyện kỹ năng chưa làm hoặc thấp nhất), thẻ tổng hợp band một hàng, đề thi thử phân biệt được (chủ đề,
// trạng thái, Đề tiếp theo), luyện từng phần có số câu và thời lượng, lịch sử, cách tính band
import { GraduationCap, HelpCircle, Info, Mic } from 'lucide-react'
import { useMemo, useRef, useState, type RefObject } from 'react'
import { useNavigate } from 'react-router-dom'
import { NextStepCard, StatStrip } from '@/components/learning'
import {
  Badge,
  Button,
  Card,
  ErrorState,
  IconButton,
  LoadingBlock,
  PageHeader,
  Section,
  SegmentedControl,
  Select,
  TabList,
} from '@/components/ui'
import { useFormat, useL } from '@/i18n'
import { api, toApiError, useApi } from '@/lib/api'
import { useApp } from '@/lib/store'
import type { IeltsFormat, IeltsOverview, IeltsSkill } from '../../contract'
import {
  homePracticeSkill,
  ieltsHomeNext,
  mockName,
  mockStatus,
  nextMockN,
  practiceList,
  practiceMeta,
  readIeltsStorage,
  resumeOf,
  savedSections,
  type IeltsHomeLink,
  type MockStatus,
} from '../homeNext'
import { bandTone, currentRunId, fmtBand, mockSectionPath, SKILL_META, SKILLS } from '../lib'
import { scrollBehavior } from '@/lib/motion'

// Trang chủ IELTS
export default function IeltsPage() {
  const L = useL()
  const q = useApi('ielts:overview', undefined, [])
  const [data, setData] = useState<IeltsOverview | null>(null)
  const [guide, setGuide] = useState(false)
  const mocksRef = useRef<HTMLDivElement>(null)
  const guideRef = useRef<HTMLDivElement>(null)
  const o = data ?? q.data
  if (q.error) return <ErrorState error={q.error} onRetry={q.reload} />
  if (!o)
    return (
      <div data-testid="page-ielts">
        <LoadingBlock rows={6} />
      </div>
    )
  const openGuide = () => {
    setGuide(true)
    requestAnimationFrame(() => guideRef.current?.scrollIntoView({ block: 'start', behavior: scrollBehavior() }))
  }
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
      <div className="mb-8 space-y-3">
        <HomeNext
          o={o}
          onLink={(k) =>
            k === 'guide' ? openGuide() : mocksRef.current?.scrollIntoView({ block: 'start', behavior: scrollBehavior() })
          }
        />
        {o.attempts.length > 0 && <BandSummary o={o} onGuide={openGuide} />}
        {!o.aiAvailable && (
          <p className="flex items-start gap-2 text-caption text-muted" data-testid="ielts-ai-note">
            <Info className="mt-0.5 size-3.5 shrink-0" />
            {L(
              'Listening and Reading are marked on this computer. Writing and Speaking are banded by AI – add a key in Settings → AI.',
              'Nghe và Đọc chấm ngay trên máy. Viết và Nói cần AI để chấm band – thêm khóa trong Cài đặt → AI.',
            )}
          </p>
        )}
      </div>
      <Mocks o={o} boxRef={mocksRef} />
      <Practice o={o} />
      <History o={o} />
      <BandGuide open={guide} setOpen={setGuide} boxRef={guideRef} />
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

// Bài luyện cụ thể cho một kỹ năng: đề chưa làm đầu tiên theo thứ tự tên (Writing: cặp Task 1 + Task 2 chưa làm)
function practicePath(o: IeltsOverview, skill: IeltsSkill): string | null {
  const done = new Set(o.attempts.filter((a) => a.skill === skill).map((a) => a.testId))
  if (skill === 'writing') {
    const t1 = o.practice.writing.filter((w) => w.task === (o.format === 'academic' ? 'ac1' : 'gt1'))
    const t2 = o.practice.writing.filter((w) => w.task === 'task2')
    if (!t1.length || !t2.length) return null
    const i = Math.max(
      0,
      t1.findIndex((w, k) => !done.has(`${w.id}+${t2[k % t2.length]!.id}`)),
    )
    return `/ielts/test/writing/${t1[i]!.id}?task2=${t2[i % t2.length]!.id}`
  }
  const list = practiceList(o, o.format, skill)
  const t = list.find((x) => !done.has(x.id)) ?? list[0]
  return t ? `/ielts/test/${skill}/${encodeURIComponent(t.id)}` : null
}

// Việc tiếp theo của trang chủ: một nút chính (Làm tiếp / Bắt đầu / Luyện kỹ năng)
function HomeNext({ o, onLink }: { o: IeltsOverview; onLink: (k: IeltsHomeLink) => void }) {
  const L = useL()
  const navigate = useNavigate()
  // Đọc bài đang làm khi mở trang (bài lưu chỉ đổi ở màn làm bài)
  const resume = useMemo(
    () =>
      resumeOf(
        o,
        savedSections(readIeltsStorage()),
        (n) => currentRunId(o.format, n),
        (n, s, runId) => {
          const m = o.mocks.find((x) => x.n === n)
          return m ? mockSectionPath(m, s, runId, o.practice) : null
        },
      ),
    [o],
  )
  const firstListening = practiceList(o, o.format, 'listening')[0] ?? null
  const plan = ieltsHomeNext({
    resume,
    hasAttempts: o.attempts.length > 0,
    latest: o.latest,
    aiAvailable: o.aiAvailable,
    firstListening,
  })
  const to = plan.kind === 'resume' ? (resume?.to ?? null) : plan.skill ? practicePath(o, plan.skill) : null
  return (
    <NextStepCard
      kind={plan.kind === 'resume' ? 'resume' : 'plan'}
      eyebrow={plan.kind === 'start' ? L('Get started', 'Bắt đầu') : undefined}
      title={L(plan.title.en, plan.title.vi)}
      why={L(plan.detail.en, plan.detail.vi)}
      note={
        plan.kind === 'start' && o.target !== null
          ? L(`Target band ${fmtBand(o.target)}`, `Mục tiêu band ${fmtBand(o.target)}`)
          : undefined
      }
      action={{
        label: L(plan.action.en, plan.action.vi),
        onClick: () => to && navigate(to),
        disabled: !to,
        testId: 'ielts-home-next-action',
      }}
      links={plan.links.map((l) => ({
        label: L(l.label.en, l.label.vi),
        onClick: () => onLink(l.kind),
        testId: `ielts-home-next-${l.kind}`,
      }))}
      testId="ielts-home-next"
    />
  )
}

// Thẻ tổng hợp một hàng: Band ước tính / Mục tiêu, 4 kỹ năng, nút "?" mở Cách tính band (thay 6 ô số)
function BandSummary({ o, onGuide }: { o: IeltsOverview; onGuide: () => void }) {
  const L = useL()
  const reached = (b: number | null) => b !== null && o.target !== null && b >= o.target
  return (
    <StatStrip
      testId="ielts-summary"
      label={L('Band summary', 'Tóm tắt band')}
      items={[
        {
          label: L('Estimated band', 'Band ước tính'),
          value: <span data-testid="ielts-estimate">{fmtBand(o.estimate)}</span>,
          sub:
            o.target !== null
              ? L(`/ target ${fmtBand(o.target)}`, `/ Mục tiêu ${fmtBand(o.target)}`)
              : L('/ no target yet', '/ chưa đặt mục tiêu'),
          tone: reached(o.estimate) ? 'success' : undefined,
        },
        ...SKILLS.map((s) => ({
          label: L(SKILL_META[s].en, SKILL_META[s].vi),
          value: fmtBand(o.latest[s]),
          tone: reached(o.latest[s]) ? ('success' as const) : undefined,
          testId: `ielts-band-${s}`,
        })),
      ]}
      actions={
        <IconButton label={L('How bands work', 'Cách tính band')} onClick={onGuide} data-testid="ielts-band-help">
          <HelpCircle className="size-4" />
        </IconButton>
      }
    />
  )
}

const STATUS_TONE = (s: MockStatus, target: number | null) =>
  s.kind === 'done' ? bandTone(s.band, target) : s.kind === 'doing' ? ('warning' as const) : ('neutral' as const)

// Danh sách đề thi thử: tên, chủ đề phần Nói, trạng thái, đánh dấu đề nên làm tiếp
function Mocks({ o, boxRef }: { o: IeltsOverview; boxRef: RefObject<HTMLDivElement | null> }) {
  const L = useL()
  const navigate = useNavigate()
  const cards = useMemo(
    () =>
      o.mocks.map((m) => {
        const runId = currentRunId(o.format, m.n)
        const done = runId ? new Set(o.attempts.filter((a) => a.mockId === runId).map((a) => a.skill)).size : 0
        return { m, status: mockStatus({ done, lastOverall: m.lastOverall }) }
      }),
    [o],
  )
  const next = nextMockN(cards.map((c) => ({ n: c.m.n, status: c.status })))
  return (
    <div ref={boxRef} className="scroll-mt-4" data-testid="ielts-mocks">
      <Section
        title={L(
          `Full mock tests (${o.format === 'academic' ? 'Academic' : 'General Training'})`,
          `Đề thi thử đầy đủ (${o.format === 'academic' ? 'Học thuật' : 'Tổng quát'})`,
        )}
        actions={
          <span className="text-caption text-muted">
            {L(
              '4 skills · about 2h 45m · you can stop between sections',
              '4 kỹ năng · khoảng 2 giờ 45 phút · dừng giữa các phần được',
            )}
          </span>
        }
      >
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {cards.map(({ m, status }) => (
            <Card
              key={m.n}
              data-testid={`ielts-mock-${m.n}`}
              interactive
              onClick={() => navigate(`/ielts/mock/${m.n}`)}
              className="flex flex-col gap-1.5"
              padding="sm"
            >
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <span className="font-semibold">{L(mockName(m.n).en, mockName(m.n).vi)}</span>
                {m.n === next && <Badge tone="accent">{L('Up next', 'Đề tiếp theo')}</Badge>}
              </div>
              {/* Chủ đề phần Nói phân biệt các đề (tên bài Nghe/Đọc chỉ là "Test n") */}
              <span
                className="flex items-start gap-1.5 text-caption text-muted"
                data-testid="ielts-mock-theme"
                title={L(`Speaking topic: ${m.speaking}`, `Chủ đề phần Nói: ${m.speaking}`)}
              >
                <Mic className="mt-0.5 size-3.5 shrink-0" aria-label={L('Speaking topic', 'Chủ đề phần Nói')} />
                <span className="line-clamp-2">{m.speaking}</span>
              </span>
              <span className="mt-auto pt-1" data-testid="ielts-mock-status">
                <Badge tone={STATUS_TONE(status, o.target)}>{L(status.label.en, status.label.vi)}</Badge>
              </span>
            </Card>
          ))}
        </div>
      </Section>
    </div>
  )
}

// Luyện từng phần: mở sẵn kỹ năng nên luyện; mỗi dòng có số câu · thời lượng và band lần trước hoặc "chưa làm"
function Practice({ o }: { o: IeltsOverview }) {
  const L = useL()
  const navigate = useNavigate()
  const [skill, setSkill] = useState<IeltsSkill>(() =>
    o.attempts.length ? homePracticeSkill(o.latest, o.aiAvailable) : 'listening',
  )
  const task1s = useMemo(
    () => o.practice.writing.filter((w) => w.task === (o.format === 'academic' ? 'ac1' : 'gt1')),
    [o],
  )
  const task2s = useMemo(() => o.practice.writing.filter((w) => w.task === 'task2'), [o])
  const [t1, setT1] = useState('')
  const [t2, setT2] = useState('')
  const list = practiceList(o, o.format, skill)
  // Band gần nhất của từng đề đã làm (o.attempts: mới trước)
  const last = new Map<string, number>()
  for (const a of o.attempts) if (!last.has(`${a.skill}:${a.testId}`)) last.set(`${a.skill}:${a.testId}`, a.band)
  const meta = practiceMeta(skill)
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
            <span className="mb-1 block text-muted">
              {o.format === 'academic'
                ? L('Task 1 (describe a chart)', 'Task 1 (mô tả biểu đồ)')
                : L('Task 1 (letter)', 'Task 1 (viết thư)')}
            </span>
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
            <span className="mb-1 block text-muted">{L('Task 2 (essay)', 'Task 2 (bài luận)')}</span>
            <Select value={t2} onChange={(e) => setT2(e.target.value)} className="w-full">
              <option value="">{L('Random', 'Ngẫu nhiên')}</option>
              {task2s.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.title.slice(0, 110)}
                </option>
              ))}
            </Select>
          </label>
          <div className="flex flex-wrap items-center gap-3">
            <Button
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
            {!o.aiAvailable && (
              <span className="text-caption text-muted">
                {L('Needs an AI key for banding.', 'Cần khóa AI để chấm band.')}
              </span>
            )}
          </div>
        </Card>
      ) : (
        <div className="grid gap-2 sm:grid-cols-2">
          {list.map((t) => {
            const band = last.get(`${skill}:${t.id}`)
            return (
              <button
                key={t.id}
                data-testid={`ielts-practice-${t.id}`}
                disabled={skill === 'speaking' && !o.aiAvailable}
                onClick={() => navigate(`/ielts/test/${skill}/${t.id}`)}
                className="flex items-center justify-between gap-3 rounded-control border border-line bg-surface px-3 py-2 text-left text-body hover:border-line-strong disabled:opacity-50"
              >
                <span className="min-w-0">
                  <span className="line-clamp-1">{t.title}</span>
                  <span className="block text-caption text-muted">
                    {L(meta.en, meta.vi)}
                    {band === undefined && L(' · not taken', ' · chưa làm')}
                  </span>
                </span>
                {band !== undefined && (
                  <Badge tone={bandTone(band, o.target)}>{L(`Band ${fmtBand(band)}`, `Band ${fmtBand(band)}`)}</Badge>
                )}
              </button>
            )
          })}
        </div>
      )}
      {skill === 'speaking' && !o.aiAvailable && (
        <p className="mt-2 text-caption text-muted">{L('Needs an AI key for banding.', 'Cần khóa AI để chấm band.')}</p>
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
                {r.n !== null ? L(mockName(r.n).en, mockName(r.n).vi) : L('Mock test', 'Đề thi thử')} ·{' '}
                {fmt.date(r.finishedAt, { dateStyle: 'short' })}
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

// Tóm tắt các band bằng lời của chúng tôi (không phải mô tả chính thức); mở bằng "Xem" hoặc nút "?" của thẻ band
function BandGuide({
  open,
  setOpen,
  boxRef,
}: {
  open: boolean
  setOpen: (v: boolean) => void
  boxRef: RefObject<HTMLDivElement | null>
}) {
  const L = useL()
  const rows = [
    ['5', 'Hiểu ý chính nhưng hay sai; câu đơn là chủ yếu; ý còn ít và lặp.'],
    ['6', 'Làm đủ yêu cầu, có câu phức nhưng còn lỗi; ý có triển khai nhưng chưa sâu.'],
    ['6.5', 'Giữa 6 và 7: ổn định ở mức 6, có nhiều điểm đạt mức 7.'],
    ['7', 'Trôi chảy, ý rõ và được phát triển; nhiều câu không lỗi; dùng được từ ít phổ biến.'],
    ['8+', 'Gần như không lỗi, linh hoạt và tự nhiên ở mọi chủ đề.'],
  ]
  return (
    <div ref={boxRef} className="scroll-mt-4" data-testid="ielts-band-guide">
      <Section
        title={L('How bands work', 'Cách tính band')}
        actions={
          <Button size="sm" variant="ghost" aria-expanded={open} onClick={() => setOpen(!open)}>
            {open ? L('Hide', 'Ẩn') : L('Show', 'Xem')}
          </Button>
        }
      >
        {open && (
          <Card className="space-y-3 text-body" padding="sm">
            <p>
              Nghe và Đọc: 40 câu, mỗi câu 1 điểm, quy đổi số câu đúng sang band theo bảng (vd. Nghe 30/40 ≈ 7.0; Đọc
              Học thuật 27/40 ≈ 6.5). Viết: Task 2 nặng gấp đôi Task 1. Nói và Viết chấm theo 4 tiêu chí ngang nhau.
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
    </div>
  )
}

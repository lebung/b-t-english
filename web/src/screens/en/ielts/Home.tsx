// Trang chủ IELTS (PLAN UX 5.5; p-en-b-04): Việc tiếp theo (Làm tiếp bài dở / Bắt đầu bằng một bài Nghe / luyện kỹ năng
// chưa làm hoặc thấp nhất), thẻ tổng hợp band, Academic/General, luyện từng phần trước đề thi thử đầy đủ, lịch sử
import { HelpCircle, Play, Search, Shuffle } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import {
  byTitle,
  draftHasWork,
  homePracticeSkill,
  ieltsHomeNext,
  latestResume,
  mockName,
  mockStatus,
  nextMockN,
  parseDraftId,
  practiceMeta,
  type IeltsHomeKind,
  type IeltsResume,
  type MockStatus,
} from '@shared/ieltsHome'
import { NextStepCard, StatStrip } from '../../../components/NextStep'
import { usePageTitle } from '../../../components/Page'
import {
  Button,
  Card,
  Chip,
  IconButton,
  ListCard,
  RowLink,
  SectionTitle,
  Segmented,
  Sheet,
  cx,
} from '../../../components/ui'
import {
  attemptsOf,
  bandTone,
  firstLine,
  fmtBand,
  IELTS_CREDIT,
  mocksFor,
  mockSectionPath,
  overviewOf,
  parseRunId,
  SKILLS,
  task1Of,
  task2Of,
  type IeltsFormat,
  type IeltsPack,
  type IeltsSkill,
  type Overview,
} from '../../../lib/en-produce/ielts'
import { currentRun, listDrafts, loadFormat, saveFormat } from '../../../lib/en-produce/ielts-local'
import { targetIelts } from '../../../lib/en-produce/learner'
import { useApp } from '../../../store'
import { PackGate, SKILL_META, usePack } from './shared'
import { scrollBehavior } from '../../../lib/motion'

// Trang chủ IELTS
export default function IeltsHome() {
  usePageTitle('Thi thử IELTS', { back: '/learn' })
  const user = useApp((s) => s.userId)
  const cache = useApp((s) => s.cache)
  const [format, setFormat] = useState<IeltsFormat>(() => loadFormat(user))
  const [guide, setGuide] = useState(false)
  const o = useMemo(() => overviewOf(attemptsOf(cache)), [cache])
  const target = targetIelts(cache)
  const state = usePack()
  const mocksRef = useRef<HTMLDivElement>(null)
  return (
    <div className="space-y-3">
      {o.attempts.length > 0 && <BandSummary o={o} target={target} onGuide={() => setGuide(true)} />}
      <PackGate state={state}>
        {(pack) => (
          <>
            <HomeNext
              pack={pack}
              format={format}
              o={o}
              target={target}
              onGuide={() => setGuide(true)}
              onMocks={() => mocksRef.current?.scrollIntoView({ block: 'start', behavior: scrollBehavior() })}
            />
            <FormatPick format={format} setFormat={setFormat} user={user} />
            <Practice pack={pack} format={format} o={o} target={target} />
            <Mocks pack={pack} format={format} o={o} target={target} boxRef={mocksRef} />
          </>
        )}
      </PackGate>
      <History o={o} target={target} />
      <p className="px-1 pt-4 text-caption text-faint">{IELTS_CREDIT}</p>
      <BandGuide open={guide} onClose={() => setGuide(false)} />
    </div>
  )
}

// Thẻ tổng hợp: Band ước tính / Mục tiêu và nút "?" ở dòng trên, 4 kỹ năng một hàng ở dòng dưới (p-en-b-04)
function BandSummary({ o, target, onGuide }: { o: Overview; target: number | null; onGuide: () => void }) {
  const reached = o.estimate !== null && target !== null && o.estimate >= target
  return (
    <Card className="space-y-2" data-testid="ielts-summary">
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <div className="text-caption text-muted">Band ước tính</div>
          <div className="flex flex-wrap items-baseline gap-x-2">
            <span
              className={cx('font-display text-title font-semibold tabular-nums', reached && 'text-success')}
              data-testid="ielts-estimate"
            >
              {fmtBand(o.estimate)}
            </span>
            <span className="text-body text-muted">
              / Mục tiêu {target !== null ? fmtBand(target) : 'chưa đặt'}
            </span>
          </div>
          {o.estimate === null && (
            <p className="text-caption text-muted">Làm đủ 4 kỹ năng để có band tổng ước tính.</p>
          )}
        </div>
        <IconButton
          label="Cách tính band"
          icon={<HelpCircle className="size-5" />}
          className="-mr-2 -mt-2"
          onClick={onGuide}
        />
      </div>
      <StatStrip
        testId="ielts-skill-bands"
        items={SKILLS.map((s) => ({
          label: SKILL_META[s].vi,
          value: fmtBand(o.latest[s]),
          tone: o.latest[s] !== null && target !== null && o.latest[s]! >= target ? ('success' as const) : undefined,
        }))}
      />
    </Card>
  )
}

// Học thuật / Tổng quát và một dòng nói ai chấm
function FormatPick({
  format,
  setFormat,
  user,
}: {
  format: IeltsFormat
  setFormat: (f: IeltsFormat) => void
  user: string | null
}) {
  return (
    <div>
      <Segmented
        label="Dạng đề"
        value={format}
        onChange={(f) => {
          setFormat(f)
          saveFormat(user, f)
        }}
        options={[
          { value: 'academic', label: 'Học thuật (Academic)' },
          { value: 'general', label: 'Tổng quát (General)' },
        ]}
      />
      <p className="mt-1 px-1 text-caption text-muted">
        Nghe và Đọc chấm ngay trên máy. Viết và Nói do AI của máy chủ chấm (cần mạng, tốn lượt AI trong ngày).
      </p>
    </div>
  )
}

const questionsOf = (groups: { questions: unknown[] }[]) => groups.reduce((n, g) => n + g.questions.length, 0)

// Đường làm tiếp một nháp: "kỹ năng:id:lượt" → màn làm bài (Writing: id là "task1+task2")
function draftPath(skill: IeltsSkill, testId: string, mock: string | null): string {
  const [id, task2] = skill === 'writing' ? testId.split('+') : [testId]
  const q = new URLSearchParams()
  if (task2) q.set('task2', task2)
  if (mock) q.set('mock', mock)
  const qs = q.toString()
  return `/ielts/test/${skill}/${id}${qs ? `?${qs}` : ''}`
}

// Việc dở trên máy: nháp các phần thi và lượt thi thử đã xong vài phần (định dạng đang chọn)
function resumeOf(
  pack: IeltsPack,
  format: IeltsFormat,
  user: string | null,
  o: Overview,
): (IeltsResume & { to: string }) | null {
  const list: (IeltsResume & { to: string })[] = []
  for (const { id, draft } of listDrafts(user)) {
    const d = parseDraftId(id)
    if (!d || !draftHasWork(draft)) continue
    const title =
      d.skill === 'listening'
        ? pack.listening.find((t) => t.id === d.testId)?.title
        : d.skill === 'reading'
          ? pack.reading.find((t) => t.id === d.testId)?.title
          : d.skill === 'speaking'
            ? pack.speaking.find((t) => t.id === d.testId)?.title
            : d.testId.split('+').every((w) => pack.writing.some((x) => x.id === w))
              ? d.testId.includes('+')
                ? 'Writing Task 1 + Task 2'
                : 'Writing'
              : undefined
    if (!title) continue
    const run = parseRunId(d.mock)
    if (d.mock && !run) continue
    list.push({
      kind: 'draft',
      skill: d.skill,
      title,
      mockN: run?.n ?? null,
      at: typeof draft.savedAt === 'number' ? draft.savedAt : 0,
      to: draftPath(d.skill, d.testId, d.mock),
    })
  }
  for (const m of mocksFor(pack, format)) {
    const runId = currentRun(user, format, m.n)
    if (!runId) continue
    const mine = o.attempts.filter((a) => a.mockId === runId)
    const next = SKILLS.find((s) => !mine.some((a) => a.skill === s))
    if (!mine.length || !next) continue
    const ids = {
      listening: m.listening.id,
      reading: m.reading.id,
      task1: m.task1.id,
      task2: m.task2.id,
      speaking: m.speaking.id,
    }
    list.push({
      kind: 'mock',
      mockN: m.n,
      done: new Set(mine.map((a) => a.skill)).size,
      next,
      at: Math.max(...mine.map((a) => Date.parse(a.createdAt) || 0)),
      to: mockSectionPath(ids, next, runId),
    })
  }
  return latestResume(list) as (IeltsResume & { to: string }) | null
}

// Việc tiếp theo của trang chủ: một nút chính
function HomeNext({
  pack,
  format,
  o,
  target,
  onGuide,
  onMocks,
}: {
  pack: IeltsPack
  format: IeltsFormat
  o: Overview
  target: number | null
  onGuide: () => void
  onMocks: () => void
}) {
  const navigate = useNavigate()
  const user = useApp((s) => s.userId)
  // Đọc nháp khi mở trang (nháp chỉ đổi ở màn làm bài)
  const resume = useMemo(() => resumeOf(pack, format, user, o), [pack, format, user, o])
  const first = pack.listening[0] ?? null
  const plan = ieltsHomeNext({
    resume,
    hasAttempts: o.attempts.length > 0,
    latest: o.latest,
    firstListening: first ? { title: first.title, questions: questionsOf(first.parts.flatMap((p) => p.groups)) } : null,
  })
  // Bài luyện cụ thể cho kỹ năng được chọn: đề chưa làm đầu tiên theo thứ tự tên
  const practicePath = (skill: IeltsSkill): string | null => {
    const done = new Set(o.attempts.filter((a) => a.skill === skill).map((a) => a.testId))
    if (skill === 'writing') {
      const t1 = task1Of(pack, format)
      const t2 = task2Of(pack)
      if (!t1.length || !t2.length) return null
      const i = Math.max(
        0,
        t1.findIndex((w, k) => !done.has(`${w.id}+${t2[k % t2.length]!.id}`)),
      )
      return `/ielts/test/writing/${t1[i]!.id}?task2=${t2[i % t2.length]!.id}`
    }
    const list = practiceList(pack, format, skill)
    const t = list.find((x) => !done.has(x.id)) ?? list[0]
    return t ? `/ielts/test/${skill}/${t.id}` : null
  }
  const act = (k: IeltsHomeKind) => {
    if (k === 'guide') return onGuide()
    if (k === 'mocks') return onMocks()
    if (k === 'resume' && resume) return navigate(resume.to)
    const to = practicePath(k === 'start' ? 'listening' : homePracticeSkill(o.latest))
    if (to) navigate(to)
  }
  return (
    <NextStepCard
      plan={plan}
      onAction={act}
      icon={<Play className="size-4" />}
      heading={plan.kind === 'start' ? 'Bắt đầu' : undefined}
      note={plan.kind === 'start' && target !== null ? `Mục tiêu band ${fmtBand(target)}` : undefined}
      testId="ielts-next"
    />
  )
}

// Bài luyện của một kỹ năng (Nghe/Đọc/Nói), sắp theo số trong tên
function practiceList(pack: IeltsPack, format: IeltsFormat, skill: IeltsSkill) {
  const list =
    skill === 'listening'
      ? pack.listening.map((t) => ({ id: t.id, title: t.title, questions: questionsOf(t.parts.flatMap((p) => p.groups)) }))
      : skill === 'reading'
        ? pack.reading
            .filter((r) => r.format === format)
            .map((t) => ({ id: t.id, title: t.title, questions: questionsOf(t.passages.flatMap((p) => p.groups)) }))
        : skill === 'speaking'
          ? pack.speaking.map((t) => ({ id: t.id, title: t.title, questions: null }))
          : []
  return [...list].sort(byTitle)
}

const STATUS_TONE = (s: MockStatus, target: number | null) =>
  s.kind === 'done' ? bandTone(s.band, target) : s.kind === 'doing' ? ('warning' as const) : ('neutral' as const)

// Danh sách đề thi thử: số đề, chủ đề (bài đọc 1 · chủ đề Nói), trạng thái, đánh dấu đề nên làm tiếp
function Mocks({
  pack,
  format,
  o,
  target,
  boxRef,
}: {
  pack: IeltsPack
  format: IeltsFormat
  o: Overview
  target: number | null
  boxRef: RefObject<HTMLDivElement | null>
}) {
  const user = useApp((s) => s.userId)
  const cards = useMemo(
    () =>
      mocksFor(pack, format).map((m) => {
        const runId = currentRun(user, format, m.n)
        const done = runId ? new Set(o.attempts.filter((a) => a.mockId === runId).map((a) => a.skill)).size : 0
        const lastOverall = o.results.find((r) => r.n === m.n && r.format === format)?.overall ?? null
        return {
          n: m.n,
          theme: [m.reading.passages[0]?.title, m.speaking.title].filter(Boolean).join(' · '),
          status: mockStatus({ done, lastOverall }),
        }
      }),
    [pack, format, o, user],
  )
  const next = nextMockN(cards)
  return (
    <div ref={boxRef} className="scroll-mt-3" data-testid="ielts-mocks">
      <SectionTitle>Đề thi thử đầy đủ · {format === 'academic' ? 'Học thuật' : 'Tổng quát'}</SectionTitle>
      <p className="-mt-1 mb-2 px-1 text-caption text-muted">4 kỹ năng · khoảng 2 giờ 45 phút · dừng giữa các phần được</p>
      <ListCard>
        {cards.map((m) => (
          <RowLink
            key={m.n}
            to={`/ielts/mock/${m.n}`}
            data-testid={`ielts-mock-${m.n}`}
            right={<Chip tone={STATUS_TONE(m.status, target)}>{m.status.label}</Chip>}
          >
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <span className="font-medium">{mockName(m.n)}</span>
              {m.n === next && <Chip tone="accent">Đề tiếp theo</Chip>}
            </div>
            <div className="truncate text-caption text-muted" data-testid="ielts-mock-theme">
              {m.theme}
            </div>
          </RowLink>
        ))}
      </ListCard>
    </div>
  )
}

const pick = <T,>(a: T[]): T => a[Math.floor(Math.random() * a.length)]!

// Luyện từng phần
function Practice({
  pack,
  format,
  o,
  target,
}: {
  pack: IeltsPack
  format: IeltsFormat
  o: Overview
  target: number | null
}) {
  const navigate = useNavigate()
  // Trang kết quả gợi ý luyện một kỹ năng ("Chọn đề Nghe"): mở sẵn kỹ năng đó và cuộn tới khối này
  const wanted = (useLocation().state as { skill?: IeltsSkill } | null)?.skill
  const [skill, setSkill] = useState<IeltsSkill>(
    wanted && SKILLS.includes(wanted) ? wanted : homePracticeSkill(o.latest),
  )
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (wanted) requestAnimationFrame(() => box.current?.scrollIntoView({ block: 'start' }))
  }, [wanted])
  const [q, setQ] = useState('')
  const [t1, setT1] = useState('')
  const [t2, setT2] = useState('')
  const task1s = useMemo(() => task1Of(pack, format), [pack, format])
  const task2s = useMemo(() => task2Of(pack), [pack])
  // Band gần nhất của từng đề đã làm (o.attempts: mới trước)
  const last = new Map<string, number>()
  for (const a of o.attempts) if (!last.has(`${a.skill}:${a.testId}`)) last.set(`${a.skill}:${a.testId}`, a.band)
  const list = useMemo(() => practiceList(pack, format, skill), [pack, format, skill])
  const needle = q.trim().toLowerCase()
  const shown = needle ? list.filter((t) => t.title.toLowerCase().includes(needle)) : list
  const selectCls = 'h-11 w-full rounded-control border border-line bg-surface-2 px-2 text-body-lg text-text'
  return (
    <div ref={box} className="scroll-mt-3" data-testid="ielts-practice">
      <SectionTitle>Luyện từng phần</SectionTitle>
      <Segmented
        label="Kỹ năng"
        value={skill}
        onChange={(s) => {
          setSkill(s)
          setQ('')
        }}
        options={SKILLS.map((s) => ({ value: s, label: SKILL_META[s].vi }))}
      />
      <div className="mt-2">
        {skill === 'writing' ? (
          <Card className="space-y-3">
            <label className="block text-body">
              <span className="mb-1 block text-muted">
                Task 1 ({format === 'academic' ? 'mô tả biểu đồ' : 'viết thư'})
              </span>
              <select value={t1} onChange={(e) => setT1(e.target.value)} className={selectCls}>
                <option value="">Ngẫu nhiên</option>
                {task1s.map((w) => (
                  <option key={w.id} value={w.id}>
                    {firstLine(w.prompt).slice(0, 90)}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-body">
              <span className="mb-1 block text-muted">Task 2 (bài luận)</span>
              <select value={t2} onChange={(e) => setT2(e.target.value)} className={selectCls}>
                <option value="">Ngẫu nhiên</option>
                {task2s.map((w) => (
                  <option key={w.id} value={w.id}>
                    {firstLine(w.prompt).slice(0, 90)}
                  </option>
                ))}
              </select>
            </label>
            <Button
              className="w-full"
              icon={t1 || t2 ? <Play className="size-4" /> : <Shuffle className="size-4" />}
              disabled={!task1s.length || !task2s.length}
              onClick={() => navigate(`/ielts/test/writing/${t1 || pick(task1s).id}?task2=${t2 || pick(task2s).id}`)}
            >
              Bắt đầu viết (60 phút)
            </Button>
          </Card>
        ) : (
          <>
            {list.length > 8 && (
              <label className="relative mb-2 block">
                <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-faint" />
                <input
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  placeholder="Tìm chủ đề…"
                  className="h-11 w-full rounded-control border border-line bg-surface-2 pl-9 pr-3 text-body-lg outline-none focus:border-accent"
                />
              </label>
            )}
            <ListCard>
              {shown.slice(0, 60).map((t) => {
                const band = last.get(`${skill}:${t.id}`)
                return (
                  <RowLink
                    key={t.id}
                    to={`/ielts/test/${skill}/${t.id}`}
                    data-testid={`ielts-practice-${t.id}`}
                    right={band !== undefined && <Chip tone={bandTone(band, target)}>Band {fmtBand(band)}</Chip>}
                  >
                    <span className="line-clamp-2 text-body">{t.title}</span>
                    <span className="block text-caption text-muted">
                      {practiceMeta(skill, t.questions)}
                      {band === undefined && ' · chưa làm'}
                    </span>
                  </RowLink>
                )
              })}
              {!shown.length && <p className="p-4 text-body text-muted">Không có đề nào khớp “{q}”.</p>}
            </ListCard>
            {shown.length > 60 && (
              <p className="mt-1 px-1 text-caption text-faint">Hiện 60/{shown.length} đề – gõ để tìm thêm.</p>
            )}
          </>
        )}
      </div>
    </div>
  )
}

// Lịch sử gần đây
function History({ o, target }: { o: Overview; target: number | null }) {
  if (!o.attempts.length)
    return (
      <Card className="mt-2 text-center text-body text-muted">
        Chưa có bài nào. Chọn một đề thi thử hoặc luyện một phần ở trên – kết quả và band sẽ hiện ở đây.
      </Card>
    )
  return (
    <div>
      <SectionTitle
        action={
          <Link to="/ielts/history" className="tap-target text-caption font-medium text-accent">
            Xem tất cả
          </Link>
        }
      >
        Lịch sử
      </SectionTitle>
      {o.results.slice(0, 3).map((r) => (
        <Card key={r.mockId} className="mb-2 space-y-2 text-body">
          <div className="flex items-center justify-between">
            <span className="font-medium">
              Đề {r.n ?? '?'} · {new Date(r.finishedAt).toLocaleDateString('vi-VN')}
            </span>
            <Chip tone={bandTone(r.overall, target)}>Tổng {fmtBand(r.overall)}</Chip>
          </div>
          <div className="flex flex-wrap gap-1">
            {SKILLS.map((s) => (
              <Chip key={s}>
                {SKILL_META[s].vi} {fmtBand(r.bands[s])}
              </Chip>
            ))}
          </div>
        </Card>
      ))}
      <AttemptList attempts={o.attempts.slice(0, 5)} target={target} />
    </div>
  )
}

// Danh sách các lần làm
export function AttemptList({ attempts, target }: { attempts: Overview['attempts']; target: number | null }) {
  return (
    <ListCard>
      {attempts.map((a) => {
        const M = SKILL_META[a.skill]
        return (
          <RowLink
            key={a.key}
            to={`/ielts/result/${encodeURIComponent(a.key)}`}
            right={<Chip tone={bandTone(a.band, target)}>{fmtBand(a.band)}</Chip>}
          >
            <div className="flex items-center gap-2">
              <M.icon className="size-4 shrink-0 text-muted" />
              <span className="truncate text-body">{a.title}</span>
            </div>
            <div className="text-caption text-faint">
              {new Date(a.createdAt).toLocaleDateString('vi-VN')}
              {a.raw !== null && ` · ${a.raw}/${a.outOf} câu đúng`}
              {a.mockId && ' · thi thử'}
            </div>
          </RowLink>
        )
      })}
    </ListCard>
  )
}

// Tóm tắt cách tính band bằng lời của ứng dụng (không phải mô tả chính thức)
function BandGuide({ open, onClose }: { open: boolean; onClose: () => void }) {
  const rows = [
    ['5', 'Hiểu ý chính nhưng hay sai; câu đơn là chủ yếu; ý còn ít và lặp.'],
    ['6', 'Làm đủ yêu cầu, có câu phức nhưng còn lỗi; ý có triển khai nhưng chưa sâu.'],
    ['6.5', 'Giữa 6 và 7: ổn định ở mức 6, có nhiều điểm đạt mức 7.'],
    ['7', 'Trôi chảy, ý rõ và được phát triển; nhiều câu không lỗi; dùng được từ ít phổ biến.'],
    ['8+', 'Gần như không lỗi, linh hoạt và tự nhiên ở mọi chủ đề.'],
  ]
  return (
    <Sheet open={open} onClose={onClose} title="Cách tính band">
      <div className="space-y-3 text-body">
        <p>
          Nghe và Đọc: 40 câu, mỗi câu 1 điểm, quy đổi số câu đúng sang band theo bảng (vd. Nghe 30/40 ≈ 7.0; Đọc Học
          thuật 27/40 ≈ 6.5). Viết: Task 2 nặng gấp đôi Task 1. Nói và Viết chấm theo 4 tiêu chí ngang nhau.
        </p>
        <p>Band tổng là trung bình 4 kỹ năng, làm tròn đến 0.5 gần nhất (x.25 lên x.5, x.75 lên số nguyên kế tiếp).</p>
        <dl className="space-y-1.5">
          {rows.map(([b, d]) => (
            <div key={b} className="flex gap-3 border-t border-line pt-1.5">
              <dt className="w-10 shrink-0 font-semibold">{b}</dt>
              <dd className="text-muted">{d}</dd>
            </div>
          ))}
        </dl>
        <p className="text-caption text-faint">
          Đây là tóm tắt của B&T English, không phải bảng mô tả band chính thức. Band của Viết/Nói do AI ước lượng.
        </p>
      </div>
    </Sheet>
  )
}

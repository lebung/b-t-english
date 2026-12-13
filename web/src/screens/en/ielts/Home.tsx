// Trang chủ IELTS: band mục tiêu và ước tính, Academic/General, đề thi thử đầy đủ, luyện từng phần, lịch sử
import { Award, HelpCircle, Play, Search, Shuffle, Target } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { usePageTitle } from '../../../components/Page'
import {
  Button,
  Card,
  Chip,
  ListCard,
  Notice,
  RowLink,
  SectionTitle,
  Segmented,
  Sheet,
  Stat,
  cx,
} from '../../../components/ui'
import {
  attemptsOf,
  bandTone,
  firstLine,
  fmtBand,
  IELTS_CREDIT,
  mockCards,
  overviewOf,
  SKILLS,
  task1Of,
  task2Of,
  type IeltsFormat,
  type IeltsPack,
  type IeltsSkill,
  type Overview,
} from '../../../lib/en-produce/ielts'
import { loadFormat, saveFormat } from '../../../lib/en-produce/ielts-local'
import { targetIelts } from '../../../lib/en-produce/learner'
import { useApp } from '../../../store'
import { PackGate, SKILL_META, usePack } from './shared'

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
  return (
    <div className="space-y-3">
      {o.attempts.length === 0 ? (
        // Lần đầu: một câu giải thích thay cho 7 ô "–" (PLAN 3.7)
        <Card className="space-y-2" data-testid="ielts-first-run">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="text-body-lg font-semibold">Chưa có band nào</h2>
            <span className="text-caption text-muted">Mục tiêu {fmtBand(target)}</span>
          </div>
          <p className="text-sm text-muted">
            Bắt đầu bằng một phần Nghe hoặc Đọc ở dưới: chấm ngay trên máy và cho band đầu tiên. Làm đủ 4 kỹ năng để có
            band tổng ước tính.
          </p>
          <button
            type="button"
            onClick={() => setGuide(true)}
            className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-accent"
          >
            <HelpCircle className="size-4" /> Cách tính band
          </button>
        </Card>
      ) : (
        <>
          <div className="grid grid-cols-3 gap-2">
            <Stat label="Mục tiêu" value={fmtBand(target)} hint={<Target className="inline size-3" />} />
            <Stat
              label="Band ước tính"
              value={
                <span className={cx(o.estimate !== null && target !== null && o.estimate >= target && 'text-success')}>
                  {fmtBand(o.estimate)}
                </span>
              }
              hint={<Award className="inline size-3" />}
            />
            <button
              onClick={() => setGuide(true)}
              className="flex flex-col items-center justify-center rounded-card bg-surface-2 px-2 text-caption text-muted active:bg-surface-3"
            >
              <HelpCircle className="mb-1 size-5" />
              Cách tính band
            </button>
            {SKILLS.map((s) => (
              <Stat key={s} label={SKILL_META[s].vi} value={fmtBand(o.latest[s])} />
            ))}
          </div>
          {o.estimate === null && (
            <p className="px-1 text-caption text-muted">Làm đủ 4 kỹ năng để có band tổng ước tính.</p>
          )}
        </>
      )}
      <Segmented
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
      <Notice>
        Nghe và Đọc chấm ngay trên máy. Viết và Nói do AI của máy chủ chấm band (cần mạng, tốn lượt AI trong ngày).
      </Notice>
      <PackGate state={state}>
        {(pack) => (
          <>
            <Mocks pack={pack} format={format} o={o} target={target} />
            <Practice pack={pack} format={format} o={o} />
          </>
        )}
      </PackGate>
      <History o={o} target={target} />
      <p className="px-1 pt-4 text-caption text-faint">{IELTS_CREDIT}</p>
      <BandGuide open={guide} onClose={() => setGuide(false)} />
    </div>
  )
}

// Danh sách đề thi thử
function Mocks({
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
  const cards = useMemo(() => mockCards(pack, format, o.results), [pack, format, o.results])
  return (
    <div>
      <SectionTitle>Đề thi thử đầy đủ · {format === 'academic' ? 'Học thuật' : 'Tổng quát'}</SectionTitle>
      <ListCard>
        {cards.map((m) => (
          <RowLink
            key={m.n}
            to={`/ielts/mock/${m.n}`}
            right={
              m.lastOverall !== null && <Chip tone={bandTone(m.lastOverall, target)}>{fmtBand(m.lastOverall)}</Chip>
            }
          >
            <div className="font-medium">Đề số {m.n}</div>
            <div className="truncate text-caption text-muted">4 kỹ năng · khoảng 2 giờ 45 phút · {m.reading}</div>
          </RowLink>
        ))}
      </ListCard>
    </div>
  )
}

const pick = <T,>(a: T[]): T => a[Math.floor(Math.random() * a.length)]!

// Luyện từng phần
function Practice({ pack, format, o }: { pack: IeltsPack; format: IeltsFormat; o: Overview }) {
  const navigate = useNavigate()
  // Trang kết quả gợi ý luyện một kỹ năng ("Chọn đề Nghe"): mở sẵn kỹ năng đó và cuộn tới khối này
  const wanted = (useLocation().state as { skill?: IeltsSkill } | null)?.skill
  const [skill, setSkill] = useState<IeltsSkill>(wanted && SKILLS.includes(wanted) ? wanted : 'reading')
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (wanted) requestAnimationFrame(() => box.current?.scrollIntoView({ block: 'start' }))
  }, [wanted])
  const [q, setQ] = useState('')
  const [t1, setT1] = useState('')
  const [t2, setT2] = useState('')
  const task1s = useMemo(() => task1Of(pack, format), [pack, format])
  const task2s = useMemo(() => task2Of(pack), [pack])
  const done = new Set(o.attempts.map((a) => `${a.skill}:${a.testId}`))
  const list =
    skill === 'listening'
      ? pack.listening.map((t) => ({ id: t.id, title: t.title }))
      : skill === 'reading'
        ? pack.reading.filter((r) => r.format === format).map((t) => ({ id: t.id, title: t.title }))
        : skill === 'speaking'
          ? pack.speaking.map((t) => ({ id: t.id, title: t.title }))
          : []
  const needle = q.trim().toLowerCase()
  const shown = needle ? list.filter((t) => t.title.toLowerCase().includes(needle)) : list
  const selectCls = 'h-11 w-full rounded-control border border-line bg-surface-2 px-2 text-base text-text'
  return (
    <div ref={box} className="scroll-mt-3" data-testid="ielts-practice">
      <SectionTitle>Luyện từng phần</SectionTitle>
      <Segmented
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
            <label className="block text-sm">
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
            <label className="block text-sm">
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
              variant="primary"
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
              {shown.slice(0, 60).map((t) => (
                <RowLink
                  key={t.id}
                  to={`/ielts/test/${skill}/${t.id}`}
                  right={done.has(`${skill}:${t.id}`) && <Chip tone="success">đã làm</Chip>}
                >
                  <span className="line-clamp-2 text-sm">{t.title}</span>
                </RowLink>
              ))}
              {!shown.length && <p className="p-4 text-sm text-muted">Không có đề nào khớp “{q}”.</p>}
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
      <Card className="mt-2 text-center text-sm text-muted">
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
        <Card key={r.mockId} className="mb-2 space-y-2 text-sm">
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
              <span className="truncate text-sm">{a.title}</span>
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
      <div className="space-y-3 text-sm">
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

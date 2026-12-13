// Bản đồ khóa Java: cấp độ/XP, xếp lớp, các bài khái niệm theo tầng, bài luyện thêm, lối sang luyện thi chứng chỉ
import {
  Award,
  CheckCircle2,
  ChevronDown,
  Compass,
  Dumbbell,
  ExternalLink,
  HelpCircle,
  Laptop,
  Lock,
  Play,
  Search,
  Sparkles,
} from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import type { ExerciseCard, PracticeCard } from '@modules/code/shared/track'
import type { NextStepPlan } from '@shared/nextStep'
import { NextStepCard, StatStrip } from '../../../components/NextStep'
import {
  Button,
  Card,
  Chip,
  ListCard,
  ProgressBar,
  RowLink,
  SectionTitle,
  Segmented,
  Sheet,
  cx,
} from '../../../components/ui'
import { floorsOf, placementRows } from '../../../lib/course/state'
import { useApp } from '../../../store'
import { DifficultyMeter, useCourse } from './parts'

const TONE: Record<ExerciseCard['status'], string> = {
  done: 'border-success/50 bg-success/5',
  known: 'border-accent/30 bg-accent/5',
  open: 'border-accent/60 bg-surface',
  // Bài chưa mở: tên vẫn đọc rõ, chỉ chip và thanh tiến độ nhạt đi (PLAN UX 5.4)
  locked: 'border-line bg-surface',
}

/** Tên tiếng Anh trùng tên hiển thị (bài chưa dịch tên): không in lần thứ hai. */
const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()

// Một ô bài trên bản đồ (bài khóa vẫn mở để đọc trước)
function Node({ e }: { e: ExerciseCard }) {
  return (
    <Link
      to={`/code/course/ex/${e.slug}`}
      className={cx('flex flex-col gap-2 rounded-card border p-3.5 active:bg-surface-2', TONE[e.status])}
      data-testid={`course-node-${e.slug}`}
    >
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <div className="font-semibold leading-snug">{e.name}</div>
          {!sameName(e.name, e.nameEn) && <div className="truncate text-caption text-muted">{e.nameEn}</div>}
        </div>
        {e.status === 'done' ? (
          <CheckCircle2 className="size-5 shrink-0 text-success" aria-label="Đã xong" />
        ) : e.status === 'known' ? (
          <Sparkles className="size-5 shrink-0 text-accent" aria-label="Đã biết" />
        ) : e.status === 'locked' ? (
          <Lock className="size-4 shrink-0 text-faint" aria-label="Chưa mở" />
        ) : (
          <Play className="size-4 shrink-0 text-accent" aria-label="Đang mở" />
        )}
      </div>
      <div className={cx('flex flex-wrap gap-1', e.status === 'locked' && 'opacity-60')}>
        {e.concepts.map((c) => (
          <Chip key={c.slug}>{c.name}</Chip>
        ))}
      </div>
      <div
        className={cx('mt-auto flex items-center gap-2 text-caption text-muted', e.status === 'locked' && 'opacity-60')}
      >
        <ProgressBar value={e.bestTasks / Math.max(1, e.tasks)} tone="success" className="flex-1" />
        {e.bestTasks}/{e.tasks}
        {e.status === 'known' && <span className="text-accent">đã biết</span>}
      </div>
    </Link>
  )
}

type Band = 'all' | 'easy' | 'medium' | 'hard'
type Show = 'open' | 'done' | 'all'
const BANDS: Record<Band, (d: number) => boolean> = {
  all: () => true,
  easy: (d) => d <= 3,
  medium: (d) => d >= 4 && d <= 6,
  hard: (d) => d >= 7,
}
const PAGE = 20

// Bài luyện thêm (Exercism practice): tìm, lọc độ khó và trạng thái
function PracticeList({ items }: { items: PracticeCard[] }) {
  const [band, setBand] = useState<Band>('all')
  const [show, setShow] = useState<Show>('open')
  const [q, setQ] = useState('')
  const [limit, setLimit] = useState(PAGE)
  const needle = q.trim().toLowerCase()
  const inBand = items.filter(
    (p) =>
      BANDS[band](p.difficulty) &&
      (!needle ||
        p.name.toLowerCase().includes(needle) ||
        p.nameEn.toLowerCase().includes(needle) ||
        p.concepts.some((c) => c.name.toLowerCase().includes(needle))),
  )
  const list = inBand.filter((p) =>
    show === 'all' ? true : show === 'done' ? p.status === 'done' : p.status === 'open',
  )
  const count = (s: Show) => inBand.filter((p) => (s === 'all' ? true : p.status === s)).length
  const done = items.filter((p) => p.status === 'done').length
  return (
    <section className="pt-3">
      <SectionTitle
        action={
          <span className="text-caption text-muted">
            {done}/{items.length} đã làm
          </span>
        }
      >
        <span className="inline-flex items-center gap-1.5">
          <Dumbbell className="size-4" /> Bài luyện thêm
        </span>
      </SectionTitle>
      <p className="mb-2 px-1 text-body text-muted">
        Bài toán thật từ Exercism Java. Mỗi bài mở khi bạn đã nắm các khái niệm nó cần.
      </p>
      <div className="space-y-2">
        <label className="flex h-11 items-center gap-2 rounded-control border border-line bg-surface-2 px-3">
          <Search className="size-4 shrink-0 text-faint" />
          <input
            value={q}
            onChange={(e) => {
              setQ(e.target.value)
              setLimit(PAGE)
            }}
            placeholder="Tìm bài hoặc khái niệm"
            className="min-w-0 flex-1 bg-transparent text-body-lg outline-none placeholder:text-faint"
            aria-label="Tìm bài luyện"
          />
        </label>
        <div className="flex gap-1.5 overflow-x-auto pb-1">
          {(
            [
              ['all', 'Mọi độ khó'],
              ['easy', 'Dễ 1–3'],
              ['medium', 'Vừa 4–6'],
              ['hard', 'Khó 7–10'],
            ] as [Band, string][]
          ).map(([v, label]) => (
            <button
              key={v}
              onClick={() => {
                setBand(v)
                setLimit(PAGE)
              }}
              aria-pressed={band === v}
              className={cx(
                'min-h-11 shrink-0 rounded-full border px-3 text-body',
                band === v ? 'border-accent bg-accent/15 font-semibold text-accent' : 'border-line text-muted',
              )}
            >
              {label}
            </button>
          ))}
        </div>
        <Segmented
          value={show}
          onChange={(v) => {
            setShow(v)
            setLimit(PAGE)
          }}
          options={[
            { value: 'open', label: `Đang mở ${count('open')}` },
            { value: 'done', label: `Đã làm ${count('done')}` },
            { value: 'all', label: `Tất cả ${count('all')}` },
          ]}
        />
      </div>
      {list.length === 0 ? (
        <p className="mt-2 rounded-card border border-dashed border-line p-5 text-center text-body text-muted">
          {needle
            ? 'Không có bài nào khớp. Thử từ khác hoặc chọn "Tất cả".'
            : show === 'open'
              ? 'Chưa có bài nào mở ở mức này – học thêm các bài trên bản đồ (hoặc làm bài xếp lớp) để mở khóa.'
              : 'Chưa có bài nào.'}
        </p>
      ) : (
        <div className="mt-2 space-y-2">
          {list.slice(0, limit).map((p) => (
            <Link
              key={p.slug}
              to={`/code/course/ex/${p.slug}`}
              className={cx(
                'flex flex-col gap-1.5 rounded-card border p-3 active:bg-surface-2',
                p.status === 'done' ? 'border-success/50 bg-success/5' : 'border-line bg-surface',
              )}
            >
              <div className="flex items-start gap-2">
                <div className="min-w-0 flex-1">
                  <div className="font-semibold leading-snug">{p.name}</div>
                  {!sameName(p.name, p.nameEn) && <div className="truncate text-caption text-muted">{p.nameEn}</div>}
                </div>
                {p.status === 'done' ? (
                  <CheckCircle2 className="size-4 shrink-0 text-success" />
                ) : p.status === 'locked' ? (
                  <Lock className="size-4 shrink-0 text-faint" />
                ) : (
                  <Play className="size-4 shrink-0 text-accent" />
                )}
              </div>
              <p className="line-clamp-2 text-caption text-muted">{p.blurb}</p>
              <div className={cx('flex flex-wrap items-center gap-1', p.status === 'locked' && 'opacity-60')}>
                <DifficultyMeter value={p.difficulty} className="mr-1" />
                {p.concepts.slice(0, 3).map((c) => (
                  <Chip key={c.slug}>{c.name}</Chip>
                ))}
              </div>
            </Link>
          ))}
          {list.length > limit && (
            <Button variant="ghost" className="w-full" onClick={() => setLimit((n) => n + PAGE)}>
              Xem thêm ({list.length - limit})
            </Button>
          )}
        </div>
      )}
    </section>
  )
}

// Các tầng của bản đồ: tầng có bài đang mở hoặc đã xong hiện đủ; các tầng liền nhau toàn bài chưa mở gập thành
// một hàng "Tầng 3–7 · 12 bài chưa mở" (bấm để mở xem trước)
type FloorGroup =
  { kind: 'floor'; depth: number; list: ExerciseCard[] } | { kind: 'locked'; floors: [number, ExerciseCard[]][] }

function groupFloors(floors: [number, ExerciseCard[]][]): FloorGroup[] {
  const out: FloorGroup[] = []
  for (const [depth, list] of floors) {
    const locked = list.every((e) => e.status === 'locked')
    const prev = out[out.length - 1]
    if (locked && prev?.kind === 'locked') prev.floors.push([depth, list])
    else out.push(locked ? { kind: 'locked', floors: [[depth, list]] } : { kind: 'floor', depth, list })
  }
  return out
}

function Floor({ depth, list }: { depth: number; list: ExerciseCard[] }) {
  const finished = list.filter((e) => e.status === 'done' || e.status === 'known').length
  return (
    <section className="pt-3" data-testid={`course-floor-${depth + 1}`}>
      <SectionTitle
        action={
          <span className="text-caption text-muted">
            {finished}/{list.length} bài
          </span>
        }
      >
        Tầng {depth + 1}
      </SectionTitle>
      <div className="space-y-2">
        {list.map((e) => (
          <Node key={e.slug} e={e} />
        ))}
      </div>
    </section>
  )
}

function LockedFloors({ floors }: { floors: [number, ExerciseCard[]][] }) {
  const [open, setOpen] = useState(false)
  const first = floors[0]![0] + 1
  const last = floors[floors.length - 1]![0] + 1
  const count = floors.reduce((n, [, l]) => n + l.length, 0)
  if (open) return floors.map(([depth, list]) => <Floor key={depth} depth={depth} list={list} />)
  return (
    <button
      type="button"
      onClick={() => setOpen(true)}
      aria-expanded={false}
      className="mt-3 flex min-h-12 w-full items-center gap-3 rounded-card border border-dashed border-line px-4 py-2 text-left active:bg-surface-2"
      data-testid="course-locked-floors"
    >
      <Lock className="size-4 shrink-0 text-muted" />
      <span className="min-w-0 flex-1">
        <span className="block text-body font-semibold">
          {first === last ? `Tầng ${first}` : `Tầng ${first}–${last}`} · {count} bài chưa mở
        </span>
        <span className="block text-caption text-muted">Mở dần khi bạn học xong các bài ở trên. Bấm để xem trước.</span>
      </span>
      <ChevronDown className="size-4 shrink-0 text-muted" />
    </button>
  )
}

type CourseKind = 'placement' | 'new' | 'course'

export default function CourseMap() {
  const navigate = useNavigate()
  const commit = useApp((s) => s.commit)
  const { state, overview } = useCourse()
  const [help, setHelp] = useState(false)
  const p = overview.progress
  const next = overview.next
  // Một việc tiếp theo (p-code-16): chưa xếp lớp thì một quyết định – xếp lớp hay "Tôi mới bắt đầu" (lưu xếp lớp
  // rỗng như máy tính); đã chọn thì bài tiếp theo của khóa
  const plan: NextStepPlan<CourseKind> | null = !overview.placementDone
    ? {
        kind: 'placement',
        title: 'Bạn đã biết chút Java?',
        detail: 'Bài xếp lớp đánh dấu phần đã biết để không phải học lại · khoảng 5 phút',
        action: 'Làm bài xếp lớp',
        links: [{ kind: 'new', label: 'Tôi mới bắt đầu, học từ bài 1' }],
      }
    : next
      ? {
          kind: 'course',
          title: next.name,
          detail: p.done ? 'Bài tiếp theo trên lộ trình' : 'Bài đầu tiên của lộ trình',
          action: p.done ? 'Học tiếp' : 'Bắt đầu',
          links: [],
        }
      : null
  const onAction = (kind: CourseKind) => {
    if (kind === 'placement') navigate('/code/course/placement')
    else if (kind === 'new') commit(placementRows([], state, new Date()).rows)
    else if (next) navigate(`/code/course/ex/${next.slug}`)
  }

  return (
    <div className="space-y-3">
      {plan && (
        <NextStepCard
          plan={plan}
          onAction={onAction}
          icon={plan.kind === 'placement' ? <Compass className="size-5" /> : <Play className="size-5" />}
          testId="course-next"
        />
      )}

      <Card>
        <div className="flex items-center gap-3">
          <div className="flex size-12 shrink-0 items-center justify-center rounded-card bg-accent/15 font-display text-subtitle font-bold text-accent">
            {p.level}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1 text-body text-muted">
              Cấp độ lập trình
              <button
                onClick={() => setHelp(true)}
                aria-label="Cách tính cấp độ"
                className="-my-3 inline-flex size-11 items-center justify-center rounded-control text-muted active:bg-surface-2"
              >
                <HelpCircle className="size-4" />
              </button>
            </div>
            <ProgressBar value={p.xpIntoLevel / Math.max(1, p.xpForNextLevel)} />
            <div className="mt-1 text-caption text-muted">
              {p.xpIntoLevel}/{p.xpForNextLevel} XP · tổng {p.xp} XP
            </div>
          </div>
        </div>
        <StatStrip
          className="mt-3"
          items={[
            { label: 'đã làm', value: p.done },
            { label: 'đã biết sẵn', value: p.known },
            { label: 'khái niệm', value: `${p.mastered}/${p.concepts}` },
          ]}
        />
        {p.done + p.known === p.total && (
          <p className="mt-2 text-center text-body font-semibold text-success">Đã hoàn thành cả lộ trình!</p>
        )}
      </Card>

      <Card tone="subtle" className="flex items-start gap-3">
        <Laptop className="mt-0.5 size-5 shrink-0 text-muted" />
        <p className="text-caption text-muted">
          Trên điện thoại: đọc bài, xem nhiệm vụ và gợi ý, luyện xếp dòng và tìm lỗi, viết nháp, hỏi gia sư AI. Chạy
          test JUnit để hoàn thành bài và nhận XP làm trên ứng dụng máy tính – tiến độ đồng bộ về đây.
        </p>
      </Card>

      {groupFloors(floorsOf(overview.exercises)).map((g) =>
        g.kind === 'floor' ? (
          <Floor key={g.depth} depth={g.depth} list={g.list} />
        ) : (
          <LockedFloors key={`locked-${g.floors[0]![0]}`} floors={g.floors} />
        ),
      )}

      <PracticeList items={overview.practice} />

      {/* Lối sang Luyện thi OCP: một hàng liên kết (không phải thẻ mời thứ hai) */}
      <ListCard>
        <RowLink to="/code/learn">
          <span className="flex items-center gap-3">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-control bg-accent/15 text-accent">
              <Award className="size-4" />
            </span>
            <span className="min-w-0">
              <span className="block text-body font-semibold">Luyện thi OCP</span>
              <span className="block text-caption text-muted">
                Oracle 1Z0-830 · bài học 11 chủ đề, câu hỏi đã kiểm chứng, thi thử có tính giờ
              </span>
            </span>
          </span>
        </RowLink>
      </ListCard>

      <Card className="text-caption text-muted">
        <Chip className="mr-1.5">{overview.source.license}</Chip>
        Nội dung khóa học: {overview.source.name} – {overview.source.copyright}. Bản dịch tiếng Việt do ứng dụng soạn.{' '}
        <a
          href={overview.source.repo}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1 text-accent"
        >
          github.com/exercism/java <ExternalLink className="size-3" />
        </a>
      </Card>

      <Sheet open={help} onClose={() => setHelp(false)} title="Cấp độ lập trình">
        <div className="space-y-2 text-body text-muted">
          <p>XP lập trình tính chung cho khóa Java và luyện thi chứng chỉ, ở mọi máy.</p>
          <p>
            Hoàn thành một bài khái niệm (mọi test đạt trên máy tính): 15 XP mỗi nhiệm vụ + 25 XP thưởng. Bài luyện
            thêm: 10 + 5 × độ khó.
          </p>
          <p>
            <b>Đã biết sẵn</b>: bài mà bài xếp lớp cho thấy bạn đã nắm mọi khái niệm – có thể bỏ qua. <b>Khái niệm</b>:
            các chủ đề Java bạn đã nắm (qua bài đã xong hoặc xếp lớp).
          </p>
        </div>
      </Sheet>
    </div>
  )
}

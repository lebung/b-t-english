// Bản đồ khoá Java: cấp độ/XP, xếp lớp, các bài khái niệm theo tầng, bài luyện thêm, lối sang luyện thi chứng chỉ
import {
  Award,
  CheckCircle2,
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
import { Button, Card, Chip, ProgressBar, SectionTitle, Segmented, Sheet, cx } from '../../../components/ui'
import { floorsOf, placementRows } from '../../../lib/course/state'
import { useApp } from '../../../store'
import { DifficultyMeter, useCourse } from './parts'

const TONE: Record<ExerciseCard['status'], string> = {
  done: 'border-success/50 bg-success/5',
  known: 'border-accent/30 bg-accent/5',
  open: 'border-accent/60 bg-surface',
  locked: 'border-line bg-surface opacity-70',
}

// Một ô bài trên bản đồ (bài khoá vẫn mở để đọc trước)
function Node({ e }: { e: ExerciseCard }) {
  return (
    <Link
      to={`/code/course/ex/${e.slug}`}
      className={cx('flex flex-col gap-2 rounded-card border p-3.5 active:bg-surface-2', TONE[e.status])}
    >
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <div className="font-semibold leading-snug">{e.name}</div>
          <div className="truncate text-caption text-muted">{e.nameEn}</div>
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
      <div className="flex flex-wrap gap-1">
        {e.concepts.map((c) => (
          <Chip key={c.slug}>{c.name}</Chip>
        ))}
      </div>
      <div className="flex items-center gap-2 text-caption text-faint">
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
    <section>
      <SectionTitle
        action={
          <span className="text-caption text-faint">
            {done}/{items.length} đã làm
          </span>
        }
      >
        <span className="inline-flex items-center gap-1.5">
          <Dumbbell className="size-4" /> Bài luyện thêm
        </span>
      </SectionTitle>
      <p className="mb-2 px-1 text-sm text-muted">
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
            className="min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-faint"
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
                'h-9 shrink-0 rounded-full border px-3 text-sm',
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
        <p className="mt-2 rounded-card border border-dashed border-line p-5 text-center text-sm text-muted">
          {needle
            ? 'Không có bài nào khớp. Thử từ khác hoặc chọn "Tất cả".'
            : show === 'open'
              ? 'Chưa có bài nào mở ở mức này – học thêm các bài trên bản đồ (hoặc làm bài xếp lớp) để mở khoá.'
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
                p.status === 'done'
                  ? 'border-success/50 bg-success/5'
                  : p.status === 'locked'
                    ? 'border-line bg-surface opacity-70'
                    : 'border-line bg-surface',
              )}
            >
              <div className="flex items-start gap-2">
                <div className="min-w-0 flex-1">
                  <div className="font-semibold leading-snug">{p.name}</div>
                  {p.name !== p.nameEn && <div className="truncate text-caption text-muted">{p.nameEn}</div>}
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
              <div className="flex flex-wrap items-center gap-1">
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

export default function CourseMap() {
  const navigate = useNavigate()
  const commit = useApp((s) => s.commit)
  const { state, overview } = useCourse()
  const [help, setHelp] = useState(false)
  const p = overview.progress
  // "Tôi mới bắt đầu": lưu xếp lớp rỗng như desktop
  const imNew = () => commit(placementRows([], state, new Date()).rows)

  return (
    <div className="space-y-3">
      {!overview.placementDone && (
        <Card className="border-accent/40 bg-accent/5">
          <div className="flex items-start gap-3">
            <Compass className="mt-0.5 size-7 shrink-0 text-accent" />
            <div className="min-w-0 flex-1">
              <div className="font-semibold">Bạn đã biết chút Java?</div>
              <p className="text-sm text-muted">
                Làm bài xếp lớp ngắn (khoảng 5 phút) để đánh dấu phần đã biết – không phải học lại.
              </p>
            </div>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <Button variant="ghost" onClick={imNew}>
              Tôi mới bắt đầu
            </Button>
            <Button variant="primary" onClick={() => navigate('/code/course/placement')}>
              Làm bài xếp lớp
            </Button>
          </div>
        </Card>
      )}

      {overview.next && (
        <button
          onClick={() => navigate(`/code/course/ex/${overview.next?.slug}`)}
          className="flex w-full items-center gap-3 rounded-card border border-accent/40 bg-accent/10 p-4 text-left active:bg-accent/15"
        >
          <Play className="size-6 shrink-0 text-accent" />
          <div className="min-w-0 flex-1">
            <div className="text-caption font-semibold text-accent">{p.done ? 'Học tiếp' : 'Bắt đầu'}</div>
            <div className="truncate text-sm font-semibold">{overview.next.name}</div>
          </div>
        </button>
      )}

      <Card>
        <div className="flex items-center gap-3">
          <div className="flex size-12 shrink-0 items-center justify-center rounded-card bg-accent/15 font-display text-subtitle font-bold text-accent">
            {p.level}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1 text-sm text-muted">
              Cấp độ lập trình
              <button
                onClick={() => setHelp(true)}
                aria-label="Cách tính cấp độ"
                className="-my-2 inline-flex size-9 items-center justify-center rounded-control text-faint active:bg-surface-2"
              >
                <HelpCircle className="size-4" />
              </button>
            </div>
            <ProgressBar value={p.xpIntoLevel / Math.max(1, p.xpForNextLevel)} />
            <div className="mt-1 text-caption text-faint">
              {p.xpIntoLevel}/{p.xpForNextLevel} XP · tổng {p.xp} XP
            </div>
          </div>
        </div>
        <div className="mt-3 grid grid-cols-3 gap-2 text-center">
          <div className="rounded-card bg-surface-2 py-2">
            <div className="font-display text-subtitle font-semibold">{p.done}</div>
            <div className="text-caption text-muted">đã làm</div>
          </div>
          <div className="rounded-card bg-surface-2 py-2">
            <div className="font-display text-subtitle font-semibold">{p.known}</div>
            <div className="text-caption text-muted">đã biết sẵn</div>
          </div>
          <div className="rounded-card bg-surface-2 py-2">
            <div className="font-display text-subtitle font-semibold">
              {p.mastered}/{p.concepts}
            </div>
            <div className="text-caption text-muted">khái niệm</div>
          </div>
        </div>
        {p.done + p.known === p.total && (
          <p className="mt-2 text-center text-sm font-semibold text-success">Đã hoàn thành cả lộ trình!</p>
        )}
      </Card>

      <Card className="flex items-start gap-3 bg-surface-2 shadow-none">
        <Laptop className="mt-0.5 size-5 shrink-0 text-faint" />
        <p className="text-caption text-muted">
          Trên điện thoại: đọc bài, xem nhiệm vụ và gợi ý, luyện xếp dòng và tìm lỗi, viết nháp, hỏi gia sư AI. Chạy
          test JUnit để hoàn thành bài và nhận XP làm trên ứng dụng máy tính – tiến độ đồng bộ về đây.
        </p>
      </Card>

      {floorsOf(overview.exercises).map(([depth, list]) => (
        <section key={depth}>
          <div className="mb-2 mt-4 flex items-center gap-2 px-1 text-caption font-semibold uppercase tracking-wide text-faint">
            <span className="flex size-6 items-center justify-center rounded-full bg-surface-3 text-text">
              {depth + 1}
            </span>
            Tầng {depth + 1}
          </div>
          <div className="space-y-2">
            {list.map((e) => (
              <Node key={e.slug} e={e} />
            ))}
          </div>
        </section>
      ))}

      <PracticeList items={overview.practice} />

      <Card className="border-warning/40 bg-warning/5">
        <div className="flex items-start gap-3">
          <Award className="mt-0.5 size-7 shrink-0 text-warning" />
          <div className="min-w-0 flex-1">
            <div className="font-semibold">Muốn lấy chứng chỉ Java?</div>
            <p className="text-sm text-muted">
              Luyện thi Oracle 1Z0-830 (Java SE 21 Developer Professional): bài học cho 11 chủ đề, câu hỏi đã kiểm chứng
              và thi thử có tính giờ.
            </p>
          </div>
        </div>
        <Button
          variant="primary"
          className="mt-3 w-full"
          icon={<Award className="size-4" />}
          onClick={() => navigate('/code/learn')}
        >
          Luyện thi OCP
        </Button>
      </Card>

      <Card className="text-caption text-muted">
        <Chip className="mr-1.5">{overview.source.license}</Chip>
        Nội dung khoá học: {overview.source.name} – {overview.source.copyright}. Bản dịch tiếng Việt: B&T English.{' '}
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
        <div className="space-y-2 text-sm text-muted">
          <p>XP lập trình tính chung cho khoá Java và luyện thi chứng chỉ, ở mọi máy.</p>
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

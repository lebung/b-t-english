// Bài luyện (track practice của Exercism) dưới bản đồ khái niệm, từ dễ đến khó
import { CheckCircle2, Dumbbell, Lock, Play } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Button, SegmentedControl, cx } from '@/components/ui'
import { useL } from '@/i18n'
import type { PracticeCard } from '../../shared/track'

type Band = 'all' | 'easy' | 'medium' | 'hard'
type Show = 'open' | 'all' | 'done'

const BANDS: Record<Band, (d: number) => boolean> = {
  all: () => true,
  easy: (d) => d <= 3,
  medium: (d) => d >= 4 && d <= 6,
  hard: (d) => d >= 7,
}
const PAGE = 24

// Thang độ khó 1–10
export function DifficultyMeter({ value, className }: { value: number; className?: string }) {
  const L = useL()
  const tone = value <= 3 ? 'bg-success' : value <= 6 ? 'bg-warning' : 'bg-danger'
  return (
    <span
      className={cx('inline-flex items-center gap-1.5 text-caption text-muted', className)}
      title={L(`Difficulty ${value}/10`, `Độ khó ${value}/10`)}
      data-testid="code-difficulty"
    >
      <span className="flex gap-px">
        {Array.from({ length: 10 }, (_, i) => (
          <span key={i} className={cx('h-2 w-1 rounded-control', i < value ? tone : 'bg-surface-3')} />
        ))}
      </span>
      {value}/10
    </span>
  )
}

// Danh sách bài luyện lọc theo độ khó
export function PracticeSection({ items }: { items: PracticeCard[] }) {
  const L = useL()
  const navigate = useNavigate()
  const [band, setBand] = useState<Band>('all')
  const [show, setShow] = useState<Show>('open')
  const [limit, setLimit] = useState(PAGE)

  const inBand = items.filter((p) => BANDS[band](p.difficulty))
  const list = inBand.filter((p) =>
    show === 'all' ? true : show === 'done' ? p.status === 'done' : p.status === 'open',
  )
  const done = items.filter((p) => p.status === 'done').length

  return (
    <section data-testid="code-practice">
      <div className="mb-3 flex flex-wrap items-end gap-3">
        <div className="min-w-0 flex-1">
          <h2 className="flex items-center gap-2 font-display text-body-lg font-semibold">
            <Dumbbell className="size-5 text-accent" />
            {L('Practice exercises', 'Bài luyện thêm')}
            <span className="text-body font-normal text-muted">
              {done}/{items.length}
            </span>
          </h2>
          <p className="text-body text-muted">
            {L(
              'Real problems from the Exercism Java track. Each one opens once you know the concepts it needs.',
              'Bài toán thật từ Exercism Java. Mỗi bài mở khi bạn đã nắm các khái niệm nó cần.',
            )}
          </p>
        </div>
        <SegmentedControl<Band>
          value={band}
          onChange={(v) => {
            setBand(v)
            setLimit(PAGE)
          }}
          items={[
            { value: 'all', label: L('All', 'Tất cả') },
            { value: 'easy', label: L('Easy', 'Dễ') },
            { value: 'medium', label: L('Medium', 'Vừa') },
            { value: 'hard', label: L('Hard', 'Khó') },
          ]}
        />
        <SegmentedControl<Show>
          value={show}
          onChange={(v) => {
            setShow(v)
            setLimit(PAGE)
          }}
          items={[
            { value: 'open', label: L('Open', 'Đang mở'), count: inBand.filter((p) => p.status === 'open').length },
            { value: 'done', label: L('Done', 'Đã làm'), count: inBand.filter((p) => p.status === 'done').length },
            { value: 'all', label: L('All', 'Tất cả'), count: inBand.length },
          ]}
        />
      </div>

      {list.length === 0 ? (
        <p className="rounded-card border border-dashed border-line p-6 text-center text-body text-muted">
          {show === 'open'
            ? L(
                'Nothing open here yet – finish more lessons on the map above to unlock practice exercises.',
                'Chưa có bài nào mở ở mức này – học thêm các bài trên bản đồ để mở khóa bài luyện.',
              )
            : L('No exercises here yet.', 'Chưa có bài nào.')}
        </p>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {list.slice(0, limit).map((p) => {
            const locked = p.status === 'locked'
            return (
              <button
                key={p.slug}
                type="button"
                disabled={locked}
                onClick={() => navigate(`/code/${p.slug}`)}
                data-testid={`code-practice-${p.slug}`}
                data-status={p.status}
                className={cx(
                  // Cùng kiểu thẻ với bản đồ bài tập (bo góc, lề trong, không nhô lên khi rê chuột – d-code-11)
                  'flex flex-col gap-2 rounded-card border p-4 text-left transition',
                  p.status === 'done'
                    ? 'border-success/50 bg-success/5'
                    : locked
                      ? 'cursor-not-allowed border-line bg-surface'
                      : 'border-line bg-surface hover:border-accent',
                )}
              >
                <div className="flex items-start gap-2">
                  <div className="min-w-0 flex-1">
                    <div className={cx('leading-snug font-semibold', locked && 'text-muted')}>{p.name}</div>
                    {p.name !== p.nameEn && <div className="truncate text-caption text-muted">{p.nameEn}</div>}
                  </div>
                  {p.status === 'done' ? (
                    <CheckCircle2 className="size-4 shrink-0 text-success" />
                  ) : locked ? (
                    <Lock className="size-4 shrink-0 text-faint" />
                  ) : (
                    <Play className="size-4 shrink-0 text-accent" />
                  )}
                </div>
                <p className="line-clamp-2 text-caption text-muted">{p.blurb}</p>
                <div className={cx('mt-auto flex flex-wrap items-center gap-1', locked && 'opacity-60')}>
                  <DifficultyMeter value={p.difficulty} className="mr-1" />
                  {p.concepts.slice(0, 3).map((c) => (
                    <span key={c.slug} className="rounded-control bg-surface-3 px-1.5 py-px text-caption text-muted">
                      {c.name}
                    </span>
                  ))}
                </div>
              </button>
            )
          })}
        </div>
      )}
      {list.length > limit && (
        <div className="mt-3 text-center">
          <Button variant="ghost" onClick={() => setLimit((n) => n + PAGE)} data-testid="code-practice-more">
            {L(`Show more (${list.length - limit})`, `Xem thêm (${list.length - limit})`)}
          </Button>
        </div>
      )}
    </section>
  )
}

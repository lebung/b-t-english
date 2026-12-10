// Vương quốc ngữ pháp (KingdomPage của desktop): lâu đài theo cấp, độ thành thạo, gợi ý chủ điểm, lỗi lặp lại
import { ArrowRight, Castle, Crown, Search, TriangleAlert } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { CEFR_LEVELS, type Cefr } from '@shared/content'
import { usePageTitle } from '../../../components/Page'
import { Button, Card, Chip, Empty, Input, ProgressBar, Stat } from '../../../components/ui'
import { MASTERY_THRESHOLD, overview, type TopicCard } from '../../../lib/en-core/grammar'
import { useApp } from '../../../store'
import { ChipRow, FilterChip, HelpButton } from '../vocab/parts'

type Status = 'all' | 'new' | 'learning' | 'mastered'

const STATUS: [Status, string][] = [
  ['all', 'Tất cả'],
  ['learning', 'Đang học'],
  ['new', 'Chưa học'],
  ['mastered', 'Thành thạo'],
]

export default function GrammarKingdom() {
  usePageTitle('Ngữ pháp', { back: '/learn' })
  const cache = useApp((s) => s.cache)
  const data = useMemo(() => overview(cache), [cache])
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState<Status>('all')
  const [cefr, setCefr] = useState<Cefr | ''>('')
  const q = query.trim().toLowerCase()
  const castles = data.castles
    .filter((c) => !cefr || c.cefr === cefr)
    .map((c) => ({
      ...c,
      list: c.topics.filter(
        (t) =>
          (status === 'all' || t.status === status) &&
          (!q || t.title.toLowerCase().includes(q) || t.summaryEn.toLowerCase().includes(q)),
      ),
    }))
    .filter((c) => c.list.length)
  const rec = data.recommended

  return (
    <div className="space-y-3">
      <Card>
        <div className="flex items-start gap-2">
          <div className="min-w-0 flex-1">
            <div className="text-sm text-muted">Trình độ ngữ pháp</div>
            <div className="font-display text-title font-semibold">{data.level.cefr}</div>
            <ProgressBar value={data.level.score / 100} className="mt-2" />
            <div className="mt-1 text-caption text-faint">{Math.round(data.level.score)}/100 điểm tới cấp kế</div>
          </div>
          <HelpButton title="Thành thạo là gì?">
            <p>
              Mỗi chủ điểm có độ thành thạo bằng điểm cao nhất bạn đạt trong một lượt luyện. Đạt từ{' '}
              {Math.round(MASTERY_THRESHOLD * 100)}% là <b>thành thạo</b> (vương miện).
            </p>
            <p>
              Mỗi lượt luyện cộng điểm kỹ năng ngữ pháp; đủ 100 điểm thì lên cấp CEFR kế tiếp. Câu sai được ghi vào sổ
              lỗi để gia sư AI và bài tập AI nhắm vào.
            </p>
          </HelpButton>
        </div>
      </Card>

      {rec && (
        <Link to={`/grammar/topic/${rec.topicId}`} className="block">
          <Card className="border-accent/40 bg-accent/5">
            <div className="text-caption font-semibold text-accent">Nên học tiếp</div>
            <div className="mt-1 flex items-center gap-2">
              <span className="min-w-0 flex-1 truncate font-semibold">{rec.title}</span>
              <Chip tone="accent">{rec.cefr}</Chip>
            </div>
            <p className="mt-1 text-sm text-muted">{rec.text}</p>
            <Button variant="primary" className="mt-3 w-full" icon={<ArrowRight className="size-4" />}>
              Học chủ điểm này
            </Button>
          </Card>
        </Link>
      )}

      <div className="grid grid-cols-3 gap-2">
        <Stat label="Thành thạo" value={`${data.totals.mastered}/${data.totals.topics}`} />
        <Stat label="Lượt luyện" value={data.totals.attempts} />
        <Stat label="Bài tập" value={data.totals.exercises} />
      </div>

      {data.recurringMistakes.length > 0 && (
        <Card>
          <div className="mb-2 flex items-center gap-2 text-sm font-semibold">
            <TriangleAlert className="size-4 text-danger" /> Lỗi hay lặp lại
          </div>
          <ul className="space-y-2">
            {data.recurringMistakes.map((m) => {
              const body = (
                <>
                  <div className="flex items-center gap-2">
                    <span className="min-w-0 flex-1 truncate text-sm font-medium">{m.pattern}</span>
                    <Chip tone="danger">{m.count}×</Chip>
                  </div>
                  {m.correction && <div className="truncate text-caption text-success">→ {m.correction}</div>}
                </>
              )
              return (
                <li key={m.pattern}>
                  {m.topicId ? (
                    <Link
                      to={`/grammar/topic/${m.topicId}`}
                      className="block min-h-11 rounded-control py-1 active:bg-surface-2"
                    >
                      {body}
                    </Link>
                  ) : (
                    <div className="py-1">{body}</div>
                  )}
                </li>
              )
            })}
          </ul>
        </Card>
      )}

      <div className="relative pt-2">
        <Search className="pointer-events-none absolute left-3 top-5 size-5 text-faint" />
        <Input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Tìm chủ điểm"
          className="pl-10"
          aria-label="Tìm chủ điểm"
        />
      </div>
      <ChipRow>
        {STATUS.map(([v, l]) => (
          <FilterChip key={v} active={status === v} onClick={() => setStatus(v)}>
            {l}
          </FilterChip>
        ))}
      </ChipRow>
      <ChipRow>
        <FilterChip active={!cefr} onClick={() => setCefr('')}>
          Mọi cấp
        </FilterChip>
        {CEFR_LEVELS.map((c) => (
          <FilterChip key={c} active={cefr === c} onClick={() => setCefr(c)}>
            {c}
          </FilterChip>
        ))}
      </ChipRow>

      {castles.length === 0 ? (
        <Empty>Không có chủ điểm nào khớp bộ lọc.</Empty>
      ) : (
        castles.map((c) => (
          <section key={c.cefr}>
            <div className="mb-2 mt-4 flex items-center gap-2 px-1">
              <Castle className="size-4 text-accent" />
              <h2 className="flex-1 text-sm font-semibold">
                {c.cefr} · {c.name}
              </h2>
              <span className="text-caption text-faint">
                {c.mastered}/{c.topics.length}
              </span>
              {c.aboveLevel && <Chip tone="warning">trên trình độ</Chip>}
            </div>
            <Card className="divide-y divide-line p-0">
              {c.list.map((t) => (
                <TopicRow key={t.id} t={t} />
              ))}
            </Card>
          </section>
        ))
      )}
    </div>
  )
}

function TopicRow({ t }: { t: TopicCard }) {
  return (
    <Link to={`/grammar/topic/${t.id}`} className="flex min-h-14 items-center gap-3 px-4 py-2.5 active:bg-surface-2">
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          {t.status === 'mastered' && <Crown className="size-4 shrink-0 text-warning" />}
          <span className="truncate font-medium">{t.title}</span>
        </div>
        <div className="mt-1 flex items-center gap-2">
          <ProgressBar
            value={t.mastery}
            mark={MASTERY_THRESHOLD}
            tone={t.status === 'mastered' ? 'success' : 'accent'}
            className="flex-1"
          />
          <span className="w-9 text-right text-caption text-muted">{Math.round(t.mastery * 100)}%</span>
        </div>
      </div>
      {t.mistakeCount > 0 && <Chip tone="danger">{t.mistakeCount} lỗi</Chip>}
    </Link>
  )
}

// Vương quốc ngữ pháp (KingdomPage của desktop): lâu đài theo cấp, độ thành thạo, gợi ý chủ điểm, lỗi lặp lại
import { ArrowRight, Castle, Crown, TriangleAlert } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { CEFR_LEVELS, type Cefr } from '@shared/content'
import { ContinueCard, LibraryHeader } from '../../../components/Library'
import { usePageTitle } from '../../../components/Page'
import { FilterChips } from '../../../components/panels'
import { Card, Chip, Empty, ListCard, ProgressBar, SectionTitle } from '../../../components/ui'
import { MASTERY_THRESHOLD, overview, type TopicCard } from '../../../lib/en-core/grammar'
import { useApp } from '../../../store'
import { HelpButton } from '../vocab/parts'

type Status = 'all' | 'new' | 'learning' | 'mastered'

const STATUS: [Status, string][] = [
  ['all', 'Tất cả'],
  ['learning', 'Đang học'],
  ['new', 'Chưa học'],
  ['mastered', 'Thành thạo'],
]

export default function GrammarKingdom() {
  usePageTitle('Ngữ pháp', { back: '/learn' })
  const navigate = useNavigate()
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

  const filterCount = cefr ? 1 : 0
  const shownCount = castles.reduce((n, c) => n + c.list.length, 0)

  return (
    <div className="space-y-3">
      <LibraryHeader
        continueCard={
          rec && (
            <ContinueCard
              label="Nên học tiếp"
              title={rec.title}
              meta={`${rec.cefr} · ${rec.text}`}
              action="Học chủ điểm này"
              icon={<ArrowRight className="size-5" />}
              onAction={() => navigate(`/grammar/topic/${rec.topicId}`)}
              testId="grammar-next"
            />
          )
        }
        stats={[
          { label: 'Trình độ', value: data.level.cefr, tone: 'accent' },
          { label: 'Thành thạo', value: `${data.totals.mastered}/${data.totals.topics}` },
          { label: 'Lượt luyện', value: data.totals.attempts },
          { label: 'Bài tập', value: data.totals.exercises },
        ]}
        search={{ value: query, onChange: setQuery, placeholder: 'Tìm chủ điểm' }}
        filter={{
          title: 'Lọc chủ điểm',
          active: filterCount > 0,
          count: filterCount,
          onClear: () => setCefr(''),
          resultText: `Xem ${shownCount} chủ điểm`,
          testId: 'grammar-filter',
          children: (
            <FilterChips
              label="Trình độ"
              value={cefr}
              onChange={setCefr}
              options={[
                { value: '' as Cefr | '', label: 'Mọi cấp' },
                ...CEFR_LEVELS.map((c) => ({ value: c, label: c })),
              ]}
            />
          ),
        }}
        chips={{
          value: status,
          options: STATUS.map(([value, label]) => ({ value, label })),
          onChange: setStatus,
          label: 'Trạng thái',
        }}
        listTitle={`Chủ điểm (${shownCount})`}
        listAction={
          <HelpButton title="Thành thạo là gì?">
            <p>
              Mỗi chủ điểm có độ thành thạo bằng điểm cao nhất bạn đạt trong một lượt luyện. Đạt từ{' '}
              {Math.round(MASTERY_THRESHOLD * 100)}% là <b>thành thạo</b> (vương miện).
            </p>
            <p>
              Mỗi lượt luyện cộng điểm kỹ năng ngữ pháp; đủ 100 điểm thì lên cấp CEFR kế tiếp (hiện{' '}
              {Math.round(data.level.score)}/100). Câu sai được ghi vào sổ lỗi để gia sư AI và bài tập AI nhắm vào.
            </p>
          </HelpButton>
        }
      />

      {castles.length === 0 ? (
        <Empty>Không có chủ điểm nào khớp bộ lọc.</Empty>
      ) : (
        castles.map((c) => (
          <section key={c.cefr}>
            <div className="mb-2 mt-4 flex items-center gap-2 px-1">
              <Castle className="size-4 text-accent" />
              <h2 className="flex-1 text-body font-semibold">
                {c.cefr} · {c.name}
              </h2>
              <span className="text-caption text-muted">
                {c.mastered}/{c.topics.length}
              </span>
              {c.aboveLevel && <Chip tone="warning">Trên trình độ</Chip>}
            </div>
            <ListCard>
              {c.list.map((t) => (
                <TopicRow key={t.id} t={t} />
              ))}
            </ListCard>
          </section>
        ))
      )}

      {data.recurringMistakes.length > 0 && (
        <>
          <SectionTitle>Lỗi hay lặp lại</SectionTitle>
          <Card>
            <ul className="space-y-2">
              {data.recurringMistakes.map((m) => {
                const body = (
                  <>
                    <div className="flex items-center gap-2">
                      <TriangleAlert className="size-4 shrink-0 text-danger" />
                      <span className="min-w-0 flex-1 truncate text-body font-medium">{m.pattern}</span>
                      <Chip tone="danger">{m.count}×</Chip>
                    </div>
                    {m.correction && <div className="truncate pl-6 text-caption text-success">→ {m.correction}</div>}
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
        </>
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

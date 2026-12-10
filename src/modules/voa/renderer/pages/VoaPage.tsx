// VOA Let's Learn English: Level 1 (A1) và Level 2 (A2). Khuôn thư viện (PLAN UX 4.5): Học tiếp → số liệu một dòng →
// cấp → danh sách bài
import { CheckCircle2, Clapperboard, ExternalLink, Play } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ContinueCard, LibraryHeader } from '@/components/learning'
import { Badge, Card, CefrBadge, ErrorState, LoadingBlock, ProgressBar, TabList, cx } from '@/components/ui'
import { SectionTabs } from '@/components/shell/SectionTabs'
import { useL } from '@/i18n'
import { api, useApi } from '@/lib/api'
import { voaCreditText } from '../lib/credit'

// Danh sách bài theo Level 1 và Level 2
export default function VoaPage() {
  const L = useL()
  const navigate = useNavigate()
  const { data, error, loading, reload } = useApi('voa:overview', undefined, [])
  const [level, setLevel] = useState<'1' | '2'>('1')

  if (error || loading || !data)
    return (
      <div data-testid="page-voa">
        <SectionTabs section="journey" />
        {error ? <ErrorState error={error} onRetry={reload} /> : <LoadingBlock rows={6} />}
      </div>
    )
  const lv = data.levels.find((l) => String(l.level) === level) ?? data.levels[0]
  const total = data.levels.reduce((n, l) => n + l.lessons.length, 0)
  const doneCount = data.levels.reduce((n, l) => n + l.done, 0)
  const nextLevel = data.next ? data.levels.find((l) => l.lessons.some((x) => x.id === data.next?.id)) : undefined
  const nextCard = nextLevel?.lessons.find((x) => x.id === data.next?.id)

  return (
    <div data-testid="page-voa">
      <LibraryHeader
        top={<SectionTabs section="journey" />}
        header={{
          icon: <Clapperboard />,
          title: L('VOA video course', 'Khóa video VOA'),
          subtitle: L(
            "Let's Learn English – short video episodes for beginners (A1–A2): watch, read the conversation, learn the key words.",
            "Let's Learn English – video ngắn cho người mới bắt đầu (A1–A2): xem video, đọc lời thoại, học từ mới.",
          ),
        }}
        continueCard={
          data.next ? (
            <ContinueCard
              label={doneCount ? L('Continue', 'Học tiếp') : L('Start here', 'Bắt đầu')}
              title={
                nextCard
                  ? L(`Lesson ${nextCard.n} · ${data.next.title}`, `Bài ${nextCard.n} · ${data.next.title}`)
                  : data.next.title
              }
              meta={
                nextLevel && nextCard
                  ? L(
                      `Level ${nextLevel.level} · ${nextLevel.cefr} · ${nextCard.keyWords} key words · ${doneCount}/${total} lessons done`,
                      `Cấp ${nextLevel.level} · ${nextLevel.cefr} · ${nextCard.keyWords} từ mới · đã học ${doneCount}/${total} bài`,
                    )
                  : undefined
              }
              action={doneCount ? L('Continue', 'Học tiếp') : L('Start the first lesson', 'Học bài đầu tiên')}
              icon={<Play className="size-4" />}
              onAction={() => navigate(`/voa/${data.next?.id}`)}
              testId="voa-list-next"
              actionTestId="voa-continue"
            />
          ) : (
            <Card tone="success" padding="sm">
              <p className="text-body font-semibold text-success">
                {L(`You have finished all ${total} lessons. Great work!`, `Bạn đã học hết ${total} bài. Tuyệt vời!`)}
              </p>
            </Card>
          )
        }
      />
      <div className="space-y-5">
        <TabList<'1' | '2'>
          value={level}
          onChange={setLevel}
          items={data.levels.map((l) => ({
            value: String(l.level) as '1' | '2',
            label: `${L(`Level ${l.level}`, `Cấp ${l.level}`)} · ${l.cefr}`,
            count: l.lessons.length,
          }))}
        />
        {lv && (
          <>
            <Card className="flex items-center gap-4">
              <CefrBadge level={lv.cefr} />
              <div className="min-w-0 flex-1">
                <ProgressBar value={lv.done} max={lv.lessons.length || 1} tone="success" />
              </div>
              <span className="text-body text-muted tabular-nums">
                {lv.done}/{lv.lessons.length}
              </span>
            </Card>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {lv.lessons.map((l) => (
                <button
                  key={l.id}
                  type="button"
                  onClick={() => navigate(`/voa/${l.id}`)}
                  data-testid={`voa-lesson-${l.id}`}
                  className={cx(
                    'flex items-center gap-3 rounded-card border p-3 text-left transition hover:border-line-strong',
                    l.done ? 'border-success/30 bg-success/5' : 'border-line',
                  )}
                >
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-control bg-surface-2 font-semibold tabular-nums">
                    {l.n}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{l.title}</span>
                    <span className="text-caption text-muted">
                      {l.keyWords} {L('key words', 'từ mới')}
                    </span>
                  </span>
                  {l.done && <CheckCircle2 className="size-4 shrink-0 text-success" />}
                </button>
              ))}
            </div>
          </>
        )}
        <p className="flex flex-wrap items-center gap-1 text-caption text-faint">
          <Badge tone="neutral">{L('Public domain', 'Phạm vi công cộng')}</Badge> {voaCreditText(data.credit, L, true)}
          <button
            type="button"
            className="inline-flex items-center gap-1 text-accent hover:underline"
            onClick={() => void api('app:openExternal', { url: data.source }).catch(() => undefined)}
          >
            learningenglish.voanews.com <ExternalLink className="size-3" />
          </button>
        </p>
      </div>
    </div>
  )
}

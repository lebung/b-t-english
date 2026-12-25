// Tổng quan Grammar Kingdom theo khuôn thư viện (PLAN UX 4.5): Gợi ý tiếp theo → số liệu một dòng →
// lỗi lặp lại → con đường vương quốc
import { motion } from 'framer-motion'
import { ArrowRight, Castle, Check, Crown, Flame, Swords, Shield } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { ContinueCard, LibraryHeader } from '@/components/learning'
import {
  Badge,
  Button,
  Card,
  CefrBadge,
  EmptyState,
  ErrorState,
  LoadingBlock,
  ProgressRing,
  Section,
  cx,
} from '@/components/ui'
import { SectionTabs } from '@/components/shell/SectionTabs'
import { useL, useTx } from '@/i18n'
import { useApi } from '@/lib/api'
import type { GrammarCastle, GrammarTopicCard } from '../../contract'
import { CastleArt, Stars } from '../components/art'

// Trang tổng quan Grammar Kingdom
export default function KingdomPage() {
  const L = useL()
  const tx = useTx()
  const navigate = useNavigate()
  const { data, error, loading, reload } = useApi('grammar:overview', undefined, [])

  return (
    <div data-testid="page-grammar">
      <LibraryHeader
        top={<SectionTabs section="skills" />}
        header={{
          icon: <Shield />,
          title: L('Grammar', 'Ngữ pháp'),
          subtitle: L(
            'Grammar Kingdom · Conquer each castle – from your first sentences to IELTS-ready structures.',
            'Vương quốc ngữ pháp · Chinh phục từng lâu đài – từ những câu đầu tiên đến cấu trúc sẵn sàng cho IELTS.',
          ),
        }}
        continueCard={
          data &&
          data.castles.length > 0 &&
          (data.recommended ? (
            <ContinueCard
              label={L('Recommended next', 'Gợi ý tiếp theo')}
              title={
                <span className="inline-flex flex-wrap items-center gap-2">
                  {data.recommended.title} <CefrBadge level={data.recommended.cefr} />
                </span>
              }
              meta={L(data.recommended.reasonEn, data.recommended.reasonVi)}
              action={L('Enter the castle', 'Vào lâu đài')}
              icon={<Swords className="size-4" />}
              onAction={() => navigate(`/grammar/${data.recommended?.topicId}`)}
              testId="grammar-next"
              actionTestId="grammar-recommended"
            />
          ) : (
            <Card tone="success" padding="sm" className="flex items-center gap-4">
              <Crown className="size-8 shrink-0 text-warning" />
              <div>
                <div className="font-semibold">{L('The whole kingdom is yours!', 'Cả vương quốc đã là của bạn!')}</div>
                <p className="text-body text-muted">
                  {L(
                    'Every topic is mastered. Review any castle to stay sharp.',
                    'Bạn đã thành thạo mọi chủ điểm. Hãy ôn lại để giữ phong độ.',
                  )}
                </p>
              </div>
            </Card>
          ))
        }
        stats={
          data && data.castles.length > 0
            ? [
                { label: L('Grammar level', 'Trình độ ngữ pháp'), value: data.level },
                {
                  label: L('Mastered', 'Thành thạo'),
                  value: `${data.totals.mastered}/${data.totals.topics}`,
                  sub: L('topics ≥ 80%', 'chủ điểm ≥ 80%'),
                },
                { label: L('Drills', 'Lượt luyện'), value: data.totals.attempts },
                {
                  label: L('Kingdom conquered', 'Đã chinh phục'),
                  value: `${Math.round((data.totals.mastered / Math.max(1, data.totals.topics)) * 100)}%`,
                },
              ]
            : undefined
        }
      />
      {loading && !data ? (
        <LoadingBlock rows={4} />
      ) : error ? (
        <ErrorState error={error} onRetry={reload} />
      ) : !data || data.castles.length === 0 ? (
        <EmptyState
          icon={<Castle />}
          title={L('No grammar topics yet', 'Chưa có chủ điểm ngữ pháp')}
          body={L('The bundled content could not be loaded.', 'Không tải được nội dung có sẵn.')}
          action={<Button onClick={() => void reload()}>{L('Try again', 'Thử lại')}</Button>}
        />
      ) : (
        <>
          {data.recurringMistakes.length > 0 && (
            <Section title={L('Your recurring mistakes', 'Lỗi bạn hay lặp lại')}>
              <div className="grid gap-2 md:grid-cols-2">
                {data.recurringMistakes.map((m) => (
                  <button
                    key={m.pattern}
                    disabled={!m.topicId}
                    onClick={() => m.topicId && navigate(`/grammar/${m.topicId}`)}
                    className="flex items-start gap-3 rounded-card border border-line bg-surface p-3 text-left text-body transition enabled:hover:border-line-strong"
                  >
                    <Flame className="mt-0.5 size-4 shrink-0 text-danger" />
                    <span className="min-w-0 flex-1">
                      <span className="font-medium">{m.pattern}</span>
                      {m.correction && (
                        <span className="flex items-center gap-1 truncate text-muted">
                          <Check className="size-3 shrink-0" /> {m.correction}
                        </span>
                      )}
                    </span>
                    <Badge tone="danger">×{m.count}</Badge>
                  </button>
                ))}
              </div>
            </Section>
          )}

          <Section title={L('The kingdom path', 'Con đường vương quốc')}>
            <div className="relative space-y-6">
              <div className="absolute top-6 bottom-6 left-[3.25rem] hidden w-0.5 border-l-2 border-dashed border-line-strong md:block" />
              {data.castles.map((castle, i) => (
                <CastleSection
                  key={castle.cefr}
                  castle={castle}
                  index={i}
                  recommendedId={data.recommended?.topicId}
                  onOpen={(id) => navigate(`/grammar/${id}`)}
                  tx={tx}
                />
              ))}
            </div>
          </Section>
        </>
      )}
    </div>
  )
}

// Một cấp CEFR: lâu đài và các chủ đề
function CastleSection({
  castle,
  index,
  recommendedId,
  onOpen,
  tx,
}: {
  castle: GrammarCastle
  index: number
  recommendedId?: string
  onOpen: (id: string) => void
  tx: (b: { en: string; vi: string }) => string
}) {
  const L = useL()
  const progress = castle.mastered / Math.max(1, castle.topics.length)
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.05 }}
      className="relative md:pl-28"
      data-testid={`grammar-castle-${castle.cefr}`}
    >
      <div className="absolute top-0 left-0 hidden w-26 md:block">
        <CastleArt cefr={castle.cefr} progress={progress} className="w-full drop-shadow-lg" />
      </div>
      <Card padding="sm">
        <div className="mb-3 flex flex-wrap items-center gap-3">
          <CefrBadge level={castle.cefr} className="text-body" />
          <h3 className="font-display text-subtitle font-semibold">{tx(castle.name)}</h3>
          {castle.aboveLevel && <Badge tone="warning">{L('Challenge', 'Thử thách')}</Badge>}
          {progress >= 1 && (
            <Badge tone="success">
              <Crown className="size-3" /> {L('Conquered', 'Đã chinh phục')}
            </Badge>
          )}
          <span className="ml-auto text-body text-muted tabular-nums">
            {castle.mastered}/{castle.topics.length} {L('mastered', 'thành thạo')}
          </span>
        </div>
        <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {castle.topics.map((t) => (
            <TopicTile key={t.id} topic={t} recommended={t.id === recommendedId} onOpen={() => onOpen(t.id)} />
          ))}
        </div>
      </Card>
    </motion.div>
  )
}

// Ô chủ đề
function TopicTile({
  topic,
  recommended,
  onOpen,
}: {
  topic: GrammarTopicCard
  recommended: boolean
  onOpen: () => void
}) {
  return (
    <button
      onClick={onOpen}
      data-testid={`grammar-topic-${topic.id}`}
      className={cx(
        // Thẻ chỉ đổi viền khi rê chuột, không nhô lên; chủ điểm được gợi ý có nền nhấn nhạt (không phát sáng)
        'group flex items-center gap-3 rounded-card border p-3 text-left transition-colors hover:border-line-strong',
        recommended ? 'border-accent/50 bg-accent/10' : 'border-line bg-surface-2',
      )}
    >
      <ProgressRing value={topic.mastery} size={44} stroke={4}>
        <span className="text-caption tabular-nums">{Math.round(topic.mastery * 100)}</span>
      </ProgressRing>
      <span className="min-w-0 flex-1">
        <span className="line-clamp-2 text-body font-medium">{topic.title}</span>
        <span className="mt-1 flex items-center gap-2 text-caption text-muted">
          <Stars mastery={topic.mastery} />
          {topic.mistakeCount > 0 && (
            <span className="inline-flex items-center gap-0.5 text-danger">
              <Flame className="size-3" />
              {topic.mistakeCount}
            </span>
          )}
        </span>
      </span>
      <ArrowRight className="size-4 text-muted transition-colors group-hover:text-accent" />
    </button>
  )
}

// Trang chủ Speaking Studio (PLAN UX 4.5, d-en-productive-08): Gợi ý theo trình độ nói → Lộ trình phát âm →
// thông báo AI → dạng bài + trình độ → thẻ đề (bài trên trình độ có nhãn)
import { ArrowRight, AudioLines, Clock, History, Mic, Play, Search, Settings2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { CEFR_LEVELS, type Cefr } from '@shared/content'
import {
  ContinueCard,
  LibraryCard,
  LibraryHeader,
  aboveLevel,
  continueLabel,
  pickLibraryItems,
} from '@/components/learning'
import { Badge, Button, Card, EmptyState, ErrorState, FilterChips, Input, LoadingBlock, Select } from '@/components/ui'
import { SectionTabs } from '@/components/shell/SectionTabs'
import { useL, useTx } from '@/i18n'
import { useApi } from '@/lib/api'
import { useLang } from '@/lib/store'
import { promptDescription, promptTitle } from '../lib/displayText'
import type { SpeakingPromptView } from '../../contract'
import { KIND_META, formatClock, useAiReady } from '../lib/shared'

type Filter = 'all' | 'shadowing' | 'repeat' | 'roleplay' | 'real-world' | 'challenge' | 'ielts' | 'scenario'

// Có ?prompt thì mở đề đó, không thì trang chủ
export default function HomePage() {
  const [params] = useSearchParams()
  const promptId = params.get('prompt')
  if (promptId && /^[a-z0-9][a-z0-9-]*$/.test(promptId))
    return <Navigate to={`/speaking/practice/${promptId}`} replace />
  return <Home />
}

// Trang chủ với các dạng luyện và thư viện đề
function Home() {
  const L = useL()
  const tx = useTx()
  const lang = useLang()
  const navigate = useNavigate()
  const ai = useAiReady()
  const { data, error, loading, reload } = useApi('speaking:prompts', undefined, [])
  const pron = useApi('speaking:pronOverview', undefined, [])
  const skills = useApi('learner:skills', undefined, [])
  const [filter, setFilter] = useState<Filter>('all')
  const [level, setLevel] = useState<Cefr | ''>('')
  const [query, setQuery] = useState('')

  const myLevel: Cefr = skills.data?.find((s) => s.skill === 'speaking')?.cefr ?? 'A1'
  const prompts = useMemo(() => data ?? [], [data])
  const kindOf = (p: SpeakingPromptView): Filter => (p.source === 'cadence' ? 'scenario' : p.kind)
  const q = query.trim().toLowerCase()
  const shown = prompts.filter(
    (p) =>
      (filter === 'all' || kindOf(p) === filter) &&
      (!level || p.cefr === level) &&
      (!q || `${p.title} ${promptDescription(p, lang)}`.toLowerCase().includes(q)),
  )
  const pronLessons = pron.data?.modules.flatMap((m) => m.lessons) ?? []
  const pronDone = pronLessons.filter((l) => l.completed).length
  const count = (f: Filter) => prompts.filter((p) => kindOf(p) === f).length
  // Gợi ý: đề chưa luyện hợp trình độ nói (đề AI nhập vai chỉ gợi ý khi đã có khóa AI)
  const pick = useMemo(
    () =>
      pickLibraryItems(
        prompts.filter(
          (p) => ai.ready || !(p.source === 'builtin' && (p.kind === 'roleplay' || p.kind === 'real-world')),
        ),
        myLevel,
        (p) => ({ cefr: p.cefr, inProgress: false, done: p.attempts > 0 }),
      ),
    [prompts, myLevel, ai.ready],
  )
  const [first, ...rest] = pick.items
  const promptMeta = (p: SpeakingPromptView) =>
    `${p.cefr} · ${tx(KIND_META[p.source === 'cadence' ? 'scenario' : p.kind])} · ${formatClock(p.durationSec)}`

  return (
    <div data-testid="page-speaking">
      <LibraryHeader
        top={<SectionTabs section="skills" />}
        header={{
          icon: <Mic />,
          title: L('Speaking', 'Nói'),
          subtitle: L(
            'Speaking Studio · Shadow native sentences, hold real conversations and train every English sound.',
            'Phòng nói · Nói đuổi câu mẫu, hội thoại thực tế và luyện từng âm tiếng Anh.',
          ),
          actions: (
            <Button icon={<History className="size-4" />} onClick={() => navigate('/speaking/history')}>
              {L('History', 'Lịch sử')}
            </Button>
          ),
        }}
        continueCard={
          first && (
            <ContinueCard
              label={continueLabel(pick.mode, myLevel, lang)}
              title={promptTitle(first.title)}
              meta={promptMeta(first)}
              action={L('Start speaking', 'Bắt đầu nói')}
              icon={<Play className="size-4" />}
              onAction={() => navigate(`/speaking/practice/${first.id}`)}
              more={rest.map((p) => ({
                key: p.id,
                title: promptTitle(p.title),
                meta: promptMeta(p),
                onOpen: () => navigate(`/speaking/practice/${p.id}`),
              }))}
              testId="speaking-suggested"
            />
          )
        }
        entries={
          <Card onClick={() => navigate('/speaking/pronunciation')} padding="sm" data-testid="speaking-pron-entry">
            <div className="flex flex-wrap items-center gap-4">
              <div className="flex size-10 shrink-0 items-center justify-center rounded-control bg-accent/15 text-accent">
                <AudioLines className="size-5" />
              </div>
              <div className="min-w-64 flex-1">
                <div className="font-semibold">
                  {L('Pronunciation Path', 'Lộ trình phát âm')} ·{' '}
                  <span className="font-normal text-muted">
                    {L('10 modules · every English sound', '10 chặng · mọi âm tiếng Anh')}
                  </span>
                </div>
                <p className="text-body text-muted">
                  {L(
                    'Short vowels, TH, V/W, R/L, final consonants, linking and schwa – with tips for Vietnamese speakers.',
                    'Nguyên âm ngắn, TH, V/W, R/L, phụ âm cuối, nối âm và âm schwa – kèm mẹo cho người Việt.',
                  )}
                </p>
              </div>
              <span className="text-body text-muted tabular-nums">
                {L(
                  `${pronDone}/${pronLessons.length || '–'} lessons done`,
                  `Đã học ${pronDone}/${pronLessons.length || '–'} bài`,
                )}
              </span>
              <ArrowRight className="size-5 text-muted" />
            </div>
          </Card>
        }
        notice={
          !ai.loading &&
          !ai.ready && (
            <Card className="flex flex-wrap items-center gap-3" padding="sm" tone="warning">
              <p className="min-w-64 flex-1 text-body text-muted">
                {L(
                  'No AI key yet: you can still record, play back and see measured timing and pauses, and practise scripted scenarios. Transcription, AI role-play and feedback need a Gemini or OpenAI key.',
                  'Chưa có API key: bạn vẫn ghi âm, nghe lại, xem thời lượng và ngắt quãng, và luyện kịch bản hội thoại. Chuyển giọng nói thành chữ, nhập vai với AI và nhận xét cần key Gemini hoặc OpenAI.',
                )}
              </p>
              <Button
                size="sm"
                variant="secondary"
                icon={<Settings2 className="size-4" />}
                onClick={() => navigate('/settings/ai')}
              >
                {L('AI Settings', 'Cài đặt AI')}
              </Button>
            </Card>
          )
        }
        listTitle={L('All prompts', 'Tất cả đề luyện')}
        filter={{
          search: (
            <div className="relative min-w-48 flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-faint" />
              <Input
                className="pl-9"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={L('Search prompts…', 'Tìm đề luyện…')}
                aria-label={L('Search speaking prompts', 'Tìm đề luyện nói')}
              />
            </div>
          ),
          chips: (
            <FilterChips<Filter>
              value={filter}
              onChange={setFilter}
              items={[
                { value: 'all', label: L('All', 'Tất cả'), count: prompts.length },
                ...(['shadowing', 'repeat', 'roleplay', 'real-world', 'challenge', 'ielts', 'scenario'] as const).map(
                  (k) => ({ value: k, label: tx(KIND_META[k]), count: count(k) }),
                ),
              ]}
            />
          ),
          selects: [
            <Select
              key="lv"
              value={level}
              onChange={(e) => setLevel(e.target.value as Cefr | '')}
              aria-label={L('Level', 'Trình độ')}
            >
              <option value="">{L('All levels', 'Mọi trình độ')}</option>
              {CEFR_LEVELS.map((c) => (
                <option key={c} value={c}>
                  {c === myLevel ? L(`${c} · your level`, `${c} · trình độ của bạn`) : c}
                </option>
              ))}
            </Select>,
          ],
        }}
      />

      {loading && !data ? (
        <LoadingBlock rows={3} />
      ) : error ? (
        <ErrorState error={error} onRetry={reload} />
      ) : shown.length === 0 ? (
        <EmptyState
          icon={<Mic />}
          title={L('Nothing here yet', 'Chưa có bài nào')}
          action={
            <Button onClick={() => (setFilter('all'), setLevel(''), setQuery(''))}>
              {L('Show all', 'Xem tất cả')}
            </Button>
          }
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {shown.map((p) => (
            <PromptCard
              key={p.id}
              p={p}
              above={aboveLevel(p.cefr, myLevel)}
              onOpen={() => navigate(`/speaking/practice/${p.id}`)}
            />
          ))}
        </div>
      )}
      {filter === 'scenario' && (
        <p className="mt-4 text-caption text-muted">
          {L('Scripted scenarios adapted from Cadence (MIT).', 'Kịch bản hội thoại chuyển thể từ Cadence (MIT).')}
        </p>
      )}
    </div>
  )
}

// Thẻ một đề trong thư viện (LibraryCard chung): dạng bài ở trên, thời lượng ở chân; trạng thái chỉ khi đã luyện
function PromptCard({ p, above, onOpen }: { p: SpeakingPromptView; above: boolean; onOpen: () => void }) {
  const L = useL()
  const lang = useLang()
  const tx = useTx()
  const meta = KIND_META[p.source === 'cadence' ? 'scenario' : p.kind]
  const Icon = meta.icon
  const needsAi = p.source === 'builtin' && (p.kind === 'roleplay' || p.kind === 'real-world')
  return (
    <LibraryCard
      testId={`speaking-prompt-${p.id}`}
      title={promptTitle(p.title)}
      cefr={p.cefr}
      above={above}
      kind={
        <>
          <Icon />
          {tx(meta)}
        </>
      }
      trailing={needsAi ? <Badge tone="accent">AI</Badge> : undefined}
      description={promptDescription(p, lang)}
      meta={
        <span className="inline-flex items-center gap-1">
          <Clock className="size-3.5" />
          {formatClock(p.durationSec)}
          {p.sentences.length > 0 &&
            p.source === 'builtin' &&
            ` · ${L(`${p.sentences.length} sentences`, `${p.sentences.length} câu`)}`}
          {p.scenario && ` · ${L(`${p.scenario.turns.length} turns`, `${p.scenario.turns.length} lượt`)}`}
        </span>
      }
      status={
        p.attempts
          ? {
              label:
                p.bestScore !== null
                  ? L(`Best ${Math.round(p.bestScore * 100)}%`, `Tốt nhất ${Math.round(p.bestScore * 100)}%`)
                  : L(`${p.attempts}× practised`, `Đã luyện ${p.attempts} lần`),
            }
          : null
      }
      onOpen={onOpen}
    />
  )
}

// Thư viện Listening Lab (PLAN UX 4.5): Làm tiếp / Gợi ý theo trình độ nghe → số liệu một dòng → bộ lọc → thẻ bài
import { Clock, Headphones, Play, Search, Wand2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useSafeNavigate } from '@/lib/navigation'
import { CEFR_LEVELS, type Cefr } from '@shared/content'
import {
  AiBadge,
  ContinueCard,
  FavoriteButton,
  LibraryCard,
  LibraryHeader,
  aboveLevel,
  continueLabel,
  pickLibraryItems,
  topicLabel,
} from '@/components/learning'
import { Button, EmptyState, ErrorState, FilterChips, Input, LoadingBlock, Select } from '@/components/ui'
import { SectionTabs } from '@/components/shell/SectionTabs'
import { useL, useTx } from '@/i18n'
import { useApi } from '@/lib/api'
import { useLang } from '@/lib/store'
import type { TrackSummary } from '../../contract'
import { GenerateTrackModal } from '../components/GenerateTrackModal'
import { ACCENT_LABEL, KIND_META, formatDuration, pct } from '../lib/meta'

type StatusFilter = 'all' | 'new' | 'done' | 'favorite' | 'ai'

// Số chặng đã xong (Ý chính, Chép chính tả hoặc Điền từ, Nói đuổi)
const stagesDone = (t: Pick<TrackSummary, 'modesDone'>): number =>
  (t.modesDone.includes('gist') ? 1 : 0) +
  (t.modesDone.includes('dictation') || t.modesDone.includes('gap') ? 1 : 0) +
  (t.modesDone.includes('shadow') ? 1 : 0)

// Trang thư viện Listening Lab
export default function LibraryPage() {
  const L = useL()
  const tx = useTx()
  const navigate = useSafeNavigate()
  const { data, error, loading, reload } = useApi('listening:list', undefined, [])
  const skills = useApi('learner:skills', undefined, [])
  const [status, setStatus] = useState<StatusFilter>('all')
  const [cefr, setCefr] = useState<Cefr | ''>('')
  const [topic, setTopic] = useState('')
  const [accent, setAccent] = useState('')
  const [query, setQuery] = useState('')
  const [genOpen, setGenOpen] = useState(false)

  const level = skills.data?.find((s) => s.skill === 'listening')?.cefr
  const tracks = useMemo(() => data ?? [], [data])
  const topics = useMemo(() => [...new Set(tracks.map((t) => t.topic))].sort((a, b) => a.localeCompare(b)), [tracks])
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return tracks.filter(
      (t) =>
        (!cefr || t.cefr === cefr) &&
        (!topic || t.topic === topic) &&
        (!accent || t.accent === accent) &&
        (!q || t.title.toLowerCase().includes(q) || t.topic.toLowerCase().includes(q)) &&
        (status === 'all' ||
          (status === 'new' && t.attempts === 0) ||
          (status === 'done' && t.attempts > 0) ||
          (status === 'favorite' && t.favorite) ||
          (status === 'ai' && t.source === 'ai')),
    )
  }, [tracks, cefr, topic, accent, query, status])

  const lang = useLang()
  const done = tracks.filter((t) => t.attempts > 0)
  const avgBest = done.length ? done.reduce((s, t) => s + (t.bestAccuracy ?? 0), 0) / done.length : null
  const learner: Cefr = level ?? 'A1'
  // Bài dở: đã xong 1–2 trong 3 chặng; không có thì 1–3 bài chưa nghe hợp trình độ nghe
  const pick = useMemo(
    () =>
      pickLibraryItems(tracks, learner, (t) => {
        const n = stagesDone(t)
        return { cefr: t.cefr, inProgress: n > 0 && n < 3, done: t.attempts > 0 }
      }),
    [tracks, learner],
  )
  const trackMeta = (t: TrackSummary) =>
    pick.mode === 'continue'
      ? L(`${t.cefr} · ${stagesDone(t)}/3 stages done`, `${t.cefr} · đã xong ${stagesDone(t)}/3 chặng`)
      : `${t.cefr} · ${topicLabel(t.topic, lang)} · ~${formatDuration(t.estSeconds)}`
  const [first, ...rest] = pick.items

  return (
    <div data-testid="page-listening">
      <LibraryHeader
        top={<SectionTabs section="skills" />}
        header={{
          icon: <Headphones />,
          title: L('Listening', 'Nghe'),
          subtitle: L(
            'Listening Lab · Listen for the gist, write what you hear, then shadow every line – three stages per track.',
            'Phòng nghe · Nghe ý chính, chép lại những gì nghe được, rồi nói đuổi từng câu – ba chặng cho mỗi bài.',
          ),
          actions: (
            <Button
              icon={<Wand2 className="size-4" />}
              onClick={() => setGenOpen(true)}
              data-testid="listening-generate"
            >
              {L('Create with AI', 'Tạo bài bằng AI')}
            </Button>
          ),
        }}
        continueCard={
          first && (
            <ContinueCard
              label={continueLabel(pick.mode, learner, lang)}
              title={first.title}
              meta={trackMeta(first)}
              action={pick.mode === 'continue' ? L('Keep listening', 'Nghe tiếp') : L('Listen to this', 'Nghe bài này')}
              icon={<Play className="size-4" />}
              onAction={() => navigate(`/listening/${first.id}`)}
              more={rest.map((t) => ({
                key: t.id,
                title: t.title,
                meta: trackMeta(t),
                onOpen: () => navigate(`/listening/${t.id}`),
              }))}
              testId="listening-continue"
            />
          )
        }
        stats={
          data
            ? [
                { label: L('Listening level', 'Trình độ nghe'), value: level ?? '—' },
                { label: L('Practised', 'Đã luyện'), value: `${done.length}/${tracks.length}` },
                { label: L('Average best score', 'Điểm cao nhất trung bình'), value: pct(avgBest) },
              ]
            : undefined
        }
        listTitle={data && !error ? L('All tracks', 'Tất cả bài nghe') : undefined}
        filter={
          data && !error
            ? {
                search: (
                  <div className="relative min-w-48 flex-1">
                    <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-faint" />
                    <Input
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      placeholder={L('Search tracks…', 'Tìm bài nghe…')}
                      className="pl-9"
                      aria-label={L('Search tracks', 'Tìm bài nghe')}
                    />
                  </div>
                ),
                chips: (
                  <FilterChips<StatusFilter>
                    value={status}
                    onChange={setStatus}
                    items={[
                      { value: 'all', label: L('All', 'Tất cả'), count: tracks.length },
                      { value: 'new', label: L('New', 'Chưa nghe') },
                      { value: 'done', label: L('Done', 'Đã nghe'), count: done.length },
                      { value: 'favorite', label: L('Favourites', 'Yêu thích') },
                      { value: 'ai', label: 'AI' },
                    ]}
                  />
                ),
                selects: [
                  <Select
                    key="s0"
                    value={cefr}
                    onChange={(e) => setCefr(e.target.value as Cefr | '')}
                    aria-label={L('Level', 'Trình độ')}
                  >
                    <option value="">{L('All levels', 'Mọi trình độ')}</option>
                    {CEFR_LEVELS.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </Select>,
                  <Select
                    key="s1"
                    value={topic}
                    onChange={(e) => setTopic(e.target.value)}
                    aria-label={L('Topic', 'Chủ đề')}
                  >
                    <option value="">{L('All topics', 'Mọi chủ đề')}</option>
                    {topics.map((t) => (
                      <option key={t} value={t}>
                        {topicLabel(t, lang)}
                      </option>
                    ))}
                  </Select>,
                  <Select
                    key="s2"
                    value={accent}
                    onChange={(e) => setAccent(e.target.value)}
                    aria-label={L('Accent', 'Giọng')}
                  >
                    <option value="">{L('All accents', 'Mọi giọng')}</option>
                    {Object.entries(ACCENT_LABEL).map(([k, v]) => (
                      <option key={k} value={k}>
                        {tx(v)}
                      </option>
                    ))}
                  </Select>,
                ],
              }
            : undefined
        }
      />

      {loading && !data ? (
        <LoadingBlock rows={4} />
      ) : error ? (
        <ErrorState error={error} onRetry={reload} />
      ) : (
        <>
          {filtered.length === 0 ? (
            <EmptyState
              icon={<Headphones />}
              title={L('No tracks match these filters', 'Không có bài nghe phù hợp')}
              body={L('Clear a filter or create a new track with AI.', 'Bỏ bớt bộ lọc hoặc tạo bài mới bằng AI.')}
              action={
                <Button
                  variant="secondary"
                  onClick={() => (setStatus('all'), setCefr(''), setTopic(''), setAccent(''), setQuery(''))}
                >
                  {L('Clear filters', 'Xóa bộ lọc')}
                </Button>
              }
            />
          ) : (
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {filtered.map((t) => (
                <TrackCard
                  key={t.id}
                  track={t}
                  above={!!level && aboveLevel(t.cefr, level)}
                  onOpen={() => navigate(`/listening/${t.id}`)}
                />
              ))}
            </div>
          )}
        </>
      )}

      <GenerateTrackModal
        open={genOpen}
        onClose={() => setGenOpen(false)}
        defaultLevel={level ?? 'A2'}
        onCreated={(t) => {
          setGenOpen(false)
          void reload()
          navigate(`/listening/${t.id}`)
        }}
      />
    </div>
  )
}

// Thẻ một bài nghe (LibraryCard chung): chủ đề viết đúng kiểu, thông số ở chân thẻ; trạng thái chỉ khi đã luyện
function TrackCard({ track: t, above, onOpen }: { track: TrackSummary; above: boolean; onOpen: () => void }) {
  const L = useL()
  const tx = useTx()
  const lang = useLang()
  const Kind = KIND_META[t.kind].icon
  const n = stagesDone(t)
  return (
    <LibraryCard
      testId={`listening-track-${t.id}`}
      title={t.title}
      cefr={t.cefr}
      above={above}
      kind={
        <>
          <Kind />
          {tx(KIND_META[t.kind])} · {tx(ACCENT_LABEL[t.accent])}
          {t.source === 'ai' && <AiBadge estimated={false} />}
        </>
      }
      description={topicLabel(t.topic, lang)}
      meta={
        <span className="inline-flex items-center gap-1">
          <Clock className="size-3.5" />~{formatDuration(t.estSeconds)} ·{' '}
          {L(`${t.lineCount} lines`, `${t.lineCount} câu`)}
        </span>
      }
      status={
        t.attempts === 0
          ? null
          : n > 0 && n < 3
            ? { label: L(`${n}/3 stages`, `Đã xong ${n}/3 chặng`), tone: 'accent' }
            : { label: L(`Best ${pct(t.bestAccuracy)}`, `Tốt nhất ${pct(t.bestAccuracy)}`), tone: 'success' }
      }
      trailing={<FavoriteButton kind="listening" refId={t.id} title={t.title} />}
      onOpen={onOpen}
    />
  )
}

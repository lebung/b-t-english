// Thư viện phòng nghe: bài có sẵn và bài AI, thống kê, tìm kiếm, bộ lọc, tạo bài bằng AI
import { Headphones, Wand2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { z } from 'zod'
import { CEFR_LEVELS, ListeningTrackSchema, type Cefr, type ListeningTrack } from '@shared/content'
import { aboveLevel, continueLabel, pickLibraryItems, topicLabel } from '@shared/library'
import { needsNetwork, useOnline } from '@shared/useOnline'
import { ContinueCard, LibraryHeader, LibraryRow, type RowStatus } from '../../../components/Library'
import { usePageTitle } from '../../../components/Page'
import { Button, Empty, Input, ListCard, Notice, Segmented, Sheet, cx } from '../../../components/ui'
import { aiErrorText, askAi } from '../../../lib/ai'
import { formatDuration, pct, skillLevel } from '../../../lib/en-media/common'
import {
  ACCENT_LABEL,
  KIND_LABEL,
  TOPIC_IDEAS,
  saveAiTrack,
  trackLibrary,
  type TrackSummary,
} from '../../../lib/en-media/listening'
import { FavoriteButton } from '../../../lib/en-media/parts'
import { client, kv, useApp } from '../../../store'
import { useAiTracks } from './hooks'

type Status = 'all' | 'new' | 'done' | 'favorite' | 'ai'

const STATUS: [Status, string][] = [
  ['all', 'Tất cả'],
  ['new', 'Chưa nghe'],
  ['done', 'Đã nghe'],
  ['favorite', 'Yêu thích'],
  ['ai', 'Do AI tạo'],
]

const SELECT =
  'h-11 w-full min-w-0 rounded-control border border-line bg-surface-2 px-2 text-body-lg text-text outline-none focus:border-accent'

export default function ListeningLibrary() {
  usePageTitle('Phòng nghe', { back: '/learn' })
  // Tạo bài cần AI: ngoại tuyến thì khóa nút và ghi lý do (PLAN 3.7)
  const net = needsNetwork(useOnline())
  const navigate = useNavigate()
  const cache = useApp((s) => s.cache)
  const [ai, setAi] = useAiTracks()
  const tracks = useMemo(() => trackLibrary(cache, ai), [cache, ai])
  const level = skillLevel(cache, 'listening').cefr
  const [status, setStatus] = useState<Status>('all')
  const [cefr, setCefr] = useState<Cefr | ''>('')
  const [topic, setTopic] = useState('')
  const [accent, setAccent] = useState('')
  const [query, setQuery] = useState('')
  const [genOpen, setGenOpen] = useState(false)

  const topics = useMemo(() => [...new Set(tracks.map((t) => t.topic))].sort((a, b) => a.localeCompare(b)), [tracks])
  const q = query.trim().toLowerCase()
  const filtered = tracks.filter(
    (t) =>
      (!cefr || t.cefr === cefr) &&
      (!topic || t.topic === topic) &&
      (!accent || t.accent === accent) &&
      (!q || `${t.title} ${t.topic} ${topicLabel(t.topic)}`.toLowerCase().includes(q)) &&
      (status === 'all' ||
        (status === 'new' && t.attempts === 0) ||
        (status === 'done' && t.attempts > 0) ||
        (status === 'favorite' && t.favorite) ||
        (status === 'ai' && t.source === 'ai')),
  )
  const done = tracks.filter((t) => t.attempts > 0)
  const avgBest = done.length ? done.reduce((s, t) => s + (t.bestAccuracy ?? 0), 0) / done.length : null
  // Bài dở (đã nghe mà chưa xong ba chặng) trước, rồi bài chưa nghe hợp trình độ (PLAN UX 4.5)
  const pick = useMemo(
    () =>
      pickLibraryItems(
        [...tracks].sort((a, b) => (b.lastAt ?? '').localeCompare(a.lastAt ?? '')),
        level,
        (t) => ({ cefr: t.cefr, inProgress: t.attempts > 0 && stagesDone(t) < 3, done: t.attempts > 0 }),
      ),
    [tracks, level],
  )
  const filterCount = [cefr, topic, accent].filter(Boolean).length
  const clear = () => {
    setStatus('all')
    setCefr('')
    setTopic('')
    setAccent('')
    setQuery('')
  }
  const [first, ...rest] = pick.items
  const open = (id: string) => navigate(`/listening/${id}`)

  return (
    <div className="space-y-3">
      <LibraryHeader
        continueCard={
          first && (
            <ContinueCard
              label={continueLabel(pick.mode, level)}
              title={first.title}
              meta={trackMeta(first)}
              action={pick.mode === 'continue' ? `Nghe tiếp · chặng ${stagesDone(first) + 1}/3` : 'Bắt đầu nghe'}
              icon={<Headphones className="size-5" />}
              onAction={() => open(first.id)}
              more={rest
                .slice(0, 2)
                .map((t) => ({ key: t.id, title: t.title, meta: trackMeta(t), onOpen: () => open(t.id) }))}
              testId="listening-continue"
            />
          )
        }
        stats={[
          { label: 'Trình độ nghe', value: level, tone: 'accent' },
          { label: 'Đã luyện', value: `${done.length}/${tracks.length}` },
          { label: 'Điểm trung bình', value: pct(avgBest) },
        ]}
        search={{ value: query, onChange: setQuery, placeholder: 'Tìm bài nghe…', label: 'Tìm bài nghe' }}
        filter={{
          title: 'Lọc bài nghe',
          active: filterCount > 0,
          count: filterCount,
          onClear: () => {
            setCefr('')
            setTopic('')
            setAccent('')
          },
          resultText: `Xem ${filtered.length} bài`,
          testId: 'listening-filter',
          children: (
            <>
              <label className="block">
                <span className="mb-1.5 block text-footnote text-muted">Trình độ</span>
                <select value={cefr} onChange={(e) => setCefr(e.target.value as Cefr | '')} className={SELECT}>
                  <option value="">Mọi trình độ</option>
                  {CEFR_LEVELS.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="mb-1.5 block text-footnote text-muted">Chủ đề</span>
                <select value={topic} onChange={(e) => setTopic(e.target.value)} className={SELECT}>
                  <option value="">Mọi chủ đề</option>
                  {topics.map((t) => (
                    <option key={t} value={t}>
                      {topicLabel(t)}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="mb-1.5 block text-footnote text-muted">Giọng</span>
                <select value={accent} onChange={(e) => setAccent(e.target.value)} className={SELECT}>
                  <option value="">Mọi giọng</option>
                  {Object.entries(ACCENT_LABEL).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v.vi}
                    </option>
                  ))}
                </select>
              </label>
            </>
          ),
        }}
        chips={{
          value: status,
          options: STATUS.map(([value, label]) => ({ value, label })),
          onChange: setStatus,
          label: 'Trạng thái',
        }}
        listTitle={`Bài nghe (${filtered.length})`}
        listNote={net.note}
        listAction={
          <Button
            variant="ghost"
            size="sm"
            icon={<Wand2 className="size-4" />}
            onClick={() => setGenOpen(true)}
            disabled={net.disabled}
            title={net.title}
            data-testid="listening-generate"
          >
            Tạo bằng AI
          </Button>
        }
      />

      {filtered.length === 0 ? (
        <Empty
          icon={<Headphones className="size-8" />}
          action={
            <Button variant="secondary" onClick={clear}>
              Xóa bộ lọc
            </Button>
          }
        >
          Không có bài nghe phù hợp. Bỏ bớt bộ lọc hoặc tạo bài mới bằng AI.
        </Empty>
      ) : (
        <ListCard>
          {filtered.map((t) => (
            <LibraryRow
              key={t.id}
              title={t.title}
              cefr={t.cefr}
              above={aboveLevel(t.cefr, level)}
              meta={trackMeta(t)}
              status={trackStatus(t)}
              onOpen={() => open(t.id)}
              trailing={<FavoriteButton kind="listening" refId={t.id} title={t.title} />}
              testId={`listening-track-${t.id}`}
            />
          ))}
        </ListCard>
      )}
      <p className="px-1 text-caption text-muted">
        Mỗi bài có ba chặng: nghe ý chính, chép lại những gì nghe được, rồi nói đuổi từng câu.
      </p>

      <GenerateSheet
        open={genOpen}
        level={level}
        onClose={() => setGenOpen(false)}
        onCreated={(track) => {
          const userId = useApp.getState().userId
          if (userId) setAi(saveAiTrack(kv, userId, track, new Date()))
          setGenOpen(false)
          navigate(`/listening/${track.id}`)
        }}
      />
    </div>
  )
}

// Số chặng đã xong (Ý chính, Chép chính tả hoặc Điền từ, Nói đuổi)
const stagesDone = (t: TrackSummary) =>
  (['gist', 'dictation', 'shadow'] as const).filter(
    (m) => t.modesDone.includes(m) || (m === 'dictation' && t.modesDone.includes('gap')),
  ).length

// Dòng phụ của một bài: chủ đề (tiếng Việt, không viết hoa từng chữ) · dạng · giọng · thời lượng
const trackMeta = (t: TrackSummary) =>
  [
    topicLabel(t.topic),
    KIND_LABEL[t.kind],
    ACCENT_LABEL[t.accent].vi,
    `~${formatDuration(t.estSeconds)}`,
    t.source === 'ai' ? 'AI' : '',
  ]
    .filter(Boolean)
    .join(' · ')

// Trạng thái chỉ hiện khi đã luyện: đủ ba chặng thì điểm tốt nhất, chưa đủ thì số chặng
function trackStatus(t: TrackSummary): RowStatus | null {
  if (t.attempts === 0) return null
  const n = stagesDone(t)
  if (n < 3) return { label: `Xong ${n}/3 chặng`, tone: 'accent' }
  return { label: t.bestAccuracy === null ? 'Đã xong' : `Tốt nhất ${pct(t.bestAccuracy)}`, tone: 'success' }
}

const TrackResult = z.object({ track: ListeningTrackSchema })

// Bảng tạo bài nghe bằng AI (server task listening.generate)
function GenerateSheet({
  open,
  level,
  onClose,
  onCreated,
}: {
  open: boolean
  level: Cefr
  onClose: () => void
  onCreated: (t: ListeningTrack) => void
}) {
  const [cefr, setCefr] = useState<Cefr>(level)
  const [topic, setTopic] = useState('')
  const [accent, setAccent] = useState<ListeningTrack['accent']>('en-US')
  const [kind, setKind] = useState<ListeningTrack['kind']>('dialogue')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const create = async () => {
    setPending(true)
    setError(null)
    try {
      const res = await askAi(client, 'listening.generate', { cefr, topic: topic.trim(), accent, kind }, TrackResult)
      onCreated({ ...res.track, cefr, accent, kind })
    } catch (e) {
      setError(aiErrorText(e))
    } finally {
      setPending(false)
    }
  }

  return (
    <Sheet open={open} onClose={() => !pending && onClose()} title="Tạo bài nghe mới">
      <div className="space-y-3">
        <p className="text-body text-muted">
          AI soạn một kịch bản mới kèm bản dịch, câu hỏi và từ vựng chính, được kiểm tra tự động. Bài AI tạo trên điện
          thoại được lưu trên máy này (kết quả luyện vẫn đồng bộ).
        </p>
        <Input
          label="Chủ đề"
          value={topic}
          maxLength={60}
          onChange={(e) => setTopic(e.target.value)}
          placeholder="ví dụ: thuê nhà"
        />
        <div className="flex flex-wrap gap-1.5">
          {TOPIC_IDEAS.map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTopic(t)}
              className={cx(
                'min-h-11 rounded-full border px-3 text-body',
                topic === t ? 'border-accent bg-accent/15 text-accent' : 'border-line text-muted',
              )}
            >
              {t}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-2">
          <label className="block">
            <span className="mb-1.5 block text-footnote text-muted">Trình độ</span>
            <select value={cefr} onChange={(e) => setCefr(e.target.value as Cefr)} className={SELECT}>
              {CEFR_LEVELS.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="mb-1.5 block text-footnote text-muted">Giọng</span>
            <select
              value={accent}
              onChange={(e) => setAccent(e.target.value as ListeningTrack['accent'])}
              className={SELECT}
            >
              {Object.entries(ACCENT_LABEL).map(([k, v]) => (
                <option key={k} value={k}>
                  {v.vi}
                </option>
              ))}
            </select>
          </label>
        </div>
        <Segmented
          value={kind}
          onChange={setKind}
          options={(Object.keys(KIND_LABEL) as ListeningTrack['kind'][]).map((k) => ({
            value: k,
            label: KIND_LABEL[k],
          }))}
        />
        {error && <Notice tone="danger">{error}</Notice>}
        <Button
          variant="primary"
          className="w-full"
          loading={pending}
          disabled={topic.trim().length < 2}
          icon={<Wand2 className="size-4" />}
          onClick={() => void create()}
          data-testid="listening-generate-submit"
        >
          {pending ? 'Đang soạn…' : 'Tạo bài'}
        </Button>
      </div>
    </Sheet>
  )
}

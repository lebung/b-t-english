// Thư viện phòng nghe: bài có sẵn và bài AI, thống kê, tìm kiếm, bộ lọc, tạo bài bằng AI
import { Clock, Headphones, Search, Wand2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { z } from 'zod'
import { CEFR_LEVELS, ListeningTrackSchema, type Cefr, type ListeningTrack } from '@shared/content'
import { usePageTitle } from '../../../components/Page'
import { Button, Card, Chip, Empty, Input, Notice, Segmented, Sheet, Stat, cx } from '../../../components/ui'
import { aiErrorText, askAi } from '../../../lib/ai'
import { formatDuration, pct, skillLevel } from '../../../lib/en-media/common'
import {
  ACCENT_LABEL,
  KIND_LABEL,
  MODE_LABEL,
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
  'h-11 w-full min-w-0 rounded-control border border-line bg-surface-2 px-2 text-base text-text outline-none focus:border-accent'

export default function ListeningLibrary() {
  usePageTitle('Phòng nghe', { back: '/learn' })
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
      (!q || t.title.toLowerCase().includes(q) || t.topic.toLowerCase().includes(q)) &&
      (status === 'all' ||
        (status === 'new' && t.attempts === 0) ||
        (status === 'done' && t.attempts > 0) ||
        (status === 'favorite' && t.favorite) ||
        (status === 'ai' && t.source === 'ai')),
  )
  const done = tracks.filter((t) => t.attempts > 0)
  const avgBest = done.length ? done.reduce((s, t) => s + (t.bestAccuracy ?? 0), 0) / done.length : null
  const recommended = tracks.find((t) => t.attempts === 0 && t.cefr === level)
  const clear = () => {
    setStatus('all')
    setCefr('')
    setTopic('')
    setAccent('')
    setQuery('')
  }

  return (
    <div className="space-y-3">
      <Card>
        <p className="text-sm text-muted">
          Ba chặng cho mỗi bài: nghe ý chính, chép lại những gì nghe được, rồi nói đuổi từng câu.
        </p>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <Stat label="Bài nghe" value={tracks.length} hint={`${ai.length} bài do AI tạo`} />
          <Stat label="Đã luyện" value={`${done.length}/${tracks.length}`} />
          <Stat label="Điểm cao nhất TB" value={pct(avgBest)} />
          <Stat label="Trình độ nghe" value={level} />
        </div>
        {recommended && (
          <Button variant="primary" className="mt-3 w-full" onClick={() => navigate(`/listening/${recommended.id}`)}>
            <span className="truncate">Gợi ý: {recommended.title}</span>
          </Button>
        )}
        <Button
          className="mt-2 w-full"
          icon={<Wand2 className="size-4" />}
          onClick={() => setGenOpen(true)}
          data-testid="listening-generate"
        >
          Tạo bài nghe bằng AI
        </Button>
      </Card>

      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
        {STATUS.map(([v, label]) => (
          <button
            key={v}
            type="button"
            onClick={() => setStatus(v)}
            className={cx(
              'min-h-11 shrink-0 rounded-full border px-3 text-sm',
              status === v ? 'border-accent bg-accent/15 font-semibold text-accent' : 'border-line text-muted',
            )}
          >
            {label}
          </button>
        ))}
      </div>
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-faint" />
        <Input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Tìm bài nghe…"
          aria-label="Tìm bài nghe"
          className="pl-9"
        />
      </div>
      <div className="grid grid-cols-3 gap-2">
        <select
          value={cefr}
          onChange={(e) => setCefr(e.target.value as Cefr | '')}
          className={SELECT}
          aria-label="Trình độ"
        >
          <option value="">Mọi trình độ</option>
          {CEFR_LEVELS.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
        <select value={topic} onChange={(e) => setTopic(e.target.value)} className={SELECT} aria-label="Chủ đề">
          <option value="">Chủ đề</option>
          {topics.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>
        <select value={accent} onChange={(e) => setAccent(e.target.value)} className={SELECT} aria-label="Giọng">
          <option value="">Giọng</option>
          {Object.entries(ACCENT_LABEL).map(([k, v]) => (
            <option key={k} value={k}>
              {v.vi}
            </option>
          ))}
        </select>
      </div>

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
        <div className="space-y-2">
          {filtered.map((t) => (
            <TrackCard key={t.id} t={t} onOpen={() => navigate(`/listening/${t.id}`)} />
          ))}
        </div>
      )}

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

// Thẻ một bài nghe
function TrackCard({ t, onOpen }: { t: TrackSummary; onOpen: () => void }) {
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onOpen}
      onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), onOpen())}
      className="rounded-card border border-line bg-surface p-3 shadow-card active:bg-surface-2"
      data-testid={`listening-track-${t.id}`}
    >
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1">
            <Chip tone="accent">{t.cefr}</Chip>
            <Chip>{ACCENT_LABEL[t.accent].short}</Chip>
            <Chip>{KIND_LABEL[t.kind]}</Chip>
            {t.source === 'ai' && <Chip>AI</Chip>}
          </div>
          <h3 className="mt-1 font-semibold leading-snug">{t.title}</h3>
          <p className="text-sm capitalize text-muted">{t.topic}</p>
        </div>
        <FavoriteButton kind="listening" refId={t.id} title={t.title} />
      </div>
      <div className="mt-2 flex items-center gap-3 text-caption text-faint">
        <span className="inline-flex items-center gap-1">
          <Clock className="size-3.5" />~{formatDuration(t.estSeconds)}
        </span>
        <span>{t.lineCount} câu</span>
        <span>{t.wordCount} từ</span>
        <span className={cx('ml-auto text-sm font-semibold', t.bestAccuracy === null ? 'text-faint' : 'text-text')}>
          {pct(t.bestAccuracy)}
        </span>
      </div>
      <div className="mt-2 flex flex-wrap gap-1">
        {(['gist', 'dictation', 'shadow'] as const).map((m) => {
          const ok = t.modesDone.includes(m) || (m === 'dictation' && t.modesDone.includes('gap'))
          return (
            <Chip key={m} tone={ok ? 'success' : 'neutral'}>
              {MODE_LABEL[m]}
            </Chip>
          )
        })}
      </div>
    </div>
  )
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
        <p className="text-sm text-muted">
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
                'min-h-11 rounded-full border px-3 text-sm',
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

// Trang một bài nghe: thanh phát, ba chặng luyện (ý chính → chép chính tả/điền từ → nói đuổi), lịch sử
import {
  Check,
  Clock,
  Ear,
  Gauge,
  History,
  Mic,
  Pause,
  PenLine,
  Play,
  Repeat,
  RotateCcw,
  SkipBack,
  SkipForward,
  Trash2,
} from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import type { ListeningTrack } from '@shared/content'
import { usePageTitle } from '../../../components/Page'
import { Button, Card, Chip, cx, NotFoundState, Sheet } from '../../../components/ui'
import { favoriteRefs, formatDuration, pct } from '../../../lib/en-media/common'
import {
  ACCENT_LABEL,
  KIND_LABEL,
  MODE_LABEL,
  deleteAiTrack,
  findTrack,
  firstStage,
  listeningHistory,
  summarize,
  type StoredTrack,
} from '../../../lib/en-media/listening'
import { FavoriteButton, IconBtn } from '../../../lib/en-media/parts'
import { useStopSpeechOnLeave } from '../../../lib/media'
import { kv, useApp } from '../../../store'
import { DictationStage } from './Dictation'
import { GistStage } from './Gist'
import { SPEED_MAX, SPEED_MIN, useAiTracks, useTrackPlayer, type TrackPlayer } from './hooks'
import { ShadowStage } from './Shadow'

type Stage = 'gist' | 'dictation' | 'shadow'

export default function TrackPage() {
  const { id = '' } = useParams()
  const [ai, setAi] = useAiTracks()
  const found = findTrack(id, ai)
  usePageTitle(found?.track.title ?? 'Bài nghe', { focus: !!found, back: '/listening' })
  if (!found)
    return (
      <NotFoundState
        message="Bài nghe do AI tạo chỉ có trên máy đã tạo ra nó."
        backTo="/listening"
        backLabel="Về Phòng nghe"
      />
    )
  return <TrackView key={found.track.id} stored={found} onDeleted={setAi} />
}

function TrackView({ stored, onDeleted }: { stored: StoredTrack; onDeleted: (next: StoredTrack[]) => void }) {
  useStopSpeechOnLeave()
  const navigate = useNavigate()
  const cache = useApp((s) => s.cache)
  const { track } = stored
  const history = useMemo(() => listeningHistory(cache, track.id), [cache, track.id])
  const summary = useMemo(() => summarize(stored, history, favoriteRefs(cache, 'listening')), [stored, history, cache])
  const player = useTrackPlayer(track)
  const [stage, setStage] = useState<Stage>(() => firstStage(summary.modesDone))
  const [confirmDelete, setConfirmDelete] = useState(false)

  useEffect(() => player.stop, [stage, player.stop])

  const doneMark = (s: Stage) =>
    s === 'dictation' ? summary.modesDone.some((m) => m === 'dictation' || m === 'gap') : summary.modesDone.includes(s)

  const remove = () => {
    const userId = useApp.getState().userId
    if (userId) onDeleted(deleteAiTrack(kv, userId, track.id))
    navigate('/listening', { replace: true })
  }

  return (
    <div className="space-y-3">
      <div className="flex items-start gap-1">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1">
            <Chip tone="accent">{track.cefr}</Chip>
            <Chip>{ACCENT_LABEL[track.accent].vi}</Chip>
            <Chip>{KIND_LABEL[track.kind]}</Chip>
            <Chip>
              <Clock className="size-3" />~{formatDuration(summary.estSeconds)}
            </Chip>
            {stored.source === 'ai' && <Chip>AI</Chip>}
          </div>
          <p className="mt-1 text-sm capitalize text-muted">
            {track.topic} · {track.speakers.map((s) => s.name).join(', ')}
          </p>
        </div>
        <FavoriteButton kind="listening" refId={track.id} title={track.title} />
        {stored.source === 'ai' && (
          <IconBtn label="Xóa bài do AI tạo" onClick={() => setConfirmDelete(true)}>
            <Trash2 className="size-5" />
          </IconBtn>
        )}
      </div>

      <div className="sticky top-0 z-20 -mx-4 bg-bg px-4 py-1">
        <PlayerBar track={track} player={player} />
      </div>

      <div className="grid grid-cols-3 gap-1 rounded-control border border-line bg-surface-2 p-0.5" role="tablist">
        {(
          [
            ['gist', '1. Ý chính', Ear],
            ['dictation', '2. Chép', PenLine],
            ['shadow', '3. Nói đuổi', Mic],
          ] as const
        ).map(([s, label, Icon]) => (
          <button
            key={s}
            role="tab"
            aria-selected={stage === s}
            onClick={() => setStage(s)}
            className={cx(
              'flex h-11 min-w-0 items-center justify-center gap-1 rounded-control px-1 text-sm',
              stage === s ? 'bg-surface font-semibold text-text shadow-card ring-1 ring-line-strong' : 'text-muted',
            )}
          >
            <Icon className="size-4 shrink-0" />
            <span className="truncate">{label}</span>
            {doneMark(s) && <Check className="size-3.5 shrink-0 text-success" aria-label="đã làm" />}
          </button>
        ))}
      </div>

      {stage === 'gist' && <GistStage track={track} player={player} onNext={() => setStage('dictation')} />}
      {stage === 'dictation' && <DictationStage track={track} player={player} onNext={() => setStage('shadow')} />}
      {stage === 'shadow' && <ShadowStage track={track} player={player} />}

      {history.length > 0 && (
        <Card padding="sm">
          <h3 className="mb-1 flex items-center gap-1.5 text-sm font-semibold text-muted">
            <History className="size-4" /> Lịch sử luyện
          </h3>
          <ul className="divide-y divide-line text-sm">
            {history.slice(0, 20).map((h) => (
              <li key={h.key} className="flex items-center gap-2 py-2">
                <span className="w-24 shrink-0 text-caption text-muted">
                  {new Date(h.createdAt).toLocaleString('vi-VN', {
                    day: 'numeric',
                    month: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </span>
                <span className="min-w-0 flex-1 truncate">{MODE_LABEL[h.mode]}</span>
                <span className="font-mono text-caption text-muted">
                  {h.correct}/{h.total}
                </span>
                <span className="w-11 text-right font-semibold">{pct(h.accuracy)}</span>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Sheet open={confirmDelete} onClose={() => setConfirmDelete(false)} title="Xóa bài nghe này?">
        <p className="text-sm text-muted">Kịch bản do AI tạo sẽ bị xóa khỏi máy này. Lịch sử luyện tập vẫn được giữ.</p>
        <div className="mt-4 grid grid-cols-2 gap-2">
          <Button onClick={() => setConfirmDelete(false)}>Huỷ</Button>
          <Button variant="danger" icon={<Trash2 className="size-4" />} onClick={remove}>
            Xóa
          </Button>
        </div>
      </Sheet>
    </div>
  )
}

// Thanh điều khiển phát: câu trước/sau, phát cả bài/dừng, nghe lại câu, lặp câu, tốc độ
function PlayerBar({ track, player }: { track: ListeningTrack; player: TrackPlayer }) {
  const cur = player.current ?? 0
  const total = track.lines.length
  const speaker = track.speakers.find((s) => s.id === track.lines[cur]?.speaker)
  return (
    <div className="rounded-card border border-line bg-surface-2 px-2 py-1" data-testid="listening-player">
      <div className="flex items-center">
        <IconBtn label="Câu trước" onClick={() => void player.playLine(Math.max(0, cur - 1))} disabled={cur === 0}>
          <SkipBack className="size-5" />
        </IconBtn>
        <button
          type="button"
          onClick={() =>
            player.playing
              ? player.stop()
              : player.playAll(player.current !== null && player.current < total - 1 ? player.current : 0)
          }
          aria-label={player.playing ? 'Dừng' : 'Phát cả bài'}
          className="flex size-12 shrink-0 items-center justify-center rounded-full bg-accent text-accent-ink active:opacity-80"
          data-testid="listening-play-all"
        >
          {player.playing ? <Pause className="size-5" /> : <Play className="ml-0.5 size-5" />}
        </button>
        <IconBtn
          label="Câu sau"
          onClick={() => void player.playLine(Math.min(total - 1, cur + 1))}
          disabled={cur >= total - 1}
        >
          <SkipForward className="size-5" />
        </IconBtn>
        <IconBtn label="Nghe lại câu" onClick={() => void player.playLine(cur)}>
          <RotateCcw className="size-5" />
        </IconBtn>
        <IconBtn
          label={player.loop ? 'Lặp câu: bật' : 'Lặp câu: tắt'}
          active={player.loop}
          className={player.loop ? 'bg-accent/15' : undefined}
          onClick={() => player.setLoop(!player.loop)}
        >
          <Repeat className="size-5" />
        </IconBtn>
        <div className="min-w-0 flex-1 text-right text-caption tabular-nums text-muted">
          Câu {player.current === null ? '–' : cur + 1}/{total}
          {speaker && player.current !== null && track.speakers.length > 1 && (
            <span className="block truncate text-faint">{speaker.name}</span>
          )}
        </div>
      </div>
      <label className="flex min-h-11 items-center gap-2 px-1 text-sm text-muted">
        <Gauge className="size-4 shrink-0" />
        <span className="sr-only">Tốc độ</span>
        <input
          type="range"
          min={SPEED_MIN}
          max={SPEED_MAX}
          step={0.05}
          value={player.speed}
          onChange={(e) => player.setSpeed(Number(e.target.value))}
          className="min-w-0 flex-1 accent-[var(--accent)]"
          aria-label="Tốc độ đọc"
        />
        <span className="w-12 text-right font-mono text-caption tabular-nums">{player.speed.toFixed(2)}×</span>
      </label>
    </div>
  )
}

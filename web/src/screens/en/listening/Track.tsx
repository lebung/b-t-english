// Trang một bài nghe: trình phát dock dính đáy, ba chặng luyện (ý chính → chép chính tả/điền từ → nói đuổi), lịch sử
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
  SkipForward,
  Trash2,
} from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import type { ListeningTrack } from '@shared/content'
import { topicLabel } from '@shared/library'
import { usePageTitle } from '../../../components/Page'
import { ActionBar, Button, Card, Chip, cx, NotFoundState, Sheet } from '../../../components/ui'
import { nextSpeed, playerLineLabel, speedLabel } from '@shared/player'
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
import { useAiTracks, useTrackPlayer, type TrackPlayer } from './hooks'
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
  // Câu mà chặng Chép / Nói đuổi đang làm: dock phát đúng câu đó
  const [line, setLine] = useState<number | null>(null)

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
          <p className="mt-1 text-body text-muted">
            {topicLabel(track.topic)} · {track.speakers.map((s) => s.name).join(', ')}
          </p>
        </div>
        <FavoriteButton kind="listening" refId={track.id} title={track.title} />
        {stored.source === 'ai' && (
          <IconBtn label="Xóa bài do AI tạo" onClick={() => setConfirmDelete(true)}>
            <Trash2 className="size-5" />
          </IconBtn>
        )}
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
              'flex h-11 min-w-0 items-center justify-center gap-1 rounded-control px-1 text-body',
              stage === s ? 'bg-surface font-semibold text-text shadow-card ring-1 ring-line-strong' : 'text-muted',
            )}
          >
            <Icon className="size-4 shrink-0 max-[359px]:hidden" aria-hidden />
            <span className="truncate">{label}</span>
            {doneMark(s) && <Check className="size-3.5 shrink-0 text-success" aria-label="đã làm" />}
          </button>
        ))}
      </div>

      {stage === 'gist' && <GistStage track={track} player={player} onNext={() => setStage('dictation')} />}
      {stage === 'dictation' && (
        <DictationStage track={track} player={player} onNext={() => setStage('shadow')} onLine={setLine} />
      )}
      {stage === 'shadow' && <ShadowStage track={track} player={player} onLine={setLine} />}

      <PlayerDock track={track} player={player} line={stage === 'gist' ? null : line} />

      {history.length > 0 && (
        <Card padding="sm">
          <h3 className="mb-1 flex items-center gap-1.5 text-body font-semibold text-muted">
            <History className="size-4" /> Lịch sử luyện
          </h3>
          <ul className="divide-y divide-line text-body">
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
        <p className="text-body text-muted">
          Kịch bản do AI tạo sẽ bị xóa khỏi máy này. Lịch sử luyện tập vẫn được giữ.
        </p>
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

// Trình phát dạng dock dính đáy (PLAN UX 4.6, p-en-a-04): nằm ngay trên ActionBar của chặng, trong tầm ngón cái.
// Tự do (chặng Ý chính): tốc độ · nghe lại câu · phát/dừng cả bài · câu sau · lặp câu.
// Gắn vào một câu (chặng Chép, Nói đuổi): nút giữa phát/dừng đúng câu đang làm, không nhảy câu.
function PlayerDock({ track, player, line }: { track: ListeningTrack; player: TrackPlayer; line: number | null }) {
  const cur = line ?? player.current ?? 0
  const total = track.lines.length
  const speaker = track.speakers.find((s) => s.id === track.lines[cur]?.speaker)
  const playingHere = player.playing && (line === null || player.current === line)
  const toggle = () => {
    if (playingHere) return player.stop()
    if (line !== null) return void player.playLine(line)
    player.playAll(player.current !== null && player.current < total - 1 ? player.current : 0)
  }
  const playLabel = playingHere ? 'Dừng' : line !== null ? `Nghe câu ${line + 1}` : 'Phát cả bài'
  return (
    <ActionBar className="order-first block py-1.5">
      <div data-testid="listening-player">
        {line === null && (
          <p className="truncate text-center text-caption tabular-nums text-muted" data-testid="listening-position">
            {playerLineLabel(player.current, total)}
            {speaker && player.current !== null && track.speakers.length > 1 && ` · ${speaker.name}`}
          </p>
        )}
        {/* Cỡ chữ lớn ở màn hẹp (PLAN UX 6.5): bốn nút tròn về 48px, nút tốc độ bỏ biểu tượng, để cả hàng vừa 320 */}
        <div className="flex items-center justify-between gap-1 in-data-font-large:max-[359px]:[&>*:not(:first-child)]:size-[48px]">
          <Button
            size="lg"
            className="min-w-16 px-2 font-mono text-body tabular-nums in-data-font-large:max-[359px]:min-w-0 in-data-font-large:max-[359px]:[&>svg]:hidden"
            icon={<Gauge className="size-4 text-muted" />}
            onClick={() => player.setSpeed(nextSpeed(player.speed))}
            aria-label={`Tốc độ ${speedLabel(player.speed)}, bấm để đổi`}
            data-testid="listening-speed"
          >
            {speedLabel(player.speed)}
          </Button>
          {line === null ? (
            <IconBtn
              size="lg"
              label="Nghe lại câu"
              onClick={() => void player.playLine(cur)}
              disabled={player.current === null}
            >
              <RotateCcw className="size-5" />
            </IconBtn>
          ) : (
            <span className="size-12 shrink-0" />
          )}
          <button
            type="button"
            onClick={toggle}
            aria-label={playLabel}
            className="flex size-14 shrink-0 items-center justify-center rounded-full bg-accent text-accent-ink active:opacity-80"
            data-testid="listening-play-all"
          >
            {playingHere ? <Pause className="size-6" /> : <Play className="ml-0.5 size-6" />}
          </button>
          {line === null ? (
            <IconBtn
              size="lg"
              label="Câu sau"
              onClick={() => void player.playLine(Math.min(total - 1, player.current === null ? 0 : cur + 1))}
              disabled={player.current !== null && cur >= total - 1}
            >
              <SkipForward className="size-5" />
            </IconBtn>
          ) : (
            <span className="size-12 shrink-0" />
          )}
          <IconBtn
            size="lg"
            label="Lặp câu"
            pressed={player.loop}
            active={player.loop}
            className={player.loop ? 'bg-accent/15' : undefined}
            onClick={() => player.setLoop(!player.loop)}
          >
            <Repeat className="size-5" />
          </IconBtn>
        </div>
      </div>
    </ActionBar>
  )
}

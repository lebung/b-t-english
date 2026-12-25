// Chặng 3 – Nói đuổi & ôn: lời thoại có dịch, chọn câu, nghe rồi ghi âm giọng mình; máy chủ chuyển giọng nói thành chữ
// và chấm tỉ lệ từ khớp như desktop (đạt từ 70%); không chấm được thì tự so với câu mẫu
import { CheckCircle2, Mic, Play, Square, ThumbsUp } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { ListeningTrack } from '@shared/content'
import { posLabel } from '@shared/roomText'
import { ActionBar, Button, Card, Chip, Notice, Toggle, cx } from '../../../components/ui'
import { MicNotice } from '../../../components/Record'
import { aiErrorText, transcribe } from '../../../lib/ai'
import {
  SHADOW_PASS,
  scoreShadow,
  shadowPassed,
  shadowScoreInput,
  submitRows,
  type ShadowScore,
  type SubmitResult,
} from '../../../lib/en-media/listening'
import { SaveWordButton, SpeakButton } from '../../../lib/en-media/parts'
import { useRecorder } from '../../../lib/media'
import { client, useApp } from '../../../store'
import { useStopwatch, type TrackPlayer } from './hooks'
import { StageResult } from './StageResult'

export function ShadowStage({
  track,
  player,
  onLine,
}: {
  track: ListeningTrack
  player: TrackPlayer
  /** Báo câu đang chọn cho trình phát ở đáy màn (null khi đã xong chặng). */
  onLine: (index: number | null) => void
}) {
  const [showVi, setShowVi] = useState(true)
  const [active, setActive] = useState(0)
  const [scores, setScores] = useState<Record<number, ShadowScore>>({})
  const [busy, setBusy] = useState(false)
  const [sttError, setSttError] = useState<string | null>(null)
  const [runId, setRunId] = useState(() => crypto.randomUUID())
  const [result, setResult] = useState<SubmitResult | null>(null)
  const recorder = useRecorder(30_000)
  const watch = useStopwatch()
  const activeLine = track.lines[active]
  const current = scores[active]
  useEffect(() => onLine(result ? null : active), [onLine, result, active])
  const passedCount = track.lines.filter((_, i) => shadowPassed(scores[i])).length

  const record = async () => {
    if (recorder.recording) {
      const rec = await recorder.stop()
      if (!rec) return
      const index = active
      const target = track.lines[index]?.text ?? ''
      setSttError(null)
      setScores((s) => ({ ...s, [index]: { score: null, transcript: null, missing: [], self: false, url: rec.url } }))
      setBusy(true)
      try {
        const text = await transcribe(client, rec.blob, { expected: target })
        const sc = scoreShadow(target, text)
        setScores((s) => ({
          ...s,
          [index]: { score: sc.score, transcript: text, missing: sc.missing, self: false, url: rec.url },
        }))
      } catch (e) {
        setSttError(aiErrorText(e))
      } finally {
        setBusy(false)
      }
      return
    }
    player.stop()
    await recorder.start()
  }

  const finish = () => {
    player.stop()
    const st = useApp.getState()
    const res = submitRows(
      st.cache,
      track,
      {
        mode: 'shadow',
        runId,
        ...shadowScoreInput(scores, track.lines.length),
        speed: player.speed,
        durationSec: watch.seconds(),
      },
      new Date(),
    )
    st.commit(res.rows)
    setResult(res)
  }

  if (result)
    return (
      <StageResult
        result={result}
        title="Hoàn thành bài nghe"
        onRetry={() => {
          setRunId(crypto.randomUUID())
          setResult(null)
          setScores({})
          watch.reset()
        }}
      />
    )

  return (
    <div className="space-y-3" data-testid="listening-shadow">
      <Card padding="sm">
        <p className="text-body text-muted">Chọn một câu, nghe, rồi bấm ghi âm và nói theo cùng tốc độ.</p>
        <Toggle checked={showVi} onChange={setShowVi} label="Hiện bản dịch tiếng Việt" />
      </Card>

      <div className="space-y-2">
        {track.lines.map((l, i) => {
          const sp = track.speakers.find((s) => s.id === l.speaker)
          const isPlaying = player.playing && player.current === i
          const sc = scores[i]
          return (
            <div
              key={i}
              role="button"
              tabIndex={0}
              onClick={() => setActive(i)}
              onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), setActive(i))}
              className={cx(
                'flex gap-2 rounded-card border p-2',
                active === i ? 'border-accent/60 bg-accent/5' : 'border-line bg-surface',
                isPlaying && 'ring-2 ring-accent/40',
              )}
              data-testid={`shadow-line-${i}`}
            >
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation()
                  setActive(i)
                  void player.playLine(i)
                }}
                className={cx(
                  'flex size-11 shrink-0 items-center justify-center rounded-full',
                  isPlaying ? 'bg-accent text-accent-ink' : 'bg-surface-3 text-muted',
                )}
                aria-label={`Nghe câu ${i + 1}`}
              >
                <Play className="ml-0.5 size-4" />
              </button>
              <div className="min-w-0 flex-1 py-0.5">
                {track.speakers.length > 1 && sp && (
                  <div className="text-caption font-semibold text-accent">{sp.name}</div>
                )}
                <div className="leading-relaxed">{l.text}</div>
                {showVi && <div className="mt-0.5 text-body text-muted">{l.translationVi}</div>}
              </div>
              {sc && (
                <div className="shrink-0 self-center">
                  {sc.self ? (
                    <Chip tone="success">
                      <ThumbsUp className="size-3" />
                    </Chip>
                  ) : sc.score !== null ? (
                    <Chip tone={sc.score >= SHADOW_PASS ? 'success' : 'warning'}>{Math.round(sc.score * 100)}%</Chip>
                  ) : (
                    <Chip>
                      <Mic className="size-3" />
                    </Chip>
                  )}
                </div>
              )}
            </div>
          )
        })}
      </div>

      <Card padding="sm" className="space-y-2">
        <h3 className="text-body font-semibold text-muted">Từ vựng chính</h3>
        {track.keyVocabulary.map((v) => (
          <div key={v.word} className="flex items-start gap-1 border-b border-line pb-2 last:border-0 last:pb-0">
            <div className="min-w-0 flex-1">
              <span className="font-semibold">{v.word}</span>{' '}
              <span className="font-mono text-caption text-muted">{v.ipa}</span>{' '}
              <span className="text-caption italic text-faint">{posLabel(v.pos)}</span>
              <p className="text-body">{v.meaningVi}</p>
              <p className="text-caption italic text-muted">{v.example}</p>
            </div>
            <SpeakButton text={v.word} lang={track.accent} />
            <SaveWordButton
              seed={{
                word: v.word,
                ipa: v.ipa,
                pos: v.pos,
                meaningVi: v.meaningVi,
                meaningEn: v.meaningEn,
                examples: [v.example],
                context: v.example,
                cefr: v.cefr ?? null,
                topic: track.topic,
                sourceModule: 'listening',
                sourceRef: track.id,
              }}
            />
          </div>
        ))}
      </Card>

      {/* Bảng nói đuổi câu đang chọn, luôn ở đáy màn hình */}
      <ActionBar className="block space-y-2">
        <div className="flex items-center gap-2">
          <span className="text-caption font-semibold text-muted">
            Câu {active + 1}/{track.lines.length}
          </span>
          <p className="min-w-0 flex-1 truncate text-body">{activeLine?.text}</p>
        </div>
        {current && (
          <div className="space-y-1.5">
            <audio controls src={current.url} className="min-h-11 w-full" />
            {busy ? (
              <p className="text-body text-muted">Đang chấm…</p>
            ) : current.score !== null ? (
              <div className="text-body">
                <span className={cx('font-semibold', current.score >= SHADOW_PASS ? 'text-success' : 'text-warning')}>
                  Khớp {Math.round(current.score * 100)}%
                </span>{' '}
                <span className="italic text-muted">“{current.transcript}”</span>
                {current.missing.length > 0 && (
                  <p className="text-caption text-warning">Chưa nhận ra: {current.missing.join(', ')}</p>
                )}
              </div>
            ) : (
              !current.self && (
                <Button
                  size="sm"
                  variant="success"
                  icon={<ThumbsUp className="size-4" />}
                  onClick={() => setScores((s) => ({ ...s, [active]: { ...current, self: true } }))}
                >
                  Tự so: giống câu mẫu
                </Button>
              )
            )}
          </div>
        )}
        {sttError && <Notice tone="warning">{sttError} Bạn có thể nghe lại bản ghi và tự so với câu mẫu.</Notice>}
        {recorder.state === 'denied' && <MicNotice state="denied" />}
        {recorder.state === 'unsupported' && (
          <Notice tone="warning">Máy này không ghi âm được. Hãy nghe và nói theo, rồi tự đánh giá.</Notice>
        )}
        {/* Nghe câu bằng trình phát ngay trên thanh này (dock gắn vào câu đang chọn) */}
        <div className="mb-2 grid grid-cols-[1fr_auto] gap-2">
          <Button
            variant={recorder.recording ? 'danger' : 'primary'}
            disabled={busy || recorder.state === 'unsupported'}
            icon={recorder.recording ? <Square className="size-4" /> : <Mic className="size-4" />}
            onClick={() => void record()}
          >
            {recorder.recording ? `Dừng (${Math.round(recorder.elapsed / 1000)}s)` : 'Ghi âm giọng bạn'}
          </Button>
          <Button
            icon={<CheckCircle2 className="size-4" />}
            onClick={finish}
            disabled={recorder.recording || busy}
            data-testid="shadow-finish"
            aria-label={`Hoàn thành, đạt ${passedCount}/${track.lines.length} câu`}
          >
            Xong {passedCount}/{track.lines.length}
          </Button>
        </div>
      </ActionBar>
    </div>
  )
}

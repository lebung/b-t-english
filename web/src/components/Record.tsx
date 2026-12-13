// Ghi âm dùng chung cho Phòng nói và IELTS Nói (PLAN UX 4.8, p-en-b-18): một kiểu nút ghi âm nằm trong thanh hành
// động đáy (tầm ngón cái) với ba trạng thái – chờ (Mic), đang ghi (nền danger, Dừng · m:ss), đang xử lý (quay);
// thẻ câu chỉ hiện dòng trạng thái; một câu báo lỗi micro (MIC_TEXT ở src/shared/speakingRoom.ts).
import { Headphones, Mic, MicOff, Square, Volume2 } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { MIC_TEXT, recordActionLabel, recordStatusText, SPEAKING_TEXT, type RecordPhase } from '@shared/speakingRoom'
import { speak, stopSpeaking, useRecorder, type Recording } from '../lib/media'
import { useApp } from '../store'
import { Button, cn, Notice, Spinner } from './ui'

export interface RecordControl {
  phase: RecordPhase
  elapsedSec: number
  maxSeconds: number
  /** Micro bị từ chối hoặc máy không ghi được. */
  blocked: 'denied' | 'unsupported' | null
  toggle: () => void
  stop: () => Promise<void>
}

/**
 * Bộ ghi âm của một màn: bấm để ghi, bấm lần nữa để dừng, tự dừng ở maxSeconds rồi gọi onRecorded.
 * `busy` (màn đang xử lý bản ghi trước) đưa nút về trạng thái đang xử lý.
 */
export function useRecordControl({
  maxSeconds,
  busy = false,
  onRecorded,
}: {
  maxSeconds: number
  busy?: boolean
  onRecorded: (rec: Recording) => void
}): RecordControl {
  const rec = useRecorder((maxSeconds + 5) * 1000)
  const stopping = useRef(false)
  const done = useRef(onRecorded)
  useEffect(() => {
    done.current = onRecorded
  }, [onRecorded])

  const recStop = rec.stop
  const stop = useCallback(async () => {
    if (stopping.current) return
    stopping.current = true
    const r = await recStop()
    stopping.current = false
    if (r) done.current(r)
  }, [recStop])

  // Hết giờ thì tự dừng (bộ ghi chỉ trả bản ghi khi gọi stop)
  useEffect(() => {
    if (rec.recording && rec.elapsed >= maxSeconds * 1000) void stop()
  }, [rec.recording, rec.elapsed, maxSeconds, stop])

  const recStart = rec.start
  const toggle = useCallback(() => {
    if (rec.recording) void stop()
    else {
      stopSpeaking()
      void recStart()
    }
  }, [rec.recording, stop, recStart])

  return {
    phase: rec.recording ? 'recording' : busy ? 'processing' : 'idle',
    elapsedSec: rec.elapsed / 1000,
    maxSeconds,
    blocked: rec.state === 'denied' || rec.state === 'unsupported' ? rec.state : null,
    toggle,
    stop,
  }
}

/** Câu báo micro duy nhất (từ chối quyền / máy không ghi được). */
export function MicNotice({ state }: { state: 'denied' | 'unsupported' | null }) {
  const lang = useApp((s) => s.lang)
  if (!state) return null
  return (
    <div data-testid="mic-notice">
      <Notice tone="warning">{MIC_TEXT[lang][state]}</Notice>
    </div>
  )
}

/**
 * Nút ghi âm trong thanh hành động. Chờ: nút chính (hoặc phụ khi đã có bản ghi – "Ghi lại"); đang ghi: nền danger
 * "Dừng · m:ss"; đang xử lý: quay. `compact` là nút vuông 44px chỉ biểu tượng (thanh nhập của hội thoại).
 */
export function RecordAction({
  phase,
  elapsedSec = 0,
  onClick,
  again = false,
  primary = true,
  disabled,
  blocked = null,
  idleLabel,
  stopLabel,
  compact = false,
  className,
}: {
  phase: RecordPhase
  elapsedSec?: number
  onClick: () => void
  again?: boolean
  primary?: boolean
  disabled?: boolean
  blocked?: 'denied' | 'unsupported' | null
  idleLabel?: string
  stopLabel?: string
  compact?: boolean
  className?: string
}) {
  const lang = useApp((s) => s.lang)
  const label = recordActionLabel(phase, { elapsedSec, again, idleLabel, stopLabel }, lang)
  const recording = phase === 'recording'
  const icon = recording ? (
    <Square className="size-4" />
  ) : blocked ? (
    <MicOff className="size-4" />
  ) : (
    <Mic className="size-4" />
  )
  return (
    <Button
      variant={recording ? 'danger' : primary ? 'primary' : 'secondary'}
      className={cn(compact ? 'w-11 px-0' : 'tabular-nums', recording && compact && 'w-auto px-3', className)}
      icon={icon}
      loading={phase === 'processing'}
      disabled={(disabled && !recording) || blocked === 'unsupported'}
      aria-label={compact ? label : undefined}
      title={blocked ? MIC_TEXT[lang][blocked] : undefined}
      data-testid="record-action"
      data-phase={phase}
      onClick={onClick}
    >
      {compact ? (recording ? label.replace(/^.* · /, '') : null) : label}
    </Button>
  )
}

/** Dòng trạng thái ghi âm trong thẻ câu (hướng dẫn, đồng hồ đang ghi, đang xử lý). */
export function RecordStatus({
  phase,
  elapsedSec = 0,
  maxSeconds,
  action,
}: {
  phase: RecordPhase
  elapsedSec?: number
  maxSeconds: number
  /** Nhãn nút ghi âm khi khác "Ghi âm" (ví dụ "Trả lời" ở IELTS Nói). */
  action?: string
}) {
  const lang = useApp((s) => s.lang)
  return (
    <p
      className={cn(
        'flex items-center justify-center gap-2 text-body tabular-nums',
        phase === 'recording' ? 'font-semibold text-danger' : 'text-muted',
      )}
      data-testid="record-status"
      aria-live="polite"
    >
      {phase === 'recording' && <span className="size-2.5 animate-pulse rounded-full bg-danger" />}
      {phase === 'processing' && <Spinner />}
      {recordStatusText(phase, { elapsedSec, maxSec: maxSeconds, action }, lang)}
    </p>
  )
}

/** Hai nút cạnh nhau thay trình phát mặc định: nghe bản ghi của mình / nghe câu mẫu (giọng máy). */
export function TakePlayback({ url, model }: { url: string | null; model?: string | null }) {
  const lang = useApp((s) => s.lang)
  const t = SPEAKING_TEXT[lang]
  const audio = useRef<HTMLAudioElement | null>(null)
  const [playing, setPlaying] = useState(false)
  useEffect(
    () => () => {
      audio.current?.pause()
      audio.current = null
    },
    [url],
  )
  const play = () => {
    if (!url) return
    stopSpeaking()
    audio.current?.pause()
    const a = new Audio(url)
    audio.current = a
    a.onended = () => setPlaying(false)
    a.onpause = () => setPlaying(false)
    setPlaying(true)
    void a.play().catch(() => setPlaying(false))
  }
  return (
    <div className={cn('grid gap-2', url && model ? 'grid-cols-2' : 'grid-cols-1')} data-testid="take-playback">
      {url && (
        <Button size="sm" icon={<Headphones className="size-4" />} aria-pressed={playing} onClick={play}>
          {t.playTake}
        </Button>
      )}
      {model && (
        <Button
          size="sm"
          icon={<Volume2 className="size-4" />}
          onClick={() => {
            audio.current?.pause()
            speak(model)
          }}
        >
          {t.playModel}
        </Button>
      )}
    </div>
  )
}

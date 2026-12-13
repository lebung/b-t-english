// Cue card / IELTS / thử thách: thời gian chuẩn bị, nói có giờ tự dừng, rồi màn hoàn thành chung (PLAN UX 4.8) kèm
// số đo và nhận xét AI tự động. Nút dừng là nút ghi âm dùng chung (Dừng · m:ss), một câu báo micro.
import { Hourglass, Mic, NotebookPen } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { speakingTitle } from '@shared/roomText'
import { MicNotice, RecordAction, TakePlayback } from '../../../components/Record'
import { Button, Card, Notice, Spinner, cx } from '../../../components/ui'
import { formatClock, processRecording } from '../../../lib/en-produce/audio'
import { prepSeconds, type PromptItem, type SessionView } from '../../../lib/en-produce/speaking'
import { stopSpeaking, useRecorder, type Recording } from '../../../lib/media'
import { client } from '../../../store'
import { commitSession } from './actions'
import { AiNote, BottomBar, FeedbackPanel, MetricsPanel, Ring, SessionSummary } from './parts'

type Phase = 'ready' | 'prep' | 'speaking' | 'processing' | 'done'

export default function CueCard({ prompt }: { prompt: PromptItem }) {
  const prep = prepSeconds(prompt)
  const rec = useRecorder((prompt.durationSec + 30) * 1000)
  const [phase, setPhase] = useState<Phase>('ready')
  const [left, setLeft] = useState(prep)
  const [notes, setNotes] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [session, setSession] = useState<SessionView | null>(null)
  const [xp, setXp] = useState(0)
  const [recUrl, setRecUrl] = useState<string | null>(null)
  const stopping = useRef(false)
  const { start: recStart, stop: recStop } = rec

  // Xử lý bản ghi: đo, chuyển thành chữ, lưu phiên
  const process = useCallback(
    async (r: Recording) => {
      setPhase('processing')
      setRecUrl(r.url)
      setError(null)
      const p = await processRecording(client, r, prompt.cueCard.join(' ').slice(0, 900) || prompt.title)
      if (p.error) setError(`${p.error} Bài nói vẫn được lưu với số đo thời lượng và quãng nghỉ.`)
      const res = commitSession({
        mode: prompt.kind === 'ielts' ? 'ielts' : 'challenge',
        promptId: prompt.id,
        prompt: [prompt.title, ...prompt.cueCard].join('\n').slice(0, 4000),
        transcript: p.text,
        analysis: p.analysis,
        title: prompt.title,
      })
      setSession(res.session)
      setXp(res.xp)
      setPhase('done')
    },
    [prompt],
  )

  const stopNow = useCallback(async () => {
    if (stopping.current) return
    stopping.current = true
    const r = await recStop()
    if (r) await process(r)
    else setPhase('ready')
  }, [recStop, process])

  const beginSpeaking = useCallback(async () => {
    stopSpeaking()
    stopping.current = false
    setPhase('speaking')
    if (!(await recStart())) setPhase('ready')
  }, [recStart])

  // Đếm ngược chuẩn bị
  useEffect(() => {
    if (phase !== 'prep') return
    if (left <= 0) {
      void beginSpeaking()
      return
    }
    const t = window.setTimeout(() => setLeft((s) => s - 1), 1000)
    return () => window.clearTimeout(t)
  }, [phase, left, beginSpeaking])

  // Hết giờ nói thì tự dừng
  useEffect(() => {
    if (phase === 'speaking' && rec.recording && rec.elapsed >= prompt.durationSec * 1000) void stopNow()
  }, [phase, rec.recording, rec.elapsed, prompt.durationSec, stopNow])

  const reset = () => {
    setPhase('ready')
    setLeft(prep)
    setSession(null)
    setRecUrl(null)
    setError(null)
  }

  const speakingLeft = Math.max(0, prompt.durationSec - rec.elapsed / 1000)

  if (phase === 'done' && session)
    return (
      <SessionSummary
        prompt={prompt}
        unit="turn"
        items={[{ label: prompt.title, score: session.measured.wordAccuracy }]}
        xp={xp}
        onRetry={reset}
      >
        {error && <Notice tone="warning">{error}</Notice>}
        <MetricsPanel measured={session.measured} transcript={session.transcript || null} />
        <TakePlayback url={recUrl} />
        <FeedbackPanel key={session.key} session={session} prompt={prompt} auto />
        <AiNote />
      </SessionSummary>
    )

  return (
    <div className="space-y-3">
      <Card>
        <div className="text-caption font-semibold text-muted">Thẻ đề</div>
        {prompt.cueCard.length > 0 ? (
          <ul className="mt-2 space-y-1.5">
            {prompt.cueCard.map((c, i) => (
              <li key={i} className="flex gap-2">
                <span className="text-accent">•</span>
                {c}
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-1 font-semibold">{speakingTitle(prompt.title)}</p>
        )}
        <p className="mt-2 text-caption text-faint">
          Chuẩn bị {prep} giây · nói tối đa {formatClock(prompt.durationSec)}, hết giờ tự dừng.
        </p>
      </Card>

      <MicNotice state={rec.state === 'denied' || rec.state === 'unsupported' ? rec.state : null} />

      {phase === 'prep' && (
        <Card className="space-y-3">
          <div className="flex items-center gap-4">
            <Ring value={left / prep} size={88}>
              <span className="font-mono text-subtitle font-normal">{left}</span>
            </Ring>
            <div className="flex-1 text-body text-muted">
              Chuẩn bị. Ghi vài từ khóa ra giấy hoặc vào ô dưới – không viết cả câu.
            </div>
          </div>
          <label className="block">
            <span className="mb-1.5 flex items-center gap-2 text-body font-medium">
              <NotebookPen className="size-4" /> Ghi chú (chỉ từ khóa)
            </span>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={4}
              className="w-full rounded-control border border-line bg-surface-2 p-3 text-body-lg text-text outline-none focus:border-b-2 focus:border-b-accent"
            />
          </label>
        </Card>
      )}

      {phase === 'speaking' && (
        <Card className="space-y-3">
          <div className="flex items-center gap-4">
            <Ring value={speakingLeft / prompt.durationSec} size={96}>
              <span className="font-mono">{formatClock(speakingLeft)}</span>
            </Ring>
            <div className="flex items-center gap-2 font-semibold">
              <span className={cx('size-3 rounded-full', rec.recording ? 'animate-pulse bg-danger' : 'bg-surface-3')} />
              {rec.recording ? 'Đang ghi – cứ tiếp tục nói' : 'Đang mở micro…'}
            </div>
          </div>
          {notes && <p className="whitespace-pre-wrap text-body text-muted">{notes}</p>}
        </Card>
      )}

      {phase === 'processing' && (
        <Card className="flex items-center gap-3 text-body text-muted">
          <Spinner /> Đang đo và chuyển thành chữ…
        </Card>
      )}

      {error && <Notice tone="warning">{error}</Notice>}

      <AiNote />

      <BottomBar>
        {phase === 'ready' && (
          <div className="grid w-full grid-cols-[auto_1fr] gap-2">
            <Button variant="ghost" icon={<Mic className="size-4" />} onClick={() => void beginSpeaking()}>
              Nói ngay
            </Button>
            <Button
              variant="primary"
              icon={<Hourglass className="size-4" />}
              onClick={() => {
                setLeft(prep)
                setPhase('prep')
              }}
            >
              Bắt đầu ({prep}s chuẩn bị)
            </Button>
          </div>
        )}
        {phase === 'prep' && (
          <Button variant="primary" className="w-full" icon={<Mic className="size-4" />} onClick={() => setLeft(0)}>
            Sẵn sàng – nói ngay
          </Button>
        )}
        {(phase === 'speaking' || phase === 'processing') && (
          <RecordAction
            className="w-full"
            phase={phase === 'processing' ? 'processing' : rec.recording ? 'recording' : 'processing'}
            elapsedSec={rec.elapsed / 1000}
            onClick={() => void stopNow()}
          />
        )}
      </BottomBar>
    </div>
  )
}

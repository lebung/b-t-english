// Thành phần dùng chung của Phòng nói: nút ghi âm, số đo, nhận xét AI, vòng điểm
import { Activity, Clock, Gauge, Mic, MicOff, PauseCircle, Sparkles, Square, Volume2, Wand2 } from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import type { SpeakingMeasured } from '@shared/types'
import {
  ActionBar,
  Button,
  Chip,
  cx,
  NeedsNetworkNotice,
  Notice,
  ProgressBar,
  Sheet,
  Stat,
} from '../../../components/ui'
import { askAi, aiErrorText } from '../../../lib/ai'
import { formatClock } from '../../../lib/en-produce/audio'
import {
  feedbackInput,
  feedbackRows,
  FeedbackOutSchema,
  type PromptItem,
  type SessionView,
} from '../../../lib/en-produce/speaking'
import { speak, stopSpeaking, useRecorder, type Recording } from '../../../lib/media'
import { client, useApp } from '../../../store'

// Vòng tiến độ SVG (value 0..1)
export function Ring({ value, size = 64, children }: { value: number; size?: number; children?: ReactNode }) {
  const r = 26
  const c = 2 * Math.PI * r
  const v = Math.min(1, Math.max(0, value))
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg viewBox="0 0 60 60" className="size-full -rotate-90">
        <circle cx="30" cy="30" r={r} fill="none" strokeWidth="5" className="stroke-surface-3" />
        <circle
          cx="30"
          cy="30"
          r={r}
          fill="none"
          strokeWidth="5"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - v)}
          className={cx(
            'transition-[stroke-dashoffset] duration-300',
            v >= 0.8 ? 'stroke-success' : v >= 0.5 ? 'stroke-accent' : 'stroke-warning',
          )}
        />
      </svg>
      <div className="absolute inset-0 flex items-center justify-center text-sm font-semibold tabular-nums">
        {children}
      </div>
    </div>
  )
}

// Nút nghe một đoạn bằng giọng máy
export function SpeakButton({ text, rate, label }: { text: string; rate?: number; label?: string }) {
  return (
    <button
      type="button"
      onClick={() => speak(text, { rate })}
      aria-label={label ?? `Nghe: ${text}`}
      className="inline-flex size-11 shrink-0 items-center justify-center rounded-full text-muted active:bg-surface-2"
    >
      <Volume2 className="size-4" />
    </button>
  )
}

const MIC_TEXT = {
  denied: 'Ứng dụng chưa được phép dùng micro. Vào Cài đặt của máy → ứng dụng này → bật Micro rồi thử lại.',
  unsupported: 'Máy hoặc trình duyệt này không ghi âm được. Bạn vẫn có thể gõ câu trả lời ở các bài hội thoại.',
}

// Nút ghi âm lớn: bấm để ghi, bấm lần nữa để dừng; tự dừng ở maxSeconds
export function RecordButton({
  maxSeconds,
  disabled,
  onRecorded,
  label = 'Bấm để ghi âm',
  compact = false,
}: {
  maxSeconds: number
  disabled?: boolean
  onRecorded: (rec: Recording) => void
  label?: string
  /** Nút tròn 44px không kèm chữ (thanh nhập của hội thoại). */
  compact?: boolean
}) {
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

  const toggle = () => {
    if (rec.recording) void stop()
    else {
      stopSpeaking()
      void rec.start()
    }
  }

  const blocked = rec.state === 'denied' || rec.state === 'unsupported'
  if (compact)
    return (
      <button
        type="button"
        onClick={toggle}
        disabled={(disabled && !rec.recording) || rec.state === 'unsupported'}
        aria-label={rec.recording ? 'Dừng ghi âm' : blocked ? MIC_TEXT[rec.state as keyof typeof MIC_TEXT] : label}
        title={blocked ? MIC_TEXT[rec.state as keyof typeof MIC_TEXT] : undefined}
        className={cx(
          'relative flex h-11 min-w-11 shrink-0 items-center justify-center gap-1 rounded-full px-3 active:scale-95 disabled:opacity-40',
          rec.recording ? 'bg-danger text-bg' : 'bg-accent text-accent-ink',
        )}
      >
        {rec.recording ? (
          <>
            <Square className="size-4" />
            <span className="font-mono text-caption">{formatClock(rec.elapsed / 1000)}</span>
          </>
        ) : blocked ? (
          <MicOff className="size-5" />
        ) : (
          <Mic className="size-5" />
        )}
      </button>
    )

  return (
    <div className="flex flex-col items-center gap-2">
      <button
        type="button"
        onClick={toggle}
        disabled={(disabled && !rec.recording) || rec.state === 'unsupported'}
        aria-label={rec.recording ? 'Dừng ghi âm' : label}
        className={cx(
          'relative flex size-20 items-center justify-center rounded-full shadow-card transition-transform active:scale-95 disabled:opacity-40',
          rec.recording ? 'bg-danger text-bg' : 'bg-accent text-accent-ink',
        )}
      >
        {rec.recording && <span className="absolute inset-0 animate-ping rounded-full bg-danger/30" />}
        {rec.recording ? (
          <Square className="relative size-7" />
        ) : rec.state === 'unsupported' || rec.state === 'denied' ? (
          <MicOff className="size-8" />
        ) : (
          <Mic className="size-8" />
        )}
      </button>
      <span className="text-sm text-muted tabular-nums">
        {rec.recording
          ? `Đang ghi ${formatClock(rec.elapsed / 1000)} / ${formatClock(maxSeconds)} – bấm để dừng`
          : label}
      </span>
      {blocked && (
        <div className="w-full">
          <Notice tone="warning">{MIC_TEXT[rec.state as keyof typeof MIC_TEXT]}</Notice>
        </div>
      )}
    </div>
  )
}

// Ghi chú AI máy chủ (một lần mỗi màn)
export function AiNote() {
  const [open, setOpen] = useState(false)
  return (
    <>
      <NeedsNetworkNotice>
        Đang ngoại tuyến · Chuyển giọng nói thành chữ và nhận xét cần mạng. Bài vẫn được lưu với thời lượng và quãng
        nghỉ đo trên máy.
      </NeedsNetworkNotice>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="min-h-11 text-left text-caption text-faint underline decoration-dotted"
      >
        Chuyển giọng nói thành chữ và nhận xét dùng AI của máy chủ – xem thêm (?)
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title="AI trong Phòng nói">
        <div className="space-y-2 text-sm text-muted">
          <p>
            Bản ghi được gửi lên máy chủ để chuyển thành chữ (mỗi lần tính một lượt AI, chung hạn mức 100 lượt/ngày).
            Nhận xét, nhập vai và ước lượng âm vị cũng dùng lượt AI.
          </p>
          <p>
            Thời lượng, thời gian có tiếng và các quãng nghỉ được đo ngay trên máy từ bản ghi, không cần AI. Khi AI lỗi
            hoặc hết lượt, bài vẫn được lưu với số đo này; ở các bài hội thoại bạn có thể gõ câu trả lời, ở bài phát âm
            có thể tự đánh giá.
          </p>
          <p>AI không nghe trực tiếp âm thanh khi chấm phát âm: điểm phát âm là ước lượng từ chữ nhận dạng được.</p>
        </div>
      </Sheet>
    </>
  )
}

// Bảng số đo khách quan của phiên
export function MetricsPanel({ measured, transcript }: { measured: SpeakingMeasured; transcript: string | null }) {
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2 text-caption font-semibold text-muted">
        <Activity className="size-4" /> Đo từ bản ghi âm
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Stat
          label="Thời lượng"
          value={
            <span className="inline-flex items-center gap-1">
              <Clock className="size-4 text-faint" />
              {measured.durationSec}s
            </span>
          }
        />
        <Stat label="Thời gian có tiếng" value={`${measured.speakingSec}s`} />
        <Stat
          label="Tốc độ nói"
          value={
            <span className="inline-flex items-center gap-1">
              <Gauge className="size-4 text-faint" />
              {measured.wordsPerMinute ?? '—'}
            </span>
          }
          hint={measured.wordsPerMinute !== null ? 'từ/phút (tự nhiên ≈ 120–160)' : 'cần chữ nhận dạng'}
        />
        <Stat
          label="Ngắt quãng"
          value={
            <span className="inline-flex items-center gap-1">
              <PauseCircle className="size-4 text-faint" />
              {measured.pauseCount}
            </span>
          }
          hint={`dài nhất ${measured.longestPauseSec}s`}
        />
      </div>
      {measured.wordAccuracy !== null && (
        <div className="flex items-center gap-3 rounded-card bg-surface-2 p-3">
          <Ring value={measured.wordAccuracy}>{Math.round(measured.wordAccuracy * 100)}%</Ring>
          <div className="min-w-0 flex-1 space-y-1.5 text-sm">
            <div className="font-semibold">Số từ khớp với câu mẫu</div>
            {measured.missingWords.length > 0 && (
              <div className="flex flex-wrap items-center gap-1">
                <span className="text-muted">Thiếu:</span>
                {measured.missingWords.map((w, i) => (
                  <Chip key={`${w}-${i}`} tone="danger">
                    {w}
                  </Chip>
                ))}
              </div>
            )}
            {measured.extraWords.length > 0 && (
              <div className="flex flex-wrap items-center gap-1">
                <span className="text-muted">Thừa / khác:</span>
                {measured.extraWords.map((w, i) => (
                  <Chip key={`${w}-${i}`} tone="warning">
                    {w}
                  </Chip>
                ))}
              </div>
            )}
            {measured.missingWords.length === 0 && measured.extraWords.length === 0 && (
              <div className="text-success">Tất cả các từ đều được nhận ra.</div>
            )}
          </div>
        </div>
      )}
      {transcript && (
        <div className="rounded-card border border-line bg-surface-2 p-3 text-sm">
          <span className="text-caption font-semibold text-muted">Nhận dạng được</span>
          <p className="mt-1 italic">“{transcript}”</p>
        </div>
      )}
    </div>
  )
}

// Một dòng điểm kèm thanh tiến độ
function ScoreRow({ label, score, children }: { label: string; score: number; children?: ReactNode }) {
  return (
    <div className="rounded-card border border-line bg-surface p-3">
      <div className="mb-2 flex items-center justify-between text-sm">
        <span className="font-semibold">{label}</span>
        <span className="font-mono tabular-nums">{score.toFixed(score % 1 ? 1 : 0)}/10</span>
      </div>
      <ProgressBar value={score / 10} tone={score >= 7 ? 'success' : score >= 5 ? 'accent' : 'warning'} />
      {children && <div className="mt-2 space-y-1 text-sm text-muted">{children}</div>}
    </div>
  )
}

// Nhận xét AI của phiên đã lưu; bấm để xin hoặc tự xin khi `auto`
export function FeedbackPanel({
  session,
  prompt,
  auto = false,
  onUpdated,
}: {
  session: SessionView
  prompt: PromptItem | null
  auto?: boolean
  onUpdated?: (s: SessionView) => void
}) {
  const [current, setCurrent] = useState(session)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const asked = useRef(false)
  const fb = current.feedback

  const ask = useCallback(async () => {
    setPending(true)
    setError(null)
    try {
      const { cache, commit } = useApp.getState()
      const out = await askAi(client, 'speaking.feedback', feedbackInput(cache, current, prompt), FeedbackOutSchema)
      const res = feedbackRows(useApp.getState().cache, current, out, new Date())
      commit(res.rows)
      setCurrent(res.session)
      onUpdated?.(res.session)
    } catch (e) {
      setError(aiErrorText(e))
    } finally {
      setPending(false)
    }
  }, [current, prompt, onUpdated])

  useEffect(() => {
    if (auto && !asked.current && !current.feedback && current.transcript.trim()) {
      asked.current = true
      void ask()
    }
  }, [auto, ask, current])

  if (!fb) {
    if (!current.transcript.trim())
      return (
        <p className="text-caption text-faint">
          Chưa có chữ nhận dạng nên AI chưa nhận xét được lượt này; số đo ở trên vẫn được lưu.
        </p>
      )
    return (
      <div className="space-y-3 rounded-card border border-dashed border-line p-3">
        <p className="text-sm text-muted">Nhận xét phát âm, độ trôi chảy, ngữ pháp và từ vựng.</p>
        <Button
          variant="primary"
          className="w-full"
          icon={<Wand2 className="size-4" />}
          loading={pending}
          onClick={() => void ask()}
        >
          {pending ? 'AI đang nhận xét…' : 'Nhận xét bằng AI'}
        </Button>
        {error && <Notice tone="danger">{error}</Notice>}
      </div>
    )
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Sparkles className="size-4 text-accent" />
        <span className="text-caption font-semibold text-muted">Nhận xét của huấn luyện viên (AI ước lượng)</span>
        <span className="ml-auto flex items-center gap-1.5 text-sm text-muted">
          Trình độ <Chip tone="accent">{fb.cefrEstimate}</Chip>
        </span>
      </div>
      <ScoreRow label="Phát âm" score={fb.pronunciation.score}>
        {fb.pronunciation.notes.map((n, i) => (
          <p key={i}>• {n}</p>
        ))}
      </ScoreRow>
      <ScoreRow label="Độ trôi chảy" score={fb.fluency.score}>
        {fb.fluency.notes.map((n, i) => (
          <p key={i}>• {n}</p>
        ))}
      </ScoreRow>
      <ScoreRow label="Ngữ pháp" score={fb.grammar.score}>
        {fb.grammar.corrections.length === 0 && <p>Không có lỗi ngữ pháp rõ ràng.</p>}
        {fb.grammar.corrections.map((c, i) => (
          <div key={i} className="rounded-control bg-surface-2 p-2">
            <span className="text-danger line-through">{c.original}</span> →{' '}
            <span className="font-medium text-success">{c.better}</span>
            <p className="text-caption">{c.explanationVi}</p>
          </div>
        ))}
      </ScoreRow>
      <ScoreRow label="Từ vựng" score={fb.vocabulary.score}>
        {fb.vocabulary.suggestions.map((n, i) => (
          <p key={i}>• {n}</p>
        ))}
      </ScoreRow>
      {fb.naturalVersion && (
        <div className="rounded-card border border-accent/30 bg-accent/5 p-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-semibold">Cách nói tự nhiên hơn</span>
            <SpeakButton text={fb.naturalVersion} label="Nghe cách nói tự nhiên hơn" />
          </div>
          <p className="leading-relaxed">{fb.naturalVersion}</p>
        </div>
      )}
      <p className="text-sm text-muted italic">{fb.encouragement}</p>
    </div>
  )
}

// Thanh hành động của màn (ActionBar của thư viện)
export function BottomBar({ children }: { children: ReactNode }) {
  return <ActionBar>{children}</ActionBar>
}

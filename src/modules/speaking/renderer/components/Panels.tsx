// Bảng kết quả phiên nói: số đo khách quan và phản hồi AI (ước lượng)
import { motion } from 'framer-motion'
import { Activity, ChevronRight, Clock, Gauge, MessageSquareQuote, PauseCircle, Sparkles, Wand2 } from 'lucide-react'
import { useState } from 'react'
import type { SpeakingMeasured, SpeakingSession } from '@shared/types'
import { AiBadge, PlayRecordingButton, SpeakButton } from '@/components/learning'
import {
  Badge,
  Button,
  CefrBadge,
  ErrorState,
  NetLabel,
  ProgressBar,
  ProgressRing,
  StatTile,
  cx,
  useNet,
} from '@/components/ui'
import { useL } from '@/i18n'
import { api, useAction } from '@/lib/api'
import { noKeyError } from '../lib/shared'

// Kết quả một lượt nói (PLAN UX 4.8, d-en-productive-10): kết quả chính đứng trước (vòng % khớp và chip từ
// thiếu/thừa), ngay sau là "Nghe bản ghi" / "Nghe câu mẫu"; bốn số đo phụ gập trong "Chi tiết số đo".
export function MetricsPanel({
  measured,
  transcript,
  aiReady,
  recordingUrl,
  modelText,
}: {
  measured: SpeakingMeasured
  transcript: string | null
  aiReady: boolean
  /** Bản ghi vừa nói: hiện nút "Nghe bản ghi" thay thanh phát của trình duyệt */
  recordingUrl?: string | null
  /** Câu mẫu: hiện nút "Nghe câu mẫu" cạnh nút nghe bản ghi */
  modelText?: string
}) {
  const L = useL()
  const matched = measured.wordAccuracy !== null
  // Không có kết quả khớp từ thì số đo là kết quả chính: mở sẵn
  const [open, setOpen] = useState(!matched)
  return (
    <div className="space-y-3" data-testid="speaking-metrics">
      {matched ? (
        <div className="flex flex-wrap items-center gap-4" data-testid="speaking-result-main">
          <ProgressRing value={measured.wordAccuracy ?? 0} size={64}>
            {Math.round((measured.wordAccuracy ?? 0) * 100)}%
          </ProgressRing>
          <div className="min-w-0 flex-1 space-y-1.5 text-body">
            <div className="font-semibold">{L('Words matched with the target', 'Số từ khớp với câu mẫu')}</div>
            {measured.missingWords.length > 0 && (
              <div className="flex flex-wrap items-center gap-1">
                <span className="text-muted">{L('Missing:', 'Thiếu:')}</span>
                {measured.missingWords.map((w, i) => (
                  <Badge key={`${w}-${i}`} tone="danger">
                    {w}
                  </Badge>
                ))}
              </div>
            )}
            {measured.extraWords.length > 0 && (
              <div className="flex flex-wrap items-center gap-1">
                <span className="text-muted">{L('Extra / changed:', 'Thừa / khác:')}</span>
                {measured.extraWords.map((w, i) => (
                  <Badge key={`${w}-${i}`} tone="warning">
                    {w}
                  </Badge>
                ))}
              </div>
            )}
            {measured.missingWords.length === 0 && measured.extraWords.length === 0 && (
              <div className="text-success">{L('Every word was recognised.', 'Tất cả các từ đều được nhận ra.')}</div>
            )}
          </div>
        </div>
      ) : (
        <p className="text-body" data-testid="speaking-result-main">
          <span className="font-semibold">
            {L(`You spoke for ${measured.speakingSec}s`, `Bạn đã nói ${measured.speakingSec} giây`)}
          </span>
          <span className="text-muted">
            {L(
              ` in a ${measured.durationSec}s recording · ${measured.pauseCount} pauses`,
              ` trong bản ghi ${measured.durationSec} giây · ${measured.pauseCount} lần ngắt`,
            )}
          </span>
        </p>
      )}
      {(recordingUrl || modelText) && (
        <div className="flex flex-wrap items-center gap-2">
          {recordingUrl && <PlayRecordingButton url={recordingUrl} size="sm" />}
          {modelText && <SpeakButton text={modelText} size="sm" label={L('Play the model', 'Nghe câu mẫu')} />}
        </div>
      )}
      {transcript && (
        <div className="rounded-card bg-surface-2 p-3 text-body">
          <span className="text-caption font-semibold text-muted">{L('Recognised', 'Nhận dạng được')}</span>
          <p className="mt-1 italic">“{transcript}”</p>
        </div>
      )}
      <div className="rounded-card border border-line">
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
          className="flex w-full items-center gap-2 rounded-card px-3 py-2 text-left text-body font-medium hover:bg-surface-2"
          data-testid="speaking-metrics-toggle"
        >
          <ChevronRight className={cx('size-4 shrink-0 text-muted transition-transform', open && 'rotate-90')} />
          <Activity className="size-4 text-muted" />
          {L('Measurement details', 'Chi tiết số đo')}
          {!open && (
            <span className="ml-auto text-caption font-normal text-muted tabular-nums">
              {L(`${measured.durationSec}s`, `${measured.durationSec} giây`)} · {measured.wordsPerMinute ?? '—'}{' '}
              {L('wpm', 'từ/phút')}
            </span>
          )}
        </button>
        {open && (
          <div className="grid grid-cols-2 gap-3 border-t border-line p-3 md:grid-cols-4">
            <StatTile icon={<Clock />} label={L('Duration', 'Thời lượng')} value={`${measured.durationSec}s`} />
            <StatTile
              icon={<Activity />}
              label={L('Speaking time', 'Thời gian nói')}
              value={`${measured.speakingSec}s`}
            />
            <StatTile
              icon={<Gauge />}
              label={L('Speech rate', 'Tốc độ nói')}
              value={measured.wordsPerMinute !== null ? `${measured.wordsPerMinute}` : '—'}
              sub={
                measured.wordsPerMinute !== null
                  ? L('words / min (natural ≈ 120–160)', 'từ/phút (tự nhiên ≈ 120–160)')
                  : L('needs a transcript', 'cần bản chép lời')
              }
            />
            <StatTile
              icon={<PauseCircle />}
              label={L('Pauses', 'Ngắt quãng')}
              value={measured.pauseCount}
              sub={L(`longest ${measured.longestPauseSec}s`, `dài nhất ${measured.longestPauseSec}s`)}
            />
          </div>
        )}
      </div>
      {!transcript && !aiReady && (
        <ErrorState
          compact
          error={noKeyError(
            L(
              'Without an AI key the app can still record, play back and measure timing and pauses. Transcription, word matching and feedback need a Gemini or OpenAI key.',
              'Không có API key, ứng dụng vẫn ghi âm, phát lại và đo thời lượng, ngắt quãng. Chuyển giọng nói thành chữ, so khớp từ và nhận xét cần key Gemini hoặc OpenAI.',
            ),
          )}
        />
      )}
    </div>
  )
}

// Một dòng điểm kèm thanh tiến độ
function ScoreRow({ label, score, children }: { label: string; score: number; children?: React.ReactNode }) {
  return (
    <div className="rounded-card border border-line bg-surface p-4">
      <div className="mb-2 flex items-center justify-between text-body">
        <span className="font-semibold">{label}</span>
        <span className="font-mono tabular-nums">{score.toFixed(score % 1 ? 1 : 0)}/10</span>
      </div>
      <ProgressBar value={score} max={10} tone={score >= 7 ? 'success' : score >= 5 ? 'accent' : 'warning'} />
      {children && <div className="mt-2 space-y-1 text-body text-muted">{children}</div>}
    </div>
  )
}

// Phản hồi AI của phiên đã lưu; xin theo yêu cầu hoặc tự động với `auto`
export function FeedbackPanel({
  session,
  aiReady,
  onUpdated,
}: {
  session: SpeakingSession
  aiReady: boolean
  onUpdated?: (s: SpeakingSession) => void
}) {
  const L = useL()
  const net = useNet()
  const [current, setCurrent] = useState(session)
  const req = useAction(() => api('speaking:feedback', { sessionId: session.id }))
  const fb = current.feedback

  // Gửi yêu cầu phản hồi AI
  const ask = async () => {
    const s = await req.run()
    if (s) {
      setCurrent(s)
      onUpdated?.(s)
    }
  }

  if (!fb) {
    if (!current.transcript.trim()) return null
    return (
      <div className="rounded-card border border-dashed border-line p-4">
        {aiReady ? (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-body text-muted">
              {L(
                'Get pronunciation, fluency, grammar and vocabulary feedback.',
                'Nhận xét phát âm, độ trôi chảy, ngữ pháp và từ vựng.',
              )}
            </p>
            <Button
              variant="secondary"
              icon={<Wand2 className="size-4" />}
              loading={req.pending}
              onClick={() => void ask()}
              disabled={net.disabled}
              title={net.title}
              data-testid="speaking-get-feedback"
            >
              <NetLabel online={net.online}>{L('AI feedback', 'Nhận xét bằng AI')}</NetLabel>
            </Button>
          </div>
        ) : (
          <ErrorState
            compact
            error={noKeyError(
              L('AI feedback needs a Gemini or OpenAI key.', 'Nhận xét bằng AI cần key Gemini hoặc OpenAI.'),
            )}
          />
        )}
        {req.error && (
          <div className="mt-3">
            <ErrorState error={req.error} compact onRetry={() => void ask()} />
          </div>
        )}
      </div>
    )
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className="space-y-3"
      data-testid="speaking-feedback"
    >
      <div className="flex flex-wrap items-center gap-2">
        <Sparkles className="size-4 text-accent" />
        <span className="text-caption font-semibold text-muted">
          {L('Coach feedback', 'Nhận xét của huấn luyện viên')}
        </span>
        <AiBadge />
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        <ScoreRow label={L('Pronunciation', 'Phát âm')} score={fb.pronunciation.score}>
          {fb.pronunciation.notes.map((n, i) => (
            <p key={i}>• {n}</p>
          ))}
        </ScoreRow>
        <ScoreRow label={L('Fluency', 'Độ trôi chảy')} score={fb.fluency.score}>
          {fb.fluency.notes.map((n, i) => (
            <p key={i}>• {n}</p>
          ))}
        </ScoreRow>
        <ScoreRow label={L('Grammar', 'Ngữ pháp')} score={fb.grammar.score}>
          {fb.grammar.corrections.length === 0 && (
            <p>{L('No clear grammar mistakes.', 'Không có lỗi ngữ pháp rõ ràng.')}</p>
          )}
          {fb.grammar.corrections.map((c, i) => (
            <div key={i} className="rounded-control bg-surface-2 p-2">
              <span className="text-danger line-through">{c.original}</span> →{' '}
              <span className="font-medium text-success">{c.better}</span>
              <p className="text-caption">{c.explanationVi}</p>
            </div>
          ))}
        </ScoreRow>
        <ScoreRow label={L('Vocabulary', 'Từ vựng')} score={fb.vocabulary.score}>
          {fb.vocabulary.suggestions.map((n, i) => (
            <p key={i}>• {n}</p>
          ))}
        </ScoreRow>
      </div>
      {fb.naturalVersion && (
        <div className="rounded-card border border-accent/30 bg-accent/5 p-4">
          <div className="mb-1 flex items-center justify-between gap-2">
            <span className="flex items-center gap-2 text-body font-semibold">
              <MessageSquareQuote className="size-4 text-accent" />
              {L('A more natural way to say it', 'Cách nói tự nhiên hơn')}
            </span>
            <SpeakButton text={fb.naturalVersion} />
          </div>
          <p className="leading-relaxed">{fb.naturalVersion}</p>
        </div>
      )}
      <p className="text-body text-muted italic">{fb.encouragement}</p>
      {/* Một thang điểm chính (/10); trình độ CEFR chỉ là ghi chú phụ */}
      <p className="flex items-center gap-1.5 text-caption text-muted" data-testid="speaking-cefr-note">
        {L('Estimated level (for reference only):', 'Trình độ ước lượng (chỉ để tham khảo):')}{' '}
        <CefrBadge level={fb.cefrEstimate} />
      </p>
    </motion.div>
  )
}

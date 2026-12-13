// Shadowing và nghe-lặp: nghe câu mẫu, ghi âm, xem kết quả (kết quả chính trước, số đo phụ gập lại) và phản hồi AI;
// câu cuối có nút Hoàn thành mở màn tổng kết chung (PLAN UX 4.8)
import { AnimatePresence, motion } from 'framer-motion'
import { ArrowLeft, ArrowRight, Eye, EyeOff, Flag, Turtle, Volume2 } from 'lucide-react'
import { useState } from 'react'
import type { SpeakingSession } from '@shared/types'
import { RecordButton } from '@/components/learning'
import { Button, Card, ErrorState, Spinner, cx } from '@/components/ui'
import { useL } from '@/i18n'
import { api, toApiError, type ApiError } from '@/lib/api'
import { speak, type Recording } from '@/lib/audio'
import { useApp } from '@/lib/store'
import type { SpeakingPromptView } from '../../contract'
import { analysisOf, transcribeSafe } from '../lib/shared'
import { FeedbackPanel, MetricsPanel } from './Panels'
import { SPEAK_PASS, SessionSummary } from './SessionSummary'

/** Số lần nên nói mỗi câu (lời dặn của bài nói đuổi) */
const GOAL = 3

// Màn shadowing/nghe-lặp từng câu
export function SentencePractice({
  prompt,
  aiReady,
  onSaved,
}: {
  prompt: SpeakingPromptView
  aiReady: boolean
  onSaved: () => void
}) {
  const L = useL()
  const isRepeat = prompt.kind === 'repeat'
  const [idx, setIdx] = useState(0)
  const [showText, setShowText] = useState(!isRepeat)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<ApiError | null>(null)
  const [session, setSession] = useState<SpeakingSession | null>(null)
  const [recUrl, setRecUrl] = useState<string | null>(null)
  const [best, setBest] = useState<Record<number, number>>({})
  const [tries, setTries] = useState<Record<number, number>>({})
  const [xp, setXp] = useState(0)
  const [finished, setFinished] = useState(false)
  const sentence = prompt.sentences[idx] ?? ''
  const tryCount = tries[idx] ?? 0
  const lastScore = session?.measured.wordAccuracy ?? null

  // Chuyển sang câu khác
  const go = (i: number) => {
    setFinished(false)
    setIdx(i)
    setSession(null)
    setRecUrl(null)
    setError(null)
    setShowText(!isRepeat)
  }

  // Nhận bản ghi, phiên âm và lưu phiên
  const onRecorded = async (rec: Recording) => {
    setRecUrl(rec.url)
    setBusy(true)
    setError(null)
    try {
      const stt = await transcribeSafe(rec, sentence, aiReady)
      if (stt.error) setError(stt.error)
      const res = await api('speaking:submit', {
        mode: prompt.kind === 'repeat' ? 'repeat' : 'shadowing',
        promptId: prompt.id,
        prompt: sentence,
        target: sentence,
        transcript: stt.text,
        analysis: analysisOf(rec),
      })
      setSession(res.session)
      setTries((t) => ({ ...t, [idx]: (t[idx] ?? 0) + 1 }))
      setXp((x) => x + res.reward.xpGained)
      if (res.score !== null) setBest((b) => ({ ...b, [idx]: Math.max(b[idx] ?? 0, res.score ?? 0) }))
      setShowText(true)
      onSaved()
      void useApp.getState().refreshGame()
    } catch (err) {
      setError(toApiError(err))
    } finally {
      setBusy(false)
    }
  }

  const total = prompt.sentences.length
  const last = idx >= total - 1
  const spoken = prompt.sentences.filter((_, i) => (tries[i] ?? 0) > 0).length
  const scored = Object.values(best)
  const avg = scored.length ? scored.reduce((a, b) => a + b, 0) / scored.length : null
  // Câu cần luyện lại: chưa nói, hoặc đã chấm mà dưới ngưỡng
  const weak = prompt.sentences
    .map((text, i) => ({ text, i }))
    .filter(({ i }) => !(tries[i] ?? 0) || (best[i] !== undefined && best[i] < SPEAK_PASS))

  if (finished)
    return (
      <SessionSummary
        promptId={prompt.id}
        unit="sentence"
        total={total}
        spoken={spoken}
        score={avg}
        xp={xp}
        aiReady={aiReady}
        items={weak.map(({ text, i }) => ({
          key: String(i),
          text,
          score: best[i] ?? null,
          missed: !(tries[i] ?? 0),
          onRetry: () => go(i),
        }))}
        onRetryWeak={weak.length ? () => go(weak[0]?.i ?? 0) : undefined}
        onRestart={() => (setTries({}), setBest({}), setXp(0), go(0))}
      />
    )

  return (
    <div className="space-y-5">
      {/* Vạch tiến độ: mỗi câu một ô có số, màu theo điểm tốt nhất, kèm chú thích */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <div className="flex flex-wrap gap-1.5" data-testid="speaking-steps">
          {prompt.sentences.map((_, i) => (
            <button
              key={i}
              type="button"
              onClick={() => go(i)}
              aria-current={i === idx ? 'step' : undefined}
              className={cx(
                'flex h-8 min-w-8 items-center justify-center rounded-control border px-2 text-body tabular-nums transition-colors',
                i === idx
                  ? 'border-accent bg-accent/15 font-semibold text-accent ring-1 ring-accent'
                  : best[i] !== undefined
                    ? best[i] >= SPEAK_PASS
                      ? 'border-success/50 bg-success/15 text-success'
                      : 'border-warning/50 bg-warning/15 text-warning'
                    : (tries[i] ?? 0) > 0
                      ? 'border-line-strong bg-surface-2'
                      : 'border-line bg-surface hover:border-line-strong',
              )}
              aria-label={L(`Sentence ${i + 1}`, `Câu ${i + 1}`)}
            >
              {i + 1}
            </button>
          ))}
        </div>
        {scored.length > 0 && (
          <span className="flex items-center gap-3 text-caption text-muted">
            <span className="flex items-center gap-1">
              <span className="size-2.5 rounded-full bg-success" />
              {L('≥ 80% matched', 'khớp ≥ 80%')}
            </span>
            <span className="flex items-center gap-1">
              <span className="size-2.5 rounded-full bg-warning" />
              {L('practise again', 'nên luyện lại')}
            </span>
          </span>
        )}
      </div>

      <Card className="text-center">
        {/* Duyệt GĐ4: số câu và lời dặn chung một dòng, để hàng Câu trước/Câu tiếp còn trong màn đầu 1024×680 */}
        <div className="text-caption text-muted">
          <span className="font-semibold tabular-nums">
            {L('Sentence', 'Câu')} {idx + 1}/{total}
          </span>
          {' · '}
          {isRepeat
            ? L('Listen, then repeat from memory without reading.', 'Nghe rồi nhắc lại theo trí nhớ, không nhìn chữ.')
            : L('Listen, then speak along at the same speed and rhythm.', 'Nghe rồi nói theo cùng tốc độ và nhịp điệu.')}
        </div>
        <AnimatePresence mode="wait">
          <motion.p
            key={`${idx}-${showText}`}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            className={cx(
              'mx-auto mt-3 max-w-2xl font-display text-subtitle font-normal leading-snug',
              !showText && 'blur-md select-none',
            )}
            data-testid="speaking-target"
          >
            {sentence}
          </motion.p>
        </AnimatePresence>
        <div className="mt-3 flex flex-wrap justify-center gap-2">
          <Button variant="secondary" icon={<Volume2 className="size-4" />} onClick={() => void speak(sentence)}>
            {L('Listen', 'Nghe')}
          </Button>
          <Button
            variant="ghost"
            icon={<Turtle className="size-4" />}
            onClick={() => void speak(sentence, { rate: 0.75 })}
          >
            {L('Slowly', 'Chậm')}
          </Button>
          {isRepeat && (
            <Button
              variant="ghost"
              icon={showText ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
              onClick={() => setShowText((v) => !v)}
            >
              {showText ? L('Hide text', 'Ẩn chữ') : L('Show text', 'Hiện chữ')}
            </Button>
          )}
        </div>
        <div className="mt-4 flex justify-center">
          <RecordButton key={idx} maxSeconds={30} disabled={busy} onRecorded={(r) => void onRecorded(r)} />
        </div>
        <p
          className={cx(
            'mt-1 text-caption tabular-nums',
            !isRepeat && tryCount >= GOAL ? 'text-success' : 'text-muted',
          )}
          data-testid="speaking-tries"
        >
          {isRepeat
            ? L(`Said ${tryCount} times`, `Đã nói ${tryCount} lần`)
            : L(`Said ${tryCount}/${GOAL} times`, `Đã nói ${tryCount}/${GOAL} lần`)}
          {/* Kết luận của lượt vừa nói ngay dưới nút ghi âm, cùng dòng nên nút chuyển câu không bị đẩy */}
          {lastScore !== null && (
            <span className={lastScore >= SPEAK_PASS ? 'text-success' : 'text-warning'}>
              {L(` · ${Math.round(lastScore * 100)}% matched`, ` · khớp ${Math.round(lastScore * 100)}%`)}
            </span>
          )}
        </p>
        {busy && (
          <div className="mt-3 flex items-center justify-center gap-2 text-body text-muted">
            <Spinner className="size-4" />
            {aiReady ? L('Transcribing and measuring…', 'Đang chuyển thành chữ và đo…') : L('Measuring…', 'Đang đo…')}
          </div>
        )}
        {/* Nút chuyển câu ở vị trí cố định ngay dưới nút ghi âm: kết quả hiện bên dưới, không đẩy nút đi */}
        <div className="mt-4 flex justify-between border-t border-line pt-3">
          <Button
            variant="ghost"
            icon={<ArrowLeft className="size-4" />}
            disabled={idx === 0}
            onClick={() => go(idx - 1)}
          >
            {L('Previous', 'Câu trước')}
          </Button>
          {last ? (
            <Button
              variant={session || spoken > 0 ? 'primary' : 'secondary'}
              icon={<Flag className="size-4" />}
              onClick={() => setFinished(true)}
              data-testid="speaking-finish"
            >
              {L('Finish', 'Hoàn thành')}
            </Button>
          ) : (
            <Button
              variant={session ? 'primary' : 'secondary'}
              icon={<ArrowRight className="size-4" />}
              onClick={() => go(idx + 1)}
              data-testid="speaking-next-sentence"
            >
              {L('Next sentence', 'Câu tiếp')}
            </Button>
          )}
        </div>
      </Card>

      {error && <ErrorState error={error} compact />}

      {session && (
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="space-y-4">
          <Card>
            <MetricsPanel
              key={session.id}
              measured={session.measured}
              transcript={session.transcript || null}
              aiReady={aiReady}
              recordingUrl={recUrl}
              modelText={sentence}
            />
          </Card>
          <FeedbackPanel key={session.id} session={session} aiReady={aiReady} />
        </motion.div>
      )}
    </div>
  )
}

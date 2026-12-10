// Nói đuổi và nghe-nhắc lại: nghe câu mẫu, ghi âm, xem kết quả và nhận xét AI (như desktop SentencePractice).
// PLAN UX 4.8: nút ghi âm nằm trong thanh đáy cạnh nút chuyển câu (vị trí cố định); kết quả chính (% khớp, từ thiếu)
// đứng ngay sau thẻ câu, số đo thu gọn; câu cuối có "Hoàn thành" → màn hoàn thành chung.
import { ArrowLeft, ArrowRight, Check, Eye, EyeOff, Turtle, Volume2 } from 'lucide-react'
import { useState } from 'react'
import { SPEAKING_TEXT } from '@shared/speakingRoom'
import { MicNotice, RecordAction, RecordStatus, TakePlayback, useRecordControl } from '../../../components/Record'
import { Button, Card, Notice, cx } from '../../../components/ui'
import { processRecording } from '../../../lib/en-produce/audio'
import type { PromptItem, SessionView } from '../../../lib/en-produce/speaking'
import { speak, useStopSpeechOnLeave, type Recording } from '../../../lib/media'
import { client, useApp } from '../../../store'
import { commitSession } from './actions'
import { AiNote, BottomBar, FeedbackPanel, MetricsPanel, SessionSummary } from './parts'

const MAX_SECONDS = 30

export default function Sentence({ prompt }: { prompt: PromptItem }) {
  useStopSpeechOnLeave()
  const lang = useApp((s) => s.lang)
  const isRepeat = prompt.kind === 'repeat'
  const total = prompt.sentences.length
  const [idx, setIdx] = useState(0)
  const [showText, setShowText] = useState(!isRepeat)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [session, setSession] = useState<SessionView | null>(null)
  const [xp, setXp] = useState(0)
  const [recUrl, setRecUrl] = useState<string | null>(null)
  // Điểm tốt nhất của mỗi câu đã nói (null = đã nói nhưng chưa chấm được)
  const [best, setBest] = useState<Record<number, number | null>>({})
  const [finished, setFinished] = useState(false)
  const sentence = prompt.sentences[idx] ?? ''
  const last = idx >= total - 1

  // Chuyển sang câu khác
  const go = (i: number) => {
    setIdx(i)
    setSession(null)
    setRecUrl(null)
    setError(null)
    setShowText(!isRepeat)
  }

  // Nhận bản ghi: đo quãng nghỉ, chuyển thành chữ rồi lưu phiên
  const onRecorded = async (rec: Recording) => {
    setRecUrl(rec.url)
    setBusy(true)
    setError(null)
    const p = await processRecording(client, rec, sentence)
    if (p.error) setError(`${p.error} Bản ghi vẫn được lưu với số đo thời lượng và quãng nghỉ.`)
    const res = commitSession({
      mode: isRepeat ? 'repeat' : 'shadowing',
      promptId: prompt.id,
      prompt: sentence,
      target: sentence,
      transcript: p.text,
      analysis: p.analysis,
      title: prompt.title,
    })
    setSession(res.session)
    setXp((x) => x + res.xp)
    const at = idx
    setBest((b) => ({
      ...b,
      [at]: res.score === null ? (b[at] ?? null) : Math.max(b[at] ?? 0, res.score),
    }))
    setShowText(true)
    setBusy(false)
  }

  const rec = useRecordControl({ maxSeconds: MAX_SECONDS, busy, onRecorded: (r) => void onRecorded(r) })

  const restart = () => {
    setFinished(false)
    setBest({})
    setXp(0)
    go(0)
  }

  if (finished)
    return (
      <SessionSummary
        prompt={prompt}
        items={prompt.sentences.map((s, i) => ({ label: s, score: i in best ? best[i] : undefined }))}
        xp={xp}
        onRetryWeak={(i) => {
          setFinished(false)
          go(i)
        }}
        onRetry={restart}
      />
    )

  const said = Object.keys(best).length

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Các câu">
        {prompt.sentences.map((_, i) => (
          <button
            key={i}
            onClick={() => go(i)}
            className="flex h-11 items-center"
            aria-label={`Câu ${i + 1}`}
            aria-selected={i === idx}
            role="tab"
          >
            <span
              className={cx(
                'block h-2 w-7 rounded-full',
                i === idx
                  ? 'bg-accent'
                  : i in best
                    ? (best[i] ?? 1) >= 0.8
                      ? 'bg-success'
                      : 'bg-warning'
                    : 'bg-surface-3',
              )}
            />
          </button>
        ))}
      </div>

      <Card className="text-center">
        <div className="text-caption font-semibold text-muted">
          Câu {idx + 1}/{total}
        </div>
        <p
          className={cx(
            'mx-auto mt-2 font-display text-subtitle leading-snug font-normal',
            !showText && 'select-none blur-md',
          )}
        >
          {sentence}
        </p>
        <div className="mt-3 flex flex-wrap justify-center gap-2">
          <Button icon={<Volume2 className="size-4" />} onClick={() => speak(sentence)}>
            Nghe
          </Button>
          <Button variant="ghost" icon={<Turtle className="size-4" />} onClick={() => speak(sentence, { rate: 0.75 })}>
            Chậm
          </Button>
          {isRepeat && (
            <Button
              variant="ghost"
              icon={showText ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
              onClick={() => setShowText((v) => !v)}
            >
              {showText ? 'Ẩn chữ' : 'Hiện chữ'}
            </Button>
          )}
        </div>
        <p className="mt-2 text-sm text-muted">
          {isRepeat ? 'Nghe rồi nhắc lại theo trí nhớ, không nhìn chữ.' : 'Nghe rồi nói theo cùng tốc độ và nhịp điệu.'}
        </p>
        <div className="mt-3">
          <RecordStatus
            phase={rec.phase}
            elapsedSec={rec.elapsedSec}
            maxSeconds={MAX_SECONDS}
            action={session ? 'Ghi lại' : undefined}
          />
        </div>
      </Card>

      <MicNotice state={rec.blocked} />
      {error && <Notice tone="warning">{error}</Notice>}

      {session && (
        <div className="space-y-3">
          <MetricsPanel measured={session.measured} transcript={session.transcript || null} />
          <TakePlayback url={recUrl} model={sentence} />
          <FeedbackPanel key={session.key} session={session} prompt={prompt} />
        </div>
      )}
      <AiNote />

      <BottomBar>
        <Button
          variant="ghost"
          className="w-11 px-0"
          icon={<ArrowLeft className="size-4" />}
          aria-label="Câu trước"
          disabled={idx === 0 || rec.phase !== 'idle'}
          onClick={() => go(idx - 1)}
        />
        <RecordAction
          className="flex-1"
          phase={rec.phase}
          elapsedSec={rec.elapsedSec}
          blocked={rec.blocked}
          again={!!session}
          primary={!session}
          onClick={rec.toggle}
        />
        {last ? (
          <Button
            variant={session ? 'primary' : 'secondary'}
            className="flex-1"
            icon={<Check className="size-4" />}
            disabled={said === 0 || rec.phase !== 'idle'}
            onClick={() => setFinished(true)}
            data-testid="speaking-finish"
          >
            {SPEAKING_TEXT[lang].finish}
          </Button>
        ) : (
          <Button
            variant={session ? 'primary' : 'secondary'}
            className="flex-1"
            icon={<ArrowRight className="size-4" />}
            disabled={rec.phase !== 'idle'}
            onClick={() => go(idx + 1)}
          >
            Câu tiếp
          </Button>
        )}
      </BottomBar>
    </div>
  )
}

// Nói đuổi và nghe-nhắc lại: nghe câu mẫu, ghi âm, xem số đo và nhận xét AI (như desktop SentencePractice)
import { ArrowLeft, ArrowRight, Eye, EyeOff, Turtle, Volume2 } from 'lucide-react'
import { useState } from 'react'
import { Button, Card, Notice, Spinner, cx } from '../../../components/ui'
import { processRecording } from '../../../lib/en-produce/audio'
import type { PromptItem, SessionView } from '../../../lib/en-produce/speaking'
import { speak, useStopSpeechOnLeave, type Recording } from '../../../lib/media'
import { client } from '../../../store'
import { commitSession } from './actions'
import { AiNote, BottomBar, FeedbackPanel, MetricsPanel, RecordButton } from './parts'

export default function Sentence({ prompt }: { prompt: PromptItem }) {
  useStopSpeechOnLeave()
  const isRepeat = prompt.kind === 'repeat'
  const [idx, setIdx] = useState(0)
  const [showText, setShowText] = useState(!isRepeat)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [session, setSession] = useState<SessionView | null>(null)
  const [xp, setXp] = useState(0)
  const [recUrl, setRecUrl] = useState<string | null>(null)
  const [best, setBest] = useState<Record<number, number>>({})
  const sentence = prompt.sentences[idx] ?? ''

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
    setXp(res.xp)
    if (res.score !== null) setBest((b) => ({ ...b, [idx]: Math.max(b[idx] ?? 0, res.score ?? 0) }))
    setShowText(true)
    setBusy(false)
  }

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
          >
            <span
              className={cx(
                'block h-2 w-7 rounded-full',
                i === idx
                  ? 'bg-accent'
                  : best[i] !== undefined
                    ? (best[i] ?? 0) >= 0.8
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
          Câu {idx + 1}/{prompt.sentences.length}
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
        <div className="mt-4">
          <RecordButton key={idx} maxSeconds={30} disabled={busy} onRecorded={(r) => void onRecorded(r)} />
        </div>
        {busy && (
          <div className="mt-3 flex items-center justify-center gap-2 text-sm text-muted">
            <Spinner /> Đang đo và chuyển thành chữ…
          </div>
        )}
      </Card>

      {error && <Notice tone="warning">{error}</Notice>}

      {session && (
        <div className="space-y-3">
          {xp > 0 && <p className="text-sm font-semibold text-accent">+{xp} XP</p>}
          {recUrl && (
            <div className="flex items-center gap-2 rounded-card border border-line bg-surface p-2">
              <audio controls src={recUrl} className="h-10 min-w-0 flex-1" />
              <Button size="sm" variant="ghost" icon={<Volume2 className="size-4" />} onClick={() => speak(sentence)}>
                Mẫu
              </Button>
            </div>
          )}
          <MetricsPanel measured={session.measured} transcript={session.transcript || null} />
          <FeedbackPanel key={session.key} session={session} prompt={prompt} />
        </div>
      )}
      <AiNote />

      <BottomBar>
        <Button
          variant="ghost"
          icon={<ArrowLeft className="size-4" />}
          disabled={idx === 0}
          onClick={() => go(idx - 1)}
        >
          Trước
        </Button>
        <Button
          variant={session ? 'primary' : 'secondary'}
          className="flex-1"
          icon={<ArrowRight className="size-4" />}
          disabled={idx >= prompt.sentences.length - 1}
          onClick={() => go(idx + 1)}
        >
          Câu tiếp
        </Button>
      </BottomBar>
    </div>
  )
}

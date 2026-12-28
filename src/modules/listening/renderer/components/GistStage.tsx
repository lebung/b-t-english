// Stage 1 – Gist: nghe cả track không xem chữ rồi trả lời câu hỏi hiểu
import { Eye, EyeOff } from 'lucide-react'
import { useState } from 'react'
import { shuffled } from '@core/shuffle'
import type { ListeningTrack } from '@shared/content'
import { QuizQuestion } from '@/components/learning'
import { Button, cx } from '@/components/ui'
import { useL } from '@/i18n'
import { api, useAction } from '@/lib/api'
import type { ListeningSubmitResult } from '../../contract'
import { useStopwatch, type TrackPlayer } from '../lib/usePlayer'
import { StageResult } from './StageResult'

// Stage Gist
export function GistStage({
  track,
  player,
  onSaved,
  onNext,
}: {
  track: ListeningTrack
  player: TrackPlayer
  onSaved: () => void
  onNext: () => void
}) {
  const L = useL()
  const [answers, setAnswers] = useState<Record<string, number>>({})
  const [round, setRound] = useState(0)
  const watch = useStopwatch()
  const submit = useAction(async (correct: number, given: Record<string, number>) => {
    const res = await api('listening:submit', {
      runId,
      trackId: track.id,
      mode: 'gist',
      lines: track.questions.map((q, line) => ({ line, accuracy: Number(given[q.id] === q.answerIndex), attempts: 1 })),
      correct,
      total: track.questions.length,
      speed: player.speed,
      durationSec: watch.seconds(),
    })
    onSaved()
    return res
  })
  const [runId, setRunId] = useState(() => crypto.randomUUID())
  const [result, setResult] = useState<ListeningSubmitResult | undefined>()

  // Mỗi vòng xáo thứ tự câu hỏi (lựa chọn do QuizQuestion xáo)
  const [questions, setQuestions] = useState(() => shuffled(track.questions))
  const [showTranscript, setShowTranscript] = useState(false)
  const answered = Object.keys(answers).length
  const correct = track.questions.filter((q) => answers[q.id] === q.answerIndex).length

  const answer = async (qid: string, choice: number) => {
    const next = { ...answers, [qid]: choice }
    setAnswers(next)
    if (Object.keys(next).length === track.questions.length) {
      const c = track.questions.filter((q) => next[q.id] === q.answerIndex).length
      setResult(await submit.run(c, next))
    }
  }

  const retry = () => {
    setAnswers({})
    setRunId(crypto.randomUUID())
    setResult(undefined)
    setRound((r) => r + 1)
    setQuestions(shuffled(track.questions))
    setShowTranscript(false)
    watch.reset()
  }

  return (
    <div
      className="space-y-5 min-[1280px]:grid min-[1280px]:h-[calc(100vh-17rem)] min-[1280px]:grid-cols-[minmax(0,65fr)_minmax(0,35fr)] min-[1280px]:items-stretch min-[1280px]:gap-6 min-[1280px]:space-y-0"
      data-testid="listening-gist"
    >
      <div className="min-w-0 space-y-4 min-[1280px]:min-h-0 min-[1280px]:overflow-y-auto min-[1280px]:pr-2">
        <div className="rounded-card border border-line bg-surface p-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-body text-muted">
              {showTranscript ? <Eye className="size-4 shrink-0" /> : <EyeOff className="size-4 shrink-0" />}
              {showTranscript
                ? L(
                    'Transcript is visible. Click a line to hear it again.',
                    'Đang hiện văn bản. Bấm vào một câu để nghe lại.',
                  )
                : L(
                    'The text is hidden. Play the whole track (twice if you need), then answer. Tap a line to hear it again.',
                    'Văn bản được ẩn. Nghe cả bài (hai lần nếu cần) rồi trả lời. Bấm vào một câu để nghe lại.',
                  )}
            </div>
            {/* Chỉ mở lời thoại sau khi trả lời xong: đọc chữ rồi trả lời thì không còn là nghe */}
            {result && (
              <Button
                size="sm"
                variant="ghost"
                icon={showTranscript ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                onClick={() => setShowTranscript((v) => !v)}
                data-testid="listening-transcript-toggle"
              >
                {showTranscript ? L('Hide transcript', 'Ẩn văn bản') : L('Show transcript', 'Hiện văn bản')}
              </Button>
            )}
          </div>
          <div className={cx('flex flex-wrap gap-1.5', showTranscript && 'flex-col gap-2')}>
            {track.lines.map((l, i) => {
              const sp = track.speakers.find((s) => s.id === l.speaker)
              const active = player.current === i && player.playing
              return (
                <button
                  key={i}
                  onClick={() => void player.playLine(i)}
                  className={cx(
                    'rounded-control border px-2.5 py-1 text-left transition',
                    showTranscript ? 'py-2 text-body' : 'text-caption',
                    active
                      ? 'border-accent bg-accent/15 text-accent'
                      : 'border-line text-muted hover:border-line-strong hover:text-text',
                  )}
                >
                  <span className="font-semibold tabular-nums">
                    {i + 1}
                    {track.speakers.length > 1 && sp ? ` · ${sp.name}` : ''}
                  </span>
                  {showTranscript && <span className="mt-0.5 block text-text">{l.text}</span>}
                </button>
              )
            })}
          </div>
        </div>
      </div>

      <div className="min-w-0 space-y-4 min-[1280px]:min-h-0 min-[1280px]:overflow-y-auto min-[1280px]:pr-1">
        <div className="space-y-3">
          {questions.map((q, i) => (
            <QuizQuestion
              key={`${round}-${q.id}`}
              q={q}
              index={i}
              answered={answers[q.id] ?? null}
              onAnswer={(choice) => void answer(q.id, choice)}
            />
          ))}
        </div>

        <div className="text-body text-muted tabular-nums">
          {L(`Answered ${answered}/${track.questions.length}`, `Đã trả lời ${answered}/${track.questions.length}`)}
          {answered > 0 && ` · ${L(`${correct} correct`, `${correct} câu đúng`)}`}
        </div>

        {(result || submit.pending || submit.error) && (
          <StageResult
            result={result}
            pending={submit.pending}
            error={submit.error}
            title={L('Gist complete', 'Hoàn thành nghe ý chính')}
            onRetry={retry}
            onResubmit={() => void submit.run(correct, answers).then(setResult)}
            onNext={onNext}
            nextLabel={L('Go to dictation', 'Sang chép chính tả')}
          />
        )}
      </div>
    </div>
  )
}

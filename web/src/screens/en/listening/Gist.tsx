// Chặng 1 – Ý chính: nghe cả bài không xem chữ rồi trả lời câu hỏi hiểu
import { EyeOff } from 'lucide-react'
import { useState } from 'react'
import { shuffled } from '@core/shuffle'
import type { ListeningTrack } from '@shared/content'
import { Card, cx } from '../../../components/ui'
import { submitRows, type SubmitResult } from '../../../lib/en-media/listening'
import { QuizQuestion } from '../../../lib/en-media/parts'
import { useApp } from '../../../store'
import { useStopwatch, type TrackPlayer } from './hooks'
import { StageResult } from './StageResult'

export function GistStage({
  track,
  player,
  onNext,
}: {
  track: ListeningTrack
  player: TrackPlayer
  onNext: () => void
}) {
  const [answers, setAnswers] = useState<Record<string, number>>({})
  const [round, setRound] = useState(0)
  const [questions, setQuestions] = useState(() => shuffled(track.questions))
  const [runId, setRunId] = useState(() => crypto.randomUUID())
  const [result, setResult] = useState<SubmitResult | null>(null)
  const watch = useStopwatch()
  const answered = Object.keys(answers).length
  const correct = track.questions.filter((q) => answers[q.id] === q.answerIndex).length

  const answer = (qid: string, choice: number) => {
    const next = { ...answers, [qid]: choice }
    setAnswers(next)
    if (Object.keys(next).length === track.questions.length) {
      const c = track.questions.filter((q) => next[q.id] === q.answerIndex).length
      const st = useApp.getState()
      const res = submitRows(
        st.cache,
        track,
        {
          mode: 'gist',
          runId,
          lines: track.questions.map((q, line) => ({
            line,
            accuracy: Number(next[q.id] === q.answerIndex),
            attempts: 1,
          })),
          correct: c,
          total: track.questions.length,
          speed: player.speed,
          durationSec: watch.seconds(),
        },
        new Date(),
      )
      st.commit(res.rows)
      setResult(res)
    }
  }

  const retry = () => {
    setAnswers({})
    setRunId(crypto.randomUUID())
    setResult(null)
    setRound((r) => r + 1)
    setQuestions(shuffled(track.questions))
    watch.reset()
  }

  return (
    <div className="space-y-3" data-testid="listening-gist">
      <Card padding="sm">
        <p className="mb-2 flex gap-2 text-body text-muted">
          <EyeOff className="mt-0.5 size-4 shrink-0" />
          Văn bản được ẩn. Bấm nút phát ở đáy màn để nghe cả bài (hai lần nếu cần) rồi trả lời. Bấm số câu để nghe lại
          câu đó.
        </p>
        <div className="flex flex-wrap gap-1.5">
          {track.lines.map((l, i) => {
            const sp = track.speakers.find((s) => s.id === l.speaker)
            return (
              <button
                key={i}
                type="button"
                onClick={() => void player.playLine(i)}
                className={cx(
                  'min-h-11 rounded-control border px-3 text-body',
                  player.current === i && player.playing
                    ? 'border-accent bg-accent/15 text-accent'
                    : 'border-line text-muted active:bg-surface-2',
                )}
              >
                {i + 1}
                {track.speakers.length > 1 && sp ? ` · ${sp.name}` : ''}
              </button>
            )
          })}
        </div>
      </Card>

      <div className="space-y-2">
        {questions.map((q, i) => (
          <QuizQuestion
            key={`${round}-${q.id}`}
            q={q}
            index={i}
            answered={answers[q.id] ?? null}
            onAnswer={(choice) => answer(q.id, choice)}
          />
        ))}
      </div>

      <p className="px-1 text-body text-muted">
        Đã trả lời {answered}/{track.questions.length}
        {answered > 0 && ` · ${correct} câu đúng`}
      </p>

      {result && (
        <StageResult
          result={result}
          title="Hoàn thành nghe ý chính"
          onRetry={retry}
          onNext={onNext}
          nextLabel="Sang chép chính tả"
        />
      )}
    </div>
  )
}

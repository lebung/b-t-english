// Chặng 1 – Ý chính: câu hỏi từng bước, bảng kéo lên xem câu nghe và lời thoại bất cứ lúc nào
import { Eye, EyeOff, FileText } from 'lucide-react'
import { useState } from 'react'
import { shuffled } from '@core/shuffle'
import type { ListeningTrack } from '@shared/content'
import { Button, cx, ProgressBar, Sheet } from '../../../components/ui'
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
  const [qIdx, setQIdx] = useState(0)
  const [docOpen, setDocOpen] = useState(false)
  const [showTranscript, setShowTranscript] = useState(false)
  const [questions, setQuestions] = useState(() => shuffled(track.questions))
  const [runId, setRunId] = useState(() => crypto.randomUUID())
  const [result, setResult] = useState<SubmitResult | null>(null)
  const watch = useStopwatch()
  const answered = Object.keys(answers).length
  const correct = track.questions.filter((q) => answers[q.id] === q.answerIndex).length
  const currentQ = questions[qIdx]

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
    setQIdx(0)
    setDocOpen(false)
    setShowTranscript(false)
    setRunId(crypto.randomUUID())
    setResult(null)
    setRound((r) => r + 1)
    setQuestions(shuffled(track.questions))
    watch.reset()
  }

  return (
    <div className="space-y-3" data-testid="listening-gist">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-body font-semibold text-muted tabular-nums">
          Câu {Math.min(qIdx + 1, questions.length)}/{questions.length} · đã trả lời {answered}/{questions.length}
        </span>
        <Button
          size="sm"
          icon={<FileText className="size-4" />}
          onClick={() => setDocOpen(true)}
          data-testid="listening-doc-sheet-open"
        >
          Xem câu nghe
        </Button>
      </div>

      <ProgressBar value={(qIdx + 1) / Math.max(1, questions.length)} />

      {currentQ && (
        <QuizQuestion
          key={`${round}-${currentQ.id}`}
          q={currentQ}
          index={qIdx}
          answered={answers[currentQ.id] ?? null}
          onAnswer={(choice) => answer(currentQ.id, choice)}
        />
      )}

      {questions.length > 1 && (
        <div className="flex items-center justify-between gap-2">
          <Button
            disabled={qIdx === 0}
            onClick={() => setQIdx((i) => Math.max(0, i - 1))}
            data-testid="listening-quiz-prev"
          >
            Câu trước
          </Button>
          <Button
            disabled={qIdx >= questions.length - 1}
            onClick={() => setQIdx((i) => Math.min(questions.length - 1, i + 1))}
            data-testid="listening-quiz-next"
          >
            Câu tiếp
          </Button>
        </div>
      )}

      <p className="px-1 text-body text-muted tabular-nums">
        Đã trả lời {answered}/{track.questions.length}
        {answered > 0 && ` · ${correct} câu đúng`}
      </p>

      <Sheet open={docOpen} onClose={() => setDocOpen(false)} title="Câu nghe và lời thoại">
        <div className="space-y-3 pb-2" data-testid="listening-doc-sheet">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="min-w-0 flex-1 text-body text-muted">
              {showTranscript ? 'Chạm một câu để nghe lại.' : 'Văn bản đang ẩn để luyện nghe. Chạm số câu để nghe lại.'}
            </p>
            {/* Chỉ mở lời thoại sau khi trả lời xong: đọc chữ rồi trả lời thì không còn là nghe */}
            {result && (
              <Button
                size="sm"
                variant="ghost"
                icon={showTranscript ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                onClick={() => setShowTranscript((v) => !v)}
                data-testid="listening-transcript-toggle"
              >
                {showTranscript ? 'Ẩn văn bản' : 'Hiện văn bản'}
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
                  type="button"
                  onClick={() => void player.playLine(i)}
                  className={cx(
                    'min-h-11 rounded-control border px-3 text-left text-body',
                    showTranscript && 'py-2',
                    active ? 'border-accent bg-accent/15 text-accent' : 'border-line text-muted active:bg-surface-2',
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
      </Sheet>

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

// Từ khó và quiz AI cho chương sách
import { BookmarkPlus, CheckCircle2, RefreshCw, Sparkles, Trophy } from 'lucide-react'
import { useMemo, useState } from 'react'
import { AiBadge, QuizQuestion, SaveWordButton, SpeakButton } from '@/components/learning'
import { Button, Card, CefrBadge, EmptyState, ErrorState, LoadingBlock } from '@/components/ui'
import { useL } from '@/i18n'
import { api, toApiError, useAction } from '@/lib/api'
import { useApp } from '@/lib/store'
import type { BookQuiz, BookQuizResult, BookWord } from '../../contract'
import { en } from '../lib/plural'

// Từ khó của chương, lưu vào từ vựng
export function HardWordsPanel({
  words,
  sourceRef,
  savedWords,
  bookId,
  idx,
  onSaved,
}: {
  words: BookWord[]
  sourceRef: string
  savedWords: Set<string>
  bookId: string
  idx: number
  onSaved: () => void
}) {
  const L = useL()
  const toast = useApp((s) => s.toast)
  const refreshGame = useApp((s) => s.refreshGame)
  const [busy, setBusy] = useState(false)
  const unsaved = words.filter((w) => !savedWords.has(w.word.toLowerCase())).length
  const saveAll = async () => {
    setBusy(true)
    try {
      const res = await api('reading:saveHardWords', { id: bookId, idx })
      toast({
        kind: 'success',
        title: L(`Saved ${res.saved} words to your vocabulary`, `Đã lưu ${res.saved} từ vào sổ từ vựng`),
        body: L('They come back in your flashcard reviews.', 'Các từ này sẽ xuất hiện khi bạn ôn thẻ từ.'),
      })
      onSaved()
      void refreshGame()
    } catch (err) {
      toast({ kind: 'error', title: toApiError(err).message })
    } finally {
      setBusy(false)
    }
  }
  if (!words.length)
    return (
      <EmptyState
        icon={<CheckCircle2 />}
        title={L('No hard words', 'Không có từ khó')}
        body={L(
          'Every word of this chapter is at or below your reading level.',
          'Mọi từ trong chương đều ở trình độ đọc của bạn hoặc dễ hơn.',
        )}
      />
    )
  return (
    <div className="space-y-2">
      {unsaved > 0 && (
        <Button
          size="sm"
          variant="secondary"
          className="w-full"
          icon={<BookmarkPlus className="size-4" />}
          loading={busy}
          onClick={() => void saveAll()}
          data-testid="chapter-save-words"
        >
          {L(`Save all ${unsaved} to my vocabulary`, `Lưu cả ${unsaved} từ vào sổ từ`)}
        </Button>
      )}
      <ul className="space-y-2" data-testid="chapter-hard-words">
        {words.map((w) => (
          <li key={w.word} className="rounded-card border border-line bg-surface p-3 text-body">
            <div className="flex items-center gap-2">
              <span className="font-semibold">{w.word}</span>
              {w.form !== w.word.toLowerCase() && <span className="text-caption text-faint">({w.form})</span>}
              <CefrBadge level={w.cefr} />
              <span className="ml-auto flex items-center">
                <SpeakButton text={w.word} />
                {!savedWords.has(w.word.toLowerCase()) && (
                  <SaveWordButton
                    compact
                    sourceModule="reading"
                    sourceRef={sourceRef}
                    seed={{
                      word: w.word,
                      ipa: w.ipa ?? undefined,
                      pos: w.pos ?? undefined,
                      meaningVi: w.vi.join('; '),
                      cefr: w.cefr,
                    }}
                  />
                )}
              </span>
            </div>
            {w.ipa && <div className="font-mono text-caption text-faint">/{w.ipa.replace(/^\/|\/$/g, '')}/</div>}
            <div className="mt-1 text-muted">{w.vi.join('; ')}</div>
            {w.count > 1 && (
              <div className="mt-1 text-caption text-faint">
                {L(`${en(w.count, 'time')} in this chapter`, `${w.count} lần trong chương`)}
              </div>
            )}
          </li>
        ))}
      </ul>
    </div>
  )
}

// Quiz đọc hiểu của chương
export function ChapterQuizPanel({
  bookId,
  idx,
  onDone,
}: {
  bookId: string
  idx: number
  onDone?: (r: BookQuizResult) => void
}) {
  const L = useL()
  const [quiz, setQuiz] = useState<BookQuiz | null>(null)
  const [answers, setAnswers] = useState<(number | null)[]>([])
  const [result, setResult] = useState<BookQuizResult | null>(null)
  const load = useAction((fresh: boolean) => api('reading:chapterQuiz', { id: bookId, idx, fresh }))
  const check = useAction((a: number[]) => api('reading:checkChapterQuiz', { id: bookId, idx, answers: a }))
  const open = async (fresh: boolean) => {
    const q = await load.run(fresh)
    if (!q) return
    setQuiz(q)
    setAnswers(q.questions.map(() => null))
    setResult(null)
  }
  const submit = async () => {
    const r = await check.run(answers.map((a) => (a === null ? -1 : a)))
    if (!r) return
    setResult(r)
    onDone?.(r)
  }
  const allAnswered = useMemo(() => answers.length > 0 && answers.every((a) => a !== null), [answers])

  return (
    <Card className="space-y-4" data-testid="chapter-quiz">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-display text-subtitle font-semibold">
            {L('Check your understanding', 'Kiểm tra mức hiểu chương')}
          </h3>
          <p className="text-body text-muted">
            {L(
              'A few questions on this chapter, written by AI from its text.',
              'Vài câu hỏi về chương này, do AI soạn từ chính nội dung chương.',
            )}
          </p>
        </div>
        <AiBadge />
      </div>
      {!quiz ? (
        load.pending ? (
          <LoadingBlock rows={3} />
        ) : (
          <div className="flex flex-wrap items-center gap-3">
            {load.error && <ErrorState error={load.error} compact onRetry={() => void open(false)} />}
            <Button
              variant="primary"
              icon={<Sparkles className="size-4" />}
              onClick={() => void open(false)}
              data-testid="chapter-quiz-start"
            >
              {L('Questions on this chapter', 'Làm câu hỏi về chương')}
            </Button>
          </div>
        )
      ) : (
        <>
          {quiz.last && !result && (
            <p className="text-body text-muted">
              {L(
                `Last time: ${quiz.last.correct}/${quiz.last.total} correct.`,
                `Lần trước: đúng ${quiz.last.correct}/${quiz.last.total} câu.`,
              )}
            </p>
          )}
          {quiz.questions.map((q, i) => (
            <QuizQuestion
              key={`${q.id}-${result ? 'done' : 'open'}`}
              q={q}
              index={i}
              answered={answers[i]}
              onAnswer={(choice) => !result && setAnswers((prev) => prev.map((a, k) => (k === i ? choice : a)))}
            />
          ))}
          {result ? (
            <div
              className="flex flex-wrap items-center justify-between gap-3 rounded-card bg-surface-2 p-3"
              data-testid="chapter-quiz-result"
            >
              <span className="flex items-center gap-2 font-semibold">
                <Trophy className="size-5 text-warning" />
                {L(`${result.score}/${result.total} correct`, `Đúng ${result.score}/${result.total} câu`)}
                {result.skill && (
                  <span className="text-caption font-normal text-muted">
                    {L(
                      `Reading ${result.skill.cefr} · ${Math.round(result.skill.score)}%`,
                      `Kỹ năng đọc ${result.skill.cefr} · ${Math.round(result.skill.score)}%`,
                    )}
                  </span>
                )}
              </span>
              <span className="flex gap-2">
                <Button size="sm" variant="secondary" onClick={() => void open(false)}>
                  {L('Try again', 'Làm lại')}
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  icon={<RefreshCw className="size-4" />}
                  loading={load.pending}
                  onClick={() => void open(true)}
                >
                  {L('New questions', 'Câu hỏi mới')}
                </Button>
              </span>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-end gap-3">
              {check.error && <ErrorState error={check.error} compact onRetry={() => void submit()} />}
              <Button
                variant="primary"
                disabled={!allAnswered}
                loading={check.pending}
                onClick={() => void submit()}
                data-testid="chapter-quiz-submit"
              >
                {L('Check answers', 'Chấm bài')}
              </Button>
            </div>
          )}
        </>
      )}
    </Card>
  )
}

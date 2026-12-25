// Lượt luyện ngữ pháp (Drill của desktop): chấm từng câu, chuỗi đúng, AI giải thích câu sai, tổng kết và lưu tiến độ
import { ArrowRight, Check, Crown, Flame, RotateCcw, Sparkles, Trophy, WandSparkles, X } from 'lucide-react'
import { Fragment, useRef, useState } from 'react'
import type { Cefr, GrammarTopic } from '@shared/content'
import { Button, Card, Chip, cx, Input, LinkButton, Notice, ProgressBar } from '../../../components/ui'
import { aiErrorText } from '../../../lib/ai'
import { grammarExplainAi, type MistakeExplanation } from '../../../lib/en-core/ai'
import {
  checkAnswer,
  fillGap,
  submitRows,
  type GrammarExercise,
  type SubmitResult,
  type TopicCard,
} from '../../../lib/en-core/grammar'
import { client, useApp } from '../../../store'
import { BottomBar } from '../vocab/parts'

interface Answer {
  exercise: GrammarExercise
  given: string
  correct: boolean
}

export function Drill({
  topic,
  exercises,
  isAi,
  level,
  next,
  onRestart,
  onMore,
  moreLoading,
  onExit,
}: {
  topic: GrammarTopic
  exercises: GrammarExercise[]
  isAi: boolean
  level: Cefr
  next: TopicCard | null
  onRestart: () => void
  onMore: () => void
  moreLoading: boolean
  onExit: () => void
}) {
  const [index, setIndex] = useState(0)
  const [answers, setAnswers] = useState<Answer[]>([])
  const [text, setText] = useState('')
  const [streak, setStreak] = useState(0)
  const [best, setBest] = useState(0)
  const [result, setResult] = useState<SubmitResult | null>(null)
  const started = useRef(Date.now())
  const ex = exercises[index]
  const current = answers[index]

  const answer = (given: string) => {
    if (!ex || current) return
    const correct = checkAnswer(ex, given)
    setAnswers((a) => [...a, { exercise: ex, given, correct }])
    const s = correct ? streak + 1 : 0
    setStreak(s)
    setBest((b) => Math.max(b, s))
  }

  // Lưu kết quả như grammar:submit (lesson_attempts, learner_mistakes, activity/XP, skill_levels)
  const submitted = useRef(false)
  const finish = () => {
    if (submitted.current) return
    const cache = useApp.getState().cache
    const res = submitRows(
      cache,
      topic,
      answers.map((a) => ({ exercise: a.exercise, given: a.given })),
      (Date.now() - started.current) / 1000,
      new Date(),
    )
    useApp.getState().commit(res.rows)
    submitted.current = true
    setResult(res)
  }

  const goNext = () => {
    if (!current) return
    if (index + 1 < exercises.length) {
      setIndex(index + 1)
      setText('')
    } else if (!result) finish()
  }

  if (result)
    return (
      <Summary
        answers={answers}
        result={result}
        best={best}
        topic={topic}
        level={level}
        next={next}
        onRestart={onRestart}
        onMore={onMore}
        moreLoading={moreLoading}
        onExit={onExit}
      />
    )
  if (!ex) return null
  const parts = ex.prompt.split('___')

  return (
    <div className="flex min-h-[calc(100dvh-8rem)] flex-col">
      <div className="mb-3 flex items-center gap-3">
        <span className="text-body text-muted">
          {index + 1}/{exercises.length}
        </span>
        <ProgressBar value={answers.length / exercises.length} className="flex-1" />
        <span
          className={cx(
            'inline-flex items-center gap-1 rounded-full px-2 py-1 text-body font-bold',
            streak >= 3 ? 'bg-warning/15 text-warning' : 'text-faint',
          )}
          aria-label={`Chuỗi đúng ${streak}`}
        >
          <Flame className="size-4" />
          {streak}
        </span>
      </div>
      <Card className="flex-1">
        <div className="mb-1 text-caption font-semibold text-muted">
          {ex.type === 'gap' ? 'Điền vào chỗ trống' : 'Chọn đáp án đúng'}
        </div>
        {ex.type === 'gap' ? (
          <form
            onSubmit={(e) => {
              e.preventDefault()
              if (!current && text.trim()) answer(text)
            }}
          >
            <p className="font-display text-subtitle leading-relaxed font-normal">
              {parts.map((p, i) => (
                <Fragment key={i}>
                  {p}
                  {i < parts.length - 1 &&
                    (current ? (
                      <span
                        className={cx(
                          'rounded-control px-1.5 font-semibold',
                          current.correct ? 'bg-success/15 text-success' : 'bg-danger/15 text-danger line-through',
                        )}
                      >
                        {current.given || '—'}
                      </span>
                    ) : (
                      <span className="mx-1 inline-block border-b-2 border-dashed border-accent px-2 text-accent">
                        ?
                      </span>
                    ))}
                </Fragment>
              ))}
            </p>
            {!current && (
              <div className="mt-4 flex gap-2">
                <Input
                  autoFocus
                  value={text}
                  maxLength={400}
                  onChange={(e) => setText(e.target.value)}
                  placeholder="Gõ phần còn thiếu"
                  autoComplete="off"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  aria-label="Câu trả lời"
                />
                <Button type="submit" variant="primary" disabled={!text.trim()}>
                  Kiểm tra
                </Button>
              </div>
            )}
          </form>
        ) : (
          <>
            <p className="font-display text-subtitle leading-relaxed font-normal">{ex.prompt}</p>
            <div className="mt-4 grid gap-2">
              {ex.options.map((opt) => {
                const chosen = current?.given === opt
                const isAnswer = checkAnswer(ex, opt)
                return (
                  <button
                    key={opt}
                    type="button"
                    disabled={!!current}
                    onClick={() => answer(opt)}
                    className={cx(
                      'flex min-h-12 items-center gap-3 rounded-card border px-4 py-2 text-left text-body-lg',
                      !current && 'border-line bg-surface-2 active:bg-surface-3',
                      current && isAnswer && 'border-success/50 bg-success/10 text-success',
                      current && chosen && !isAnswer && 'border-danger/50 bg-danger/10 text-danger',
                      current && !chosen && !isAnswer && 'border-line opacity-50',
                    )}
                  >
                    <span className="flex-1">{opt}</span>
                    {current && isAnswer && <Check className="size-4" />}
                    {current && chosen && !isAnswer && <X className="size-4" />}
                  </button>
                )
              })}
            </div>
          </>
        )}
        {current && <Feedback topic={topic} answer={current} streak={streak} level={level} />}
      </Card>
      {current && (
        <BottomBar>
          <Button
            variant="primary"
            size="lg"
            className="w-full"
            icon={<ArrowRight className="size-5" />}
            onClick={goNext}
          >
            {index + 1 < exercises.length ? 'Câu tiếp' : 'Hoàn thành'}
          </Button>
        </BottomBar>
      )}
      {isAi && !current && (
        <p className="mt-2 px-1 text-caption text-faint">Câu do AI tạo – nếu thấy sai, hãy bỏ qua.</p>
      )}
    </div>
  )
}

function Feedback({
  topic,
  answer,
  streak,
  level,
}: {
  topic: GrammarTopic
  answer: Answer
  streak: number
  level: Cefr
}) {
  const [data, setData] = useState<MistakeExplanation | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const ex = answer.exercise
  const correctText = ex.type === 'gap' ? fillGap(ex.prompt, ex.answer) : ex.answer
  const explain = async () => {
    setLoading(true)
    setError(null)
    try {
      setData(await grammarExplainAi(client, { title: topic.title, cefr: topic.cefr }, ex, answer.given, level))
    } catch (e) {
      setError(aiErrorText(e))
    } finally {
      setLoading(false)
    }
  }
  return (
    <div
      role="status"
      className={cx(
        'mt-4 rounded-card border p-3 text-body',
        answer.correct ? 'border-success/40 bg-success/10' : 'border-danger/40 bg-danger/10',
      )}
    >
      <div className="font-semibold">
        {answer.correct ? (streak >= 3 ? `Chính xác! Chuỗi ${streak} câu đúng 🔥` : 'Chính xác!') : 'Chưa đúng'}
      </div>
      {!answer.correct && (
        <div className="mt-1">
          Đáp án: <b>{correctText}</b>
        </div>
      )}
      <p className="mt-1 text-muted">{ex.explanation}</p>
      {!answer.correct && !data && (
        <Button
          variant="ghost"
          className="mt-2 -ml-2"
          icon={<Sparkles className="size-4" />}
          loading={loading}
          onClick={() => void explain()}
        >
          AI giải thích vì sao sai
        </Button>
      )}
      {error && (
        <div className="mt-2">
          <Notice tone="danger">{error}</Notice>
        </div>
      )}
      {data && (
        <div className="mt-3 space-y-1.5 border-t border-line pt-3">
          <p>{data.explanationVi}</p>
          <p className="text-muted">
            <b>Quy tắc:</b> {data.rule}
          </p>
          <p>
            <b>Câu đúng:</b> <span className="text-success">{data.correctedSentence}</span>
          </p>
          <p className="text-muted">
            <b>Mẹo:</b> {data.tip}
          </p>
          <p className="text-caption text-faint">{data.explanationEn}</p>
        </div>
      )}
    </div>
  )
}

function Summary({
  answers,
  result,
  best,
  topic,
  level,
  next,
  onRestart,
  onMore,
  moreLoading,
  onExit,
}: {
  answers: Answer[]
  result: SubmitResult
  best: number
  topic: GrammarTopic
  level: Cefr
  next: TopicCard | null
  onRestart: () => void
  onMore: () => void
  moreLoading: boolean
  onExit: () => void
}) {
  const wrong = answers.filter((a) => !a.correct)
  return (
    <div className="space-y-3">
      <Card className="text-center">
        {result.masteredNow ? (
          <Crown className="mx-auto size-10 text-warning" />
        ) : (
          <Trophy className="mx-auto size-10 text-warning" />
        )}
        <h2 className="mt-2 font-display text-subtitle font-semibold">
          {result.masteredNow ? 'Đã thành thạo chủ điểm!' : 'Hoàn thành lượt luyện'}
        </h2>
        <div className="mt-2 font-display text-display font-semibold">{Math.round(result.score * 100)}%</div>
        <div className="text-body text-muted">
          {result.correct}/{result.total} câu đúng · chuỗi dài nhất {best}
        </div>
        <div className="mt-3 flex flex-wrap justify-center gap-1.5">
          {result.xp > 0 && <Chip tone="accent">+{result.xp} XP</Chip>}
          <Chip>
            Ngữ pháp {result.skill.cefr} · {Math.round(result.skill.score)}/100
          </Chip>
          <Chip tone={result.mastery >= 0.8 ? 'success' : 'neutral'}>
            Thành thạo {Math.round(result.mastery * 100)}%
          </Chip>
        </div>
        {result.mistakesRecorded > 0 && (
          <p className="mt-2 text-caption text-faint">Đã ghi {result.mistakesRecorded} lỗi vào sổ lỗi để ôn lại.</p>
        )}
      </Card>

      {wrong.length > 0 && (
        <Card>
          <div className="mb-2 text-body font-semibold">Câu cần xem lại</div>
          <ul className="space-y-2 text-body">
            {wrong.map((a) => (
              <li key={a.exercise.id}>
                <div className="text-muted">{a.exercise.prompt}</div>
                <div>
                  <span className="text-danger line-through">{a.given || '(bỏ trống)'}</span>{' '}
                  <span className="text-success">→ {a.exercise.answer}</span>
                </div>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Button className="w-full" icon={<WandSparkles className="size-4" />} loading={moreLoading} onClick={onMore}>
        Thêm 6 câu AI cho trình độ {level}
      </Button>
      {next && (
        <LinkButton
          to={`/grammar/topic/${next.id}`}
          onClick={onExit}
          className="flex w-full"
          icon={<ArrowRight className="size-4" />}
        >
          Chủ điểm kế: {next.title}
        </LinkButton>
      )}
      <BottomBar>
        <div className="grid grid-cols-2 gap-2">
          <Button size="lg" onClick={onExit}>
            Về bài học
          </Button>
          <Button variant="primary" size="lg" icon={<RotateCcw className="size-4" />} onClick={onRestart}>
            Luyện lại
          </Button>
        </div>
      </BottomBar>
      <span className="sr-only">{topic.title}</span>
    </div>
  )
}

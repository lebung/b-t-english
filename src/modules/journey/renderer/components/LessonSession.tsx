import { api } from '@/lib/api'
// Phiên học có bước của bài giáo trình (PLAN UX 4.1): thanh tiến độ bước, mỗi bước làm ngay trong trang,
// xong hết và đủ điểm thì tự đánh dấu bài đã học và hiện "Bước tiếp theo". Bước dựng ở ../lessonSteps (dữ liệu sẵn có).
import { Check, RotateCcw } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { NextStepCard, OptionList, PlayRecordingButton, RecordButton, SpeakButton } from '@/components/learning'
import { Button, Card, ProgressBar, cx } from '@/components/ui'
import { lessonResult, lessonRetryText, type LessonScore } from '@shared/lessonResult'
import { useL } from '@/i18n'
import {
  LESSON_STEP_TEXT,
  buildLessonSteps,
  clearLessonSteps,
  currentStepIndex,
  lessonScore,
  loadLessonSteps,
  saveLessonSteps,
  sentenceTokens,
  stepName,
  type ChoiceItem,
  type LearnCard,
  type LessonStep,
  type LessonStepKind,
  type LessonStepSource,
  type OrderItem,
} from '../lessonSteps'

const KEYS = ['a', 'b', 'c', 'd', 'e', 'f']
/** Chữ đọc bằng TTS: bỏ dấu ngoặc của chỗ trống trong mẫu câu */
const spoken = (t: string) => t.replace(/[{}]/g, '')

// Mẫu ngữ pháp: tô các chỗ `{slot}` (chỉ văn bản thuần)
export function Pattern({ text }: { text: string }) {
  const parts = text.split(/(\{[^}]+\})/g).filter(Boolean)
  return (
    <span>
      {parts.map((p, i) =>
        p.startsWith('{') && p.endsWith('}') ? (
          <span
            key={i}
            className="mx-0.5 rounded-control bg-accent/15 px-1.5 py-0.5 font-mono text-caption text-accent"
          >
            {p.slice(1, -1)}
          </span>
        ) : (
          <span key={i}>{p}</span>
        ),
      )}
    </span>
  )
}

/** Kết quả của một bước khi xong */
interface StepDone {
  quiz?: LessonScore
  listen?: LessonScore
}

/** Khung chung của một bước: đếm câu, nội dung, hàng nút (một nút chính bên phải) */
function StepFrame({
  count,
  children,
  back,
  hint,
  primary,
  reveal,
}: {
  count?: string
  children: ReactNode
  back?: ReactNode
  hint?: ReactNode
  primary: ReactNode
  /** Bật lên (đã trả lời) thì cuộn hàng nút vào khung nhìn: ở 1024×680 nút Tiếp không nằm dưới mép màn */
  reveal?: boolean
}) {
  const footer = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (reveal) footer.current?.scrollIntoView({ block: 'nearest' })
  }, [reveal])
  return (
    <div>
      {count && <p className="mb-3 text-caption text-muted tabular-nums">{count}</p>}
      <div className="min-h-40">{children}</div>
      <div ref={footer} className="mt-5 flex flex-wrap items-center justify-end gap-2 border-t border-line pt-4">
        {back}
        {hint && <span className="mr-auto text-caption text-muted">{hint}</span>}
        {primary}
      </div>
    </div>
  )
}

function NextButton({
  last,
  onClick,
  disabled,
  label,
}: {
  last: boolean
  onClick: () => void
  disabled?: boolean
  label?: string
}) {
  const L = useL()
  return (
    <Button variant="primary" onClick={onClick} disabled={disabled} data-testid="course-step-next">
      {label ?? (last ? L(LESSON_STEP_TEXT.finishStep.en, LESSON_STEP_TEXT.finishStep.vi) : L('Next', 'Tiếp'))}
    </Button>
  )
}

// Bước 1: thẻ từ (hoặc câu mẫu) – nghe, xem phiên âm và nghĩa, sang thẻ sau
function WordsStep({
  cards,
  patterns,
  onDone,
  onCard,
}: {
  cards: LearnCard[]
  patterns: boolean
  onDone: () => void
  onCard: (item: number) => void
}) {
  const L = useL()
  const [i, setI] = useState(0)
  const c = cards[i] as LearnCard
  const last = i === cards.length - 1
  return (
    <StepFrame
      count={
        patterns
          ? L(`Pattern ${i + 1}/${cards.length}`, `Mẫu ${i + 1}/${cards.length}`)
          : L(`Word ${i + 1}/${cards.length}`, `Từ ${i + 1}/${cards.length}`)
      }
      back={
        i > 0 && (
          <Button variant="ghost" onClick={() => setI(i - 1)}>
            {patterns ? L('Previous pattern', 'Mẫu trước') : L('Previous word', 'Từ trước')}
          </Button>
        )
      }
      primary={
        <NextButton
          last={last}
          onClick={() => {
            onCard(i)
            if (last) onDone()
            else setI(i + 1)
          }}
        />
      }
    >
      <div className="flex items-start gap-4" data-testid="course-learn-card">
        <SpeakButton text={spoken(c.text)} size="sm" />
        <div className="min-w-0 flex-1">
          <div className={patterns ? 'text-subtitle' : 'font-display text-title'}>
            {patterns ? <Pattern text={c.text} /> : c.text}
          </div>
          {c.ipa && <div className="mt-1 font-mono text-body text-muted">{c.ipa}</div>}
          {c.meaning && <div className="mt-3 text-body-lg">{c.meaning}</div>}
          {!patterns && !c.meaning && (
            <div className="mt-3 text-body text-muted">
              {L('No dictionary meaning yet – listen and say it.', 'Từ điển chưa có nghĩa – nghe và đọc theo.')}
            </div>
          )}
        </div>
      </div>
    </StepFrame>
  )
}

// Câu chọn một dùng chung cho Nghe và chọn, Câu hỏi nhanh (chọn nghĩa)
function ChoiceStep({
  items,
  kind,
  previous = { correct: 0, total: 0 },
  onAnswer,
  onDone,
}: {
  items: ChoiceItem[]
  kind: 'listen' | 'quiz'
  previous?: LessonScore
  onAnswer: (i: number | string, ok: boolean) => void
  onDone: (r: StepDone) => void
}) {
  const L = useL()
  const [i, setI] = useState(0)
  const [picked, setPicked] = useState<(number | null)[]>(() => items.map(() => null))
  const it = items[i] as ChoiceItem
  const choice = picked[i] ?? null
  const last = i === items.length - 1
  const correct = previous.correct + picked.filter((p, k) => p !== null && p === items[k]?.answer).length
  const total = previous.total + items.length
  const next = () => (last ? onDone({ [kind]: { correct, total } }) : setI(i + 1))
  const number = previous.total + i + 1
  return (
    <StepFrame
      count={L(`Question ${number}/${total}`, `Câu ${number}/${total}`)}
      hint={choice === null ? L('Pick an answer to go on', 'Chọn một đáp án để đi tiếp') : undefined}
      reveal={choice !== null}
      primary={
        <NextButton
          last={last}
          disabled={choice === null}
          onClick={next}
          label={last && kind === 'quiz' ? L('See the result', 'Xem kết quả') : undefined}
        />
      }
    >
      {kind === 'listen' ? (
        <div className="mb-4 flex flex-wrap items-center gap-3">
          <SpeakButton key={i} text={it.prompt} size="sm" label={L('Play', 'Nghe')} />
          <span className="text-body text-muted">
            {L('Listen, then choose what you heard.', 'Nghe rồi chọn chữ bạn vừa nghe.')}
          </span>
        </div>
      ) : it.check ? (
        <p className="mb-4 text-body-lg">{it.prompt}</p>
      ) : (
        <p className="mb-4 text-body-lg">
          {L('What does ', 'Nghĩa của ')}
          <span className="font-semibold">“{it.prompt}”</span>
          {L(' mean?', ' là gì?')}
        </p>
      )}
      <OptionList
        key={i}
        options={it.options.map((o, k) => ({ key: KEYS[k] as string, text: o }))}
        select={1}
        selected={choice === null ? [] : [KEYS[choice] as string]}
        correct={choice === null ? undefined : [KEYS[it.answer] as string]}
        onToggle={
          choice === null
            ? (key) => {
                onAnswer(it.check?.id ?? i, KEYS.indexOf(key) === it.answer)
                setPicked((p) => p.map((v, k) => (k === i ? KEYS.indexOf(key) : v)))
              }
            : undefined
        }
        testIdPrefix={kind === 'listen' ? 'course-listen' : 'course-quiz'}
      />
      {choice !== null && (
        <p className={cx('mt-3 text-body font-semibold', choice === it.answer ? 'text-success' : 'text-danger')}>
          {choice === it.answer
            ? L('Correct!', 'Chính xác!')
            : L(`Not quite – it is “${it.options[it.answer]}”.`, `Chưa đúng – đáp án là “${it.options[it.answer]}”.`)}
        </p>
      )}
      {choice !== null && it.check && (
        <p className="mt-1 text-body">{L(it.check.explanationEn, it.check.explanationVi)}</p>
      )}
    </StepFrame>
  )
}

// Bước 3: nghe câu mẫu, ghi âm rồi nghe lại giọng mình để so (ghi âm không bắt buộc)
function SpeakStep({ lines, onDone, onCard }: { lines: string[]; onDone: () => void; onCard: (item: number) => void }) {
  const L = useL()
  const [i, setI] = useState(0)
  const [mine, setMine] = useState<string | null>(null)
  const line = lines[i] as string
  const last = i === lines.length - 1
  useEffect(() => setMine(null), [i])
  return (
    <StepFrame
      count={L(`Sentence ${i + 1}/${lines.length}`, `Câu ${i + 1}/${lines.length}`)}
      hint={L('Recording is optional.', 'Ghi âm không bắt buộc.')}
      primary={
        <NextButton
          last={last}
          onClick={() => {
            onCard(i)
            if (last) onDone()
            else setI(i + 1)
          }}
        />
      }
    >
      <div className="flex flex-wrap items-center gap-6">
        <div className="min-w-64 flex-1">
          <p className="text-subtitle" data-testid="course-speak-line">
            {line}
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <SpeakButton key={i} text={line} size="sm" label={L('Hear the model', 'Nghe mẫu')} />
            {mine && <PlayRecordingButton url={mine} size="sm" testId="course-speak-mine" />}
          </div>
          <p className="mt-3 text-body text-muted">
            {L(
              'Listen, record yourself saying it, then play it back to compare.',
              'Nghe mẫu, ghi âm câu của bạn rồi nghe lại để so.',
            )}
          </p>
        </div>
        <RecordButton key={i} maxSeconds={20} onRecorded={(r) => setMine(r.url)} />
      </div>
    </StepFrame>
  )
}

// Câu hỏi nhanh dạng ghép câu: bấm các mảnh theo đúng thứ tự (bài chỉ có câu mẫu)
function OrderStep({
  items,
  checks = [],
  onChoice,
  onDone,
  onAnswer,
}: {
  items: OrderItem[]
  checks?: ChoiceItem[]
  onChoice: (item: number | string, ok: boolean) => void
  onAnswer: (i: number, ok: boolean) => void
  onDone: (r: StepDone) => void
}) {
  const L = useL()
  const [i, setI] = useState(0)
  const [built, setBuilt] = useState<number[]>([])
  const [checked, setChecked] = useState<boolean | null>(null)
  const [score, setScore] = useState(0)
  if (i === items.length)
    return (
      <ChoiceStep
        items={checks}
        kind="quiz"
        previous={{ correct: score, total: items.length }}
        onAnswer={onChoice}
        onDone={onDone}
      />
    )
  const it = items[i] as OrderItem
  const total = items.length + checks.length
  const last = i === total - 1
  const full = built.length === it.tokens.length
  const check = () => {
    const ok = built.map((k) => it.tokens[k]).join(' ') === sentenceTokens(it.sentence).join(' ')
    onAnswer(i, ok)
    setChecked(ok)
    if (ok) setScore((s) => s + 1)
  }
  const next = () => {
    if (last) return onDone({ quiz: { correct: score, total: items.length } })
    setI(i + 1)
    setBuilt([])
    setChecked(null)
  }
  return (
    <StepFrame
      count={L(`Sentence ${i + 1}/${total}`, `Câu ${i + 1}/${total}`)}
      hint={!full ? L('Tap the pieces in order', 'Bấm các mảnh theo đúng thứ tự') : undefined}
      reveal={checked !== null}
      back={
        checked === null &&
        built.length > 0 && (
          <Button variant="ghost" icon={<RotateCcw className="size-4" />} onClick={() => setBuilt([])}>
            {L('Start over', 'Ghép lại')}
          </Button>
        )
      }
      primary={
        checked === null ? (
          <Button variant="primary" disabled={!full} onClick={check} data-testid="course-order-check">
            {L(LESSON_STEP_TEXT.check.en, LESSON_STEP_TEXT.check.vi)}
          </Button>
        ) : (
          <NextButton last={last} onClick={next} label={last ? L('See the result', 'Xem kết quả') : undefined} />
        )
      }
    >
      <p className="mb-3 text-body text-muted">
        {L('Put the sentence back in order.', 'Ghép lại câu cho đúng thứ tự.')}
      </p>
      <div
        className={cx(
          'flex min-h-12 flex-wrap items-center gap-2 rounded-card border p-2',
          checked === null
            ? 'border-line'
            : checked
              ? 'border-success/60 bg-success/10'
              : 'border-danger/60 bg-danger/10',
        )}
        data-testid="course-order-built"
      >
        {built.map((k) => (
          <Button
            key={k}
            size="sm"
            disabled={checked !== null}
            onClick={() => setBuilt((b) => b.filter((x) => x !== k))}
          >
            {it.tokens[k]}
          </Button>
        ))}
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {it.tokens.map((t, k) =>
          built.includes(k) ? null : (
            <Button
              key={k}
              size="sm"
              disabled={checked !== null}
              onClick={() => setBuilt((b) => [...b, k])}
              data-testid="course-order-token"
            >
              {t}
            </Button>
          ),
        )}
      </div>
      {checked !== null && (
        <p className={cx('mt-3 text-body font-semibold', checked ? 'text-success' : 'text-danger')}>
          {checked
            ? L('Correct!', 'Chính xác!')
            : L(`Not quite – “${it.sentence}”`, `Chưa đúng – câu đúng: “${it.sentence}”`)}
        </p>
      )}
    </StepFrame>
  )
}

export interface LessonSessionProps {
  lesson: LessonStepSource & { title: string; nextId: string | null; completed: boolean }
  /** Chỉ gọi khi bài chưa xong và phiên đạt yêu cầu */
  onFinished: () => void
  onNextLesson: () => void
  onBackToCourse: () => void
  /** Gợi ý luyện thêm ở phòng kỹ năng (tối đa một hiện dưới thẻ hoàn thành) */
  practice?: { label: string; onClick: () => void }
}

// Phiên học: thanh bước, bước đang làm, thẻ hoàn thành
export function LessonSession({ lesson, onFinished, onNextLesson, onBackToCourse, practice }: LessonSessionProps) {
  const L = useL()
  const steps = useMemo(() => buildLessonSteps(lesson), [lesson])
  const [saved, setSaved] = useState(() => loadLessonSteps(lesson.id))
  const done = saved?.done ?? []
  const [active, setActive] = useState(() => currentStepIndex(steps, done))

  const [initialRun] = useState(() => crypto.randomUUID())
  const run = useRef(initialRun)
  const record = (step: LessonStepKind | 'build', item: number | string, correct: boolean | null) => {
    void api('journey:courseAnswer', { id: lesson.id, run: run.current, step, item, correct })
  }
  const finishStep = (kind: LessonStepKind, r: StepDone) => {
    const nextDone = [...new Set([...done, kind])]
    const state = saveLessonSteps(lesson.id, {
      done: nextDone,
      quiz: r.quiz ?? saved?.quiz,
      listen: r.listen ?? saved?.listen,
    })
    setSaved(state)
    const nextIdx = currentStepIndex(steps, nextDone)
    setActive(nextIdx)
    if (lessonResult(lessonScore(state), nextIdx < 0, lesson.completed).shouldComplete) onFinished()
  }
  const restart = () => {
    run.current = crypto.randomUUID()
    clearLessonSteps(lesson.id)
    setSaved(null)
    setActive(0)
  }

  if (!steps.length) return null
  const allDone = currentStepIndex(steps, done) < 0
  const score = lessonScore(saved)
  const { passed } = lessonResult(score, allDone, lesson.completed)
  const retry = lessonRetryText(score)
  const step = active >= 0 ? (steps[active] as LessonStep) : null
  const name = (s: LessonStep) => L(stepName(s).en, stepName(s).vi)
  const doneCount = steps.filter((s) => done.includes(s.kind)).length

  return (
    <div className="space-y-4">
      <Card padding="md" data-testid="course-session">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <h2 className="text-body-lg font-semibold">
            {step
              ? `${L(LESSON_STEP_TEXT.stepOf.en(active + 1, steps.length), LESSON_STEP_TEXT.stepOf.vi(active + 1, steps.length))} · ${name(step)}`
              : L('All steps done', 'Đã xong các bước')}
          </h2>
          <span className="text-caption text-muted tabular-nums" data-testid="course-steps-count">
            {L(`${doneCount}/${steps.length} steps done`, `Đã xong ${doneCount}/${steps.length} bước`)}
          </span>
        </div>
        <ProgressBar className="mt-3" value={doneCount} max={steps.length} tone={allDone ? 'success' : 'accent'} />
        {/* Thanh bước: bấm để làm lại hay làm trước một bước */}
        <nav
          className="mt-3 flex flex-wrap gap-1"
          aria-label={L('Lesson steps', 'Các bước của bài')}
          data-testid="course-steps"
        >
          {steps.map((s, k) => {
            const isDone = done.includes(s.kind)
            return (
              <Button
                key={s.kind}
                size="sm"
                variant={k === active ? 'secondary' : 'ghost'}
                aria-current={k === active ? 'step' : undefined}
                onClick={() => {
                  if (active !== k) run.current = crypto.randomUUID()
                  setActive(k)
                }}
                data-testid={`course-step-${s.kind}`}
                data-done={isDone || undefined}
                icon={
                  isDone ? (
                    <Check className="size-4 text-success" />
                  ) : (
                    <span className="flex size-4 items-center justify-center text-caption tabular-nums">{k + 1}</span>
                  )
                }
              >
                {name(s)}
              </Button>
            )
          })}
        </nav>
        {step && (
          <div className="mt-5" key={`${step.kind}-${active}`}>
            {step.kind === 'words' ? (
              <WordsStep
                onCard={(i) => record('words', i, null)}
                cards={step.cards}
                patterns={step.patterns}
                onDone={() => finishStep('words', {})}
              />
            ) : step.kind === 'listen' ? (
              <ChoiceStep
                items={step.items}
                kind="listen"
                onAnswer={(i, ok) => record('listen', i, ok)}
                onDone={(r) => finishStep('listen', r)}
              />
            ) : step.kind === 'speak' ? (
              <SpeakStep
                onCard={(i) => record('speak', i, null)}
                lines={step.lines}
                onDone={() => finishStep('speak', {})}
              />
            ) : step.mode === 'meaning' ? (
              <ChoiceStep
                items={step.items}
                kind="quiz"
                onAnswer={(i, ok) => record('quiz', i, ok)}
                onDone={(r) => finishStep('quiz', r)}
              />
            ) : (
              <OrderStep
                items={step.items}
                checks={step.checks}
                onChoice={(id, ok) => record('quiz', id, ok)}
                onAnswer={(i, ok) => record('build', i, ok)}
                onDone={(r) => finishStep('quiz', r)}
              />
            )}
          </div>
        )}
      </Card>
      {!step && allDone && !passed && (
        <NextStepCard
          kind="plan"
          testId="course-session-retry"
          title={lesson.title}
          why={L(retry.en, retry.vi)}
          action={{ label: L('Try again', 'Làm lại'), onClick: restart, testId: 'course-session-restart' }}
        />
      )}
      {!step && passed && (
        <NextStepCard
          kind="plan"
          testId="course-session-done"
          eyebrow={L('Lesson done', 'Xong bài học')}
          title={L(`Lesson done: ${lesson.title}`, `Đã học xong bài: ${lesson.title}`)}
          why={
            score.total
              ? L(`${score.correct}/${score.total} correct`, `Đúng ${score.correct}/${score.total} câu`)
              : L(`All ${steps.length} steps done`, `Xong cả ${steps.length} bước`)
          }
          action={{
            label: lesson.nextId ? L('Next lesson', 'Bài tiếp theo') : L('Back to the course', 'Về giáo trình'),
            onClick: lesson.nextId ? onNextLesson : onBackToCourse,
          }}
          links={[
            {
              label: L('Study this lesson again', 'Học lại bài này'),
              onClick: restart,
              testId: 'course-session-restart',
            },
            ...(practice ? [practice] : []),
          ]}
        />
      )}
    </div>
  )
}

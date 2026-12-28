import { courseAnswer } from '@shared/evidence'
import { evidenceRows } from '../../../lib/evidence'
import { useApp } from '../../../store'
// Phiên học của một bài giáo trình (PLAN UX 4.1): các bước dựng từ dữ liệu bài (src/shared/courseLesson.ts),
// chạy ngay trong trang ở chế độ tập trung; mỗi câu xong là lưu tiến độ, thoát giữa chừng vẫn giữ.
import { ArrowRight, CheckCircle2, Volume2, XCircle } from 'lucide-react'
import { useEffect, useState } from 'react'
import {
  buildCorrect,
  COURSE_LESSON_TEXT as T,
  type BuildItem,
  type ChoiceItem,
  type LearnItem,
  type LessonProgress,
  type LessonStep,
} from '@shared/courseLesson'
import { firstUnfinishedStep, type LessonScore } from '@shared/lessonResult'
import { OptionList } from '../../../components/ExamKit'
import { FocusLayout } from '../../../components/Focus'
import { ActionBar, Button, Card, cx, IconButton } from '../../../components/ui'
import { canSpeak, speak, useStopSpeechOnLeave } from '../../../lib/media'

const KEYS = ['a', 'b', 'c', 'd', 'e']

/** Nhãn nút chính sau một câu: câu tiếp, bước tiếp hay xong bài. */
function continueLabel(lastItem: boolean, lastStep: boolean, learn: boolean) {
  if (!lastItem) return learn ? 'Tiếp' : 'Câu tiếp'
  return lastStep ? T.finish : T.nextStep
}

function Speak({ text, label = 'Nghe phát âm' }: { text: string; label?: string }) {
  if (!canSpeak() || !text.trim()) return null
  return <IconButton label={label} tone="accent" icon={<Volume2 className="size-5" />} onClick={() => speak(text)} />
}

function Verdict({ ok }: { ok: boolean }) {
  return (
    <p
      role="status"
      className={cx('mt-3 flex items-center gap-1.5 text-body font-semibold', ok ? 'text-success' : 'text-danger')}
      data-testid="lesson-verdict"
      data-ok={ok ? '1' : '0'}
    >
      {ok ? <CheckCircle2 className="size-5" /> : <XCircle className="size-5" />}
      {ok ? T.correct : 'Chưa đúng'}
    </p>
  )
}

function LearnCard({ item }: { item: LearnItem }) {
  if (item.kind === 'sentence')
    return (
      <Card className="text-center" data-testid="lesson-learn-card">
        <div className="text-footnote text-muted">Mẫu câu</div>
        <p className="mt-2 font-display text-subtitle">{item.text}</p>
        <div className="mt-2 flex justify-center">
          <Speak text={item.text} label="Nghe câu" />
        </div>
      </Card>
    )
  return (
    <Card className="text-center" data-testid="lesson-learn-card">
      <div className="font-display text-title font-semibold [overflow-wrap:anywhere]">{item.word}</div>
      {item.ipa && <div className="mt-1 font-mono text-caption text-muted">{item.ipa}</div>}
      <div className="mt-1 flex justify-center">
        <Speak text={item.word} label={`Nghe “${item.word}”`} />
      </div>
      {item.meaningVi ? (
        <p className="mt-2 text-body-lg">{item.meaningVi}</p>
      ) : (
        <p className="mt-2 text-body text-muted">Nghe và đọc to cụm này vài lần.</p>
      )}
      {item.example && (
        <div className="mt-3 flex items-center justify-center gap-1 border-t border-line pt-3">
          <p className="text-body text-muted">{item.example}</p>
          <Speak text={item.example} label="Nghe câu ví dụ" />
        </div>
      )}
    </Card>
  )
}

function ChoiceQuestion({
  kind,
  audio,
  item,
  picked,
  onPick,
}: {
  kind: 'listen' | 'quiz'
  audio: boolean
  item: ChoiceItem
  picked: number | null
  onPick: (i: number) => void
}) {
  const listening = kind === 'listen' && audio
  useEffect(() => {
    if (listening) speak(item.prompt)
  }, [listening, item.prompt])
  const question = listening
    ? 'Bạn vừa nghe gì?'
    : kind === 'listen'
      ? 'Từ nào có nghĩa này?'
      : item.gap
        ? 'Chọn từ còn thiếu'
        : item.checkId
          ? 'Chọn câu trả lời đúng'
          : 'Nghĩa của từ này là gì?'
  return (
    <div>
      <div className="text-footnote font-semibold text-muted">{question}</div>
      {listening ? (
        <Button className="mt-3" icon={<Volume2 className="size-5" />} onClick={() => speak(item.prompt)}>
          Nghe lại
        </Button>
      ) : item.gap ? (
        <p className="mt-2 text-body-lg leading-relaxed" data-testid="lesson-gap">
          {item.gap.before}
          {item.gap.before && ' '}
          <span className="inline-block min-w-16 border-b-2 border-accent text-center font-semibold">
            {picked !== null ? item.options[item.answerIndex] : ' '}
          </span>
          {item.gap.after}
        </p>
      ) : item.checkId ? (
        <p className="mt-2 text-body-lg leading-relaxed">{item.prompt}</p>
      ) : (
        <p className="mt-2 font-display text-subtitle [overflow-wrap:anywhere]">{item.prompt}</p>
      )}
      <div className="mt-4">
        <OptionList
          options={item.options.map((text, i) => ({ key: KEYS[i] ?? String(i), text }))}
          given={picked !== null ? [KEYS[picked] ?? ''] : []}
          correct={[KEYS[item.answerIndex] ?? '']}
          multi={false}
          revealed={picked !== null}
          onChoose={(k) => picked === null && onPick(KEYS.indexOf(k))}
        />
      </div>
      {picked !== null && (
        <>
          <Verdict ok={picked === item.answerIndex} />
          <div className="mt-1 flex items-center gap-1">
            <p className="flex-1 text-body text-muted">{item.reveal}</p>
            {!listening && (
              <Speak text={item.gap || item.checkId ? item.prompt : (item.reveal.split(' – ')[0] ?? '')} />
            )}
          </div>
        </>
      )}
    </div>
  )
}

function BuildQuestion({
  item,
  picked,
  setPicked,
  checked,
}: {
  item: BuildItem
  picked: number[]
  setPicked: (p: number[]) => void
  checked: boolean
}) {
  const ok = buildCorrect(
    item.sentence,
    picked.map((i) => item.tiles[i] ?? ''),
  )
  return (
    <div>
      <div className="text-footnote font-semibold text-muted">Chạm các mảnh theo đúng thứ tự để ghép thành câu</div>
      <Card tone="subtle" padding="sm" className="mt-3 flex min-h-16 flex-wrap gap-2" data-testid="lesson-build-answer">
        {picked.length === 0 && <span className="self-center text-body text-muted">Câu của bạn hiện ở đây</span>}
        {picked.map((i, at) => (
          <Button
            key={`${i}-${at}`}
            size="sm"
            disabled={checked}
            onClick={() => setPicked(picked.filter((_, j) => j !== at))}
          >
            {item.tiles[i]}
          </Button>
        ))}
      </Card>
      <div className="mt-3 flex flex-wrap gap-2" data-testid="lesson-build-tiles">
        {item.tiles.map((t, i) =>
          picked.includes(i) ? null : (
            <Button
              key={i}
              size="sm"
              disabled={checked}
              onClick={() => setPicked([...picked, i])}
              data-testid="lesson-tile"
            >
              {t}
            </Button>
          ),
        )}
      </div>
      {checked && (
        <>
          <Verdict ok={ok} />
          <div className="mt-1 flex items-center gap-1">
            <p className="flex-1 text-body text-muted">{item.sentence}</p>
            <Speak text={item.sentence} label="Nghe cả câu" />
          </div>
        </>
      )}
    </div>
  )
}

/**
 * Chạy các bước từ (step, item) đã lưu. onSave ghi tiến độ sau mỗi câu; onFinish khi đã đủ mọi bước.
 * Nút lùi ở header đưa về trang bài (tiến độ đã lưu).
 */
export function LessonSession({
  lessonTitle,
  lessonId,
  steps,
  start,
  onSave,
  onExit,
  onFinish,
}: {
  lessonTitle: string
  lessonId: string
  steps: LessonStep[]
  start: LessonProgress
  onSave: (p: LessonProgress) => void
  onExit: () => void
  onFinish: (score: LessonScore) => void
}) {
  useStopSpeechOnLeave()
  const [run] = useState(() => crypto.randomUUID())
  const [pos, setPos] = useState(() => ({
    step: Math.min(start.step, steps.length - 1),
    item: start.item,
    correct: start.correct,
    answered: start.answered,
    scores: start.scores,
    done: start.done,
  }))
  const step = steps[pos.step]
  const itemIndex = step ? Math.min(pos.item, step.items.length - 1) : 0
  const [picked, setPicked] = useState<number | null>(null)
  const [tiles, setTiles] = useState<number[]>([])
  const [checked, setChecked] = useState(false)
  useEffect(() => {
    setPicked(null)
    setTiles([])
    setChecked(false)
  }, [pos.step, itemIndex])
  if (!step) return null

  const total = steps.reduce((t, s) => t + s.items.length, 0)
  const before = steps.slice(0, pos.step).reduce((t, s) => t + s.items.length, 0)
  const lastItem = itemIndex >= step.items.length - 1
  const done = [...new Set([...pos.done, step.kind])]
  const nextStep = firstUnfinishedStep(steps, done)
  const lastStep = nextStep < 0
  const answered = step.kind === 'learn' || (step.kind === 'build' ? checked : picked !== null)

  const record = (correct: boolean | null) => {
    const st = useApp.getState()
    const item = step.kind === 'quiz' ? (step.items[itemIndex]?.checkId ?? itemIndex) : itemIndex
    const draft = courseAnswer(lessonId, step.kind, item, step.kind === 'listen' && step.audio, correct)
    st.commit(evidenceRows(st.cache, [draft], new Date(), run + ':' + step.kind + ':' + item))
  }
  const advance = (gained: { correct: number; answered: number }) => {
    if (step.kind === 'learn') record(null)
    const correct = pos.correct + gained.correct
    const answeredCount = pos.answered + gained.answered
    const previous = pos.scores?.[step.kind]
    const scores = {
      ...pos.scores,
      [step.kind]: {
        correct: (previous?.correct ?? 0) + gained.correct,
        answered: (previous?.answered ?? 0) + gained.answered,
      },
    }
    if (!lastItem) {
      const next = { ...pos, item: itemIndex + 1, correct, answered: answeredCount, scores }
      setPos(next)
      onSave({ ...next, at: new Date().toISOString() })
      return
    }
    if (lastStep) {
      onFinish({ correct, total: answeredCount })
      return
    }
    const next = { step: nextStep, item: 0, correct, answered: answeredCount, scores, done }
    setPos(next)
    onSave({ ...next, at: new Date().toISOString() })
  }

  const onContinue = () => {
    if (step.kind === 'learn') return advance({ correct: 0, answered: 0 })
    if (step.kind === 'build') {
      const item = step.items[itemIndex]
      if (!item) return
      if (!checked) {
        record(
          buildCorrect(
            item.sentence,
            tiles.map((i) => item.tiles[i] ?? ''),
          ),
        )
        setChecked(true)
        speak(item.sentence)
        return
      }
      return advance({
        correct: buildCorrect(
          item.sentence,
          tiles.map((i) => item.tiles[i] ?? ''),
        )
          ? 1
          : 0,
        answered: 1,
      })
    }
    const item = step.items[itemIndex]
    if (!item || picked === null) return
    advance({ correct: picked === item.answerIndex ? 1 : 0, answered: 1 })
  }

  const buildReady = step.kind === 'build' && tiles.length === (step.items[itemIndex]?.tiles.length ?? 0)
  const label = step.kind === 'build' && !checked ? T.check : continueLabel(lastItem, lastStep, step.kind === 'learn')

  return (
    <FocusLayout
      title={lessonTitle}
      meta={
        <span className="shrink-0 text-caption text-muted" data-testid="lesson-step-counter">
          Bước {pos.step + 1}/{steps.length}
        </span>
      }
      progress={(before + itemIndex) / Math.max(1, total)}
      onExit={onExit}
    >
      <div data-testid="lesson-session" data-step={step.kind}>
        <div className="mb-3 flex items-baseline justify-between gap-2">
          <h2 className="text-body-lg font-semibold">{step.title}</h2>
          <span className="text-caption text-muted">
            {itemIndex + 1}/{step.items.length}
          </span>
        </div>
        {step.kind === 'learn' && step.items[itemIndex] && <LearnCard item={step.items[itemIndex]} />}
        {(step.kind === 'listen' || step.kind === 'quiz') && step.items[itemIndex] && (
          <ChoiceQuestion
            key={`${pos.step}-${itemIndex}`}
            kind={step.kind}
            audio={step.kind === 'listen' && step.audio}
            item={step.items[itemIndex]}
            picked={picked}
            onPick={(i) => {
              record(i === step.items[itemIndex]?.answerIndex)
              setPicked(i)
            }}
          />
        )}
        {step.kind === 'build' && step.items[itemIndex] && (
          <BuildQuestion
            key={`${pos.step}-${itemIndex}`}
            item={step.items[itemIndex]}
            picked={tiles}
            setPicked={setTiles}
            checked={checked}
          />
        )}
      </div>
      {(answered || step.kind === 'build') && (
        <ActionBar>
          <Button
            variant="primary"
            size="lg"
            className="flex-1"
            disabled={step.kind === 'build' && !checked && !buildReady}
            icon={answered ? <ArrowRight className="size-5" /> : undefined}
            onClick={onContinue}
            data-testid="lesson-continue"
          >
            {label}
          </Button>
        </ActionBar>
      )}
    </FocusLayout>
  )
}

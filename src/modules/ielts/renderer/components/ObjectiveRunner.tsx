// Phần Listening/Reading: đáp án giữ ở renderer đến khi nộp, hết giờ tự nộp
import { CheckCircle2, Clock, Pause, Play, Send } from 'lucide-react'
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Badge, Button, Card, ConfirmDialog, SegmentedControl, cx } from '@/components/ui'
import { useL } from '@/i18n'
import { onSpeakingChange, speakSequence, stopSpeaking } from '@/lib/audio'
import type { ListeningPartView, ReadingPassageView, SectionView } from '../../contract'
import { formatClock, useExamClock } from '../lib'
import { AnswerGrid, QuestionGroupView, type Answers } from './Questions'

type Objective = Extract<SectionView, { skill: 'listening' | 'reading' }>

// Thanh đồng hồ và nút nộp bài
export function ExamBar({ title, left, children }: { title: ReactNode; left: number; children?: ReactNode }) {
  return (
    <div className="sticky top-0 z-20 -mx-2 mb-4 flex flex-wrap items-center gap-3 border-b border-line bg-layer px-2 py-2">
      <h1 className="line-clamp-1 flex-1 font-display text-lg font-semibold">{title}</h1>
      <span
        data-testid="ielts-timer"
        className={cx(
          'flex items-center gap-1 font-mono text-body tabular-nums',
          left < 300 ? 'text-danger' : 'text-muted',
        )}
      >
        <Clock className="size-4" /> {formatClock(left)}
      </span>
      {children}
    </div>
  )
}

// Làm bài Listening/Reading
export function ObjectiveRunner({
  view,
  mockId,
  submitting,
  onSubmit,
}: {
  view: Objective
  mockId: string | null
  submitting: boolean
  onSubmit: (answers: Answers, seconds: number) => void
}) {
  const L = useL()
  const [answers, setAnswers] = useState<Answers>({})
  const [confirm, setConfirm] = useState(false)
  const [page, setPage] = useState(0)
  const { elapsed, left } = useExamClock(view.minutes, () => onSubmit(answers, elapsed))
  const pages: (ListeningPartView | ReadingPassageView)[] = view.skill === 'listening' ? view.parts : view.passages
  const total = pages.reduce((n, p) => n + p.groups.reduce((m, g) => m + g.questions.length, 0), 0)
  const answered = Object.values(answers).filter((v) => v.trim()).length
  const onChange = (n: number, v: string) => setAnswers((a) => ({ ...a, [String(n)]: v }))
  const pageOf = useMemo(() => {
    const m = new Map<number, number>()
    pages.forEach((p, i) => p.groups.forEach((g) => g.questions.forEach((q) => m.set(q.n, i))))
    return m
  }, [pages])
  const jump = (n: number) => {
    setPage(pageOf.get(n) ?? 0)
    window.setTimeout(
      () =>
        document
          .querySelector(
            `[data-testid="ielts-answer-${n}"], [data-testid^="ielts-answer-${n}-"], [data-testid="ielts-q-${n}"]`,
          )
          ?.scrollIntoView({ behavior: 'smooth', block: 'center' }),
      60,
    )
  }
  useEffect(() => () => stopSpeaking(), [])
  const current = pages[page]!

  return (
    <div data-testid="ielts-runner" data-skill={view.skill}>
      <ExamBar title={view.title} left={left}>
        <Badge>
          {answered}/{total}
        </Badge>
        <Button
          variant="primary"
          size="sm"
          icon={<Send className="size-4" />}
          loading={submitting}
          data-testid="ielts-submit"
          onClick={() => setConfirm(true)}
        >
          {L('Submit', 'Nộp bài')}
        </Button>
      </ExamBar>
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <SegmentedControl
          value={String(page)}
          onChange={(v) => setPage(Number(v))}
          items={pages.map((_, i) => ({
            value: String(i),
            label: view.skill === 'listening' ? `Part ${i + 1}` : `Passage ${i + 1}`,
          }))}
        />
        <AnswerGrid total={total} answers={answers} onJump={jump} />
      </div>
      {view.skill === 'listening' ? (
        <div className="space-y-4">
          <PartPlayer key={current.id} part={current as ListeningPartView} once={mockId !== null} />
          <Card className="space-y-6" padding="sm">
            {current.groups.map((g) => (
              <QuestionGroupView key={g.id} group={g} answers={answers} onChange={onChange} />
            ))}
          </Card>
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          <Passage passage={current as ReadingPassageView} />
          <Card className="space-y-6 lg:max-h-[calc(100vh-11rem)] lg:overflow-y-auto" padding="sm">
            {current.groups.map((g) => (
              <QuestionGroupView key={g.id} group={g} answers={answers} onChange={onChange} />
            ))}
            {page < pages.length - 1 && (
              <Button onClick={() => setPage(page + 1)}>{L('Next passage →', 'Bài đọc tiếp →')}</Button>
            )}
          </Card>
        </div>
      )}
      <ConfirmDialog
        open={confirm}
        title={L('Submit this section?', 'Nộp phần thi này?')}
        body={
          answered < total
            ? L(
                `${total - answered} questions are still empty. Blank answers score zero.`,
                `Còn ${total - answered} câu chưa trả lời. Câu bỏ trống được 0 điểm.`,
              )
            : L('All questions answered.', 'Bạn đã trả lời tất cả câu hỏi.')
        }
        confirmLabel={L('Submit', 'Nộp bài')}
        onCancel={() => setConfirm(false)}
        onConfirm={() => {
          setConfirm(false)
          stopSpeaking()
          onSubmit(answers, elapsed)
        }}
      />
    </div>
  )
}

// Bài đọc
function Passage({ passage }: { passage: ReadingPassageView }) {
  return (
    <Card className="lg:max-h-[calc(100vh-11rem)] lg:overflow-y-auto" data-testid="ielts-passage">
      <h2 className="mb-1 font-display text-subtitle font-semibold">{passage.title}</h2>
      <p className="mb-4 text-caption text-faint">{passage.words} words</p>
      {passage.texts.map((t) => (
        <div key={t.id} className="mb-4 space-y-3">
          {t.heading && <h3 className="font-semibold">{t.heading}</h3>}
          {t.paragraphs.map((p) => (
            <p key={p.id} className="leading-relaxed">
              {/^[A-Z]$/.test(p.id) && <span className="mr-2 font-semibold text-accent">{p.id}</span>}
              {p.text}
            </p>
          ))}
        </div>
      ))}
    </Card>
  )
}

// Phát một part Listening với giọng từng người; trong mock chỉ nghe một lần
function PartPlayer({ part, once }: { part: ListeningPartView; once: boolean }) {
  const L = useL()
  const [state, setState] = useState<'idle' | 'playing' | 'done'>('idle')
  const [line, setLine] = useState(-1)
  useEffect(
    () =>
      onSpeakingChange((on) => {
        if (!on) setState((s) => (s === 'playing' ? 'done' : s))
      }),
    [],
  )
  const play = () => {
    const voice = new Map(part.speakers.map((s) => [s.id, s]))
    setState('playing')
    speakSequence(
      [
        { text: `Part ${part.part}.`, accent: 'en-GB', pauseAfterMs: 1200 },
        ...part.lines.map((l) => ({
          text: l.text,
          gender: voice.get(l.speaker)?.gender,
          accent: voice.get(l.speaker)?.accent,
          pauseAfterMs: l.pauseMs,
        })),
      ],
      { onLine: (i) => setLine(i - 1), onEnd: () => setState('done') },
    )
  }
  return (
    <Card className="flex flex-wrap items-center gap-3" padding="sm" data-testid="ielts-player">
      {state === 'playing' ? (
        <Button
          icon={<Pause className="size-4" />}
          onClick={() => {
            stopSpeaking()
            setState('done')
          }}
        >
          {L('Stop', 'Dừng')}
        </Button>
      ) : (
        <Button
          variant="primary"
          icon={<Play className="size-4" />}
          disabled={once && state === 'done'}
          onClick={play}
          data-testid="ielts-play"
        >
          {state === 'done' ? L('Play again', 'Nghe lại') : L(`Play Part ${part.part}`, `Phát Part ${part.part}`)}
        </Button>
      )}
      <div className="min-w-0 flex-1 text-body">
        <div className="font-medium">{part.title}</div>
        <div className="text-caption text-muted">
          {state === 'playing'
            ? L(
                `Playing… line ${Math.max(1, line + 1)}/${part.lines.length}`,
                `Đang phát… câu ${Math.max(1, line + 1)}/${part.lines.length}`,
              )
            : state === 'done'
              ? once
                ? L(
                    'Recording finished – it is played once, as in the real test.',
                    'Đã phát xong – như thi thật, chỉ được nghe một lần.',
                  )
                : L('Recording finished.', 'Đã phát xong.')
              : L('Read the questions first, then play the recording.', 'Đọc trước câu hỏi rồi bấm phát.')}
        </div>
      </div>
      {state === 'done' && <CheckCircle2 className="size-5 text-success" />}
    </Card>
  )
}

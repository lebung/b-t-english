// Phần Speaking ở chế độ tập trung (PLAN 5.6): giám khảo hỏi Part 1, thẻ gợi ý Part 2, thảo luận Part 3; ghi âm và
// chấm cuối bài. Câu trả lời đã ghi, câu đang hỏi và đồng hồ lưu trên máy (ielts.run.speaking.…) để làm tiếp.
import { Mic, Send, SkipForward, Volume2 } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { RecordButton } from '@/components/learning'
import { ExamHeader, FocusLayout, fmtClock } from '@/components/learning'
import { Badge, Button, Card, ErrorState, NetLabel, useNet } from '@/components/ui'
import { useL } from '@/i18n'
import { toApiError, type ApiError } from '@/lib/api'
import { speak, stopSpeaking, transcribe, type Recording } from '@/lib/audio'
import type { SectionView } from '../../contract'
import { formatClock, loadSectionRun, saveSectionRun, useExamClock } from '../lib'
import { timerTone, type RunnerFrame } from './ObjectiveRunner'

type Speaking = Extract<SectionView, { skill: 'speaking' }>

// Câu trả lời đã ghi
export interface SpokenAnswer {
  part: 1 | 2 | 3
  question: string
  transcript: string
  durationSec: number
  speakingSec: number
  pauseCount: number
  longestPauseSec: number
}

// Câu trả lời đã lưu trên máy: bỏ mục hỏng
function readSpoken(x: unknown[] | undefined): SpokenAnswer[] {
  return (x ?? []).filter(
    (a): a is SpokenAnswer =>
      !!a &&
      typeof a === 'object' &&
      [1, 2, 3].includes((a as SpokenAnswer).part) &&
      typeof (a as SpokenAnswer).question === 'string' &&
      typeof (a as SpokenAnswer).transcript === 'string' &&
      typeof (a as SpokenAnswer).durationSec === 'number',
  )
}

// Một bước của bài nói
interface Step {
  part: 1 | 2 | 3
  question: string
  // Gạch đầu dòng của thẻ gợi ý (Part 2)
  bullets?: string[]
  maxSeconds: number
}

// Dựng danh sách bước từ đề
function buildSteps(view: Speaking): Step[] {
  const s = view.set
  const p1 = s.part1.flatMap((t) => t.questions).slice(0, 9)
  const p3 = s.part3.flatMap((t) => t.questions).slice(0, 6)
  return [
    ...p1.map((q) => ({ part: 1 as const, question: q, maxSeconds: 60 })),
    { part: 2 as const, question: s.part2.topic, bullets: s.part2.bullets, maxSeconds: 120 },
    ...s.part2.followUp.slice(0, 1).map((q) => ({ part: 2 as const, question: q, maxSeconds: 40 })),
    ...p3.map((q) => ({ part: 3 as const, question: q, maxSeconds: 90 })),
  ]
}

// Làm bài Speaking
export function SpeakingRunner({
  view,
  mockId,
  submitting,
  onSubmit,
  frame,
}: {
  view: Speaking
  mockId: string | null
  submitting: boolean
  onSubmit: (answers: SpokenAnswer[], seconds: number) => void
  frame: RunnerFrame
}) {
  const L = useL()
  const net = useNet()
  const steps = useMemo(() => buildSteps(view), [view])
  const [saved] = useState(() => loadSectionRun(frame.runKey, mockId))
  const [i, setI] = useState(() => Math.min(saved?.step ?? 0, steps.length))
  const [answers, setAnswers] = useState<SpokenAnswer[]>(() => readSpoken(saved?.spoken))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<ApiError | null>(null)
  const [prep, setPrep] = useState<number | null>(null)
  const { elapsed, left } = useExamClock(view.minutes + 6, undefined, saved?.elapsed ?? 0)
  const step = steps[i]
  const finished = i >= steps.length

  // Lưu câu đã ghi và câu đang hỏi: sau mỗi câu và khi rời màn (chưa ghi câu nào thì không lưu)
  const snap = useRef(() => ({ mockId, elapsed, spoken: answers, step: i }))
  snap.current = () => ({ mockId, elapsed, spoken: answers, step: i })
  useEffect(() => {
    if (answers.length || i > 0) saveSectionRun(frame.runKey, snap.current())
  }, [answers, i, frame.runKey])
  useEffect(
    () => () => {
      const s = snap.current()
      if (s.spoken.length || s.step > 0) saveSectionRun(frame.runKey, s)
    },
    [frame.runKey],
  )

  // Giám khảo đọc từng câu; thẻ Part 2 bắt đầu đếm ngược chuẩn bị một phút
  useEffect(() => {
    if (!step) return
    const text = step.bullets
      ? `Now, I'd like you to talk about a topic. ${step.question}. You have one minute to prepare.`
      : step.question
    void speak(text, { accent: 'en-GB' })
    if (step.bullets) setPrep(60)
    return () => stopSpeaking()
  }, [step])
  const prepTimer = useRef<number | null>(null)
  useEffect(() => {
    if (prep === null || prep <= 0) return
    prepTimer.current = window.setTimeout(() => setPrep((p) => (p === null ? null : p - 1)), 1000)
    return () => {
      if (prepTimer.current) window.clearTimeout(prepTimer.current)
    }
  }, [prep])

  const record = async (rec: Recording) => {
    if (!step) return
    setBusy(true)
    setError(null)
    let transcript = ''
    try {
      transcript = (await transcribe(rec, step.question)).text.trim()
    } catch (e) {
      setError(toApiError(e))
    }
    setAnswers((a) => [
      ...a,
      {
        part: step.part,
        question: step.question,
        transcript,
        durationSec: Math.round(rec.analysis.durationSec * 10) / 10,
        speakingSec: Math.round(rec.analysis.speakingSec * 10) / 10,
        pauseCount: rec.analysis.pauseCount,
        longestPauseSec: Math.round(rec.analysis.longestPauseSec * 10) / 10,
      },
    ])
    setBusy(false)
    setPrep(null)
    setI((n) => n + 1)
  }

  return (
    <FocusLayout
      testId="ielts-runner"
      title={view.title}
      progress={{ value: Math.min(i, steps.length) / steps.length, label: 'Số câu đã qua', now: i, max: steps.length }}
      status={
        <ExamHeader
          seconds={Math.max(0, left)}
          {...timerTone(left)}
          label={`Còn ${fmtClock(Math.max(0, left))}`}
          answered={answers.length}
          total={steps.length}
          testIdPrefix="ielts"
        />
      }
      exit={{
        to: frame.exitTo,
        confirm: answers.length > 0 || i > 0,
        onSave: () => {
          stopSpeaking()
          saveSectionRun(frame.runKey, snap.current())
        },
        onDiscard: () => {
          stopSpeaking()
          frame.onDiscard()
        },
      }}
    >
      <div data-skill="speaking" className="mx-auto max-w-3xl">
        {frame.notice && <div className="mb-4">{frame.notice}</div>}
        {!finished && step ? (
          <Card className="space-y-5" padding="lg">
            <div className="flex items-center justify-between">
              <Badge tone="accent">Part {step.part}</Badge>
              <Button
                size="sm"
                variant="ghost"
                icon={<Volume2 className="size-4" />}
                onClick={() => void speak(step.question, { accent: 'en-GB' })}
              >
                {L('Repeat question', 'Nghe lại câu hỏi')}
              </Button>
            </div>
            <p className="font-display text-subtitle font-normal" data-testid="ielts-speaking-question">
              {step.question}
            </p>
            {step.bullets && (
              <div className="rounded-control border border-line bg-surface-2 p-4 text-body">
                <div className="mb-1 font-medium">{L('You should say:', 'Bạn nên nói về:')}</div>
                <ul className="list-disc space-y-1 pl-5">
                  {step.bullets.map((b) => (
                    <li key={b}>{b}</li>
                  ))}
                </ul>
                {prep !== null && prep > 0 && (
                  <div className="mt-3 text-muted">
                    {L('Preparation', 'Chuẩn bị')}: <span className="font-mono">{formatClock(prep)}</span>
                  </div>
                )}
              </div>
            )}
            <div className="flex flex-col items-center gap-3">
              <RecordButton
                key={i}
                maxSeconds={step.maxSeconds}
                disabled={busy}
                onRecorded={(r) => void record(r)}
                label={L('Answer', 'Trả lời')}
              />
              <span className="text-caption text-muted">
                {busy
                  ? L('Transcribing…', 'Đang chuyển giọng nói thành chữ…')
                  : L(
                      `Up to ${step.maxSeconds} s – press again to stop.`,
                      `Tối đa ${step.maxSeconds} giây – bấm lần nữa để dừng.`,
                    )}
              </span>
              <Button
                size="sm"
                variant="ghost"
                icon={<SkipForward className="size-4" />}
                disabled={busy}
                onClick={() => setI((n) => n + 1)}
              >
                {L('Skip', 'Bỏ qua')}
              </Button>
            </div>
            {error && <ErrorState error={error} />}
          </Card>
        ) : (
          <Card className="space-y-4 text-center" padding="lg">
            <Mic className="mx-auto size-8 text-accent" />
            <p>
              {answers.length
                ? L(
                    `That is the end of the speaking test. ${answers.length} answers recorded.`,
                    `Kết thúc phần thi Nói. Đã ghi ${answers.length} câu trả lời.`,
                  )
                : L('No answers were recorded.', 'Chưa ghi âm câu trả lời nào.')}
            </p>
            <Button
              variant="primary"
              icon={<Send className="size-4" />}
              loading={submitting}
              disabled={!answers.length || net.disabled}
              title={net.title}
              data-testid="ielts-submit"
              onClick={() => onSubmit(answers, elapsed)}
            >
              <NetLabel online={net.online}>{L('Get my band', 'Chấm band')}</NetLabel>
            </Button>
          </Card>
        )}
        {answers.length > 0 && (
          <Card className="mt-4 space-y-2 text-body" padding="sm">
            {answers.map((a, k) => (
              <div key={k}>
                <span className="text-muted">
                  P{a.part} · {a.question}
                </span>
                <p>{a.transcript || <em className="text-faint">{L('(no transcript)', '(không nhận được chữ)')}</em>}</p>
              </div>
            ))}
          </Card>
        )}
      </div>
    </FocusLayout>
  )
}

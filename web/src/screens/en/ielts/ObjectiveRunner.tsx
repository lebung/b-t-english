// Phần Listening/Reading: đáp án giữ trên máy đến khi nộp (có nháp), hết giờ tự nộp.
// Listening đọc bằng giọng máy theo từng người nói; Reading chia tab Bài đọc / Câu hỏi cho màn hình hẹp
import { CheckCircle2, Grid3x3, Pause, Play, Send } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Button, Card, Notice, Segmented, Sheet } from '../../../components/ui'
import { canSpeak, stopSpeaking } from '../../../lib/media'
import type { ListeningPartView, ReadingPassageView, SectionView } from '../../../lib/en-produce/ielts'
import { loadDraft, saveDraft } from '../../../lib/en-produce/ielts-local'
import { speakSequence } from '../../../lib/en-produce/ielts-speech'
import { AnswerGrid, QuestionGroupView, type Answers } from './Questions'
import { BottomBar, TimeLeft, useExamTimer } from './shared'
import { scrollMainToTop } from '../../../lib/scroll'

type Objective = Extract<SectionView, { skill: 'listening' | 'reading' }>

// Làm bài Listening/Reading
export function ObjectiveRunner({
  view,
  mockId,
  user,
  draftId,
  submitting,
  onSubmit,
}: {
  view: Objective
  mockId: string | null
  user: string | null
  draftId: string
  submitting: boolean
  onSubmit: (answers: Answers, seconds: number) => void
}) {
  const initial = useMemo(() => loadDraft(user, draftId), [user, draftId])
  const [answers, setAnswers] = useState<Answers>(initial.answers ?? {})
  const [confirm, setConfirm] = useState(false)
  const [grid, setGrid] = useState(false)
  const [page, setPage] = useState(0)
  const [tab, setTab] = useState<'text' | 'questions'>('text')
  const answersRef = useRef(answers)
  answersRef.current = answers
  const submit = (secs: number) => {
    stopSpeaking()
    onSubmit(answersRef.current, secs)
  }
  const timer = useExamTimer(view.minutes, initial.elapsed ?? 0, () => submit(Math.round(timer.now())))
  const pages: (ListeningPartView | ReadingPassageView)[] = view.skill === 'listening' ? view.parts : view.passages
  const numbers = useMemo(
    () => pages.flatMap((p) => p.groups.flatMap((g) => g.questions.map((q) => q.n))).sort((a, b) => a - b),
    [pages],
  )
  const total = numbers.length
  const answered = Object.entries(answers).filter(([n, v]) => v.trim() && numbers.includes(Number(n))).length
  const onChange = (n: number, v: string) => setAnswers((a) => ({ ...a, [String(n)]: v }))

  // Lưu nháp (đáp án + giờ đã làm) khi đổi và khi rời màn hình
  const timerRef = useRef(timer)
  timerRef.current = timer
  useEffect(() => {
    const t = window.setTimeout(
      () => saveDraft(user, draftId, { answers, elapsed: Math.round(timerRef.current.now()) }),
      400,
    )
    return () => window.clearTimeout(t)
  }, [answers, user, draftId])
  useEffect(() => {
    const save = () =>
      saveDraft(user, draftId, { answers: answersRef.current, elapsed: Math.round(timerRef.current.now()) })
    const onVis = () => document.visibilityState === 'hidden' && save()
    document.addEventListener('visibilitychange', onVis)
    return () => {
      document.removeEventListener('visibilitychange', onVis)
      save()
      stopSpeaking()
    }
  }, [user, draftId])

  const pageOf = useMemo(() => {
    const m = new Map<number, number>()
    pages.forEach((p, i) => p.groups.forEach((g) => g.questions.forEach((q) => m.set(q.n, i))))
    return m
  }, [pages])
  const jump = (n: number) => {
    setGrid(false)
    setPage(pageOf.get(n) ?? 0)
    setTab('questions')
    window.setTimeout(
      () =>
        document
          .querySelector(`[data-qwrap="${n}"], [data-q="${n}"]`)
          ?.scrollIntoView({ behavior: 'smooth', block: 'center' }),
      80,
    )
  }
  const current = pages[page] ?? pages[0]!
  const questions = (
    <Card className="space-y-6">
      {current.groups.map((g) => (
        <QuestionGroupView key={g.id} group={g} answers={answers} onChange={onChange} />
      ))}
      {page < pages.length - 1 && (
        <Button
          className="w-full"
          onClick={() => {
            setPage(page + 1)
            setTab('text')
            scrollMainToTop()
          }}
        >
          {view.skill === 'listening' ? `Sang Part ${page + 2} →` : 'Bài đọc tiếp →'}
        </Button>
      )}
    </Card>
  )

  return (
    <div className="space-y-3">
      {pages.length > 1 && (
        <Segmented
          value={String(page)}
          onChange={(v) => {
            setPage(Number(v))
            setTab('text')
          }}
          options={pages.map((_, i) => ({
            value: String(i),
            label: view.skill === 'listening' ? `Part ${i + 1}` : `Bài ${i + 1}`,
          }))}
        />
      )}
      {view.skill === 'listening' ? (
        <>
          <PartPlayer key={current.id} part={current as ListeningPartView} once={mockId !== null} />
          {questions}
        </>
      ) : (
        <>
          <Segmented
            value={tab}
            onChange={setTab}
            options={[
              { value: 'text', label: 'Bài đọc' },
              { value: 'questions', label: 'Câu hỏi' },
            ]}
          />
          {tab === 'text' ? (
            <>
              <Passage passage={current as ReadingPassageView} />
              <Button className="w-full" variant="primary" onClick={() => setTab('questions')}>
                Làm câu hỏi
              </Button>
            </>
          ) : (
            questions
          )}
        </>
      )}

      <BottomBar>
        <TimeLeft left={timer.left} />
        <Button
          variant="ghost"
          size="sm"
          icon={<Grid3x3 className="size-4" />}
          onClick={() => setGrid(true)}
          aria-label="Lưới câu hỏi"
        >
          {answered}/{total}
        </Button>
        <Button
          variant="primary"
          className="ml-auto"
          icon={<Send className="size-4" />}
          loading={submitting}
          onClick={() => setConfirm(true)}
        >
          Nộp bài
        </Button>
      </BottomBar>

      <Sheet open={grid} onClose={() => setGrid(false)} title="Các câu hỏi">
        <AnswerGrid total={total} first={numbers[0] ?? 1} answers={answers} onJump={jump} />
        <p className="mt-3 text-caption text-muted">Ô đậm là câu đã trả lời. Bấm số câu để tới câu đó.</p>
      </Sheet>
      <Sheet open={confirm} onClose={() => setConfirm(false)} title="Nộp phần thi này?">
        <p className="text-sm text-muted">
          {answered < total
            ? `Còn ${total - answered} câu chưa trả lời. Câu bỏ trống được 0 điểm.`
            : 'Bạn đã trả lời tất cả câu hỏi.'}
        </p>
        <div className="mt-4 grid grid-cols-2 gap-2">
          <Button onClick={() => setConfirm(false)}>Làm tiếp</Button>
          <Button
            variant="primary"
            loading={submitting}
            onClick={() => {
              setConfirm(false)
              submit(Math.round(timer.now()))
            }}
          >
            Nộp bài
          </Button>
        </div>
      </Sheet>
    </div>
  )
}

// Bài đọc
function Passage({ passage }: { passage: ReadingPassageView }) {
  return (
    <Card>
      <h2 className="font-display text-lg font-semibold">{passage.title}</h2>
      <p className="mb-3 text-caption text-faint">{passage.words} từ</p>
      {passage.texts.map((t) => (
        <div key={t.id} className="mb-4 space-y-3">
          {t.heading && <h3 className="font-semibold">{t.heading}</h3>}
          {t.paragraphs.map((p) => (
            <p key={p.id} className="text-body leading-relaxed">
              {/^[A-Z]$/.test(p.id) && <span className="mr-2 font-semibold text-accent">{p.id}</span>}
              {p.text}
            </p>
          ))}
        </div>
      ))}
    </Card>
  )
}

// Phát một part Listening với giọng từng người; trong đề thi thử chỉ nghe một lần như thi thật
function PartPlayer({ part, once }: { part: ListeningPartView; once: boolean }) {
  const [state, setState] = useState<'idle' | 'playing' | 'done'>('idle')
  const [line, setLine] = useState(-1)
  const stop = useRef<() => void>(() => undefined)
  useEffect(() => () => stop.current(), [])
  const play = () => {
    const voice = new Map(part.speakers.map((s) => [s.id, s]))
    setState('playing')
    stop.current = speakSequence(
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
  if (!canSpeak())
    return (
      <Notice tone="warning">
        Máy này không có giọng đọc tiếng Anh nên không phát được bài nghe. Bật giọng đọc trong Cài đặt của máy (Trợ năng
        → Nội dung được đọc) rồi mở lại.
      </Notice>
    )
  return (
    <Card className="space-y-3">
      <div className="text-sm">
        <div className="font-medium">{part.title}</div>
        <div className="text-caption text-muted">
          {state === 'playing'
            ? `Đang phát… câu ${Math.max(1, line + 1)}/${part.lines.length}`
            : state === 'done'
              ? once
                ? 'Đã phát xong – như thi thật, chỉ được nghe một lần.'
                : 'Đã phát xong.'
              : 'Đọc trước câu hỏi bên dưới rồi bấm phát. Nên đeo tai nghe.'}
        </div>
      </div>
      {state === 'playing' ? (
        <Button
          className="w-full"
          icon={<Pause className="size-4" />}
          onClick={() => {
            stop.current()
            setState('done')
          }}
        >
          Dừng
        </Button>
      ) : (
        <Button
          className="w-full"
          variant={state === 'done' ? 'secondary' : 'primary'}
          icon={state === 'done' && once ? <CheckCircle2 className="size-4" /> : <Play className="size-4" />}
          disabled={once && state === 'done'}
          onClick={play}
        >
          {state === 'done' ? (once ? 'Đã nghe' : 'Nghe lại') : `Phát Part ${part.part}`}
        </Button>
      )}
    </Card>
  )
}

// Phần Writing: chuyển Task 1/Task 2, đề (biểu đồ vẽ SVG) thu gọn được, ô viết đếm từ, nháp lưu trên máy,
// hết giờ tự nộp; AI chấm lỗi thì bài vẫn còn để nộp lại
import { ChevronDown, ChevronUp, Send } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { needsNetwork, useOnline } from '@shared/useOnline'
import { Button, Card, Chip, Segmented, Sheet } from '../../../components/ui'
import { countWords, type SectionView, type WritingTaskView } from '../../../lib/en-produce/ielts'
import { loadDraft, saveDraft } from '../../../lib/en-produce/ielts-local'
import { ChartView } from './ChartView'
import { BottomBar, TimeLeft, useExamTimer } from './shared'

type Writing = Extract<SectionView, { skill: 'writing' }>
const taskName = (t: WritingTaskView) => (t.task === 'task2' ? 'Task 2' : 'Task 1')

// Làm bài Writing
export function WritingRunner({
  view,
  user,
  draftId,
  submitting,
  onSubmit,
}: {
  view: Writing
  user: string | null
  draftId: string
  submitting: boolean
  onSubmit: (texts: Record<string, string>, seconds: number) => void
}) {
  const initial = useMemo(() => loadDraft(user, draftId), [user, draftId])
  const [texts, setTexts] = useState<Record<string, string>>(initial.texts ?? {})
  const [tab, setTab] = useState(view.tasks[0]!.id)
  const [showPrompt, setShowPrompt] = useState(true)
  const [confirm, setConfirm] = useState(false)
  // AI chấm bài cần mạng: ngoại tuyến thì khóa nút nộp và ghi "Cần mạng" (PLAN 3.7); nháp vẫn tự lưu
  const net = needsNetwork(useOnline())
  const textsRef = useRef(texts)
  textsRef.current = texts
  const timer = useExamTimer(view.minutes, initial.elapsed ?? 0, () =>
    onSubmit(textsRef.current, Math.round(timer.now())),
  )
  const timerRef = useRef(timer)
  timerRef.current = timer

  useEffect(() => {
    const t = window.setTimeout(
      () => saveDraft(user, draftId, { texts, elapsed: Math.round(timerRef.current.now()) }),
      500,
    )
    return () => window.clearTimeout(t)
  }, [texts, user, draftId])
  useEffect(() => {
    const save = () =>
      saveDraft(user, draftId, { texts: textsRef.current, elapsed: Math.round(timerRef.current.now()) })
    const onVis = () => document.visibilityState === 'hidden' && save()
    document.addEventListener('visibilitychange', onVis)
    return () => {
      document.removeEventListener('visibilitychange', onVis)
      save()
    }
  }, [user, draftId])

  const task = view.tasks.find((t) => t.id === tab) ?? view.tasks[0]!
  const words = (t: WritingTaskView) => countWords(texts[t.id] ?? '')
  const short = view.tasks.filter((t) => words(t) < t.minWords)

  return (
    <div className="space-y-3">
      {view.tasks.length > 1 && (
        <Segmented
          value={tab}
          onChange={setTab}
          options={view.tasks.map((t) => ({ value: t.id, label: `${taskName(t)} · ${words(t)}/${t.minWords}` }))}
        />
      )}
      <Card className="space-y-3">
        <button
          type="button"
          onClick={() => setShowPrompt((v) => !v)}
          className="flex min-h-11 w-full items-center justify-between text-left"
          aria-expanded={showPrompt}
        >
          <span className="text-caption font-semibold uppercase tracking-wide text-muted">
            Writing {taskName(task)} · gợi ý {task.minutes} phút
          </span>
          {showPrompt ? <ChevronUp className="size-4 text-muted" /> : <ChevronDown className="size-4 text-muted" />}
        </button>
        {showPrompt && (
          <>
            <p className="whitespace-pre-line text-body leading-relaxed">{task.prompt}</p>
            {task.bullets && (
              <ul className="list-disc space-y-1 pl-5 text-body">
                {task.bullets.map((b) => (
                  <li key={b}>{b}</li>
                ))}
              </ul>
            )}
            {task.chart && <ChartView chart={task.chart} />}
          </>
        )}
      </Card>
      <Card className="space-y-2">
        <textarea
          key={task.id}
          value={texts[task.id] ?? ''}
          onChange={(e) => setTexts((x) => ({ ...x, [task.id]: e.target.value }))}
          placeholder="Viết bài của bạn ở đây…"
          spellCheck={false}
          autoCorrect="off"
          autoCapitalize="sentences"
          aria-label={`Bài viết ${taskName(task)}`}
          className="min-h-[50vh] w-full resize-y rounded-control border border-line bg-surface-2 p-3 text-base leading-relaxed outline-none focus:border-accent"
        />
        <div className="flex items-center justify-between text-caption text-muted">
          <span>Tự lưu nháp trên máy này</span>
          <Chip tone={words(task) >= task.minWords ? 'success' : 'warning'}>
            {words(task)} / {task.minWords} từ
          </Chip>
        </div>
      </Card>

      <BottomBar>
        <TimeLeft left={timer.left} />
        <Button
          variant="primary"
          className="ml-auto"
          icon={<Send className="size-4" />}
          loading={submitting}
          disabled={net.disabled}
          title={net.title}
          onClick={() => setConfirm(true)}
        >
          {net.disabled ? `Nộp · ${net.title}` : 'Nộp để chấm band'}
        </Button>
      </BottomBar>
      <Sheet open={confirm} onClose={() => setConfirm(false)} title="Nộp bài viết?">
        <p className="text-sm text-muted">
          {short.length
            ? `${short.map(taskName).join(' và ')} chưa đủ số từ tối thiểu – sẽ bị trừ band.`
            : 'Giám khảo AI sẽ chấm cả hai task theo 4 tiêu chí.'}{' '}
          Chấm bài dùng 1 lượt AI.
        </p>
        <div className="mt-4 grid grid-cols-2 gap-2">
          <Button onClick={() => setConfirm(false)}>Viết tiếp</Button>
          <Button
            variant="primary"
            loading={submitting}
            disabled={net.disabled}
            onClick={() => {
              setConfirm(false)
              onSubmit(textsRef.current, Math.round(timer.now()))
            }}
          >
            Nộp bài
          </Button>
        </div>
      </Sheet>
    </div>
  )
}

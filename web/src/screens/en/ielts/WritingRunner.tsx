// Phần Writing ở chế độ tập trung (PLAN UX 5.6): header thu gọn có đồng hồ, chuyển Task 1/Task 2, đề (biểu đồ vẽ
// SVG) thu gọn được, ô viết cùng kiểu với Xưởng viết (font hệ thống, không serif), đếm từ, nháp lưu trên máy, hết giờ
// tự nộp; AI chấm lỗi thì bài vẫn còn để nộp lại
import { ChevronDown, ChevronUp, Send } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { needsNetwork, useOnline } from '@shared/useOnline'
import { ExamHeader } from '../../../components/ExamKit'
import { canGoBack, ExitDialog } from '../../../components/Focus'
import { ActionBar, Button, Card, Chip, cx, Segmented, Sheet } from '../../../components/ui'
import { countWords, type SectionView, type WritingTaskView } from '../../../lib/en-produce/ielts'
import { clearDraft, loadDraft, saveDraft } from '../../../lib/en-produce/ielts-local'
import { TEXTAREA_CLS } from '../writing/shared'
import { ChartView } from './ChartView'
import { useExamTimer } from './shared'

type Writing = Extract<SectionView, { skill: 'writing' }>
const taskName = (t: WritingTaskView) => (t.task === 'task2' ? 'Task 2' : 'Task 1')

// Làm bài Writing
export function WritingRunner({
  view,
  title,
  exitTo,
  banner,
  user,
  draftId,
  submitting,
  onSubmit,
}: {
  view: Writing
  /** Tên ở header tập trung. */
  title: string
  /** Trang quay về khi thoát mà không còn lịch sử. */
  exitTo: string
  /** Báo ngoại tuyến / lỗi chấm của trang (đặt trên đề). */
  banner?: ReactNode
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
  const [exit, setExit] = useState(false)
  const navigate = useNavigate()
  // AI chấm bài cần mạng: ngoại tuyến thì khóa nút nộp và ghi "Cần mạng" (PLAN 3.7); nháp vẫn tự lưu
  const net = needsNetwork(useOnline())
  const textsRef = useRef(texts)
  textsRef.current = texts
  // Đã nộp hoặc đã hủy: rời màn không ghi lại nháp
  const done = useRef(false)
  const submit = (secs: number) => {
    done.current = true
    onSubmit(textsRef.current, secs)
  }
  // AI chấm lỗi (trang bỏ trạng thái đang nộp): bài vẫn là nháp
  useEffect(() => {
    if (!submitting) done.current = false
  }, [submitting])
  const timer = useExamTimer(view.minutes, initial.elapsed ?? 0, () => submit(Math.round(timer.now())))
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
      !done.current &&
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
  const need = view.tasks.reduce((a, t) => a + t.minWords, 0)
  const have = view.tasks.reduce((a, t) => a + Math.min(t.minWords, words(t)), 0)
  const saveNow = () =>
    saveDraft(user, draftId, { texts: textsRef.current, elapsed: Math.round(timerRef.current.now()) })

  return (
    <ExamHeader
      title={title}
      seconds={timer.left}
      countdown
      progress={need ? have / need : 0}
      onExit={() => {
        saveNow()
        setExit(true)
      }}
    >
      <div className="space-y-3">
        {banner}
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
            className="flex min-h-11 w-full items-center justify-between gap-2 text-left"
            aria-expanded={showPrompt}
          >
            <span className="text-footnote font-semibold text-muted">
              Đề {taskName(task)} · gợi ý {task.minutes} phút
            </span>
            <span className="inline-flex shrink-0 items-center gap-1 text-footnote text-muted">
              {showPrompt ? 'Thu gọn' : 'Xem đề'}
              {showPrompt ? <ChevronUp className="size-4" /> : <ChevronDown className="size-4" />}
            </span>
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
        {/* Cùng ô viết với Xưởng viết: font hệ thống, chữ 16px, dòng 28px (d-en-productive-06) */}
        <textarea
          key={task.id}
          value={texts[task.id] ?? ''}
          onChange={(e) => setTexts((x) => ({ ...x, [task.id]: e.target.value }))}
          placeholder="Viết bài của bạn ở đây…"
          spellCheck={false}
          autoCorrect="off"
          autoCapitalize="sentences"
          aria-label={`Bài viết ${taskName(task)}`}
          className={cx(TEXTAREA_CLS, 'min-h-[50vh] bg-surface')}
          data-testid="ielts-essay"
        />
        <p className="px-1 text-caption text-muted">Tự lưu nháp trên máy này.</p>
      </div>

      <ActionBar>
        <Chip tone={words(task) >= task.minWords ? 'success' : 'warning'} className="tabular-nums">
          {taskName(task)} · {words(task)}/{task.minWords} từ
        </Chip>
        <Button
          variant="primary"
          className="ml-auto"
          icon={<Send className="size-4" />}
          loading={submitting}
          disabled={net.disabled}
          title={net.title}
          onClick={() => setConfirm(true)}
        >
          {net.disabled ? `Nộp · ${net.title}` : 'Nộp để chấm'}
        </Button>
      </ActionBar>
      <Sheet open={confirm} onClose={() => setConfirm(false)} title="Nộp bài viết?">
        <p className="text-body text-muted">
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
              submit(Math.round(timer.now()))
            }}
          >
            Nộp bài
          </Button>
        </div>
      </Sheet>
      <ExitDialog
        open={exit}
        onContinue={() => setExit(false)}
        onSaveExit={() => {
          setExit(false)
          saveNow()
          if (canGoBack()) navigate(-1)
          else navigate(exitTo, { replace: true })
        }}
        onDiscard={() => {
          setExit(false)
          done.current = true
          clearDraft(user, draftId)
          navigate(exitTo, { replace: true })
        }}
      />
    </ExamHeader>
  )
}

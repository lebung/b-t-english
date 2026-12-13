// Phần Writing ở chế độ tập trung (PLAN 5.6, d-en-productive-02/06): đề | ô viết cạnh nhau cao bằng cửa sổ, vạch chia
// kéo được, mỗi cột tự cuộn. Ô viết cùng bề mặt với Xưởng viết (font hệ thống 17px, không serif). Đếm từ, lưu nháp ở
// `ielts.draft.…` (giữ tên khóa và dạng giá trị), đồng hồ và task đang mở ở `ielts.run.writing.…`; hết giờ tự nộp.
import { ArrowRight, Send } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { ExamTimer, FocusLayout, SplitPane, fmtClock } from '@/components/learning'
import { Button, Card, ConfirmDialog, NetLabel, SegmentedControl, Textarea, useNet } from '@/components/ui'
import { useL } from '@/i18n'
import type { SectionView, WritingTaskView } from '../../contract'
import { loadSectionRun, saveSectionRun, useExamClock } from '../lib'
import { ChartView } from './ChartView'
import { timerTone, type RunnerFrame } from './ObjectiveRunner'

type Writing = Extract<SectionView, { skill: 'writing' }>
const words = (t: string) => t.split(/\s+/).filter(Boolean).length
const draftKey = (v: Writing) => `ielts.draft.${v.tasks.map((t) => t.id).join('+')}`

/** Khóa bài đang làm của phần Writing (cặp task như khóa nháp) */
export const writingRunId = (v: Writing) => v.tasks.map((t) => t.id).join('+')

/** Khóa tỉ lệ cột đề bài của Writing (chỉ trên máy) */
export const WRITING_SPLIT_KEY = 'lq.ielts.writingSplit.v1'

/** Đọc bản nháp đã lưu (dạng { id task: bài viết }); hỏng thì rỗng */
export function readWritingDraft(raw: string | null): Record<string, string> {
  try {
    const x = JSON.parse(raw ?? '{}') as unknown
    if (!x || typeof x !== 'object' || Array.isArray(x)) return {}
    return Object.fromEntries(
      Object.entries(x as Record<string, unknown>).filter((e): e is [string, string] => typeof e[1] === 'string'),
    )
  } catch {
    return {}
  }
}

// Đọc bản nháp đã lưu
function loadDraft(v: Writing): Record<string, string> {
  try {
    return readWritingDraft(localStorage.getItem(draftKey(v)))
  } catch {
    return {}
  }
}

// Xóa bản nháp đã lưu
export function clearWritingDraft(v: Writing) {
  try {
    localStorage.removeItem(draftKey(v))
  } catch {
    // bỏ qua
  }
}

const taskName = (t: WritingTaskView) => (t.task === 'task2' ? 'Task 2' : 'Task 1')

// Làm bài Writing
export function WritingRunner({
  view,
  mockId,
  submitting,
  onSubmit,
  frame,
}: {
  view: Writing
  mockId: string | null
  submitting: boolean
  onSubmit: (texts: Record<string, string>, seconds: number) => void
  frame: RunnerFrame
}) {
  const L = useL()
  const net = useNet()
  const [saved] = useState(() => loadSectionRun(frame.runKey, mockId))
  const [texts, setTexts] = useState<Record<string, string>>(() => loadDraft(view))
  const [tab, setTab] = useState(() => view.tasks[Math.min(saved?.page ?? 0, view.tasks.length - 1)]!.id)
  const [pane, setPane] = useState<'prompt' | 'essay'>('essay')
  const [confirm, setConfirm] = useState(false)
  const { elapsed, left } = useExamClock(view.minutes, () => onSubmit(texts, elapsed), saved?.elapsed ?? 0)
  const page = Math.max(
    0,
    view.tasks.findIndex((t) => t.id === tab),
  )

  // Bản nháp: lưu sau nửa giây ngừng gõ (khóa và dạng giá trị cũ)
  useEffect(() => {
    const t = window.setTimeout(() => {
      try {
        localStorage.setItem(draftKey(view), JSON.stringify(texts))
      } catch {
        // bỏ qua
      }
    }, 500)
    return () => window.clearTimeout(t)
  }, [texts, view])

  // Đồng hồ và task đang mở: lưu mỗi 30 giây, khi đổi task và khi rời màn (chưa viết gì, mới mở thì không lưu)
  const snap = useRef(() => ({ mockId, elapsed, page }))
  snap.current = () => ({ mockId, elapsed, page })
  const worth = () => snap.current().elapsed >= 60 || Object.values(textsRef.current).some((x) => x.trim())
  const textsRef = useRef(texts)
  textsRef.current = texts
  const tick = Math.floor(elapsed / 30)
  useEffect(() => {
    if (worth()) saveSectionRun(frame.runKey, snap.current())
  }, [tick, page, frame.runKey])
  useEffect(
    () => () => {
      if (worth()) saveSectionRun(frame.runKey, snap.current())
    },
    [frame.runKey],
  )

  const task = view.tasks.find((t) => t.id === tab) ?? view.tasks[0]!
  const short = view.tasks.filter((t) => words(texts[t.id] ?? '') < t.minWords)
  const count = words(texts[task.id] ?? '')
  const last = page >= view.tasks.length - 1

  const submitButton = (variant: 'primary' | 'secondary', testId: string) => (
    <Button
      variant={variant}
      icon={<Send className="size-4" />}
      loading={submitting}
      disabled={net.disabled}
      title={net.title}
      data-testid={testId}
      onClick={() => setConfirm(true)}
    >
      <NetLabel online={net.online}>
        {variant === 'primary' ? L('Submit for a band score', 'Nộp bài để chấm band') : L('Submit', 'Nộp bài')}
      </NetLabel>
    </Button>
  )

  return (
    <FocusLayout
      testId="ielts-runner"
      title={view.title}
      fill
      status={
        <>
          <ExamTimer
            seconds={Math.max(0, left)}
            {...timerTone(left)}
            label={`Còn ${fmtClock(Math.max(0, left))}`}
            testIdPrefix="ielts"
          />
          <span className="text-body text-muted tabular-nums max-[700px]:hidden" data-testid="ielts-words">
            {taskName(task)}: <b className="text-text">{count}</b>/{task.minWords} {L('words', 'từ')}
          </span>
        </>
      }
      action={submitButton('secondary', 'ielts-submit')}
      exit={{
        to: frame.exitTo,
        onSave: () => {
          try {
            localStorage.setItem(draftKey(view), JSON.stringify(texts))
          } catch {
            // bỏ qua
          }
          saveSectionRun(frame.runKey, snap.current())
        },
        onDiscard: frame.onDiscard,
      }}
      footer={
        <>
          {view.tasks.length > 1 && (
            <SegmentedControl
              label="Task"
              value={tab}
              onChange={setTab}
              items={view.tasks.map((t) => ({
                value: t.id,
                label: (
                  <span className="tabular-nums">
                    {taskName(t)}
                    <span className="ml-1.5 font-normal text-muted">
                      {words(texts[t.id] ?? '')}/{t.minWords} {L('words', 'từ')}
                    </span>
                  </span>
                ),
                testId: `ielts-task-${t.task}`,
              }))}
            />
          )}
          <p className="mx-auto text-caption text-muted max-[1100px]:hidden">
            {L(
              `Suggested time: ${task.minutes} min · Your draft is saved on this computer.`,
              `Thời gian gợi ý: ${task.minutes} phút · Bài nháp được lưu trên máy.`,
            )}
          </p>
          {last ? (
            <span className="ml-auto">{submitButton('primary', 'ielts-submit-last')}</span>
          ) : (
            <Button
              variant="primary"
              className="ml-auto"
              onClick={() => setTab(view.tasks[page + 1]!.id)}
              data-testid="ielts-next-task"
            >
              {L(`Go to ${taskName(view.tasks[page + 1]!)}`, `Sang ${taskName(view.tasks[page + 1]!)}`)}{' '}
              <ArrowRight className="size-4" />
            </Button>
          )}
        </>
      }
    >
      {frame.notice && <div className="mb-3 shrink-0">{frame.notice}</div>}
      <SplitPane<'prompt' | 'essay'>
        storageKey={WRITING_SPLIT_KEY}
        defaultRatio={0.45}
        min={0.3}
        max={0.65}
        testId="ielts-split"
        label={L('Resize the task and your answer', 'Đổi bề rộng đề bài và bài viết')}
        active={pane}
        onActive={setPane}
        tabs={[
          { value: 'prompt', label: L('Task', 'Đề bài') },
          { value: 'essay', label: L('Your answer', 'Bài viết') },
        ]}
        left={<TaskPrompt key={task.id} task={task} />}
        right={
          // Cùng bề mặt soạn thảo với Xưởng viết (Editor.tsx): khung bo, viền nhấn khi đang gõ, chữ 17px dòng 32px
          <div className="flex min-h-0 flex-1 flex-col gap-2">
            <div className="flex min-h-0 flex-1 flex-col rounded-card border border-line bg-surface p-1 focus-within:border-accent">
              <Textarea
                key={task.id}
                data-testid={`ielts-essay-${task.task}`}
                className="min-h-40 flex-1 resize-none border-0 bg-transparent px-4 py-3 text-body-lg leading-8 focus:border-0"
                spellCheck={false}
                value={texts[task.id] ?? ''}
                onChange={(e) => setTexts((x) => ({ ...x, [task.id]: e.target.value }))}
                placeholder={L('Write your answer here…', 'Viết bài của bạn ở đây…')}
                aria-label={L(`Your answer – ${taskName(task)}`, `Bài viết – ${taskName(task)}`)}
              />
            </div>
            <div
              className="flex shrink-0 items-center justify-between text-caption text-muted tabular-nums"
              data-testid="ielts-wordcount"
            >
              <span className={count >= task.minWords ? 'text-success' : undefined}>
                {count} / {task.minWords} {L('words', 'từ')}
                {count < task.minWords &&
                  L(` – ${task.minWords - count} to go`, ` – còn thiếu ${task.minWords - count} từ`)}
              </span>
              <span>{L(`Suggested ${task.minutes} min`, `Gợi ý ${task.minutes} phút`)}</span>
            </div>
          </div>
        }
      />
      <ConfirmDialog
        open={confirm}
        title={L('Submit your writing?', 'Nộp bài viết?')}
        body={
          short.length
            ? L(
                `${short.map(taskName).join(' and ')} is under the word minimum – that lowers the band.`,
                `${short.map(taskName).join(' và ')} chưa đủ số từ tối thiểu – sẽ bị trừ band.`,
              )
            : L(
                'The AI examiner will band both tasks on the four criteria.',
                'Giám khảo AI sẽ chấm cả hai task theo 4 tiêu chí.',
              )
        }
        confirmLabel={L('Submit', 'Nộp bài')}
        cancelLabel={L('Keep writing', 'Viết tiếp')}
        onCancel={() => setConfirm(false)}
        onConfirm={() => {
          setConfirm(false)
          onSubmit(texts, elapsed)
        }}
      />
    </FocusLayout>
  )
}

// Đề của một task: cột trái tự cuộn
function TaskPrompt({ task }: { task: WritingTaskView }) {
  return (
    <Card padding="lg" className="min-h-0 flex-1 space-y-4 overflow-y-auto" data-testid="ielts-task-prompt">
      <div className="text-caption font-semibold text-muted">Writing {taskName(task)}</div>
      <p className="whitespace-pre-line text-body-read">{task.prompt}</p>
      {task.bullets && (
        <ul className="list-disc space-y-1 pl-5 text-body-read">
          {task.bullets.map((b) => (
            <li key={b}>{b}</li>
          ))}
        </ul>
      )}
      {task.chart && <ChartView chart={task.chart} />}
    </Card>
  )
}

// Phần Writing: Task 1 và Task 2 cạnh trình soạn, đếm từ, lưu nháp, tự nộp khi hết giờ
import { Send } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Badge, Button, Card, ConfirmDialog, NetLabel, TabList, Textarea, useNet } from '@/components/ui'
import { useL } from '@/i18n'
import type { SectionView, WritingTaskView } from '../../contract'
import { useExamClock } from '../lib'
import { ChartView } from './ChartView'
import { ExamBar } from './ObjectiveRunner'

type Writing = Extract<SectionView, { skill: 'writing' }>
const words = (t: string) => t.split(/\s+/).filter(Boolean).length
const draftKey = (v: Writing) => `ielts.draft.${v.tasks.map((t) => t.id).join('+')}`

// Đọc bản nháp đã lưu
function loadDraft(v: Writing): Record<string, string> {
  try {
    return JSON.parse(localStorage.getItem(draftKey(v)) ?? '{}') as Record<string, string>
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

// Làm bài Writing
export function WritingRunner({
  view,
  submitting,
  onSubmit,
}: {
  view: Writing
  submitting: boolean
  onSubmit: (texts: Record<string, string>, seconds: number) => void
}) {
  const L = useL()
  const net = useNet()
  const [texts, setTexts] = useState<Record<string, string>>(() => loadDraft(view))
  const [tab, setTab] = useState(view.tasks[0]!.id)
  const [confirm, setConfirm] = useState(false)
  const { elapsed, left } = useExamClock(view.minutes, () => onSubmit(texts, elapsed))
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
  const task = view.tasks.find((t) => t.id === tab) ?? view.tasks[0]!
  const short = view.tasks.filter((t) => words(texts[t.id] ?? '') < t.minWords)

  return (
    <div data-testid="ielts-runner" data-skill="writing">
      <ExamBar title={view.title} left={left}>
        <Button
          variant="primary"
          size="sm"
          icon={<Send className="size-4" />}
          loading={submitting}
          disabled={net.disabled}
          title={net.title}
          data-testid="ielts-submit"
          onClick={() => setConfirm(true)}
        >
          <NetLabel online={net.online}>{L('Submit for banding', 'Nộp để chấm band')}</NetLabel>
        </Button>
      </ExamBar>
      {view.tasks.length > 1 && (
        <TabList
          className="mb-3"
          value={tab}
          onChange={setTab}
          items={view.tasks.map((t) => ({
            value: t.id,
            label: `${t.task === 'task2' ? 'Task 2' : 'Task 1'} · ${words(texts[t.id] ?? '')}/${t.minWords}`,
          }))}
        />
      )}
      <div className="grid gap-4 lg:grid-cols-2">
        <TaskPrompt task={task} />
        <Card className="flex flex-col gap-2" padding="sm">
          <Textarea
            data-testid={`ielts-essay-${task.task}`}
            className="min-h-[55vh] w-full flex-1 text-body-lg"
            spellCheck={false}
            value={texts[task.id] ?? ''}
            onChange={(e) => setTexts((x) => ({ ...x, [task.id]: e.target.value }))}
            placeholder={L('Write your answer here…', 'Viết bài của bạn ở đây…')}
          />
          <div className="flex items-center justify-between text-caption text-muted">
            <span>{L(`Suggested time: ${task.minutes} min`, `Thời gian gợi ý: ${task.minutes} phút`)}</span>
            <Badge tone={words(texts[task.id] ?? '') >= task.minWords ? 'success' : 'warning'}>
              {words(texts[task.id] ?? '')} / {task.minWords} {L('words', 'từ')}
            </Badge>
          </div>
        </Card>
      </div>
      <ConfirmDialog
        open={confirm}
        title={L('Submit your writing?', 'Nộp bài viết?')}
        body={
          short.length
            ? L(
                `${short.map((t) => (t.task === 'task2' ? 'Task 2' : 'Task 1')).join(' and ')} is under the word minimum – that lowers the band.`,
                `${short.map((t) => (t.task === 'task2' ? 'Task 2' : 'Task 1')).join(' và ')} chưa đủ số từ tối thiểu – sẽ bị trừ band.`,
              )
            : L(
                'The AI examiner will band both tasks on the four criteria.',
                'Giám khảo AI sẽ chấm cả hai task theo 4 tiêu chí.',
              )
        }
        confirmLabel={L('Submit', 'Nộp bài')}
        onCancel={() => setConfirm(false)}
        onConfirm={() => {
          setConfirm(false)
          onSubmit(texts, elapsed)
        }}
      />
    </div>
  )
}

// Đề của một task
function TaskPrompt({ task }: { task: WritingTaskView }) {
  return (
    <Card className="space-y-4 lg:max-h-[calc(100vh-11rem)] lg:overflow-y-auto" data-testid="ielts-task-prompt">
      <div className="text-caption font-semibold text-muted">
        {task.task === 'task2' ? 'Writing Task 2' : 'Writing Task 1'}
      </div>
      <p className="whitespace-pre-line leading-relaxed">{task.prompt}</p>
      {task.bullets && (
        <ul className="list-disc space-y-1 pl-5">
          {task.bullets.map((b) => (
            <li key={b}>{b}</li>
          ))}
        </ul>
      )}
      {task.chart && <ChartView chart={task.chart} />}
    </Card>
  )
}

// Trình soạn viết: đếm từ theo mục tiêu, đồng hồ (bấm giờ kiểu IELTS), tự lưu nháp theo tài khoản, số đo trực tiếp,
// danh sách tự kiểm tra offline (thay LanguageTool), nộp lưu offline hoặc nộp để AI nhận xét
import { ChevronDown, ChevronUp, Hourglass, Lightbulb, ListChecks, Save, Send, Timer } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { WRITING_TASK_TYPES, type WritingPrompt } from '@shared/content'
import { textMetrics } from '@core/text'
import { usePageTitle } from '../../../components/Page'
import {
  ActionBar,
  Button,
  Card,
  Chip,
  cx,
  NotFoundState,
  Notice,
  ProgressBar,
  Sheet,
  Toggle,
} from '../../../components/ui'
import { aiErrorText } from '../../../lib/ai'
import {
  draftKey,
  liveChecklist,
  MAX_CHARS,
  writingMinutes,
  type Draft,
  type TaskType,
} from '../../../lib/en-produce/writing'
import { useApp } from '../../../store'
import { promptById, submitWriting } from './data'
import { CefrChip, Checklist, formatClock, MetricsPanel, OfflineCheckHelp, TASK_META, TEXTAREA_CLS } from './shared'

// Đọc nháp đã lưu, storage lỗi thì coi như không có
function readDraft(key: string): Draft | null {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return null
    const d = JSON.parse(raw) as Partial<Draft>
    if (typeof d.text !== 'string') return null
    return {
      text: d.text,
      topic: typeof d.topic === 'string' ? d.topic : '',
      taskType: d.taskType && (WRITING_TASK_TYPES as readonly string[]).includes(d.taskType) ? d.taskType : 'free',
      savedAt: typeof d.savedAt === 'string' ? d.savedAt : new Date().toISOString(),
    }
  } catch {
    return null
  }
}

// Ghi nháp, bỏ qua lỗi storage
function writeDraft(key: string, d: Draft | null) {
  try {
    if (d && d.text.trim()) localStorage.setItem(key, JSON.stringify(d))
    else localStorage.removeItem(key)
  } catch {
    // storage không dùng được: nháp không được lưu
  }
}

export default function EditorScreen() {
  const [params] = useSearchParams()
  const promptId = params.get('prompt')
  const prompt = promptById(promptId)
  const userId = useApp((s) => s.userId)
  const missing = !!promptId && !prompt
  // Chỉ vào chế độ tập trung khi thật sự đang viết; đề không có thì giữ thanh tab (PLAN 3.7)
  usePageTitle(prompt ? prompt.title : 'Viết tự do', { focus: !missing, back: '/writing' })
  if (missing) return <NotFoundState title="Không tìm thấy đề bài" backTo="/writing" backLabel="Về Xưởng viết" />
  return <Editor key={`${userId}:${promptId ?? 'free'}`} prompt={prompt} userId={userId} />
}

function Editor({ prompt, userId }: { prompt: WritingPrompt | null; userId: string | null }) {
  const navigate = useNavigate()
  const key = draftKey(userId, prompt?.id ?? null)
  const initial = useMemo(() => readDraft(key), [key])
  const [text, setText] = useState(initial?.text ?? '')
  const [topic, setTopic] = useState(initial?.topic ?? '')
  const [taskType, setTaskType] = useState<TaskType>(prompt?.taskType ?? initial?.taskType ?? 'free')
  const [savedAt, setSavedAt] = useState<string | null>(initial?.savedAt ?? null)
  const [showTask, setShowTask] = useState(true)
  const [showVi, setShowVi] = useState(true)
  const [showHints, setShowHints] = useState(false)
  const [checkOpen, setCheckOpen] = useState(false)
  const [timed, setTimed] = useState(false)
  const [elapsed, setElapsed] = useState(0)
  const [pending, setPending] = useState<'offline' | 'ai' | null>(null)
  const meta = TASK_META[taskType]

  const metrics = useMemo(() => textMetrics(text), [text])
  const minWords = prompt?.minWords ?? 30
  const maxWords = prompt?.maxWords ?? 500
  const words = metrics.words

  // Tự lưu nháp (debounce)
  useEffect(() => {
    const t = window.setTimeout(() => {
      const now = new Date().toISOString()
      writeDraft(key, { text, topic, taskType, savedAt: now })
      if (text.trim()) setSavedAt(now)
    }, 800)
    return () => window.clearTimeout(t)
  }, [key, text, topic, taskType])

  // Thời gian viết: chạy khi đã gõ và màn hình đang hiện
  const started = text.trim().length > 0
  useEffect(() => {
    if (!started) return
    const t = window.setInterval(() => document.visibilityState === 'visible' && setElapsed((e) => e + 1), 1000)
    return () => window.clearInterval(t)
  }, [started])
  const limit = meta.timerMinutes ? meta.timerMinutes * 60 : null
  const remaining = timed && limit ? limit - elapsed : null

  // Nộp: lưu bài, (nếu analyze) xin AI, ghi XP rồi mở trang kết quả
  const submit = async (analyze: boolean) => {
    setPending(analyze ? 'ai' : 'offline')
    try {
      const res = await submitWriting({
        prompt,
        taskType,
        topic,
        text,
        analyze,
        minutes: writingMinutes(elapsed, words),
      })
      writeDraft(key, null)
      navigate(`/writing/result/${encodeURIComponent(res.key)}`, {
        replace: true,
        state: { xp: res.xp, aiError: res.aiError ? aiErrorText(res.aiError) : null },
      })
    } finally {
      setPending(null)
    }
  }

  const wordTone = words < minWords || words > maxWords ? 'warning' : 'success'
  const savedTime = savedAt ? new Date(savedAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }) : ''

  return (
    <div className="space-y-3">
      <Card>
        <div className="flex flex-wrap items-center gap-2 text-caption text-muted">
          <Chip tone="accent">
            <meta.icon className="size-3" />
            {meta.vi}
          </Chip>
          {prompt && <CefrChip level={prompt.cefr} />}
          {prompt && (
            <span>
              {prompt.minWords}–{prompt.maxWords} từ
            </span>
          )}
          {prompt && (
            <button
              type="button"
              onClick={() => setShowTask((v) => !v)}
              className="ml-auto inline-flex min-h-11 items-center gap-1 rounded-control px-2 text-muted active:bg-surface-2"
              aria-expanded={showTask}
            >
              {showTask ? 'Thu gọn' : 'Xem đề'}
              {showTask ? <ChevronUp className="size-4" /> : <ChevronDown className="size-4" />}
            </button>
          )}
        </div>
        {prompt ? (
          showTask && (
            <>
              <p className="mt-2 leading-relaxed">{prompt.instructions}</p>
              {showVi && <p className="mt-1 text-sm text-muted">{prompt.instructionsVi}</p>}
              <div className="mt-2 flex flex-wrap gap-2">
                <Button size="sm" variant="ghost" onClick={() => setShowVi((v) => !v)}>
                  {showVi ? 'Ẩn tiếng Việt' : 'Hiện tiếng Việt'}
                </Button>
                {prompt.hints.length > 0 && (
                  <Button
                    size="sm"
                    variant="ghost"
                    icon={<Lightbulb className="size-4" />}
                    onClick={() => setShowHints((v) => !v)}
                  >
                    Gợi ý {showHints ? <ChevronUp className="size-4" /> : <ChevronDown className="size-4" />}
                  </Button>
                )}
              </div>
              {showHints && (
                <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-muted">
                  {prompt.hints.map((h) => (
                    <li key={h}>{h}</li>
                  ))}
                </ul>
              )}
            </>
          )
        ) : (
          <div className="mt-3 space-y-3">
            <label className="block">
              <span className="mb-1.5 block text-footnote text-muted">Chủ đề hoặc tiêu đề (không bắt buộc)</span>
              <input
                value={topic}
                maxLength={200}
                onChange={(e) => setTopic(e.target.value)}
                placeholder="VD: My favourite festival"
                className="h-11 w-full rounded-control border border-line bg-surface-2 px-3 text-base text-text outline-none placeholder:text-faint focus:border-accent"
              />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-footnote text-muted">Dạng bài</span>
              <select
                value={taskType}
                onChange={(e) => setTaskType(e.target.value as TaskType)}
                className="h-11 w-full rounded-control border border-line bg-surface-2 px-3 text-body-lg text-text outline-none focus:border-accent"
              >
                {WRITING_TASK_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {TASK_META[t].vi}
                  </option>
                ))}
              </select>
            </label>
          </div>
        )}
      </Card>

      {limit && (
        <Card padding="rows">
          <Toggle
            checked={timed}
            onChange={setTimed}
            label={`Bấm giờ kiểu IELTS (${meta.timerMinutes} phút)`}
            hint="Đếm ngược thời gian làm bài như phòng thi"
          />
        </Card>
      )}

      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        spellCheck={false}
        autoCapitalize="sentences"
        maxLength={MAX_CHARS}
        placeholder="Bắt đầu viết bằng tiếng Anh…"
        aria-label="Bài viết của bạn"
        className={cx(TEXTAREA_CLS, 'min-h-[45vh] bg-surface')}
      />
      {text.length >= MAX_CHARS * 0.9 && (
        <p className="px-1 text-caption tabular-nums text-warning">
          {text.length >= MAX_CHARS
            ? `Đã đạt giới hạn ${MAX_CHARS} ký tự. Phần chữ thêm sẽ không được nhận.`
            : `${text.length}/${MAX_CHARS} ký tự`}
        </p>
      )}

      <div className="flex items-center gap-1">
        <Button
          className="flex-1"
          icon={<ListChecks className="size-4" />}
          disabled={words < 1}
          onClick={() => setCheckOpen(true)}
        >
          Tự kiểm tra trong máy
        </Button>
        <OfflineCheckHelp />
      </div>

      <details className="rounded-card border border-line bg-surface p-4">
        <summary className="cursor-pointer text-sm font-semibold text-muted">Phân tích trực tiếp</summary>
        <div className="mt-3">
          <MetricsPanel metrics={metrics} />
        </div>
      </details>

      <Card className="text-sm text-muted">
        <p className="mb-1 font-medium text-text">Sau khi nộp để AI nhận xét</p>
        <ul className="list-disc space-y-0.5 pl-5">
          <li>Bản sửa và so sánh từng từ</li>
          <li>Điểm, cấp CEFR và band IELTS ước lượng</li>
          <li>Giải thích lỗi bằng tiếng Việt</li>
          <li>Vòng hai để tự sửa lỗi</li>
        </ul>
      </Card>

      <ActionBar className="block space-y-2">
        <div className="flex items-center justify-between gap-2 text-caption tabular-nums text-muted">
          <span>
            {words} / {minWords}–{maxWords} từ
          </span>
          <span className="flex items-center gap-1 truncate">
            <Save className="size-3" />
            {savedAt && text.trim() ? `Đã lưu nháp ${savedTime}` : 'Tự lưu nháp'}
          </span>
          <span
            className={cx(
              'flex items-center gap-1 font-medium',
              remaining !== null && remaining <= 300 && 'text-warning',
              remaining !== null && remaining <= 0 && 'text-danger',
            )}
          >
            {remaining !== null ? <Hourglass className="size-3" /> : <Timer className="size-3" />}
            {remaining !== null ? (remaining > 0 ? formatClock(remaining) : 'Hết giờ') : formatClock(elapsed)}
          </span>
        </div>
        <ProgressBar value={Math.min(words, maxWords) / maxWords} tone={wordTone} mark={minWords / maxWords} />
        {words > 0 && words < minWords && (
          <p className="text-caption text-warning">Viết thêm ít nhất {minWords - words} từ.</p>
        )}
        {words > maxWords && <p className="text-caption text-warning">Vượt giới hạn số từ – hãy viết gọn hơn.</p>}
        <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-2">
          <Button
            disabled={words < 1 || pending !== null}
            loading={pending === 'offline'}
            onClick={() => void submit(false)}
          >
            Lưu, chưa chấm
          </Button>
          <Button
            variant="primary"
            disabled={words < 1 || pending !== null}
            loading={pending === 'ai'}
            icon={<Send className="size-4" />}
            onClick={() => void submit(true)}
            className="min-w-0"
          >
            {/* Dưới 360px nhãn ngắn để nút không chạm mép phải */}
            <span className="max-[359px]:hidden">Nộp để AI nhận xét</span>
            <span className="min-[360px]:hidden">Nộp cho AI</span>
          </Button>
        </div>
      </ActionBar>

      <Sheet open={checkOpen} onClose={() => setCheckOpen(false)} title="Tự kiểm tra trong máy">
        <div className="space-y-3">
          <Notice>
            Điện thoại không chạy được LanguageTool (cần Java như trên máy tính), nên đây là danh sách kiểm tra tự động,
            chỉ ước lượng thô. Hãy đọc lại bài theo từng mục.
          </Notice>
          <Checklist items={liveChecklist(text, taskType, prompt, metrics)} />
        </div>
      </Sheet>
    </div>
  )
}

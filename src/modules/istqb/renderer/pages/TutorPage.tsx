// Gia sư ISTQB: hỏi về khái niệm, LO hoặc câu thi đã xem lại
import { NAMES } from '@shared/names'
import { History, Lightbulb, MessageCircleQuestion, Plus, Send, Target } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import {
  Button,
  cx,
  EmptyState,
  ErrorState,
  NetLabel,
  OfflineNote,
  PageHeader,
  Textarea,
  useNet,
} from '@/components/ui'
import { api, toApiError, useApi } from '@/lib/api'
import type { TutorThreadView } from '../../shared/tutor'
import { dateVi } from '../components/common'
import { TutorAnswer } from '../components/TutorAnswer'

const SUGGESTIONS = [
  'Phân biệt error, defect và failure, cho ví dụ',
  'Boundary value analysis 2 giá trị và 3 giá trị khác nhau thế nào?',
  'Khi nào dùng decision table testing thay cho state transition testing?',
  'Test level và test type khác nhau ra sao?',
  'Giải thích 7 nguyên tắc kiểm thử, nguyên tắc nào hay bị hỏi mẹo?',
]

// Trang gia sư ISTQB
export default function IstqbTutorPage() {
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const lo = params.get('lo') ?? undefined
  const attemptId = params.get('attempt') ?? undefined
  const indexRaw = params.get('index')
  const index = indexRaw !== null && /^\d+$/.test(indexRaw) ? Number(indexRaw) : undefined
  const threadId = params.get('thread') ?? undefined
  const threads = useApi('istqb:tutorThreads', undefined, [])
  const [view, setView] = useState<TutorThreadView | null>(null)
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const bottom = useRef<HTMLDivElement>(null)
  const net = useNet()

  useEffect(() => {
    if (!threadId) return setView(null)
    let live = true
    api('istqb:tutorThread', { thread: threadId })
      .then((r) => live && setView(r))
      .catch((e) => live && setErr(toApiError(e).message))
    return () => {
      live = false
    }
  }, [threadId])
  useEffect(() => {
    // Phải dùng ngoặc: scrollIntoView trả Promise, React sẽ coi nó là hàm dọn dẹp
    bottom.current?.scrollIntoView({ block: 'end' })
  }, [view])

  // Gửi câu hỏi cho gia sư
  const send = async (q: string) => {
    if (!q.trim() || busy) return
    // Ngoại tuyến: giữ câu hỏi trong ô, nút Hỏi đã khóa và ghi "Cần mạng"
    if (net.disabled) return setText(q)
    setBusy(true)
    setErr(null)
    try {
      const r = await api('istqb:tutorAsk', {
        text: q.trim(),
        ...(view ? { thread: view.thread } : {}),
        ...(lo ? { lo } : {}),
        ...(attemptId && index !== undefined ? { attemptId, index } : {}),
      })
      setView(r)
      setText('')
      const next = new URLSearchParams(params)
      next.set('thread', r.thread)
      setParams(next, { replace: true })
      void threads.reload()
    } catch (e) {
      setErr(toApiError(e).message)
    } finally {
      setBusy(false)
    }
  }
  // Bắt đầu hội thoại mới
  const newThread = () => {
    setView(null)
    setText('')
    navigate('/istqb/tutor')
  }
  const context =
    attemptId && index !== undefined ? `câu ${index + 1} của bài thi bạn vừa xem lại` : lo ? `LO ${lo}` : null

  return (
    <div data-testid="page-istqb-tutor">
      <PageHeader
        icon={<MessageCircleQuestion />}
        title={NAMES.istqb.tutor.vi}
        subtitle="Hỏi về khái niệm, mục tiêu học (LO) hoặc một câu đã làm. Câu trả lời dựa trên syllabus CTFL v4.0.1, bài học tiếng Việt và ISTQB Glossary, có ghi nguồn."
        actions={
          <Button variant="ghost" icon={<Plus className="size-4" />} onClick={newThread}>
            Cuộc trò chuyện mới
          </Button>
        }
      />
      <div className="grid gap-6 lg:grid-cols-[1fr_15rem]">
        <div className="min-w-0 space-y-4">
          <OfflineNote>
            Gia sư cần mạng để trả lời. Câu hỏi bạn gõ vẫn giữ trong ô, các cuộc trò chuyện trước vẫn xem được.
          </OfflineNote>
          {context && (
            <p
              className="flex items-center gap-2 rounded-card border border-accent/40 bg-accent/10 px-3 py-2 text-body text-muted"
              data-testid="istqb-tutor-context"
            >
              <Target className="size-4 shrink-0 text-accent" />
              <span>
                Đang hỏi về <b className="text-text">{context}</b>: gia sư dùng nội dung đó làm căn cứ.
              </span>
            </p>
          )}
          {!view && (
            <div className="space-y-3">
              <p className="text-body text-muted">Bắt đầu bằng một câu hỏi gợi ý, hoặc tự gõ câu hỏi ở ô dưới.</p>
              <div className="grid gap-2 sm:grid-cols-2">
                {(lo ? [`Giải thích ${lo} và cho ví dụ`, `Đề thi hay hỏi mẹo gì ở ${lo}?`] : SUGGESTIONS).map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => void send(s)}
                    disabled={busy}
                    className="flex items-start gap-2.5 rounded-card border border-line bg-surface p-3 text-left text-body transition-colors hover:border-accent/60 hover:bg-surface-2"
                  >
                    <Lightbulb className="mt-0.5 size-4 shrink-0 text-accent" />
                    {s}
                  </button>
                ))}
              </div>
            </div>
          )}
          {view?.messages.map((m) =>
            m.role === 'user' ? (
              <div key={m.id} className="flex justify-end">
                <p className="max-w-[80%] rounded-card bg-accent px-4 py-2 text-body-lg whitespace-pre-wrap text-accent-ink">
                  {m.text}
                </p>
              </div>
            ) : (
              <TutorAnswer key={m.id} m={m} />
            ),
          )}
          <div ref={bottom} />
          {err && <ErrorState compact error={err} />}
          <form
            className="sticky bottom-0 -mx-1 flex items-end gap-2 rounded-card border border-line bg-layer p-2"
            onSubmit={(e) => {
              e.preventDefault()
              void send(text)
            }}
          >
            <Textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault()
                  void send(text)
                }
              }}
              rows={2}
              maxLength={1000}
              placeholder="Nhập câu hỏi (Enter để gửi, Shift+Enter xuống dòng)…"
              aria-label="Câu hỏi cho gia sư"
              className="flex-1"
              data-testid="istqb-tutor-input"
            />
            <Button
              type="submit"
              variant="primary"
              icon={<Send className="size-4" />}
              loading={busy}
              disabled={!text.trim() || net.disabled}
              title={net.title}
              data-testid="istqb-tutor-send"
            >
              <NetLabel online={net.online}>Hỏi</NetLabel>
            </Button>
          </form>
        </div>
        <aside className="space-y-2">
          <p className="flex items-center gap-1.5 text-body font-semibold text-muted">
            <History className="size-4" /> Cuộc trò chuyện trước
          </p>
          {threads.data?.length === 0 && <EmptyState title="Chưa có" body="Câu hỏi của bạn sẽ được lưu ở đây." />}
          {threads.data?.map((t) => (
            <button
              key={t.thread}
              type="button"
              onClick={() => navigate(`/istqb/tutor?thread=${t.thread}`)}
              className={cx(
                'block w-full rounded-control border px-3 py-2 text-left text-body hover:border-accent',
                view?.thread === t.thread ? 'border-accent' : 'border-line',
              )}
            >
              <span className="line-clamp-2">{t.title}</span>
              <span className="mt-1 flex justify-between text-caption text-faint">
                <span>{t.messages} tin</span>
                <span>{dateVi(t.updatedAt)}</span>
              </span>
            </button>
          ))}
          <p className="mt-2 px-1 text-caption text-faint">Gia sư không thay thế syllabus chính thức.</p>
        </aside>
      </div>
    </div>
  )
}

// ISTQB tutor: ask about a concept, a Learning Objective or a reviewed exam question. Answers are grounded in the
// CTFL v4.0.1 syllabus extract, the Vietnamese lessons and the ISTQB Glossary; the sources are shown under each
// answer. Opened from a lesson (?lo=) or a reviewed question (?attempt=&index=) the tutor keeps that context.
import { BookA, GraduationCap, MessageCircleQuestion, Plus, Send } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Badge, Button, Card, cx, EmptyState, PageHeader, Textarea } from '@/components/ui'
import { api, toApiError, useApi } from '@/lib/api'
import { Markdown } from '../../../code/renderer/components/Markdown'
import type { TutorMessage, TutorThreadView } from '../../shared/tutor'
import { dateVi } from '../components/common'

const SUGGESTIONS = [
  'Phân biệt error, defect và failure, cho ví dụ',
  'Boundary value analysis 2 giá trị và 3 giá trị khác nhau thế nào?',
  'Khi nào dùng decision table testing thay cho state transition testing?',
  'Test level và test type khác nhau ra sao?',
  'Giải thích 7 nguyên tắc kiểm thử, nguyên tắc nào hay bị hỏi mẹo?',
]

function TutorAnswer({ m }: { m: TutorMessage }) {
  const navigate = useNavigate()
  return (
    <Card className="space-y-3" data-testid="istqb-tutor-answer">
      <Markdown text={m.text} className="space-y-2 text-[15px] leading-relaxed" />
      {m.followUp && (
        <p className="rounded-lg bg-accent/10 p-3 text-sm" data-testid="istqb-tutor-followup">
          <b>Tự kiểm tra:</b> {m.followUp.replace(/^Tự kiểm tra:\s*/i, '')}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-1.5 border-t border-line pt-2 text-xs">
        {m.refs.map((lo) => (
          <button
            key={lo}
            type="button"
            onClick={() => navigate(`/istqb/learn/${lo}`)}
            className="inline-flex items-center gap-1 rounded-md border border-line px-2 py-0.5 hover:border-accent"
            title="Mở bài học của LO này"
          >
            <GraduationCap className="size-3" /> {lo}
          </button>
        ))}
        {m.terms.map((t) => (
          <span key={t} className="inline-flex items-center gap-1 rounded-md border border-line px-2 py-0.5" lang="en">
            <BookA className="size-3" /> {t}
          </span>
        ))}
        <span className="ml-auto text-faint">
          {m.source === 'ai'
            ? `AI (${m.provider}/${m.model}) dựa trên syllabus, bài học và Glossary`
            : 'Trả lời từ tài liệu có sẵn (chưa dùng AI – thêm khóa AI trong Cài đặt để hỏi tự do hơn)'}
        </span>
      </div>
    </Card>
  )
}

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
    // braces matter: newer Chromium returns a Promise from scrollIntoView, which React would call as a cleanup
    bottom.current?.scrollIntoView({ block: 'end' })
  }, [view])

  const send = async (q: string) => {
    if (!q.trim() || busy) return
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
  const newThread = () => {
    setView(null)
    setText('')
    navigate('/istqb/tutor')
  }
  const context =
    attemptId && index !== undefined ? `câu ${index + 1} của bài thi bạn vừa xem lại` : lo ? `LO ${lo}` : null

  return (
    <div className="mx-auto max-w-5xl" data-testid="page-istqb-tutor">
      <PageHeader
        icon={<MessageCircleQuestion />}
        title="Gia sư ISTQB"
        subtitle="Hỏi về khái niệm, Learning Objective hoặc một câu đã làm. Câu trả lời dựa trên syllabus CTFL v4.0.1, bài học tiếng Việt và ISTQB Glossary, có ghi nguồn."
        actions={
          <Button variant="ghost" icon={<Plus className="size-4" />} onClick={newThread}>
            Cuộc trò chuyện mới
          </Button>
        }
      />
      <div className="grid gap-6 lg:grid-cols-[1fr_15rem]">
        <div className="min-w-0 space-y-4">
          {context && (
            <p className="rounded-lg border border-line px-3 py-2 text-sm text-muted" data-testid="istqb-tutor-context">
              Đang hỏi về <b className="text-ink">{context}</b>: gia sư dùng nội dung đó làm căn cứ.
            </p>
          )}
          {!view && (
            <Card className="space-y-2">
              <p className="text-sm text-muted">Gợi ý câu hỏi:</p>
              <div className="flex flex-wrap gap-2">
                {(lo ? [`Giải thích ${lo} và cho ví dụ`, `Đề thi hay hỏi mẹo gì ở ${lo}?`] : SUGGESTIONS).map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => void send(s)}
                    disabled={busy}
                    className="rounded-full border border-line px-3 py-1 text-left text-sm hover:border-accent"
                  >
                    {s}
                  </button>
                ))}
              </div>
            </Card>
          )}
          {view?.messages.map((m) =>
            m.role === 'user' ? (
              <div key={m.id} className="flex justify-end">
                <p className="max-w-[80%] rounded-2xl bg-accent px-4 py-2 text-[15px] whitespace-pre-wrap text-accent-ink">
                  {m.text}
                </p>
              </div>
            ) : (
              <TutorAnswer key={m.id} m={m} />
            ),
          )}
          <div ref={bottom} />
          {err && <p className="text-sm text-danger">{err}</p>}
          <form
            className="flex items-end gap-2"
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
              disabled={!text.trim()}
              data-testid="istqb-tutor-send"
            >
              Hỏi
            </Button>
          </form>
        </div>
        <aside className="space-y-2">
          <p className="text-sm font-semibold text-muted">Cuộc trò chuyện trước</p>
          {threads.data?.length === 0 && <EmptyState title="Chưa có" body="Câu hỏi của bạn sẽ được lưu ở đây." />}
          {threads.data?.map((t) => (
            <button
              key={t.thread}
              type="button"
              onClick={() => navigate(`/istqb/tutor?thread=${t.thread}`)}
              className={cx(
                'block w-full rounded-lg border px-3 py-2 text-left text-sm hover:border-accent',
                view?.thread === t.thread ? 'border-accent' : 'border-line',
              )}
            >
              <span className="line-clamp-2">{t.title}</span>
              <span className="mt-1 flex justify-between text-xs text-faint">
                <span>{t.messages} tin</span>
                <span>{dateVi(t.updatedAt)}</span>
              </span>
            </button>
          ))}
          <Badge className="mt-2">Gia sư không thay thế syllabus chính thức</Badge>
        </aside>
      </div>
    </div>
  )
}

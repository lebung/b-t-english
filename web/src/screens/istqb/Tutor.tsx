// Gia sư ISTQB trên điện thoại (như desktop TutorPage): hỏi về khái niệm, LO hoặc câu đã làm; hội thoại dùng chung với máy tính
import { History, Lightbulb, Loader2, Plus, Send, Target } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { usePageTitle } from '../../components/Page'
import { NAMES } from '@shared/names'
import { ActionBar, Button, Card, cx, NeedsNetworkNotice, NotFoundState, Notice, Sheet } from '../../components/ui'
import { aiErrorText } from '../../lib/ai'
import { latestQuestions } from '../../lib/istqb-practice/bank'
import { applyWrites } from '../../lib/istqb-practice/local'
import {
  askTutor,
  loSuggestions,
  SUGGESTIONS,
  threadList,
  threadMessages,
  type ReviewedQuestion,
} from '../../lib/istqb-practice/tutor'
import {
  ask,
  ChatMessages,
  fmtDate,
  LearnerBubble,
  newRowKey,
  now,
  useIstqb,
  usePracticeData,
  useRunning,
  uuid,
} from './parts'
import { useApp } from '../../store'

export default function IstqbTutor() {
  usePageTitle(NAMES.istqb.tutor.vi, { back: '/istqb' })
  const navigate = useNavigate()
  const lang = useApp((s) => s.lang)
  const [params, setParams] = useSearchParams()
  const lo = params.get('lo') ?? undefined
  const attemptId = params.get('attempt') ?? undefined
  const indexRaw = params.get('index')
  const index = indexRaw !== null && /^\d+$/.test(indexRaw) ? Number(indexRaw) : undefined
  const threadId = params.get('thread') ?? null
  const { attempts } = useIstqb()
  const { messages, versions } = usePracticeData()
  const running = useRunning()
  const [text, setText] = useState('')
  const [pending, setPending] = useState<string | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [fallback, setFallback] = useState<string | null>(null)
  const [historyOpen, setHistoryOpen] = useState(false)
  const bottom = useRef<HTMLDivElement>(null)

  const threads = useMemo(() => threadList(messages), [messages])
  const view = useMemo(() => (threadId ? threadMessages(messages, threadId) : []), [messages, threadId])

  // Câu đang xem lại trong bài đã nộp (đáp án chỉ có sau khi nộp, ẩn khi đang có bài dở)
  const reviewed = useMemo((): { q: ReviewedQuestion | null; error: string | null } => {
    if (!attemptId || index === undefined) return { q: null, error: null }
    const a = attempts.find((x) => x.id === attemptId)
    const it = a?.items[index]
    if (!a || !it) return { q: null, error: 'Không tìm thấy câu này (có thể bài chưa đồng bộ xong).' }
    if (a.status !== 'submitted') return { q: null, error: 'Nộp bài trước khi hỏi gia sư về câu này.' }
    if (running)
      return {
        q: null,
        error: 'Đang có bài thi chưa nộp – đáp án các bài cũ tạm ẩn. Nộp hoặc hủy bài đó rồi hỏi về câu này.',
      }
    if ((it as { hidden?: boolean }).hidden)
      return { q: null, error: 'Nội dung câu này chỉ lưu trên máy đã nhập nó, nên chưa hỏi được ở đây.' }
    const q = latestQuestions(versions).find((x) => x.id === it.qid)
    return {
      q: {
        kind: 'attempt',
        lo: it.lo,
        stem: it.stem,
        options: it.options,
        correct: it.correct,
        given: it.given,
        syllabusRef: it.syllabusRef ?? q?.syllabusRef ?? it.lo.slice(3),
        explanation: it.explanation !== undefined ? it.explanation : (q?.explanation ?? null),
        keyBy: null,
      },
      error: null,
    }
  }, [attemptId, index, attempts, running, versions])

  useEffect(() => {
    bottom.current?.scrollIntoView({ block: 'end' })
  }, [view.length, pending])

  const send = async (raw: string) => {
    const q = raw.trim()
    if (!q || pending) return
    setPending(q)
    setErr(null)
    setFallback(null)
    try {
      const r = await askTutor(
        ask,
        {
          text: q.slice(0, 1000),
          thread: threadId,
          lo,
          reviewed: reviewed.q,
          context: reviewed.q && attemptId ? { attemptId, index } : undefined,
          messages,
        },
        now,
        newRowKey,
        uuid,
      )
      applyWrites(r)
      if (r.aiError) setFallback(aiErrorText(r.aiError))
      setText('')
      const next = new URLSearchParams(params)
      next.set('thread', r.thread)
      setParams(next, { replace: true })
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Không gửi được câu hỏi.')
    } finally {
      setPending(null)
    }
  }

  const newThread = () => {
    setText('')
    setErr(null)
    setFallback(null)
    navigate('/istqb/tutor')
  }

  const context =
    attemptId && index !== undefined ? `câu ${index + 1} của bài thi bạn vừa xem lại` : lo ? `LO ${lo}` : null

  return (
    <div className="flex min-h-full flex-col" data-testid="istqb-tutor">
      <div className="mb-3 flex items-center gap-2">
        <Button
          size="sm"
          variant="secondary"
          icon={<History className="size-4" />}
          onClick={() => setHistoryOpen(true)}
          className="min-h-11"
        >
          Cuộc trò chuyện trước{threads.length ? ` (${threads.length})` : ''}
        </Button>
        <span className="flex-1" />
        <Button size="sm" variant="ghost" icon={<Plus className="size-4" />} onClick={newThread} className="min-h-11">
          Mới
        </Button>
      </div>

      <div className="flex-1 space-y-3">
        {context && (
          <p
            className="flex items-start gap-2 rounded-card border border-accent/40 bg-accent/10 px-3 py-2 text-body text-muted"
            data-testid="istqb-tutor-context"
          >
            <Target className="mt-0.5 size-4 shrink-0 text-accent" />
            <span>
              Đang hỏi về <b className="text-text">{context}</b>: gia sư dùng nội dung đó làm căn cứ.
            </span>
          </p>
        )}
        {reviewed.error && <Notice tone="warning">{reviewed.error}</Notice>}
        <NeedsNetworkNotice>
          Đang ngoại tuyến · Gia sư AI cần mạng. Câu trả lời sẽ được ghép từ syllabus và bài học có sẵn trên máy.
        </NeedsNetworkNotice>

        {!threadId && !pending && (
          <div className="space-y-2">
            <p className="text-body text-muted">
              Hỏi về khái niệm, mục tiêu học (LO) hoặc một câu đã làm. Câu trả lời dựa trên syllabus CTFL v4.0.1, bài
              học tiếng Việt và ISTQB Glossary, có ghi nguồn. Chạm một câu gợi ý hoặc tự gõ câu hỏi ở ô dưới.
            </p>
            {(lo ? loSuggestions(lo) : SUGGESTIONS).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => void send(s)}
                className="flex min-h-12 w-full items-start gap-2.5 rounded-card border border-line bg-surface p-3 text-left text-body active:bg-surface-2"
              >
                <Lightbulb className="mt-0.5 size-4 shrink-0 text-accent" />
                {s}
              </button>
            ))}
          </div>
        )}

        {threadId && view.length === 0 && !pending && (
          <NotFoundState
            title="Không tìm thấy cuộc trò chuyện"
            message="Có thể cuộc trò chuyện chưa đồng bộ về máy này."
            backTo="/istqb/tutor"
            backLabel="Về Gia sư"
          />
        )}
        <ChatMessages messages={view} />
        {pending && (
          <>
            <LearnerBubble text={pending} />
            <Card className="flex items-center gap-2 text-body text-muted">
              <Loader2 className="size-4 animate-spin" /> Gia sư đang trả lời…
            </Card>
          </>
        )}
        {fallback && (
          <Notice tone="warning">
            AI chưa trả lời được ({fallback}) – câu trả lời trên được ghép từ tài liệu có sẵn.
          </Notice>
        )}
        {err && <Notice tone="danger">{err}</Notice>}
        <p className="px-1 text-caption text-faint">Gia sư không thay thế syllabus chính thức.</p>
        <div ref={bottom} />
      </div>

      <ActionBar className="block">
        <form
          className="flex items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            void send(text)
          }}
        >
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={2}
            maxLength={1000}
            placeholder="Nhập câu hỏi…"
            aria-label="Câu hỏi cho gia sư"
            className="min-h-11 flex-1 resize-none rounded-control border border-line bg-surface-2 px-3 py-2 text-body-lg text-text outline-none placeholder:text-faint focus:border-b-2 focus:border-b-accent"
            data-testid="istqb-tutor-input"
          />
          <Button
            type="submit"
            variant="primary"
            aria-label="Gửi câu hỏi"
            className="h-11 w-12 px-0"
            loading={!!pending}
            disabled={!text.trim()}
            data-testid="istqb-tutor-send"
          >
            {!pending && <Send className="size-5" />}
          </Button>
        </form>
      </ActionBar>

      <Sheet open={historyOpen} onClose={() => setHistoryOpen(false)} title="Cuộc trò chuyện trước">
        {threads.length === 0 ? (
          <p className="py-4 text-body text-muted">
            Chưa có. Câu hỏi của bạn được lưu ở đây và đồng bộ sang mọi thiết bị.
          </p>
        ) : (
          <div className="space-y-2">
            {threads.map((t) => (
              <button
                key={t.thread}
                type="button"
                onClick={() => {
                  setHistoryOpen(false)
                  setFallback(null)
                  navigate(`/istqb/tutor?thread=${t.thread}`)
                }}
                className={cx(
                  'block min-h-12 w-full rounded-card border px-3 py-2 text-left text-body active:bg-surface-2',
                  threadId === t.thread ? 'border-accent' : 'border-line',
                )}
              >
                <span className="line-clamp-2">{t.title}</span>
                <span className="mt-1 flex justify-between text-caption text-faint">
                  <span>{t.messages} tin</span>
                  <span>{fmtDate(t.updatedAt, lang)}</span>
                </span>
              </button>
            ))}
          </div>
        )}
      </Sheet>
    </div>
  )
}

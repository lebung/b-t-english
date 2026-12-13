// Nhập vai với AI: nhân vật nói (giọng máy), học viên trả lời bằng giọng nói hoặc gõ; cuối buổi là màn hoàn thành
// chung (PLAN UX 4.8) kèm số đo, nhận xét và lại cuộc hội thoại để xem lại.
import { Bot, Flag, Lightbulb, Send, User, Volume2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Button, Card, Notice, Spinner, cx } from '../../../components/ui'
import { askAi, aiErrorText } from '../../../lib/ai'
import { formatClock, processRecording, sumAnalyses, type RecordingAnalysis } from '../../../lib/en-produce/audio'
import {
  RoleplayOutSchema,
  type PromptItem,
  type RoleplayOut,
  type SessionView,
} from '../../../lib/en-produce/speaking'
import { speak, stopSpeaking, useStopSpeechOnLeave, type Recording } from '../../../lib/media'
import { client } from '../../../store'
import { commitSession } from './actions'
import { MicNotice, RecordAction, useRecordControl } from '../../../components/Record'
import { AiNote, BottomBar, FeedbackPanel, MetricsPanel, SessionSummary } from './parts'
import { scrollBehavior } from '../../../lib/motion'

interface Msg {
  role: 'user' | 'assistant'
  content: string
  correction?: RoleplayOut['correction']
}

export default function Roleplay({ prompt }: { prompt: PromptItem }) {
  useStopSpeechOnLeave()
  const opening = prompt.openingLine ?? 'Hello! How can I help you today?'
  const [started, setStarted] = useState(false)
  const [messages, setMessages] = useState<Msg[]>([{ role: 'assistant', content: opening }])
  const [draft, setDraft] = useState('')
  const [hint, setHint] = useState('')
  const [thinking, setThinking] = useState(false)
  const [transcribing, setTranscribing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [analyses, setAnalyses] = useState<RecordingAnalysis[]>([])
  const [ended, setEnded] = useState(false)
  const [session, setSession] = useState<SessionView | null>(null)
  const [xp, setXp] = useState(0)
  const [elapsed, setElapsed] = useState(0)
  const endRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: scrollBehavior(), block: 'nearest' })
  }, [messages, thinking])

  // Đồng hồ buổi hội thoại
  useEffect(() => {
    if (!started || ended) return
    const t = window.setInterval(() => setElapsed((e) => e + 1), 1000)
    return () => window.clearInterval(t)
  }, [started, ended])

  const start = () => {
    setStarted(true)
    speak(opening)
  }

  // Gửi câu trả lời và nhận lượt kế của AI
  const send = async (text: string) => {
    const userText = text.trim()
    if (!userText || thinking) return
    setDraft('')
    setError(null)
    const history = messages.slice(1).map((m) => ({ role: m.role, content: m.content }))
    setMessages((m) => [...m, { role: 'user', content: userText }])
    setThinking(true)
    try {
      const reply = await askAi(
        client,
        'speaking.roleplay',
        {
          title: prompt.title,
          aiRole: prompt.aiRole ?? 'a friendly local person',
          openingLine: opening,
          goalVi: prompt.instructionsVi,
          level: prompt.cefr,
          history,
          userText,
        },
        RoleplayOutSchema,
      )
      setMessages((m) => {
        const copy = [...m]
        const last = copy[copy.length - 1]
        if (last && last.role === 'user') copy[copy.length - 1] = { ...last, correction: reply.correction }
        return [...copy, { role: 'assistant', content: reply.reply }]
      })
      setHint(reply.hintVi)
      speak(reply.reply)
      if (reply.done) setEnded(true)
    } catch (e) {
      setError(aiErrorText(e))
      setMessages((m) => m.slice(0, -1))
      setDraft(userText)
    } finally {
      setThinking(false)
    }
  }

  // Nhận bản ghi, chuyển thành chữ rồi gửi như một lượt; lỗi thì để chữ vào ô gõ cho sửa
  const onRecorded = async (rec: Recording) => {
    setTranscribing(true)
    setError(null)
    const p = await processRecording(client, rec)
    setAnalyses((a) => [...a, p.analysis])
    setTranscribing(false)
    if (p.error) setError(`${p.error} Bạn có thể gõ câu trả lời thay thế.`)
    if (p.text) await send(p.text)
  }

  // Kết thúc, lưu phiên rồi xin nhận xét
  const finish = () => {
    setEnded(true)
    stopSpeaking()
    const learnerTurns = messages.filter((m) => m.role === 'user').map((m) => m.content)
    const res = commitSession({
      mode: prompt.kind === 'real-world' ? 'real-world' : 'roleplay',
      promptId: prompt.id,
      prompt: `${prompt.title}. AI role: ${prompt.aiRole ?? ''}`.slice(0, 4000),
      transcript: learnerTurns.join('\n') || null,
      analysis: analyses.length
        ? sumAnalyses(analyses)
        : { durationSec: Math.min(3600, elapsed), speakingSec: 0, pauseCount: 0, longestPauseSec: 0 },
      title: prompt.title,
    })
    setSession(res.session)
    setXp(res.xp)
  }

  const userTurns = messages.filter((m) => m.role === 'user').length
  const rec = useRecordControl({ maxSeconds: 60, busy: transcribing, onRecorded: (r) => void onRecorded(r) })

  const restart = () => {
    stopSpeaking()
    setStarted(false)
    setMessages([{ role: 'assistant', content: opening }])
    setDraft('')
    setHint('')
    setError(null)
    setAnalyses([])
    setEnded(false)
    setSession(null)
    setXp(0)
    setElapsed(0)
  }

  const chat = (
    <Card padding="none">
      <div className="flex items-center justify-between border-b border-line px-4 py-2.5 text-body">
        <span className="flex min-w-0 items-center gap-2 text-muted">
          <Bot className="size-4 shrink-0 text-accent" />
          <span className="truncate">{prompt.aiRole ?? 'Người đối thoại'}</span>
        </span>
        <span className="shrink-0 font-mono text-muted tabular-nums">
          {formatClock(elapsed)} / {formatClock(prompt.durationSec)}
        </span>
      </div>
      <div className="space-y-3 p-4">
        {!started ? (
          <div className="flex flex-col items-center gap-3 py-6 text-center">
            <p className="text-body text-muted">{prompt.instructionsVi}</p>
            <Button variant="primary" size="lg" onClick={start}>
              Bắt đầu hội thoại
            </Button>
            <p className="text-caption text-faint">Mỗi lượt trả lời của nhân vật dùng một lượt AI.</p>
          </div>
        ) : (
          messages.map((m, i) => (
            <div key={i} className={cx('flex gap-2', m.role === 'user' && 'flex-row-reverse')}>
              <div
                className={cx(
                  'mt-1 flex size-7 shrink-0 items-center justify-center rounded-full',
                  m.role === 'user' ? 'bg-accent/20 text-accent' : 'bg-surface-3 text-muted',
                )}
              >
                {m.role === 'user' ? <User className="size-4" /> : <Bot className="size-4" />}
              </div>
              <div className="max-w-[85%] space-y-1.5">
                <div
                  className={cx(
                    'rounded-card px-3 py-2 leading-relaxed',
                    m.role === 'user' ? 'bg-accent/15' : 'bg-surface-2',
                  )}
                >
                  {m.content}
                  {m.role === 'assistant' && (
                    <button
                      onClick={() => speak(m.content)}
                      className="-my-3 ml-1 inline-flex size-11 items-center justify-center align-middle text-faint"
                      aria-label="Nghe lại"
                    >
                      <Volume2 className="size-4" />
                    </button>
                  )}
                </div>
                {m.correction && (
                  <div className="rounded-card border border-warning/30 bg-warning/10 px-3 py-2 text-body">
                    <span className="text-danger line-through">{m.correction.original}</span> →{' '}
                    <span className="font-medium text-success">{m.correction.better}</span>
                    <p className="text-caption text-muted">{m.correction.explanationVi}</p>
                  </div>
                )}
              </div>
            </div>
          ))
        )}
        {thinking && (
          <div className="flex items-center gap-2 text-body text-muted">
            <Spinner /> Đang trả lời…
          </div>
        )}
        {transcribing && (
          <div className="flex items-center gap-2 text-body text-muted">
            <Spinner /> Đang chuyển giọng nói thành chữ…
          </div>
        )}
        <div ref={endRef} />
      </div>
    </Card>
  )

  if (session)
    return (
      <SessionSummary
        prompt={prompt}
        unit="turn"
        items={messages.filter((m) => m.role === 'user').map((m) => ({ label: m.content, score: null }))}
        xp={xp}
        onRetry={restart}
      >
        <MetricsPanel measured={session.measured} transcript={null} />
        <FeedbackPanel session={session} prompt={prompt} />
        {chat}
        <AiNote />
      </SessionSummary>
    )

  return (
    <div className="space-y-3">
      {chat}
      <MicNotice state={rec.blocked} />
      {error && <Notice tone="warning">{error}</Notice>}
      <AiNote />

      {started && (
        <BottomBar>
          <div className="w-full space-y-2">
            {hint && !ended && (
              <p className="flex items-start gap-2 text-body text-muted">
                <Lightbulb className="mt-0.5 size-4 shrink-0 text-warning" />
                {hint}
              </p>
            )}
            {!ended && (
              <form
                className="flex items-center gap-2"
                onSubmit={(e) => {
                  e.preventDefault()
                  void send(draft)
                }}
              >
                <RecordAction
                  compact
                  phase={rec.phase}
                  elapsedSec={rec.elapsedSec}
                  blocked={rec.blocked}
                  disabled={thinking}
                  idleLabel="Trả lời bằng giọng nói"
                  onClick={rec.toggle}
                />
                <input
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder="…hoặc gõ câu trả lời"
                  disabled={thinking}
                  maxLength={1000}
                  aria-label="Câu trả lời"
                  className="h-11 min-w-0 flex-1 rounded-control border border-line bg-surface-2 px-3 text-body-lg text-text outline-none placeholder:text-faint"
                />
                <Button
                  type="submit"
                  variant="secondary"
                  className="w-11 px-0"
                  aria-label="Gửi"
                  icon={<Send className="size-4" />}
                  disabled={!draft.trim() || thinking}
                />
              </form>
            )}
            <div className="flex items-center justify-between gap-2">
              <span className="text-caption text-muted">Đã nói {userTurns} lượt</span>
              <Button
                variant={ended ? 'primary' : 'secondary'}
                icon={<Flag className="size-4" />}
                disabled={userTurns === 0}
                onClick={finish}
              >
                Kết thúc & nhận xét
              </Button>
            </div>
          </div>
        </BottomBar>
      )}
    </div>
  )
}

// Kịch bản Cadence: nghe câu của coach, trả lời bằng giọng nói hoặc gõ, so với câu mẫu (như desktop ScenarioPractice).
// PLAN UX 4.8: nút ghi âm trong thanh đáy cạnh nút chuyển lượt; "Xem kết quả" tự lưu buổi luyện (không còn nút
// "Lưu buổi luyện" – rời trang không mất) rồi hiện màn hoàn thành chung.
import { ArrowRight, Eye, Lightbulb, Volume2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { compareWords } from '@core/text'
import { topicLabel } from '@shared/library'
import { MicNotice, RecordAction, RecordStatus, TakePlayback, useRecordControl } from '../../../components/Record'
import { Button, Card, Chip, Notice, ProgressBar } from '../../../components/ui'
import { processRecording, sumAnalyses, type RecordingAnalysis } from '../../../lib/en-produce/audio'
import type { ScenarioInfo } from '../../../lib/en-produce/speaking-core'
import type { PromptItem, SessionView } from '../../../lib/en-produce/speaking'
import { speak, stopSpeaking, type Recording } from '../../../lib/media'
import { client } from '../../../store'
import { commitSession } from './actions'
import { AiNote, BottomBar, FeedbackPanel, MetricsPanel, Ring, SessionSummary } from './parts'

interface TurnResult {
  answer: string
  score: number
  missing: string[]
  url: string | null
}

export default function Scenario({ prompt, scenario }: { prompt: PromptItem; scenario: ScenarioInfo }) {
  const [idx, setIdx] = useState(0)
  const [results, setResults] = useState<Record<number, TurnResult>>({})
  const [draft, setDraft] = useState('')
  const [showModel, setShowModel] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [analyses, setAnalyses] = useState<RecordingAnalysis[]>([])
  const [pendingUrl, setPendingUrl] = useState<string | null>(null)
  const [session, setSession] = useState<SessionView | null>(null)
  const [xp, setXp] = useState(0)
  const turn = scenario.turns[idx]
  const res = results[idx]

  // Mỗi lượt mới: coach nói câu của mình
  useEffect(() => {
    if (turn) speak(turn.coachMessage)
    return () => stopSpeaking()
  }, [turn])

  const score = (answer: string, url: string | null) => {
    if (!turn) return
    const cmp = compareWords(turn.expectedResponse, answer)
    setResults((r) => ({ ...r, [idx]: { answer, score: cmp.accuracy, missing: cmp.missing, url } }))
    setShowModel(true)
  }

  // Nhận bản ghi: đo và chuyển thành chữ; lỗi thì nhắc gõ lại
  const onRecorded = async (rec: Recording) => {
    if (!turn) return
    setPendingUrl(rec.url)
    setBusy(true)
    setError(null)
    const p = await processRecording(client, rec, turn.expectedResponse)
    setAnalyses((a) => [...a, p.analysis])
    setBusy(false)
    if (p.error) setError(`${p.error} Hãy gõ lại điều bạn đã nói để chấm.`)
    if (p.text) score(p.text, rec.url)
  }

  const next = () => {
    setIdx((i) => i + 1)
    setDraft('')
    setShowModel(false)
    setPendingUrl(null)
    setError(null)
  }

  const done = Object.keys(results).length
  const finished = idx >= scenario.turns.length

  // Lưu buổi luyện kịch bản (tự chạy một lần khi tới màn kết quả)
  const saved = useRef(false)
  const finish = () => {
    const answered = scenario.turns.map((_, i) => results[i]).filter((r): r is TurnResult => !!r)
    const r = commitSession({
      mode: 'scenario',
      promptId: prompt.id,
      prompt: scenario.scenario,
      target: scenario.turns
        .filter((_, i) => results[i])
        .map((t) => t.expectedResponse)
        .join(' '),
      transcript: answered.map((a) => a.answer).join(' ') || null,
      analysis: analyses.length
        ? sumAnalyses(analyses)
        : { durationSec: 0, speakingSec: 0, pauseCount: 0, longestPauseSec: 0 },
      title: prompt.title,
    })
    setSession(r.session)
    setXp(r.xp)
  }
  const finishRef = useRef(finish)
  finishRef.current = finish
  useEffect(() => {
    if (finished && done > 0 && !saved.current) {
      saved.current = true
      finishRef.current()
    }
  }, [finished, done])

  const rec = useRecordControl({ maxSeconds: 45, busy, onRecorded: (r) => void onRecorded(r) })

  const restart = () => {
    saved.current = false
    setIdx(0)
    setResults({})
    setAnalyses([])
    setSession(null)
    setXp(0)
    setDraft('')
    setShowModel(false)
    setPendingUrl(null)
    setError(null)
  }

  if (finished)
    return (
      <SessionSummary
        prompt={prompt}
        unit="turn"
        items={scenario.turns.map((t, i) => ({ label: t.expectedResponse, score: results[i]?.score }))}
        xp={xp}
        onRetry={restart}
      >
        {session && (
          <div className="space-y-3">
            <MetricsPanel measured={session.measured} transcript={null} />
            <FeedbackPanel session={session} prompt={prompt} />
          </div>
        )}
        <AiNote />
      </SessionSummary>
    )

  return (
    <div className="space-y-3">
      <Card>
        <p className="text-body leading-relaxed">{scenario.scenario}</p>
        <div className="mt-2 flex flex-wrap items-center gap-1">
          <Chip>{topicLabel(scenario.topic)}</Chip>
          {scenario.focus.map((f) => (
            <Chip key={f}>{f}</Chip>
          ))}
        </div>
        <div className="mt-3 flex items-center gap-3">
          <ProgressBar value={Math.min(idx, scenario.turns.length) / scenario.turns.length} className="flex-1" />
          <span className="text-body text-muted tabular-nums">
            {Math.min(idx + 1, scenario.turns.length)}/{scenario.turns.length}
          </span>
        </div>
        <p className="mt-1 text-caption text-faint">Đạt từ {scenario.passScore}%</p>
      </Card>

      {turn && !finished && (
        <Card className="space-y-3">
          <div className="flex items-start gap-2">
            <button
              onClick={() => speak(turn.coachMessage)}
              className="flex size-11 shrink-0 items-center justify-center rounded-full bg-accent/15 text-accent"
              aria-label="Nghe câu của coach"
            >
              <Volume2 className="size-4" />
            </button>
            <div className="rounded-card bg-surface-2 px-3 py-2 text-body-lg leading-relaxed">{turn.coachMessage}</div>
          </div>
          <div className="rounded-card border border-line p-3 text-body">
            <div className="font-semibold">{turn.userPrompt}</div>
            <p className="mt-1 flex items-start gap-1.5 text-muted">
              <Lightbulb className="mt-0.5 size-4 shrink-0 text-warning" />
              {turn.coachingCue}
            </p>
          </div>

          <RecordStatus
            phase={rec.phase}
            elapsedSec={rec.elapsedSec}
            maxSeconds={45}
            action={res ? 'Ghi lại' : undefined}
          />
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault()
              if (draft.trim()) score(draft.trim(), pendingUrl)
            }}
          >
            <input
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="…hoặc gõ điều bạn đã nói"
              maxLength={1000}
              aria-label="Câu trả lời"
              className="h-11 min-w-0 flex-1 rounded-control border border-line bg-surface-2 px-3 text-body-lg text-text outline-none placeholder:text-faint"
            />
            <Button type="submit" disabled={!draft.trim()}>
              Kiểm tra
            </Button>
          </form>

          {res && (
            <div className="flex items-center gap-3 rounded-card bg-surface-2 p-3">
              <Ring value={res.score} size={56}>
                {Math.round(res.score * 100)}
              </Ring>
              <div className="min-w-0 flex-1 text-body">
                <p className="italic">“{res.answer}”</p>
                {res.missing.length > 0 && (
                  <p className="mt-1 text-caption text-warning">
                    Từ trong câu mẫu bạn chưa dùng: {res.missing.join(', ')}
                  </p>
                )}
                <p className="mt-1 text-caption text-faint">Ước lượng thô: mức trùng từ với câu mẫu.</p>
              </div>
            </div>
          )}
          {res && <TakePlayback url={res.url} model={turn.expectedResponse} />}

          <div className="flex flex-wrap items-center gap-2">
            <Button variant="ghost" size="sm" icon={<Eye className="size-4" />} onClick={() => setShowModel((v) => !v)}>
              {showModel ? 'Ẩn câu mẫu' : 'Xem câu mẫu'}
            </Button>
            {showModel && (
              <span className="flex items-center gap-1 text-body">
                <span className="text-success">{turn.expectedResponse}</span>
                <button
                  onClick={() => speak(turn.expectedResponse)}
                  className="inline-flex size-11 items-center justify-center text-faint"
                  aria-label="Nghe câu mẫu"
                >
                  <Volume2 className="size-4" />
                </button>
              </span>
            )}
          </div>
        </Card>
      )}

      <MicNotice state={rec.blocked} />
      {error && <Notice tone="warning">{error}</Notice>}
      <AiNote />

      <BottomBar>
        <RecordAction
          className="flex-1"
          phase={rec.phase}
          elapsedSec={rec.elapsedSec}
          blocked={rec.blocked}
          again={!!res}
          primary={!res}
          onClick={rec.toggle}
        />
        <Button
          variant={res ? 'primary' : 'ghost'}
          className="flex-1"
          icon={<ArrowRight className="size-4" />}
          disabled={rec.phase !== 'idle'}
          onClick={next}
        >
          {idx < scenario.turns.length - 1 ? (res ? 'Lượt tiếp' : 'Bỏ qua lượt') : 'Xem kết quả'}
        </Button>
      </BottomBar>
    </div>
  )
}

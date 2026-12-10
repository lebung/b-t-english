// Kịch bản Cadence: nghe câu của coach, trả lời bằng giọng nói hoặc gõ, so với câu mẫu (như desktop ScenarioPractice)
import { ArrowRight, CheckCircle2, Eye, Flag, Lightbulb, Volume2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { compareWords } from '@core/text'
import { Button, Card, Chip, Notice, ProgressBar, Spinner, cx } from '../../../components/ui'
import { processRecording, sumAnalyses, type RecordingAnalysis } from '../../../lib/en-produce/audio'
import type { ScenarioInfo } from '../../../lib/en-produce/speaking-core'
import type { PromptItem, SessionView } from '../../../lib/en-produce/speaking'
import { speak, stopSpeaking, type Recording } from '../../../lib/media'
import { client } from '../../../store'
import { commitSession } from './actions'
import { AiNote, BottomBar, FeedbackPanel, MetricsPanel, RecordButton, Ring } from './parts'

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
  const pass = scenario.passScore / 100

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
  const avg = done ? Object.values(results).reduce((s, r) => s + r.score, 0) / done : 0
  const finished = idx >= scenario.turns.length

  // Lưu buổi luyện kịch bản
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

  return (
    <div className="space-y-3">
      <Card>
        <p className="text-sm leading-relaxed">{scenario.scenario}</p>
        <div className="mt-2 flex flex-wrap items-center gap-1">
          <Chip tone="accent">{scenario.level}</Chip>
          <Chip>{scenario.topic}</Chip>
          {scenario.focus.map((f) => (
            <Chip key={f}>{f}</Chip>
          ))}
        </div>
        <div className="mt-3 flex items-center gap-3">
          <ProgressBar value={Math.min(idx, scenario.turns.length) / scenario.turns.length} className="flex-1" />
          <span className="text-sm text-muted tabular-nums">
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
          <div className="rounded-card border border-line p-3 text-sm">
            <div className="font-semibold">{turn.userPrompt}</div>
            <p className="mt-1 flex items-start gap-1.5 text-muted">
              <Lightbulb className="mt-0.5 size-4 shrink-0 text-warning" />
              {turn.coachingCue}
            </p>
          </div>

          <RecordButton key={idx} maxSeconds={45} disabled={busy} onRecorded={(r) => void onRecorded(r)} />
          {busy && (
            <p className="flex items-center justify-center gap-2 text-sm text-muted">
              <Spinner /> Đang chuyển thành chữ…
            </p>
          )}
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
              className="h-11 min-w-0 flex-1 rounded-control border border-line bg-surface-2 px-3 text-base text-text outline-none placeholder:text-faint"
            />
            <Button type="submit" disabled={!draft.trim()}>
              Kiểm tra
            </Button>
          </form>
          {pendingUrl && !res && !busy && <audio controls src={pendingUrl} className="w-full" />}

          {res && (
            <div className="flex items-center gap-3 rounded-card bg-surface-2 p-3">
              <Ring value={res.score} size={56}>
                {Math.round(res.score * 100)}
              </Ring>
              <div className="min-w-0 flex-1 text-sm">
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
          {res?.url && <audio controls src={res.url} className="w-full" />}

          <div className="flex flex-wrap items-center gap-2">
            <Button variant="ghost" size="sm" icon={<Eye className="size-4" />} onClick={() => setShowModel((v) => !v)}>
              {showModel ? 'Ẩn câu mẫu' : 'Xem câu mẫu'}
            </Button>
            {showModel && (
              <span className="flex items-center gap-1 text-sm">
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

      {error && <Notice tone="warning">{error}</Notice>}

      {finished && !session && (
        <Card className="flex items-center gap-4">
          <Ring value={avg} size={72}>
            {Math.round(avg * 100)}%
          </Ring>
          <div className="flex-1">
            <div className={cx('font-semibold', avg >= pass ? 'text-success' : 'text-warning')}>
              {avg >= pass ? (
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="size-5" /> Đạt kịch bản!
                </span>
              ) : (
                'Luyện thêm chút nữa – sắp đạt rồi'
              )}
            </div>
            <p className="text-sm text-muted">
              Đã trả lời {done}/{scenario.turns.length} lượt
            </p>
          </div>
        </Card>
      )}

      {session && (
        <div className="space-y-3">
          {xp > 0 && <p className="text-sm font-semibold text-accent">+{xp} XP</p>}
          <MetricsPanel measured={session.measured} transcript={null} />
          <FeedbackPanel session={session} prompt={prompt} />
        </div>
      )}
      <AiNote />

      {!session && (
        <BottomBar>
          {finished ? (
            <Button
              variant="primary"
              className="w-full"
              icon={<Flag className="size-4" />}
              disabled={done === 0}
              onClick={finish}
            >
              Lưu buổi luyện
            </Button>
          ) : (
            <Button
              variant={res ? 'primary' : 'secondary'}
              className="w-full"
              icon={<ArrowRight className="size-4" />}
              onClick={next}
            >
              {idx < scenario.turns.length - 1 ? (res ? 'Lượt tiếp' : 'Bỏ qua lượt này') : 'Xem kết quả'}
            </Button>
          )}
        </BottomBar>
      )}
    </div>
  )
}

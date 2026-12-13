// Bài xếp lớp thích ứng (AssessmentPage của desktop): trắc nghiệm IRT 4 kỹ năng, viết và nói chấm bằng AI
import {
  ArrowRight,
  BookOpen,
  Compass,
  Ear,
  Headphones,
  Layers,
  Mic,
  PenLine,
  Play,
  Puzzle,
  RotateCcw,
  SkipForward,
  Square,
} from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import type { SkillResult } from '@shared/types'
import { textMetrics } from '@core/text'
import { usePageTitle } from '../../../components/Page'
import {
  Button,
  Card,
  Chip,
  cx,
  ErrorState,
  ListCard,
  LoadingState,
  Notice,
  ProgressBar,
  SectionTitle,
  Spinner,
} from '../../../components/ui'
import { MicNotice } from '../../../components/Record'
import { aiErrorText, transcribe } from '../../../lib/ai'
import { aiSpeakingPlacement, aiWritingPlacement, type LearnerBrief } from '../../../lib/en-path/journeyAi'
import { assessmentHistory, overallCefrOf, profileOf, roadmapBrief, SKILL_VI } from '../../../lib/en-path/journey'
import { ensureRoadmapInBackground, firstLessonRoute } from '../../../lib/en-path/firstRun'
import { localDateKey } from '@core/dates'
import { loadAssessmentBank } from '../../../lib/en-path/journeyContent'
import {
  answerRows,
  answersOf,
  assessmentRec,
  completedMap,
  finishAssessmentRows,
  heuristicSpeaking,
  heuristicWriting,
  JourneyError,
  latestResult,
  openAssessment,
  productiveRow,
  sessionOf,
  startAssessmentRows,
  wordsPerMinute,
  type AssessmentResultView,
  type AssessmentSession,
  type ProductiveEstimate,
} from '../../../lib/en-path/journeyCore'
import { canSpeak, speak, stopSpeaking, useRecorder } from '../../../lib/media'
import type { SyncCache } from '../../../lib/sync'
import { client, useApp } from '../../../store'
import { CEFR_INFO, CefrChip, HelpButton, shortDate, SKILL_ICON, StickyBar, useLoad } from './parts'
import { scrollMainToTop } from '../../../lib/scroll'

type Phase = 'intro' | 'test' | 'writing' | 'speaking' | 'result'
const MAX_PLAYS = 3
const FALLBACK = 'AI không phản hồi, đã dùng ước lượng thô. '

const errText = (e: unknown) => (e instanceof JourneyError ? e.message : aiErrorText(e))

function learnerOf(cache: SyncCache | null): LearnerBrief {
  const p = profileOf(cache)
  return { overallCefr: overallCefrOf(cache), targetCefr: p.targetCefr, interests: p.interests, purposes: p.purposes }
}

export default function Assessment() {
  const navigate = useNavigate()
  const cache = useApp((s) => s.cache)
  const commit = useApp((s) => s.commit)
  const bank = useLoad(loadAssessmentBank)
  const [key, setKey] = useState<string | null>(null)
  const [phase, setPhase] = useState<Phase>('intro')
  const [result, setResult] = useState<AssessmentResultView | null>(null)
  const [error, setError] = useState<string | null>(null)
  usePageTitle('Bài xếp lớp', {
    focus: phase === 'test' || phase === 'writing' || phase === 'speaking',
    back: '/journey',
  })

  useEffect(() => () => stopSpeaking(), [])

  const rec = useMemo(() => (key ? assessmentRec(cache, key) : null), [cache, key])
  const answers = useMemo(() => (key ? answersOf(cache, key) : []), [cache, key])
  const session = useMemo(
    () => (bank.data && rec ? sessionOf(bank.data, rec, answers) : null),
    [bank.data, rec, answers],
  )

  // Hết trắc nghiệm thì sang phần viết
  useEffect(() => {
    if (phase === 'test' && session && !session.current && !session.completedAt) setPhase('writing')
  }, [phase, session])

  const open = useMemo(() => openAssessment(cache), [cache])
  const latest = useMemo(() => latestResult(cache), [cache])
  const history = useMemo(() => assessmentHistory(cache), [cache])

  const begin = (resume: boolean) => {
    setError(null)
    setResult(null)
    if (resume && open) {
      setKey(open.key)
      setPhase('test')
      return
    }
    const s = startAssessmentRows(useApp.getState().cache, new Date())
    commit(s.rows)
    setKey(s.key)
    setPhase('test')
  }

  const answer = (choice: number) => {
    if (!bank.data || !rec || !session?.current) return
    stopSpeaking()
    try {
      const rows = answerRows(bank.data, rec, answers, session.current.id, choice, new Date())
      if (rows.length) commit(rows)
    } catch (e) {
      setError(errText(e))
    }
  }

  const finish = () => {
    if (!bank.data || !rec) return
    setError(null)
    try {
      const out = finishAssessmentRows(useApp.getState().cache, bank.data, rec, answers, new Date())
      if (out.rows.length) commit(out.rows)
      setResult(out.result)
      setPhase('result')
      scrollMainToTop()
    } catch (e) {
      setError(errText(e))
    }
  }

  const saveEstimate = (est: ProductiveEstimate, text: string) => {
    if (!rec) return
    commit([productiveRow(rec, answersOf(useApp.getState().cache, rec.key), est, text, new Date())])
  }

  if (bank.error)
    return (
      <ErrorState
        title="Không tải được nội dung"
        message="Nội dung chưa tải xong. Bấm Thử lại; nếu vẫn lỗi, mở lại ứng dụng."
        onRetry={bank.reload}
      />
    )
  if (!bank.data) return <LoadingState />

  return (
    <div>
      {phase === 'intro' && (
        <Intro
          hasOpen={!!open}
          latest={latest}
          history={history}
          onStart={() => begin(true)}
          onRetake={() => begin(false)}
          onShowLatest={() => {
            setResult(latest)
            setPhase('result')
          }}
        />
      )}
      {phase === 'test' && session?.current && <TestView session={session} onAnswer={answer} />}
      {phase === 'test' && session && !session.current && <LoadingState />}
      {phase === 'writing' && session && (
        <WritingTask
          session={session}
          learner={learnerOf(cache)}
          onSave={saveEstimate}
          onNext={() => {
            setPhase('speaking')
            scrollMainToTop()
          }}
        />
      )}
      {phase === 'speaking' && session && (
        <SpeakingTask session={session} learner={learnerOf(cache)} onSave={saveEstimate} onFinish={finish} />
      )}
      {phase === 'result' && result && (
        <ResultView
          result={result}
          firstLesson={completedMap(cache).size === 0}
          hasRoadmap={!!roadmapBrief(cache, localDateKey())}
          onLesson={() => {
            // Xếp lớp xong thì học ngay (PLAN UX 4.4): kế hoạch 12 tuần soạn nền nếu chưa có
            ensureRoadmapInBackground()
            void firstLessonRoute().then((to) => navigate(to))
          }}
          onRoadmap={(regenerate) => {
            if (!regenerate) ensureRoadmapInBackground()
            navigate(regenerate ? '/journey/roadmap?generate=1' : '/journey/roadmap')
          }}
          onRetake={() => begin(false)}
        />
      )}
      {error && (
        <div className="mt-3">
          <Notice tone="danger">{error}</Notice>
        </div>
      )}
    </div>
  )
}

function Intro({
  hasOpen,
  latest,
  history,
  onStart,
  onRetake,
  onShowLatest,
}: {
  hasOpen: boolean
  latest: AssessmentResultView | null
  history: { key: string; completedAt: string; overall: string }[]
  onStart: () => void
  onRetake: () => void
  onShowLatest: () => void
}) {
  const parts = [
    { icon: Layers, label: 'Từ vựng', sub: 'tối đa 10 câu' },
    { icon: Puzzle, label: 'Ngữ pháp', sub: 'tối đa 10 câu' },
    { icon: BookOpen, label: 'Đọc hiểu', sub: 'tối đa 10 câu' },
    { icon: Headphones, label: 'Nghe', sub: 'tối đa 10 câu' },
    { icon: PenLine, label: 'Viết', sub: 'tùy chọn' },
    { icon: Mic, label: 'Nói', sub: 'tùy chọn' },
  ]
  return (
    <div>
      <Card>
        <div className="flex items-start gap-3">
          <span className="flex size-11 shrink-0 items-center justify-center rounded-control bg-accent/15 text-accent">
            <Compass className="size-5" />
          </span>
          <div className="min-w-0 flex-1">
            <h1 className="font-display text-body-lg font-semibold">Bài kiểm tra xếp lớp</h1>
            <p className="mt-1 text-body text-muted">
              Khoảng 15 phút. Câu hỏi khó dần hoặc dễ dần theo câu trả lời của bạn để xếp lớp chính xác từng kỹ năng.
            </p>
          </div>
          <HelpButton title="Bài kiểm tra thích ứng là gì?">
            <p>
              Mỗi kỹ năng bắt đầu ở mức bạn tự khai (tối đa B2). Trả lời đúng thì câu sau khó hơn, sai thì dễ hơn. Ứng
              dụng ước lượng năng lực (θ) theo mô hình IRT và dừng khi đủ chắc chắn.
            </p>
            <p>
              CEFR là thang trình độ châu Âu A1 (mới bắt đầu) → C2 (thành thạo). B2 tương đương IELTS khoảng 5.5–6.5.
            </p>
            <p>Phần viết và nói là tùy chọn; bỏ qua thì ứng dụng ước lượng từ các kỹ năng khác.</p>
          </HelpButton>
        </div>
        <div className="mt-4 grid grid-cols-3 gap-2">
          {parts.map((p) => (
            <div key={p.label} className="rounded-card bg-surface-2 p-2.5 text-center">
              <p.icon className="mx-auto size-5 text-accent" />
              <div className="mt-1 text-caption font-medium">{p.label}</div>
              <div className="text-caption text-faint">{p.sub}</div>
            </div>
          ))}
        </div>
      </Card>
      {latest && (
        <Card className="mt-3 flex items-center gap-3">
          <div className="min-w-0 flex-1 text-body">
            <div className="text-muted">Lần gần nhất · {shortDate(latest.completedAt)}</div>
            <div className="mt-1 flex items-center gap-2">
              tổng thể <CefrChip level={latest.overall} />
            </div>
          </div>
          <Button onClick={onShowLatest}>Xem kết quả</Button>
        </Card>
      )}
      {history.length > 1 && (
        <>
          <SectionTitle>Các lần trước</SectionTitle>
          <ListCard>
            {history.slice(0, 10).map((h) => (
              <div key={h.key} className="flex min-h-11 items-center justify-between px-4 py-2 text-body">
                <span className="text-muted">{shortDate(h.completedAt)}</span>
                <span className="font-mono font-semibold">{h.overall}</span>
              </div>
            ))}
          </ListCard>
        </>
      )}
      <StickyBar>
        {hasOpen ? (
          <>
            <Button size="lg" variant="ghost" onClick={onRetake}>
              Làm lại từ đầu
            </Button>
            <Button size="lg" variant="primary" className="flex-1" onClick={onStart}>
              Làm tiếp <ArrowRight className="size-4" />
            </Button>
          </>
        ) : (
          <Button size="lg" variant="primary" className="flex-1" onClick={onRetake}>
            {latest ? 'Làm bài mới' : 'Bắt đầu kiểm tra'} <ArrowRight className="size-4" />
          </Button>
        )}
      </StickyBar>
    </div>
  )
}

function TestView({ session, onAnswer }: { session: AssessmentSession; onAnswer: (choice: number) => void }) {
  const item = session.current
  const [selected, setSelected] = useState<number | null>(null)
  const [plays, setPlays] = useState(0)
  const [playing, setPlaying] = useState(false)
  const id = item?.id
  useEffect(() => {
    setSelected(null)
    setPlays(0)
    setPlaying(false)
    // Câu mới thay tại chỗ: đưa màn về đầu để thấy đoạn đọc hay câu hỏi từ đầu
    scrollMainToTop()
  }, [id])
  if (!item) return null
  const isListening = item.skill === 'listening'
  const tts = canSpeak()
  const play = () => {
    if (!item.passage || plays >= MAX_PLAYS || playing) return
    setPlays((p) => p + 1)
    setPlaying(true)
    speak(item.passage, { rate: 0.95, onEnd: () => setPlaying(false) })
  }
  const Icon = SKILL_ICON[item.skill]
  const pct = session.objectiveTotal ? session.answeredTotal / session.objectiveTotal : 0

  return (
    <div>
      <div className="mb-3 flex items-center gap-2 text-body">
        <Icon className="size-4 text-accent" />
        <span className="font-semibold">{SKILL_VI[item.skill]}</span>
        <span className="text-faint">
          · câu {item.index}/{item.total}
        </span>
        <span className="ml-auto font-mono text-caption text-faint">{Math.round(pct * 100)}%</span>
      </div>
      <div className="mb-4 grid grid-cols-4 gap-1.5">
        {session.progress.map((p) => (
          <div key={p.skill}>
            <ProgressBar value={p.total ? p.answered / p.total : 0} tone={p.done ? 'success' : 'accent'} />
            <div className={cx('mt-1 truncate text-caption', p.skill === item.skill ? 'text-text' : 'text-faint')}>
              {SKILL_VI[p.skill]}
            </div>
          </div>
        ))}
      </div>

      <Card>
        {isListening && item.passage && tts && (
          <div className="mb-4 flex flex-col items-center gap-2 rounded-card bg-surface-2 p-4">
            <button
              type="button"
              onClick={play}
              disabled={plays >= MAX_PLAYS || playing}
              aria-label="Phát âm thanh"
              className={cx(
                'flex size-16 items-center justify-center rounded-full bg-accent text-accent-ink disabled:opacity-50',
                playing && 'animate-pulse',
              )}
            >
              {playing ? (
                <Ear className="size-7" />
              ) : plays > 0 ? (
                <RotateCcw className="size-7" />
              ) : (
                <Play className="ml-1 size-7" />
              )}
            </button>
            <div className="text-body text-muted">
              {plays === 0 ? 'Nhấn phát, sau đó trả lời câu hỏi.' : `Còn ${MAX_PLAYS - plays} lần nghe`}
            </div>
          </div>
        )}
        {isListening && item.passage && !tts && (
          <div className="mb-4">
            <Notice tone="warning">Máy này không đọc to được. Đọc đoạn hội thoại dưới đây thay cho phần nghe.</Notice>
            <p className="mt-2 whitespace-pre-line rounded-card bg-surface-2 p-3 text-body leading-relaxed">
              {item.passage}
            </p>
          </div>
        )}
        {!isListening && item.passage && (
          <p className="mb-4 whitespace-pre-line rounded-card bg-surface-2 p-3 text-body leading-relaxed">
            {item.passage}
          </p>
        )}
        <div className="mb-4 text-body-lg font-semibold">{item.prompt}</div>
        <div className="space-y-2">
          {item.options.map((opt, i) => (
            <button
              key={i}
              type="button"
              aria-pressed={selected === i}
              onClick={() => setSelected(i)}
              className={cx(
                'flex min-h-12 w-full items-center gap-3 rounded-card border px-3 py-2 text-left',
                selected === i
                  ? 'border-accent bg-accent/10 ring-1 ring-accent'
                  : 'border-line bg-surface-2/40 active:bg-surface-2',
              )}
            >
              <span
                className={cx(
                  'flex size-7 shrink-0 items-center justify-center rounded-control text-caption font-bold',
                  selected === i ? 'bg-accent text-accent-ink' : 'bg-surface-3 text-muted',
                )}
              >
                {i + 1}
              </span>
              <span className="text-body">{opt}</span>
            </button>
          ))}
        </div>
      </Card>
      <StickyBar>
        <Button
          size="lg"
          variant="primary"
          className="flex-1"
          disabled={selected === null}
          onClick={() => selected !== null && onAnswer(selected)}
        >
          Xác nhận <ArrowRight className="size-4" />
        </Button>
      </StickyBar>
    </div>
  )
}

function EstimateCard({ est }: { est: ProductiveEstimate }) {
  return (
    <div className="mt-4 rounded-card border border-line bg-surface-2 p-3">
      <div className="flex items-center gap-2">
        <span className="text-body text-muted">Ước lượng</span>
        <CefrChip level={est.cefr} />
        {est.method === 'ai' ? <Chip tone="accent">AI chấm</Chip> : <Chip tone="warning">ước lượng thô</Chip>}
      </div>
      {est.note && <p className="mt-2 text-body">{est.note}</p>}
      {est.strengths.length > 0 && (
        <ul className="mt-2 list-disc pl-5 text-body text-success">
          {est.strengths.map((s) => (
            <li key={s}>{s}</li>
          ))}
        </ul>
      )}
      {est.improvements.length > 0 && (
        <ul className="mt-2 list-disc pl-5 text-body text-warning">
          {est.improvements.map((s) => (
            <li key={s}>{s}</li>
          ))}
        </ul>
      )}
    </div>
  )
}

function WritingTask({
  session,
  learner,
  onSave,
  onNext,
}: {
  session: AssessmentSession
  learner: LearnerBrief
  onSave: (est: ProductiveEstimate, text: string) => void
  onNext: () => void
}) {
  const online = useApp((s) => s.online)
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const m = textMetrics(text)
  const check = async () => {
    if (m.words < 8) {
      setError('Hãy viết ít nhất 3 câu (khoảng 8 từ trở lên).')
      return
    }
    setBusy(true)
    setError(null)
    let est: ProductiveEstimate
    try {
      est = await aiWritingPlacement(client, learner, session.tasks.writing.en, text)
    } catch (e) {
      setError(aiErrorText(e))
      est = heuristicWriting(text, FALLBACK)
    }
    onSave(est, text)
    setBusy(false)
  }
  return (
    <div>
      <h1 className="font-display text-body-lg font-semibold">Viết (tùy chọn)</h1>
      <p className="mt-1 text-body text-muted">Bỏ qua thì kỹ năng viết sẽ được ước lượng từ các kỹ năng khác.</p>
      <Card className="mt-3">
        <p className="font-semibold">{session.tasks.writing.en}</p>
        <p className="mt-1 text-caption text-faint">{session.tasks.writing.vi}</p>
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={7}
          aria-label="Bài viết của bạn"
          maxLength={3000}
          placeholder="Viết bằng tiếng Anh…"
          className="mt-3 w-full rounded-control border border-line bg-surface-2 p-3 text-body-lg text-text outline-none placeholder:text-faint focus:border-accent"
        />
        <div className="mt-1 flex justify-between text-caption text-faint">
          <span>
            {m.words} từ · {m.sentences} câu
          </span>
          <span>{online ? 'AI chấm (ước lượng)' : 'Ngoại tuyến: ước lượng thô'}</span>
        </div>
        {session.writing && <EstimateCard est={session.writing} />}
        {error && (
          <div className="mt-3">
            <Notice tone="warning">{error}</Notice>
          </div>
        )}
      </Card>
      <StickyBar>
        <Button size="lg" variant={session.writing ? 'primary' : 'ghost'} onClick={onNext} disabled={busy}>
          {session.writing ? 'Tiếp: phần nói' : 'Bỏ qua'}
          {session.writing ? <ArrowRight className="size-4" /> : <SkipForward className="size-4" />}
        </Button>
        <Button
          size="lg"
          variant={session.writing ? 'secondary' : 'primary'}
          className="flex-1"
          loading={busy}
          disabled={!text.trim()}
          onClick={() => void check()}
        >
          {session.writing ? 'Chấm lại' : 'Chấm bài viết'}
        </Button>
      </StickyBar>
    </div>
  )
}

function SpeakingTask({
  session,
  learner,
  onSave,
  onFinish,
}: {
  session: AssessmentSession
  learner: LearnerBrief
  onSave: (est: ProductiveEstimate, text: string) => void
  onFinish: () => void
}) {
  const online = useApp((s) => s.online)
  const recorder = useRecorder(95_000)
  const [busy, setBusy] = useState(false)
  const [transcript, setTranscript] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const stop = async () => {
    const r = await recorder.stop()
    if (!r) return
    setBusy(true)
    setError(null)
    try {
      const text = (await transcribe(client, r.blob, { expected: session.tasks.speaking.en })).trim()
      setTranscript(text)
      if (!text) throw new JourneyError('Không nghe thấy lời nói. Hãy thử lại gần micro hơn.')
      const sec = Math.max(1, r.durationMs / 1000)
      let est: ProductiveEstimate
      try {
        est = await aiSpeakingPlacement(
          client,
          learner,
          session.tasks.speaking.en,
          text,
          sec,
          wordsPerMinute(text, sec),
        )
      } catch (e) {
        setError(aiErrorText(e))
        est = heuristicSpeaking(text, sec, FALLBACK)
      }
      onSave(est, text)
    } catch (e) {
      setError(errText(e))
    } finally {
      URL.revokeObjectURL(r.url)
      setBusy(false)
    }
  }

  // Gần hết 90 giây thì tự dừng và chấm
  useEffect(() => {
    if (recorder.recording && recorder.elapsed >= 90_000) void stop()
    // stop đọc recorder mới nhất
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recorder.recording, recorder.elapsed])

  const secs = Math.floor(recorder.elapsed / 1000)
  return (
    <div>
      <h1 className="font-display text-body-lg font-semibold">Nói (tùy chọn)</h1>
      <p className="mt-1 text-body text-muted">Bỏ qua thì kỹ năng nói sẽ được ước lượng từ các kỹ năng khác.</p>
      <Card className="mt-3">
        <p className="font-semibold">{session.tasks.speaking.en}</p>
        <p className="mt-1 text-caption text-faint">{session.tasks.speaking.vi}</p>
        {!online ? (
          <div className="mt-4">
            <Notice>Nhận dạng giọng nói cần mạng. Bạn có thể bỏ qua phần này và luyện nói sau trong mục Nói.</Notice>
          </div>
        ) : recorder.state === 'unsupported' ? (
          <div className="mt-4">
            <Notice tone="warning">Máy này không ghi âm được. Hãy bỏ qua phần nói.</Notice>
          </div>
        ) : recorder.state === 'denied' ? (
          <div className="mt-4">
            <MicNotice state="denied" />
          </div>
        ) : null}
        {online && recorder.state !== 'unsupported' && (
          <div className="mt-5 flex flex-col items-center gap-2">
            <button
              type="button"
              disabled={busy}
              aria-label={recorder.recording ? 'Dừng ghi âm' : 'Bắt đầu ghi âm'}
              onClick={() => (recorder.recording ? void stop() : void recorder.start())}
              className={cx(
                'flex size-20 items-center justify-center rounded-full text-accent-ink disabled:opacity-50',
                recorder.recording ? 'animate-pulse bg-danger' : 'bg-accent',
              )}
            >
              {recorder.recording ? <Square className="size-8" /> : <Mic className="size-9" />}
            </button>
            <div className="text-body text-muted">
              {busy
                ? 'Đang phân tích câu trả lời…'
                : recorder.recording
                  ? `Đang ghi ${secs}s · nhấn để dừng`
                  : 'Nhấn để trả lời (30–60 giây)'}
            </div>
            {busy && <Spinner />}
            {transcript && <p className="text-center text-body italic text-muted">“{transcript}”</p>}
          </div>
        )}
        {session.speaking && <EstimateCard est={session.speaking} />}
        {error && (
          <div className="mt-3">
            <Notice tone="warning">{error}</Notice>
          </div>
        )}
      </Card>
      <StickyBar>
        {!session.speaking && (
          <Button size="lg" variant="ghost" onClick={onFinish} disabled={busy || recorder.recording}>
            Bỏ qua <SkipForward className="size-4" />
          </Button>
        )}
        <Button size="lg" variant="primary" className="flex-1" onClick={onFinish} disabled={busy || recorder.recording}>
          Xem kết quả <ArrowRight className="size-4" />
        </Button>
      </StickyBar>
    </div>
  )
}

function MethodLabel({ s }: { s: SkillResult }) {
  if (s.method === 'adaptive-test')
    return <Chip tone="success">kiểm tra{s.correct !== undefined ? ` · ${s.correct}/${s.answered}` : ''}</Chip>
  if (s.method === 'ai') return <Chip tone="accent">AI chấm</Chip>
  if (s.method === 'heuristic') return <Chip tone="warning">ước lượng thô</Chip>
  return <Chip>ước lượng từ kỹ năng khác</Chip>
}

function ResultView({
  result,
  firstLesson,
  hasRoadmap,
  onLesson,
  onRoadmap,
  onRetake,
}: {
  result: AssessmentResultView
  /** Chưa học bài giáo trình nào: nút chính là "Học bài đầu tiên". */
  firstLesson: boolean
  /** Đã có kế hoạch 12 tuần: nút phụ soạn lại theo kết quả mới. */
  hasRoadmap: boolean
  onLesson: () => void
  onRoadmap: (regenerate: boolean) => void
  onRetake: () => void
}) {
  const info = CEFR_INFO[result.overall]
  return (
    <div>
      <Card className="text-center">
        <div className="text-body text-muted">Trình độ tổng thể của bạn</div>
        <div className="mt-1 font-display text-display font-semibold text-accent">{result.overall}</div>
        <div className="mt-1 font-semibold">{info.name}</div>
        <p className="mx-auto mt-2 max-w-sm text-body text-muted">{info.can}</p>
        <div className="mt-2 text-caption text-faint">≈ IELTS {info.ielts}</div>
      </Card>
      <SectionTitle>Từng kỹ năng</SectionTitle>
      <div className="space-y-2">
        {result.skills.map((s) => {
          const Icon = SKILL_ICON[s.skill]
          return (
            <Card key={s.skill} padding="sm">
              <div className="flex items-center gap-2">
                <Icon className="size-4 text-accent" />
                <span className="flex-1 font-medium">{SKILL_VI[s.skill]}</span>
                <CefrChip level={s.cefr} tone={s.estimated ? 'neutral' : 'accent'} />
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <MethodLabel s={s} />
              </div>
              {s.note && <p className="mt-2 text-caption leading-relaxed text-muted">{s.note}</p>}
              <p className="mt-2 text-caption leading-relaxed text-faint">{CEFR_INFO[s.cefr].can}</p>
            </Card>
          )
        })}
      </div>
      <p className="mt-3 px-1 text-caption text-faint">
        Các kỹ năng trắc nghiệm lấy từ bài kiểm tra thích ứng. Viết và nói là ước lượng và sẽ chính xác dần khi bạn
        luyện tập.
      </p>
      <div className="mt-4 grid gap-2">
        <Button size="lg" variant="primary" onClick={onLesson} data-testid="assessment-lesson">
          {firstLesson ? 'Học bài đầu tiên' : 'Học bài tiếp theo'}
        </Button>
        <Button size="lg" onClick={() => onRoadmap(hasRoadmap)} data-testid="assessment-roadmap">
          {hasRoadmap ? 'Soạn lại kế hoạch 12 tuần' : 'Xem kế hoạch 12 tuần'}
        </Button>
        <Button size="lg" variant="ghost" onClick={onRetake}>
          Làm lại
        </Button>
      </div>
    </div>
  )
}

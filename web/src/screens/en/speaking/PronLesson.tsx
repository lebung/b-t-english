// Một bài của lộ trình phát âm: lý thuyết hoặc luyện từ / kiểm tra; lưu hoàn thành vào lesson_attempts
import type { PhonemeEntry } from '@shared/packs'
import { pronLessonTitle, pronModuleText } from '@shared/roomText'
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Dumbbell,
  GraduationCap,
  Lightbulb,
  RotateCcw,
  ThumbsDown,
  ThumbsUp,
  Turtle,
  Volume2,
} from 'lucide-react'
import { useMemo, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { shuffled } from '@core/shuffle'
import { usePageTitle } from '../../../components/Page'
import { MicNotice, RecordAction, RecordStatus, TakePlayback, useRecordControl } from '../../../components/Record'
import { Button, Card, Chip, cx, NotFoundState, Notice, ProgressBar, SectionTitle } from '../../../components/ui'
import { askAi, aiErrorText } from '../../../lib/ai'
import { processRecording } from '../../../lib/en-produce/audio'
import {
  buildPronComplete,
  drillAverage,
  estimateFrom,
  PhonemeOutSchema,
  pronLesson,
  pronPack,
  type PronEstimate,
  type PronLessonDetail,
} from '../../../lib/en-produce/speaking'
import { speak, useStopSpeechOnLeave, type Recording } from '../../../lib/media'
import { client, useApp } from '../../../store'
import { AiNote, BottomBar, Ring } from './parts'
import { AlignmentView, CadenceAttribution, PhonemeSheet, TheoryView } from './pron-parts'

const TYPE_META = {
  theory: { icon: BookOpen, vi: 'Lý thuyết' },
  practice: { icon: Dumbbell, vi: 'Luyện tập' },
  exam: { icon: GraduationCap, vi: 'Kiểm tra' },
}

interface Done {
  passed: boolean
  xp: number
}

// Ghi hoàn thành bài: lesson_attempts + hoạt động/XP + kỹ năng
function complete(input: Parameters<typeof buildPronComplete>[2]): Done | null {
  const pack = pronPack()
  if (!pack) return null
  const { cache, commit } = useApp.getState()
  const res = buildPronComplete(pack, cache, input, new Date())
  if (!res) return null
  commit(res.rows)
  return { passed: res.passed, xp: res.xp }
}

export default function PronLesson() {
  const { lessonId = '' } = useParams()
  const cache = useApp((s) => s.cache)
  const view = useMemo(() => {
    const pack = pronPack()
    return pack ? pronLesson(pack, cache, lessonId) : null
  }, [cache, lessonId])
  usePageTitle(view ? pronLessonTitle({ ...view.lesson, moduleId: view.module.id }) : 'Bài phát âm', {
    focus: !!view && view.lesson.type !== 'theory',
    back: '/speaking/pronunciation',
  })
  if (!view) return <NotFoundState backTo="/speaking/pronunciation" backLabel="Về lộ trình phát âm" />
  return <Lesson key={view.lesson.id} view={view} />
}

// Khung bài: đầu bài, nội dung theo loại, chuyển bài trước/sau
function Lesson({ view }: { view: PronLessonDetail }) {
  useStopSpeechOnLeave()
  const navigate = useNavigate()
  const [phoneme, setPhoneme] = useState<PhonemeEntry | null>(null)
  const meta = TYPE_META[view.lesson.type]
  const Icon = meta.icon
  return (
    <div className="space-y-3 pb-4">
      <header>
        <div className="mb-1 flex flex-wrap items-center gap-2 text-caption font-semibold text-muted">
          <Icon className="size-4" /> Chặng {view.module.order} · {meta.vi}
          {view.lesson.completed && (
            <Chip tone="success">
              <CheckCircle2 className="size-3" /> Đã xong
            </Chip>
          )}
        </div>
        <p className="text-body text-muted">{pronModuleText({ ...view.module, description: '' }).title}</p>
        <div className="mt-2 flex flex-wrap gap-1">
          {view.focusPhonemes.map((p) => (
            <button
              key={p.symbol}
              onClick={() => setPhoneme(p)}
              className="min-h-11 min-w-11 rounded-control bg-accent/10 px-2.5 font-mono text-accent"
              aria-label={`Âm /${p.symbol}/: ${p.label}`}
            >
              /{p.symbol}/
            </button>
          ))}
        </div>
      </header>

      {view.lesson.type === 'theory' ? <TheoryLesson view={view} /> : <WordDrill view={view} />}

      <div className="flex justify-between">
        <Button
          variant="ghost"
          icon={<ArrowLeft className="size-4" />}
          disabled={!view.prevLessonId}
          onClick={() => view.prevLessonId && navigate(`/speaking/pronunciation/${view.prevLessonId}`)}
        >
          Bài trước
        </Button>
        <Button
          variant="ghost"
          icon={<ArrowRight className="size-4" />}
          disabled={!view.nextLessonId}
          onClick={() => view.nextLessonId && navigate(`/speaking/pronunciation/${view.nextLessonId}`)}
        >
          Bài sau
        </Button>
      </div>
      <PhonemeSheet p={phoneme} onClose={() => setPhoneme(null)} />
      <CadenceAttribution attribution={view.attribution} />
    </div>
  )
}

// Bài lý thuyết: đọc xong thì đánh dấu hoàn thành
function TheoryLesson({ view }: { view: PronLessonDetail }) {
  const navigate = useNavigate()
  const started = useRef(Date.now())
  const [done, setDone] = useState<Done | null>(null)
  const markRead = () =>
    setDone(
      complete({
        lessonId: view.lesson.id,
        score: 1,
        durationSec: Math.round((Date.now() - started.current) / 1000),
        speakingSec: 0,
      }),
    )
  return (
    <div className="space-y-3">
      <Card>
        <TheoryView blocks={view.theory} />
      </Card>
      {view.focusPhonemes.map((p) => (
        <Card key={p.symbol}>
          <div className="flex items-baseline justify-between">
            <span className="font-mono text-title text-accent font-normal">/{p.symbol}/</span>
            <span className="text-body text-muted">{p.label}</span>
          </div>
          {p.viNote && (
            <p className="mt-2 flex gap-1.5 text-body">
              <Lightbulb className="mt-0.5 size-4 shrink-0 text-warning" />
              {p.viNote}
            </p>
          )}
          <div className="mt-2 flex flex-wrap gap-1.5">
            {p.exampleWords.slice(0, 5).map((w) => (
              <button
                key={w}
                onClick={() => speak(w)}
                aria-label={`Nghe: ${w}`}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-control border border-line px-3 text-body active:border-accent active:bg-surface-2"
              >
                <Volume2 className="size-4 text-accent" />
                {w}
              </button>
            ))}
          </div>
        </Card>
      ))}
      <BottomBar>
        {done ? (
          <div className="flex w-full items-center gap-2">
            <span className="inline-flex flex-1 items-center gap-1.5 text-body font-semibold text-success">
              <CheckCircle2 className="size-4" /> Đã học
              {done.xp > 0 && <span className="text-accent">+{done.xp} XP</span>}
            </span>
            {view.nextLessonId && (
              <Button
                variant="primary"
                icon={<ArrowRight className="size-4" />}
                onClick={() => navigate(`/speaking/pronunciation/${view.nextLessonId}`)}
              >
                Bắt đầu luyện
              </Button>
            )}
          </div>
        ) : (
          <Button variant="primary" className="w-full" icon={<CheckCircle2 className="size-4" />} onClick={markRead}>
            Tôi đã đọc xong
          </Button>
        )}
      </BottomBar>
    </div>
  )
}

interface WordResult {
  score: number
  method: 'ai' | 'self'
  estimate?: PronEstimate
}

// Bài luyện từ / kiểm tra: nghe, ghi âm, AI ước lượng âm hoặc tự đánh giá
function WordDrill({ view: lessonView }: { view: PronLessonDetail }) {
  // Mỗi lượt xáo từ; kết quả gửi theo từ, không theo vị trí
  const [view, setView] = useState(() => ({ ...lessonView, words: shuffled(lessonView.words) }))
  const navigate = useNavigate()
  const isExam = view.lesson.type === 'exam'
  const [idx, setIdx] = useState(0)
  const [results, setResults] = useState<Record<number, WordResult>>({})
  const [recUrl, setRecUrl] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [finished, setFinished] = useState(false)
  const [saved, setSaved] = useState<Done | null>(null)
  const speakingSec = useRef(0)
  const started = useRef(Date.now())
  const word = view.words[idx]
  const res = results[idx]
  // Nút ghi âm dùng chung trong thanh đáy (PLAN UX 4.8); bản ghi đi qua ref vì onRecorded khai báo sau
  const onRec = useRef<(r: Recording) => void>(() => undefined)
  const rec = useRecordControl({ maxSeconds: 8, busy, onRecorded: (r) => onRec.current(r) })

  if (view.words.length === 0)
    return (
      <NotFoundState
        title="Bài này chưa có từ"
        message="Chọn bài khác trong lộ trình phát âm."
        backTo="/speaking/pronunciation"
        backLabel="Về lộ trình phát âm"
      />
    )

  // Nhận bản ghi: chuyển thành chữ rồi xin AI ước lượng âm vị
  const onRecorded = async (rec: Recording) => {
    if (!word) return
    setRecUrl(rec.url)
    setError(null)
    setBusy(true)
    try {
      const p = await processRecording(client, rec, word.word)
      speakingSec.current += p.analysis.speakingSec
      if (p.error) {
        setError(`${p.error} Hãy nghe lại bản ghi và âm mẫu rồi tự đánh giá.`)
        return
      }
      const transcript = p.text ?? ''
      const out = await askAi(
        client,
        'speaking.phonemes',
        { word: word.word, targetIpa: word.ipa, transcript },
        PhonemeOutSchema,
      )
      const est = estimateFrom(word.word, word.ipa, transcript, out)
      setResults((r) => ({ ...r, [idx]: { score: est.score, method: 'ai', estimate: est } }))
    } catch (e) {
      setError(`${aiErrorText(e)} Hãy nghe lại bản ghi và âm mẫu rồi tự đánh giá.`)
    } finally {
      setBusy(false)
    }
  }

  onRec.current = (r) => void onRecorded(r)

  const selfRate = (score: number) => setResults((r) => ({ ...r, [idx]: { score, method: 'self' } }))

  const next = () => {
    setRecUrl(null)
    setError(null)
    if (idx < view.words.length - 1) setIdx(idx + 1)
    else setFinished(true)
  }

  const scored = Object.values(results)
  const avg = drillAverage(view.words.map((_, i) => results[i]?.score))

  // Lưu kết quả cả bài
  const save = () =>
    setSaved(
      complete({
        lessonId: view.lesson.id,
        score: Math.round(avg * 100) / 100,
        durationSec: Math.round((Date.now() - started.current) / 1000),
        speakingSec: Math.round(speakingSec.current),
        words: view.words.map((w, i) => ({
          word: w.word,
          score: results[i]?.score ?? 0,
          method: results[i]?.method ?? 'self',
        })),
      }),
    )

  // Làm lại với thứ tự từ mới
  const restart = () => {
    setView({ ...lessonView, words: shuffled(lessonView.words) })
    setIdx(0)
    setResults({})
    setFinished(false)
    setSaved(null)
    setRecUrl(null)
    speakingSec.current = 0
    started.current = Date.now()
  }

  if (finished)
    return (
      <div className="space-y-3">
        <Card className="flex items-center gap-4">
          <Ring value={avg} size={80}>
            {Math.round(avg * 100)}%
          </Ring>
          <div className="min-w-0 flex-1">
            <div className="font-semibold">
              {saved
                ? saved.passed
                  ? isExam
                    ? 'Đã qua bài kiểm tra!'
                    : 'Hoàn thành bài!'
                  : `Chưa đạt – cần ${Math.round(view.passScore * 100)}%`
                : 'Đã luyện xong'}
            </div>
            <p className="text-body text-muted">
              {scored.some((r) => r.method === 'ai')
                ? 'Điểm do AI ước lượng từ nhận dạng giọng nói.'
                : 'Tự đánh giá (ước lượng thô).'}
              {saved && saved.xp > 0 && <span className="ml-1 font-semibold text-accent">+{saved.xp} XP</span>}
            </p>
          </div>
        </Card>
        <BottomBar>
          {!saved ? (
            <Button variant="primary" className="w-full" onClick={save}>
              Lưu kết quả
            </Button>
          ) : (
            <div className="grid w-full grid-cols-2 gap-2">
              <Button icon={<RotateCcw className="size-4" />} onClick={restart}>
                Luyện lại
              </Button>
              <Button
                variant="primary"
                icon={<ArrowRight className="size-4" />}
                disabled={!view.nextLessonId || !saved.passed}
                onClick={() => view.nextLessonId && navigate(`/speaking/pronunciation/${view.nextLessonId}`)}
              >
                Bài tiếp
              </Button>
            </div>
          )}
        </BottomBar>
      </div>
    )

  if (!word) return null
  const showModel = !isExam || !!res

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-3">
        <ProgressBar value={Object.keys(results).length / view.words.length} className="flex-1" />
        <span className="text-body text-muted tabular-nums">
          {idx + 1}/{view.words.length}
        </span>
      </div>
      {isExam && (
        <p className="text-body text-muted">Kiểm tra: đọc to từ trước – âm mẫu mở sau khi bạn nói. Đạt từ 70%.</p>
      )}

      <Card className="text-center">
        <div className="font-display text-display font-semibold leading-tight">{word.word}</div>
        <div className="mt-1 font-mono text-body-lg text-muted">
          /
          {word.phonemes.map((p, i) => (
            <span key={i} className={cx(p === word.focusPhoneme && 'rounded-control bg-accent/15 px-0.5 text-accent')}>
              {p}
            </span>
          ))}
          /
        </div>
        {word.cue && <p className="mt-2 text-body text-muted">{word.cue}</p>}
        {showModel && (
          <div className="mt-3 flex justify-center gap-2">
            <Button icon={<Volume2 className="size-4" />} onClick={() => speak(word.word)}>
              Nghe
            </Button>
            <Button
              variant="ghost"
              icon={<Turtle className="size-4" />}
              onClick={() => speak(word.word, { rate: 0.6 })}
            >
              Chậm
            </Button>
          </div>
        )}
        <div className="mt-3">
          <RecordStatus
            phase={rec.phase}
            elapsedSec={rec.elapsedSec}
            maxSeconds={8}
            action={recUrl ? 'Ghi lại' : undefined}
          />
        </div>
      </Card>

      <MicNotice state={rec.blocked} />
      {error && <Notice tone="warning">{error}</Notice>}

      {recUrl && (
        <Card className="space-y-3">
          {res?.estimate ? (
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <span className="text-body font-semibold">Âm AI nghĩ bạn đã phát ra</span>
                <span className="ml-auto font-mono text-body">{Math.round(res.estimate.score * 100)}%</span>
              </div>
              <AlignmentView alignment={res.estimate.alignment} />
              <p className="text-body text-muted">
                Nhận dạng là: “{res.estimate.transcript || '…'}” ·{' '}
                <span className="font-mono">/{res.estimate.heardIpa}/</span>
                {res.estimate.confidence === 'low' && <span className="ml-1 text-faint">(độ tin cậy thấp)</span>}
              </p>
              {res.estimate.tipVi && (
                <p className="flex gap-1.5 text-body">
                  <Lightbulb className="mt-0.5 size-4 shrink-0 text-warning" />
                  {res.estimate.tipVi}
                </p>
              )}
            </div>
          ) : res?.method === 'self' ? (
            <p className="text-body text-muted">Tự đánh giá (ước lượng thô).</p>
          ) : (
            !busy && (
              <div className="space-y-2">
                <p className="text-body text-muted">Nghe lại bản ghi và âm mẫu, rồi tự đánh giá:</p>
                <div className="grid grid-cols-3 gap-2">
                  <Button
                    size="sm"
                    variant="success"
                    icon={<ThumbsUp className="size-4" />}
                    onClick={() => selfRate(1)}
                  >
                    Giống
                  </Button>
                  <Button size="sm" onClick={() => selfRate(0.6)}>
                    Gần đúng
                  </Button>
                  <Button
                    size="sm"
                    variant="danger"
                    icon={<ThumbsDown className="size-4" />}
                    onClick={() => selfRate(0.2)}
                  >
                    Chưa
                  </Button>
                </div>
                {!showModel && (
                  <Button
                    size="sm"
                    variant="ghost"
                    icon={<Volume2 className="size-4" />}
                    onClick={() => speak(word.word)}
                  >
                    Nghe âm mẫu
                  </Button>
                )}
              </div>
            )
          )}
          <TakePlayback url={recUrl} model={showModel ? word.word : null} />
        </Card>
      )}

      <SectionTitle>Các từ trong bài</SectionTitle>
      <div className="flex flex-wrap gap-1.5">
        {view.words.map((w, i) => (
          <span
            key={`${w.word}-${i}`}
            className={cx(
              'rounded-control border px-2.5 py-1 text-body',
              i === idx
                ? 'border-accent text-accent'
                : results[i]
                  ? (results[i]?.score ?? 0) >= view.passScore
                    ? 'border-success/40 text-success'
                    : 'border-warning/40 text-warning'
                  : 'border-line text-muted',
            )}
          >
            {w.word}
          </span>
        ))}
      </div>
      <AiNote />

      <BottomBar>
        <RecordAction
          className="flex-1"
          phase={rec.phase}
          elapsedSec={rec.elapsedSec}
          blocked={rec.blocked}
          again={!!recUrl}
          primary={!res}
          onClick={rec.toggle}
        />
        {res ? (
          <Button
            variant="primary"
            className="flex-1"
            icon={res.score >= view.passScore ? <CheckCircle2 className="size-4" /> : <ArrowRight className="size-4" />}
            disabled={rec.phase !== 'idle'}
            onClick={next}
          >
            {idx < view.words.length - 1 ? 'Từ tiếp' : 'Hoàn thành'}
          </Button>
        ) : (
          <Button
            variant="ghost"
            className="flex-1"
            disabled={rec.phase !== 'idle'}
            onClick={() => {
              selfRate(0)
              next()
            }}
          >
            Bỏ qua
          </Button>
        )}
      </BottomBar>
    </div>
  )
}

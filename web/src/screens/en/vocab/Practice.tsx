// Luyện nhanh với từ đã lưu (PracticePanel của desktop): chính tả, trắc nghiệm nghĩa, điền từ, nghe chọn
// Luyện tập không đổi lịch ôn, giống desktop
import {
  ArrowRight,
  Ear,
  Keyboard,
  ListChecks,
  Puzzle,
  RotateCcw,
  Trophy,
  Volume2,
  type LucideIcon,
} from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  buildListeningMcq,
  buildMeaningMcq,
  gradeSpelling,
  letterHint,
  pickCloze,
  pickPracticeSet,
  type Cloze,
  type Mcq,
  type SpellingGrade,
  type WordLike,
} from '@modules/vocabulary/renderer/lib/practice'
import { usePageTitle } from '../../../components/Page'
import { Button, Card, Chip, cx, Empty, Input, Notice, ProgressBar } from '../../../components/ui'
import { canSpeak, speak, useStopSpeechOnLeave } from '../../../lib/media'
import { DICTIONARY, vocabItems, type VocabItem } from '../../../lib/en-core/vocab'
import { useApp } from '../../../store'
import { BottomBar, SpeakButton } from './parts'

type Mode = 'spelling' | 'meaning' | 'cloze' | 'listening'

const MODES: { id: Mode; icon: LucideIcon; title: string; desc: string; audio?: boolean }[] = [
  { id: 'spelling', icon: Keyboard, title: 'Chính tả', desc: 'Nghe từ rồi gõ lại cho đúng.', audio: true },
  { id: 'meaning', icon: ListChecks, title: 'Trắc nghiệm nghĩa', desc: 'Chọn nghĩa tiếng Việt đúng.' },
  { id: 'cloze', icon: Puzzle, title: 'Điền từ vào câu', desc: 'Điền từ còn thiếu trong câu ví dụ.' },
  { id: 'listening', icon: Ear, title: 'Nghe và chọn', desc: 'Nghe và chọn đúng từ vừa nghe.', audio: true },
]

const ROUNDS = 10

type Round =
  | { mode: 'spelling'; item: VocabItem }
  | { mode: 'meaning' | 'listening'; item: VocabItem; mcq: Mcq }
  | { mode: 'cloze'; item: VocabItem; cloze: Cloze & { sentence: string } }

function buildRounds(mode: Mode, items: VocabItem[], pool: WordLike[]): Round[] {
  const out: Round[] = []
  for (const item of pickPracticeSet(items, Math.min(items.length, ROUNDS * 3))) {
    if (out.length >= ROUNDS) break
    if (mode === 'spelling') out.push({ mode, item })
    else if (mode === 'meaning') {
      const mcq = buildMeaningMcq(item, pool)
      if (mcq) out.push({ mode, item, mcq })
    } else if (mode === 'listening') {
      const mcq = buildListeningMcq(item, pool)
      if (mcq) out.push({ mode, item, mcq })
    } else {
      const cloze = pickCloze(item)
      if (cloze) out.push({ mode, item, cloze })
    }
  }
  return out
}

export default function VocabPractice() {
  const cache = useApp((s) => s.cache)
  const items = useMemo(() => vocabItems(cache, new Date()), [cache])
  const pool = useMemo<WordLike[]>(
    () => [...items, ...DICTIONARY.slice(0, 200).map((e) => ({ word: e.word, meaningVi: e.meaningVi }))],
    [items],
  )
  const [mode, setMode] = useState<Mode | null>(null)
  const [rounds, setRounds] = useState<Round[]>([])
  const [message, setMessage] = useState<string | null>(null)
  const [run, setRun] = useState(0)
  usePageTitle(mode ? (MODES.find((m) => m.id === mode)?.title ?? 'Luyện tập') : 'Luyện tập từ', {
    back: '/vocab',
    focus: !!mode,
  })
  useStopSpeechOnLeave()

  const start = (m: Mode) => {
    const r = buildRounds(m, items, pool)
    if (!r.length) {
      setMessage(
        m === 'cloze'
          ? 'Chưa có từ nào có câu ví dụ chứa chính từ đó. Hãy thêm ví dụ cho từ trước.'
          : 'Chưa đủ từ để tạo câu hỏi.',
      )
      return
    }
    setMessage(null)
    setMode(m)
    setRounds(r)
    setRun((x) => x + 1)
  }

  if (!items.length)
    return (
      <Empty
        icon={<Puzzle className="size-8" />}
        action={
          <Link to="/vocab/levels">
            <Button variant="primary">Thêm từ theo cấp độ</Button>
          </Link>
        }
      >
        Các bài luyện dùng từ trong kho từ của bạn. Hãy lưu vài từ trước.
      </Empty>
    )

  if (mode && rounds.length)
    return (
      <Session
        key={run}
        rounds={rounds}
        onExit={() => {
          setMode(null)
          setRounds([])
        }}
        onAgain={() => start(mode)}
      />
    )

  return (
    <div className="space-y-3">
      <p className="px-1 text-body text-muted">
        Luyện nhanh 10 câu với từ đã lưu (từ yếu được chọn trước). Luyện tập không thay đổi lịch ôn – hãy dùng phần ôn
        thẻ cho việc đó.
      </p>
      {MODES.map((m) => {
        const noAudio = m.audio && !canSpeak()
        return (
          <button
            key={m.id}
            type="button"
            disabled={noAudio}
            onClick={() => start(m.id)}
            className="flex w-full items-center gap-3 rounded-card border border-line bg-surface p-4 text-left shadow-card active:bg-surface-2 disabled:opacity-50"
          >
            <span className="flex size-12 shrink-0 items-center justify-center rounded-card bg-accent/15 text-accent">
              <m.icon className="size-6" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-semibold">{m.title}</span>
              <span className="block text-body text-muted">
                {noAudio ? 'Máy này chưa có giọng đọc tiếng Anh nên không dùng được.' : m.desc}
              </span>
            </span>
            <ArrowRight className="size-5 text-faint" />
          </button>
        )
      })}
      {message && <Notice tone="warning">{message}</Notice>}
    </div>
  )
}

function Session({ rounds, onExit, onAgain }: { rounds: Round[]; onExit: () => void; onAgain: () => void }) {
  const [index, setIndex] = useState(0)
  const [results, setResults] = useState<{ word: string; correct: boolean }[]>([])
  const [answered, setAnswered] = useState(false)
  const round = rounds[index]

  const record = (correct: boolean) => {
    if (answered || !round) return
    setAnswered(true)
    setResults((r) => [...r, { word: round.item.word, correct }])
  }
  const next = () => {
    setAnswered(false)
    setIndex((i) => i + 1)
  }

  if (!round) {
    const correct = results.filter((r) => r.correct).length
    const missed = results.filter((r) => !r.correct)
    return (
      <div className="space-y-3">
        <Card className="text-center">
          <Trophy className="mx-auto size-10 text-warning" />
          <h2 className="mt-2 font-display text-subtitle font-semibold">Hoàn thành luyện tập!</h2>
          <div className="mt-2 font-display text-display font-semibold">
            {correct}/{results.length}
          </div>
          <ProgressBar value={results.length ? correct / results.length : 0} tone="success" className="mt-3" />
          {missed.length > 0 && (
            <div className="mt-4">
              <div className="mb-2 text-caption font-semibold text-muted">Từ cần xem lại</div>
              <div className="flex flex-wrap justify-center gap-1.5">
                {missed.map((m, i) => (
                  <Chip key={`${m.word}-${i}`} tone="danger">
                    {m.word}
                  </Chip>
                ))}
              </div>
            </div>
          )}
        </Card>
        <BottomBar>
          <div className="grid grid-cols-2 gap-2">
            <Button size="lg" onClick={onExit}>
              Chế độ khác
            </Button>
            <Button variant="primary" size="lg" icon={<RotateCcw className="size-4" />} onClick={onAgain}>
              Luyện lại
            </Button>
          </div>
        </BottomBar>
      </div>
    )
  }

  return (
    <div className="flex min-h-[calc(100dvh-8rem)] flex-col">
      <div className="mb-3 flex items-center gap-3">
        <ProgressBar value={index / rounds.length} className="flex-1" />
        <span className="text-caption text-muted">
          {index + 1}/{rounds.length}
        </span>
      </div>
      <Card className="flex-1">
        {round.mode === 'spelling' && (
          <SpellingRound key={index} item={round.item} onResult={record} answered={answered} />
        )}
        {round.mode === 'cloze' && (
          <ClozeRound key={index} item={round.item} cloze={round.cloze} onResult={record} answered={answered} />
        )}
        {(round.mode === 'meaning' || round.mode === 'listening') && (
          <McqRound key={index} round={round} onResult={record} />
        )}
      </Card>
      {answered && (
        <BottomBar>
          <Button
            variant="primary"
            size="lg"
            className="w-full"
            icon={<ArrowRight className="size-5" />}
            onClick={next}
          >
            {index + 1 >= rounds.length ? 'Xem kết quả' : 'Câu tiếp'}
          </Button>
        </BottomBar>
      )}
    </div>
  )
}

function Feedback({ grade, expected }: { grade: SpellingGrade; expected: string }) {
  return (
    <p
      role="status"
      className={cx(
        'mt-3 text-body font-medium',
        grade === 'wrong' ? 'text-danger' : grade === 'close' ? 'text-warning' : 'text-success',
      )}
    >
      {grade === 'correct' && 'Chính xác!'}
      {grade === 'close' && `Gần đúng – sai một chút. Viết đúng: ${expected}`}
      {grade === 'wrong' && `Chưa đúng. Đáp án là “${expected}”.`}
    </p>
  )
}

function BigSpeak({ text, label }: { text: string; label: string }) {
  return (
    <button
      type="button"
      onClick={() => speak(text)}
      aria-label={label}
      className="mx-auto flex size-20 items-center justify-center rounded-full bg-accent text-accent-ink shadow-card active:opacity-80"
    >
      <Volume2 className="size-9" />
    </button>
  )
}

function AnswerInput({
  value,
  setValue,
  onCheck,
  disabled,
  label,
}: {
  value: string
  setValue: (v: string) => void
  onCheck: () => void
  disabled: boolean
  label: string
}) {
  return (
    <form
      className="mt-3 flex gap-2"
      onSubmit={(e) => {
        e.preventDefault()
        onCheck()
      }}
    >
      <Input
        value={value}
        disabled={disabled}
        onChange={(e) => setValue(e.target.value)}
        autoComplete="off"
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        aria-label={label}
        className="text-center text-body-lg"
      />
      <Button type="submit" variant="primary" disabled={disabled || !value.trim()}>
        Kiểm tra
      </Button>
    </form>
  )
}

function SpellingRound({
  item,
  onResult,
  answered,
}: {
  item: VocabItem
  onResult: (ok: boolean) => void
  answered: boolean
}) {
  const [value, setValue] = useState('')
  const [hint, setHint] = useState(false)
  const [grade, setGrade] = useState<SpellingGrade | null>(null)
  useEffect(() => {
    speak(item.word)
  }, [item.word])
  const check = () => {
    if (answered || !value.trim()) return
    const g = gradeSpelling(item.word, value)
    setGrade(g)
    onResult(g !== 'wrong')
    if (g !== 'correct') speak(item.word)
  }
  return (
    <div className="text-center">
      <div className="mb-4 text-body text-muted">Nghe và gõ lại từ</div>
      <BigSpeak text={item.word} label="Phát âm từ" />
      {item.meaningVi && <p className="mt-4 text-body text-muted">Nghĩa: {item.meaningVi}</p>}
      <div className="mt-2 min-h-6 font-mono text-body tracking-widest text-faint">{hint && letterHint(item.word)}</div>
      <AnswerInput value={value} setValue={setValue} onCheck={check} disabled={answered} label="Câu trả lời" />
      {!answered && (
        <Button variant="ghost" className="mt-2" onClick={() => setHint(true)} disabled={hint}>
          Gợi ý chữ cái
        </Button>
      )}
      {grade && <Feedback grade={grade} expected={item.word} />}
    </div>
  )
}

function ClozeRound({
  item,
  cloze,
  onResult,
  answered,
}: {
  item: VocabItem
  cloze: Cloze & { sentence: string }
  onResult: (ok: boolean) => void
  answered: boolean
}) {
  const [value, setValue] = useState('')
  const [grade, setGrade] = useState<SpellingGrade | null>(null)
  const check = () => {
    if (answered || !value.trim()) return
    let g = gradeSpelling(cloze.answer, value)
    // Dạng gốc của chỗ trống biến thể coi như gần đúng
    if (g === 'wrong' && gradeSpelling(item.word, value) === 'correct') g = 'close'
    setGrade(g)
    onResult(g !== 'wrong')
  }
  return (
    <div>
      <div className="text-body text-muted">Điền từ thích hợp vào chỗ trống</div>
      <p className="mt-3 text-body-lg leading-relaxed">
        {cloze.before}
        <span
          className={cx(
            'mx-1 inline-block min-w-20 border-b-2 px-1 text-center font-semibold',
            grade ? (grade === 'wrong' ? 'border-danger text-danger' : 'border-success text-success') : 'border-accent',
          )}
        >
          {grade ? cloze.answer : ' '}
        </span>
        {cloze.after}
      </p>
      <p className="mt-2 text-body text-muted">
        Gợi ý: {item.meaningVi || item.meaningEn} · {letterHint(cloze.answer).split(' ')[0]}…
      </p>
      <AnswerInput value={value} setValue={setValue} onCheck={check} disabled={answered} label="Từ còn thiếu" />
      {grade && (
        <div className="flex items-center gap-2">
          <div className="flex-1">
            <Feedback grade={grade} expected={cloze.answer} />
          </div>
          <SpeakButton text={cloze.sentence} label="Nghe cả câu" />
        </div>
      )}
    </div>
  )
}

function McqRound({ round, onResult }: { round: Extract<Round, { mcq: Mcq }>; onResult: (ok: boolean) => void }) {
  const [choice, setChoice] = useState<number | null>(null)
  const listening = round.mode === 'listening'
  useEffect(() => {
    if (listening) speak(round.item.word)
  }, [listening, round.item.word])
  const pick = (i: number) => {
    if (choice !== null) return
    setChoice(i)
    onResult(i === round.mcq.answerIndex)
    if (!listening) speak(round.item.word)
  }
  return (
    <div>
      {listening ? (
        <>
          <div className="mb-4 text-center text-body text-muted">Bạn vừa nghe từ nào?</div>
          <BigSpeak text={round.item.word} label="Nghe lại" />
        </>
      ) : (
        <div className="text-center">
          <div className="text-body text-muted">Nghĩa của từ này là gì?</div>
          <div className="mt-2 font-display text-title font-semibold">{round.item.word}</div>
        </div>
      )}
      <div className="mt-5 space-y-2">
        {round.mcq.options.map((o, i) => {
          const right = choice !== null && i === round.mcq.answerIndex
          const wrong = choice === i && i !== round.mcq.answerIndex
          return (
            <button
              key={`${o}-${i}`}
              type="button"
              onClick={() => pick(i)}
              disabled={choice !== null}
              className={cx(
                'flex min-h-12 w-full items-center rounded-card border px-4 py-2 text-left text-body-lg',
                right
                  ? 'border-success bg-success/10'
                  : wrong
                    ? 'border-danger bg-danger/10'
                    : 'border-line bg-surface-2',
              )}
            >
              {o}
            </button>
          )
        })}
      </div>
      {choice !== null && (
        <p className="mt-3 text-body text-muted">
          {listening
            ? `${round.item.word}${round.item.meaningVi ? ` – ${round.item.meaningVi}` : ''}`
            : (round.item.examples[0] ?? round.item.meaningEn)}
        </p>
      )}
    </div>
  )
}

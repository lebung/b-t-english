// Widget học dùng chung: nút TTS, tra từ khi bấm, lưu từ, ghi âm, quiz, nhãn AI ước lượng
import { AnimatePresence, motion } from 'framer-motion'
import { BookmarkPlus, Check, Heart, Loader2, Mic, Play, Sparkles, Square, Volume2, X } from 'lucide-react'
import {
  Fragment,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from 'react'
import { useNavigate } from 'react-router-dom'
import { optionOrder } from '@core/shuffle'
import type { Question } from '@shared/content'
import type { DictionaryResult, ModuleId } from '@shared/types'
import { useL } from '../../i18n'
import { api, toApiError } from '../../lib/api'
import { speak, stopSpeaking, useRecorder, type Accent, type Recording } from '../../lib/audio'
import { posLabel } from '../../lib/displayText'
import { useApp, useLang } from '../../lib/store'
import { Badge, Button, cx, IconButton, Spinner, useEscapeLayer } from '../ui'
import { markSaved } from './savedMark'

// Hành động của trang số liệu khi chưa có dữ liệu (PLAN UX 3.7): mở Hôm nay, nơi có bài nên học trước
export function FirstStudyButton({ variant = 'primary' }: { variant?: 'primary' | 'secondary' }) {
  const L = useL()
  const navigate = useNavigate()
  return (
    <Button
      variant={variant}
      icon={<Play className="size-4" />}
      onClick={() => navigate('/')}
      data-testid="first-study"
    >
      {L('Study your first 5 minutes', 'Học 5 phút đầu tiên')}
    </Button>
  )
}

// Nút đọc văn bản bằng TTS
export function SpeakButton({
  text,
  accent,
  rate,
  label,
  size = 'icon',
  gender,
}: {
  text: string
  accent?: Accent
  rate?: number
  label?: string
  size?: 'icon' | 'sm'
  gender?: 'female' | 'male'
}) {
  const L = useL()
  const [playing, setPlaying] = useState(false)
  // Bấm để đọc hoặc dừng
  const onClick = async (e: React.MouseEvent) => {
    e.stopPropagation()
    if (playing) {
      stopSpeaking()
      setPlaying(false)
      return
    }
    setPlaying(true)
    await speak(text, { accent, rate, gender })
    setPlaying(false)
  }
  if (size === 'sm')
    return (
      <Button
        size="sm"
        variant="secondary"
        onClick={onClick}
        icon={playing ? <Square className="size-3.5" /> : <Volume2 className="size-4" />}
      >
        {label ?? L('Listen', 'Nghe')}
      </Button>
    )
  return (
    <IconButton label={label ?? L('Listen', 'Nghe')} onClick={onClick} className={playing ? 'text-accent' : undefined}>
      {playing ? <Square className="size-4" /> : <Volume2 className="size-4" />}
    </IconButton>
  )
}

// Nhãn cho biết nội dung là ước lượng của AI
export function AiBadge({ estimated = true }: { estimated?: boolean }) {
  const L = useL()
  return (
    <Badge tone="info" className="whitespace-nowrap">
      <Sparkles className="size-3" />
      {estimated ? L('AI estimate', 'AI ước lượng') : 'AI'}
    </Badge>
  )
}

export interface WordSeed {
  word: string
  ipa?: string
  pos?: string
  meaningVi?: string
  meaningEn?: string
  example?: string
  context?: string
  topic?: string
  cefr?: DictionaryResult['entry']['cefr']
}

// Nút lưu từ vào sổ từ
export function SaveWordButton({
  seed,
  sourceModule,
  sourceRef,
  compact,
}: {
  seed: WordSeed
  sourceModule: ModuleId | 'manual' | 'dictionary'
  sourceRef?: string
  compact?: boolean
}) {
  const L = useL()
  const toast = useApp((s) => s.toast)
  const refreshGame = useApp((s) => s.refreshGame)
  const [state, setState] = useState<'idle' | 'saving' | 'saved'>('idle')
  // Lưu từ kèm nghĩa và ví dụ
  const save = async (e: React.MouseEvent) => {
    e.stopPropagation()
    setState('saving')
    try {
      const res = await api('vocab:save', {
        word: seed.word,
        ipa: seed.ipa,
        pos: seed.pos,
        meaningVi: seed.meaningVi,
        meaningEn: seed.meaningEn,
        examples: seed.example ? [seed.example] : [],
        context: seed.context,
        topic: seed.topic,
        cefr: seed.cefr ?? null,
        sourceModule,
        sourceRef,
      })
      setState('saved')
      toast({
        kind: 'success',
        title: res.created
          ? L(`Saved “${seed.word}”`, `Đã lưu “${seed.word}”`)
          : L(`“${seed.word}” is already in your word bank`, `“${seed.word}” đã có trong kho từ`),
      })
      void refreshGame()
    } catch (err) {
      setState('idle')
      toast({ kind: 'error', title: toApiError(err).message })
    }
  }
  if (compact)
    return (
      <IconButton label={L('Save word', 'Lưu từ')} onClick={save} disabled={state !== 'idle'}>
        {state === 'saving' ? (
          <Loader2 className="size-4 animate-spin" />
        ) : state === 'saved' ? (
          <Check className="size-4 text-success" />
        ) : (
          <BookmarkPlus className="size-4" />
        )}
      </IconButton>
    )
  return (
    <Button
      size="sm"
      variant={state === 'saved' ? 'success' : 'secondary'}
      loading={state === 'saving'}
      disabled={state === 'saved'}
      onClick={save}
      icon={state === 'saved' ? <Check className="size-4" /> : <BookmarkPlus className="size-4" />}
    >
      {state === 'saved' ? L('Saved', 'Đã lưu') : L('Save word', 'Lưu từ')}
    </Button>
  )
}

// Popover tra từ khi bấm (offline trước, AI theo yêu cầu)
export function WordPopover({
  word,
  context,
  sourceModule,
  sourceRef,
  glossary,
  onClose,
  accent,
}: {
  word: string
  context?: string
  sourceModule: ModuleId
  sourceRef?: string
  glossary?: WordSeed[]
  onClose: () => void
  accent?: Accent
}) {
  const L = useL()
  const lang = useLang()
  const [result, setResult] = useState<DictionaryResult | null | undefined>(undefined)
  const [aiLoading, setAiLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const local = glossary?.find((g) => g.word.toLowerCase() === word.toLowerCase())

  // Tra từ khi popover mở
  useEffect(() => {
    let alive = true
    setResult(undefined)
    if (local) return
    api('vocab:lookup', { word, context })
      .then((r) => alive && setResult(r))
      .catch(() => alive && setResult(null))
    return () => {
      alive = false
    }
  }, [word, context, local])

  // Xin AI giải thích từ
  const askAi = async () => {
    setAiLoading(true)
    setError(null)
    try {
      setResult(await api('vocab:lookup', { word, context, useAi: true }))
    } catch (err) {
      setError(toApiError(err).message)
    } finally {
      setAiLoading(false)
    }
  }

  const entry: WordSeed | null =
    local ??
    (result
      ? {
          word: result.entry.word,
          ipa: result.entry.ipa,
          pos: result.entry.pos,
          meaningVi: result.entry.meaningVi,
          meaningEn: result.entry.meaningEn,
          example: result.entry.example,
          cefr: result.entry.cefr,
        }
      : null)

  return (
    // Thẻ nằm trong đoạn văn <p> nên chỉ dùng <span> (block/flex) cho HTML hợp lệ
    <motion.span
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      role="dialog"
      aria-label={entry?.word ?? word}
      className="block w-80 rounded-card border border-line-strong bg-surface p-4 text-left shadow-card"
      onClick={(e) => e.stopPropagation()}
    >
      <span className="flex items-start justify-between gap-2">
        <span className="block">
          <span className="block font-display text-subtitle font-semibold">{entry?.word ?? word}</span>
          {entry?.ipa && (
            <span className="block font-mono text-body text-muted">
              {entry.ipa} {entry.pos && <span className="italic">· {posLabel(entry.pos, lang)}</span>}
            </span>
          )}
        </span>
        <span className="flex">
          <SpeakButton text={entry?.word ?? word} accent={accent} />
          <IconButton label={L('Close', 'Đóng')} onClick={onClose}>
            <X className="size-4" />
          </IconButton>
        </span>
      </span>
      {result === undefined && !local ? (
        <span className="block py-4">
          <Spinner />
        </span>
      ) : entry ? (
        <span className="block mt-3 space-y-2 text-body">
          {entry.meaningVi && <span className="block font-medium">{entry.meaningVi}</span>}
          {entry.meaningEn && <span className="block text-muted">{entry.meaningEn}</span>}
          {entry.example && (
            <span className="block border-l-2 border-accent/50 pl-2 text-muted italic">{entry.example}</span>
          )}
          {result?.source === 'ai' && <AiBadge estimated={false} />}
        </span>
      ) : (
        <span className="block mt-3 text-body text-muted">
          {L('Not in the offline dictionary.', 'Chưa có trong từ điển trên máy.')}
        </span>
      )}
      {error && <span className="block mt-2 text-caption text-danger">{error}</span>}
      <span className="mt-4 flex flex-wrap gap-2">
        <SaveWordButton
          seed={{ ...(entry ?? { word }), context: context ?? entry?.context }}
          sourceModule={sourceModule}
          sourceRef={sourceRef}
        />
        {result?.source !== 'ai' && (
          <Button size="sm" variant="ghost" loading={aiLoading} onClick={askAi} icon={<Sparkles className="size-4" />}>
            {L('Explain with AI', 'Giải thích bằng AI')}
          </Button>
        )}
      </span>
    </motion.span>
  )
}

const TOKEN_RE = /([A-Za-z][A-Za-z'’-]*)/g

// Hiện văn bản tiếng Anh mà từng từ bấm được để tra từ điển
export function InteractiveText({
  text,
  sourceModule,
  sourceRef,
  glossary,
  className,
  accent,
  savedWords,
}: {
  text: string
  sourceModule: ModuleId
  sourceRef?: string
  glossary?: WordSeed[]
  className?: string
  accent?: Accent
  savedWords?: Set<string>
}) {
  const [open, setOpen] = useState<{ word: string; key: number } | null>(null)
  const glossarySet = useMemo(() => new Set((glossary ?? []).map((g) => g.word.toLowerCase())), [glossary])
  const parts = useMemo(() => text.split(TOKEN_RE), [text])
  const wrapRef = useRef<HTMLSpanElement>(null)
  const popRef = useRef<HTMLSpanElement>(null)
  // Bảng nghĩa mở dưới từ, canh trái theo từ; từ sát mép phải thì dời sang trái cho vừa vùng nội dung (không tràn ngang)
  useLayoutEffect(() => {
    const el = popRef.current
    if (!open || !el) return
    el.style.transform = ''
    const r = el.getBoundingClientRect()
    // Mép phải là vùng nội dung (clientWidth, không tính thanh cuộn) của khung cuộn chính
    const box = document.getElementById('main-scroll') ?? document.documentElement
    const left = box.getBoundingClientRect().left + box.clientLeft
    const over = r.right - (left + box.clientWidth - 8)
    if (over > 0) el.style.transform = `translateX(-${Math.ceil(Math.min(over, Math.max(0, r.left - left - 8)))}px)`
  }, [open])
  // Bấm ra ngoài thì đóng popover
  useEffect(() => {
    if (!open) return
    const close = (e: MouseEvent) => !wrapRef.current?.contains(e.target as Node) && setOpen(null)
    window.addEventListener('mousedown', close)
    return () => window.removeEventListener('mousedown', close)
  }, [open])
  // Lấy câu chứa từ được bấm
  const sentenceOf = (idx: number) => {
    const before = parts.slice(0, idx).join('')
    const after = parts.slice(idx).join('')
    const start =
      Math.max(before.lastIndexOf('. '), before.lastIndexOf('? '), before.lastIndexOf('! '), before.lastIndexOf('\n')) +
      1
    const endRel = after.search(/[.?!]\s|\n|$/)
    return (before.slice(start) + after.slice(0, endRel + 1)).trim()
  }
  // Tra từ bằng bàn phím (d-en-receptive-11): mỗi đoạn một điểm Tab (roving tabindex), ←/→ sang từ, Enter/Space mở nghĩa
  const firstToken = parts.length > 1 ? 1 : -1
  const [focusIdx, setFocusIdx] = useState(firstToken)
  const tabIdx = focusIdx > 0 && focusIdx < parts.length ? focusIdx : firstToken
  const toggle = (i: number, p: string) => setOpen(open?.key === i ? null : { word: p.replace(/[’']s$/, ''), key: i })
  // Esc đóng bảng nghĩa và trả focus về từ vừa tra
  useEscapeLayer(!!open, () => {
    const k = open?.key
    setOpen(null)
    if (k !== undefined) wrapRef.current?.querySelector<HTMLElement>(`[data-token="${k}"]`)?.focus()
  })
  const onTokenKey = (e: KeyboardEvent<HTMLSpanElement>, i: number, p: string) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      e.stopPropagation()
      toggle(i, p)
      return
    }
    const step = e.key === 'ArrowRight' ? 2 : e.key === 'ArrowLeft' ? -2 : 0
    if (!step) return
    const next = i + step
    if (next < 1 || next >= parts.length) return
    e.preventDefault()
    setFocusIdx(next)
    wrapRef.current?.querySelector<HTMLElement>(`[data-token="${next}"]`)?.focus()
  }
  return (
    <span ref={wrapRef} className={className}>
      {parts.map((p, i) => {
        if (i % 2 === 0) return <Fragment key={i}>{p}</Fragment>
        const lower = p.toLowerCase().replace(/[’']s$/, '')
        return (
          <span key={i} className="relative inline">
            <span
              role="button"
              tabIndex={i === tabIdx ? 0 : -1}
              data-token={i}
              onClick={() => {
                setFocusIdx(i)
                toggle(i, p)
              }}
              onKeyDown={(e) => onTokenKey(e, i, p)}
              className={cx(
                'word-token',
                glossarySet.has(lower) && 'font-semibold text-accent',
                markSaved(lower, savedWords) && 'word-saved',
              )}
            >
              {p}
            </span>
            <AnimatePresence>
              {open?.key === i && (
                <span ref={popRef} className="absolute top-full left-0 z-40 mt-2 block">
                  <WordPopover
                    word={open.word}
                    context={sentenceOf(i)}
                    sourceModule={sourceModule}
                    sourceRef={sourceRef}
                    glossary={glossary}
                    accent={accent}
                    onClose={() => setOpen(null)}
                  />
                </span>
              )}
            </AnimatePresence>
          </span>
        )
      })}
    </span>
  )
}

// Nút yêu thích dùng chung
export function FavoriteButton({ kind, refId, title }: { kind: string; refId: string; title: string }) {
  const L = useL()
  const [fav, setFav] = useState(false)
  useEffect(() => {
    api('library:isFavorite', { kind, ref: refId }).then(setFav, () => undefined)
  }, [kind, refId])
  return (
    <IconButton
      label={fav ? L('Remove from favorites', 'Bỏ yêu thích') : L('Add to favorites', 'Thêm vào yêu thích')}
      onClick={async (e) => {
        e.stopPropagation()
        setFav(await api('library:toggleFavorite', { kind, ref: refId, title }))
      }}
    >
      <Heart className={cx('size-4', fav && 'fill-danger text-danger')} />
    </IconButton>
  )
}

// Nút ghi âm
export function RecordButton({
  onRecorded,
  maxSeconds = 120,
  disabled,
  label,
}: {
  onRecorded: (rec: Recording) => void
  maxSeconds?: number
  disabled?: boolean
  label?: string
}) {
  const L = useL()
  const rec = useRecorder(maxSeconds, (r) => r && onRecorded(r))
  const recording = rec.state === 'recording'
  const toggle = async () => {
    if (recording) {
      const r = await rec.stop()
      if (r) onRecorded(r)
    } else await rec.start()
  }
  return (
    <div className="flex flex-col items-center gap-2">
      <button
        onClick={toggle}
        disabled={disabled || rec.state === 'processing' || rec.state === 'requesting'}
        aria-label={recording ? L('Stop recording', 'Dừng ghi âm') : (label ?? L('Start recording', 'Bắt đầu ghi âm'))}
        className={cx(
          'relative flex size-20 items-center justify-center rounded-full shadow-card transition disabled:opacity-50',
          // Icon trên nền nhấn dùng accent-ink; nền đỏ đang ghi dùng màu nền trang (tối trên đỏ hồng, sáng trên đỏ đậm)
          recording ? 'bg-danger text-bg' : 'bg-accent text-accent-ink',
        )}
      >
        {recording && (
          <span
            className="absolute inset-0 rounded-full bg-danger/40"
            style={{ transform: `scale(${1 + rec.level * 0.6})`, transition: 'transform 80ms' }}
          />
        )}
        <span className="relative">
          {rec.state === 'processing' ? (
            <Loader2 className="size-8 animate-spin" />
          ) : recording ? (
            <Square className="size-7" />
          ) : (
            <Mic className="size-8" />
          )}
        </span>
      </button>
      <div className="text-caption text-muted tabular-nums">
        {recording
          ? `${Math.floor(rec.elapsed)}s / ${maxSeconds}s`
          : rec.state === 'processing'
            ? L('Processing…', 'Đang xử lý…')
            : (label ?? L('Tap to speak', 'Nhấn để nói'))}
      </div>
      {rec.error && <p className="max-w-sm text-center text-caption text-danger">{rec.error}</p>}
    </div>
  )
}

// Một câu hỏi trắc nghiệm
export function QuizQuestion({
  q,
  index,
  onAnswer,
  answered,
  showVietnameseHint,
  shuffle = true,
}: {
  q: Question
  index?: number
  /** `choice` luôn là chỉ số trong q.options dù hiển thị thứ tự nào */
  onAnswer: (choice: number, correct: boolean) => void
  answered?: number | null
  showVietnameseHint?: ReactNode
  /** Xáo đáp án; bộ có thứ tự (True/False/Not Given) giữ nguyên */
  shuffle?: boolean
}) {
  const L = useL()
  const done = answered !== undefined && answered !== null
  const optionsKey = JSON.stringify(q.options)
  // eslint-disable-next-line react-hooks/exhaustive-deps -- reshuffle only when the options themselves change
  const order = useMemo(() => (shuffle ? optionOrder(q.options) : q.options.map((_, i) => i)), [optionsKey, shuffle])
  return (
    <div className="rounded-card border border-line bg-surface-2 p-4">
      <p className="mb-3 font-medium">
        {index !== undefined && <span className="mr-2 text-muted">{index + 1}.</span>}
        {q.prompt}
      </p>
      <div className="grid gap-2">
        {order.map((i) => {
          const opt = q.options[i]
          const isCorrect = i === q.answerIndex
          const chosen = answered === i
          return (
            <button
              key={i}
              disabled={done}
              onClick={() => onAnswer(i, isCorrect)}
              className={cx(
                'rounded-card border px-3 py-2 text-left text-body transition',
                !done && 'border-line hover:border-accent hover:bg-surface-3',
                done && isCorrect && 'border-success/50 bg-success/10 text-success',
                done && chosen && !isCorrect && 'border-danger/50 bg-danger/10 text-danger',
                done && !chosen && !isCorrect && 'border-line opacity-60',
              )}
            >
              {opt}
            </button>
          )
        })}
      </div>
      {done && (
        <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="mt-3 text-body text-muted">
          <span className={answered === q.answerIndex ? 'text-success' : 'text-danger'}>
            {answered === q.answerIndex ? L('Correct! ', 'Chính xác! ') : L('Not quite. ', 'Chưa đúng. ')}
          </span>
          {q.explanation}
          {showVietnameseHint}
        </motion.p>
      )}
    </div>
  )
}

// Chế độ tập trung (PLAN 2.1): khung màn làm bài và hộp thoại Thoát
export { FOCUS_EXIT_TEXT, FocusExitDialog, FocusLayout, type FocusExitOptions } from './FocusLayout'

// Bộ dựng màn làm bài (PLAN 2.5): thanh trạng thái, lưới câu, phương án, hàng nút đáy, phím tắt; lưới xem lại (2.6)
export {
  EXAM_TEXT,
  ExamHeader,
  ExamNavBar,
  ExamSubmitSummary,
  ExamTimer,
  fmtClock,
  OptionList,
  QuestionNavigator,
  ReadSizePicker,
  REVIEW_TEXT,
  ReviewNavigator,
  useExamKeys,
  type ExamKeyHandlers,
  type NavigatorItem,
  type OptionItem,
  type ReviewNavItem,
  type ReviewState,
} from './ExamKit'

// Khối "Việc tiếp theo" và dải số liệu một dòng (PLAN 2.2): một nút chính mỗi màn, số liệu sau việc cần làm
export { NextStepCard, type NextStepAction, type NextStepCardProps, type NextStepLink } from './NextStepCard'
export {
  StageCard,
  type StageAction,
  type StageCardProps,
  type StageLeg,
  type StageLink,
} from './StageCard'
export { NEXT_STEP_ORDER, NEXT_STEP_TEXT, pickNextStep, type NextStepKind } from './nextStep'
export { StatStrip, type StatStripItem } from './StatStrip'
export { SplitPane, SPLIT_MAX, SPLIT_MIN, readSplitRatio } from './SplitPane'
export { PlayRecordingButton, SpeakChip } from './Recording'

// Bài đọc dài (PLAN 2.9): mục lục gập được, tiến độ đọc, nhớ chỗ đọc, nút dính đáy, khối cuối bài
export { ReadingLayout, type ReadingLayoutProps, type ReadingSection } from './ReadingLayout'
export {
  lastReading,
  loadReadingPos,
  READING_TEXT,
  readingScope,
  saveReadingPos,
  shouldOfferResume,
  type ReadingPos,
} from './reading'

// Thư viện các phòng kỹ năng (PLAN UX 4.5): đầu trang, thẻ Làm tiếp / Gợi ý, thẻ bài luyện chung, luật chọn bài
export { ContinueCard, LibraryCard, LibraryHeader, type CardStatus, type ContinueMore } from './Library'
export {
  aboveLevel,
  continueLabel,
  filterLabel,
  LIBRARY_TEXT,
  pickLibraryItems,
  topicLabel,
  type LibraryEntry,
  type LibraryPick,
} from './libraryPick'
export { FUNCTION_WORDS, hasMarkedWord, markSaved } from './savedMark'

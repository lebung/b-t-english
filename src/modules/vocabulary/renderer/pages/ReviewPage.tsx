// Ôn thẻ FSRS: thẻ đến hạn, lật bằng Space, chấm 1–4, đo thời gian, tổng kết phiên
import { AnimatePresence, motion } from 'framer-motion'
import { ArrowLeft, BookOpen, CalendarDays, Clock, PartyPopper, Plus, RotateCcw, Volume2 } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import type { DueCard } from '@shared/types'
import { SpeakButton } from '@/components/learning'
import {
  Badge,
  Button,
  CefrBadge,
  cx,
  EmptyState,
  ErrorState,
  Kbd,
  LoadingBlock,
  ProgressBar,
  StatTile,
  Toggle,
} from '@/components/ui'
import { useFormat, useL, useTx } from '@/i18n'
import { api, toApiError, useApi } from '@/lib/api'
import { speak, stopSpeaking } from '@/lib/audio'
import { formatIntervalLabel } from '@/lib/displayText'
import { posLabel } from '@/lib/displayText'
import { useApp, useLang } from '@/lib/store'
import { RATINGS, readPref, SOURCE_LABEL, writePref } from '../lib/labels'
import { Highlight } from '../components/bits'

interface Rated {
  id: number
  word: string
  rating: 1 | 2 | 3 | 4
  ms: number
}

// Trang ôn thẻ FSRS
export default function ReviewPage() {
  const L = useL()
  const navigate = useNavigate()
  const [session, setSession] = useState(0)
  // `?source=book:<id>:` chỉ ôn các từ đã lưu từ một sách
  const [params] = useSearchParams()
  const source = params.get('source')?.slice(0, 120) || undefined
  const sourceTitle = params.get('title')?.slice(0, 120) ?? ''
  const rawBack = params.get('back') ?? ''
  const back = rawBack.startsWith('/') && !rawBack.startsWith('//') ? rawBack : null
  const due = useApi('vocab:due', source ? { limit: 100, source } : { limit: 100 }, [session, source])
  const [index, setIndex] = useState(0)
  const [flipped, setFlipped] = useState(false)
  const [results, setResults] = useState<Rated[]>([])
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [autoSpeak, setAutoSpeak] = useState(() => readPref('autoSpeak', '1') === '1')
  const shownAt = useRef(Date.now())

  const cards = due.data ?? []
  const card: DueCard | undefined = cards[index]
  const finished = !!due.data && cards.length > 0 && index >= cards.length

  // Thẻ mới: đặt lại đồng hồ và đọc nếu bật
  useEffect(() => {
    if (!card) return
    shownAt.current = Date.now()
    setFlipped(false)
    if (autoSpeak) void speak(card.word)
    return () => stopSpeaking()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [card?.id])

  // Chấm thẻ hiện tại rồi chuyển thẻ kế
  const rate = useCallback(
    async (rating: 1 | 2 | 3 | 4) => {
      if (!card || !flipped || submitting) return
      setSubmitting(true)
      setError(null)
      const ms = Math.min(3_600_000, Date.now() - shownAt.current)
      try {
        await api('vocab:review', { id: card.id, rating, durationMs: ms })
        setResults((r) => [...r, { id: card.id, word: card.word, rating, ms }])
        // Lật lại cùng lượt render với đổi chỉ số, kẻo thẻ sau lộ đáp án một khung hình
        setFlipped(false)
        setIndex((i) => i + 1)
        void useApp.getState().refreshGame()
      } catch (err) {
        const e = toApiError(err)
        if (e.code === 'not_found') {
          // Từ đã bị xóa nơi khác: bỏ qua và đi tiếp
          useApp.getState().toast({
            kind: 'info',
            title: L(`“${card.word}” was deleted – skipped`, `“${card.word}” đã bị xóa – bỏ qua`),
          })
          setFlipped(false)
          setIndex((i) => i + 1)
        } else setError(e.message)
      } finally {
        setSubmitting(false)
      }
    },
    [card, flipped, submitting, L],
  )

  useEffect(() => {
    // Phím tắt: Space lật thẻ, 1–4 chấm điểm
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement
      if (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable) return
      if (e.ctrlKey || e.metaKey || e.altKey) return
      if (e.key === ' ' || e.code === 'Space') {
        e.preventDefault()
        if (card) setFlipped(true)
      } else if (/^[1-4]$/.test(e.key) && flipped) {
        e.preventDefault()
        void rate(Number(e.key) as 1 | 2 | 3 | 4)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [card, flipped, rate])

  const restart = () => {
    setIndex(0)
    setResults([])
    setFlipped(false)
    setSession((s) => s + 1)
  }

  return (
    <div data-testid="page-vocabulary" data-view="review" className="max-w-page-reading">
      <div className="mb-5 flex items-center gap-3">
        <Button
          size="sm"
          variant="ghost"
          icon={<ArrowLeft className="size-4" />}
          onClick={() => navigate(back ?? '/vocabulary')}
        >
          {back ? L('Back', 'Quay lại') : L('Word bank', 'Kho từ')}
        </Button>
        <div className="flex-1">
          {cards.length > 0 && !finished && (
            <div className="flex items-center gap-3">
              <ProgressBar value={index} max={cards.length} className="flex-1" />
              <span className="text-body text-muted tabular-nums" data-testid="review-progress">
                {index + 1}/{cards.length}
              </span>
            </div>
          )}
        </div>
        <label className="flex items-center gap-2 text-body text-muted">
          <Volume2 className="size-4" />
          {L('Auto-speak', 'Tự đọc')}
          <Toggle
            checked={autoSpeak}
            label={L('Speak each word automatically', 'Tự động đọc mỗi từ')}
            onChange={(v) => {
              setAutoSpeak(v)
              writePref('autoSpeak', v ? '1' : '0')
            }}
          />
        </label>
      </div>

      {source && (
        <p
          className="mb-4 flex items-center gap-2 rounded-card border border-accent/30 bg-accent/5 px-3 py-2 text-body"
          data-testid="review-source"
        >
          <BookOpen className="size-4 shrink-0 text-accent" />
          <span className="min-w-0 truncate">
            {L('Words from', 'Từ của sách')} <b>{sourceTitle || source}</b>
          </span>
        </p>
      )}

      {due.loading ? (
        <LoadingBlock rows={3} />
      ) : due.error ? (
        <ErrorState error={due.error} onRetry={due.reload} />
      ) : finished ? (
        <Summary results={results} onMore={restart} />
      ) : !card ? (
        <NothingDue />
      ) : (
        <>
          <Flashcard card={card} flipped={flipped} onFlip={() => setFlipped(true)} />
          {error && (
            <div className="mt-3">
              <ErrorState compact error={error} />
            </div>
          )}
          <div className="mt-5">
            {!flipped ? (
              <div className="flex flex-col items-center gap-2">
                <Button variant="primary" size="lg" onClick={() => setFlipped(true)} data-testid="review-flip">
                  {L('Show answer', 'Xem đáp án')}
                </Button>
                <span className="text-caption text-faint">
                  <Kbd>Space</Kbd> {L('to flip', 'để lật thẻ')}
                </span>
              </div>
            ) : (
              <RatingButtons card={card} disabled={submitting} onRate={(r) => void rate(r)} />
            )}
          </div>
        </>
      )}
    </div>
  )
}

// Thẻ ôn có mặt trước và mặt sau
function Flashcard({ card, flipped, onFlip }: { card: DueCard; flipped: boolean; onFlip: () => void }) {
  const L = useL()
  const lang = useLang()
  const tx = useTx()
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => !flipped && onFlip()}
      onKeyDown={(e) => e.key === 'Enter' && !flipped && onFlip()}
      className={cx(
        'relative min-h-80 rounded-card border border-line bg-surface p-8 shadow-card transition',
        !flipped && 'cursor-pointer hover:border-line-strong',
      )}
      data-testid="review-card"
    >
      <div className="absolute top-4 right-4 flex items-center gap-2">
        {card.review.state === 'new' && <Badge tone="info">{L('New', 'Mới')}</Badge>}
        {card.review.lapses >= 2 && <Badge tone="danger">{L('Tricky', 'Hay quên')}</Badge>}
        <Badge tone="neutral">
          {tx(SOURCE_LABEL[card.sourceModule] ?? { en: card.sourceModule, vi: card.sourceModule })}
        </Badge>
      </div>
      <div className="flex flex-col items-center pt-6 text-center">
        <div className="flex max-w-full items-center gap-2">
          <h2
            className="min-w-0 font-display text-display font-semibold tracking-tight [overflow-wrap:anywhere]"
            data-testid="review-word"
          >
            {card.word}
          </h2>
          {card.cefr && <CefrBadge level={card.cefr} />}
        </div>
        <div className="mt-2 flex items-center gap-2 font-mono text-muted">
          {card.ipa}
          {card.pos && (
            <span className="font-sans text-body italic">
              {card.ipa ? '· ' : ''}
              {posLabel(card.pos, lang)}
            </span>
          )}
          <SpeakButton text={card.word} />
        </div>
      </div>
      <AnimatePresence>
        {flipped && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            className="mt-6 space-y-4 border-t border-line pt-6"
            data-testid="review-back"
          >
            <div className="text-center">
              {card.meaningVi && <p className="text-subtitle font-semibold">{card.meaningVi}</p>}
              {card.meaningEn && <p className="mt-1 text-muted">{card.meaningEn}</p>}
            </div>
            {card.examples.length > 0 && (
              <ul className="space-y-1.5">
                {card.examples.slice(0, 3).map((ex) => (
                  <li key={ex} className="flex items-start gap-2 text-body">
                    <SpeakButton text={ex} />
                    <Highlight text={ex} word={card.word} className="pt-2" />
                  </li>
                ))}
              </ul>
            )}
            {card.context && !card.examples.includes(card.context) && (
              <p className="border-l-2 border-accent/50 pl-3 text-body text-muted italic">
                <Highlight text={card.context} word={card.word} />
              </p>
            )}
            {card.collocations.length > 0 && (
              <div className="flex flex-wrap justify-center gap-1.5">
                {card.collocations.map((c) => (
                  <span key={c} className="rounded-control border border-line bg-surface-2 px-2 py-1 text-caption">
                    {c}
                  </span>
                ))}
              </div>
            )}
            {card.notes && <p className="rounded-card bg-surface-2 p-3 text-body text-muted">{card.notes}</p>}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

// Bốn nút chấm kèm khoảng ôn tiếp theo
function RatingButtons({
  card,
  disabled,
  onRate,
}: {
  card: DueCard
  disabled: boolean
  onRate: (r: 1 | 2 | 3 | 4) => void
}) {
  const tx = useTx()
  const lang = useLang()
  return (
    <div className="grid grid-cols-4 gap-2" data-testid="review-ratings">
      {RATINGS.map((r) => (
        <button
          key={r.value}
          disabled={disabled}
          onClick={() => onRate(r.value)}
          className={cx(
            'flex flex-col items-center rounded-card border px-3 py-3 transition disabled:opacity-50',
            r.tone,
          )}
          data-testid={`review-rate-${r.value}`}
        >
          <span className="font-semibold">{tx(r.label)}</span>
          <span className="text-caption">{formatIntervalLabel(card.preview[r.value], lang)}</span>
          <span className="mt-1">
            <Kbd>{r.key}</Kbd>
          </span>
        </button>
      ))}
    </div>
  )
}

// Tổng kết sau phiên ôn
function Summary({ results, onMore }: { results: Rated[]; onMore: () => void }) {
  const L = useL()
  const tx = useTx()
  const navigate = useNavigate()
  const total = results.length
  const remembered = results.filter((r) => r.rating >= 3).length
  const avgSec = total ? results.reduce((s, r) => s + r.ms, 0) / total / 1000 : 0
  const again = results.filter((r) => r.rating === 1)
  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.98 }}
      animate={{ opacity: 1, scale: 1 }}
      className="rounded-card border border-line bg-surface p-8 text-center"
      data-testid="review-summary"
    >
      <PartyPopper className="mx-auto size-10 text-accent" />
      <h2 className="mt-3 font-display text-subtitle font-semibold">{L('Session complete!', 'Hoàn thành phiên ôn!')}</h2>
      <p className="mt-1 text-body text-muted">
        {L('Your next reviews are scheduled automatically.', 'Lịch ôn tiếp theo đã được tự động sắp xếp.')}
      </p>
      <div className="mt-6 grid grid-cols-3 gap-3 text-left">
        <StatTile label={L('Cards', 'Thẻ')} value={total} />
        <StatTile
          label={L('Remembered', 'Nhớ được')}
          value={`${total ? Math.round((remembered / total) * 100) : 0}%`}
          sub={L('rated Good or Easy', 'chấm Tốt hoặc Dễ')}
        />
        <StatTile
          icon={<Clock />}
          label={L('Avg. time', 'Trung bình mỗi thẻ')}
          value={L(`${avgSec.toFixed(1)}s`, `${avgSec.toFixed(1).replace('.', ',')} giây`)}
        />
      </div>
      <div className="mt-4 flex justify-center gap-2">
        {RATINGS.map((r) => (
          <Badge
            key={r.value}
            tone={r.value === 1 ? 'danger' : r.value === 2 ? 'warning' : r.value === 3 ? 'success' : 'info'}
          >
            {tx(r.label)}: {results.filter((x) => x.rating === r.value).length}
          </Badge>
        ))}
      </div>
      {again.length > 0 && (
        <p className="mt-4 text-body text-muted">
          {L('Coming back soon:', 'Sẽ gặp lại sớm:')} {again.map((r) => r.word).join(', ')}
        </p>
      )}
      <div className="mt-6 flex justify-center gap-2">
        <Button variant="primary" icon={<RotateCcw className="size-4" />} onClick={onMore}>
          {L('Check for more cards', 'Tìm thêm thẻ cần ôn')}
        </Button>
        <Button onClick={() => navigate('/vocabulary/practice')}>{L('Practice modes', 'Luyện tập thêm')}</Button>
      </div>
    </motion.div>
  )
}

// Màn khi không còn thẻ đến hạn
function NothingDue() {
  const L = useL()
  const fmt = useFormat()
  const navigate = useNavigate()
  const stats = useApi('vocab:stats', undefined)
  const next = stats.data?.forecast.find((f) => f.count > 0)
  return (
    <EmptyState
      icon={<CalendarDays />}
      title={L('No cards due right now', 'Hiện chưa có thẻ nào cần ôn')}
      body={
        stats.data?.total
          ? next
            ? L(
                `Next reviews: ${next.count} card(s) on ${fmt.date(next.date)}. Great job keeping up!`,
                `Lần ôn tới: ${next.count} thẻ vào ${fmt.date(next.date)}. Bạn đang theo kịp rất tốt!`,
              )
            : L('Everything is reviewed. Great job!', 'Bạn đã ôn hết. Tuyệt vời!')
          : L(
              'Save words from lessons, the dictionary or the tutor and they will show up here.',
              'Lưu từ từ bài học, từ điển hoặc gia sư và chúng sẽ xuất hiện ở đây.',
            )
      }
      action={
        stats.data && stats.data.total === 0 ? (
          // Chưa có thẻ nào (PLAN UX 3.7): thêm từ đầu tiên hoặc chọn gói từ theo trình độ
          <div className="flex flex-wrap justify-center gap-2" data-testid="review-empty-actions">
            <Button variant="primary" icon={<Plus className="size-4" />} onClick={() => navigate('/vocabulary?add=1')}>
              {L('Add your first word', 'Thêm từ đầu tiên')}
            </Button>
            <Button onClick={() => navigate('/vocabulary/levels')}>
              {L('Pick a word pack by level', 'Chọn gói từ theo trình độ')}
            </Button>
          </div>
        ) : (
          <div className="flex gap-2">
            <Button onClick={() => navigate('/vocabulary/practice')}>{L('Practice anyway', 'Vẫn luyện tập')}</Button>
            <Button variant="ghost" onClick={() => navigate('/vocabulary')}>
              {L('Word bank', 'Kho từ')}
            </Button>
          </div>
        )
      }
    />
  )
}

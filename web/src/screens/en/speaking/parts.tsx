// Thành phần dùng chung của Phòng nói: kết quả một lượt ghi, số đo (thu gọn), nhận xét AI, vòng điểm, màn hoàn thành
// chung (PLAN UX 4.8). Nút ghi âm và câu báo micro ở components/Record.tsx (dùng chung với IELTS Nói).
import { Activity, ChevronDown, Clock, Gauge, Mic, PauseCircle, Sparkles, Volume2, Wand2 } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { pickLibraryItems } from '@shared/library'
import { speakingTitle } from '@shared/roomText'
import {
  SPEAKING_TEXT,
  speakingNextStep,
  speakingSummary,
  type SpeakingNextKind,
  type SpokenItem,
} from '@shared/speakingRoom'
import type { SpeakingMeasured } from '@shared/types'
import { NextStepCard, StatStrip } from '../../../components/NextStep'
import {
  ActionBar,
  Button,
  Card,
  Chip,
  cx,
  ListCard,
  NeedsNetworkNotice,
  Notice,
  ProgressBar,
  SectionTitle,
  Sheet,
  Stat,
} from '../../../components/ui'
import { askAi, aiErrorText } from '../../../lib/ai'
import { skillLevel } from '../../../lib/en-produce/learner'
import {
  feedbackInput,
  feedbackRows,
  FeedbackOutSchema,
  type PromptItem,
  type SessionView,
} from '../../../lib/en-produce/speaking'
import { speak } from '../../../lib/media'
import { client, useApp } from '../../../store'
import { needsAi, usePrompts } from './actions'

// Vòng tiến độ SVG (value 0..1)
export function Ring({ value, size = 64, children }: { value: number; size?: number; children?: ReactNode }) {
  const r = 26
  const c = 2 * Math.PI * r
  const v = Math.min(1, Math.max(0, value))
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg viewBox="0 0 60 60" className="size-full -rotate-90">
        <circle cx="30" cy="30" r={r} fill="none" strokeWidth="5" className="stroke-surface-3" />
        <circle
          cx="30"
          cy="30"
          r={r}
          fill="none"
          strokeWidth="5"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - v)}
          className={cx(
            'transition-[stroke-dashoffset] duration-300',
            v >= 0.8 ? 'stroke-success' : v >= 0.5 ? 'stroke-accent' : 'stroke-warning',
          )}
        />
      </svg>
      <div className="absolute inset-0 flex items-center justify-center text-body font-semibold tabular-nums">
        {children}
      </div>
    </div>
  )
}

// Nút nghe một đoạn bằng giọng máy
export function SpeakButton({ text, rate, label }: { text: string; rate?: number; label?: string }) {
  return (
    <button
      type="button"
      onClick={() => speak(text, { rate })}
      aria-label={label ?? `Nghe: ${text}`}
      className="inline-flex size-11 shrink-0 items-center justify-center rounded-full text-muted active:bg-surface-2"
    >
      <Volume2 className="size-4" />
    </button>
  )
}

// Ghi chú AI máy chủ (một lần mỗi màn)
export function AiNote() {
  const [open, setOpen] = useState(false)
  return (
    <>
      <NeedsNetworkNotice>
        Đang ngoại tuyến · Chuyển giọng nói thành chữ và nhận xét cần mạng. Bài vẫn được lưu với thời lượng và quãng
        nghỉ đo trên máy.
      </NeedsNetworkNotice>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="min-h-11 text-left text-caption text-faint underline decoration-dotted"
      >
        Chuyển giọng nói thành chữ và nhận xét dùng AI của máy chủ – xem thêm (?)
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title="AI trong Phòng nói">
        <div className="space-y-2 text-body text-muted">
          <p>
            Bản ghi được gửi lên máy chủ để chuyển thành chữ (mỗi lần tính một lượt AI, chung hạn mức 100 lượt/ngày).
            Nhận xét, nhập vai và ước lượng âm vị cũng dùng lượt AI.
          </p>
          <p>
            Thời lượng, thời gian có tiếng và các quãng nghỉ được đo ngay trên máy từ bản ghi, không cần AI. Khi AI lỗi
            hoặc hết lượt, bài vẫn được lưu với số đo này; ở các bài hội thoại bạn có thể gõ câu trả lời, ở bài phát âm
            có thể tự đánh giá.
          </p>
          <p>AI không nghe trực tiếp âm thanh khi chấm phát âm: điểm phát âm là ước lượng từ chữ nhận dạng được.</p>
        </div>
      </Sheet>
    </>
  )
}

// Kết quả một lượt ghi (PLAN UX 4.8, d-en-productive-10): kết quả chính đứng trước – vòng % khớp và chip từ
// thiếu/thừa, chữ nhận dạng – còn bốn số đo (thời lượng, thời gian có tiếng, tốc độ, ngắt quãng) gộp vào mục thu gọn
// "Chi tiết số đo" ở sau.
export function MetricsPanel({ measured, transcript }: { measured: SpeakingMeasured; transcript: string | null }) {
  const [open, setOpen] = useState(false)
  const lang = useApp((s) => s.lang)
  return (
    <div className="space-y-3" data-testid="take-result">
      {measured.wordAccuracy !== null && (
        <div className="flex items-center gap-3 rounded-card bg-surface-2 p-3">
          <Ring value={measured.wordAccuracy}>{Math.round(measured.wordAccuracy * 100)}%</Ring>
          <div className="min-w-0 flex-1 space-y-1.5 text-body">
            <div className="font-semibold">Số từ khớp với câu mẫu</div>
            {measured.missingWords.length > 0 && (
              <div className="flex flex-wrap items-center gap-1">
                <span className="text-muted">Thiếu:</span>
                {measured.missingWords.map((w, i) => (
                  <Chip key={`${w}-${i}`} tone="danger">
                    {w}
                  </Chip>
                ))}
              </div>
            )}
            {measured.extraWords.length > 0 && (
              <div className="flex flex-wrap items-center gap-1">
                <span className="text-muted">Thừa / khác:</span>
                {measured.extraWords.map((w, i) => (
                  <Chip key={`${w}-${i}`} tone="warning">
                    {w}
                  </Chip>
                ))}
              </div>
            )}
            {measured.missingWords.length === 0 && measured.extraWords.length === 0 && (
              <div className="text-success">Tất cả các từ đều được nhận ra.</div>
            )}
          </div>
        </div>
      )}
      {transcript && (
        <div className="rounded-card border border-line bg-surface-2 p-3 text-body">
          <span className="text-caption font-semibold text-muted">Nhận dạng được</span>
          <p className="mt-1 italic">“{transcript}”</p>
        </div>
      )}
      <div>
        <Button
          variant="ghost"
          size="sm"
          className="w-full justify-between"
          icon={<Activity className="size-4" />}
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
          data-testid="metrics-toggle"
        >
          <span className="flex-1 text-left">
            {SPEAKING_TEXT[lang].metrics} · {measured.durationSec}s
          </span>
          <ChevronDown className={cx('size-4 transition-transform', open && 'rotate-180')} />
        </Button>
        {open && (
          <div className="mt-2 grid grid-cols-2 gap-2" data-testid="metrics-details">
            <Stat
              label="Thời lượng"
              value={
                <span className="inline-flex items-center gap-1">
                  <Clock className="size-4 text-muted" />
                  {measured.durationSec}s
                </span>
              }
            />
            <Stat label="Thời gian có tiếng" value={`${measured.speakingSec}s`} />
            <Stat
              label="Tốc độ nói"
              value={
                <span className="inline-flex items-center gap-1">
                  <Gauge className="size-4 text-muted" />
                  {measured.wordsPerMinute ?? '—'}
                </span>
              }
              hint={measured.wordsPerMinute !== null ? 'từ/phút (tự nhiên ≈ 120–160)' : 'cần chữ nhận dạng'}
            />
            <Stat
              label="Ngắt quãng"
              value={
                <span className="inline-flex items-center gap-1">
                  <PauseCircle className="size-4 text-muted" />
                  {measured.pauseCount}
                </span>
              }
              hint={`dài nhất ${measured.longestPauseSec}s`}
            />
          </div>
        )}
      </div>
    </div>
  )
}

// Một dòng điểm kèm thanh tiến độ
function ScoreRow({ label, score, children }: { label: string; score: number; children?: ReactNode }) {
  return (
    <div className="rounded-card border border-line bg-surface p-3">
      <div className="mb-2 flex items-center justify-between text-body">
        <span className="font-semibold">{label}</span>
        <span className="font-mono tabular-nums">{score.toFixed(score % 1 ? 1 : 0)}/10</span>
      </div>
      <ProgressBar value={score / 10} tone={score >= 7 ? 'success' : score >= 5 ? 'accent' : 'warning'} />
      {children && <div className="mt-2 space-y-1 text-body text-muted">{children}</div>}
    </div>
  )
}

// Nhận xét AI của phiên đã lưu; bấm để xin hoặc tự xin khi `auto`
export function FeedbackPanel({
  session,
  prompt,
  auto = false,
  onUpdated,
}: {
  session: SessionView
  prompt: PromptItem | null
  auto?: boolean
  onUpdated?: (s: SessionView) => void
}) {
  const [current, setCurrent] = useState(session)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const asked = useRef(false)
  const fb = current.feedback

  const ask = useCallback(async () => {
    setPending(true)
    setError(null)
    try {
      const { cache, commit } = useApp.getState()
      const out = await askAi(client, 'speaking.feedback', feedbackInput(cache, current, prompt), FeedbackOutSchema)
      const res = feedbackRows(useApp.getState().cache, current, out, new Date())
      commit(res.rows)
      setCurrent(res.session)
      onUpdated?.(res.session)
    } catch (e) {
      setError(aiErrorText(e))
    } finally {
      setPending(false)
    }
  }, [current, prompt, onUpdated])

  useEffect(() => {
    if (auto && !asked.current && !current.feedback && current.transcript.trim()) {
      asked.current = true
      void ask()
    }
  }, [auto, ask, current])

  if (!fb) {
    if (!current.transcript.trim())
      return (
        <p className="text-caption text-faint">
          Chưa có chữ nhận dạng nên AI chưa nhận xét được lượt này; số đo ở trên vẫn được lưu.
        </p>
      )
    return (
      <div className="space-y-3 rounded-card border border-dashed border-line p-3">
        <p className="text-body text-muted">Nhận xét phát âm, độ trôi chảy, ngữ pháp và từ vựng.</p>
        <Button
          variant="primary"
          className="w-full"
          icon={<Wand2 className="size-4" />}
          loading={pending}
          onClick={() => void ask()}
        >
          {pending ? 'AI đang nhận xét…' : 'Nhận xét bằng AI'}
        </Button>
        {error && <Notice tone="danger">{error}</Notice>}
      </div>
    )
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Sparkles className="size-4 text-accent" />
        <span className="text-caption font-semibold text-muted">Nhận xét của huấn luyện viên (AI ước lượng)</span>
      </div>
      <ScoreRow label="Phát âm" score={fb.pronunciation.score}>
        {fb.pronunciation.notes.map((n, i) => (
          <p key={i}>• {n}</p>
        ))}
      </ScoreRow>
      <ScoreRow label="Độ trôi chảy" score={fb.fluency.score}>
        {fb.fluency.notes.map((n, i) => (
          <p key={i}>• {n}</p>
        ))}
      </ScoreRow>
      <ScoreRow label="Ngữ pháp" score={fb.grammar.score}>
        {fb.grammar.corrections.length === 0 && <p>Không có lỗi ngữ pháp rõ ràng.</p>}
        {fb.grammar.corrections.map((c, i) => (
          <div key={i} className="rounded-control bg-surface-2 p-2">
            <span className="text-danger line-through">{c.original}</span> →{' '}
            <span className="font-medium text-success">{c.better}</span>
            <p className="text-caption">{c.explanationVi}</p>
          </div>
        ))}
      </ScoreRow>
      <ScoreRow label="Từ vựng" score={fb.vocabulary.score}>
        {fb.vocabulary.suggestions.map((n, i) => (
          <p key={i}>• {n}</p>
        ))}
      </ScoreRow>
      {fb.naturalVersion && (
        <div className="rounded-card border border-accent/30 bg-accent/5 p-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-body font-semibold">Cách nói tự nhiên hơn</span>
            <SpeakButton text={fb.naturalVersion} label="Nghe cách nói tự nhiên hơn" />
          </div>
          <p className="leading-relaxed">{fb.naturalVersion}</p>
        </div>
      )}
      <p className="text-body text-muted italic">{fb.encouragement}</p>
      <p className="text-caption text-muted">
        Trình độ ước lượng: {fb.cefrEstimate} · thang điểm /10 ở trên là điểm chính
      </p>
    </div>
  )
}

// Thanh hành động của màn (ActionBar của thư viện)
export function BottomBar({ children }: { children: ReactNode }) {
  return <ActionBar>{children}</ActionBar>
}

// Bài nói tiếp theo hợp trình độ (cùng luật với thẻ gợi ý của trang Phòng nói), bỏ đề đang làm
export function useNextPrompt(current: PromptItem): PromptItem | null {
  const cache = useApp((s) => s.cache)
  const prompts = usePrompts()
  const level = skillLevel(cache, 'speaking').cefr
  return useMemo(() => {
    const pool = prompts.filter((p) => p.id !== current.id && !needsAi(p))
    const pick = pickLibraryItems(pool, level, (p) => ({ cefr: p.cefr, inProgress: false, done: p.attempts > 0 }))
    return pick.items[0] ?? null
  }, [prompts, level, current.id])
}

/**
 * Màn hoàn thành chung cho mọi dạng luyện nói (PLAN UX 4.8, d-en-productive-04): số câu đã nói, điểm khớp trung bình,
 * câu cần luyện lại, XP, và NextStepCard (một nút chính: luyện lại câu yếu / bài tiếp theo / về Phòng nói).
 */
export function SessionSummary({
  prompt,
  items,
  xp,
  unit = 'sentence',
  onRetryWeak,
  onRetry,
  children,
}: {
  prompt: PromptItem
  items: SpokenItem[]
  xp: number
  unit?: 'sentence' | 'turn'
  /** Luyện lại từ câu yếu nhất (chỉ số câu). Không có thì "Luyện lại câu yếu" làm lại cả bài. */
  onRetryWeak?: (index: number) => void
  onRetry: () => void
  /** Kết quả chi tiết (số đo, nhận xét AI) đặt sau thẻ bước tiếp theo. */
  children?: ReactNode
}) {
  const lang = useApp((s) => s.lang)
  const t = SPEAKING_TEXT[lang]
  const navigate = useNavigate()
  const next = useNextPrompt(prompt)
  const sum = speakingSummary(items, xp)
  const plan = speakingNextStep(sum, next ? speakingTitle(next.title) : null, lang)
  const act = (k: SpeakingNextKind) => {
    if (k === 'retry-weak' && sum.weak[0]) {
      if (onRetryWeak) onRetryWeak(sum.weak[0].index)
      else onRetry()
    } else if (k === 'next-prompt' && next) navigate(`/speaking/practice/${next.id}`)
    else if (k === 'retry') onRetry()
    else navigate('/speaking')
  }
  return (
    <div className="space-y-3" data-testid="speaking-summary">
      <Card>
        <h2 className="text-body font-semibold">{t.summaryTitle}</h2>
        <p className="mt-0.5 text-body text-muted">{speakingTitle(prompt.title)}</p>
        <StatStrip
          className="mt-3"
          testId="speaking-summary-stats"
          items={[
            { label: t.statCount, value: `${sum.done}/${sum.total}` },
            {
              label: t.statScore,
              value: sum.avg === null ? '–' : `${Math.round(sum.avg * 100)}%`,
              tone: sum.avg === null ? undefined : sum.avg >= 0.8 ? 'success' : 'warning',
            },
            { label: t.statWeak, value: sum.weak.length, tone: sum.weak.length ? 'warning' : undefined },
            { label: t.statXp, value: `+${sum.xp}`, tone: 'accent' },
          ]}
        />
        {sum.done > 0 && sum.avg === null && <p className="mt-2 text-caption text-muted">{t.noScoreNote}</p>}
        {sum.avg !== null && sum.weak.length === 0 && <p className="mt-2 text-body text-success">{t.allGood}</p>}
      </Card>
      <NextStepCard
        plan={plan}
        onAction={act}
        icon={plan.kind === 'next-prompt' ? <Mic className="size-5" /> : undefined}
        testId="speaking-summary-next"
      />
      {sum.weak.length > 0 && (
        <>
          <SectionTitle>{t.weakTitle}</SectionTitle>
          <ListCard>
            {sum.weak.map((w) => (
              <div key={w.index} className="flex items-center gap-3 px-4 py-2.5 text-body">
                <span className="w-14 shrink-0 text-caption text-muted tabular-nums">
                  {unit === 'turn' ? 'Lượt' : 'Câu'} {w.index + 1}
                </span>
                <span className="min-w-0 flex-1 line-clamp-2">{w.label}</span>
                <Chip tone="warning">{Math.round(w.score * 100)}%</Chip>
              </div>
            ))}
          </ListCard>
        </>
      )}
      {children}
    </div>
  )
}

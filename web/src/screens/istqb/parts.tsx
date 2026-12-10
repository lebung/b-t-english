// Phần dùng chung của các màn ISTQB: dữ liệu từ cache, bài đang làm, nhãn mức nắm vững, xem lại câu hỏi
import {
  BookA,
  CheckCircle2,
  CircleDashed,
  Flag,
  GraduationCap,
  Languages,
  MessageSquareWarning,
  XCircle,
} from 'lucide-react'
import { useMemo, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { LESSONS, SYLLABUS } from '@modules/istqb/main/content'
import { isCorrect, isSkipped, masteryByLo, MASTERY_BANDS, type MasteryBand } from '@modules/istqb/shared/analysis'
import { MISCONCEPTION_VI } from '@modules/istqb/shared/report'
import { localize, sourceHash, type QuestionLang } from '@modules/istqb/shared/lang'
import { selectInstruction } from '@modules/istqb/shared/style'
import { loLabel, type LoLabel } from '@shared/istqbLabels'
import type { AttemptItem, QuestionOption } from '@modules/istqb/shared/types'
import { Markdown } from '../../components/Markdown'
import { Button, Chip, Input, Sheet, cx } from '../../components/ui'
import {
  attemptsFromCache,
  questionsFromCache,
  submittedOf,
  TRANSLATION_ISSUES,
  translationReportRow,
  type LocalAttempt,
  type TranslationIssue,
} from '../../lib/istqb'
import { askAi } from '../../lib/ai'
import { bankVersions, latestQuestions } from '../../lib/istqb-practice/bank'
import { usePrivateData } from '../../lib/istqb-practice/local'
import { allMessages, type TutorMsg } from '../../lib/istqb-practice/tutor'
import type { Ask } from '../../lib/istqb-practice/types'
import { client, kv, useApp } from '../../store'

export { LESSONS, SYLLABUS }

const LO_INFO = new Map(SYLLABUS.los.map((l) => [l.id, l]))
/** Nhãn một LO trên điện thoại (PLAN 2.8): tên tiếng Việt của bài học là chính, mã LO và cấp K là phụ. */
export const loName = (id: string): LoLabel => loLabel(LO_INFO.get(id) ?? { id }, LESSONS[id]?.titleVi)

// Bài thi, câu hỏi và mức nắm vững tính từ cache đồng bộ (cộng câu nhập riêng và bản đầy đủ của bài có câu đó trên máy)
export function useIstqb() {
  const cache = useApp((s) => s.cache)
  const priv = usePrivateData()
  return useMemo(() => {
    const full = new Map(priv.attempts.map((a) => [a.id, a]))
    const attempts = attemptsFromCache(cache).map((a) => full.get(a.id) ?? a)
    const done = submittedOf(attempts)
    return {
      attempts,
      done,
      questions: questionsFromCache(cache, priv),
      mastery: masteryByLo(done, SYLLABUS.los),
    }
  }, [cache, priv])
}

// Ngân hàng đầy đủ (mọi phiên bản, ghi chú, rà soát) và hội thoại gia sư, gồm phần riêng trên máy
export function usePracticeData() {
  const cache = useApp((s) => s.cache)
  const priv = usePrivateData()
  return useMemo(() => {
    const versions = bankVersions(cache, priv)
    return {
      versions,
      latest: latestQuestions(versions),
      messages: allMessages(
        cache,
        priv.tutor.map((r) => ({ key: r.row_key, data: r.data })),
      ),
    }
  }, [cache, priv])
}

// Có bài đang làm dở trên máy này: đáp án các bài cũ và ngân hàng tạm ẩn (như desktop)
export function useRunning() {
  const userId = useApp((s) => s.userId)
  return useMemo(() => loadRun(userId), [userId])
}

// Hàm gọi AI của máy chủ cho thư viện luyện tập
export const ask: Ask = (kind, input, schema) => askAi(client, kind, input, schema)
export const newRowKey = () => `web:${crypto.randomUUID()}`
export const uuid = () => crypto.randomUUID()
export const now = () => new Date()

// Câu trả lời của gia sư kèm nguồn (như desktop TutorAnswer)
export function TutorAnswer({ m }: { m: TutorMsg }) {
  return (
    <div
      className="space-y-3 rounded-card border border-line bg-surface p-3.5 shadow-card"
      data-testid="istqb-tutor-answer"
    >
      <Markdown text={m.text} className="space-y-2 text-body leading-relaxed" />
      {m.followUp && (
        <p className="rounded-control bg-accent/10 p-3 text-sm" data-testid="istqb-tutor-followup">
          <b>Tự kiểm tra:</b> {m.followUp.replace(/^Tự kiểm tra:\s*/i, '')}
        </p>
      )}
      {(m.refs.length > 0 || m.terms.length > 0) && (
        <div className="flex flex-wrap gap-1.5 border-t border-line pt-2">
          {m.refs.map((lo) => (
            <Link
              key={lo}
              to={`/istqb/learn/${lo}`}
              className="inline-flex min-h-11 items-center gap-1 rounded-control border border-line px-2 text-caption active:bg-surface-2"
            >
              <GraduationCap className="size-3.5" /> {lo}
            </Link>
          ))}
          {m.terms.map((t) => (
            <span
              key={t}
              lang="en"
              className="inline-flex min-h-11 items-center gap-1 rounded-control border border-line px-2 text-caption"
            >
              <BookA className="size-3.5" /> {t}
            </span>
          ))}
        </div>
      )}
      <p className="text-caption text-faint">
        {m.source === 'ai'
          ? `AI (${m.provider ?? 'gemini'}/${m.model ?? ''}) dựa trên syllabus, bài học và Glossary`
          : 'Trả lời từ tài liệu có sẵn (chưa dùng AI)'}
      </p>
    </div>
  )
}

// Lời người học trong hội thoại
export function LearnerBubble({ text }: { text: string }) {
  return (
    <div className="flex justify-end">
      <p className="max-w-[85%] whitespace-pre-wrap rounded-card bg-accent px-3.5 py-2 text-body text-accent-ink">
        {text}
      </p>
    </div>
  )
}

// Danh sách tin nhắn của một hội thoại
export function ChatMessages({ messages }: { messages: TutorMsg[] }) {
  return (
    <div className="space-y-3">
      {messages.map((m) =>
        m.role === 'user' ? <LearnerBubble key={m.key} text={m.text} /> : <TutorAnswer key={m.key} m={m} />,
      )}
    </div>
  )
}

// Bài đang làm trên điện thoại (chưa nộp): lưu trong máy, không đồng bộ
const runKey = (userId: string) => `lq.istqb.run.${userId}`

export function loadRun(userId: string | null): LocalAttempt | null {
  if (!userId) return null
  try {
    const a = JSON.parse(kv.get(runKey(userId)) ?? 'null') as LocalAttempt | null
    return a && a.status === 'in_progress' && Array.isArray(a.items) ? a : null
  } catch {
    return null
  }
}

export function saveRun(userId: string, a: LocalAttempt) {
  kv.set(runKey(userId), JSON.stringify(a))
}

export function clearRun(userId: string) {
  kv.remove(runKey(userId))
}

// Tuỳ chọn luyện (thêm giờ, xem đáp án ngay) nhớ theo máy
const PREF_KEY = 'lq.istqb.prefs'
export interface IstqbPrefs {
  nonNative: boolean
  instant: boolean
  size: number
}
export function loadPrefs(): IstqbPrefs {
  try {
    const p = JSON.parse(kv.get(PREF_KEY) ?? '{}') as Partial<IstqbPrefs>
    return {
      nonNative: !!p.nonNative,
      instant: p.instant !== false,
      size: [10, 20, 30, 40].includes(Number(p.size)) ? Number(p.size) : 20,
    }
  } catch {
    return { nonNative: false, instant: true, size: 20 }
  }
}
export const savePrefs = (p: IstqbPrefs) => kv.set(PREF_KEY, JSON.stringify(p))

const BAND_TONE: Record<MasteryBand, 'danger' | 'warning' | 'accent' | 'success'> = {
  critical: 'danger',
  weak: 'danger',
  basic: 'warning',
  good: 'accent',
  strong: 'success',
  potential: 'success',
}
const BAND_SHORT: Record<MasteryBand, string> = {
  critical: 'Lỗ hổng',
  weak: 'Yếu',
  basic: 'Cơ bản',
  good: 'Khá',
  strong: 'Vững',
  potential: 'Rất vững',
}
export const bandLabel = (b: MasteryBand) => MASTERY_BANDS.find((x) => x.band === b)?.vi ?? b
export const bandTone = (b: MasteryBand) => BAND_TONE[b]

export function BandChip({ band }: { band: MasteryBand }) {
  return (
    <Chip tone={BAND_TONE[band]} className="font-medium">
      {BAND_SHORT[band]}
    </Chip>
  )
}

// Tông màu theo phần trăm so với ngưỡng đạt 65%
export const pctTone = (pct: number) =>
  pct >= 75 ? 'success' : pct >= 65 ? 'accent' : pct >= 50 ? 'warning' : 'danger'

export const fmtDate = (iso: string | null, lang: string) =>
  iso ? new Date(iso).toLocaleString(lang === 'en' ? 'en-GB' : 'vi-VN', { dateStyle: 'short', timeStyle: 'short' }) : ''

export const minutesText = (sec: number) => `${Math.max(1, Math.round(sec / 60))} phút`

// Phương án câu hỏi: chạm để chọn; khi đã chấm thì tô đúng/sai
export function OptionButton({
  k,
  text,
  selected,
  multi,
  state,
  onClick,
  disabled,
}: {
  k: string
  text: string
  selected: boolean
  multi: boolean
  /** Sau khi chấm: đúng, chọn sai, hoặc không liên quan. */
  state?: 'correct' | 'wrong' | 'missed' | null
  onClick?: () => void
  disabled?: boolean
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-pressed={selected}
      className={cx(
        'flex w-full items-start gap-3 rounded-card border px-3 py-3 text-left text-body leading-snug transition-colors',
        state === 'correct'
          ? 'border-success/60 bg-success/10'
          : state === 'wrong'
            ? 'border-danger/60 bg-danger/10'
            : state === 'missed'
              ? 'border-success/60 border-dashed'
              : selected
                ? 'border-accent bg-accent/10'
                : 'border-line bg-surface active:bg-surface-2',
        disabled && !state && 'opacity-90',
      )}
    >
      <span
        className={cx(
          'mt-px inline-flex size-6 shrink-0 items-center justify-center border text-caption font-semibold uppercase',
          multi ? 'rounded-control' : 'rounded-full',
          selected ? 'border-accent bg-accent text-accent-ink' : 'border-line-strong text-muted',
        )}
      >
        {k}
      </span>
      <span className="min-w-0 flex-1 whitespace-pre-wrap">{text}</span>
      {state === 'correct' && <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-success" />}
      {state === 'wrong' && <XCircle className="mt-0.5 size-5 shrink-0 text-danger" />}
    </button>
  )
}

// Trạng thái một phương án sau khi chấm
export function optionState(it: Pick<AttemptItem, 'given' | 'correct'>, key: string) {
  const picked = it.given.includes(key)
  const right = it.correct.includes(key)
  return right && picked ? 'correct' : picked ? 'wrong' : right ? 'missed' : null
}

// Giải thích tiếng Việt của câu: khái niệm, vì sao đúng, từng phương án, ví dụ
export function Explanation({ it }: { it: AttemptItem }) {
  const ex = it.explanation
  if (!ex)
    return (
      <p className="text-sm text-muted">
        Câu này chưa có giải thích. Đáp án đúng: {it.correct.join(', ').toUpperCase()}.
      </p>
    )
  return (
    <div className="space-y-2.5 text-sm leading-relaxed">
      {ex.conceptVi && (
        <p>
          <span className="font-semibold">Khái niệm: </span>
          {ex.conceptVi}
        </p>
      )}
      {ex.explanationVi && <p>{ex.explanationVi}</p>}
      {Object.keys(ex.optionsVi ?? {}).length > 0 && (
        <ul className="space-y-1.5">
          {it.options.map((o) =>
            ex.optionsVi[o.key] ? (
              <li key={o.key} className="flex gap-2">
                <span
                  className={cx(
                    'mt-px inline-flex size-5 shrink-0 items-center justify-center rounded-control text-caption font-semibold uppercase',
                    it.correct.includes(o.key) ? 'bg-success/20 text-success' : 'bg-surface-3 text-muted',
                  )}
                >
                  {o.key}
                </span>
                <span className="min-w-0 text-muted">{ex.optionsVi[o.key]}</span>
              </li>
            ) : null,
          )}
        </ul>
      )}
      {ex.exampleVi && (
        <p className="rounded-control bg-surface-2 px-3 py-2 text-muted">
          <span className="font-semibold text-text">Ví dụ: </span>
          {ex.exampleVi}
        </p>
      )}
    </div>
  )
}

// Dòng thông tin câu: LO, cấp K, chương
export function ItemMeta({ it, extra }: { it: Pick<AttemptItem, 'lo' | 'k' | 'chapter'>; extra?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <Chip tone="accent">{it.lo}</Chip>
      <Chip>K{it.k}</Chip>
      <Chip>Chương {it.chapter}</Chip>
      {extra}
    </div>
  )
}

// Đề và phương án theo ngôn ngữ người học chọn; luôn có nút đối chiếu bản gốc tiếng Anh.
// Câu chưa có bản dịch hiện bản gốc và ghi rõ, không dịch máy.
export function LocalizedQuestion({
  it,
  lang,
  textClass,
  renderOptions,
  select,
  locked,
}: {
  it: Pick<AttemptItem, 'qid' | 'stem' | 'options'>
  lang: QuestionLang
  // Trong bài thi: ngôn ngữ cố định, không xem bản dịch hay bản gốc
  locked?: boolean
  textClass?: string
  // Có số đáp án cần chọn: hiện dòng hướng dẫn như đề thật
  select?: number
  renderOptions: (options: QuestionOption[]) => ReactNode
}) {
  const [original, setOriginal] = useState(false)
  const loc = useMemo(() => localize(it, original ? 'en' : lang), [it, lang, original])
  const canToggle = !locked && lang !== 'en' && (loc.translated || original)
  return (
    <>
      {!locked && lang !== 'en' && loc.missing && !original && (
        <p className="rounded-control bg-surface-2 px-3 py-2 text-caption text-muted" data-testid="istqb-untranslated">
          Câu này chưa có bản dịch tiếng Việt, đang hiện bản gốc tiếng Anh. Lời giải vẫn bằng tiếng Việt.
        </p>
      )}
      <div data-testid="istqb-stem" lang={loc.translated ? 'vi' : 'en'}>
        <Markdown text={loc.stem} className={textClass ?? 'space-y-3 text-base leading-relaxed'} />
        {select !== undefined && selectInstruction(loc.stem, select, loc.translated) && (
          <p className="mt-2 text-sm font-semibold text-muted" data-testid="istqb-select-hint">
            {selectInstruction(loc.stem, select, loc.translated)}
          </p>
        )}
      </div>
      {canToggle && (
        <div className="flex flex-wrap items-center justify-between gap-x-2">
          <button
            type="button"
            onClick={() => setOriginal((v) => !v)}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-control px-1 text-caption font-semibold text-accent active:bg-surface-2"
            data-testid="istqb-toggle-original"
          >
            <Languages className="size-4" />
            {original ? 'Xem bản tiếng Việt' : 'Xem bản gốc tiếng Anh'}
          </button>
          <ReportTranslation qid={it.qid} hash={sourceHash(it.stem, it.options)} />
        </div>
      )}
      {lang === 'bi' && loc.translated && !original && (
        <details className="rounded-control border border-line px-3 py-2 text-sm text-muted">
          <summary className="cursor-pointer text-caption font-semibold">Đối chiếu song ngữ</summary>
          <div lang="en" className="mt-2 space-y-2">
            <Markdown text={loc.original.stem} className="space-y-2 text-sm" />
            <ul className="space-y-1">
              {loc.original.options.map((o) => (
                <li key={o.key}>
                  <b className="uppercase">{o.key}.</b> {o.text}
                </li>
              ))}
            </ul>
          </div>
        </details>
      )}
      {renderOptions(loc.options)}
    </>
  )
}

// Báo bản dịch chưa ổn: chọn lỗi, ghi chú ngắn, gửi qua đồng bộ
function ReportTranslation({ qid, hash }: { qid: string; hash: string }) {
  const commit = useApp((s) => s.commit)
  const [open, setOpen] = useState(false)
  const [issue, setIssue] = useState<TranslationIssue>('meaning')
  const [note, setNote] = useState('')
  const [sent, setSent] = useState(false)
  if (sent) return <span className="text-caption text-success">Đã gửi báo lỗi dịch, cảm ơn bạn!</span>
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex min-h-11 items-center gap-1 rounded-control px-1 text-caption text-faint active:bg-surface-2"
        data-testid="istqb-report-translation"
      >
        <MessageSquareWarning className="size-4" /> Báo dịch chưa ổn
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title="Bản dịch câu này chưa ổn?">
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2">
            {TRANSLATION_ISSUES.map((x) => (
              <button
                key={x.value}
                type="button"
                onClick={() => setIssue(x.value)}
                aria-pressed={issue === x.value}
                className={cx(
                  'min-h-11 rounded-control border px-2 text-sm',
                  issue === x.value ? 'border-accent bg-accent/10 font-semibold' : 'border-line',
                )}
              >
                {x.label}
              </button>
            ))}
          </div>
          <Input
            label="Ghi chú (không bắt buộc)"
            value={note}
            maxLength={500}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Ví dụ: nên dịch là…"
          />
          <Button
            variant="primary"
            className="w-full"
            onClick={() => {
              commit([translationReportRow({ qid, hash, issue, note }, new Date(), () => crypto.randomUUID())])
              setSent(true)
              setOpen(false)
            }}
          >
            Gửi
          </Button>
          <p className="text-caption text-faint">
            Báo lỗi chỉ gửi mã câu và nội dung bạn ghi, không kèm đáp án bạn chọn.
          </p>
        </div>
      </Sheet>
    </>
  )
}

// Thẻ xem lại một câu đã nộp
export function ReviewCard({
  it,
  index,
  lang = 'vi',
  badges,
  extra,
  defaultOpen = false,
}: {
  it: AttemptItem & { hidden?: boolean }
  index: number
  lang?: QuestionLang
  /** Nhãn thêm ở dòng tiêu đề (ví dụ câu đang bị gắn cờ). */
  badges?: ReactNode
  /** Phần thêm cuối thẻ (giải thích AI, hỏi gia sư…). */
  extra?: ReactNode
  defaultOpen?: boolean
}) {
  const ok = isCorrect(it)
  const skipped = isSkipped(it)
  const tag = ok ? null : (it.given.map((g) => it.misconceptions[g]).find(Boolean) ?? null)
  return (
    <details
      className="group rounded-card border border-line bg-surface shadow-card"
      open={defaultOpen || undefined}
      data-testid={`istqb-review-${index}`}
    >
      <summary className="flex cursor-pointer list-none items-start gap-3 p-3.5 [&::-webkit-details-marker]:hidden">
        {ok ? (
          <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-success" />
        ) : skipped ? (
          <CircleDashed className="mt-0.5 size-5 shrink-0 text-warning" />
        ) : (
          <XCircle className="mt-0.5 size-5 shrink-0 text-danger" />
        )}
        <div className="min-w-0 flex-1">
          <div className="mb-1 flex flex-wrap items-center gap-1.5 text-caption text-muted">
            <span className="font-semibold text-text">Câu {index + 1}</span>
            <span>· {it.lo}</span>
            <span>· K{it.k}</span>
            {it.marked && <Flag className="size-3.5 text-warning" />}
            {badges}
          </div>
          <p className="line-clamp-2 text-sm group-open:hidden">{it.stem.replace(/[|#*`]+/g, ' ')}</p>
        </div>
      </summary>
      <div className="space-y-3 border-t border-line px-3.5 pb-3.5 pt-3">
        {it.hidden ? (
          <p className="text-sm text-muted">Nội dung câu này chỉ lưu trên máy đã nhập nó (đề mẫu chính thức).</p>
        ) : (
          <>
            <LocalizedQuestion
              it={it}
              lang={lang}
              textClass="space-y-3 text-body leading-relaxed"
              renderOptions={(options) => (
                <div className="space-y-2">
                  {options.map((o) => (
                    <OptionButton
                      key={o.key}
                      k={o.key}
                      text={o.text}
                      selected={it.given.includes(o.key)}
                      multi={it.select > 1}
                      state={optionState(it, o.key)}
                      disabled
                    />
                  ))}
                </div>
              )}
            />
            {skipped && <p className="text-sm text-warning">Bạn bỏ trống câu này.</p>}
            {tag && <Chip tone="danger">{MISCONCEPTION_VI[tag]}</Chip>}
            <Explanation it={it} />
            <div className="flex flex-wrap items-center justify-between gap-2 text-caption text-faint">
              <span>
                {it.syllabusRef ? `Syllabus ${it.syllabusRef} · ` : ''}
                {it.timeSec > 0 ? `${it.timeSec} giây` : ''}
                {it.changes > 0 ? ` · đổi đáp án ${it.changes} lần` : ''}
                {it.seenBefore > 0 ? ` · đã gặp ${it.seenBefore} lần trước` : ''}
              </span>
              {LESSONS[it.lo] && (
                <Link to={`/istqb/learn/${it.lo}`} className="tap-target font-semibold text-accent">
                  Học lại {it.lo}
                </Link>
              )}
            </div>
            {it.originLabel && <p className="text-caption text-faint">{it.originLabel}</p>}
            {extra}
          </>
        )}
      </div>
    </details>
  )
}

// Thanh phần trăm theo nhóm (chương, cấp K) với vạch ngưỡng đạt
export function GroupBar({
  label,
  sub,
  pct,
  answered,
}: {
  label: ReactNode
  sub?: string
  pct: number
  answered: number
}) {
  return (
    <div className="py-2">
      <div className="mb-1 flex items-baseline gap-2 text-sm">
        {/* Tên chương dài xuống dòng, không bị cắt giữa chừng */}
        <span className="min-w-0 flex-1 text-pretty">{label}</span>
        <span className="shrink-0 font-mono text-muted">
          {answered ? `${pct}%` : '–'}
          {sub && <span className="ml-1 text-caption text-faint">{sub}</span>}
        </span>
      </div>
      <div className="relative h-2 overflow-hidden rounded-full bg-surface-3">
        {answered > 0 && (
          <div
            className={cx(
              'h-full rounded-full',
              { success: 'bg-success', accent: 'bg-accent', warning: 'bg-warning', danger: 'bg-danger' }[pctTone(pct)],
            )}
            style={{ width: `${pct}%` }}
          />
        )}
        <div className="absolute inset-y-0 left-[65%] w-0.5 bg-text/60" />
      </div>
    </div>
  )
}

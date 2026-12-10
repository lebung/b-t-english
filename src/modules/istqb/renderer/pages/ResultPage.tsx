// Kết quả bài đã nộp (PLAN 2.6): thẻ điểm và một câu nhận xét, nút chính "Xem lại N câu sai", danh sách xem lại (lưới
// nhảy câu, mỗi câu gập sẵn, lọc Sai / Đánh dấu / Tất cả), "Bước tiếp theo" (Luyện lại các LO sai), "Phân tích bài này"
// gập lại. Mất mạng: chỉ "Báo cáo đánh giá" và "Giải thích bằng AI" bị khóa, ghi "Cần mạng".
import { compareWithPrevious } from '../../shared/compare'
import {
  AlarmClock,
  BarChart3,
  BookOpen,
  Brain,
  ChevronDown,
  FileSearch,
  Flag,
  GraduationCap,
  House,
  Info,
  Layers,
  ListChecks,
  MessageCircleQuestion,
  Repeat,
  Sparkles,
  Stethoscope,
  Timer,
  Zap,
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { needsNetwork, useOnline } from '@shared/useOnline'
import { Badge, Button, ErrorState, FilterChips, LoadingBlock, cx } from '@/components/ui'
import { REVIEW_TEXT, ReviewNavigator, type ReviewState } from '@/components/learning'
import { api, toApiError, useApi } from '@/lib/api'
import { localize } from '../../shared/lang'
import type { CheckAnswerResult, DiagnosticPrep, ExplanationReport, ReviewItem } from '../../shared/views'
import {
  ChapterName,
  CONFIDENCE,
  LoName,
  dateVi,
  mmss,
  MODE_VI,
  PATTERN_VI,
  pct,
  QuestionBody,
} from '../components/common'
import { BackLink, Callout, Meter, Panel, ScoreRing, StackBar, toneOf, toneText } from '../components/kit'
import { startDiagnostic } from '../diagnostic'
import { useExamStart } from '../startGuard'
import { chapterLabel, isGradedMode, kLabel, outcomeLabel, plainText } from '../labels'
import { useLoTitles } from '../loTitles'

type Lang = 'vi' | 'en'
const stateOf = (it: ReviewItem): ReviewState => (it.ok ? 'correct' : it.skipped ? 'skipped' : 'wrong')
const keysText = (ks: string[]) => ks.map((k) => k.toUpperCase()).join(', ')

// Nhãn nút cần mạng: mất mạng thì thêm "· Cần mạng" ngay trên nút (nút bị khóa, title ghi lý do)
function NetLabel({ online, children }: { online: boolean; children: ReactNode }) {
  if (online) return <>{children}</>
  return (
    <>
      {children}
      <span className="text-caption font-normal">· {needsNetwork(false).title}</span>
    </>
  )
}

// Thẻ xem lại một câu: một hàng gập sẵn (số câu, đúng/sai, dòng đầu của đề, lựa chọn), bấm để mở đề và giải thích
function ItemCard({
  it,
  attemptId,
  refreshKey,
  lang,
  open,
  current,
  onToggle,
  online,
}: {
  it: ReviewItem
  attemptId: string
  refreshKey: number
  lang: Lang
  open: boolean
  current: boolean
  onToggle: () => void
  online: boolean
}) {
  const navigate = useNavigate()
  const [deep, setDeep] = useState<{ id: number; data: ExplanationReport } | null>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const net = needsNetwork(online)
  // Giải thích AI đã lưu được hiện lại khi mở câu, không hỏi AI lần nữa
  useEffect(() => {
    if (!open || !it.explainReportId || deep?.id === it.explainReportId) return
    let live = true
    api('istqb:reportGet', { id: it.explainReportId })
      .then((r) => live && setDeep({ id: r.id, data: r.data as ExplanationReport }))
      .catch(() => undefined)
    return () => {
      live = false
    }
  }, [open, it.explainReportId, refreshKey, deep?.id])
  // Nhờ AI giải thích câu này
  const ask = async () => {
    setBusy(true)
    setErr(null)
    try {
      const r = await api('istqb:explain', { attemptId, index: it.index })
      setDeep({ id: r.id, data: r.data as ExplanationReport })
    } catch (e) {
      setErr(toApiError(e).message)
    } finally {
      setBusy(false)
    }
  }
  const d = deep?.data
  const state = stateOf(it)
  const tone = state === 'correct' ? 'success' : state === 'skipped' ? 'warning' : 'danger'
  // Dòng tóm tắt theo ngôn ngữ của bài làm, bỏ ký hiệu Markdown (p-istqb-05)
  const summary = useMemo(
    () => plainText(localize({ qid: it.qid, stem: it.stem, options: it.options }, lang).stem),
    [it.qid, it.stem, it.options, lang],
  )
  const choice = it.skipped
    ? `Bỏ trống · Đúng là ${keysText(it.correct)}`
    : it.ok
      ? `Bạn chọn ${keysText(it.given)}`
      : `Bạn chọn ${keysText(it.given)} · Đúng là ${keysText(it.correct)}`
  const bodyId = `istqb-review-body-${it.index}`
  return (
    <article
      className={cx(
        'scroll-mt-4 rounded-card border border-l-4 border-line bg-surface shadow-card',
        tone === 'success' ? 'border-l-success' : tone === 'warning' ? 'border-l-warning' : 'border-l-danger',
        current && 'ring-2 ring-accent/40',
      )}
      data-testid={`istqb-review-${it.index}`}
      data-open={open ? 'true' : 'false'}
    >
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        aria-controls={bodyId}
        className="flex w-full min-w-0 items-center gap-3 rounded-card px-4 py-3 text-left transition-colors hover:bg-surface-2"
        data-testid={`istqb-review-toggle-${it.index}`}
      >
        <span className="w-16 shrink-0 font-display text-body font-semibold tabular-nums">Câu {it.index + 1}</span>
        <Badge tone={tone} className="shrink-0">
          {REVIEW_TEXT[state]}
        </Badge>
        {it.marked && <Flag className="size-3.5 shrink-0 fill-warning text-warning" aria-label="Đã đánh dấu" />}
        <span className="min-w-0 flex-1 truncate text-body" lang={lang === 'en' ? 'en' : undefined}>
          {summary}
        </span>
        <span className="hidden shrink-0 text-caption text-muted tabular-nums lg:inline">{choice}</span>
        <ChevronDown
          className={cx('size-4 shrink-0 text-faint transition-transform', open && 'rotate-180')}
          aria-hidden
        />
      </button>
      {open && (
        <div id={bodyId} className="space-y-4 border-t border-line px-5 pt-4 pb-5">
          <div className="flex flex-wrap items-center gap-2 text-caption">
            <span className="text-body font-medium tabular-nums lg:hidden">{choice}</span>
            <Badge tone="info">{kLabel(it.k)}</Badge>
            <Badge>{chapterLabel(it.chapter, 'short')}</Badge>
            {it.flagged && (
              <Badge tone="warning">
                <Flag className="size-3.5" /> Câu đang bị gắn cờ kiểm tra
              </Badge>
            )}
            <span className="ml-auto flex flex-wrap gap-x-3 text-muted">
              <span>Syllabus {it.syllabusRef}</span>
              <span>{mmss(it.timeSec)}</span>
              {it.changes > 0 && <span>đổi đáp án {it.changes} lần</span>}
              {it.seenBefore > 0 && <span>đã gặp {it.seenBefore} lần trước</span>}
            </span>
          </div>
          <p className="-mt-2 flex min-w-0 flex-wrap items-baseline gap-x-2 text-caption text-muted">
            <LoName lo={it.lo} codeFirst className="max-w-full" />
          </p>
          <QuestionBody
            translatable
            reviewLang={lang}
            stem={it.stem}
            options={it.options}
            select={it.select}
            selected={it.given}
            correct={it.correct}
          />
          {it.explanation && (
            <div className="space-y-2 rounded-card bg-surface-2 p-4 text-body" data-testid="istqb-explanation">
              <p className="flex items-center gap-1.5 text-caption font-semibold text-muted">
                <BookOpen className="size-3.5" /> Giải thích
              </p>
              <p>
                <b>Khái niệm:</b> {it.explanation.conceptVi}
              </p>
              <p>{it.explanation.explanationVi}</p>
              <ul className="space-y-1">
                {it.options.map((o) => (
                  <li key={o.key} className={cx(it.correct.includes(o.key) && 'text-success')}>
                    <b className="uppercase">{o.key}.</b> {it.explanation!.optionsVi[o.key]}
                  </li>
                ))}
              </ul>
              {it.misconception && (
                <p className="text-warning">
                  <b>Lỗi tư duy có thể gặp:</b> {PATTERN_VI[it.misconception] ?? it.misconception}
                </p>
              )}
              <p className="text-muted">
                <b>Ví dụ:</b> {it.explanation.exampleVi}
              </p>
              {it.explanation.writtenBy && <p className="text-caption text-faint">{it.explanation.writtenBy}</p>}
            </div>
          )}
          {d && (
            <div
              className="space-y-2 rounded-card border border-accent/40 bg-accent/[0.05] p-4 text-body"
              data-testid={`istqb-deep-${it.index}`}
            >
              <p className="flex items-center gap-1.5 text-caption font-semibold text-accent">
                <Sparkles className="size-3.5" /> Giải thích sâu (AI, theo syllabus mục{' '}
                {d.syllabusRef || it.syllabusRef})
              </p>
              <p>
                <b>Khái niệm được hỏi:</b> {d.conceptVi}
              </p>
              <p>
                <b>Vì sao đáp án {keysText(it.correct)} đúng:</b> {d.whyCorrectVi}
              </p>
              <ul className="space-y-1">
                {it.options.map((o) =>
                  d.optionsVi[o.key] ? (
                    <li key={o.key}>
                      <b className="uppercase">{o.key}.</b> {d.optionsVi[o.key]}
                    </li>
                  ) : null,
                )}
              </ul>
              <p>
                <b>{it.ok ? 'Điều cần chắc chắn bạn hiểu' : 'Hiểu nhầm đằng sau lựa chọn của bạn'}:</b>{' '}
                {d.misconceptionVi}
              </p>
              <p className="text-muted">
                <b>Ví dụ thực tế:</b> {d.exampleVi}
              </p>
              <div className="rounded-control bg-surface p-3">
                <div className="mb-2 text-caption font-semibold text-muted">
                  Câu kiểm chứng mới (cùng khái niệm, tình huống khác)
                </div>
                <VerifyQuestion reportId={deep!.id} check={d.check} previous={it.check} />
              </div>
            </div>
          )}
          <footer className="flex flex-wrap items-center gap-2 border-t border-line pt-3">
            {!d && (
              <Button
                size="sm"
                icon={<Sparkles className="size-4" />}
                loading={busy}
                disabled={net.disabled}
                title={net.title}
                onClick={() => void ask()}
                data-testid={`istqb-explain-${it.index}`}
              >
                <NetLabel online={online}>
                  {it.ok
                    ? 'Bạn chọn đúng – kiểm tra hiểu thật bằng câu mới (AI)'
                    : 'Giải thích sâu + câu kiểm chứng (AI)'}
                </NetLabel>
              </Button>
            )}
            <Button
              size="sm"
              variant="ghost"
              icon={<MessageCircleQuestion className="size-4" />}
              onClick={() => navigate(`/istqb/tutor?attempt=${attemptId}&index=${it.index}`)}
            >
              Hỏi gia sư về câu này
            </Button>
            <Button
              size="sm"
              variant="ghost"
              icon={<GraduationCap className="size-4" />}
              onClick={() => navigate(`/istqb/learn/${it.lo}`)}
            >
              Học lại {it.lo}
            </Button>
          </footer>
          {err && <p className="text-body text-danger">{err}</p>}
          <p className="text-caption text-faint">{it.originLabel}</p>
        </div>
      )}
    </article>
  )
}

// Câu kiểm tra mới của phần giải thích AI
function VerifyQuestion({
  reportId,
  check,
  previous,
}: {
  reportId: number
  check: ExplanationReport['check']
  previous: ReviewItem['check']
}) {
  const [sel, setSel] = useState<string[]>(previous ? [previous.chosen] : [])
  const [res, setRes] = useState<CheckAnswerResult | null>(
    previous ? { correct: previous.correct, answer: check.answer, explanationVi: check.explanationVi } : null,
  )
  const [err, setErr] = useState<string | null>(null)
  // Chọn đáp án cho câu kiểm tra
  const choose = async (k: string) => {
    if (res) return
    setSel([k])
    try {
      setRes(await api('istqb:checkAnswer', { reportId, key: k }))
    } catch (e) {
      setErr(toApiError(e).message)
    }
  }
  return (
    <div className="space-y-2">
      <QuestionBody
        stem={check.stem}
        options={check.options}
        select={1}
        selected={sel}
        onToggle={(k) => void choose(k)}
        correct={res ? res.answer : undefined}
      />
      {res && (
        <p
          className={res.correct ? 'text-body text-success' : 'text-body text-danger'}
          data-testid="istqb-check-result"
        >
          {res.correct
            ? 'Đúng – một dấu hiệu bạn hiểu khái niệm (đã lưu làm bằng chứng).'
            : 'Chưa đúng – khái niệm này cần học lại (đã lưu làm bằng chứng).'}{' '}
          <span className="text-text">{res.explanationVi}</span>
        </p>
      )}
      {err && <p className="text-body text-danger">{err}</p>}
    </div>
  )
}

// Kết quả bị ẩn khi đang có bài dở (main giấu đáp án tới lúc nộp): có lối làm tiếp ngay (PLAN 2.5, d-istqb-12)
function LockedResult() {
  const navigate = useNavigate()
  const { data } = useApi('istqb:overview', undefined, [])
  const running = data?.inProgress ?? null
  return (
    <Panel title="Kết quả tạm ẩn" icon={AlarmClock} tone="warning" testId="istqb-result-hidden">
      <p className="text-body text-muted">
        {running
          ? `Bạn đang làm dở “${running.title}”. Đáp án của mọi bài được ẩn tới khi bạn nộp bài đó, để bài đang làm không bị lộ đáp án.`
          : 'Đáp án được ẩn khi đang có bài làm dở, tới khi bạn nộp bài đó.'}
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button
          variant="primary"
          disabled={!running}
          onClick={() => running && navigate(`/istqb/exam/${running.attemptId}`)}
          data-testid="istqb-result-resume"
        >
          Làm tiếp bài đang dở
        </Button>
        <Button onClick={() => navigate('/istqb/history')}>Về Lịch sử</Button>
      </div>
    </Panel>
  )
}

// Trang kết quả bài đã nộp
export default function IstqbResultPage() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const titles = useLoTitles()
  const online = useOnline()
  const net = needsNetwork(online)
  const { data, error, reload } = useApi('istqb:result', { attemptId: id }, [id])
  const [filter, setFilter] = useState<'all' | 'wrong' | 'marked'>('wrong')
  const [openSet, setOpenSet] = useState<Set<number>>(() => new Set())
  const [current, setCurrent] = useState<number | null>(null)
  // Câu cần cuộn tới sau lần vẽ kế tiếp (sau khi đổi bộ lọc hoặc mở câu)
  const [jump, setJump] = useState<{ index: number; n: number } | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [batch, setBatch] = useState<{ done: number; total: number } | null>(null)
  const [refreshKey, setRefreshKey] = useState(0)
  const [offPrep, setOffPrep] = useState<DiagnosticPrep | null>(null)
  const reviewRef = useRef<HTMLDivElement>(null)
  const hist = useApi('istqb:history', {}, [id])
  const guard = useExamStart()
  const focusLos = useMemo(() => (data?.weakLos ?? []).slice(0, 5).map((w) => w.lo), [data])
  const focusKey = focusLos.join(',')

  // Bài mới: mọi câu gập lại, bộ lọc về Sai
  useEffect(() => {
    setOpenSet(new Set())
    setCurrent(null)
    setFilter('wrong')
  }, [id])

  // Mất mạng: đếm câu mới sẵn có cho "Luyện lại các LO sai" (không gọi AI) để báo trước khi thiếu câu
  useEffect(() => {
    if (online || !focusKey) {
      setOffPrep(null)
      return
    }
    let live = true
    api('istqb:prepareDiagnostic', { focusLos: focusKey.split(','), offline: true })
      .then((r) => live && setOffPrep(r))
      .catch(() => live && setOffPrep(null))
    return () => {
      live = false
    }
  }, [online, focusKey])

  // Cuộn tới câu vừa chọn (nút "Xem lại N câu sai", lưới nhảy câu, J/K)
  useEffect(() => {
    if (!jump) return
    const el = document.querySelector(`[data-testid="istqb-review-${jump.index}"]`)
    el?.scrollIntoView({ block: 'start', behavior: 'auto' })
  }, [jump])

  const items = useMemo(
    () => (data?.items ?? []).filter((it) => (filter === 'all' ? true : filter === 'wrong' ? !it.ok : it.marked)),
    [data, filter],
  )

  // Mở một câu và cuộn tới; câu không nằm trong bộ lọc hiện tại thì chuyển sang Tất cả
  const goTo = (index: number) => {
    const it = data?.items[index]
    if (!it) return
    const inFilter = filter === 'all' || (filter === 'wrong' ? !it.ok : it.marked)
    if (!inFilter) setFilter('all')
    setOpenSet((s) => new Set(s).add(index))
    setCurrent(index)
    setJump((j) => ({ index, n: (j?.n ?? 0) + 1 }))
  }

  // J/K: câu sau/câu trước trong danh sách đang lọc (bỏ qua khi đang gõ hay có hộp thoại)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return
      const k = e.key.toLowerCase()
      if (k !== 'j' && k !== 'k') return
      const t = e.target as HTMLElement | null
      if (t && (t.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName))) return
      if (document.querySelector('[role="dialog"]')) return
      if (!items.length) return
      const pos = current === null ? -1 : items.findIndex((x) => x.index === current)
      const nextPos = k === 'j' ? Math.min(items.length - 1, pos + 1) : Math.max(0, pos === -1 ? 0 : pos - 1)
      e.preventDefault()
      goTo(items[nextPos]!.index)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  if (error && error.code === 'exam_running') return <LockedResult />
  if (error) return <ErrorState error={error} onRetry={() => void reload()} />
  if (!data) return <LoadingBlock rows={4} />
  const s = data.summary
  const b = data.behaviour
  const graded = isGradedMode(data.mode)
  const outcome = outcomeLabel({ mode: data.mode, passed: s.passed })
  // Ngôn ngữ của chính bài làm: đề tiếng Việt khi bài chọn tiếng Việt, còn lại bản gốc tiếng Anh
  const lang: Lang = s.examLang === 'vi' ? 'vi' : 'en'
  const missing = data.passScore - s.score
  const notOk = data.items.filter((x) => !x.ok)
  const lateDrop =
    b.pressure.lateAnswered > 0 &&
    b.pressure.lateCorrectPct !== null &&
    b.pressure.earlyCorrectPct !== null &&
    b.pressure.lateCorrectPct < b.pressure.earlyCorrectPct - 10
  const offAvailable = offPrep ? offPrep.unseen.reduce((n, u) => n + u.count, 0) : null
  // Main cần ít nhất 3 câu mới để dựng bài; mất mạng mà không đủ thì khóa nút, lời báo nằm ngay dưới
  const diagBlocked = !online && offAvailable !== null && offAvailable < 3

  // Nút chính: mở câu sai đầu tiên (hoặc câu đầu khi không sai câu nào) và cuộn tới
  const reviewWrong = () => {
    const first = notOk[0] ?? data.items[0]
    if (!first) return
    setFilter(notOk.length ? 'wrong' : 'all')
    setOpenSet((x) => new Set(x).add(first.index))
    setCurrent(first.index)
    setJump((j) => ({ index: first.index, n: (j?.n ?? 0) + 1 }))
  }
  const toggle = (index: number) => {
    setCurrent(index)
    setOpenSet((x) => {
      const n = new Set(x)
      if (n.has(index)) n.delete(index)
      else n.add(index)
      return n
    })
  }

  // Tạo báo cáo lỗ hổng cho bài này
  const report = async () => {
    setBusy('report')
    setErr(null)
    try {
      const r = await api('istqb:report', { kind: 'attempt', attemptIds: [id] })
      navigate(`/istqb/reports/${r.id}`)
    } catch (e) {
      setErr(toApiError(e).message)
    } finally {
      setBusy(null)
    }
  }
  // Nhờ AI giải thích từng câu sai hoặc bỏ trống chưa có giải thích
  const explainAll = async () => {
    const todo = data.items.filter((it) => !it.ok && !it.explainReportId)
    setErr(null)
    setBatch({ done: 0, total: todo.length })
    try {
      for (const [n, it] of todo.entries()) {
        await api('istqb:explain', { attemptId: id, index: it.index })
        setBatch({ done: n + 1, total: todo.length })
      }
    } catch (e) {
      setErr(toApiError(e).message)
    } finally {
      setBatch(null)
      await reload()
      setRefreshKey((x) => x + 1)
    }
  }
  // Luyện lại các LO sai: bài chẩn đoán bằng câu chưa làm; mất mạng thì chỉ dùng câu sẵn có trong ngân hàng
  const diagnose = async () => {
    setBusy('diag')
    setErr(null)
    try {
      await guard.start(() => startDiagnostic(focusLos, data.nonNative, { offline: !online }))
    } catch (e) {
      setErr(toApiError(e).message)
    } finally {
      setBusy(null)
    }
  }

  // Một câu nhận xét: đề chuẩn/đề mẫu nói về ngưỡng đạt; bài luyện nói trung tính, hướng vào phần cần ôn
  const comment = graded
    ? s.passed
      ? `Vượt ngưỡng đạt (${data.passScore}/${s.max}) ${-missing} câu.`
      : `Cần ${data.passScore}/${s.max} câu để đạt – còn thiếu ${missing} câu.`
    : `Đúng ${s.correct}/${s.max}${data.weakLos.length ? ` · ${data.weakLos.length} LO cần ôn` : ''}.`
  const weakest = data.weakLos[0]

  return (
    <div className="space-y-6" data-testid="page-istqb-result">
      {guard.dialog}
      <BackLink to="/istqb/history" label="Lịch sử bài thi" className="mb-2" />

      <section className="rounded-card border border-line bg-surface p-6 shadow-card">
        <div className="flex flex-wrap items-center gap-6">
          <ScoreRing pct={s.pct} size={148} tone={graded ? undefined : 'info'} threshold={graded ? 65 : null}>
            <span
              className={cx(
                'font-display text-3xl font-semibold tabular-nums',
                graded ? toneText(toneOf(s.pct)) : 'text-info',
              )}
              data-testid="istqb-score"
            >
              {s.score}/{s.max}
            </span>
            <span className="text-caption text-muted tabular-nums">{s.pct}%</span>
          </ScoreRing>
          <div className="min-w-[16rem] flex-1 space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              {outcome && (
                <span className="inline-flex" data-testid="istqb-outcome">
                  <Badge tone={outcome.tone}>{outcome.vi}</Badge>
                </span>
              )}
              <Badge>{MODE_VI[data.mode]}</Badge>
              <span className="inline-flex items-center gap-1.5 text-caption text-muted">
                Nộp lúc {dateVi(s.submittedAt)}
                <span
                  className="inline-flex text-faint hover:text-muted"
                  tabIndex={0}
                  role="img"
                  title={`Syllabus ${data.syllabusVersion} · cấu trúc đề ${data.templateVersion} · cách chấm ${data.scoringVersion}`}
                  aria-label={`Phiên bản: syllabus ${data.syllabusVersion}, cấu trúc đề ${data.templateVersion}, cách chấm ${data.scoringVersion}`}
                  data-testid="istqb-result-versions"
                >
                  <Info className="size-4" aria-hidden />
                </span>
              </span>
            </div>
            <h1 className="font-display text-2xl font-semibold">{data.title}</h1>
            {(() => {
              const cmp = hist.data
                ? compareWithPrevious({ ...s, id, mode: data.mode, submittedAt: s.submittedAt }, hist.data)
                : null
              return cmp ? (
                <p
                  className={cx(
                    'text-body font-medium',
                    cmp.tone === 'up' ? 'text-success' : cmp.tone === 'down' ? 'text-warning' : 'text-muted',
                  )}
                  data-testid="istqb-compare"
                >
                  {cmp.text}
                </p>
              ) : null
            })()}
            <p className="text-body" data-testid="istqb-result-comment">
              {comment}
            </p>
            {data.mode !== 'standard' && (
              <p className="text-caption text-muted">
                Bài này không theo phân bổ đề thi thật nên điểm không dùng để dự đoán kết quả thi.
              </p>
            )}
            <div>
              <StackBar
                parts={[
                  { value: s.correct, tone: 'success', label: 'Đúng' },
                  { value: s.wrong, tone: 'danger', label: 'Sai' },
                  { value: s.skipped, tone: 'warning', label: 'Bỏ trống' },
                ]}
                className="h-2.5 w-full"
              />
              <div className="mt-1.5 flex flex-wrap gap-x-4 text-caption text-muted tabular-nums">
                <span>
                  <span className="mr-1 inline-block size-2 rounded-full bg-success" />
                  Đúng {s.correct}
                </span>
                <span>
                  <span className="mr-1 inline-block size-2 rounded-full bg-danger" />
                  Sai {s.wrong}
                </span>
                <span>
                  <span className="mr-1 inline-block size-2 rounded-full bg-warning" />
                  Bỏ trống {s.skipped}
                </span>
              </div>
            </div>
          </div>
          <dl className="grid min-w-[12rem] grid-cols-2 gap-x-6 gap-y-3 text-body sm:grid-cols-1">
            <div>
              <dt className="flex items-center gap-1.5 text-caption text-muted">
                <Timer className="size-3.5" /> Thời gian làm
              </dt>
              <dd className="font-semibold tabular-nums">
                {mmss(s.durationSec)} <span className="text-caption font-normal text-faint">/ {data.minutes} phút</span>
              </dd>
            </div>
            <div>
              <dt className="flex items-center gap-1.5 text-caption text-muted">
                <AlarmClock className="size-3.5" /> TB mỗi câu
              </dt>
              <dd className="font-semibold tabular-nums">
                {s.avgTimeSec}s{' '}
                <span className="text-caption font-normal text-faint">
                  đúng {b.avgTimeCorrectSec ?? '–'}s · sai {b.avgTimeWrongSec ?? '–'}s
                </span>
              </dd>
            </div>
            <div>
              <dt className="flex items-center gap-1.5 text-caption text-muted">
                <Repeat className="size-3.5" /> Đổi đáp án
              </dt>
              <dd className="font-semibold tabular-nums">
                {b.changed}{' '}
                <span className="text-caption font-normal text-faint">
                  đúng→sai {b.changedCorrectToWrong} · sai→đúng {b.changedWrongToCorrect}
                </span>
              </dd>
            </div>
          </dl>
        </div>
        <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-line pt-4">
          <Button
            variant="primary"
            icon={<ListChecks className="size-4" />}
            onClick={reviewWrong}
            disabled={!data.items.length}
            data-testid="istqb-review-wrong"
          >
            {notOk.length ? REVIEW_TEXT.reviewWrong(notOk.length) : REVIEW_TEXT.reviewAll}
          </Button>
          <Button
            variant="ghost"
            icon={<FileSearch className="size-4" />}
            loading={busy === 'report'}
            disabled={net.disabled}
            title={net.title ?? 'Báo cáo lỗ hổng của bài này do AI viết'}
            onClick={() => void report()}
            data-testid="istqb-report"
          >
            <NetLabel online={online}>Báo cáo đánh giá</NetLabel>
          </Button>
        </div>
        {err && <p className="mt-2 text-body text-danger">{err}</p>}
      </section>

      <section aria-labelledby="istqb-review-title">
        {/* Tiêu đề giữ một dòng; bộ lọc và nút AI xuống hàng khi không đủ chỗ (1024) */}
        <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-2">
          <h2 id="istqb-review-title" className="mr-auto shrink-0 text-body-lg font-semibold whitespace-nowrap">
            Xem lại từng câu
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            {notOk.some((it) => !it.explainReportId) && (
              <Button
                size="sm"
                icon={<Sparkles className="size-4" />}
                loading={!!batch}
                disabled={net.disabled}
                title={net.title}
                onClick={() => void explainAll()}
                data-testid="istqb-explain-all"
              >
                {batch ? (
                  `Đang giải thích ${batch.done}/${batch.total}`
                ) : (
                  <NetLabel online={online}>Giải thích câu sai bằng AI</NetLabel>
                )}
              </Button>
            )}
            <FilterChips
              value={filter}
              onChange={setFilter}
              label="Lọc câu xem lại"
              items={[
                { value: 'wrong', label: 'Sai/bỏ trống', count: notOk.length },
                { value: 'marked', label: 'Đã đánh dấu', count: data.items.filter((x) => x.marked).length },
                { value: 'all', label: 'Tất cả', count: data.items.length },
              ]}
            />
          </div>
        </div>
        <div
          ref={reviewRef}
          className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_15rem] xl:items-start"
          data-testid="istqb-review-list"
        >
          <ReviewNavigator
            items={data.items.map((it) => ({ state: stateOf(it), marked: it.marked }))}
            current={current}
            onGo={goTo}
            testIdPrefix="istqb"
            className="xl:sticky xl:top-4 xl:order-2"
          />
          <div className="min-w-0 space-y-3 xl:order-1">
            {items.length === 0 ? (
              <p className="rounded-card border border-dashed border-line p-6 text-center text-body text-muted">
                {filter === 'wrong'
                  ? 'Không có câu sai hay bỏ trống – làm tốt lắm!'
                  : 'Không có câu nào được đánh dấu.'}
              </p>
            ) : (
              <>
                {items.map((it) => (
                  <ItemCard
                    key={it.index}
                    it={it}
                    attemptId={id}
                    refreshKey={refreshKey}
                    lang={lang}
                    open={openSet.has(it.index)}
                    current={current === it.index}
                    onToggle={() => toggle(it.index)}
                    online={online}
                  />
                ))}
                <p className="text-caption text-faint">Bấm một câu để mở đề và giải thích · {REVIEW_TEXT.keysHint}</p>
              </>
            )}
          </div>
        </div>
      </section>

      <Panel title="Bước tiếp theo" icon={Stethoscope} testId="istqb-next-steps">
        {data.weakLos.length > 0 ? (
          <div className="space-y-4">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  icon={<Stethoscope className="size-4" />}
                  loading={busy === 'diag'}
                  disabled={diagBlocked}
                  onClick={() => void diagnose()}
                  data-testid="istqb-diagnose"
                >
                  Luyện lại các LO sai
                </Button>
                {weakest && (
                  <Button
                    variant="ghost"
                    icon={<GraduationCap className="size-4" />}
                    onClick={() => navigate(`/istqb/learn/${weakest.lo}`)}
                  >
                    Học lại {weakest.lo}
                  </Button>
                )}
                <Button variant="ghost" icon={<House className="size-4" />} onClick={() => navigate('/istqb')}>
                  Về trang ISTQB
                </Button>
              </div>
              <p className="text-caption text-muted" data-testid="istqb-diagnose-note">
                {!online && offPrep?.notes.length
                  ? offPrep.notes.join(' ')
                  : `Bài ngắn chỉ gồm câu bạn chưa làm, của ${Math.min(5, data.weakLos.length)} LO sai trong bài này.`}
              </p>
            </div>
            <div data-testid="istqb-weak-los">
              <p className="mb-1 text-caption text-muted">
                {data.weakLos.length} mục tiêu học (LO) làm sai trong bài này · {CONFIDENCE.low}: một bài chưa đủ để kết
                luận
              </p>
              <ul className="-mx-2 divide-y divide-line">
                {data.weakLos.map((w) => (
                  <li key={w.lo}>
                    <button
                      type="button"
                      onClick={() => navigate(`/istqb/learn/${w.lo}`)}
                      className="flex w-full items-center gap-3 rounded-control px-2 py-2 text-left text-body transition-colors hover:bg-surface-2"
                      title="Mở bài học của LO này"
                    >
                      <span className="w-20 shrink-0 text-caption text-muted tabular-nums">{w.lo}</span>
                      <span
                        className="min-w-0 flex-1 truncate"
                        title={w.text}
                        lang={titles.get(w.lo) ? undefined : 'en'}
                      >
                        {titles.get(w.lo) ?? w.text}
                      </span>
                      <span className="shrink-0 text-caption text-muted tabular-nums">
                        đúng {w.correct}/{w.answered}
                      </span>
                      <GraduationCap className="size-4 shrink-0 text-faint" />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-3">
            <p className="text-body text-muted">Không có LO nào sai trong bài này.</p>
            <Button variant="ghost" icon={<House className="size-4" />} onClick={() => navigate('/istqb')}>
              Về trang ISTQB
            </Button>
          </div>
        )}
      </Panel>

      <details className="group rounded-card border border-line bg-surface shadow-card" data-testid="istqb-analysis">
        <summary className="flex cursor-pointer list-none items-center gap-3 rounded-card p-5 hover:bg-surface-2">
          <BarChart3 className="size-[18px] text-accent" aria-hidden />
          <span className="font-display text-body-lg font-semibold">Phân tích bài này</span>
          <span className="text-caption text-muted">Theo chương, theo cấp K, thời gian</span>
          <ChevronDown className="ml-auto size-4 text-faint transition-transform group-open:rotate-180" aria-hidden />
        </summary>
        <div className="grid gap-6 border-t border-line p-5 2xl:grid-cols-2">
          <Panel title="Theo chương" icon={Layers} subtitle="Vạch dọc là ngưỡng đạt 65%">
            <div className="space-y-0.5">
              {data.chapters
                .filter((c) => c.answered)
                .map((c) => (
                  <Meter
                    key={c.key}
                    wide
                    label={<ChapterName n={c.key} />}
                    title={chapterLabel(c.key)}
                    value={c.pct}
                    detail={`${c.correct}/${c.answered}`}
                  />
                ))}
            </div>
          </Panel>
          <Panel title="Theo cấp K" icon={Brain} subtitle="Cấp nhận thức của câu hỏi">
            <div className="space-y-0.5">
              {data.kLevels
                .filter((k) => k.answered)
                .map((k) => (
                  <Meter key={k.key} label={kLabel(k.key)} value={k.pct} detail={`${k.correct}/${k.answered}`} />
                ))}
            </div>
            <div className="mt-4 space-y-2">
              {b.pressure.lateAnswered > 0 && (
                <Callout tone={lateDrop ? 'warning' : 'neutral'} icon={AlarmClock}>
                  Cuối giờ (15% thời gian cuối): {b.pressure.lateAnswered} câu, đúng {pct(b.pressure.lateCorrectPct)} so
                  với {pct(b.pressure.earlyCorrectPct)} trước đó.
                </Callout>
              )}
              {b.fastWrong > 0 && (
                <Callout tone="warning" icon={Zap}>
                  {b.fastWrong} câu K2/K3 trả lời sai dưới 20 giây (có thể đoán).
                </Callout>
              )}
              {data.memory.repeated > 0 && (
                <Callout tone={data.memory.possibleMemorisation ? 'warning' : 'neutral'} icon={Repeat}>
                  Câu đã gặp: đúng {pct(data.memory.repeatPct)}; câu mới: đúng {pct(data.memory.newPct)}.
                  {data.memory.possibleMemorisation && ' Có dấu hiệu nhớ đáp án hơn là hiểu.'}
                </Callout>
              )}
            </div>
          </Panel>
        </div>
      </details>
    </div>
  )
}

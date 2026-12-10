// Kết quả bài đã nộp: vòng điểm, đúng/sai/bỏ trống, chương, cấp K, hành vi, kiến thức cần cải thiện và xem lại từng câu
import { compareWithPrevious } from '../../shared/compare'
import {
  AlarmClock,
  BookOpen,
  Brain,
  FileSearch,
  Flag,
  GraduationCap,
  Layers,
  ListChecks,
  MessageCircleQuestion,
  Repeat,
  Sparkles,
  Stethoscope,
  Timer,
  Zap,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { Badge, Button, ErrorState, FilterChips, LoadingBlock, Section, cx } from '@/components/ui'
import { api, toApiError, useApi } from '@/lib/api'
import type { CheckAnswerResult, ExplanationReport, ReviewItem } from '../../shared/views'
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
import { chapterLabel, kLabel } from '../labels'
import { useLoTitles } from '../loTitles'

// Thẻ xem lại một câu: đáp án, lựa chọn, giải thích
function ItemCard({ it, attemptId, refreshKey }: { it: ReviewItem; attemptId: string; refreshKey: number }) {
  const navigate = useNavigate()
  const [deep, setDeep] = useState<{ id: number; data: ExplanationReport } | null>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  // Giải thích AI đã lưu được hiện lại, không hỏi AI lần nữa
  useEffect(() => {
    if (!it.explainReportId || deep?.id === it.explainReportId) return
    let live = true
    api('istqb:reportGet', { id: it.explainReportId })
      .then((r) => live && setDeep({ id: r.id, data: r.data as ExplanationReport }))
      .catch(() => undefined)
    return () => {
      live = false
    }
  }, [it.explainReportId, refreshKey, deep?.id])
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
  const tone = it.ok ? 'success' : it.skipped ? 'warning' : 'danger'
  return (
    <article
      className={cx(
        'space-y-4 rounded-card border border-l-4 border-line bg-surface p-5 shadow-card',
        tone === 'success' ? 'border-l-success' : tone === 'warning' ? 'border-l-warning' : 'border-l-danger',
      )}
      data-testid={`istqb-review-${it.index}`}
    >
      <header className="flex flex-wrap items-center gap-2 text-caption">
        <span className="font-display text-body-lg font-semibold">Câu {it.index + 1}</span>
        <Badge tone={tone}>{it.ok ? 'Đúng' : it.skipped ? 'Bỏ trống' : 'Sai'}</Badge>
        <Badge tone="info">{kLabel(it.k)}</Badge>
        <Badge>{chapterLabel(it.chapter, 'short')}</Badge>
        {it.marked && (
          <Badge tone="warning">
            <Flag className="size-3.5" /> Đã đánh dấu
          </Badge>
        )}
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
      </header>
      <p className="-mt-2 flex min-w-0 flex-wrap items-baseline gap-x-2 text-caption text-muted">
        <LoName lo={it.lo} codeFirst className="max-w-full" />
        <span className="basis-full">{it.originLabel}</span>
      </p>
      <QuestionBody
        translatable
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
            <Sparkles className="size-3.5" /> Giải thích sâu (AI, theo syllabus mục {d.syllabusRef || it.syllabusRef})
          </p>
          <p>
            <b>Khái niệm được hỏi:</b> {d.conceptVi}
          </p>
          <p>
            <b>Vì sao đáp án {it.correct.map((c) => c.toUpperCase()).join(', ')} đúng:</b> {d.whyCorrectVi}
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
            <b>{it.ok ? 'Điều cần chắc chắn bạn hiểu' : 'Hiểu nhầm đằng sau lựa chọn của bạn'}:</b> {d.misconceptionVi}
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
            onClick={() => void ask()}
            data-testid={`istqb-explain-${it.index}`}
          >
            {it.ok ? 'Bạn chọn đúng – kiểm tra hiểu thật bằng câu mới (AI)' : 'Giải thích sâu + câu kiểm chứng (AI)'}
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
          Bài học {it.lo}
        </Button>
      </footer>
      {err && <p className="text-body text-danger">{err}</p>}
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
  const { data, error, reload } = useApi('istqb:result', { attemptId: id }, [id])
  const [filter, setFilter] = useState<'all' | 'wrong' | 'marked'>('wrong')
  const [busy, setBusy] = useState<string | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [batch, setBatch] = useState<{ done: number; total: number } | null>(null)
  const [refreshKey, setRefreshKey] = useState(0)
  const hist = useApi('istqb:history', {}, [id])
  const guard = useExamStart()

  if (error && error.code === 'exam_running') return <LockedResult />
  if (error) return <ErrorState error={error} onRetry={() => void reload()} />
  if (!data) return <LoadingBlock rows={4} />
  const s = data.summary
  const b = data.behaviour
  const items = data.items.filter((it) => (filter === 'all' ? true : filter === 'wrong' ? !it.ok : it.marked))
  const missing = data.passScore - s.score
  const lateDrop =
    b.pressure.lateAnswered > 0 &&
    b.pressure.lateCorrectPct !== null &&
    b.pressure.earlyCorrectPct !== null &&
    b.pressure.lateCorrectPct < b.pressure.earlyCorrectPct - 10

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
  // Bắt đầu chẩn đoán trên các LO yếu
  const diagnose = async () => {
    setBusy('diag')
    setErr(null)
    try {
      await guard.start(() =>
        startDiagnostic(
          data.weakLos.slice(0, 5).map((w) => w.lo),
          data.nonNative,
        ),
      )
    } catch (e) {
      setErr(toApiError(e).message)
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="space-y-6" data-testid="page-istqb-result">
      {guard.dialog}
      <BackLink to="/istqb/history" label="Lịch sử bài thi" className="mb-2" />

      <section className="rounded-card border border-line bg-surface p-6 shadow-card">
        <div className="flex flex-wrap items-center gap-6">
          <ScoreRing pct={s.pct} size={148}>
            <span
              className={cx('font-display text-3xl font-semibold tabular-nums', toneText(toneOf(s.pct)))}
              data-testid="istqb-score"
            >
              {s.score}/{s.max}
            </span>
            <span className="text-caption text-muted tabular-nums">{s.pct}%</span>
          </ScoreRing>
          <div className="min-w-[16rem] flex-1 space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={s.passed ? 'success' : 'danger'}>{s.passed ? 'Đạt' : 'Chưa đạt'}</Badge>
              <Badge>{MODE_VI[data.mode]}</Badge>
              <span className="text-caption text-muted">Nộp lúc {dateVi(s.submittedAt)}</span>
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
            <p className="text-body text-muted">
              {s.passed
                ? `Vượt ngưỡng đạt (${data.passScore}/${s.max}) ${-missing} câu.`
                : `Cần ${data.passScore}/${s.max} câu để đạt – còn thiếu ${missing} câu.`}
              {data.mode !== 'standard' &&
                ' Bài này không theo phân bổ đề thi thật nên điểm không dùng để dự đoán kết quả thi.'}
            </p>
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
            icon={<FileSearch className="size-4" />}
            loading={busy === 'report'}
            onClick={() => void report()}
            data-testid="istqb-report"
          >
            Báo cáo đánh giá
          </Button>
          {data.weakLos.length > 0 && (
            <Button
              icon={<Stethoscope className="size-4" />}
              loading={busy === 'diag'}
              onClick={() => void diagnose()}
              data-testid="istqb-diagnose"
            >
              Chẩn đoán các LO sai (câu mới)
            </Button>
          )}
          <span className="ml-auto text-caption text-faint">
            syllabus {data.syllabusVersion} · cấu trúc {data.templateVersion} · chấm điểm {data.scoringVersion}
          </span>
        </div>
        {err && <p className="mt-2 text-body text-danger">{err}</p>}
      </section>

      <div className="grid gap-6 xl:grid-cols-2">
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

      {data.weakLos.length > 0 && (
        <Panel
          title="Kiến thức cần cải thiện"
          icon={ListChecks}
          tone="danger"
          subtitle={`${data.weakLos.length} mục tiêu học (LO) làm sai trong bài này · ${CONFIDENCE.low}: một bài chưa đủ để kết luận`}
          testId="istqb-weak-los"
        >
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
                  <span className="min-w-0 flex-1 truncate" title={w.text} lang={titles.get(w.lo) ? undefined : 'en'}>
                    {titles.get(w.lo) ?? w.text}
                  </span>
                  <span className="shrink-0 text-caption text-danger tabular-nums">
                    đúng {w.correct}/{w.answered}
                  </span>
                  <GraduationCap className="size-4 shrink-0 text-faint" />
                </button>
              </li>
            ))}
          </ul>
        </Panel>
      )}

      <Section
        title="Xem lại từng câu"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {data.items.some((it) => !it.ok && !it.explainReportId) && (
              <Button
                size="sm"
                icon={<Sparkles className="size-4" />}
                loading={!!batch}
                onClick={() => void explainAll()}
                data-testid="istqb-explain-all"
              >
                {batch ? `Đang giải thích ${batch.done}/${batch.total}` : 'Giải thích tất cả câu sai (AI)'}
              </Button>
            )}
            <FilterChips
              value={filter}
              onChange={setFilter}
              items={[
                { value: 'wrong', label: 'Sai/bỏ trống', count: data.items.filter((x) => !x.ok).length },
                { value: 'marked', label: 'Đã đánh dấu', count: data.items.filter((x) => x.marked).length },
                { value: 'all', label: 'Tất cả', count: data.items.length },
              ]}
            />
          </div>
        }
      >
        {items.length === 0 ? (
          <p className="rounded-card border border-dashed border-line p-6 text-center text-body text-muted">
            {filter === 'wrong' ? 'Không có câu sai hay bỏ trống – làm tốt lắm!' : 'Không có câu nào được đánh dấu.'}
          </p>
        ) : (
          <div className="space-y-4">
            {items.map((it) => (
              <ItemCard key={it.index} it={it} attemptId={id} refreshKey={refreshKey} />
            ))}
          </div>
        )}
      </Section>
    </div>
  )
}

// Kết quả một bài ISTQB (làm trên điện thoại hay máy tính). Thứ tự PLAN UX 2.6: thẻ điểm + một câu nhận xét → nút chính
// "Xem lại N câu sai" → xem lại từng câu (lưới nhảy câu, câu gập sẵn, lọc Sai / Đánh dấu / Tất cả; giải thích sâu bằng AI
// và câu kiểm chứng mới, hỏi gia sư) → Bước tiếp theo (Luyện lại các LO sai, Báo cáo đánh giá) → Phân tích bài này (gập).
// Mất mạng: chỉ Báo cáo đánh giá và Giải thích bằng AI bị khóa, ghi "Cần mạng".
import {
  AlarmClock,
  BarChart3,
  CheckCircle2,
  ChevronDown,
  FileSearch,
  Flag,
  GraduationCap,
  ListChecks,
  MessageCircleQuestion,
  Repeat,
  Sparkles,
  Stethoscope,
  Target,
  XCircle,
  Zap,
} from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { LO_BY_ID } from '@modules/istqb/main/content'
import {
  behaviourOf,
  breakdown,
  CONFIDENCE_VI,
  isCorrect,
  isSkipped,
  memorySignal,
} from '@modules/istqb/shared/analysis'
import { compareWithPrevious } from '@modules/istqb/shared/compare'
import type { AttemptItem, AttemptRecord } from '@modules/istqb/shared/types'
import type { ExplanationReport } from '@modules/istqb/shared/views'
import { chapterLabel, ISTQB_TERMS, kLabel } from '@shared/istqbLabels'
import { attemptExamLang, readExamLang } from '@shared/istqbExamLang'
import { outcomeOf, PRACTICE_NOTE, RESULT_TEXT, resultSummary } from '@shared/istqbResult'
import { needsNetwork, useOnline } from '@shared/useOnline'
import { runningAttemptText } from '@shared/focusExit'
import { ReviewGrid } from '../../components/ExamKit'
import { usePageTitle } from '../../components/Page'
import { Callout } from '../../components/panels'
import {
  Button,
  Card,
  Chip,
  cx,
  Empty,
  LinkButton,
  NotFoundState,
  Notice,
  SectionTitle,
  Segmented,
  Stat,
} from '../../components/ui'
import { aiErrorText } from '../../lib/ai'
import { newReportHref, reportHref } from '../../lib/istqb-analysis/reports'
import { diagnoseHref } from '../../lib/istqb-analysis/views'
import { clock, modeLabel } from '../../lib/istqb'
import {
  checkAnswerRow,
  explainedItems,
  itemSubject,
  runExplain,
  weakLosOf,
  type CheckRecord,
} from '../../lib/istqb-practice/explain'
import { applyWrites } from '../../lib/istqb-practice/local'
import { useApp } from '../../store'
import { usePrefs } from '../../usePrefs'
import {
  ask,
  fmtDate,
  GroupBar,
  loName,
  newRowKey,
  now,
  OptionButton,
  ReviewCard,
  useIstqb,
  usePracticeData,
  useRunning,
} from './parts'

type Filter = 'wrong' | 'marked' | 'all'
const pctText = (n: number | null | undefined) => (n === null || n === undefined ? '–' : `${n}%`)
const loText = (lo: string) => LO_BY_ID.get(lo)?.text ?? ''

// Ô nhắc về hành vi làm bài
// Câu kiểm chứng mới của phần giải thích AI: trả lời một lần, lưu làm bằng chứng
function VerifyQuestion({
  reportKey,
  check,
  previous,
  attemptId,
  index,
  lo,
}: {
  reportKey: string
  check: ExplanationReport['check']
  previous: CheckRecord | null
  attemptId: string
  index: number
  lo: string
}) {
  const [chosen, setChosen] = useState<string | null>(previous?.chosen ?? null)
  const done = chosen !== null
  const correct = done && check.answer.includes(chosen)
  const choose = (k: string) => {
    if (done) return
    setChosen(k)
    applyWrites({
      rows: [
        checkAnswerRow(
          { reportKey, attemptId, index, lo, chosen: k, correct: check.answer.includes(k) },
          now(),
          newRowKey(),
        ),
      ],
      localQuestions: [],
      localEvents: [],
      localTutor: [],
    })
  }
  return (
    <div className="space-y-2">
      <p className="whitespace-pre-wrap text-body">{check.stem}</p>
      <div className="space-y-2">
        {check.options.map((o) => (
          <OptionButton
            key={o.key}
            k={o.key}
            text={o.text}
            multi={false}
            selected={chosen === o.key}
            state={
              done
                ? check.answer.includes(o.key)
                  ? chosen === o.key
                    ? 'correct'
                    : 'missed'
                  : chosen === o.key
                    ? 'wrong'
                    : null
                : null
            }
            disabled={done}
            onClick={() => choose(o.key)}
          />
        ))}
      </div>
      {done && (
        <p className={cx('text-body', correct ? 'text-success' : 'text-danger')} data-testid="istqb-check-result">
          {correct
            ? 'Đúng – một dấu hiệu bạn hiểu khái niệm (đã lưu làm bằng chứng).'
            : 'Chưa đúng – khái niệm này cần học lại (đã lưu làm bằng chứng).'}{' '}
          <span className="text-text">{check.explanationVi}</span>
        </p>
      )}
    </div>
  )
}

// Phần thêm của một câu: giải thích sâu AI, câu kiểm chứng, hỏi gia sư, bài học
function ItemExtra({
  a,
  it,
  index,
  deep,
  check,
  busy,
  onExplain,
  err,
}: {
  a: AttemptRecord
  it: AttemptItem
  index: number
  deep: { key: string; data: ExplanationReport } | undefined
  check: CheckRecord | null
  busy: boolean
  onExplain: () => void
  err: string | null
}) {
  const ok = isCorrect(it)
  const d = deep?.data
  // Giải thích bằng AI cần mạng: ngoại tuyến thì nút bị khóa, ghi "Cần mạng" (PLAN 2.6)
  const net = needsNetwork(useOnline())
  return (
    <div className="space-y-3">
      {d && (
        <div
          className="space-y-2 rounded-card border border-accent/40 bg-accent/5 p-3 text-body leading-relaxed"
          data-testid={`istqb-deep-${index}`}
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
            <b>{ok ? 'Điều cần chắc chắn bạn hiểu' : 'Hiểu nhầm đằng sau lựa chọn của bạn'}:</b> {d.misconceptionVi}
          </p>
          <p className="text-muted">
            <b>Ví dụ thực tế:</b> {d.exampleVi}
          </p>
          <Link
            to={reportHref(deep.key)}
            className="inline-flex min-h-11 items-center text-caption font-medium text-accent underline"
            data-testid={`istqb-deep-report-${index}`}
          >
            Mở báo cáo giải thích (lưu trong Báo cáo)
          </Link>
          <div className="rounded-control bg-surface p-3">
            <div className="mb-2 text-caption font-semibold text-muted">
              Câu kiểm chứng mới (cùng khái niệm, tình huống khác)
            </div>
            <VerifyQuestion
              reportKey={deep.key}
              check={d.check}
              previous={check}
              attemptId={a.id}
              index={index}
              lo={it.lo}
            />
          </div>
        </div>
      )}
      <div className="grid grid-cols-1 gap-2">
        {!d && (
          <div>
            <Button
              icon={<Sparkles className="size-4" />}
              loading={busy}
              disabled={net.disabled}
              title={net.title}
              onClick={onExplain}
              className="h-auto min-h-11 w-full whitespace-normal py-2"
              data-testid={`istqb-explain-${index}`}
            >
              {ok ? 'Kiểm tra hiểu thật bằng câu mới (AI)' : RESULT_TEXT.explainAi}
            </Button>
            {net.note ? (
              <p className="mt-1 text-caption text-muted">{net.note}</p>
            ) : (
              !ok && <p className="mt-1 text-caption text-muted">Kèm một câu kiểm chứng mới cùng khái niệm.</p>
            )}
          </div>
        )}
        <LinkButton
          to={`/istqb/tutor?attempt=${encodeURIComponent(a.id)}&index=${index}`}
          variant="ghost"
          className="w-full"
          icon={<MessageCircleQuestion className="size-4" />}
        >
          Hỏi gia sư về câu này
        </LinkButton>
      </div>
      {err && <Notice tone="danger">{err}</Notice>}
    </div>
  )
}

export default function IstqbResult() {
  usePageTitle('Kết quả', { back: '/istqb/history' })
  const [acct] = usePrefs()
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const lang = useApp((s) => s.lang)
  const cache = useApp((s) => s.cache)
  const { attempts } = useIstqb()
  const { latest } = usePracticeData()
  const running = useRunning()
  const online = useOnline()
  const net = needsNetwork(online)
  const a = attempts.find((x) => x.id === id)
  const [filter, setFilter] = useState<Filter>('wrong')
  const [busy, setBusy] = useState<number | null>(null)
  const [errs, setErrs] = useState<Record<number, string>>({})
  const [batch, setBatch] = useState<{ done: number; total: number } | null>(null)
  const [batchErr, setBatchErr] = useState<string | null>(null)
  // Câu cần mở và cuộn tới sau lần vẽ kế tiếp (từ lưới câu hoặc nút "Xem lại N câu sai")
  const [focusItem, setFocusItem] = useState<number | null>(null)

  const data = useMemo(
    () =>
      a
        ? {
            ...breakdown([a]),
            behaviour: behaviourOf(a),
            memory: memorySignal(a),
            weakLos: weakLosOf(a, loText),
          }
        : null,
    [a],
  )
  const explained = useMemo(() => explainedItems(cache, id), [cache, id])
  const flagged = useMemo(() => new Set(latest.filter((q) => q.status === 'flagged').map((q) => q.id)), [latest])
  const cmp = a
    ? compareWithPrevious(
        a,
        attempts.filter((x) => x.status === 'submitted'),
      )
    : null

  useEffect(() => {
    if (focusItem === null) return
    const el = document.querySelector<HTMLDetailsElement>(`[data-testid="istqb-review-${focusItem}"]`)
    if (el) {
      el.open = true
      el.scrollIntoView({ block: 'start' })
      el.querySelector('summary')?.focus({ preventScroll: true })
    }
    setFocusItem(null)
  }, [focusItem, filter])

  if (!a || !data)
    return (
      <NotFoundState
        message="Có thể bài chưa đồng bộ về máy này. Khi có mạng, bài sẽ tự hiện trong lịch sử."
        backTo="/istqb/history"
        backLabel="Về lịch sử"
      />
    )
  if (a.status !== 'submitted')
    return (
      <Empty
        title="Bài này chưa nộp"
        description="Kết quả chỉ có sau khi nộp bài."
        primary={
          <Button variant="primary" onClick={() => navigate('/istqb/exam')}>
            Làm tiếp bài đang dở
          </Button>
        }
      />
    )

  const b = data.behaviour
  const outcome = outcomeOf(a)
  const pct = a.maxScore ? Math.round((a.score / a.maxScore) * 100) : 0
  const wrong = a.items.filter((it) => !isCorrect(it) && !isSkipped(it)).length
  const skipped = a.items.filter(isSkipped).length
  const notCorrect = wrong + skipped
  const marked = a.items.filter((x) => x.marked).length
  // Đề hiện theo ngôn ngữ của chính bài làm; bài cũ không ghi thì theo lựa chọn hiện tại (PLAN 2.6)
  const reviewLang = attemptExamLang(a, readExamLang(acct.istqbLang))
  const lateDrop =
    b.pressure.lateAnswered > 0 &&
    b.pressure.lateCorrectPct !== null &&
    b.pressure.earlyCorrectPct !== null &&
    b.pressure.lateCorrectPct < b.pressure.earlyCorrectPct - 10
  const inFilter = (it: AttemptItem, f: Filter) => (f === 'all' ? true : f === 'wrong' ? !isCorrect(it) : it.marked)
  const items = a.items.map((it, i) => ({ it, i })).filter(({ it }) => inFilter(it, filter))
  const canExplain = (it: AttemptItem) => !(it as { hidden?: boolean }).hidden
  const todo = a.items
    .map((it, i) => ({ it, i }))
    .filter(({ it }) => !isCorrect(it) && canExplain(it) && !explained.byKey.has(itemSubject(it)))
  // Mở một câu: bộ lọc đang ẩn câu đó thì chuyển sang Tất cả
  const openItem = (i: number, f: Filter = filter) => {
    const it = a.items[i]
    if (!it) return
    setFilter(inFilter(it, f) ? f : 'all')
    setFocusItem(i)
  }
  const firstWrong = a.items.findIndex((it) => !isCorrect(it))

  // Nhờ AI giải thích một câu (lưu thành báo cáo giải thích như desktop)
  const explainOne = async (i: number) => {
    const res = await runExplain(ask, { cache: useApp.getState().cache, attempt: a, index: i }, now, newRowKey)
    applyWrites(res.writes)
  }
  const explain = async (i: number) => {
    setBusy(i)
    setErrs((e) => ({ ...e, [i]: '' }))
    try {
      await explainOne(i)
    } catch (e) {
      setErrs((x) => ({ ...x, [i]: e instanceof Error && !('kind' in e) ? e.message : aiErrorText(e) }))
    } finally {
      setBusy(null)
    }
  }
  // Giải thích lần lượt mọi câu sai/bỏ trống chưa có giải thích
  const explainAll = async () => {
    setBatchErr(null)
    setBatch({ done: 0, total: todo.length })
    try {
      for (const [n, { i }] of todo.entries()) {
        await explainOne(i)
        setBatch({ done: n + 1, total: todo.length })
      }
    } catch (e) {
      setBatchErr(aiErrorText(e))
    } finally {
      setBatch(null)
    }
  }
  // Luyện lại các LO sai: bài chẩn đoán chỉ gồm câu chưa làm (trang Luyện thi lo phần mất mạng)
  const retry = () =>
    navigate(
      diagnoseHref(
        data.weakLos.slice(0, 5).map((w) => w.lo),
        'result',
      ),
    )
  // Một nút chính trên màn: xem lại câu sai; không có câu sai thì "Làm bài khác"; có bài dở thì "Làm tiếp"
  const reviewPrimary = !running && notCorrect > 0
  const anotherPrimary = !running && notCorrect === 0

  return (
    <div className="space-y-3">
      <Card tone={outcome.graded ? (outcome.passed ? 'success' : 'danger') : null} data-testid="istqb-score-card">
        <div className="flex items-center gap-3">
          {!outcome.graded ? (
            <Target className="size-10 shrink-0 text-info" />
          ) : outcome.passed ? (
            <CheckCircle2 className="size-10 shrink-0 text-success" />
          ) : (
            <XCircle className="size-10 shrink-0 text-danger" />
          )}
          <div className="min-w-0 flex-1">
            <div className="font-display text-display font-semibold" data-testid="istqb-score">
              {a.score}/{a.maxScore}
              <span className="ml-2 text-body-lg text-muted">{pct}%</span>
            </div>
            {outcome.label ? (
              <div
                className={cx('text-body font-semibold', outcome.passed ? 'text-success' : 'text-danger')}
                data-testid="istqb-outcome"
              >
                {outcome.label} · cần {a.config.passScore}/{a.maxScore}
              </div>
            ) : (
              <div className="text-body font-semibold text-info">{modeLabel(a)}</div>
            )}
          </div>
        </div>
        <p className="mt-2 text-body" data-testid="istqb-summary">
          {resultSummary(a, data.weakLos.length)}
        </p>
        {cmp && (
          <p
            className={cx(
              'mt-2 flex items-center gap-1.5 rounded-control px-2.5 py-1.5 text-body font-medium',
              cmp.tone === 'up'
                ? 'bg-success/10 text-success'
                : cmp.tone === 'down'
                  ? 'bg-warning/10 text-warning'
                  : 'bg-surface-2 text-muted',
            )}
            data-testid="istqb-compare"
          >
            {cmp.text}
          </p>
        )}
        <div className="mt-2 flex flex-wrap gap-1.5">
          {outcome.graded && <Chip tone="accent">{modeLabel(a)}</Chip>}
          <Chip>{fmtDate(a.submittedAt, lang)}</Chip>
          {a.config.nonNative && <Chip>+25% thời gian</Chip>}
        </div>
        {/* Thanh chồng Đúng · Sai · Bỏ trống, có chú thích ngay dưới */}
        <div className="mt-3 flex h-2.5 overflow-hidden rounded-full bg-surface-3" aria-hidden>
          <div className="bg-success" style={{ width: `${(a.score / Math.max(1, a.maxScore)) * 100}%` }} />
          <div className="bg-danger" style={{ width: `${(wrong / Math.max(1, a.maxScore)) * 100}%` }} />
          <div className="bg-warning" style={{ width: `${(skipped / Math.max(1, a.maxScore)) * 100}%` }} />
        </div>
        <ul
          className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-caption tabular-nums text-muted"
          data-testid="istqb-bar-legend"
        >
          {(
            [
              ['bg-success', RESULT_TEXT.legend.correct, a.score],
              ['bg-danger', RESULT_TEXT.legend.wrong, wrong],
              ['bg-warning', RESULT_TEXT.legend.skipped, skipped],
            ] as const
          ).map(([bg, label, n]) => (
            <li key={label} className="inline-flex items-center gap-1.5">
              <span className={cx('size-2.5 rounded-full', bg)} aria-hidden />
              {label} <b className="font-semibold text-text">{n}</b>
            </li>
          ))}
        </ul>
        {!outcome.graded && <p className="mt-2 text-caption text-muted">{PRACTICE_NOTE}</p>}
        {reviewPrimary && (
          <Button
            variant="primary"
            className="mt-3 w-full"
            icon={<ListChecks className="size-4" />}
            onClick={() => openItem(firstWrong, 'wrong')}
            data-testid="istqb-review-wrong"
          >
            {RESULT_TEXT.reviewWrong(notCorrect)}
          </Button>
        )}
      </Card>

      <SectionTitle>{RESULT_TEXT.reviewTitle}</SectionTitle>
      {running ? (
        <Card tone="warning">
          <p className="text-body font-semibold">Đang có bài thi chưa nộp</p>
          <p className="mt-1 text-body text-muted">
            Đáp án và giải thích của các bài cũ tạm ẩn để bằng chứng "câu chưa gặp" luôn trung thực. Nộp hoặc hủy bài đó
            rồi xem lại.
          </p>
          <Button
            variant="primary"
            className="mt-3 w-full"
            onClick={() => navigate('/istqb/exam')}
            data-testid="istqb-result-resume"
          >
            {runningAttemptText(lang).resumeShort}
          </Button>
        </Card>
      ) : (
        <>
          <Card padding="sm">
            <ReviewGrid
              items={a.items.map((it) => ({
                state: isCorrect(it) ? 'correct' : isSkipped(it) ? 'skipped' : 'wrong',
                marked: it.marked,
              }))}
              onPick={(i) => openItem(i)}
              legend={RESULT_TEXT.legend}
              label={RESULT_TEXT.gridLabel}
            />
          </Card>
          <Segmented<Filter>
            value={filter}
            onChange={setFilter}
            label={RESULT_TEXT.filterLabel}
            options={[
              { value: 'wrong', label: `${RESULT_TEXT.filters.wrong} ${notCorrect}` },
              { value: 'marked', label: `${RESULT_TEXT.filters.marked} ${marked}` },
              { value: 'all', label: `${RESULT_TEXT.filters.all} ${a.items.length}` },
            ]}
          />
          {todo.length > 0 && (
            <div>
              <Button
                className="w-full"
                icon={<Sparkles className="size-4" />}
                loading={!!batch}
                disabled={busy !== null || net.disabled}
                title={net.title}
                onClick={() => void explainAll()}
                data-testid="istqb-explain-all"
              >
                {batch ? RESULT_TEXT.explainProgress(batch.done, batch.total) : RESULT_TEXT.explainAll(todo.length)}
              </Button>
              {net.note && <p className="mt-1 text-caption text-muted">{net.note}</p>}
            </div>
          )}
          {batchErr && <Notice tone="danger">{batchErr}</Notice>}
          <div className="space-y-2" data-testid="istqb-review-list">
            {items.length === 0 ? (
              <Empty>{RESULT_TEXT.empty[filter]}</Empty>
            ) : (
              items.map(({ it, i }) => (
                <ReviewCard
                  key={i}
                  it={it}
                  index={i}
                  lang={reviewLang}
                  badges={
                    flagged.has(it.qid) ? (
                      <Chip tone="warning">
                        <Flag className="size-3" /> Câu đang bị gắn cờ kiểm tra
                      </Chip>
                    ) : null
                  }
                  extra={
                    <ItemExtra
                      a={a}
                      it={it}
                      index={i}
                      deep={explained.byKey.get(itemSubject(it))}
                      check={explained.checks.get(i) ?? null}
                      busy={busy === i || (!!batch && todo.some((t) => t.i === i))}
                      onExplain={() => void explain(i)}
                      err={errs[i] || null}
                    />
                  }
                />
              ))
            )}
          </div>
        </>
      )}

      <SectionTitle>{RESULT_TEXT.nextTitle}</SectionTitle>
      <Card className="space-y-3" data-testid="istqb-next-steps">
        {data.weakLos.length > 0 && (
          <div>
            <Button
              className="w-full"
              icon={<Stethoscope className="size-4" />}
              onClick={retry}
              data-testid="istqb-retry-los"
            >
              {RESULT_TEXT.retryWrongLos}
            </Button>
            <p className="mt-1 text-caption text-muted">
              {RESULT_TEXT.retryWrongLosHint(Math.min(5, data.weakLos.length))}
            </p>
          </div>
        )}
        <div>
          <Button
            variant="ghost"
            className="w-full"
            icon={<FileSearch className="size-4" />}
            disabled={net.disabled}
            title={net.title}
            onClick={() => navigate(newReportHref('attempt', [a.id]))}
            data-testid="istqb-report"
          >
            {RESULT_TEXT.report}
          </Button>
          {net.note && <p className="mt-1 text-center text-caption text-muted">{net.note}</p>}
        </div>
        <Button
          variant={anotherPrimary ? 'primary' : 'secondary'}
          className="w-full"
          onClick={() => navigate('/istqb/practice')}
          data-testid="istqb-another"
        >
          {RESULT_TEXT.anotherTest}
        </Button>
      </Card>

      <details className="group rounded-card border border-line bg-surface shadow-card" data-testid="istqb-analysis">
        <summary className="flex min-h-12 cursor-pointer list-none items-center gap-2 px-4 py-3 text-body font-semibold [&::-webkit-details-marker]:hidden">
          <BarChart3 className="size-4 shrink-0 text-muted" />
          <span className="flex-1">{RESULT_TEXT.analysisTitle}</span>
          <ChevronDown className="size-4 shrink-0 text-muted transition-transform group-open:rotate-180" />
        </summary>
        <div className="space-y-3 border-t border-line px-4 pb-4 pt-3">
          <div className="grid grid-cols-3 gap-2">
            <Stat
              label="Thời gian"
              value={clock(a.durationSec)}
              hint={outcome.graded ? `/${a.config.minutes} phút` : undefined}
            />
            <Stat
              label="TB mỗi câu"
              value={`${b.avgTimeSec}s`}
              hint={b.avgTimeWrongSec !== null ? `câu sai ${b.avgTimeWrongSec}s` : undefined}
            />
            <Stat
              label="Đổi đáp án"
              value={b.changed}
              hint={b.changedCorrectToWrong > 0 ? `${b.changedCorrectToWrong} lần đúng→sai` : undefined}
            />
          </div>

          <h3 className="text-footnote font-semibold text-muted">Hành vi làm bài</h3>
          <div className="space-y-2">
            {b.pressure.lateAnswered > 0 && (
              <Callout tone={lateDrop ? 'warning' : 'neutral'} icon={AlarmClock}>
                Cuối giờ (15% thời gian cuối): {b.pressure.lateAnswered} câu, đúng {pctText(b.pressure.lateCorrectPct)}{' '}
                so với {pctText(b.pressure.earlyCorrectPct)} trước đó.
                {lateDrop && ' Độ chính xác giảm rõ khi gần hết giờ – hãy chia thời gian đều hơn.'}
              </Callout>
            )}
            {b.changedCorrectToWrong > 0 && (
              <Callout tone="warning" icon={Repeat}>
                Có {b.changedCorrectToWrong} câu bạn đổi từ đúng sang sai – giữ lựa chọn đầu khi chưa có lý do rõ.
              </Callout>
            )}
            {b.fastWrong > 0 && (
              <Callout tone="warning" icon={Zap}>
                {b.fastWrong} câu K2/K3 trả lời sai dưới 20 giây (có thể đoán).
              </Callout>
            )}
            {data.memory.repeated > 0 && (
              <Callout tone={data.memory.possibleMemorisation ? 'warning' : 'neutral'} icon={Repeat}>
                Câu đã gặp: đúng {pctText(data.memory.repeatPct)}; câu mới: đúng {pctText(data.memory.newPct)}.
                {data.memory.possibleMemorisation && ' Có dấu hiệu nhớ đáp án hơn là hiểu.'}
              </Callout>
            )}
            {b.pressure.lateAnswered === 0 &&
              b.changedCorrectToWrong === 0 &&
              b.fastWrong === 0 &&
              data.memory.repeated === 0 && <p className="text-body text-muted">Không có điểm gì đáng chú ý.</p>}
          </div>

          <h3 className="text-footnote font-semibold text-muted">Theo chương</h3>
          <div>
            {data.chapters
              .filter((c) => c.answered > 0)
              .map((c) => (
                <GroupBar
                  key={c.key}
                  label={chapterLabel(c.key)}
                  pct={c.pct}
                  answered={c.answered}
                  sub={`${c.correct}/${c.answered}`}
                />
              ))}
          </div>
          <h3 className="text-footnote font-semibold text-muted">Theo cấp độ câu hỏi</h3>
          <div>
            {data.kLevels
              .filter((k) => k.answered > 0)
              .map((k) => (
                <GroupBar
                  key={k.key}
                  label={kLabel(k.key)}
                  pct={k.pct}
                  answered={k.answered}
                  sub={`${k.correct}/${k.answered}`}
                />
              ))}
            <p className="pt-1 text-caption text-faint">Vạch dọc là ngưỡng đạt 65%</p>
          </div>

          {data.weakLos.length > 0 && (
            <>
              <h3 className="text-footnote font-semibold text-muted">Kiến thức cần cải thiện</h3>
              <p className="text-caption text-muted" data-testid="istqb-weak-los">
                {data.weakLos.length} {ISTQB_TERMS.lo} làm sai trong bài này · {CONFIDENCE_VI.low}: một bài chưa đủ để
                kết luận
              </p>
              <ul className="-mx-2 divide-y divide-line">
                {data.weakLos.map((w) => (
                  <li key={w.lo}>
                    <Link
                      to={`/istqb/learn/${w.lo}`}
                      className="flex min-h-12 items-center gap-3 rounded-control px-2 py-2 text-body active:bg-surface-2"
                    >
                      {/* Tên tiếng Việt là chính, mã LO là phụ (PLAN 2.8) */}
                      <span className="min-w-0 flex-1">
                        <span className="line-clamp-2">{loName(w.lo).title}</span>
                        <span className="block text-caption tabular-nums text-muted">{w.lo}</span>
                      </span>
                      <span className="shrink-0 text-caption text-danger tabular-nums">
                        {w.correct}/{w.answered}
                      </span>
                      <GraduationCap className="size-4 shrink-0 text-faint" />
                    </Link>
                  </li>
                ))}
              </ul>
            </>
          )}
          <p className="text-caption text-faint">
            {RESULT_TEXT.versions(a.syllabusVersion, a.templateVersion, a.scoringVersion)}
          </p>
        </div>
      </details>
    </div>
  )
}

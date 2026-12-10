// Kết quả một bài ISTQB (làm trên điện thoại hay máy tính), như desktop ResultPage: điểm, hành vi làm bài, LO cần cải thiện,
// xem lại từng câu kèm giải thích sâu bằng AI và câu kiểm chứng mới, hỏi gia sư, chẩn đoán các LO làm sai
import {
  AlarmClock,
  CheckCircle2,
  FileSearch,
  Flag,
  GraduationCap,
  MessageCircleQuestion,
  Repeat,
  Sparkles,
  Stethoscope,
  XCircle,
  Zap,
} from 'lucide-react'
import { useMemo, useState, type ReactNode } from 'react'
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
import { usePageTitle } from '../../components/Page'
import { Button, Card, Chip, Empty, Notice, SectionTitle, Segmented, Stat, cx } from '../../components/ui'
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
  CHAPTER_TITLE,
  fmtDate,
  GroupBar,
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
function Callout({ tone, icon, children }: { tone: 'warning' | 'neutral'; icon: ReactNode; children: ReactNode }) {
  return (
    <p
      className={cx(
        'flex items-start gap-2 rounded-control px-3 py-2 text-sm',
        tone === 'warning' ? 'bg-warning/10 text-warning' : 'bg-surface-2 text-muted',
      )}
    >
      <span className="mt-0.5 shrink-0">{icon}</span>
      <span className="min-w-0">{children}</span>
    </p>
  )
}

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
      <p className="whitespace-pre-wrap text-[0.9375rem]">{check.stem}</p>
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
        <p className={cx('text-sm', correct ? 'text-success' : 'text-danger')} data-testid="istqb-check-result">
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
  return (
    <div className="space-y-3">
      {d && (
        <div
          className="space-y-2 rounded-card border border-accent/40 bg-accent/5 p-3 text-sm leading-relaxed"
          data-testid={`istqb-deep-${index}`}
        >
          <p className="flex items-center gap-1.5 text-xs font-semibold text-accent">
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
            className="inline-flex min-h-11 items-center text-xs font-medium text-accent underline"
            data-testid={`istqb-deep-report-${index}`}
          >
            Mở báo cáo giải thích (lưu trong Báo cáo)
          </Link>
          <div className="rounded-control bg-surface p-3">
            <div className="mb-2 text-xs font-semibold text-muted">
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
          <Button
            icon={<Sparkles className="size-4" />}
            loading={busy}
            onClick={onExplain}
            className="h-auto min-h-11 whitespace-normal py-2"
            data-testid={`istqb-explain-${index}`}
          >
            {ok ? 'Bạn chọn đúng – kiểm tra hiểu thật bằng câu mới (AI)' : 'Giải thích sâu + câu kiểm chứng (AI)'}
          </Button>
        )}
        <Link to={`/istqb/tutor?attempt=${encodeURIComponent(a.id)}&index=${index}`}>
          <Button variant="ghost" className="w-full" icon={<MessageCircleQuestion className="size-4" />}>
            Hỏi gia sư về câu này
          </Button>
        </Link>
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
  const a = attempts.find((x) => x.id === id)
  const [filter, setFilter] = useState<Filter>('wrong')
  const [busy, setBusy] = useState<number | null>(null)
  const [errs, setErrs] = useState<Record<number, string>>({})
  const [batch, setBatch] = useState<{ done: number; total: number } | null>(null)
  const [batchErr, setBatchErr] = useState<string | null>(null)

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

  if (!a || !data)
    return (
      <Empty
        action={
          <Link to="/istqb/history" className="font-semibold text-accent">
            Về lịch sử
          </Link>
        }
      >
        Không tìm thấy bài này (có thể chưa đồng bộ xong).
      </Empty>
    )
  if (a.status !== 'submitted') return <Empty>Bài này chưa nộp.</Empty>

  const b = data.behaviour
  const pct = a.maxScore ? Math.round((a.score / a.maxScore) * 100) : 0
  const wrong = a.items.filter((it) => !isCorrect(it) && !isSkipped(it)).length
  const skipped = a.items.filter(isSkipped).length
  const missing = a.config.passScore - a.score
  const lateDrop =
    b.pressure.lateAnswered > 0 &&
    b.pressure.lateCorrectPct !== null &&
    b.pressure.earlyCorrectPct !== null &&
    b.pressure.lateCorrectPct < b.pressure.earlyCorrectPct - 10
  const items = a.items
    .map((it, i) => ({ it, i }))
    .filter(({ it }) => (filter === 'all' ? true : filter === 'wrong' ? !isCorrect(it) : it.marked))
  const canExplain = (it: AttemptItem) => !(it as { hidden?: boolean }).hidden
  const todo = a.items
    .map((it, i) => ({ it, i }))
    .filter(({ it }) => !isCorrect(it) && canExplain(it) && !explained.byKey.has(itemSubject(it)))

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
  const diagnose = () => navigate(diagnoseHref(data.weakLos.slice(0, 5).map((w) => w.lo)))

  return (
    <div className="space-y-3">
      <Card className={a.passed ? 'border-success/40' : 'border-danger/40'}>
        <div className="flex items-center gap-3">
          {a.passed ? (
            <CheckCircle2 className="size-10 shrink-0 text-success" />
          ) : (
            <XCircle className="size-10 shrink-0 text-danger" />
          )}
          <div className="min-w-0 flex-1">
            <div className="font-display text-3xl font-semibold" data-testid="istqb-score">
              {a.score}/{a.maxScore}
              <span className="ml-2 text-lg text-muted">{pct}%</span>
            </div>
            <div className={cx('text-sm font-semibold', a.passed ? 'text-success' : 'text-danger')}>
              {a.passed ? 'Đạt' : 'Chưa đạt'} · cần {a.config.passScore}/{a.maxScore}
            </div>
          </div>
        </div>
        {cmp && (
          <p
            className={cx(
              'mt-2 flex items-center gap-1.5 rounded-control px-2.5 py-1.5 text-sm font-medium',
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
        <p className="mt-2 text-sm text-muted">{a.config.title}</p>
        <p className="mt-1 text-sm text-muted">
          {a.passed
            ? `Vượt ngưỡng đạt (${a.config.passScore}/${a.maxScore}) ${-missing} câu.`
            : `Cần ${a.config.passScore}/${a.maxScore} câu để đạt – còn thiếu ${missing} câu.`}
          {a.mode !== 'standard' &&
            ' Bài này không theo phân bổ đề thi thật nên điểm không dùng để dự đoán kết quả thi.'}
        </p>
        <div className="mt-2 flex flex-wrap gap-1.5">
          <Chip tone="accent">{modeLabel(a)}</Chip>
          <Chip>{fmtDate(a.submittedAt, lang)}</Chip>
          {a.config.nonNative && <Chip>+25% thời gian</Chip>}
        </div>
        <div className="mt-3 flex h-2.5 overflow-hidden rounded-full bg-surface-3" aria-hidden>
          <div className="bg-success" style={{ width: `${(a.score / Math.max(1, a.maxScore)) * 100}%` }} />
          <div className="bg-danger" style={{ width: `${(wrong / Math.max(1, a.maxScore)) * 100}%` }} />
          <div className="bg-warning" style={{ width: `${(skipped / Math.max(1, a.maxScore)) * 100}%` }} />
        </div>
        <div className="mt-3 grid grid-cols-3 gap-2">
          <Stat label="Đúng" value={a.score} />
          <Stat label="Sai" value={wrong} />
          <Stat label="Bỏ trống" value={skipped} />
          <Stat label="Thời gian" value={clock(a.durationSec)} hint={`/${a.config.minutes} phút`} />
          <Stat
            label="TB mỗi câu"
            value={`${b.avgTimeSec}s`}
            hint={`đúng ${b.avgTimeCorrectSec ?? '–'}s · sai ${b.avgTimeWrongSec ?? '–'}s`}
          />
          <Stat
            label="Đổi đáp án"
            value={b.changed}
            hint={`đúng→sai ${b.changedCorrectToWrong} · sai→đúng ${b.changedWrongToCorrect}`}
          />
        </div>
        <div className="mt-3 grid grid-cols-1 gap-2">
          <Link to={newReportHref('attempt', [a.id])}>
            <Button
              variant="primary"
              className="w-full"
              icon={<FileSearch className="size-4" />}
              data-testid="istqb-report"
            >
              Báo cáo đánh giá
            </Button>
          </Link>
          {data.weakLos.length > 0 && (
            <Button icon={<Stethoscope className="size-4" />} onClick={diagnose} data-testid="istqb-diagnose">
              Chẩn đoán các LO sai (câu mới)
            </Button>
          )}
        </div>
      </Card>

      <SectionTitle>Hành vi làm bài</SectionTitle>
      <div className="space-y-2">
        <Callout tone={lateDrop ? 'warning' : 'neutral'} icon={<AlarmClock className="size-4" />}>
          Cuối giờ (15% thời gian cuối): {b.pressure.lateAnswered} câu, đúng {pctText(b.pressure.lateCorrectPct)} so với{' '}
          {pctText(b.pressure.earlyCorrectPct)} trước đó.
          {lateDrop && ' Độ chính xác giảm rõ khi gần hết giờ – hãy chia thời gian đều hơn.'}
        </Callout>
        {b.changedCorrectToWrong > 0 && (
          <Callout tone="warning" icon={<Repeat className="size-4" />}>
            Có {b.changedCorrectToWrong} câu bạn đổi từ đúng sang sai – giữ lựa chọn đầu khi chưa có lý do rõ.
          </Callout>
        )}
        {b.fastWrong > 0 && (
          <Callout tone="warning" icon={<Zap className="size-4" />}>
            {b.fastWrong} câu K2/K3 trả lời sai dưới 20 giây (có thể đoán).
          </Callout>
        )}
        {data.memory.repeated > 0 && (
          <Callout tone={data.memory.possibleMemorisation ? 'warning' : 'neutral'} icon={<Repeat className="size-4" />}>
            Câu đã gặp: đúng {pctText(data.memory.repeatPct)}; câu mới: đúng {pctText(data.memory.newPct)}.
            {data.memory.possibleMemorisation && ' Có dấu hiệu nhớ đáp án hơn là hiểu.'}
          </Callout>
        )}
      </div>

      <SectionTitle>Theo chương</SectionTitle>
      <Card className="py-2">
        {data.chapters
          .filter((c) => c.answered > 0)
          .map((c) => (
            <GroupBar
              key={c.key}
              label={`${c.key}. ${CHAPTER_TITLE.get(Number(c.key)) ?? ''}`}
              pct={c.pct}
              answered={c.answered}
              sub={`${c.correct}/${c.answered}`}
            />
          ))}
      </Card>
      <SectionTitle>Theo cấp K</SectionTitle>
      <Card className="py-2">
        {data.kLevels
          .filter((k) => k.answered > 0)
          .map((k) => (
            <GroupBar key={k.key} label={k.key} pct={k.pct} answered={k.answered} sub={`${k.correct}/${k.answered}`} />
          ))}
        <p className="pb-1 pt-1 text-[0.6875rem] text-faint">
          K1 nhớ · K2 hiểu · K3 áp dụng · vạch dọc là ngưỡng đạt 65%
        </p>
      </Card>

      {data.weakLos.length > 0 && (
        <>
          <SectionTitle>Kiến thức cần cải thiện</SectionTitle>
          <Card className="py-1">
            <p className="py-2 text-xs text-muted" data-testid="istqb-weak-los">
              {data.weakLos.length} Learning Objective làm sai trong bài này · {CONFIDENCE_VI.low}: một bài chưa đủ để
              kết luận
            </p>
            <ul className="-mx-2 divide-y divide-line">
              {data.weakLos.map((w) => (
                <li key={w.lo}>
                  <Link
                    to={`/istqb/learn/${w.lo}`}
                    className="flex min-h-12 items-center gap-3 rounded-control px-2 py-2 text-sm active:bg-surface-2"
                  >
                    <span className="w-16 shrink-0 font-semibold tabular-nums">{w.lo}</span>
                    <span className="min-w-0 flex-1 truncate text-muted" lang="en">
                      {w.text}
                    </span>
                    <span className="shrink-0 text-xs text-danger tabular-nums">
                      {w.correct}/{w.answered}
                    </span>
                    <GraduationCap className="size-4 shrink-0 text-faint" />
                  </Link>
                </li>
              ))}
            </ul>
          </Card>
        </>
      )}

      <SectionTitle>Xem lại từng câu</SectionTitle>
      {running ? (
        <Card className="border-warning/40 bg-warning/10">
          <p className="text-sm font-semibold">Đang có bài thi chưa nộp</p>
          <p className="mt-1 text-sm text-muted">
            Đáp án và giải thích của các bài cũ tạm ẩn để bằng chứng "câu chưa gặp" luôn trung thực. Nộp hoặc hủy bài đó
            rồi xem lại.
          </p>
          <Link to="/istqb/exam" className="mt-3 block">
            <Button variant="primary" className="w-full">
              Quay lại bài thi
            </Button>
          </Link>
        </Card>
      ) : (
        <>
          <Segmented<Filter>
            value={filter}
            onChange={setFilter}
            options={[
              { value: 'wrong', label: `Sai/trống ${a.items.filter((x) => !isCorrect(x)).length}` },
              { value: 'marked', label: `Cờ ${a.items.filter((x) => x.marked).length}` },
              { value: 'all', label: `Tất cả ${a.items.length}` },
            ]}
          />
          {todo.length > 0 && (
            <Button
              className="w-full"
              icon={<Sparkles className="size-4" />}
              loading={!!batch}
              disabled={busy !== null}
              onClick={() => void explainAll()}
              data-testid="istqb-explain-all"
            >
              {batch
                ? `Đang giải thích ${batch.done}/${batch.total}`
                : `Giải thích tất cả câu sai (AI, ${todo.length} lượt)`}
            </Button>
          )}
          {batchErr && <Notice tone="danger">{batchErr}</Notice>}
          <div className="space-y-2">
            {items.length === 0 ? (
              <Empty>
                {filter === 'wrong'
                  ? 'Không có câu sai hay bỏ trống.'
                  : filter === 'marked'
                    ? 'Không có câu nào được đánh dấu.'
                    : 'Không có câu nào.'}
              </Empty>
            ) : (
              items.map(({ it, i }) => (
                <ReviewCard
                  key={i}
                  it={it}
                  index={i}
                  lang={acct.istqbLang}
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

      <Link to="/istqb/practice" className="block">
        <Button variant="primary" className="w-full">
          Làm bài khác
        </Button>
      </Link>
      <p className="px-1 text-center text-[0.6875rem] text-faint">
        syllabus {a.syllabusVersion} · cấu trúc {a.templateVersion} · chấm điểm {a.scoringVersion}
      </p>
    </div>
  )
}

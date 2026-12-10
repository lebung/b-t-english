// Trung tâm học ISTQB: tiến độ, điểm gần nhất, mức sẵn sàng, chương cần ưu tiên, các kiểu luyện và hoạt động gần đây
import { TodayStrip } from '../components/TodayStrip'
import {
  BookCheck,
  CalendarClock,
  ChevronRight,
  ClipboardList,
  Clock,
  Database,
  FileText,
  Flag,
  Layers,
  Stethoscope,
  Target,
  TrendingUp,
  type LucideIcon,
} from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { NextStepCard } from '@/components/learning'
import { Button, cx, ErrorState, LoadingBlock, ProgressBar, Select, Skeleton } from '@/components/ui'
import { api, toApiError, useApi } from '@/lib/api'
import type { ExamMode } from '../../shared/types'
import { langSplitText } from '../../shared/analysis'
import { ChapterName, CONFIDENCE, dateVi, modeLabel, READINESS } from '../components/common'
import { Delta, Fact, Meter, Panel, PASS_PCT, ScoreRing, toneOf, toneText, TrendChart } from '../components/kit'
import { ReadinessCard } from '../components/ReadinessCard'
import { chapterLabel, isGradedMode, recentStandardRange } from '../labels'
import { nonNativePref, setNonNativePref, startDiagnostic } from '../diagnostic'
import { ExamLangPicker } from '../components/ExamLangPicker'
import { useExamLang } from '../lang'
import { useExamStart } from '../startGuard'
import { daysLeft } from '../../shared/days'
import { useLoTitles } from '../loTitles'
import { istqbNextStep, type IstqbNextAction } from '../nextStep'
import { useIstqbPlan } from '../plan'

// Thẻ một kiểu luyện tập; thẻ chính được nhấn mạnh
function ModeCard({
  icon: Icon,
  title,
  body,
  children,
  note,
  primary,
}: {
  icon: LucideIcon
  title: string
  body: ReactNode
  children: ReactNode
  note?: ReactNode
  primary?: boolean
}) {
  return (
    <div
      className={cx(
        'flex flex-col rounded-card border p-4',
        primary ? 'border-accent/50 bg-accent/[0.06]' : 'border-line bg-surface-2/40',
      )}
    >
      <div className="flex items-center gap-2.5">
        <span
          className={cx(
            'flex size-8 shrink-0 items-center justify-center rounded-control',
            primary ? 'bg-accent text-accent-ink' : 'bg-surface-3 text-muted',
          )}
        >
          <Icon className="size-4" />
        </span>
        <span className="font-semibold">{title}</span>
      </div>
      <p className="mt-2 flex-1 text-body text-muted">{body}</p>
      {/* Ghi chú nằm trên hàng nút để nút của các thẻ cùng hàng luôn thẳng nhau */}
      {note && <div className="mt-2 text-caption">{note}</div>}
      <div className="mt-3 flex flex-wrap items-center gap-2">{children}</div>
    </div>
  )
}

// Trang chủ mode ISTQB
export default function IstqbHomePage() {
  const navigate = useNavigate()
  const { data, error, reload } = useApi('istqb:overview', undefined, [])
  const [nonNative, setNonNativeState] = useState(nonNativePref)
  const setNonNative = (on: boolean) => {
    setNonNativeState(on)
    setNonNativePref(on)
  }
  // Ngôn ngữ thi chọn trước; tiếng Việt thì không cộng thêm giờ
  const [examLang, setExamLang] = useExamLang()
  const [busy, setBusy] = useState<string | null>(null)
  const [size, setSize] = useState(20)
  const [err, setErr] = useState<string | null>(null)
  const guard = useExamStart()
  const [plan] = useIstqbPlan()
  const titles = useLoTitles()
  // Dữ liệu cho khối Việc tiếp theo (PLAN 2.2): mức nắm từng LO và tiến độ bài dở (chỉ đọc)
  const dash = useApi('istqb:dashboard', {}, [])
  const runningId = data?.inProgress?.attemptId ?? null
  const running = useApi('istqb:exam', runningId ? { attemptId: runningId } : null, [runningId])

  // Tạo bài thi theo chế độ rồi chuyển sang làm bài; đang có bài dở thì hỏi Làm tiếp / Hủy bài cũ (PLAN 2.5)
  const start = async (
    mode: ExamMode,
    extra: { size?: number; sampleSet?: string; focusLos?: string[] } = {},
    key = mode + (extra.sampleSet ?? ''),
  ) => {
    setBusy(key)
    setErr(null)
    try {
      const vi = examLang === 'vi' && mode !== 'sample'
      await guard.start(
        async () =>
          mode === 'diagnostic'
            ? startDiagnostic([], nonNative)
            : (
                await api('istqb:start', {
                  mode,
                  nonNative: !vi && nonNative,
                  ...extra,
                  ...(vi ? { examLang: 'vi' as const } : {}),
                })
              ).attemptId,
        data?.inProgress ?? null,
      )
    } catch (e) {
      setErr(toApiError(e).message)
    } finally {
      setBusy(null)
    }
  }

  if (error) return <ErrorState error={error} onRetry={() => void reload()} />
  if (!data) return <LoadingBlock rows={4} />
  const r = data.readiness
  // Bài mới nhất trước; đề chuẩn dùng cho vòng điểm và đường xu hướng
  const std = data.recent.filter((a) => a.mode === 'standard')
  const latest = std[0] ?? null
  const prevStd = std[1] ?? null
  const trend = data.recent
    .slice()
    .reverse()
    .map((a) => ({
      id: a.id,
      pct: a.pct,
      standard: a.mode === 'standard',
      passed: a.passed,
      title: `${modeLabel(a)} · ${a.score}/${a.max} (${a.pct}%) · ${dateVi(a.submittedAt)}`,
    }))
  // Chương yếu nhất có dữ liệu lên đầu, chương chưa làm cuối
  const chapters = data.chapters.slice().sort((a, b) => (a.stat?.pct ?? 101) - (b.stat?.pct ?? 101) || a.n - b.n)
  const priority = chapters.filter((c) => c.stat && c.stat.pct < PASS_PCT).slice(0, 2)
  const minutes = examLang === 'en' && nonNative ? data.exam.minutesNonNative : data.exam.minutes

  // Việc tiếp theo: bài dở → đề chuẩn đầu tiên → LO yếu nhất → luyện thích ứng; chờ đủ dữ liệu để thẻ không nhảy
  const ex = running.data && running.data.attemptId === runningId ? running.data : null
  const nextReady = runningId
    ? Boolean(ex || running.error)
    : r.standardAttempts === 0 || Boolean(dash.data || dash.error)
  const next = istqbNextStep({
    inProgress: data.inProgress && { ...data.inProgress, examLang: ex?.examLang },
    progress: ex && {
      answered: ex.questions.filter((q) => q.given.length > 0).length,
      total: ex.questions.length,
      secondsLeft: ex.minutes * 60 - ex.elapsedSec,
    },
    standardAttempts: r.standardAttempts,
    los: dash.data?.los ?? [],
    loTitle: (lo) => titles.get(lo),
    passPct: PASS_PCT,
    standardMinutes: minutes,
    daysLeft: daysLeft(plan.examDate || null, new Date()),
  })
  const run = (a: IstqbNextAction) => {
    if (a.type === 'resume') navigate(`/istqb/exam/${a.attemptId}`)
    else if (a.type === 'lesson') navigate(`/istqb/learn/${a.lo}`)
    else if (a.type === 'standard') void start('standard', {}, 'next')
    else void start('adaptive', { size: a.size, ...(a.lo ? { focusLos: [a.lo] } : {}) }, 'next')
  }
  const blocked = next.action.type === 'standard' && data.standardMissing.length > 0

  return (
    <div className="space-y-6" data-testid="page-istqb">
      {guard.dialog}
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="flex size-12 items-center justify-center rounded-card bg-accent/15 text-accent">
            <BookCheck className="size-6" />
          </div>
          <div>
            <h1 className="font-display text-3xl font-semibold tracking-tight">ISTQB CTFL v4.0.1</h1>
            <p className="mt-1 text-body text-muted">
              Trung tâm luyện thi theo syllabus {data.syllabus.version} ({data.syllabus.date})
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Fact icon={ClipboardList}>{data.exam.questions} câu trắc nghiệm</Fact>
          <Fact icon={Target}>
            Đạt từ {data.exam.passScore}/{data.exam.questions} ({PASS_PCT}%)
          </Fact>
          <Fact icon={Clock}>
            {data.exam.minutes} phút · {data.exam.minutesNonNative} phút nếu không phải tiếng mẹ đẻ
          </Fact>
        </div>
      </header>

      {nextReady ? (
        <NextStepCard
          kind={next.kind}
          title={next.title}
          why={next.why}
          duration={next.duration}
          note={next.note}
          testId="istqb-next-step"
          action={{
            label: next.actionLabel,
            onClick: () => run(next.action),
            loading: busy === 'next',
            disabled: blocked,
            disabledReason: blocked ? 'Ngân hàng câu hỏi chưa đủ cho đề chuẩn.' : undefined,
            testId: next.action.type === 'resume' ? 'istqb-resume' : 'istqb-next-step-action',
          }}
          links={next.links.map((l) => ({
            label: l.label,
            onClick: () => run(l.action),
            disabled: busy !== null || (l.action.type === 'standard' && data.standardMissing.length > 0),
          }))}
        />
      ) : (
        <Skeleton className="h-24 rounded-card" />
      )}

      <TodayStrip />

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-6">
          <Panel
            title="Tiến độ của bạn"
            icon={TrendingUp}
            subtitle="Điểm các bài gần nhất và độ phủ mục tiêu học (LO)"
            testId="istqb-progress"
          >
            <div className="flex flex-wrap items-center gap-6">
              <ScoreRing pct={latest?.pct ?? null}>
                <span className={cx('font-display text-3xl font-semibold tabular-nums', toneText(toneOf(latest?.pct)))}>
                  {latest ? `${latest.pct}%` : '–'}
                </span>
                <span className="text-caption text-muted">
                  {latest ? `${latest.score}/${latest.max} câu` : 'chưa thi'}
                </span>
              </ScoreRing>
              <div className="min-w-[14rem] flex-1 space-y-3">
                <div>
                  <div className="text-caption font-semibold text-muted">Đề chuẩn gần nhất</div>
                  <div className="mt-1 flex flex-wrap items-center gap-2">
                    <span className={cx('font-semibold', READINESS[r.level].tone === 'success' ? 'text-success' : '')}>
                      {latest
                        ? latest.passed
                          ? 'Đạt ngưỡng'
                          : `Còn thiếu ${Math.max(0, data.exam.passScore - latest.score)} câu để đạt`
                        : 'Chưa có đề chuẩn nào'}
                    </span>
                    {latest && prevStd && <Delta value={latest.pct - prevStd.pct} unit=" điểm %" />}
                  </div>
                  {langSplitText(data.langSplit) && (
                    <p className="mt-1 text-caption text-muted" data-testid="istqb-lang-split">
                      {langSplitText(data.langSplit)}
                    </p>
                  )}
                </div>
                <div>
                  <div className="mb-1 flex justify-between text-caption text-muted">
                    <span>Mục tiêu học (LO) đã làm</span>
                    <span className="tabular-nums">
                      {r.coverage.answered}/{r.coverage.total}
                    </span>
                  </div>
                  <ProgressBar value={r.coverage.answered} max={r.coverage.total} />
                </div>
                <div className="flex flex-wrap gap-x-4 gap-y-1 text-caption text-muted">
                  <span>
                    <b className="text-text tabular-nums">{data.attempts}</b> bài đã nộp
                  </span>
                  <span>
                    <b className="text-text tabular-nums">{r.standardAttempts}</b> đề chuẩn 40 câu
                  </span>
                  <span>{CONFIDENCE[r.confidence]}</span>
                </div>
              </div>
            </div>
            {trend.length > 1 && (
              <div className="mt-5 border-t border-line pt-4">
                <div className="mb-3 text-caption font-semibold text-muted">{trend.length} bài gần nhất</div>
                <TrendChart points={trend} height={110} onOpen={(id) => navigate(`/istqb/result/${id}`)} />
              </div>
            )}
          </Panel>

          <Panel title="Luyện tập" icon={Target} subtitle={`Mỗi đề chuẩn có ${minutes} phút`}>
            {/* Một bộ chọn Ngôn ngữ đề thi cho mọi loại đề (PLAN 2.4); hàng riêng để tiêu đề khối không bị bóp */}
            <ExamLangPicker
              value={examLang}
              onChange={setExamLang}
              nonNative={nonNative}
              onNonNative={setNonNative}
              minutes={data.exam.minutes}
              minutesNonNative={data.exam.minutesNonNative}
            />
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <ModeCard
                primary
                icon={ClipboardList}
                title="Đề thi thử chuẩn"
                body={`40 câu theo đúng phân bổ chương và cấp K của ISTQB, ${examLang === 'vi' ? 'toàn bộ bằng tiếng Việt' : 'nguyên bản tiếng Anh'}, ${minutes} phút. Ưu tiên câu bạn chưa gặp. Dùng để đo mức sẵn sàng.`}
                note={
                  data.standardMissing.length > 0 && (
                    <span className="text-warning">Ngân hàng câu hỏi chưa đủ cho đề chuẩn.</span>
                  )
                }
              >
                {/* Nút chính duy nhất của màn là thẻ Việc tiếp theo (PLAN 2.2); nút trong thẻ luyện là nút phụ */}
                <Button
                  loading={busy === 'standard'}
                  disabled={data.standardMissing.length > 0}
                  onClick={() => void start('standard')}
                  data-testid="istqb-start-standard"
                >
                  Thi thử 40 câu
                </Button>
              </ModeCard>
              <ModeCard
                icon={Target}
                title="Luyện thích ứng"
                body="Dồn vào LO yếu, LO chưa làm hoặc lâu chưa luyện, cấp K bạn hay sai. Điểm không dùng để dự đoán kết quả thi."
              >
                <Select
                  value={size}
                  onChange={(e) => setSize(Number(e.target.value))}
                  aria-label="Số câu luyện thích ứng"
                  className="w-28"
                >
                  {[10, 20, 30, 40].map((n) => (
                    <option key={n} value={n}>
                      {n} câu
                    </option>
                  ))}
                </Select>
                <Button
                  loading={busy === 'adaptive'}
                  onClick={() => void start('adaptive', { size })}
                  data-testid="istqb-start-adaptive"
                >
                  Luyện {size} câu
                </Button>
              </ModeCard>
              <ModeCard
                icon={Stethoscope}
                title="Chẩn đoán điểm yếu"
                body="Chỉ dùng câu bạn chưa từng làm, cho các LO yếu nhất – kiểm chứng bạn đã thật sự hiểu hay chỉ nhớ câu."
                note={data.attempts === 0 && <span className="text-muted">Cần nộp ít nhất một bài trước.</span>}
              >
                <Button
                  loading={busy === 'diagnostic'}
                  disabled={data.attempts === 0}
                  onClick={() => void start('diagnostic')}
                  data-testid="istqb-start-diagnostic"
                >
                  Làm bài chẩn đoán
                </Button>
              </ModeCard>
              <ModeCard
                icon={FileText}
                title="Đề mẫu chính thức ISTQB"
                body={
                  data.sampleSets.length
                    ? `Đã nhập: ${data.sampleSets.map((s) => `đề ${s.set} (${s.questions} câu)`).join(', ')}. Đồng bộ qua tài khoản của bạn.`
                    : 'Nhập từ ảnh hoặc văn bản đề mẫu (không đóng gói trong app; đồng bộ qua tài khoản của bạn).'
                }
              >
                {data.sampleSets.map((s) => (
                  <Button
                    key={s.set}
                    loading={busy === `sample${s.set}`}
                    onClick={() => void start('sample', { sampleSet: s.set })}
                    data-testid={`istqb-start-sample-${s.set}`}
                  >
                    Đề {s.set}
                  </Button>
                ))}
                <Button variant="ghost" onClick={() => navigate('/istqb/bank')}>
                  Nhập câu hỏi
                </Button>
              </ModeCard>
            </div>
            {err && (
              <p className="mt-3 text-body text-danger" data-testid="istqb-error">
                {err}
              </p>
            )}
          </Panel>

          <Panel
            title="Tiến độ theo chương"
            icon={Layers}
            subtitle="Tỉ lệ đúng trên mọi bài đã nộp; vạch dọc là ngưỡng đạt 65%. Chương yếu nhất ở trên."
            actions={
              <Button size="sm" variant="ghost" className="whitespace-nowrap" onClick={() => navigate('/istqb/learn')}>
                Lộ trình học <ChevronRight className="size-4" />
              </Button>
            }
            testId="istqb-chapters"
          >
            {priority.length > 0 && (
              <p className="mb-3 rounded-control bg-warning/10 px-3 py-2 text-body">
                <Flag className="mr-1.5 inline size-4 text-warning" />
                Nên ưu tiên ôn: {priority.map((c) => `Chương ${c.n} (${c.stat!.pct}%)`).join(', ')}.
              </p>
            )}
            <div className="space-y-0.5">
              {chapters.map((c) => (
                <Meter
                  key={c.n}
                  wide
                  label={<ChapterName n={c.n} />}
                  value={c.stat?.pct ?? null}
                  detail={c.stat ? `${c.stat.correct}/${c.stat.answered}` : `${c.los} LO`}
                  title={
                    c.stat
                      ? `${chapterLabel(c.n)} · ${c.los} LO · ${c.questions} câu trong ngân hàng · ${CONFIDENCE[c.stat.confidence]} – mở bài học chương này`
                      : `${chapterLabel(c.n)} · ${c.los} LO · ${c.questions} câu trong ngân hàng · chưa có dữ liệu – mở bài học chương này`
                  }
                  onClick={() => navigate(`/istqb/learn?chapter=${c.n}`)}
                />
              ))}
            </div>
          </Panel>
        </div>

        <div className="space-y-6">
          <ReadinessCard r={r} compact range={recentStandardRange(data.recent)} />

          <Panel
            title="Hoạt động gần đây"
            icon={CalendarClock}
            actions={
              <Button size="sm" variant="ghost" onClick={() => navigate('/istqb/history')}>
                Xem tất cả
              </Button>
            }
          >
            {data.recent.length === 0 ? (
              <p className="text-body text-muted">Chưa có bài nào. Bắt đầu bằng một đề thi thử để có điểm xuất phát.</p>
            ) : (
              <ul className="-mx-2 space-y-0.5">
                {data.recent.map((a, i) => {
                  const prev = data.recent.slice(i + 1).find((x) => x.mode === a.mode)
                  return (
                    <li key={a.id}>
                      <button
                        type="button"
                        onClick={() => navigate(`/istqb/result/${a.id}`)}
                        className="flex w-full items-center gap-3 rounded-control px-2 py-2 text-left transition-colors hover:bg-surface-2"
                      >
                        <span
                          className={cx(
                            'flex size-10 shrink-0 items-center justify-center rounded-control font-display text-body font-semibold tabular-nums',
                            // Bài luyện không mang màu đạt/trượt (PLAN 2.6, d-istqb-19)
                            !isGradedMode(a.mode)
                              ? 'bg-info/15 text-info'
                              : a.passed
                                ? 'bg-success/15 text-success'
                                : 'bg-danger/15 text-danger',
                          )}
                        >
                          {a.pct}%
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-body font-medium">{modeLabel(a)}</span>
                          <span className="block text-caption text-faint">
                            {a.score}/{a.max} · {dateVi(a.submittedAt)}
                          </span>
                        </span>
                        {prev && <Delta value={a.pct - prev.pct} />}
                      </button>
                    </li>
                  )
                })}
              </ul>
            )}
          </Panel>

          <Panel title="Ngân hàng câu hỏi" icon={Database} tone="neutral">
            <dl className="grid grid-cols-2 gap-3 text-body">
              <div>
                <dt className="text-caption text-muted">Câu luyện tập đã duyệt</dt>
                <dd className="font-display text-lg font-semibold tabular-nums">
                  {data.bank.approved - data.bank.official}
                </dd>
              </div>
              <div>
                <dt className="text-caption text-muted">Câu đề mẫu đã nhập</dt>
                <dd className="font-display text-lg font-semibold tabular-nums">{data.bank.official}</dd>
              </div>
              <div>
                <dt className="text-caption text-muted">Chờ duyệt</dt>
                <dd className="font-display text-lg font-semibold tabular-nums">{data.bank.pendingReview}</dd>
              </div>
              <div>
                <dt className="text-caption text-muted">Bị gắn cờ</dt>
                <dd
                  className={cx(
                    'font-display text-lg font-semibold tabular-nums',
                    data.bank.flagged > 0 && 'text-warning',
                  )}
                >
                  {data.bank.flagged}
                </dd>
              </div>
            </dl>
            {data.bank.pendingReview + data.bank.flagged > 0 && (
              <Button size="sm" className="mt-3" onClick={() => navigate('/istqb/bank')}>
                Duyệt câu hỏi
              </Button>
            )}
          </Panel>
        </div>
      </div>

      <p className="text-caption text-faint">
        Nội dung dựa trên ISTQB® CTFL Syllabus v{data.syllabus.version}. {data.syllabus.copyright} Câu hỏi luyện tập do
        B&T biên soạn, không phải câu hỏi chính thức của ISTQB.
      </p>
    </div>
  )
}

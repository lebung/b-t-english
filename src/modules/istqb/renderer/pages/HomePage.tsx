// Trang chủ ISTQB (PLAN 2.3). Màn đầu theo thứ tự: Việc tiếp theo → hàng trạng thái (ngày thi, hôm nay, mức sẵn
// sàng, Sửa) → Luyện tập (bốn kiểu đề, bắt đầu bằng một cú bấm) → một dòng "Yếu nhất…". Hoạt động gần đây ở dưới.
// Số liệu chi tiết (điểm qua các bài, theo chương, cấp K, LO cần ôn) ở trang Phân tích; số liệu duyệt câu ở trang
// Ngân hàng câu hỏi.
import { NAMES } from '@shared/names'
import {
  BookCheck,
  CalendarClock,
  ChevronRight,
  ClipboardList,
  FileText,
  Stethoscope,
  Target,
  TrendingDown,
  type LucideIcon,
} from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { NextStepCard } from '@/components/learning'
import { Button, cx, ErrorState, LoadingBlock, PageHeader, Select, Skeleton } from '@/components/ui'
import { api, toApiError, useApi } from '@/lib/api'
import type { ExamMode } from '../../shared/types'
import { dateVi, modeLabel } from '../components/common'
import { Delta, Panel, PASS_PCT } from '../components/kit'
import { StatusRow } from '../components/StatusRow'
import { chapterLabel, isGradedMode, recentStandardRange } from '../labels'
import { nonNativePref, setNonNativePref, startDiagnostic } from '../diagnostic'
import { ExamLangPicker } from '../components/ExamLangPicker'
import { useExamLang } from '../lang'
import { useExamStart } from '../startGuard'
import { daysLeft } from '../../shared/days'
import { useLoTitles } from '../loTitles'
import { istqbNextStep, type IstqbNextAction } from '../nextStep'
import { useIstqbPlan } from '../plan'
import { readinessSuggestions, weakestChapter, type ReadinessSuggestionAction } from '../homeStatus'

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
  const minutes = examLang === 'en' && nonNative ? data.exam.minutesNonNative : data.exam.minutes
  const weakest = weakestChapter(data.chapters)
  const suggestions = readinessSuggestions(r)
  const runSuggestion = (a: ReadinessSuggestionAction) => {
    if (a.type === 'lesson') navigate(`/istqb/learn/${a.lo}`)
    else if (a.type === 'standard') void start('standard')
    else if (a.type === 'adaptive') void start('adaptive', { size })
    else void start('diagnostic')
  }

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
      {/* Số câu, ngưỡng đạt, thời gian gộp vào dòng phụ thay ba chip để màn đầu còn chỗ cho việc chính */}
      <PageHeader
        icon={<BookCheck />}
        title={NAMES.istqb.today.vi}
        subtitle={`ISTQB CTFL v${data.syllabus.version} · ${data.exam.questions} câu · đạt từ ${data.exam.passScore}/${data.exam.questions} (${PASS_PCT}%) · ${data.exam.minutes} phút, ${data.exam.minutesNonNative} phút nếu không phải tiếng mẹ đẻ`}
      />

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

      <StatusRow r={r} range={recentStandardRange(data.recent)} />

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
        {suggestions.length > 0 && (
          // Các mục "Nên làm tiếp" của mức sẵn sàng thành nút phụ (PLAN 2.3); câu gốc ở chú thích
          <div
            className="mt-4 flex flex-wrap items-center gap-2 border-t border-line pt-3"
            data-testid="istqb-readiness-actions"
          >
            <span className="mr-1 text-caption font-semibold text-muted">Gợi ý từ mức sẵn sàng</span>
            {suggestions.map((sg) => (
              <Button
                key={sg.label}
                size="sm"
                title={sg.why}
                disabled={busy !== null || (sg.action.type === 'diagnostic' && data.attempts === 0)}
                onClick={() => runSuggestion(sg.action)}
              >
                {sg.label}
              </Button>
            ))}
          </div>
        )}
        {err && (
          <div className="mt-3" data-testid="istqb-error">
            <ErrorState compact error={err} />
          </div>
        )}
      </Panel>

      {/* Khối 4: một dòng chương yếu nhất; chi tiết theo chương, cấp K, LO ở trang Phân tích */}
      <div
        className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-card border border-line bg-surface px-4 py-2.5"
        data-testid="istqb-weakest"
      >
        <TrendingDown className="size-4 shrink-0 text-muted" />
        <p className="min-w-0 flex-1 text-body">
          <span className="font-semibold">Yếu nhất: </span>
          {weakest ? (
            <span title={chapterLabel(weakest.n)}>
              {chapterLabel(weakest.n, 'short')} · {chapterLabel(weakest.n, 'name')} ·{' '}
              <b className={cx('tabular-nums', weakest.stat.pct < PASS_PCT ? 'text-warning' : 'text-text')}>
                {weakest.stat.pct}%
              </b>{' '}
              <span className="text-muted tabular-nums">
                ({weakest.stat.correct}/{weakest.stat.answered})
              </span>
            </span>
          ) : (
            <span className="text-muted">chưa có dữ liệu – làm một bài để biết chương cần ôn</span>
          )}
        </p>
        <Button size="sm" variant="ghost" className="whitespace-nowrap" onClick={() => navigate('/istqb/dashboard')}>
          Xem phân tích <ChevronRight className="size-4" />
        </Button>
      </div>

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

      <p className="text-caption text-faint">
        Nội dung dựa trên ISTQB® CTFL Syllabus v{data.syllabus.version}. {data.syllabus.copyright} Câu hỏi luyện tập do
        B&T biên soạn, không phải câu hỏi chính thức của ISTQB.
      </p>
    </div>
  )
}

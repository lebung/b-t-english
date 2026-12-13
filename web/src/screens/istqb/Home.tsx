// Trang chủ ISTQB trên điện thoại (PLAN UX 2.3). Màn đầu: Việc tiếp theo (một nút chính) · hàng trạng thái
// (ngày thi, số câu hôm nay, mức sẵn sàng, Sửa) · dòng "Yếu nhất…". Bên dưới: lối vào Phân tích, Báo cáo, Gia sư,
// Ngân hàng câu và hoạt động gần đây. Tiến độ theo chương, cấp K, LO cần ôn nằm ở Phân tích; số liệu duyệt câu ở
// Ngân hàng câu hỏi; luyện tập ở tab Luyện thi.
import {
  BarChart3,
  CalendarClock,
  ChevronRight,
  ClipboardList,
  Database,
  FileSearch,
  Flag,
  MessageCircleQuestion,
  PlayCircle,
  Target,
  type LucideIcon,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { breakdown, historyStats, readinessOf } from '@modules/istqb/shared/analysis'
import { chapterLabel } from '@shared/istqbLabels'
import { weakestChapter, weakestText, WEAKEST_LINK } from '@shared/istqbHome'
import { NAMES } from '@shared/names'
import { isGradedMode } from '@shared/istqbResult'
import { scoreTrendOf, SCORE_TREND_VI } from '@modules/istqb/shared/report'
import { GoalStatusRow } from '../../components/Goal'
import { NextStepCard, StatStrip } from '../../components/NextStep'
import { istqbNextStep, paceHint, type IstqbNextKind } from '@shared/nextStep'
import { daysUntil } from '../../lib/prefs'
import { usePrefs } from '../../usePrefs'
import { buttonClass, cx, Empty, ListCard, RowLink, SectionTitle, Sheet } from '../../components/ui'
import { istqbAnsweredByDay } from '../../lib/daily'
import { modeLabel } from '../../lib/istqb'
import { dateVi, Delta, softTone, toneOf } from '../../lib/istqb-analysis/kit'
import { homeOverview } from '../../lib/istqb-analysis/views'
import { useApp } from '../../store'
import { loadPrefs, loadRun, loName, SYLLABUS, useIstqb } from './parts'
import { ReadinessDetail, ReadinessItem } from './readiness'

// Lối vào các phần của chế độ ISTQB (một cột, tên không bị bẻ giữa cụm từ)
const ENTRIES: { to: string; icon: LucideIcon; title: string; body: string }[] = [
  {
    to: '/istqb/dashboard',
    icon: BarChart3,
    title: NAMES.istqb.analytics.vi,
    body: 'Mức sẵn sàng, theo chương/LO, lỗ hổng',
  },
  { to: '/istqb/reports', icon: FileSearch, title: NAMES.istqb.reports.vi, body: 'Báo cáo đánh giá có bằng chứng' },
  {
    to: '/istqb/tutor',
    icon: MessageCircleQuestion,
    title: NAMES.istqb.tutor.vi,
    body: 'Hỏi về giáo trình, câu đã làm',
  },
  { to: '/istqb/bank', icon: Database, title: NAMES.istqb.bank.vi, body: 'Xem, duyệt câu luyện tập' },
]

export default function IstqbHome() {
  const navigate = useNavigate()
  const userId = useApp((s) => s.userId)
  const cache = useApp((s) => s.cache)
  const [help, setHelp] = useState(false)
  const { done, mastery, questions } = useIstqb()
  const run = loadRun(userId)
  const [prefs] = usePrefs()
  const data = useMemo(() => {
    const readiness = readinessOf(done, SYLLABUS.los, SYLLABUS.exam.passPercent)
    const stats = historyStats(done)
    const { chapters } = breakdown(done)
    const weakest = mastery
      .filter((m) => m.answered > 0)
      .sort((a, b) => a.pct - b.pct || b.answered - a.answered)
      .slice(0, 5)
    // Chương yếu nhất trong các chương đã có ít nhất 5 câu (ít câu quá thì tỉ lệ nhiễu); chưa chương nào đủ thì lấy mọi chương
    const w = weakestChapter(chapters, 5) ?? weakestChapter(chapters)
    const chapter = w && { ...w, ...chapters.find((c) => Number(c.key) === w.n)! }
    return { readiness, stats, weakest, chapter, trend: scoreTrendOf(stats) }
  }, [done, mastery])
  const ov = useMemo(() => homeOverview(done, questions), [done, questions])
  const { readiness, stats } = data
  const weakest = data.chapter
  const byDay = useMemo(() => istqbAnsweredByDay(cache), [cache])
  // Việc tiếp theo (PLAN UX 2.2): bài dở → đề chuẩn đầu tiên → LO yếu nhất → luyện thích ứng; luật ở src/shared
  const weakLo = data.weakest.find((m) => m.pct < SYLLABUS.exam.passPercent)
  const practiceSize = loadPrefs().size
  const plan = istqbNextStep({
    run: run
      ? {
          title: modeLabel(run),
          answered: run.items.filter((x) => x.given.length > 0).length,
          total: run.items.length,
          remainingSec: run.instant ? null : run.config.minutes * 60 - run.durationSec,
        }
      : null,
    standardAttempts: stats.standardAttempts,
    weakLo: weakLo
      ? { lo: weakLo.lo, title: loName(weakLo.lo).title, correct: weakLo.correct, answered: weakLo.answered }
      : null,
    exam: SYLLABUS.exam,
    practiceSize,
    loSize: Math.min(practiceSize, 10),
  })
  // Ánh xạ việc sang đường dẫn ở tầng giao diện; ngôn ngữ đề thi chọn ở trang Luyện thi ngay trước khi bắt đầu (2.4)
  const goNext = (kind: IstqbNextKind) => {
    if (kind === 'resume') navigate('/istqb/exam')
    else if (kind === 'weak-lo' && weakLo) navigate(`/istqb/practice?lo=${encodeURIComponent(weakLo.lo)}`)
    else navigate('/istqb/practice')
  }
  // Nhịp học theo ngày thi; số ngày còn lại đã có ở hàng trạng thái ngay dưới
  const pace = paceHint(daysUntil(prefs.istqbExamDate, new Date()), 'istqb')
  const nextIcon = {
    resume: <PlayCircle className="size-5" />,
    'first-standard': <ClipboardList className="size-5" />,
    standard: <ClipboardList className="size-5" />,
    'weak-lo': <Target className="size-5" />,
    adaptive: <Target className="size-5" />,
  }[plan.kind]

  return (
    <div className="space-y-3">
      {/* Màn đầu (PLAN UX 2.3): 1 Việc tiếp theo · 2 hàng trạng thái · 4 dòng "Yếu nhất…"; luyện tập ở tab Luyện thi */}
      <NextStepCard plan={plan} onAction={goNext} icon={nextIcon} note={pace} testId="istqb-next" />

      <GoalStatusRow mode="istqb" answeredByDay={byDay}>
        <ReadinessItem r={readiness} onOpen={() => setHelp(true)} />
      </GoalStatusRow>

      {weakest && (
        <Link
          to="/istqb/dashboard?tab=chapters"
          className="flex min-h-12 items-center gap-3 rounded-card border border-line bg-surface px-3 py-2 shadow-card active:bg-surface-2"
          data-testid="istqb-weakest"
        >
          <Flag
            className={cx('size-4 shrink-0', weakest.pct < SYLLABUS.exam.passPercent ? 'text-warning' : 'text-success')}
          />
          <span className="min-w-0 flex-1 text-body">
            <span className="font-semibold">{weakestText(chapterLabel(weakest.n, 'short'), weakest.pct)}</span>
            <span className="block text-caption text-muted">
              {chapterLabel(weakest.n, 'name')} · đúng {weakest.correct}/{weakest.answered} câu
            </span>
          </span>
          <span className="inline-flex shrink-0 items-center gap-0.5 text-body font-medium text-accent">
            {WEAKEST_LINK}
            <ChevronRight className="size-4" />
          </span>
        </Link>
      )}

      {/* Lối vào các phần: bên dưới màn đầu, sau dòng "Yếu nhất…" (Luyện thi, Bài học đã là tab) */}
      <ListCard data-testid="istqb-entries">
        {ENTRIES.map((e) => (
          <RowLink key={e.to} to={e.to}>
            <span className="flex items-center gap-3">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-control bg-accent/15 text-accent">
                <e.icon className="size-4" />
              </span>
              <span className="min-w-0">
                <span className="block text-body font-semibold">{e.title}</span>
                <span className="block text-caption text-muted">{e.body}</span>
              </span>
            </span>
          </RowLink>
        ))}
      </ListCard>

      <SectionTitle
        action={
          <Link to="/istqb/history" className="tap-target text-caption font-semibold text-accent">
            Xem tất cả
          </Link>
        }
      >
        Hoạt động gần đây
      </SectionTitle>
      {ov.recent.length === 0 ? (
        <Empty
          icon={<CalendarClock className="size-8" />}
          primary={
            <Link to="/istqb/practice" className={buttonClass('primary')}>
              Làm bài đầu tiên
            </Link>
          }
        >
          Chưa có bài nào. Bắt đầu bằng một đề thi thử để có điểm xuất phát.
        </Empty>
      ) : (
        <ListCard data-testid="istqb-recent">
          {ov.recent.slice(0, 5).map((a, i) => {
            const prev = ov.recent.slice(i + 1).find((x) => x.mode === a.mode)
            return (
              <Link
                key={a.id}
                to={`/istqb/result/${a.id}`}
                className="flex min-h-14 items-center gap-3 px-4 py-2.5 active:bg-surface-2"
              >
                <span
                  className={cx(
                    'flex size-10 shrink-0 items-center justify-center rounded-control font-display text-body font-semibold tabular-nums',
                    softTone(isGradedMode(a.mode) ? toneOf(a.pct) : 'info'),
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
              </Link>
            )
          })}
        </ListCard>
      )}

      <Sheet open={help} onClose={() => setHelp(false)} title="Mức sẵn sàng thi CTFL">
        <ReadinessDetail
          r={readiness}
          passScore={SYLLABUS.exam.passScore}
          passPercent={SYLLABUS.exam.passPercent}
          onGo={() => setHelp(false)}
        >
          {stats.standardAttempts > 0 && (
            <div>
              {/* Số đề chuẩn: một hàng 4 con số (PLAN UX 2.2); chi tiết ở trang Phân tích */}
              <StatStrip
                testId="istqb-std-stats"
                items={[
                  { label: 'Số đề', value: stats.standardAttempts },
                  { label: 'Trung bình', value: `${stats.avgPct ?? 0}%` },
                  { label: 'Gần nhất', value: `${stats.latestPct ?? 0}%` },
                  { label: 'Tỷ lệ đạt', value: `${stats.passRate ?? 0}%` },
                ]}
              />
              <p className="mt-2 text-caption text-muted">{SCORE_TREND_VI[data.trend]}</p>
              {ov.latestStd && (
                <div className="mt-1 flex flex-wrap items-center gap-x-2" data-testid="istqb-latest-std">
                  <span className={cx('font-semibold', ov.latestStd.passed ? 'text-success' : 'text-danger')}>
                    {ov.latestStd.passed
                      ? 'Đề gần nhất: đạt ngưỡng'
                      : `Đề gần nhất: còn thiếu ${Math.max(0, SYLLABUS.exam.passScore - ov.latestStd.score)} câu để đạt`}
                  </span>
                  {ov.prevStd && <Delta value={ov.latestStd.pct - ov.prevStd.pct} unit=" điểm % so với đề trước" />}
                </div>
              )}
            </div>
          )}
        </ReadinessDetail>
      </Sheet>
    </div>
  )
}

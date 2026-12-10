// Tổng quan ISTQB (desktop HomePage): mức sẵn sàng, điểm đề chuẩn và xu hướng, hoạt động gần đây, chương nên ưu tiên,
// tiến độ theo chương và cấp K, LO yếu nhất, ngân hàng câu hỏi, lối vào Phân tích, Báo cáo, Gia sư, Ngân hàng câu
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  CalendarClock,
  CircleHelp,
  ClipboardList,
  Database,
  FileSearch,
  Flag,
  Lightbulb,
  MessageCircleQuestion,
  PlayCircle,
  ShieldCheck,
  Target,
  type LucideIcon,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  breakdown,
  CONFIDENCE_VI,
  historyStats,
  langSplit,
  langSplitText,
  readinessOf,
} from '@modules/istqb/shared/analysis'
import { chapterLabel, ISTQB_TERMS, kLabel, readinessStatus } from '@shared/istqbLabels'
import { NAMES } from '@shared/names'
import { isGradedMode } from '@shared/istqbResult'
import { scoreTrendOf, SCORE_TREND_VI } from '@modules/istqb/shared/report'
import { TodayCard } from '../../components/Goal'
import { NextStepCard, StatStrip } from '../../components/NextStep'
import { istqbNextStep, paceHint, type IstqbNextKind } from '@shared/nextStep'
import { daysUntil } from '../../lib/prefs'
import { usePrefs } from '../../usePrefs'
import { Button, Card, Chip, Empty, ListCard, SectionTitle, Sheet, Stat, cx } from '../../components/ui'
import { istqbAnsweredByDay } from '../../lib/daily'
import { modeLabel } from '../../lib/istqb'
import { dateVi, Delta, PASS_PCT, softTone, toneOf, TrendChart, TrendLegend } from '../../lib/istqb-analysis/kit'
import { homeOverview } from '../../lib/istqb-analysis/views'
import { useApp } from '../../store'
import { BandChip, GroupBar, loadPrefs, loadRun, loName, SYLLABUS, useIstqb } from './parts'

// Lối vào một phần của mode ISTQB
function EntryCard({ to, icon: Icon, title, body }: { to: string; icon: LucideIcon; title: string; body: string }) {
  return (
    <Link
      to={to}
      className="flex min-h-[5.5rem] flex-col gap-1 rounded-card border border-line bg-surface p-3 shadow-card active:bg-surface-2"
    >
      <span className="flex items-center gap-2">
        <span className="flex size-8 shrink-0 items-center justify-center rounded-control bg-accent/15 text-accent">
          <Icon className="size-4" />
        </span>
        <span className="min-w-0 text-sm font-semibold leading-tight">{title}</span>
      </span>
      <span className="line-clamp-2 text-caption text-muted">{body}</span>
    </Link>
  )
}

const LEVEL_TONE = {
  not_ready: 'danger',
  borderline: 'warning',
  approaching: 'accent',
  likely_ready: 'success',
} as const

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
    const { chapters, kLevels } = breakdown(done)
    const std = done.filter((a) => a.mode === 'standard')
    const weakest = mastery
      .filter((m) => m.answered > 0)
      .sort((a, b) => a.pct - b.pct || b.answered - a.answered)
      .slice(0, 5)
    const split = langSplitText(langSplit(done))
    return { readiness, stats, chapters, kLevels, std, weakest, split, trend: scoreTrendOf(stats) }
  }, [done, mastery])
  const ov = useMemo(() => homeOverview(done, questions), [done, questions])
  const points = ov.recent
    .slice()
    .reverse()
    .map((a) => ({
      id: a.id,
      pct: a.pct,
      standard: a.mode === 'standard',
      passed: a.passed,
      title: `${modeLabel(a)} · ${a.score}/${a.max} (${a.pct}%) · ${dateVi(a.submittedAt)}`,
    }))
  const { readiness, stats } = data
  const status = readinessStatus(readiness)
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
  // Nhịp học theo ngày thi; số ngày còn lại đã có ở thẻ Hôm nay ngay dưới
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
      {/* Một nút chính trên trang: thẻ Việc tiếp theo; bài dở cũng hiện ở đây ("Làm tiếp") */}
      <NextStepCard plan={plan} onAction={goNext} icon={nextIcon} note={pace} testId="istqb-next" />

      <TodayCard mode="istqb" answeredByDay={byDay} next={null} compact />

      <Card>
        <div className="mb-2 flex items-center gap-2">
          <ShieldCheck className="size-5 text-accent" />
          <h2 className="flex-1 font-semibold">Mức sẵn sàng thi CTFL</h2>
          <button
            type="button"
            onClick={() => setHelp(true)}
            aria-label="Giải thích các chỉ số"
            className="-m-1.5 inline-flex size-11 shrink-0 items-center justify-center rounded-control text-muted active:bg-surface-2"
          >
            <CircleHelp className="size-5" />
          </button>
          {!status.insufficient && <Chip>{CONFIDENCE_VI[readiness.confidence]}</Chip>}
        </div>
        {/* Chưa có đề chuẩn: chữ xám trung tính, không gắn "Chưa sẵn sàng" màu đỏ (PLAN 2.8) */}
        <div
          className={cx(
            'rounded-card px-3 py-2.5 font-display text-lg font-semibold',
            status.insufficient
              ? 'bg-surface-2 text-muted'
              : {
                  danger: 'bg-danger/10 text-danger',
                  warning: 'bg-warning/10 text-warning',
                  accent: 'bg-accent/10 text-accent',
                  success: 'bg-success/10 text-success',
                }[LEVEL_TONE[readiness.level]],
          )}
          data-testid="istqb-readiness"
        >
          {status.label}
        </div>
        <ul className="mt-3 space-y-1 text-sm text-muted">
          {(status.insufficient ? [] : readiness.evidence).map((e) => (
            <li key={e}>• {e}</li>
          ))}
        </ul>
        {!status.insufficient && readiness.risks.length > 0 && (
          <details className="mt-3 rounded-card bg-surface-2 px-3 py-2">
            <summary className="flex cursor-pointer items-center gap-2 text-sm font-semibold">
              <AlertTriangle className="size-4 text-warning" /> Rủi ro ({readiness.risks.length})
            </summary>
            <ul className="mt-2 space-y-1.5 text-sm text-muted">
              {readiness.risks.map((r) => (
                <li key={r}>• {r}</li>
              ))}
            </ul>
          </details>
        )}
        <div className="mt-3 space-y-1.5">
          {readiness.actions.slice(0, 3).map((a) => (
            <div key={a} className="flex gap-2 text-sm">
              <Lightbulb className="mt-0.5 size-4 shrink-0 text-accent" />
              <span>{a}</span>
            </div>
          ))}
        </div>
        <p className="mt-3 text-caption text-faint">
          Ước lượng từ các đề chuẩn gần nhất, không phải lời hứa đỗ. Câu luyện của B&T không phải câu chính thức của
          ISTQB.
        </p>
      </Card>

      <div className="grid grid-cols-2 gap-2">
        <Button size="lg" icon={<ClipboardList className="size-5" />} onClick={() => navigate('/istqb/practice')}>
          {NAMES.istqb.practice.vi}
        </Button>
        <Button size="lg" onClick={() => navigate('/istqb/learn')}>
          Học bài
        </Button>
      </div>

      <div className="grid grid-cols-2 gap-2" data-testid="istqb-entries">
        <EntryCard to="/istqb/dashboard" icon={BarChart3} title="Phân tích năng lực" body="Lỗ hổng, xu hướng, LO" />
        <EntryCard to="/istqb/reports" icon={FileSearch} title="Báo cáo đánh giá" body="Báo cáo có bằng chứng" />
        <EntryCard
          to="/istqb/tutor"
          icon={MessageCircleQuestion}
          title={NAMES.istqb.tutor.vi}
          body="Hỏi về giáo trình, câu đã làm"
        />
        <EntryCard to="/istqb/bank" icon={Database} title="Ngân hàng câu hỏi" body="Xem, duyệt câu luyện tập" />
      </div>

      <SectionTitle>Đề thi thử chuẩn</SectionTitle>
      {stats.standardAttempts === 0 ? (
        <Empty icon={<ClipboardList className="size-8" />}>
          Chưa có đề chuẩn 40 câu nào. Bài làm trên máy tính cũng hiện ở đây sau khi đồng bộ.
        </Empty>
      ) : (
        <Card>
          {/* Một hàng 4 con số (PLAN UX 2.2); cao nhất và xu hướng chi tiết ở trang Phân tích */}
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
            <div className="mt-2 flex flex-wrap items-center gap-2 text-sm" data-testid="istqb-latest-std">
              <span className={cx('font-semibold', ov.latestStd.passed ? 'text-success' : 'text-danger')}>
                {ov.latestStd.passed
                  ? 'Đề gần nhất: đạt ngưỡng'
                  : `Đề gần nhất: còn thiếu ${Math.max(0, SYLLABUS.exam.passScore - ov.latestStd.score)} câu để đạt`}
              </span>
              {ov.prevStd && <Delta value={ov.latestStd.pct - ov.prevStd.pct} unit=" điểm % so với đề trước" />}
            </div>
          )}
          {data.split && (
            <p className="mt-2 text-caption text-muted" data-testid="istqb-lang-split">
              {data.split}
            </p>
          )}
        </Card>
      )}

      {points.length > 1 && (
        <>
          <SectionTitle>{points.length} bài gần nhất</SectionTitle>
          <Card data-testid="istqb-home-trend">
            <p className="text-caption text-muted">
              Chạm một điểm để mở bài. Đường nối các đề chuẩn; vạch vàng là ngưỡng đạt.
            </p>
            <TrendChart points={points} height={130} onOpen={(id) => navigate(`/istqb/result/${id}`)} />
            <TrendLegend />
          </Card>
        </>
      )}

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
        <Empty icon={<CalendarClock className="size-8" />}>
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
                    'flex size-10 shrink-0 items-center justify-center rounded-control font-display text-sm font-semibold tabular-nums',
                    softTone(isGradedMode(a.mode) ? toneOf(a.pct) : 'info'),
                  )}
                >
                  {a.pct}%
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{modeLabel(a)}</span>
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

      <SectionTitle
        action={
          <Link to="/istqb/learn" className="tap-target text-caption font-semibold text-accent">
            {NAMES.istqb.lessons.vi}
          </Link>
        }
      >
        Tiến độ theo chương
      </SectionTitle>
      {ov.priority.length > 0 && (
        <p className="mb-2 flex gap-2 rounded-card bg-warning/10 px-3 py-2 text-sm" data-testid="istqb-priority">
          <Flag className="mt-0.5 size-4 shrink-0 text-warning" />
          <span>Nên ưu tiên ôn: {ov.priority.map((c) => `${chapterLabel(c.n)} (${c.pct}%)`).join(', ')}.</span>
        </p>
      )}
      <Card padding="rows">
        {data.chapters.map((c) => (
          <Link
            key={c.key}
            to={`/istqb/learn?chapter=${c.key}`}
            className="-mx-2 block min-h-11 rounded-control px-2 active:bg-surface-2"
            aria-label={`Mở bài học chương ${c.key}`}
          >
            <GroupBar
              label={chapterLabel(c.key)}
              pct={c.pct}
              answered={c.answered}
              sub={
                c.answered
                  ? `${c.correct}/${c.answered}`
                  : `${ov.chapters.find((x) => String(x.n) === c.key)?.los ?? 0} LO`
              }
            />
          </Link>
        ))}
        <p className="pb-1 pt-1 text-caption text-faint">
          Vạch dọc là ngưỡng đạt 65%. Mọi bài đã nộp, câu bỏ trống tính sai.
        </p>
      </Card>

      <SectionTitle>Theo cấp độ câu hỏi (K1–K3)</SectionTitle>
      <Card padding="rows">
        {data.kLevels.map((k) => (
          <GroupBar
            key={k.key}
            label={kLabel(k.key)}
            pct={k.pct}
            answered={k.answered}
            sub={k.answered ? `${k.correct}/${k.answered}` : undefined}
          />
        ))}
      </Card>

      <SectionTitle
        action={
          <Link to="/istqb/learn" className="tap-target text-caption font-semibold text-accent">
            Tất cả
          </Link>
        }
      >
        Mục tiêu học cần ôn · {readiness.coverage.answered}/{readiness.coverage.total} có dữ liệu
      </SectionTitle>
      {data.weakest.length === 0 ? (
        <Empty>Làm vài bài để thấy {ISTQB_TERMS.lo} nào cần ôn.</Empty>
      ) : (
        <ListCard>
          {data.weakest.map((m) => (
            <Link
              key={m.lo}
              to={`/istqb/learn/${m.lo}`}
              className="flex items-center gap-3 px-4 py-3 active:bg-surface-2"
            >
              <div className="min-w-0 flex-1">
                <div className="line-clamp-2 text-sm font-semibold">{loName(m.lo).title}</div>
                <div className="mt-0.5 flex items-center gap-2 text-caption text-muted">
                  <span className="font-mono">{m.lo}</span> <BandChip band={m.shownBand} />
                </div>
              </div>
              <span className="shrink-0 font-mono text-sm text-muted">
                {m.correct}/{m.answered}
              </span>
              <ArrowRight className="size-4 shrink-0 text-faint" />
            </Link>
          ))}
        </ListCard>
      )}

      <SectionTitle
        action={
          <Link to="/istqb/bank" className="tap-target text-caption font-semibold text-accent">
            {ov.bank.pendingReview + ov.bank.flagged > 0 ? 'Duyệt câu hỏi' : 'Mở ngân hàng'}
          </Link>
        }
      >
        Ngân hàng câu hỏi
      </SectionTitle>
      <Card data-testid="istqb-bank-stats">
        <div className="grid grid-cols-2 gap-2">
          <Stat label="Câu luyện tập đã duyệt" value={ov.bank.practice} />
          <Stat label="Câu đề mẫu đã nhập" value={ov.bank.official} />
          <Stat label="Chờ duyệt" value={ov.bank.pendingReview} />
          <Stat
            label="Bị gắn cờ"
            value={<span className={cx(ov.bank.flagged > 0 && 'text-warning')}>{ov.bank.flagged}</span>}
          />
        </div>
        {ov.standardMissing > 0 && (
          <p className="mt-2 text-caption text-warning">Ngân hàng câu hỏi chưa đủ để ghép đề chuẩn 40 câu.</p>
        )}
        <p className="mt-2 text-caption text-faint">
          Câu đề mẫu chính thức nhập trên máy tính, đồng bộ qua tài khoản của bạn. Câu luyện tập do B&T biên soạn, không
          phải câu hỏi chính thức của ISTQB. Ngưỡng đạt {PASS_PCT}%.
        </p>
      </Card>

      <Sheet open={help} onClose={() => setHelp(false)} title="Các chỉ số nghĩa là gì?">
        <div className="space-y-3 text-sm">
          <p>
            <b>Mức sẵn sàng</b> (Chưa sẵn sàng · Sát ngưỡng · Gần đạt · Có thể đạt) ước lượng từ các đề chuẩn 40 câu gần
            nhất: bạn cần đạt từ {SYLLABUS.exam.passScore}/40 ({SYLLABUS.exam.passPercent}%) để đỗ. Bài luyện thích ứng
            không tính vì câu được chọn lệch về điểm yếu.
          </p>
          <p>
            <b>Độ tin cậy</b> cho biết ước lượng chắc tới đâu: càng nhiều đề chuẩn, càng phủ nhiều LO thì càng tin cậy.
          </p>
          <p>
            <b>{ISTQB_TERMS.loTitle}</b> (Learning Objective) là một mục tiêu trong giáo trình, ví dụ FL-4.2.1. Đề thi
            thật rải câu theo LO.
          </p>
          <p>
            <b>{ISTQB_TERMS.kLevel}</b>: K1 · Nhớ là nhớ định nghĩa, K2 · Hiểu là hiểu và giải thích, K3 · Áp dụng là áp
            dụng vào tình huống (thường là câu bài tập kỹ thuật kiểm thử).
          </p>
          <p>
            <b>Mức nắm vững của LO</b> (yếu, cơ bản, khá, vững…) tính từ các câu của LO đó bạn đã làm, câu gần đây có
            trọng số cao hơn.
          </p>
          <p className="text-caption text-muted">Vạch dọc trên các thanh tiến độ là ngưỡng đạt 65%.</p>
        </div>
      </Sheet>
    </div>
  )
}

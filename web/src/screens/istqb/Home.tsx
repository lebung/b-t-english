// Tổng quan ISTQB: mức sẵn sàng, điểm đề chuẩn, tiến độ theo chương và cấp K, LO yếu nhất
import {
  AlertTriangle,
  ArrowRight,
  CircleHelp,
  ClipboardList,
  Lightbulb,
  PlayCircle,
  ShieldCheck,
  Target,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { breakdown, CONFIDENCE_VI, historyStats, readinessOf, READINESS_VI } from '@modules/istqb/shared/analysis'
import { scoreTrendOf, SCORE_TREND_VI } from '@modules/istqb/shared/report'
import { TodayCard, type NextStep } from '../../components/Goal'
import { BarChart, Button, Card, Chip, Empty, SectionTitle, Sheet, Stat, cx } from '../../components/ui'
import { istqbAnsweredByDay } from '../../lib/daily'
import { useApp } from '../../store'
import { BandChip, CHAPTER_TITLE, GroupBar, LESSONS, loadRun, SYLLABUS, useIstqb } from './parts'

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
  const { done, mastery } = useIstqb()
  const run = loadRun(userId)
  const data = useMemo(() => {
    const readiness = readinessOf(done, SYLLABUS.los, SYLLABUS.exam.passPercent)
    const stats = historyStats(done)
    const { chapters, kLevels } = breakdown(done)
    const std = done.filter((a) => a.mode === 'standard')
    const weakest = mastery
      .filter((m) => m.answered > 0)
      .sort((a, b) => a.pct - b.pct || b.answered - a.answered)
      .slice(0, 5)
    return { readiness, stats, chapters, kLevels, std, weakest, trend: scoreTrendOf(stats) }
  }, [done, mastery])
  const { readiness, stats } = data
  const byDay = useMemo(() => istqbAnsweredByDay(cache), [cache])
  // Việc nên làm tiếp, theo dữ liệu riêng của người học
  const weakLo = data.weakest.find((m) => m.pct < SYLLABUS.exam.passPercent)
  const next: NextStep | null = run
    ? null
    : stats.standardAttempts === 0
      ? {
          label: 'Làm đề thi thử chuẩn đầu tiên',
          hint: 'Để biết bạn đang ở đâu so với mức đạt 65%',
          icon: <ClipboardList className="size-5" />,
          onClick: () => navigate('/istqb/practice'),
        }
      : weakLo
        ? {
            label: `Luyện LO yếu nhất: ${weakLo.lo}`,
            hint: `${LESSONS[weakLo.lo]?.titleVi ?? ''} · đang đúng ${weakLo.correct}/${weakLo.answered}`,
            icon: <Target className="size-5" />,
            onClick: () => navigate(`/istqb/practice?lo=${encodeURIComponent(weakLo.lo)}`),
          }
        : {
            label: 'Luyện thích ứng hôm nay',
            hint: 'App chọn câu theo điểm yếu và câu bạn chưa gặp',
            icon: <Target className="size-5" />,
            onClick: () => navigate('/istqb/practice'),
          }

  return (
    <div className="space-y-3">
      {run && (
        <Card className="flex items-center gap-3 border-accent/40 bg-accent/10">
          <PlayCircle className="size-6 shrink-0 text-accent" />
          <div className="min-w-0 flex-1">
            <div className="text-sm font-semibold">Bài đang làm dở</div>
            <div className="truncate text-xs text-muted">{run.config.title}</div>
          </div>
          <Button size="sm" variant="primary" onClick={() => navigate('/istqb/exam')}>
            Làm tiếp
          </Button>
        </Card>
      )}

      <TodayCard mode="istqb" answeredByDay={byDay} next={next} />

      <Card>
        <div className="mb-2 flex items-center gap-2">
          <ShieldCheck className="size-5 text-accent" />
          <h2 className="flex-1 font-semibold">Mức sẵn sàng thi CTFL</h2>
          <button
            type="button"
            onClick={() => setHelp(true)}
            aria-label="Giải thích các chỉ số"
            className="inline-flex size-8 items-center justify-center rounded-md text-muted active:bg-surface-2"
          >
            <CircleHelp className="size-5" />
          </button>
          <Chip>{CONFIDENCE_VI[readiness.confidence]}</Chip>
        </div>
        <div
          className={cx(
            'rounded-xl px-3 py-2.5 font-display text-lg font-semibold',
            {
              danger: 'bg-danger/10 text-danger',
              warning: 'bg-warning/10 text-warning',
              accent: 'bg-accent/10 text-accent',
              success: 'bg-success/10 text-success',
            }[LEVEL_TONE[readiness.level]],
          )}
          data-testid="istqb-readiness"
        >
          {READINESS_VI[readiness.level]}
        </div>
        <ul className="mt-3 space-y-1 text-sm text-muted">
          {readiness.evidence.map((e) => (
            <li key={e}>• {e}</li>
          ))}
        </ul>
        {readiness.risks.length > 0 && (
          <details className="mt-3 rounded-xl bg-surface-2 px-3 py-2">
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
        <p className="mt-3 text-[0.6875rem] text-faint">
          Ước lượng từ các đề chuẩn gần nhất, không phải lời hứa đỗ. Câu luyện của B&T không phải câu chính thức của
          ISTQB.
        </p>
      </Card>

      <div className="grid grid-cols-2 gap-2">
        <Button
          variant="primary"
          size="lg"
          icon={<ClipboardList className="size-5" />}
          onClick={() => navigate('/istqb/practice')}
        >
          Thi thử
        </Button>
        <Button size="lg" onClick={() => navigate('/istqb/learn')}>
          Học bài
        </Button>
      </div>

      <SectionTitle>Đề thi thử chuẩn</SectionTitle>
      {stats.standardAttempts === 0 ? (
        <Empty icon={<ClipboardList className="size-8" />}>
          Chưa có đề chuẩn 40 câu nào. Bài làm trên máy tính cũng hiện ở đây sau khi đồng bộ.
        </Empty>
      ) : (
        <Card>
          <div className="grid grid-cols-3 gap-2">
            <Stat label="Số đề" value={stats.standardAttempts} />
            <Stat label="Trung bình" value={`${stats.avgPct ?? 0}%`} />
            <Stat label="Gần nhất" value={`${stats.latestPct ?? 0}%`} />
            <Stat label="Cao nhất" value={`${stats.bestPct ?? 0}%`} />
            <Stat label="Tỷ lệ đạt" value={`${stats.passRate ?? 0}%`} />
            <Stat
              label="Xu hướng"
              value={
                stats.improvementPerExam === null
                  ? '–'
                  : `${stats.improvementPerExam > 0 ? '+' : ''}${stats.improvementPerExam}`
              }
              hint="điểm % mỗi đề"
            />
          </div>
          <p className="mt-2 text-xs text-muted">{SCORE_TREND_VI[data.trend]}</p>
          <div className="mt-3">
            <BarChart
              data={data.std.slice(-12).map((a, i, arr) => ({
                label: `#${data.std.length - arr.length + i + 1}`,
                value: Math.round((a.score / Math.max(1, a.maxScore)) * 100),
                highlight: a.passed,
              }))}
              format={(v) => `${v}%`}
              height={110}
            />
          </div>
        </Card>
      )}

      <SectionTitle>Tiến độ theo chương</SectionTitle>
      <Card className="py-2">
        {data.chapters.map((c) => (
          <GroupBar
            key={c.key}
            label={`${c.key}. ${CHAPTER_TITLE.get(Number(c.key)) ?? ''}`}
            pct={c.pct}
            answered={c.answered}
            sub={c.answered ? `${c.correct}/${c.answered}` : undefined}
          />
        ))}
        <p className="pb-1 pt-1 text-[0.6875rem] text-faint">
          Vạch dọc là ngưỡng đạt 65%. Mọi bài đã nộp, câu bỏ trống tính sai.
        </p>
      </Card>

      <SectionTitle>Theo cấp nhận thức (K-level)</SectionTitle>
      <Card className="py-2">
        {data.kLevels.map((k) => (
          <GroupBar
            key={k.key}
            label={k.key === 'K1' ? 'K1 – nhớ' : k.key === 'K2' ? 'K2 – hiểu' : 'K3 – áp dụng'}
            pct={k.pct}
            answered={k.answered}
            sub={k.answered ? `${k.correct}/${k.answered}` : undefined}
          />
        ))}
      </Card>

      <SectionTitle
        action={
          <Link to="/istqb/learn" className="text-xs font-semibold text-accent">
            Tất cả LO
          </Link>
        }
      >
        LO cần ôn · {readiness.coverage.answered}/{readiness.coverage.total} LO có dữ liệu
      </SectionTitle>
      {data.weakest.length === 0 ? (
        <Empty>Làm vài bài để thấy LO nào cần ôn.</Empty>
      ) : (
        <Card className="divide-y divide-line p-0">
          {data.weakest.map((m) => (
            <Link
              key={m.lo}
              to={`/istqb/learn/${m.lo}`}
              className="flex items-center gap-3 px-4 py-3 active:bg-surface-2"
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 text-sm font-semibold">
                  {m.lo} <BandChip band={m.shownBand} />
                </div>
                <div className="truncate text-xs text-muted">{LESSONS[m.lo]?.titleVi ?? ''}</div>
              </div>
              <span className="shrink-0 font-mono text-sm text-muted">
                {m.correct}/{m.answered}
              </span>
              <ArrowRight className="size-4 shrink-0 text-faint" />
            </Link>
          ))}
        </Card>
      )}

      <Sheet open={help} onClose={() => setHelp(false)} title="Các chỉ số nghĩa là gì?">
        <div className="space-y-3 text-sm">
          <p>
            <b>Mức sẵn sàng</b> ước lượng từ các đề chuẩn 40 câu gần nhất: bạn cần đạt từ {SYLLABUS.exam.passScore}/40 (
            {SYLLABUS.exam.passPercent}%) để đỗ. Bài luyện thích ứng không tính vì câu được chọn lệch về điểm yếu.
          </p>
          <p>
            <b>Độ tin cậy</b> cho biết ước lượng chắc tới đâu: càng nhiều đề chuẩn, càng phủ nhiều LO thì càng tin cậy.
          </p>
          <p>
            <b>LO (Learning Objective)</b> là một mục tiêu học trong giáo trình, ví dụ FL-4.2.1. Đề thi thật rải câu
            theo LO.
          </p>
          <p>
            <b>Cấp K</b>: K1 là nhớ định nghĩa, K2 là hiểu và giải thích, K3 là áp dụng vào tình huống (thường là câu
            bài tập kỹ thuật kiểm thử).
          </p>
          <p>
            <b>Mức nắm vững của LO</b> (yếu, cơ bản, khá, vững…) tính từ các câu của LO đó bạn đã làm, câu gần đây có
            trọng số cao hơn.
          </p>
          <p className="text-xs text-muted">Vạch dọc trên các thanh tiến độ là ngưỡng đạt 65%.</p>
        </div>
      </Sheet>
    </div>
  )
}

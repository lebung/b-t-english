// Tổng quan ISTQB: mức sẵn sàng, điểm đề chuẩn, tiến độ theo chương và cấp K, LO yếu nhất
import { AlertTriangle, ArrowRight, ClipboardList, Lightbulb, PlayCircle, ShieldCheck } from 'lucide-react'
import { useMemo } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { breakdown, CONFIDENCE_VI, historyStats, readinessOf, READINESS_VI } from '@modules/istqb/shared/analysis'
import { scoreTrendOf, SCORE_TREND_VI } from '@modules/istqb/shared/report'
import { BarChart, Button, Card, Chip, Empty, SectionTitle, Stat, cx } from '../../components/ui'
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

      <Card>
        <div className="mb-2 flex items-center gap-2">
          <ShieldCheck className="size-5 text-accent" />
          <h2 className="flex-1 font-semibold">Mức sẵn sàng thi CTFL</h2>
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
        <p className="mt-3 text-[11px] text-faint">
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
        <p className="pb-1 pt-1 text-[11px] text-faint">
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
    </div>
  )
}

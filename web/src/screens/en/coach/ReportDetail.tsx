// Chi tiết một báo cáo coach và nút "Áp dụng" kế hoạch vào lịch học hằng ngày (ReportDetail của desktop)
import { CalendarPlus, CheckCircle2, Clock, GraduationCap, Heart, ThumbsUp, TriangleAlert } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { localDateKey } from '@core/dates'
import type { PlanModule } from '@modules/coach/types'
import { usePageTitle } from '../../../components/Page'
import { Button, Card, Chip, Empty, Notice, SectionTitle, Stat } from '../../../components/ui'
import { applyPlanRows, coachReportList, type PlanCandidate } from '../../../lib/en-path/coach'
import { useApp } from '../../../store'
import { DeltaText, PERIOD_VI, RecommendationList, SourceChip } from './parts'

type Item = { id: string; title: string; cefr: string }
const pick = (m: { default: unknown }): PlanCandidate[] =>
  (Array.isArray(m.default) ? (m.default as Item[]) : []).map((x) => ({
    id: x.id,
    title: x.title,
    cefr: x.cefr as PlanCandidate['cefr'],
  }))

// Nội dung đóng gói để chọn bài cho kế hoạch; chỉ tải khi bấm "Áp dụng"
async function loadCandidates(): Promise<(m: PlanModule) => PlanCandidate[]> {
  const [reading, listening, grammar, cinema, writing, speaking] = await Promise.all([
    import('@content/reading.json'),
    import('@content/listening.json'),
    import('@content/grammar.json'),
    import('@content/cinema.json'),
    import('@content/writing-prompts.json'),
    import('@content/speaking-prompts.json'),
  ])
  const by: Partial<Record<PlanModule, PlanCandidate[]>> = {
    reading: pick(reading),
    listening: pick(listening),
    grammar: pick(grammar),
    cinema: pick(cinema),
    writing: pick(writing),
    speaking: pick(speaking),
  }
  return (m) => by[m] ?? []
}

const dayLabel = (key: string) => {
  const [y, mo, d] = key.split('-').map(Number)
  return new Date(y ?? 2000, (mo ?? 1) - 1, d ?? 1).toLocaleDateString('vi-VN', {
    weekday: 'long',
    day: 'numeric',
    month: 'numeric',
  })
}

export default function ReportDetail() {
  const { key = '' } = useParams()
  const cache = useApp((s) => s.cache)
  const report = useMemo(() => coachReportList(cache).find((r) => r.key === key) ?? null, [cache, key])
  usePageTitle(report ? `Báo cáo ${report.label.vi}` : 'Báo cáo', { back: '/coach/reports' })
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  if (!report)
    return (
      <Empty
        action={
          <Link to="/coach/reports" className="tap-target text-sm font-semibold text-accent">
            Tất cả báo cáo
          </Link>
        }
      >
        Không tìm thấy báo cáo này (có thể đã bị thay bằng báo cáo mới của cùng kỳ).
      </Empty>
    )
  const a = report.advice
  const s = report.stats
  const today = localDateKey(new Date())
  const canApply = a.nextPeriodPlan.some((d) => d.day >= today)

  const apply = async () => {
    setBusy(true)
    setError(null)
    try {
      const candidates = await loadCandidates()
      const res = applyPlanRows(
        useApp.getState().cache,
        { key: report.key, plan: a.nextPeriodPlan },
        candidates,
        new Date(),
      )
      if (!res.dates.length) setError('Kế hoạch này đã qua ngày – hãy tạo báo cáo mới.')
      else {
        useApp.getState().commit(res.rows)
        setResult(`Đã thêm ${res.created} bài vào kế hoạch${res.skipped ? ` (bỏ qua ${res.skipped} mục đã có)` : ''}.`)
      }
    } catch {
      setError('Không tải được nội dung bài học. Bạn thử lại nhé.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="pb-4">
      <Card>
        <div className="flex flex-wrap items-center gap-1.5 text-caption text-faint">
          <Chip tone="accent">{PERIOD_VI[report.period]}</Chip>
          <span>{report.label.vi}</span>
          <SourceChip source={report.source} />
        </div>
        <h2 className="mt-2 text-lg font-semibold">{a.headline}</h2>
        {a.summary && <p className="mt-1.5 text-sm text-muted">{a.summary}</p>}
        {report.fallbackReason && (
          <p className="mt-3 rounded-control border border-line bg-surface-2 p-2.5 text-caption text-muted">
            Lời khuyên theo quy tắc: {report.fallbackReason}
          </p>
        )}
      </Card>

      {s && (
        <div className="mt-3 grid grid-cols-2 gap-2">
          <Stat
            label="Thời gian học"
            value={`${Math.round(s.studyMinutes)} phút`}
            hint={<DeltaText delta={s.deltas?.studyMinutes} />}
          />
          <Stat
            label="Ngày có học"
            value={`${s.activeDays}/${s.elapsedDays}`}
            hint={<DeltaText delta={s.deltas?.activeDays} />}
          />
          <Stat label="Độ đều đặn" value={`${s.consistency}/100`} hint={<DeltaText delta={s.deltas?.consistency} />} />
          <Stat
            label="Hoàn thành kế hoạch"
            value={s.plan.rate === null ? '—' : `${Math.round(s.plan.rate * 100)}%`}
            hint={`${s.plan.done}/${s.plan.total} bài`}
          />
        </div>
      )}

      <SectionTitle>
        <span className="inline-flex items-center gap-1.5">
          <ThumbsUp className="size-4 text-success" /> Điểm mạnh
        </span>
      </SectionTitle>
      <Card>
        <ul className="list-disc space-y-1 pl-5 text-sm">
          {a.strengths.length ? a.strengths.map((x) => <li key={x}>{x}</li>) : <li>—</li>}
        </ul>
      </Card>
      <SectionTitle>
        <span className="inline-flex items-center gap-1.5">
          <TriangleAlert className="size-4 text-warning" /> Cần chú ý
        </span>
      </SectionTitle>
      <Card>
        <ul className="list-disc space-y-1 pl-5 text-sm">
          {a.concerns.length ? a.concerns.map((x) => <li key={x}>{x}</li>) : <li>—</li>}
        </ul>
      </Card>

      {a.recommendations.length > 0 && (
        <>
          <SectionTitle>Nên làm</SectionTitle>
          <RecommendationList items={a.recommendations} />
        </>
      )}

      {a.bestStudyTimes.length > 0 && (
        <>
          <SectionTitle>Giờ học tốt nhất</SectionTitle>
          <div className="flex flex-wrap gap-1.5">
            {a.bestStudyTimes.map((t) => (
              <Chip key={t} tone="accent">
                <Clock className="size-3" /> {t}
              </Chip>
            ))}
          </div>
        </>
      )}

      <SectionTitle
        action={
          report.appliedAt ? (
            <Chip tone="success">
              <CheckCircle2 className="size-3" /> Đã áp dụng
            </Chip>
          ) : undefined
        }
      >
        Kế hoạch những ngày tới
      </SectionTitle>
      <div className="space-y-2">
        {a.nextPeriodPlan.map((d) => (
          <Card key={d.day} padding="sm">
            <div className="flex items-baseline justify-between gap-2">
              <span className="font-semibold first-letter:uppercase">{dayLabel(d.day)}</span>
              {d.minutes > 0 && <span className="shrink-0 font-mono text-caption text-faint">{d.minutes} phút</span>}
            </div>
            <div className="mt-0.5 text-sm text-accent">{d.focus}</div>
            {d.activities.length > 0 && (
              <ul className="mt-1.5 list-disc space-y-0.5 pl-5 text-sm text-muted">
                {d.activities.map((x) => (
                  <li key={x}>{x}</li>
                ))}
              </ul>
            )}
          </Card>
        ))}
      </div>
      {result && (
        <div className="mt-3">
          <Notice>
            {result}{' '}
            <Link to="/" className="font-semibold text-accent">
              Xem hôm nay
            </Link>
          </Notice>
        </div>
      )}
      {error && (
        <div className="mt-3">
          <Notice tone="warning">{error}</Notice>
        </div>
      )}
      {!report.appliedAt && !result && (
        <Button
          variant="primary"
          size="lg"
          className="mt-3 w-full"
          icon={<CalendarPlus className="size-5" />}
          loading={busy}
          disabled={!canApply}
          onClick={() => void apply()}
        >
          Áp dụng kế hoạch
        </Button>
      )}
      <p className="mt-2 px-1 text-caption text-faint">
        {canApply
          ? '“Áp dụng” thêm các bài này vào kế hoạch hằng ngày (Hành trình) của từng ngày.'
          : 'Kế hoạch này đã qua ngày – tạo báo cáo mới để có kế hoạch mới.'}
      </p>

      <SectionTitle>
        <span className="inline-flex items-center gap-1.5">
          <GraduationCap className="size-4 text-accent" /> Dự báo IELTS
        </span>
      </SectionTitle>
      <Card>
        <p className="text-sm text-muted">{a.ieltsOutlook || '—'}</p>
      </Card>
      <SectionTitle>
        <span className="inline-flex items-center gap-1.5">
          <Heart className="size-4 text-danger" /> Động lực
        </span>
      </SectionTitle>
      <Card>
        <p className="text-sm text-muted">{a.motivation || '—'}</p>
      </Card>
    </div>
  )
}

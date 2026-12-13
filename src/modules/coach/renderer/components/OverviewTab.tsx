// Tổng quan thói quen: một dòng số, nhận định AI, điểm cần chú ý, biểu đồ thói quen (lịch học ở Thống kê)
import { AlertTriangle, ChevronLeft, ChevronRight, Clock, Sparkles } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  Badge,
  Button,
  Callout,
  Card,
  EmptyState,
  ErrorState,
  IconButton,
  LoadingBlock,
  Section,
  SegmentedControl,
} from '@/components/ui'
import { useFormat, useL, useTx } from '@/i18n'
import { api, useAction, useApi } from '@/lib/api'
import { BarChart, HBarChart } from '../../../game/renderer/charts'
import type { CoachOverview, CoachPeriod } from '../../types'
import { hourLabel, PERIOD_LABELS, SKILL_LABELS, WEEKDAYS_MON_FIRST } from '../meta'
import { RecommendationList, SourceBadge } from './shared'
import { FirstStudyButton, StatStrip } from '@/components/learning'

// Số ngày học tối thiểu (trong lịch gần đây) trước khi hiện biểu đồ và cảnh báo thói quen
const MIN_DAYS_FOR_HABITS = 3

// Tab tổng quan: chọn kỳ, nạp dữ liệu
export function OverviewTab() {
  const L = useL()
  const tx = useTx()
  const [period, setPeriod] = useState<CoachPeriod>('week')
  const [offset, setOffset] = useState(0)
  const q = useApi('coach:overview', { period, offset }, [period, offset])

  return (
    <div data-testid="coach-overview">
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <SegmentedControl<CoachPeriod>
          value={period}
          onChange={(p) => {
            setPeriod(p)
            setOffset(0)
          }}
          items={(['day', 'week', 'month'] as const).map((p) => ({ value: p, label: tx(PERIOD_LABELS[p]) }))}
        />
        <div className="flex items-center gap-1">
          <IconButton
            label={L('Previous period', 'Kỳ trước')}
            data-testid="coach-prev"
            onClick={() => setOffset((o) => o - 1)}
          >
            <ChevronLeft className="size-4" />
          </IconButton>
          <span className="min-w-40 text-center text-body font-semibold" data-testid="coach-period-label">
            {q.data ? tx(q.data.stats.label) : '…'}
          </span>
          <IconButton
            label={L('Next period', 'Kỳ sau')}
            data-testid="coach-next"
            disabled={offset >= 0}
            onClick={() => setOffset((o) => Math.min(0, o + 1))}
          >
            <ChevronRight className="size-4" />
          </IconButton>
        </div>
      </div>
      {q.error ? (
        <ErrorState error={q.error} onRetry={() => void q.reload()} />
      ) : !q.data ? (
        <LoadingBlock rows={4} />
      ) : (
        <OverviewBody data={q.data} offset={offset} onReload={() => void q.reload()} />
      )}
    </div>
  )
}

// Nội dung tổng quan sau khi có dữ liệu
function OverviewBody({ data, offset, onReload }: { data: CoachOverview; offset: number; onReload: () => void }) {
  const L = useL()
  const tx = useTx()
  const fmt = useFormat()
  const s = data.stats
  const navigate = useNavigate()
  const min = (n: number) => L(`${fmt.number(n)} min`, `${fmt.number(n)} phút`)
  const empty = s.activeDays === 0 && s.appMinutes < 1
  // Dưới 3 ngày học thì chưa đủ dữ liệu để nhận xét thói quen: không cảnh báo, không biểu đồ (d-en-home-12)
  const studiedDays = data.heatmap.filter((d) => d.minutes > 0).length
  const enoughData = studiedDays >= MIN_DAYS_FOR_HABITS

  return (
    <>
      {/* Kỳ chưa có dữ liệu (PLAN UX 3.7): một câu giải thích và một hành động */}
      {empty ? (
        <div className="mb-8">
          <EmptyState
            icon={<Sparkles />}
            title={L('No habit data for this period yet', 'Chưa có dữ liệu thói quen trong kỳ này')}
            body={L(
              'Study a little and come back – the coach records when and how you learn automatically.',
              'Hãy học một chút rồi quay lại – Huấn luyện AI tự ghi lại bạn học lúc nào và học gì.',
            )}
            action={<FirstStudyButton />}
          />
        </div>
      ) : (
        // Một dòng số về thói quen của kỳ; mọi con số và biểu đồ khác ở Tiến độ › Thống kê (PLAN 4.3)
        <StatStrip
          className="mb-6"
          testId="coach-strip"
          label={L('Habits this period', 'Thói quen trong kỳ')}
          items={[
            {
              label: L('Studied', 'Thời gian học'),
              value: <span data-testid="coach-kpi-minutes">{min(s.studyMinutes)}</span>,
            },
            {
              label: L('Active days', 'Ngày có học'),
              value: `${s.activeDays}/${s.elapsedDays}`,
            },
            {
              label: L('Sessions', 'Buổi học'),
              value: fmt.number(s.studySessions.count),
              sub: L(
                `median ${fmt.number(s.studySessions.medianMinutes)} min`,
                `trung vị ${fmt.number(s.studySessions.medianMinutes)} phút`,
              ),
            },
            ...(enoughData ? [{ label: L('Consistency', 'Độ đều đặn'), value: `${s.consistency}/100` }] : []),
          ]}
          actions={
            <Button size="sm" variant="ghost" onClick={() => navigate('/stats')} data-testid="coach-open-stats">
              {L('See all numbers', 'Xem mọi số liệu')}
            </Button>
          }
        />
      )}

      <InsightCard data={data} offset={offset} onChanged={onReload} />

      {!empty && !enoughData && (
        <Callout tone="info" className="mb-8" testId="coach-need-data">
          {L(
            `Study ${MIN_DAYS_FOR_HABITS - studiedDays} more day(s) so the coach has enough data to read your habits – charts and things to watch appear then.`,
            `Học thêm ${MIN_DAYS_FOR_HABITS - studiedDays} ngày để Huấn luyện AI có đủ dữ liệu đọc thói quen của bạn – biểu đồ và điểm cần chú ý sẽ hiện khi đó.`,
          )}
        </Callout>
      )}

      {!empty && enoughData && (
        <>
          {s.anomalies.length > 0 && (
            <Section title={L('Things to watch', 'Điểm cần chú ý')}>
              <ul className="space-y-2" data-testid="coach-anomalies">
                {s.anomalies.map((a) => (
                  <li
                    key={a.code}
                    className="flex items-start gap-2 rounded-control border border-line bg-surface p-3 text-body"
                  >
                    <AlertTriangle
                      className={
                        a.severity === 'warning' ? 'size-4 shrink-0 text-warning' : 'size-4 shrink-0 text-info'
                      }
                    />
                    {tx(a)}
                  </li>
                ))}
              </ul>
            </Section>
          )}
          <div className="grid gap-4 lg:grid-cols-2" data-testid="coach-charts">
            <Card>
              <h3 className="mb-3 font-semibold">{L('When you study (hour of day)', 'Bạn học vào giờ nào')}</h3>
              <BarChart
                data={s.hourHistogram.map((v, h) => ({ key: `h${h}`, label: `${h}h`, value: v }))}
                title={L('Study minutes by hour', 'Số phút học theo giờ')}
                formatValue={(v) => min(v)}
                formatTick={(v) => fmt.number(v)}
                tooltipTitle={(b) => hourLabel(Number(b.key.slice(1)))}
                emptyText={L('No study yet', 'Chưa có buổi học')}
                highlightLast={false}
              />
              {s.preferredHours.length > 0 && (
                <p className="mt-2 text-body text-muted">
                  {L('Peak hours: ', 'Giờ học nhiều nhất: ')}
                  {s.preferredHours.map(hourLabel).join(', ')}
                </p>
              )}
            </Card>
            <Card>
              <h3 className="mb-3 font-semibold">{L('Weekdays', 'Các ngày trong tuần')}</h3>
              <BarChart
                data={s.weekdayMinutes.map((v, i) => ({
                  key: `wd${i}`,
                  label: tx(WEEKDAYS_MON_FIRST[i] ?? { en: '', vi: '' }),
                  value: v,
                }))}
                title={L('Study minutes by weekday', 'Số phút học theo thứ')}
                formatValue={(v) => min(v)}
                formatTick={(v) => fmt.number(v)}
                emptyText={L('No study yet', 'Chưa có buổi học')}
                highlightLast={false}
              />
            </Card>
            <Card className="lg:col-span-2">
              <h3 className="mb-3 font-semibold">
                {L('Skill mix vs. weakest skills', 'Kỹ năng luyện tập so với kỹ năng yếu')}
              </h3>
              <HBarChart
                data={s.skillMix.map((m) => ({
                  key: m.skill,
                  label: `${tx(SKILL_LABELS[m.skill])}${s.weakestSkills.includes(m.skill) ? ' ⚑' : ''}`,
                  value: m.minutes,
                  sub: L(`${Math.round(m.share * 100)}% of study time`, `${Math.round(m.share * 100)}% thời gian học`),
                }))}
                title={L('Minutes per skill', 'Số phút theo kỹ năng')}
                formatValue={(v) => min(v)}
                emptyText={L('No data yet', 'Chưa có dữ liệu')}
              />
              {s.weakestSkills.length > 0 && (
                <p className="mt-2 text-body text-muted">
                  ⚑ {L('Weakest: ', 'Yếu nhất: ')}
                  {s.weakestSkills.map((k) => tx(SKILL_LABELS[k])).join(', ')} –{' '}
                  {L(
                    `${Math.round(s.weakSkillShare * 100)}% of your time`,
                    `${Math.round(s.weakSkillShare * 100)}% thời gian của bạn`,
                  )}
                </p>
              )}
            </Card>
          </div>
        </>
      )}
    </>
  )
}

// Thẻ nhận định AI, có nút tạo báo cáo
function InsightCard({ data, offset, onChanged }: { data: CoachOverview; offset: number; onChanged: () => void }) {
  const L = useL()
  const navigate = useNavigate()
  const latestId = data.latestReport?.id ?? null
  const report = useApi('coach:report', latestId ? { id: latestId } : null, [latestId])
  const gen = useAction(() => api('coach:generateReport', { period: data.stats.period, offset, useAi: true }))
  const generate = async () => {
    const r = await gen.run()
    if (r) onChanged()
  }

  return (
    <Card className="mb-8" data-testid="coach-insight">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 font-semibold">
          <Sparkles className="size-4 text-accent" />
          {L('AI insight', 'Nhận định của AI')}
          {report.data && <SourceBadge source={report.data.source} />}
        </h3>
        <div className="flex gap-2">
          {report.data && (
            <Button size="sm" variant="ghost" onClick={() => navigate(`/coach/reports/${report.data?.id}`)}>
              {L('Full report', 'Xem báo cáo đầy đủ')}
            </Button>
          )}
          <Button
            size="sm"
            variant="primary"
            loading={gen.pending}
            onClick={() => void generate()}
            data-testid="coach-generate"
          >
            {data.aiAvailable
              ? report.data
                ? L('Re-analyse with AI', 'AI phân tích lại')
                : L('Analyse with AI', 'Phân tích bằng AI')
              : L('Analyse (offline)', 'Phân tích (theo quy tắc)')}
          </Button>
        </div>
      </div>
      {gen.error && <ErrorState error={gen.error} compact />}
      {!data.aiAvailable && (
        <p className="mb-3 text-caption text-muted">
          {L(
            'No AI key configured – advice is rule-based. Add a key in AI Settings for personalised analysis.',
            'Chưa có API key AI – lời khuyên đang theo quy tắc. Thêm key trong Cài đặt AI để được phân tích cá nhân hóa.',
          )}{' '}
          <Link className="text-accent underline" to="/settings/ai">
            {L('AI Settings', 'Cài đặt AI')}
          </Link>
        </p>
      )}
      {report.loading && latestId ? (
        <LoadingBlock rows={2} />
      ) : report.error ? (
        <ErrorState error={report.error} compact onRetry={() => void report.reload()} />
      ) : report.data ? (
        <div>
          <p className="font-display text-body-lg font-semibold">{report.data.advice.headline}</p>
          <p className="mt-1 mb-4 text-body text-muted">{report.data.advice.summary}</p>
          <RecommendationList items={report.data.advice.recommendations.slice(0, 3)} />
          {report.data.advice.bestStudyTimes.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-2">
              {report.data.advice.bestStudyTimes.map((t) => (
                <Badge key={t} tone="accent">
                  <Clock className="size-3" />
                  {t}
                </Badge>
              ))}
            </div>
          )}
        </div>
      ) : (
        <p className="text-body text-muted">
          {L(
            'No analysis for this period yet. Let the AI read your habits and suggest what to do next.',
            'Chưa có phân tích cho kỳ này. Hãy để AI đọc thói quen của bạn và gợi ý bước tiếp theo.',
          )}
        </p>
      )}
    </Card>
  )
}

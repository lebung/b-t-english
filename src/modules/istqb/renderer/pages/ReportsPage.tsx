// Báo cáo đánh giá đã lưu (không ghi đè: tạo lại là phiên bản mới) kèm dấu vết kiểm toán
import {
  BadgeCheck,
  Brain,
  ClipboardList,
  FileSearch,
  GitCompare,
  Lightbulb,
  ListOrdered,
  Repeat2,
  ShieldAlert,
  TrendingUp,
  TriangleAlert,
  type LucideIcon,
} from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import {
  Badge,
  Button,
  Card,
  cx,
  EmptyState,
  ErrorState,
  isNotFound,
  LoadingBlock,
  NotFoundState,
  PageHeader,
} from '@/components/ui'
import { useApi } from '@/lib/api'
import type { Readiness } from '../../shared/analysis'
import {
  LO_TREND_VI,
  SCORE_TREND_VI,
  VERDICT_VI,
  type AssessEvidence,
  type ComparisonEvidence,
  type ComparisonVerdict,
  type ScoreTrend,
} from '../../shared/report'
import type { AssessmentReport, ExplanationReport, ImprovementItem, ReportView } from '../../shared/views'
import {
  CONFIDENCE,
  dateVi,
  mmss,
  MODE_VI,
  PATTERN_VI,
  pct,
  QuestionBody,
  READINESS,
  STRENGTH_VI,
} from '../components/common'
import { BackLink, Callout, Panel, softTone, type Tone } from '../components/kit'
import { chapterLabel, kLabel } from '../labels'
import { useLoTitles } from '../loTitles'

const KIND_VI: Record<string, string> = {
  attempt: 'Đánh giá một bài',
  comparison: 'So sánh nhiều bài',
  gaps: 'Lỗ hổng kiến thức',
  readiness: 'Mức sẵn sàng thi',
  explanation: 'Giải thích câu hỏi',
}
const KIND_ICON: Record<string, LucideIcon> = {
  attempt: ClipboardList,
  comparison: GitCompare,
  gaps: ShieldAlert,
  readiness: TrendingUp,
  explanation: Lightbulb,
}
const KIND_TONE: Record<string, Tone> = {
  attempt: 'accent',
  comparison: 'info',
  gaps: 'danger',
  readiness: 'success',
  explanation: 'warning',
}
const SEV_TONE = { critical: 'danger', high: 'warning', medium: 'info' } as const
const SEV_BORDER = { critical: 'border-l-danger', high: 'border-l-warning', medium: 'border-l-info' } as const
const SEV_VI = { critical: 'Nghiêm trọng', high: 'Cao', medium: 'Trung bình' } as const
const TREND_TONE: Record<ScoreTrend, 'success' | 'info' | 'danger' | 'neutral'> = {
  improving: 'success',
  flat: 'info',
  declining: 'danger',
  insufficient: 'neutral',
}
const VERDICT_TONE: Record<ComparisonVerdict, 'success' | 'warning' | 'info' | 'danger'> = {
  improved: 'success',
  improved_unverified: 'warning',
  unchanged: 'info',
  regressed: 'danger',
}

// Báo cáo cũ ghi "not_ready": chỉ đổi nhãn hiển thị, không sửa bản lưu
const READINESS_CODE = /\b(not_ready|borderline|approaching|likely_ready)\b/g
const readinessText = (s: string) =>
  s.replace(/^\s*Mức sẵn sàng:\s*/i, '').replace(READINESS_CODE, (m) => READINESS[m as Readiness].vi)

// Danh sách gạch đầu dòng, hoặc dòng thay thế khi rỗng
function Lines({ items, empty }: { items: string[]; empty: string }) {
  return items.length ? (
    <ul className="list-disc space-y-1 pl-5">
      {items.map((x) => (
        <li key={x}>{x}</li>
      ))}
    </ul>
  ) : (
    <p className="text-muted">{empty}</p>
  )
}

// Một trường có nhãn
function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <div className="text-caption font-semibold text-muted">{label}</div>
      <div>{children}</div>
    </div>
  )
}

// Phần đánh giá tổng quan
function Overall({ d }: { d: AssessmentReport }) {
  const o = d.overall
  return (
    <Panel title="Đánh giá tổng quan" icon={Brain} testId="istqb-report-overall">
      <div className="space-y-4">
        <div className="flex flex-wrap gap-2">
          <Badge>{CONFIDENCE[d.confidence]}</Badge>
          {o?.readiness && <Badge tone={READINESS[o.readiness].tone}>Sẵn sàng: {READINESS[o.readiness].vi}</Badge>}
          {o && <Badge tone={TREND_TONE[o.scoreTrend]}>Xu hướng điểm: {SCORE_TREND_VI[o.scoreTrend]}</Badge>}
        </div>
        <p className="text-body-read whitespace-pre-line">{d.summaryVi}</p>
        {o && (
          <div className="grid gap-3 text-body md:grid-cols-2">
            <div className="rounded-card bg-surface-2 p-3">
              <Field label="Xu hướng điểm (đề chuẩn 40 câu)">{o.scoreTrendVi}</Field>
            </div>
            <div className="rounded-card bg-surface-2 p-3">
              <Field label="Ước lượng mức hiểu hiện tại">{o.masteryVi}</Field>
            </div>
          </div>
        )}
        <Callout tone={o?.readiness ? READINESS[o.readiness].tone : 'neutral'} icon={TrendingUp} title="Mức sẵn sàng">
          {readinessText(d.readinessVi)}
        </Callout>
      </div>
    </Panel>
  )
}

// Phần điểm yếu theo LO
function Weaknesses({ d }: { d: AssessmentReport }) {
  const titles = useLoTitles()
  if (!d.weaknesses.length) return null
  return (
    <Panel
      title="Điểm yếu – lỗ hổng kiến thức có bằng chứng"
      icon={ShieldAlert}
      tone="danger"
      subtitle={`${d.weaknesses.length} mục tiêu học (LO), nặng nhất trước`}
    >
      <div className="space-y-2" data-testid="istqb-report-weaknesses">
        {d.weaknesses.map((w) => (
          <div
            key={w.lo}
            className={cx(
              'space-y-1.5 rounded-card border border-l-4 border-line p-3 text-body',
              SEV_BORDER[w.severity],
            )}
          >
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={SEV_TONE[w.severity]}>{w.lo}</Badge>
              {titles.get(w.lo) && <span className="font-semibold">{titles.get(w.lo)}</span>}
              <span className="text-caption text-muted">Mức độ: {SEV_VI[w.severity]}</span>
              {w.chapter !== undefined && (
                <span className="text-caption text-muted">
                  {chapterLabel(w.chapter)}
                  {w.section ? ` · Mục ${w.section}` : ''}
                </span>
              )}
              {w.mistakes !== undefined && <Badge tone="danger">Sai {w.mistakes} câu</Badge>}
              {w.misconception && <Badge tone="warning">Hiểu nhầm lặp lại: {PATTERN_VI[w.misconception]}</Badge>}
            </div>
            <p>{w.evidenceVi}</p>
            {w.correctionVi && (
              <p className="text-muted">
                <b className="text-text">Cách sửa:</b> {w.correctionVi}
              </p>
            )}
          </div>
        ))}
      </div>
    </Panel>
  )
}

// Một cột thay đổi LO (tiến bộ, giữ nguyên hoặc lùi)
function ChangeColumn({
  title,
  items,
  tone,
  improved,
}: {
  title: string
  items: ImprovementItem[]
  tone: 'success' | 'info' | 'danger'
  improved?: boolean
}) {
  return (
    <Card className="space-y-2 text-body">
      <div className="flex items-center gap-2 font-semibold">
        <Badge tone={tone}>{items.length}</Badge> {title}
      </div>
      {items.length === 0 && <p className="text-muted">Không có.</p>}
      {items.map((i) => (
        <div key={i.lo} className="space-y-0.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-medium">{i.lo}</span>
            {improved &&
              (i.validated ? (
                <Badge tone="success">đã kiểm chứng bằng câu mới</Badge>
              ) : (
                <Badge tone="warning">chưa kiểm chứng bằng câu mới</Badge>
              ))}
          </div>
          <div className="text-muted">{i.noteVi}</div>
        </div>
      ))}
    </Card>
  )
}

// Phần phân tích tiến bộ
function Improvement({ d }: { d: AssessmentReport }) {
  const m = d.improvement
  if (!m) return null
  return (
    <Panel title="Xu hướng tiến bộ" icon={TrendingUp} tone="info">
      <div className="space-y-3" data-testid="istqb-report-improvement">
        <p className="text-body">{m.summaryVi}</p>
        {m.improved.length + m.unchanged.length + m.regressed.length > 0 && (
          <div className="grid gap-3 md:grid-cols-3">
            <ChangeColumn title={LO_TREND_VI.improved} items={m.improved} tone="success" improved />
            <ChangeColumn title={LO_TREND_VI.unchanged} items={m.unchanged} tone="info" />
            <ChangeColumn title={LO_TREND_VI.regressed} items={m.regressed} tone="danger" />
          </div>
        )}
      </div>
    </Panel>
  )
}

const delta = (n: number | null) =>
  n === null ? (
    <span className="text-faint">–</span>
  ) : (
    <span className={n === 0 ? 'text-muted' : n > 0 ? 'text-success' : 'text-danger'}>
      {n > 0 ? '+' : ''}
      {n} điểm %
    </span>
  )

// Số liệu đã tính đứng sau báo cáo so sánh (lưu cùng làm bằng chứng)
function ComparisonNumbers({ ce }: { ce: ComparisonEvidence }) {
  return (
    <div className="grid gap-3 lg:grid-cols-2">
      <Card className="overflow-x-auto">
        <div className="mb-2 text-body font-semibold">Chương và cấp K (bài đầu → bài cuối)</div>
        <table className="w-full text-body">
          <thead className="text-left text-caption text-muted">
            <tr>
              <th className="py-1">Phần</th>
              <th>Bài đầu</th>
              <th>Bài cuối</th>
              <th>Chênh lệch</th>
            </tr>
          </thead>
          <tbody>
            {[
              ...ce.chapters.map((r) => ({ label: chapterLabel(r.key, 'short'), r })),
              ...ce.kLevels.map((r) => ({ label: `Câu ${kLabel(r.key)}`, r })),
            ].map(({ label, r }) => (
              <tr key={label} className="border-t border-line">
                <td className="py-1">{label}</td>
                <td>{pct(r.before)}</td>
                <td>{pct(r.after)}</td>
                <td>{delta(r.delta)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
      <Card className="overflow-x-auto">
        <div className="mb-2 text-body font-semibold">Hành vi làm bài</div>
        <table className="w-full text-body">
          <thead className="text-left text-caption text-muted">
            <tr>
              <th className="py-1">Bài</th>
              <th>Điểm</th>
              <th>Thời gian</th>
              <th>TB/câu</th>
              <th title="Đổi đáp án: tổng (đúng→sai / sai→đúng)">Đổi đáp án</th>
              <th title="Độ chính xác ở 15% thời gian cuối so với trước đó">15% thời gian cuối</th>
              <th title="Độ chính xác trên câu đã gặp so với câu mới">Câu đã gặp / mới</th>
            </tr>
          </thead>
          <tbody>
            {ce.attempts.map((a) => (
              <tr key={a.id} className="border-t border-line">
                <td className="py-1">
                  {MODE_VI[a.mode] ?? a.mode} · {dateVi(a.date)}
                </td>
                <td>{a.pct}%</td>
                <td>{mmss(a.durationSec)}</td>
                <td>{a.avgTimeSec}s</td>
                <td>
                  {a.changed} ({a.changedCorrectToWrong}/{a.changedWrongToCorrect})
                </td>
                <td>{a.lateAnswered ? `${pct(a.lateCorrectPct)} vs ${pct(a.earlyCorrectPct)}` : '–'}</td>
                <td>
                  {a.repeated ? `${pct(a.repeatPct)} / ${pct(a.newPct)}` : `– / ${pct(a.newPct)}`}
                  {a.possibleMemorisation && (
                    <Badge tone="warning" className="ml-1">
                      nhớ câu?
                    </Badge>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </div>
  )
}

// Phần so sánh các bài
function Comparison({ d, ce }: { d: AssessmentReport; ce: ComparisonEvidence | null }) {
  const titles = useLoTitles()
  const c = d.comparison
  if (!c) return null
  const loList = (items: { lo: string; evidenceVi: string; validated?: boolean }[], empty: string) =>
    items.length ? (
      <div className="space-y-1">
        {items.map((x) => (
          <div key={x.lo}>
            <span className="font-medium">{x.lo}</span>
            {titles.get(x.lo) && <span className="ml-2">{titles.get(x.lo)}</span>}
            {x.validated !== undefined && (
              <Badge tone={x.validated ? 'success' : 'warning'} className="ml-2">
                {x.validated ? 'trên câu mới' : 'trên câu đã gặp'}
              </Badge>
            )}
            <div className="text-muted">{x.evidenceVi}</div>
          </div>
        ))}
      </div>
    ) : (
      <p className="text-muted">{empty}</p>
    )
  return (
    <Panel title="Phân tích so sánh" icon={GitCompare} tone="info">
      <div className="space-y-3" data-testid="istqb-report-comparison">
        <Card className="space-y-2 text-body">
          <div className="flex flex-wrap gap-2">
            <Badge tone={VERDICT_TONE[c.verdict]}>{VERDICT_VI[c.verdict]}</Badge>
            {ce && !ce.comparable && <Badge tone="warning">Không so sánh trực tiếp được</Badge>}
          </div>
          <p>{c.summaryVi}</p>
        </Card>
        {ce && <ComparisonNumbers ce={ce} />}
        <div className="grid gap-3 text-body md:grid-cols-3">
          <Card className="space-y-2">
            <div className="font-semibold text-success">Tiến bộ thật</div>
            <Lines items={c.realImprovementVi} empty="Không có phần nào tăng rõ rệt." />
          </Card>
          <Card className="space-y-2">
            <div className="font-semibold">Chưa tiến bộ</div>
            <Lines items={c.noImprovementVi} empty="Không có." />
          </Card>
          <Card className="space-y-2">
            <div className="font-semibold text-danger">Giảm sút</div>
            <Lines items={c.regressionVi} empty="Không có phần nào giảm rõ rệt." />
          </Card>
          <Card className="space-y-2">
            <div className="font-semibold">Lỗi lặp lại</div>
            {loList(c.repeatedMistakes, 'Không có LO nào sai ở cả hai bài.')}
          </Card>
          <Card className="space-y-2">
            <div className="font-semibold">Kiến thức mới đạt được</div>
            {loList(c.newKnowledge, 'Không có LO nào trước sai nay đúng.')}
          </Card>
          <Card className="space-y-2">
            <div className="font-semibold">Điểm yếu chưa giải quyết</div>
            {loList(c.unresolved, 'Không có.')}
          </Card>
        </div>
        <div className="grid gap-3 text-body md:grid-cols-2">
          <Card>
            <Field label="Dấu hiệu nhớ câu">{c.memorisationVi}</Field>
          </Card>
          <Card>
            <Field label="Ảnh hưởng của áp lực thời gian">{c.timePressureVi}</Field>
          </Card>
        </div>
      </div>
    </Panel>
  )
}

// Phần kế hoạch học
function StudyPlan({ d }: { d: AssessmentReport }) {
  return (
    <Panel title="Kế hoạch học tiếp theo" icon={ListOrdered} subtitle="Theo thứ tự ưu tiên">
      <ol
        className="relative space-y-4 before:absolute before:top-3 before:bottom-3 before:left-3 before:w-px before:bg-line"
        data-testid="istqb-report-plan"
      >
        {d.recommendations.map((r, i) => (
          <li key={i} className="relative">
            <div className="space-y-2 text-body">
              <div className="flex items-start gap-3">
                <span className="relative flex size-6 shrink-0 items-center justify-center rounded-full bg-accent text-caption font-bold text-accent-ink">
                  {i + 1}
                </span>
                <div className="space-y-2">
                  <div>
                    <b>{r.actionVi}</b> {r.los.length > 0 && <span className="text-muted">({r.los.join(', ')})</span>}
                  </div>
                  <div className="grid gap-2 md:grid-cols-2">
                    <Field label="Vì sao cần">{r.whyVi}</Field>
                    {r.sectionRef !== undefined && (
                      <Field label="Đọc syllabus">
                        {r.sectionRef ? `Mục ${r.sectionRef}` : 'Không gắn với một mục'}
                      </Field>
                    )}
                    {r.practiceVi && <Field label="Luyện tập">{r.practiceVi}</Field>}
                    {r.verifyVi && <Field label="Cách kiểm chứng đã hiểu">{r.verifyVi}</Field>}
                    {r.reassessVi && <Field label="Khi nào đánh giá lại">{r.reassessVi}</Field>}
                  </div>
                </div>
              </div>
            </div>
          </li>
        ))}
      </ol>
    </Panel>
  )
}

// Báo cáo đánh giá đầy đủ
function Assessment({ d, evidence }: { d: AssessmentReport; evidence: Partial<AssessEvidence> | null }) {
  return (
    <div className="space-y-4">
      <Overall d={d} />
      <Comparison d={d} ce={evidence?.comparison ?? null} />
      <Weaknesses d={d} />
      <Improvement d={d} />
      <Panel title="Điểm mạnh đã được kiểm chứng" icon={BadgeCheck} tone="success">
        <div className="space-y-2 text-body">
          {d.strengths.length === 0 ? (
            <p className="text-muted">
              Chưa có LO nào đủ bằng chứng (nhiều phiên, câu mới, không sai lặp lại) để xác nhận là điểm mạnh.
            </p>
          ) : (
            d.strengths.map((s) => (
              <div key={s.lo} className="flex gap-2">
                <Badge tone="success">{s.lo}</Badge>
                <span>{s.evidenceVi}</span>
              </div>
            ))
          )}
        </div>
      </Panel>
      {d.patterns.length > 0 && (
        <Panel title="Lỗi thường lặp lại" icon={Repeat2} tone="warning">
          <div className="space-y-2 text-body">
            {d.patterns.map((p) => (
              <div key={p.kind} className="flex flex-wrap gap-2">
                <span className="font-semibold">{PATTERN_VI[p.kind] ?? p.kind}</span>
                <Badge>{STRENGTH_VI[p.strength]}</Badge>
                <span className="text-muted">{p.evidenceVi}</span>
              </div>
            ))}
          </div>
        </Panel>
      )}
      <StudyPlan d={d} />
      {d.limitationsVi.length > 0 && (
        <Callout tone="warning" icon={TriangleAlert} title="Giới hạn của đánh giá này">
          <ul className="list-disc space-y-1 pl-5">
            {d.limitationsVi.map((l) => (
              <li key={l}>{l}</li>
            ))}
          </ul>
        </Callout>
      )}
    </div>
  )
}

// Câu hỏi mới của phần giải thích để kiểm tra mức hiểu: trả lời trước rồi mới xem đáp án
function VerificationQuestion({ check }: { check: ExplanationReport['check'] }) {
  const [picked, setPicked] = useState<string[]>([])
  const [shown, setShown] = useState(false)
  return (
    <Card className="space-y-3" data-testid="istqb-report-check">
      <div className="text-body font-semibold">Câu hỏi mới để kiểm chứng đã hiểu</div>
      <QuestionBody
        stem={check.stem}
        options={check.options}
        select={check.answer.length || 1}
        selected={picked}
        onToggle={shown ? undefined : (k) => setPicked([k])}
        correct={shown ? check.answer : undefined}
        disabled={shown}
      />
      {shown ? (
        <p className="text-body">
          <b>
            {picked.length && picked.every((k) => check.answer.includes(k)) ? 'Đúng.' : 'Chưa đúng.'} Đáp án:{' '}
            {check.answer.join(', ').toUpperCase()}.
          </b>{' '}
          {check.explanationVi}
        </p>
      ) : (
        <Button size="sm" onClick={() => setShown(true)} data-testid="istqb-report-check-show">
          {picked.length ? 'Kiểm tra đáp án' : 'Xem đáp án'}
        </Button>
      )}
    </Card>
  )
}

// Báo cáo giải thích một câu kèm câu kiểm tra
function Explanation({ d }: { d: ExplanationReport }) {
  return (
    <div className="space-y-4">
      <Card className="space-y-2 text-body">
        <p>
          <b>Khái niệm:</b> {d.conceptVi}
        </p>
        <p>
          <b>Vì sao đúng:</b> {d.whyCorrectVi}
        </p>
        <ul className="space-y-1">
          {Object.entries(d.optionsVi).map(([k, v]) => (
            <li key={k}>
              <b className="uppercase">{k}.</b> {v}
            </li>
          ))}
        </ul>
        <p>
          <b>Hiểu nhầm:</b> {d.misconceptionVi}
        </p>
        <p className="text-muted">
          Syllabus {d.syllabusRef} · {d.exampleVi}
        </p>
      </Card>
      {d.check && <VerificationQuestion check={d.check} />}
    </div>
  )
}

// Dấu vết kiểm toán của báo cáo
function Audit({ r }: { r: ReportView }) {
  return (
    <Card className="space-y-1 text-caption text-muted" data-testid="istqb-report-audit">
      <div className="font-semibold text-text">Thông tin kiểm toán</div>
      <div>
        Báo cáo #{r.id} · phiên bản {r.version} của "{KIND_VI[r.kind]}" · tạo lúc {dateVi(r.createdAt)}
      </div>
      <div>
        Syllabus {r.syllabusVersion} · chấm điểm {r.scoringVersion} · tiêu chí {r.criteriaVersion}
      </div>
      <div>
        AI: {r.provider === 'rules' ? 'không dùng AI (diễn giải theo quy tắc)' : `${r.provider} / ${r.model}`} · prompt{' '}
        {r.promptId} v{r.promptVersion}
      </div>
      <div>
        Dựa trên {r.attemptIds.length} bài và {r.questionIds.length} câu hỏi (phiên bản cụ thể).
      </div>
    </Card>
  )
}

// Biểu tượng theo loại báo cáo
function KindIcon({ kind, className }: { kind: string; className?: string }) {
  const Icon = KIND_ICON[kind] ?? FileSearch
  return <Icon className={className} />
}

// Chi tiết một báo cáo
function ReportDetail({ id }: { id: number }) {
  const { data, error, reload } = useApi('istqb:reportGet', { id }, [id])
  if (error)
    return isNotFound(error) ? (
      <NotFoundState to="/istqb/reports" title="Không tìm thấy báo cáo" />
    ) : (
      <ErrorState error={error} onRetry={reload} />
    )
  if (!data) return <LoadingBlock />
  return (
    <div className="space-y-5" data-testid="istqb-report-detail">
      <PageHeader
        icon={<KindIcon kind={data.kind} />}
        title={KIND_VI[data.kind]}
        subtitle={`Báo cáo #${data.id} · phiên bản ${data.version} · ${dateVi(data.createdAt)} · ${data.provider === 'rules' ? 'diễn giải theo quy tắc' : `AI ${data.model}`}`}
      />
      {data.kind === 'explanation' ? (
        <Explanation d={data.data as ExplanationReport} />
      ) : (
        <Assessment
          d={data.data as AssessmentReport}
          evidence={(data.evidence ?? null) as Partial<AssessEvidence> | null}
        />
      )}
      <Audit r={data} />
    </div>
  )
}

// Trang danh sách báo cáo
export default function IstqbReportsPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { data, error } = useApi('istqb:reports', {}, [])
  return (
    <div data-testid="page-istqb-reports">
      {id && <BackLink to="/istqb/reports" label="Các báo cáo" className="mb-2" />}
      {id ? (
        <ReportDetail id={Number(id)} />
      ) : (
        <>
          <PageHeader
            icon={<FileSearch />}
            title="Báo cáo đánh giá"
            subtitle="Phân tích năng lực có bằng chứng từ kết quả thật. Mỗi lần tạo lại là một phiên bản mới; phiên bản cũ được giữ nguyên."
            actions={
              data?.length ? (
                <Button size="sm" onClick={() => navigate('/istqb/dashboard')}>
                  Tạo báo cáo ở trang Phân tích
                </Button>
              ) : undefined
            }
          />
          {error && <ErrorState error={error} />}
          {data && data.length === 0 && (
            <EmptyState
              icon={<FileSearch />}
              title="Chưa có báo cáo"
              body="Tạo báo cáo từ trang kết quả bài thi, trang Lịch sử (so sánh) hoặc trang Phân tích."
              action={
                <Button variant="primary" onClick={() => navigate('/istqb/dashboard')}>
                  Mở trang Phân tích
                </Button>
              }
            />
          )}
          <div className="space-y-2">
            {data?.map((r) => (
              <Card key={r.id} onClick={() => navigate(`/istqb/reports/${r.id}`)} className="flex gap-4" padding="sm">
                <span
                  className={cx(
                    'flex size-10 shrink-0 items-center justify-center rounded-control',
                    softTone(KIND_TONE[r.kind] ?? 'accent'),
                  )}
                >
                  <KindIcon kind={r.kind} className="size-5" />
                </span>
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-body">
                    <span className="font-semibold">{KIND_VI[r.kind]}</span>
                    <Badge>v{r.version}</Badge>
                    <span className="ml-auto text-caption text-muted">
                      {dateVi(r.createdAt)} · {r.provider === 'rules' ? 'theo quy tắc' : r.model}
                    </span>
                  </div>
                  <p className="line-clamp-2 text-body text-muted">{r.summary}</p>
                </div>
              </Card>
            ))}
          </div>
        </>
      )}
    </div>
  )
}

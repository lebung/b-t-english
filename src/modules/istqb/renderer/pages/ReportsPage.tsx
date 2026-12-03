// Saved assessment reports (never overwritten: a regenerated report is a new version) and one report with its full
// audit trail – attempts and questions used, syllabus/scoring/criteria versions, AI provider, model and prompt.
// Reports from prompt v2 on have the full learning-gap structure (overall assessment, critical gaps, improvement
// analysis, study plan) and, for comparisons, the comparison analysis; older reports render with what they have.
import { ArrowLeft } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { Badge, Button, Card, EmptyState, ErrorState, LoadingBlock, PageHeader, Section } from '@/components/ui'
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

const KIND_VI: Record<string, string> = {
  attempt: 'Đánh giá một bài',
  comparison: 'So sánh nhiều bài',
  gaps: 'Lỗ hổng kiến thức',
  readiness: 'Mức sẵn sàng thi',
  explanation: 'Giải thích câu hỏi',
}
const SEV_TONE = { critical: 'danger', high: 'warning', medium: 'info' } as const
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

/**
 * Reports written before v2 by the rule-based wording say "Mức sẵn sàng: not_ready." – the page already shows that
 * label, and the code is not Vietnamese. Display only: the stored report stays as it was.
 */
const READINESS_CODE = /\b(not_ready|borderline|approaching|likely_ready)\b/g
const readinessText = (s: string) =>
  s.replace(/^\s*Mức sẵn sàng:\s*/i, '').replace(READINESS_CODE, (m) => READINESS[m as Readiness].vi)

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

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <div className="text-xs font-semibold text-muted">{label}</div>
      <div>{children}</div>
    </div>
  )
}

function Overall({ d }: { d: AssessmentReport }) {
  const o = d.overall
  return (
    <Card className="space-y-3" data-testid="istqb-report-overall">
      <div className="flex flex-wrap gap-2">
        <Badge>{CONFIDENCE[d.confidence]}</Badge>
        {o?.readiness && <Badge tone={READINESS[o.readiness].tone}>{READINESS[o.readiness].vi}</Badge>}
        {o && <Badge tone={TREND_TONE[o.scoreTrend]}>Xu hướng điểm: {SCORE_TREND_VI[o.scoreTrend]}</Badge>}
      </div>
      <p className="whitespace-pre-line">{d.summaryVi}</p>
      {o && (
        <div className="grid gap-3 text-sm md:grid-cols-2">
          <Field label="Xu hướng điểm (đề chuẩn 40 câu)">{o.scoreTrendVi}</Field>
          <Field label="Ước lượng mức hiểu hiện tại">{o.masteryVi}</Field>
        </div>
      )}
      <p className="text-sm">
        <b>Mức sẵn sàng:</b> {readinessText(d.readinessVi)}
      </p>
    </Card>
  )
}

function Weaknesses({ d }: { d: AssessmentReport }) {
  if (!d.weaknesses.length) return null
  return (
    <Section title="Lỗ hổng kiến thức nghiêm trọng (có bằng chứng)">
      <div className="space-y-2" data-testid="istqb-report-weaknesses">
        {d.weaknesses.map((w) => (
          <Card key={w.lo} className="space-y-1.5 py-3 text-sm">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={SEV_TONE[w.severity]}>{w.lo}</Badge>
              <span className="text-xs text-muted">Mức độ: {SEV_VI[w.severity]}</span>
              {w.chapter !== undefined && (
                <span className="text-xs text-muted">
                  Chương {w.chapter}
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
          </Card>
        ))}
      </div>
    </Section>
  )
}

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
    <Card className="space-y-2 text-sm">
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

function Improvement({ d }: { d: AssessmentReport }) {
  const m = d.improvement
  if (!m) return null
  return (
    <Section title="Phân tích tiến bộ">
      <div className="space-y-3" data-testid="istqb-report-improvement">
        <Card className="text-sm">{m.summaryVi}</Card>
        {m.improved.length + m.unchanged.length + m.regressed.length > 0 && (
          <div className="grid gap-3 md:grid-cols-3">
            <ChangeColumn title={LO_TREND_VI.improved} items={m.improved} tone="success" improved />
            <ChangeColumn title={LO_TREND_VI.unchanged} items={m.unchanged} tone="info" />
            <ChangeColumn title={LO_TREND_VI.regressed} items={m.regressed} tone="danger" />
          </div>
        )}
      </div>
    </Section>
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

/** The computed numbers behind a comparison report (stored with it as evidence). */
function ComparisonNumbers({ ce }: { ce: ComparisonEvidence }) {
  return (
    <div className="grid gap-3 lg:grid-cols-2">
      <Card className="overflow-x-auto">
        <div className="mb-2 text-sm font-semibold">Chương và cấp K (bài đầu → bài cuối)</div>
        <table className="w-full text-sm">
          <thead className="text-left text-xs text-muted">
            <tr>
              <th className="py-1">Phần</th>
              <th>Bài đầu</th>
              <th>Bài cuối</th>
              <th>Chênh lệch</th>
            </tr>
          </thead>
          <tbody>
            {[
              ...ce.chapters.map((r) => ({ label: `Chương ${r.key}`, r })),
              ...ce.kLevels.map((r) => ({ label: `Câu ${r.key}`, r })),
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
        <div className="mb-2 text-sm font-semibold">Hành vi làm bài</div>
        <table className="w-full text-sm">
          <thead className="text-left text-xs text-muted">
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

function Comparison({ d, ce }: { d: AssessmentReport; ce: ComparisonEvidence | null }) {
  const c = d.comparison
  if (!c) return null
  const loList = (items: { lo: string; evidenceVi: string; validated?: boolean }[], empty: string) =>
    items.length ? (
      <div className="space-y-1">
        {items.map((x) => (
          <div key={x.lo}>
            <span className="font-medium">{x.lo}</span>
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
    <Section title="Phân tích so sánh">
      <div className="space-y-3" data-testid="istqb-report-comparison">
        <Card className="space-y-2 text-sm">
          <div className="flex flex-wrap gap-2">
            <Badge tone={VERDICT_TONE[c.verdict]}>{VERDICT_VI[c.verdict]}</Badge>
            {ce && !ce.comparable && <Badge tone="warning">Không so sánh trực tiếp được</Badge>}
          </div>
          <p>{c.summaryVi}</p>
        </Card>
        {ce && <ComparisonNumbers ce={ce} />}
        <div className="grid gap-3 text-sm md:grid-cols-3">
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
        <div className="grid gap-3 text-sm md:grid-cols-2">
          <Card>
            <Field label="Dấu hiệu nhớ câu">{c.memorisationVi}</Field>
          </Card>
          <Card>
            <Field label="Ảnh hưởng của áp lực thời gian">{c.timePressureVi}</Field>
          </Card>
        </div>
      </div>
    </Section>
  )
}

function StudyPlan({ d }: { d: AssessmentReport }) {
  return (
    <Section title="Kế hoạch học (theo thứ tự ưu tiên)">
      <ol className="space-y-2" data-testid="istqb-report-plan">
        {d.recommendations.map((r, i) => (
          <li key={i}>
            <Card className="space-y-2 py-3 text-sm">
              <div className="flex items-start gap-3">
                <span className="flex size-6 shrink-0 items-center justify-center rounded-md bg-accent/15 text-xs font-bold text-accent">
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
            </Card>
          </li>
        ))}
      </ol>
    </Section>
  )
}

function Assessment({ d, evidence }: { d: AssessmentReport; evidence: Partial<AssessEvidence> | null }) {
  return (
    <div className="space-y-4">
      <Overall d={d} />
      <Comparison d={d} ce={evidence?.comparison ?? null} />
      <Weaknesses d={d} />
      <Improvement d={d} />
      <Section title="Điểm mạnh đã được kiểm chứng">
        <Card className="space-y-2 text-sm">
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
        </Card>
      </Section>
      {d.patterns.length > 0 && (
        <Section title="Kiểu lỗi">
          <Card className="space-y-2 text-sm">
            {d.patterns.map((p) => (
              <div key={p.kind} className="flex flex-wrap gap-2">
                <span className="font-semibold">{PATTERN_VI[p.kind] ?? p.kind}</span>
                <Badge>{STRENGTH_VI[p.strength]}</Badge>
                <span className="text-muted">{p.evidenceVi}</span>
              </div>
            ))}
          </Card>
        </Section>
      )}
      <StudyPlan d={d} />
      {d.limitationsVi.length > 0 && (
        <Section title="Giới hạn của đánh giá này">
          <Card>
            <ul className="list-disc space-y-1 pl-5 text-sm text-warning">
              {d.limitationsVi.map((l) => (
                <li key={l}>{l}</li>
              ))}
            </ul>
          </Card>
        </Section>
      )}
    </div>
  )
}

/** The new question the explanation offers to verify understanding: answer it first, then see the key. */
function VerificationQuestion({ check }: { check: ExplanationReport['check'] }) {
  const [picked, setPicked] = useState<string[]>([])
  const [shown, setShown] = useState(false)
  return (
    <Card className="space-y-3" data-testid="istqb-report-check">
      <div className="text-sm font-semibold">Câu hỏi mới để kiểm chứng đã hiểu</div>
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
        <p className="text-sm">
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

function Explanation({ d }: { d: ExplanationReport }) {
  return (
    <div className="space-y-4">
      <Card className="space-y-2 text-sm">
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

function Audit({ r }: { r: ReportView }) {
  return (
    <Card className="space-y-1 text-xs text-muted" data-testid="istqb-report-audit">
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

function ReportDetail({ id }: { id: number }) {
  const { data, error } = useApi('istqb:reportGet', { id }, [id])
  if (error) return <ErrorState error={error} />
  if (!data) return <LoadingBlock />
  return (
    <div className="space-y-4" data-testid="istqb-report-detail">
      <h1 className="font-display text-2xl font-semibold">{KIND_VI[data.kind]}</h1>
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

export default function IstqbReportsPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { data, error } = useApi('istqb:reports', {}, [])
  return (
    <div className="mx-auto max-w-5xl" data-testid="page-istqb-reports">
      <Button
        variant="ghost"
        size="sm"
        icon={<ArrowLeft className="size-4" />}
        onClick={() => navigate(id ? '/istqb/reports' : '/istqb/dashboard')}
      >
        {id ? 'Các báo cáo' : 'Phân tích'}
      </Button>
      {id ? (
        <ReportDetail id={Number(id)} />
      ) : (
        <>
          <PageHeader
            title="Báo cáo đã lưu"
            subtitle="Mỗi lần tạo lại là một phiên bản mới; phiên bản cũ được giữ nguyên."
          />
          {error && <ErrorState error={error} />}
          {data && data.length === 0 && (
            <EmptyState title="Chưa có báo cáo" body="Tạo báo cáo từ trang kết quả bài thi hoặc trang Phân tích." />
          )}
          <div className="space-y-2">
            {data?.map((r) => (
              <Card key={r.id} onClick={() => navigate(`/istqb/reports/${r.id}`)} className="space-y-1 py-3">
                <div className="flex flex-wrap items-center gap-2 text-sm">
                  <Badge>{KIND_VI[r.kind]}</Badge>
                  <span className="text-muted">v{r.version}</span>
                  <span className="ml-auto text-xs text-muted">
                    {dateVi(r.createdAt)} · {r.provider === 'rules' ? 'theo quy tắc' : r.model}
                  </span>
                </div>
                <p className="line-clamp-2 text-sm text-muted">{r.summary}</p>
              </Card>
            ))}
          </div>
        </>
      )}
    </div>
  )
}

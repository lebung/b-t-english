// Báo cáo đánh giá ISTQB trên điện thoại (desktop ReportsPage): danh sách báo cáo đã lưu (mọi máy), chi tiết đủ các phần
// kèm dấu vết kiểm toán, và tạo báo cáo mới (AI máy chủ; AI lỗi thì diễn giải theo quy tắc như desktop)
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
import { useMemo, useState, type ReactNode } from 'react'
import { Route, Routes, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { READINESS_VI, type Readiness } from '@modules/istqb/shared/analysis'
import {
  LO_TREND_VI,
  SCORE_TREND_VI,
  VERDICT_VI,
  type AssessEvidence,
  type ComparisonEvidence,
  type ComparisonVerdict,
  type ScoreTrend,
} from '@modules/istqb/shared/report'
import type { AssessmentReport, ExplanationReport, ImprovementItem, ReportKind } from '@modules/istqb/shared/views'
import { chapterLabel, ISTQB_TERMS, kLabel, READINESS_SCALE, sectionLabel } from '@shared/istqbLabels'
import { usePageTitle } from '../../components/Page'
import {
  ActionBar,
  Button,
  Card,
  Chip,
  cx,
  Empty,
  NeedsNetworkNotice,
  NotFoundState,
  Notice,
  Segmented,
} from '../../components/ui'
import { aiErrorText } from '../../lib/ai'
import { terminologyAccuracy, termStats } from '../../lib/glossary'
import { MODE_VI } from '../../lib/istqb'
import type { AssessKind } from '../../lib/istqb-analysis/evidence'
import {
  Callout,
  dateVi,
  mmss,
  Panel,
  PATTERN_VI,
  pct,
  softTone,
  STRENGTH_VI,
  type Tone,
} from '../../lib/istqb-analysis/kit'
import {
  checkAnswerRow,
  generateReport,
  KIND_VI,
  ReportError,
  reportHref,
  reportsFromCache,
  selectForReport,
  type StoredReport,
} from '../../lib/istqb-analysis/reports'
import { client, useApp } from '../../store'
import { IstqbProgressTabs, loName, OptionButton, useIstqb } from './parts'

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
type ChipTone = 'neutral' | 'accent' | 'success' | 'warning' | 'danger'
const SEV_TONE = { critical: 'danger', high: 'warning', medium: 'accent' } as const
const SEV_BORDER = { critical: 'border-l-danger', high: 'border-l-warning', medium: 'border-l-info' } as const
const SEV_VI = { critical: 'Nghiêm trọng', high: 'Cao', medium: 'Trung bình' } as const
const TREND_TONE: Record<ScoreTrend, ChipTone> = {
  improving: 'success',
  flat: 'accent',
  declining: 'danger',
  insufficient: 'neutral',
}
const VERDICT_TONE: Record<ComparisonVerdict, ChipTone> = {
  improved: 'success',
  improved_unverified: 'warning',
  unchanged: 'accent',
  regressed: 'danger',
}
const READY_TONE: Record<Readiness, Tone> = {
  not_ready: 'danger',
  borderline: 'warning',
  approaching: 'info',
  likely_ready: 'success',
}
const READY_CHIP: Record<Readiness, ChipTone> = {
  not_ready: 'danger',
  borderline: 'warning',
  approaching: 'accent',
  likely_ready: 'success',
}
const CONF_VI: Record<string, string> = {
  insufficient: 'Chưa đủ dữ liệu',
  low: 'Độ tin cậy thấp',
  moderate: 'Độ tin cậy trung bình',
  high: 'Độ tin cậy cao',
}

// Báo cáo cũ ghi mã mức sẵn sàng: chỉ đổi nhãn hiển thị
const READINESS_CODE = /\b(not_ready|borderline|approaching|likely_ready)\b/g
const readinessText = (s: string) =>
  s.replace(/^\s*Mức sẵn sàng:\s*/i, '').replace(READINESS_CODE, (m) => READINESS_VI[m as Readiness])

function KindIcon({ kind, className }: { kind: string; className?: string }) {
  const Icon = KIND_ICON[kind] ?? FileSearch
  return <Icon className={className} />
}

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
      <div className="text-caption font-semibold text-muted">{label}</div>
      <div>{children}</div>
    </div>
  )
}

function Overall({ d }: { d: AssessmentReport }) {
  const o = d.overall
  return (
    <Panel title="Đánh giá tổng quan" icon={Brain} testId="istqb-report-overall">
      <div className="space-y-3">
        <div className="flex flex-wrap gap-1.5">
          <Chip>{CONF_VI[d.confidence] ?? d.confidence}</Chip>
          {o?.readiness && <Chip tone={READY_CHIP[o.readiness]}>{READINESS_SCALE[o.readiness]}</Chip>}
          {o && <Chip tone={TREND_TONE[o.scoreTrend]}>Xu hướng điểm: {SCORE_TREND_VI[o.scoreTrend]}</Chip>}
        </div>
        <p className="whitespace-pre-line text-body leading-relaxed">{d.summaryVi}</p>
        {o && (
          <div className="space-y-2 text-body">
            <div className="rounded-card bg-surface-2 p-3">
              <Field label="Xu hướng điểm (đề chuẩn 40 câu)">{o.scoreTrendVi}</Field>
            </div>
            <div className="rounded-card bg-surface-2 p-3">
              <Field label="Ước lượng mức hiểu hiện tại">{o.masteryVi}</Field>
            </div>
          </div>
        )}
        <Callout tone={o?.readiness ? READY_TONE[o.readiness] : 'neutral'} icon={TrendingUp} title="Mức sẵn sàng">
          {readinessText(d.readinessVi)}
        </Callout>
      </div>
    </Panel>
  )
}

function Weaknesses({ d }: { d: AssessmentReport }) {
  if (!d.weaknesses.length) return null
  return (
    <Panel
      title="Điểm yếu – lỗ hổng có bằng chứng"
      icon={ShieldAlert}
      tone="danger"
      subtitle={`${d.weaknesses.length} ${ISTQB_TERMS.lo}, nặng nhất trước`}
    >
      <div className="space-y-2" data-testid="istqb-report-weaknesses">
        {d.weaknesses.map((w) => (
          <div
            key={w.lo}
            className={cx('space-y-1.5 rounded-card border border-l-4 border-line p-3 text-body', SEV_BORDER[w.severity])}
          >
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="basis-full font-semibold">{loName(w.lo).title}</span>
              <Chip tone={SEV_TONE[w.severity]}>{w.lo}</Chip>
              <span className="text-caption text-muted">Mức độ: {SEV_VI[w.severity]}</span>
              {w.chapter !== undefined && (
                <span className="text-caption text-muted">
                  {w.section ? `Mục ${sectionLabel(w.section)}` : chapterLabel(w.chapter)}
                </span>
              )}
              {w.mistakes !== undefined && <Chip tone="danger">Sai {w.mistakes} câu</Chip>}
              {w.misconception && <Chip tone="warning">Hiểu nhầm lặp lại: {PATTERN_VI[w.misconception]}</Chip>}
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

function ChangeColumn({
  title,
  items,
  tone,
  improved,
}: {
  title: string
  items: ImprovementItem[]
  tone: ChipTone
  improved?: boolean
}) {
  return (
    <Card padding="sm" className="space-y-2 text-body">
      <div className="flex items-center gap-2 font-semibold">
        <Chip tone={tone}>{items.length}</Chip> {title}
      </div>
      {items.length === 0 && <p className="text-muted">Không có.</p>}
      {items.map((i) => (
        <div key={i.lo} className="space-y-0.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-medium">{i.lo}</span>
            {improved &&
              (i.validated ? (
                <Chip tone="success">đã kiểm chứng bằng câu mới</Chip>
              ) : (
                <Chip tone="warning">chưa kiểm chứng bằng câu mới</Chip>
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
    <Panel title="Xu hướng tiến bộ" icon={TrendingUp} tone="info">
      <div className="space-y-3" data-testid="istqb-report-improvement">
        <p className="text-body">{m.summaryVi}</p>
        {m.improved.length + m.unchanged.length + m.regressed.length > 0 && (
          <div className="space-y-2">
            <ChangeColumn title={LO_TREND_VI.improved} items={m.improved} tone="success" improved />
            <ChangeColumn title={LO_TREND_VI.unchanged} items={m.unchanged} tone="accent" />
            <ChangeColumn title={LO_TREND_VI.regressed} items={m.regressed} tone="danger" />
          </div>
        )}
      </div>
    </Panel>
  )
}

const deltaCell = (n: number | null) =>
  n === null ? (
    <span className="text-faint">–</span>
  ) : (
    <span className={n === 0 ? 'text-muted' : n > 0 ? 'text-success' : 'text-danger'}>
      {n > 0 ? '+' : ''}
      {n}
    </span>
  )

// Số liệu đã tính đứng sau báo cáo so sánh; bảng rộng thì vuốt ngang
function ComparisonNumbers({ ce }: { ce: ComparisonEvidence }) {
  return (
    <div className="space-y-2">
      <Card padding="sm">
        <div className="mb-2 text-body font-semibold">Chương và cấp độ câu hỏi (bài đầu → bài cuối, điểm phần trăm)</div>
        <table className="w-full text-body tabular-nums">
          <thead className="text-left text-caption text-muted">
            <tr>
              <th className="py-1 font-medium">Phần</th>
              <th className="font-medium">Đầu</th>
              <th className="font-medium">Cuối</th>
              <th className="font-medium">{ISTQB_TERMS.change}</th>
            </tr>
          </thead>
          <tbody>
            {[
              ...ce.chapters.map((r) => ({ label: chapterLabel(r.key, 'short'), r })),
              ...ce.kLevels.map((r) => ({ label: kLabel(r.key), r })),
            ].map(({ label, r }) => (
              <tr key={label} className="border-t border-line">
                <td className="py-1">{label}</td>
                <td>{pct(r.before)}</td>
                <td>{pct(r.after)}</td>
                <td>{deltaCell(r.delta)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
      <Card padding="sm">
        <div className="mb-2 text-body font-semibold">Hành vi làm bài</div>
        <div className="-mx-3 overflow-x-auto px-3">
          <table className="w-max min-w-full text-body tabular-nums">
            <thead className="text-left text-caption text-muted">
              <tr>
                <th className="py-1 pr-2 font-medium">Bài</th>
                <th className="px-1 font-medium">Điểm</th>
                <th className="px-1 font-medium">Thời gian</th>
                <th className="px-1 font-medium">TB/câu</th>
                <th className="px-1 font-medium">Đổi đáp án (đ→s / s→đ)</th>
                <th className="px-1 font-medium">15% thời gian cuối</th>
                <th className="px-1 font-medium">Câu đã gặp / mới</th>
              </tr>
            </thead>
            <tbody>
              {ce.attempts.map((a) => (
                <tr key={a.id} className="border-t border-line">
                  <td className="py-1 pr-2 whitespace-nowrap">
                    {MODE_VI[a.mode as keyof typeof MODE_VI] ?? a.mode} · {dateVi(a.date)}
                  </td>
                  <td className="px-1">{a.pct}%</td>
                  <td className="px-1">{mmss(a.durationSec)}</td>
                  <td className="px-1">{a.avgTimeSec}s</td>
                  <td className="px-1">
                    {a.changed} ({a.changedCorrectToWrong}/{a.changedWrongToCorrect})
                  </td>
                  <td className="px-1 whitespace-nowrap">
                    {a.lateAnswered ? `${pct(a.lateCorrectPct)} vs ${pct(a.earlyCorrectPct)}` : '–'}
                  </td>
                  <td className="px-1 whitespace-nowrap">
                    {a.repeated ? `${pct(a.repeatPct)} / ${pct(a.newPct)}` : `– / ${pct(a.newPct)}`}
                    {a.possibleMemorisation && (
                      <Chip tone="warning" className="ml-1">
                        nhớ câu?
                      </Chip>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  )
}

function Comparison({ d, ce }: { d: AssessmentReport; ce: ComparisonEvidence | null }) {
  const c = d.comparison
  if (!c) return null
  const loList = (items: { lo: string; evidenceVi: string; validated?: boolean }[], empty: string) =>
    items.length ? (
      <div className="space-y-1.5">
        {items.map((x) => (
          <div key={x.lo}>
            <span className="font-medium">{x.lo}</span>
            {x.validated !== undefined && (
              <Chip tone={x.validated ? 'success' : 'warning'} className="ml-2">
                {x.validated ? 'trên câu mới' : 'trên câu đã gặp'}
              </Chip>
            )}
            <div className="text-muted">{x.evidenceVi}</div>
          </div>
        ))}
      </div>
    ) : (
      <p className="text-muted">{empty}</p>
    )
  const box = (title: ReactNode, body: ReactNode) => (
    <Card padding="sm" className="space-y-2 text-body">
      <div className="font-semibold">{title}</div>
      {body}
    </Card>
  )
  return (
    <Panel title="Phân tích so sánh" icon={GitCompare} tone="info">
      <div className="space-y-2" data-testid="istqb-report-comparison">
        <Card padding="sm" className="space-y-2 text-body">
          <div className="flex flex-wrap gap-1.5">
            <Chip tone={VERDICT_TONE[c.verdict]}>{VERDICT_VI[c.verdict]}</Chip>
            {ce && !ce.comparable && <Chip tone="warning">Không so sánh trực tiếp được</Chip>}
          </div>
          <p>{c.summaryVi}</p>
        </Card>
        {ce && <ComparisonNumbers ce={ce} />}
        {box(
          <span className="text-success">Tiến bộ thật</span>,
          <Lines items={c.realImprovementVi} empty="Không có phần nào tăng rõ rệt." />,
        )}
        {box('Chưa tiến bộ', <Lines items={c.noImprovementVi} empty="Không có." />)}
        {box(
          <span className="text-danger">Giảm sút</span>,
          <Lines items={c.regressionVi} empty="Không có phần nào giảm rõ rệt." />,
        )}
        {box('Lỗi lặp lại', loList(c.repeatedMistakes, 'Không có LO nào sai ở cả hai bài.'))}
        {box('Kiến thức mới đạt được', loList(c.newKnowledge, 'Không có LO nào trước sai nay đúng.'))}
        {box('Điểm yếu chưa giải quyết', loList(c.unresolved, 'Không có.'))}
        <Card padding="sm" className="text-body">
          <Field label="Dấu hiệu nhớ câu">{c.memorisationVi}</Field>
        </Card>
        <Card padding="sm" className="text-body">
          <Field label="Ảnh hưởng của áp lực thời gian">{c.timePressureVi}</Field>
        </Card>
      </div>
    </Panel>
  )
}

function StudyPlan({ d }: { d: AssessmentReport }) {
  return (
    <Panel title="Kế hoạch học tiếp theo" icon={ListOrdered} subtitle="Theo thứ tự ưu tiên">
      <ol className="space-y-4" data-testid="istqb-report-plan">
        {d.recommendations.map((r, i) => (
          <li key={i} className="flex items-start gap-3 text-body">
            <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-accent text-caption font-bold text-accent-ink">
              {i + 1}
            </span>
            <div className="min-w-0 flex-1 space-y-2">
              <div>
                <b>{r.actionVi}</b> {r.los.length > 0 && <span className="text-muted">({r.los.join(', ')})</span>}
              </div>
              <Field label="Vì sao cần">{r.whyVi}</Field>
              {r.sectionRef !== undefined && (
                <Field label="Đọc syllabus">{r.sectionRef ? `Mục ${r.sectionRef}` : 'Không gắn với một mục'}</Field>
              )}
              {r.practiceVi && <Field label="Luyện tập">{r.practiceVi}</Field>}
              {r.verifyVi && <Field label="Cách kiểm chứng đã hiểu">{r.verifyVi}</Field>}
              {r.reassessVi && <Field label="Khi nào đánh giá lại">{r.reassessVi}</Field>}
            </div>
          </li>
        ))}
      </ol>
    </Panel>
  )
}

function Assessment({ d, evidence }: { d: AssessmentReport; evidence: Partial<AssessEvidence> | null }) {
  return (
    <div className="space-y-3">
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
                <Chip tone="success">{s.lo}</Chip>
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
              <div key={p.kind} className="flex flex-wrap items-center gap-1.5">
                <span className="font-semibold">{PATTERN_VI[p.kind] ?? p.kind}</span>
                <Chip>{STRENGTH_VI[p.strength]}</Chip>
                <span className="basis-full text-muted">{p.evidenceVi}</span>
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

// Câu hỏi mới để kiểm chứng đã hiểu: trả lời trước rồi mới xem đáp án; câu trả lời được lưu làm bằng chứng
function VerificationQuestion({ r, check }: { r: StoredReport; check: ExplanationReport['check'] }) {
  const commit = useApp((s) => s.commit)
  const { attempts } = useIstqb()
  const [picked, setPicked] = useState<string | null>(null)
  const [shown, setShown] = useState(false)
  const reveal = () => {
    setShown(true)
    if (!picked) return
    const a = attempts.find((x) => x.id === r.attemptIds[0])
    const itemIndex = a ? a.items.findIndex((it) => `${it.qid}@${it.qversion}` === r.subject) : -1
    commit([
      checkAnswerRow(
        r,
        {
          chosen: picked,
          correct: check.answer.includes(picked),
          itemIndex,
          lo: a?.items[itemIndex]?.lo ?? '',
        },
        new Date(),
        () => crypto.randomUUID(),
      ),
    ])
  }
  const right = !!picked && check.answer.includes(picked)
  return (
    <Card className="space-y-3" data-testid="istqb-report-check">
      <div className="text-body font-semibold">Câu hỏi mới để kiểm chứng đã hiểu</div>
      <p className="whitespace-pre-wrap text-body leading-relaxed" lang="en">
        {check.stem}
      </p>
      <div className="space-y-2">
        {check.options.map((o) => (
          <OptionButton
            key={o.key}
            k={o.key}
            text={o.text}
            selected={picked === o.key}
            multi={false}
            state={
              shown
                ? check.answer.includes(o.key)
                  ? picked === o.key
                    ? 'correct'
                    : 'missed'
                  : picked === o.key
                    ? 'wrong'
                    : null
                : null
            }
            disabled={shown}
            onClick={() => setPicked(o.key)}
          />
        ))}
      </div>
      {shown ? (
        <p className="text-body">
          <b>
            {picked ? (right ? 'Đúng.' : 'Chưa đúng.') : ''} Đáp án: {check.answer.join(', ').toUpperCase()}.
          </b>{' '}
          {check.explanationVi}
        </p>
      ) : (
        <Button className="w-full" onClick={reveal} data-testid="istqb-report-check-show">
          {picked ? 'Kiểm tra đáp án' : 'Xem đáp án'}
        </Button>
      )}
    </Card>
  )
}

function ExplanationView({ r, d }: { r: StoredReport; d: ExplanationReport }) {
  return (
    <div className="space-y-3">
      <Card className="space-y-2 text-body leading-relaxed">
        <p>
          <b>Khái niệm:</b> {d.conceptVi}
        </p>
        <p>
          <b>Vì sao đúng:</b> {d.whyCorrectVi}
        </p>
        <ul className="space-y-1">
          {Object.entries(d.optionsVi ?? {}).map(([k, v]) => (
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
      {d.check && <VerificationQuestion r={r} check={d.check} />}
    </div>
  )
}

function Audit({ r }: { r: StoredReport }) {
  return (
    <Card className="space-y-1 text-caption text-muted" data-testid="istqb-report-audit">
      <div className="font-semibold text-text">Thông tin kiểm toán</div>
      <div>
        Phiên bản {r.version} của “{KIND_VI[r.kind]}” · tạo lúc {dateVi(r.createdAt)}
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
      <div className="break-all text-faint">Mã: {r.key}</div>
    </Card>
  )
}

function useReports() {
  const cache = useApp((s) => s.cache)
  return useMemo(() => reportsFromCache(cache), [cache])
}

function ReportDetail() {
  const { key = '' } = useParams()
  const location = useLocation()
  const reports = useReports()
  const r = reports.find((x) => x.key === key)
  usePageTitle(r ? KIND_VI[r.kind] : 'Báo cáo', { back: '/istqb/reports' })
  const fallback = (location.state as { fallback?: string } | null)?.fallback ?? null
  if (!r)
    return (
      <NotFoundState
        title="Không tìm thấy báo cáo"
        message="Có thể báo cáo chưa đồng bộ về máy này. Khi có mạng, báo cáo sẽ tự hiện trong danh sách."
        backTo="/istqb/reports"
        backLabel="Về danh sách báo cáo"
      />
    )
  return (
    <div className="space-y-3 pb-4" data-testid="istqb-report-detail">
      <div className="flex items-center gap-3 px-1">
        <span
          className={cx(
            'flex size-10 shrink-0 items-center justify-center rounded-control',
            softTone(KIND_TONE[r.kind] ?? 'accent'),
          )}
        >
          <KindIcon kind={r.kind} className="size-5" />
        </span>
        <div className="min-w-0 text-caption text-muted">
          Phiên bản {r.version} · {dateVi(r.createdAt)} ·{' '}
          {r.provider === 'rules' ? 'diễn giải theo quy tắc' : `AI ${r.model}`}
        </div>
      </div>
      {fallback && r.provider === 'rules' && (
        <Notice tone="warning">
          Không dùng được AI ({fallback}) nên báo cáo được diễn giải theo quy tắc từ cùng bằng chứng. Số liệu vẫn đầy
          đủ.
        </Notice>
      )}
      {r.kind === 'explanation' ? (
        <ExplanationView r={r} d={r.data as ExplanationReport} />
      ) : (
        <Assessment d={r.data as AssessmentReport} evidence={(r.evidence ?? null) as Partial<AssessEvidence> | null} />
      )}
      <Audit r={r} />
    </div>
  )
}

const NEW_KINDS: { value: AssessKind; title: string; body: string }[] = [
  {
    value: 'gaps',
    title: 'Lỗ hổng kiến thức',
    body: 'Mọi bài đã nộp: LO yếu có bằng chứng, lỗi lặp lại, kế hoạch ôn theo thứ tự ưu tiên.',
  },
  {
    value: 'readiness',
    title: 'Mức sẵn sàng thi',
    body: 'Mọi bài đã nộp: mức sẵn sàng từ các đề chuẩn gần nhất, rủi ro và việc nên làm tiếp.',
  },
  { value: 'attempt', title: 'Đánh giá một bài', body: 'Đánh giá nghiêm một bài đã chọn so với các bài trước.' },
  { value: 'comparison', title: 'So sánh nhiều bài', body: 'Tiến bộ thật hay chưa giữa các bài đã chọn.' },
]

// Tạo báo cáo mới: xem trước phạm vi, bấm tạo (tốn 1 lượt AI; AI lỗi thì diễn giải theo quy tắc)
function NewReport() {
  usePageTitle('Tạo báo cáo', { back: '/istqb/reports' })
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const cache = useApp((s) => s.cache)
  const commit = useApp((s) => s.commit)
  const { attempts, done } = useIstqb()
  const kindParam = params.get('kind') as AssessKind | null
  const ids = (params.get('ids') ?? '').split(',').filter(Boolean)
  const [kind, setKind] = useState<AssessKind>(
    kindParam && NEW_KINDS.some((k) => k.value === kindParam) ? kindParam : 'gaps',
  )
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const needsIds = kind === 'attempt' || kind === 'comparison'
  let problem: string | null = null
  try {
    selectForReport(kind, needsIds ? ids : [], attempts)
  } catch (e) {
    problem = e instanceof ReportError ? e.message : String(e)
  }
  const info = NEW_KINDS.find((k) => k.value === kind)!
  const create = async () => {
    setBusy(true)
    setErr(null)
    try {
      const res = await generateReport({
        client,
        kind,
        ids: needsIds ? ids : [],
        attempts,
        cache,
        terminology: terminologyAccuracy(termStats(cache)),
        now: new Date(),
        errorText: aiErrorText,
      })
      commit([res.row])
      navigate(reportHref(res.key), { replace: true, state: { fallback: res.fallback } })
    } catch (e) {
      setErr(e instanceof ReportError ? e.message : aiErrorText(e))
    } finally {
      setBusy(false)
    }
  }
  const picked = ids.map((id) => attempts.find((a) => a.id === id)).filter(Boolean)
  return (
    <div className="space-y-3 pb-4" data-testid="istqb-report-new">
      {!kindParam && (
        <Segmented<AssessKind>
          value={kind}
          onChange={setKind}
          options={[
            { value: 'gaps', label: 'Lỗ hổng' },
            { value: 'readiness', label: 'Sẵn sàng' },
          ]}
        />
      )}
      <Card className="space-y-2">
        <div className="flex items-center gap-3">
          <span
            className={cx(
              'flex size-10 shrink-0 items-center justify-center rounded-control',
              softTone(KIND_TONE[kind] ?? 'accent'),
            )}
          >
            <KindIcon kind={kind} className="size-5" />
          </span>
          <h2 className="font-semibold">{info.title}</h2>
        </div>
        <p className="text-body text-muted">{info.body}</p>
        <p className="text-body">
          {needsIds ? `${picked.length} bài đã chọn.` : `Dựa trên ${done.length} bài đã nộp (mọi máy).`}
        </p>
        <p className="text-caption text-faint">
          App tính mọi số liệu từ kết quả thật; AI chỉ diễn giải và không được đổi số. Mỗi lần tạo là một phiên bản mới,
          bản cũ giữ nguyên. Tạo báo cáo dùng 1 lượt AI trong ngày; nếu AI không dùng được, báo cáo được diễn giải theo
          quy tắc.
        </p>
      </Card>
      {problem && <Notice tone="warning">{problem}</Notice>}
      <NeedsNetworkNotice>
        Đang ngoại tuyến · Báo cáo sẽ được diễn giải theo quy tắc trên máy, không dùng AI. Số liệu vẫn như nhau.
      </NeedsNetworkNotice>
      {err && <Notice tone="danger">{err}</Notice>}
      <ActionBar className="block">
        <Button
          variant="primary"
          size="lg"
          className="w-full"
          loading={busy}
          disabled={!!problem}
          icon={<FileSearch className="size-5" />}
          onClick={() => void create()}
          data-testid="istqb-report-create"
        >
          {busy ? 'Đang viết báo cáo…' : 'Tạo báo cáo'}
        </Button>
      </ActionBar>
    </div>
  )
}

type ListFilter = 'all' | ReportKind

// Danh sách báo cáo là trang con của tab Tiến độ (PLAN UX 3.6): không còn nút quay lại
function ReportList() {
  return (
    <>
      <IstqbProgressTabs />
      <ReportListBody />
    </>
  )
}

function ReportListBody() {
  const navigate = useNavigate()
  const reports = useReports()
  const [filter, setFilter] = useState<ListFilter>('all')
  const list = reports.filter((r) => filter === 'all' || r.kind === filter).slice(0, 200)
  return (
    <div className="space-y-3 pb-4" data-testid="page-istqb-reports">
      <p className="px-1 text-caption text-muted">
        Phân tích năng lực có bằng chứng từ kết quả thật. Mỗi lần tạo lại là một phiên bản mới; phiên bản cũ được giữ
        nguyên. Báo cáo tạo trên máy tính cũng hiện ở đây sau khi đồng bộ.
      </p>
      <div className="grid grid-cols-2 gap-2">
        <Button
          variant="primary"
          icon={<ShieldAlert className="size-4" />}
          onClick={() => navigate('/istqb/reports/new?kind=gaps')}
        >
          Lỗ hổng
        </Button>
        <Button icon={<TrendingUp className="size-4" />} onClick={() => navigate('/istqb/reports/new?kind=readiness')}>
          Mức sẵn sàng
        </Button>
      </div>
      <p className="px-1 text-caption text-faint">
        Báo cáo một bài: mở bài ở Lịch sử. Báo cáo so sánh: chọn bài ở Lịch sử rồi bấm So sánh.
      </p>
      <div className="-mx-4 flex gap-1.5 overflow-x-auto px-4 pb-1" role="group" aria-label="Loại báo cáo">
        {(['all', 'gaps', 'readiness', 'attempt', 'comparison', 'explanation'] as ListFilter[]).map((k) => (
          <button
            key={k}
            type="button"
            aria-pressed={filter === k}
            onClick={() => setFilter(k)}
            className={cx(
              'min-h-11 shrink-0 rounded-full border px-3.5 text-body',
              filter === k ? 'border-accent bg-accent/15 font-semibold text-accent' : 'border-line text-muted',
            )}
          >
            {k === 'all' ? `Tất cả (${reports.length})` : KIND_VI[k]}
          </button>
        ))}
      </div>
      {list.length === 0 ? (
        <Empty
          icon={<FileSearch className="size-8" />}
          primary={reports.length ? <Button onClick={() => setFilter('all')}>Xem tất cả báo cáo</Button> : undefined}
        >
          {reports.length
            ? 'Không có báo cáo loại này.'
            : 'Chưa có báo cáo. Tạo báo cáo lỗ hổng hoặc mức sẵn sàng ở trên, báo cáo một bài từ trang kết quả, hoặc so sánh nhiều bài ở Lịch sử.'}
        </Empty>
      ) : (
        <div className="space-y-2">
          {list.map((r) => (
            <button
              key={r.key}
              type="button"
              onClick={() => navigate(reportHref(r.key))}
              className="flex w-full gap-3 rounded-card border border-line bg-surface p-3.5 text-left shadow-card active:bg-surface-2"
            >
              <span
                className={cx(
                  'flex size-10 shrink-0 items-center justify-center rounded-control',
                  softTone(KIND_TONE[r.kind] ?? 'accent'),
                )}
              >
                <KindIcon kind={r.kind} className="size-5" />
              </span>
              <span className="min-w-0 flex-1 space-y-1">
                <span className="flex flex-wrap items-center gap-1.5 text-body">
                  <span className="font-semibold">{KIND_VI[r.kind]}</span>
                  <Chip>v{r.version}</Chip>
                </span>
                <span className="block text-caption text-faint">
                  {dateVi(r.createdAt)} · {r.provider === 'rules' ? 'theo quy tắc' : r.model}
                </span>
                <span className="line-clamp-2 text-body text-muted">{r.summary}</span>
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

export default function IstqbReports() {
  return (
    <Routes>
      <Route index element={<ReportList />} />
      <Route path="new" element={<NewReport />} />
      <Route path="r/:key" element={<ReportDetail />} />
    </Routes>
  )
}

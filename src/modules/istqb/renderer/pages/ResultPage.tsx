// Result of a submitted attempt: score against the pass mark, chapter and K-level results, exam behaviour, weak LOs,
// then every question with the key, the learner's answer, the explanation of each option and the misconception.
import { ArrowLeft, FileSearch, Flag, Sparkles, Stethoscope } from 'lucide-react'
import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { Badge, Button, Card, ErrorState, LoadingBlock, Section, StatTile, Tabs } from '@/components/ui'
import { api, toApiError, useApi } from '@/lib/api'
import type { ExplanationReport, ReviewItem } from '../../shared/views'
import { CONFIDENCE, dateVi, mmss, MODE_VI, PATTERN_VI, pct, QuestionBody } from '../components/common'
import { startDiagnostic } from '../diagnostic'

function ItemCard({ it, attemptId }: { it: ReviewItem; attemptId: string }) {
  const [deep, setDeep] = useState<ExplanationReport | null>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const ask = async () => {
    setBusy(true)
    setErr(null)
    try {
      const r = await api('istqb:explain', { attemptId, index: it.index })
      setDeep(r.data as ExplanationReport)
    } catch (e) {
      setErr(toApiError(e).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <Card className="space-y-3" data-testid={`istqb-review-${it.index}`}>
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="font-semibold">Câu {it.index + 1}</span>
        <Badge tone={it.ok ? 'success' : it.skipped ? 'warning' : 'danger'}>
          {it.ok ? 'Đúng' : it.skipped ? 'Bỏ trống' : 'Sai'}
        </Badge>
        <Badge>K{it.k}</Badge>
        <Badge>{it.lo}</Badge>
        <span className="text-muted">Syllabus {it.syllabusRef}</span>
        <span className="text-muted">· {mmss(it.timeSec)}</span>
        {it.changes > 0 && <span className="text-muted">· đổi đáp án {it.changes} lần</span>}
        {it.seenBefore > 0 && <span className="text-muted">· đã gặp {it.seenBefore} lần trước</span>}
        {it.flagged && (
          <Badge tone="warning">
            <Flag className="size-3" /> Câu đang bị gắn cờ kiểm tra
          </Badge>
        )}
      </div>
      <p className="text-xs text-faint">
        {it.lo}: {it.loText} · {it.originLabel}
      </p>
      <QuestionBody stem={it.stem} options={it.options} select={it.select} selected={it.given} correct={it.correct} />
      {it.explanation && (
        <div className="space-y-2 rounded-xl bg-surface-2 p-3 text-sm">
          <p>
            <b>Khái niệm:</b> {it.explanation.conceptVi}
          </p>
          <p>{it.explanation.explanationVi}</p>
          <ul className="space-y-1">
            {it.options.map((o) => (
              <li key={o.key}>
                <b className="uppercase">{o.key}.</b> {it.explanation!.optionsVi[o.key]}
              </li>
            ))}
          </ul>
          {it.misconception && (
            <p className="text-warning">
              <b>Lỗi tư duy có thể gặp:</b> {PATTERN_VI[it.misconception] ?? it.misconception}
            </p>
          )}
          <p className="text-muted">
            <b>Ví dụ:</b> {it.explanation.exampleVi}
          </p>
        </div>
      )}
      {deep ? (
        <div className="space-y-2 rounded-xl border border-accent/40 p-3 text-sm">
          <p>
            <b>Vì sao đúng:</b> {deep.whyCorrectVi}
          </p>
          <p>
            <b>Hiểu nhầm thường gặp:</b> {deep.misconceptionVi}
          </p>
          <p className="text-muted">{deep.exampleVi}</p>
          <div className="rounded-lg bg-surface-2 p-3">
            <div className="mb-1 text-xs font-semibold text-muted">Câu kiểm chứng mới</div>
            <VerifyQuestion check={deep.check} />
          </div>
        </div>
      ) : (
        <Button
          size="sm"
          variant="ghost"
          icon={<Sparkles className="size-4" />}
          loading={busy}
          onClick={() => void ask()}
        >
          Giải thích sâu + câu kiểm chứng (AI)
        </Button>
      )}
      {err && <p className="text-sm text-danger">{err}</p>}
    </Card>
  )
}

function VerifyQuestion({ check }: { check: ExplanationReport['check'] }) {
  const [sel, setSel] = useState<string[]>([])
  const done = sel.length === 1
  return (
    <div className="space-y-2">
      <QuestionBody
        stem={check.stem}
        options={check.options}
        select={1}
        selected={sel}
        onToggle={(k) => !done && setSel([k])}
        correct={done ? check.answer : undefined}
      />
      {done && <p className="text-sm">{check.explanationVi}</p>}
    </div>
  )
}

export default function IstqbResultPage() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const { data, error, reload } = useApi('istqb:result', { attemptId: id }, [id])
  const [filter, setFilter] = useState<'all' | 'wrong' | 'marked'>('wrong')
  const [busy, setBusy] = useState<string | null>(null)
  const [err, setErr] = useState<string | null>(null)

  if (error) return <ErrorState error={error} onRetry={() => void reload()} />
  if (!data) return <LoadingBlock rows={4} />
  const s = data.summary
  const b = data.behaviour
  const items = data.items.filter((it) => (filter === 'all' ? true : filter === 'wrong' ? !it.ok : it.marked))

  const report = async () => {
    setBusy('report')
    setErr(null)
    try {
      const r = await api('istqb:report', { kind: 'attempt', attemptIds: [id] })
      navigate(`/istqb/reports/${r.id}`)
    } catch (e) {
      setErr(toApiError(e).message)
    } finally {
      setBusy(null)
    }
  }
  const diagnose = async () => {
    setBusy('diag')
    setErr(null)
    try {
      const id = await startDiagnostic(
        data.weakLos.slice(0, 5).map((w) => w.lo),
        data.nonNative,
      )
      navigate(`/istqb/exam/${id}`)
    } catch (e) {
      setErr(toApiError(e).message)
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6" data-testid="page-istqb-result">
      <Button variant="ghost" size="sm" icon={<ArrowLeft className="size-4" />} onClick={() => navigate('/istqb')}>
        ISTQB
      </Button>
      <Card className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="font-display text-2xl font-semibold">{data.title}</h1>
          <Badge tone={s.passed ? 'success' : 'danger'}>{s.passed ? 'Đạt' : 'Chưa đạt'}</Badge>
          <Badge>{MODE_VI[data.mode]}</Badge>
        </div>
        <div className="font-display text-4xl font-semibold" data-testid="istqb-score">
          {s.score}/{s.max}{' '}
          <span className="text-lg text-muted">
            ({s.pct}%, cần {data.passScore})
          </span>
        </div>
        <p className="text-xs text-faint">
          Nộp lúc {dateVi(s.submittedAt)} · syllabus {data.syllabusVersion} · cấu trúc {data.templateVersion} · chấm
          điểm {data.scoringVersion}
          {data.mode !== 'standard' &&
            ' · Bài này không theo phân bổ đề thi thật nên điểm không dùng để dự đoán kết quả thi.'}
        </p>
        <div className="flex flex-wrap gap-2">
          <Button
            icon={<FileSearch className="size-4" />}
            loading={busy === 'report'}
            onClick={() => void report()}
            data-testid="istqb-report"
          >
            Báo cáo đánh giá
          </Button>
          {data.weakLos.length > 0 && (
            <Button
              icon={<Stethoscope className="size-4" />}
              loading={busy === 'diag'}
              onClick={() => void diagnose()}
              data-testid="istqb-diagnose"
            >
              Chẩn đoán các LO sai (câu mới)
            </Button>
          )}
        </div>
        {err && <p className="text-sm text-danger">{err}</p>}
      </Card>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatTile label="Sai / bỏ trống" value={`${s.wrong} / ${s.skipped}`} />
        <StatTile label="Thời gian" value={mmss(s.durationSec)} sub={`Giới hạn ${data.minutes} phút`} />
        <StatTile
          label="TB mỗi câu"
          value={`${s.avgTimeSec}s`}
          sub={`Đúng ${b.avgTimeCorrectSec == null ? '–' : `${b.avgTimeCorrectSec}s`} · sai ${b.avgTimeWrongSec == null ? '–' : `${b.avgTimeWrongSec}s`}`}
        />
        <StatTile
          label="Đổi đáp án"
          value={b.changed}
          sub={`đúng→sai ${b.changedCorrectToWrong} · sai→đúng ${b.changedWrongToCorrect}`}
        />
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Section title="Theo chương">
          <Card className="space-y-1 text-sm">
            {data.chapters
              .filter((c) => c.answered)
              .map((c) => (
                <div key={c.key} className="flex justify-between">
                  <span>Chương {c.key}</span>
                  <span>
                    {c.correct}/{c.answered} ({c.pct}%)
                  </span>
                </div>
              ))}
          </Card>
        </Section>
        <Section title="Theo cấp K">
          <Card className="space-y-1 text-sm">
            {data.kLevels
              .filter((k) => k.answered)
              .map((k) => (
                <div key={k.key} className="flex justify-between">
                  <span>{k.key}</span>
                  <span>
                    {k.correct}/{k.answered} ({k.pct}%)
                  </span>
                </div>
              ))}
            <p className="pt-2 text-xs text-muted">
              Cuối giờ (15% thời gian cuối): {b.pressure.lateAnswered} câu, đúng {pct(b.pressure.lateCorrectPct)} so với{' '}
              {pct(b.pressure.earlyCorrectPct)} trước đó.
              {b.fastWrong > 0 && ` ${b.fastWrong} câu K2/K3 trả lời sai dưới 20 giây (có thể đoán).`}
              {data.memory.repeated > 0 &&
                ` Câu đã gặp: đúng ${pct(data.memory.repeatPct)}; câu mới: đúng ${pct(data.memory.newPct)}.`}
              {data.memory.possibleMemorisation && ' Có dấu hiệu nhớ đáp án hơn là hiểu.'}
            </p>
          </Card>
        </Section>
      </div>

      {data.weakLos.length > 0 && (
        <Section title="Learning Objective cần xem lại">
          <Card className="space-y-1 text-sm">
            {data.weakLos.map((w) => (
              <div key={w.lo} className="flex gap-3">
                <span className="w-20 shrink-0 font-semibold">{w.lo}</span>
                <span className="flex-1 text-muted">{w.text}</span>
                <span>
                  {w.correct}/{w.answered}
                </span>
              </div>
            ))}
            <p className="pt-2 text-xs text-faint">{CONFIDENCE.low}: một bài làm chưa đủ để kết luận về từng LO.</p>
          </Card>
        </Section>
      )}

      <Section
        title="Xem lại từng câu"
        actions={
          <Tabs
            value={filter}
            onChange={setFilter}
            items={[
              { value: 'wrong', label: 'Sai/bỏ trống', count: data.items.filter((x) => !x.ok).length },
              { value: 'marked', label: 'Đã đánh dấu', count: data.items.filter((x) => x.marked).length },
              { value: 'all', label: 'Tất cả', count: data.items.length },
            ]}
          />
        }
      >
        <div className="space-y-3">
          {items.map((it) => (
            <ItemCard key={it.index} it={it} attemptId={id} />
          ))}
        </div>
      </Section>
    </div>
  )
}

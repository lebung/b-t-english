// Kết quả bài đã nộp: điểm, chương, K-level, hành vi, LO yếu và xem lại từng câu
import { ArrowLeft, FileSearch, Flag, MessageCircleQuestion, Sparkles, Stethoscope } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { Badge, Button, Card, ErrorState, LoadingBlock, Section, StatTile, Tabs } from '@/components/ui'
import { api, toApiError, useApi } from '@/lib/api'
import type { CheckAnswerResult, ExplanationReport, ReviewItem } from '../../shared/views'
import { CONFIDENCE, dateVi, mmss, MODE_VI, PATTERN_VI, pct, QuestionBody } from '../components/common'
import { startDiagnostic } from '../diagnostic'

// Thẻ xem lại một câu: đáp án, lựa chọn, giải thích
function ItemCard({ it, attemptId, refreshKey }: { it: ReviewItem; attemptId: string; refreshKey: number }) {
  const navigate = useNavigate()
  const [deep, setDeep] = useState<{ id: number; data: ExplanationReport } | null>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  // Giải thích AI đã lưu được hiện lại, không hỏi AI lần nữa
  useEffect(() => {
    if (!it.explainReportId || deep?.id === it.explainReportId) return
    let live = true
    api('istqb:reportGet', { id: it.explainReportId })
      .then((r) => live && setDeep({ id: r.id, data: r.data as ExplanationReport }))
      .catch(() => undefined)
    return () => {
      live = false
    }
  }, [it.explainReportId, refreshKey, deep?.id])
  // Nhờ AI giải thích câu này
  const ask = async () => {
    setBusy(true)
    setErr(null)
    try {
      const r = await api('istqb:explain', { attemptId, index: it.index })
      setDeep({ id: r.id, data: r.data as ExplanationReport })
    } catch (e) {
      setErr(toApiError(e).message)
    } finally {
      setBusy(false)
    }
  }
  const d = deep?.data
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
          {it.explanation.writtenBy && <p className="text-xs text-faint">{it.explanation.writtenBy}</p>}
        </div>
      )}
      {d ? (
        <div
          className="space-y-2 rounded-xl border border-accent/40 p-3 text-sm"
          data-testid={`istqb-deep-${it.index}`}
        >
          <p className="text-xs font-semibold text-muted">
            Giải thích sâu (AI, theo syllabus mục {d.syllabusRef || it.syllabusRef})
          </p>
          <p>
            <b>Khái niệm được hỏi:</b> {d.conceptVi}
          </p>
          <p>
            <b>Vì sao đáp án {it.correct.map((c) => c.toUpperCase()).join(', ')} đúng:</b> {d.whyCorrectVi}
          </p>
          <ul className="space-y-1">
            {it.options.map((o) =>
              d.optionsVi[o.key] ? (
                <li key={o.key}>
                  <b className="uppercase">{o.key}.</b> {d.optionsVi[o.key]}
                </li>
              ) : null,
            )}
          </ul>
          <p>
            <b>{it.ok ? 'Điều cần chắc chắn bạn hiểu' : 'Hiểu nhầm đằng sau lựa chọn của bạn'}:</b> {d.misconceptionVi}
          </p>
          <p className="text-muted">
            <b>Ví dụ thực tế:</b> {d.exampleVi}
          </p>
          <div className="rounded-lg bg-surface-2 p-3">
            <div className="mb-1 text-xs font-semibold text-muted">
              Câu kiểm chứng mới (cùng khái niệm, tình huống khác)
            </div>
            <VerifyQuestion reportId={deep!.id} check={d.check} previous={it.check} />
          </div>
        </div>
      ) : (
        <Button
          size="sm"
          variant="ghost"
          icon={<Sparkles className="size-4" />}
          loading={busy}
          onClick={() => void ask()}
          data-testid={`istqb-explain-${it.index}`}
        >
          {it.ok ? 'Bạn chọn đúng – kiểm tra hiểu thật bằng câu mới (AI)' : 'Giải thích sâu + câu kiểm chứng (AI)'}
        </Button>
      )}
      <Button
        size="sm"
        variant="ghost"
        icon={<MessageCircleQuestion className="size-4" />}
        onClick={() => navigate(`/istqb/tutor?attempt=${attemptId}&index=${it.index}`)}
      >
        Hỏi gia sư về câu này
      </Button>
      {err && <p className="text-sm text-danger">{err}</p>}
    </Card>
  )
}

// Câu kiểm tra mới của phần giải thích AI
function VerifyQuestion({
  reportId,
  check,
  previous,
}: {
  reportId: number
  check: ExplanationReport['check']
  previous: ReviewItem['check']
}) {
  const [sel, setSel] = useState<string[]>(previous ? [previous.chosen] : [])
  const [res, setRes] = useState<CheckAnswerResult | null>(
    previous ? { correct: previous.correct, answer: check.answer, explanationVi: check.explanationVi } : null,
  )
  const [err, setErr] = useState<string | null>(null)
  // Chọn đáp án cho câu kiểm tra
  const choose = async (k: string) => {
    if (res) return
    setSel([k])
    try {
      setRes(await api('istqb:checkAnswer', { reportId, key: k }))
    } catch (e) {
      setErr(toApiError(e).message)
    }
  }
  return (
    <div className="space-y-2">
      <QuestionBody
        stem={check.stem}
        options={check.options}
        select={1}
        selected={sel}
        onToggle={(k) => void choose(k)}
        correct={res ? res.answer : undefined}
      />
      {res && (
        <p className={res.correct ? 'text-sm text-success' : 'text-sm text-danger'} data-testid="istqb-check-result">
          {res.correct
            ? 'Đúng – một dấu hiệu bạn hiểu khái niệm (đã lưu làm bằng chứng).'
            : 'Chưa đúng – khái niệm này cần học lại (đã lưu làm bằng chứng).'}{' '}
          <span className="text-ink">{res.explanationVi}</span>
        </p>
      )}
      {err && <p className="text-sm text-danger">{err}</p>}
    </div>
  )
}

// Trang kết quả bài đã nộp
export default function IstqbResultPage() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const { data, error, reload } = useApi('istqb:result', { attemptId: id }, [id])
  const [filter, setFilter] = useState<'all' | 'wrong' | 'marked'>('wrong')
  const [busy, setBusy] = useState<string | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [batch, setBatch] = useState<{ done: number; total: number } | null>(null)
  const [refreshKey, setRefreshKey] = useState(0)

  if (error && error.code === 'exam_running')
    return (
      <Card className="space-y-3" data-testid="istqb-result-hidden">
        <p className="font-semibold">Đang có bài thi chưa nộp</p>
        <p className="text-sm text-muted">{error.message}</p>
        <Button variant="primary" size="sm" onClick={() => navigate('/istqb')}>
          Về trang ISTQB
        </Button>
      </Card>
    )
  if (error) return <ErrorState error={error} onRetry={() => void reload()} />
  if (!data) return <LoadingBlock rows={4} />
  const s = data.summary
  const b = data.behaviour
  const items = data.items.filter((it) => (filter === 'all' ? true : filter === 'wrong' ? !it.ok : it.marked))

  // Tạo báo cáo lỗ hổng cho bài này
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
  // Nhờ AI giải thích từng câu sai hoặc bỏ trống chưa có giải thích
  const explainAll = async () => {
    const todo = data.items.filter((it) => !it.ok && !it.explainReportId)
    setErr(null)
    setBatch({ done: 0, total: todo.length })
    try {
      for (const [n, it] of todo.entries()) {
        await api('istqb:explain', { attemptId: id, index: it.index })
        setBatch({ done: n + 1, total: todo.length })
      }
    } catch (e) {
      setErr(toApiError(e).message)
    } finally {
      setBatch(null)
      await reload()
      setRefreshKey((x) => x + 1)
    }
  }
  // Bắt đầu chẩn đoán trên các LO yếu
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
          <div className="flex flex-wrap items-center gap-2">
            {data.items.some((it) => !it.ok && !it.explainReportId) && (
              <Button
                size="sm"
                icon={<Sparkles className="size-4" />}
                loading={!!batch}
                onClick={() => void explainAll()}
                data-testid="istqb-explain-all"
              >
                {batch ? `Đang giải thích ${batch.done}/${batch.total}` : 'Giải thích tất cả câu sai (AI)'}
              </Button>
            )}
            <Tabs
              value={filter}
              onChange={setFilter}
              items={[
                { value: 'wrong', label: 'Sai/bỏ trống', count: data.items.filter((x) => !x.ok).length },
                { value: 'marked', label: 'Đã đánh dấu', count: data.items.filter((x) => x.marked).length },
                { value: 'all', label: 'Tất cả', count: data.items.length },
              ]}
            />
          </div>
        }
      >
        <div className="space-y-3">
          {items.map((it) => (
            <ItemCard key={it.index} it={it} attemptId={id} refreshKey={refreshKey} />
          ))}
        </div>
      </Section>
    </div>
  )
}

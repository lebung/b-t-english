// Kết quả một phần theo mẫu màn kết quả (PLAN UX 4.6, 5.6): band và số câu đúng, band từng phần (4 kỹ năng của lượt
// thi thử, hoặc Part/Bài đọc/Task/tiêu chí của phần này), một "Việc tiếp theo" trong màn đầu; rồi xem lại từng câu có
// đáp án và giải thích, bốn tiêu chí Viết/Nói. Không đổi cách chấm band.
import { ArrowRight, CheckCircle2, Quote, XCircle } from 'lucide-react'
import { useMemo, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ieltsResultNext, practiceSkill, reviewByPart, type IeltsResultKind } from '@shared/ieltsExam'
import { NextStepCard, StatStrip, type StatStripItem } from '../../../components/NextStep'
import { usePageTitle } from '../../../components/Page'
import { Card, Chip, cx, NotFoundState, SectionTitle, Segmented } from '../../../components/ui'
import {
  attemptsOf,
  fmtBand,
  overviewOf,
  parseRunId,
  resultOf,
  SKILLS,
  type CriterionResult,
  type ReviewItem,
  type SectionResult,
} from '../../../lib/en-produce/ielts'
import { useApp } from '../../../store'
import { SKILL_META } from './shared'
import { scrollBehavior } from '../../../lib/motion'

// Trang kết quả một phần
export default function ResultPage() {
  const { key = '' } = useParams()
  const cache = useApp((s) => s.cache)
  const r = resultOf(cache, key)
  usePageTitle(r ? `Kết quả ${SKILL_META[r.skill].vi}` : 'Kết quả IELTS', { back: '/ielts' })
  if (!r)
    return (
      <NotFoundState
        title="Không tìm thấy kết quả"
        message="Có thể kết quả chưa đồng bộ về máy này. Khi có mạng, kết quả sẽ tự hiện trong lịch sử."
        backTo="/ielts/history"
        backLabel="Về lịch sử IELTS"
      />
    )
  return <Result r={r} />
}

// Band từng phần của chính phần thi này
function partItems(r: SectionResult): StatStripItem[] {
  if (r.writing)
    return r.writing.map((t) => ({ label: t.task === 'task2' ? 'Task 2' : 'Task 1', value: fmtBand(t.band) }))
  if (r.speaking) return r.speaking.criteria.map((c) => ({ label: c.key, value: fmtBand(c.band) }))
  return reviewByPart(r.skill, r.review).map((p) => ({ label: p.label, value: `${p.correct}/${p.total}` }))
}

function Result({ r }: { r: SectionResult }) {
  const navigate = useNavigate()
  const cache = useApp((s) => s.cache)
  const run = parseRunId(r.mockId)
  const M = SKILL_META[r.skill]
  const o = useMemo(() => overviewOf(attemptsOf(cache)), [cache])
  const wrong = r.review.filter((i) => !i.correct).length
  const [filter, setFilter] = useState<'wrong' | 'all'>(wrong ? 'wrong' : 'all')
  const reviewRef = useRef<HTMLDivElement>(null)

  // Lượt thi thử: band các kỹ năng đã xong của chính lượt này
  const runBands = new Map(
    r.mockId ? o.attempts.filter((a) => a.mockId === r.mockId).map((a) => [a.skill, a.band] as const) : [],
  )
  if (r.mockId) runBands.set(r.skill, runBands.get(r.skill) ?? r.band)
  const runResult = o.results.find((x) => x.mockId === r.mockId)
  const plan = ieltsResultNext({
    skill: r.skill,
    mockN: run?.n ?? null,
    mockDone: [...runBands.keys()],
    mockOverall: runResult?.overall ?? null,
    wrong,
    latest: o.latest,
  })
  const act = (k: IeltsResultKind) => {
    if ((k === 'mock-next' || k === 'mock-done') && run) navigate(`/ielts/mock/${run.n}`)
    else if (k === 'review') {
      setFilter('wrong')
      reviewRef.current?.scrollIntoView({ behavior: scrollBehavior(), block: 'start' })
    } else if (k === 'practice')
      navigate('/ielts', { state: { skill: practiceSkill({ skill: r.skill, latest: o.latest }) } })
    else navigate('/ielts')
  }
  const parts = partItems(r)
  const strip: StatStripItem[] = run
    ? SKILLS.map((s) => ({ label: SKILL_META[s].vi, value: fmtBand(runBands.get(s)) }))
    : parts

  return (
    <div className="space-y-3">
      <Card className="space-y-3" data-testid="ielts-result-score">
        <div className="flex items-start gap-3">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-control bg-accent/15 text-accent">
            <M.icon className="size-5" />
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="truncate font-semibold leading-snug">{r.title}</h2>
            <p className="text-caption text-muted">
              {run ? `Đề thi thử ${run.n} · ` : ''}
              {M.vi} · {new Date(r.createdAt).toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' })}
            </p>
          </div>
        </div>
        <div className="flex items-end gap-6">
          <div>
            <div className="text-caption text-muted">Band ước lượng</div>
            <div
              className="font-display text-display font-semibold leading-none text-accent"
              data-testid="ielts-result-band"
            >
              {fmtBand(r.band)}
            </div>
          </div>
          {r.raw !== null && (
            <div>
              <div className="text-caption text-muted">Số câu đúng</div>
              <div className="font-display text-title font-semibold tabular-nums">
                {r.raw}/{r.outOf}
              </div>
            </div>
          )}
          {run && runResult && (
            <div className="ml-auto text-right">
              <div className="text-caption text-muted">Band tổng</div>
              <div className="font-display text-title font-semibold tabular-nums">{fmtBand(runResult.overall)}</div>
            </div>
          )}
        </div>
        {strip.length > 1 && <StatStrip items={strip} testId="ielts-result-parts" />}
      </Card>

      <NextStepCard plan={plan} onAction={act} icon={<ArrowRight className="size-5" />} testId="ielts-next" />

      {run && parts.length > 1 && (
        <div>
          <SectionTitle>{r.raw !== null ? 'Số câu đúng theo phần' : 'Band theo phần'}</SectionTitle>
          <StatStrip items={parts} />
        </div>
      )}
      <p className="px-1 text-caption text-muted">{r.note}</p>
      {r.review.length > 0 && (
        <div ref={reviewRef} className="scroll-mt-3">
          <Review items={r.review} filter={filter} setFilter={setFilter} />
        </div>
      )}
      {r.writing?.map((t) => (
        <div key={t.task}>
          <SectionTitle>
            {t.task === 'task2' ? 'Task 2' : 'Task 1'} · band {fmtBand(t.band)} · {t.words}/{t.minWords} từ
          </SectionTitle>
          <Criteria list={t.criteria} />
          <Feedback strengths={t.strengthsVi} improve={t.improveVi} />
          {t.upgrades.length > 0 && (
            <Card className="mt-2 space-y-3 text-body">
              <div className="font-medium">Nâng cấp câu</div>
              {t.upgrades.map((u, i) => (
                <div key={i} className="space-y-1 border-t border-line pt-2 first:border-0 first:pt-0">
                  <p className="text-danger line-through decoration-danger/40">{u.original}</p>
                  <p className="text-success">{u.better}</p>
                  <p className="text-caption text-muted">{u.whyVi}</p>
                </div>
              ))}
            </Card>
          )}
        </div>
      ))}
      {r.speaking && (
        <div>
          <SectionTitle>Tiêu chí Nói · {r.speaking.transcriptWords} từ đã nói</SectionTitle>
          <Criteria list={r.speaking.criteria} />
          <Feedback strengths={r.speaking.strengthsVi} improve={r.speaking.improveVi} />
        </div>
      )}
    </div>
  )
}

// Điểm bốn tiêu chí
function Criteria({ list }: { list: CriterionResult[] }) {
  return (
    <div className="space-y-2">
      {list.map((c) => (
        <Card key={c.key} className="space-y-1">
          <div className="flex items-center justify-between gap-2">
            <span className="text-body font-medium">
              {c.name} <span className="text-faint">({c.key})</span>
            </span>
            <Chip tone="accent">{fmtBand(c.band)}</Chip>
          </div>
          <p className="text-body text-muted">{c.commentVi}</p>
        </Card>
      ))}
    </div>
  )
}

// Điểm mạnh và việc cần làm để tăng band
function Feedback({ strengths, improve }: { strengths: string; improve: string }) {
  return (
    <div className="mt-2 space-y-2 text-body">
      <Card>
        <div className="mb-1 font-medium text-success">Điểm mạnh</div>
        <p className="whitespace-pre-line">{strengths}</p>
      </Card>
      <Card>
        <div className="mb-1 font-medium text-warning">Để tăng band</div>
        <p className="whitespace-pre-line">{improve}</p>
      </Card>
    </div>
  )
}

// Xem lại từng câu (bộ lọc do trang giữ để "Xem lại N câu sai" của Việc tiếp theo mở đúng bộ lọc)
function Review({
  items,
  filter,
  setFilter,
}: {
  items: ReviewItem[]
  filter: 'wrong' | 'all'
  setFilter: (f: 'wrong' | 'all') => void
}) {
  const wrong = items.filter((i) => !i.correct)
  const shown = filter === 'wrong' ? wrong : items
  return (
    <div className="space-y-2">
      <SectionTitle>Xem lại đáp án</SectionTitle>
      <Segmented
        value={filter}
        onChange={setFilter}
        options={[
          { value: 'wrong', label: `Câu sai (${wrong.length})` },
          { value: 'all', label: `Tất cả (${items.length})` },
        ]}
      />
      {shown.map((it) => (
        <Card key={it.n} className="space-y-2 text-body">
          <div className="flex flex-wrap items-center gap-2">
            {it.correct ? <CheckCircle2 className="size-4 text-success" /> : <XCircle className="size-4 text-danger" />}
            <span className="font-semibold">{it.n}.</span>
            <span
              className={cx(
                it.correct ? 'text-success' : 'text-danger line-through',
                !it.given && 'italic text-faint no-underline',
              )}
            >
              {it.given || '(bỏ trống)'}
            </span>
            {!it.correct && (
              <span>
                → <span className="font-medium text-success">{it.answers.join(' / ')}</span>
              </span>
            )}
          </div>
          {it.explanation && <p className="text-muted">{it.explanation}</p>}
          {(it.evidence || it.where) && (
            <blockquote className="flex gap-2 rounded-control bg-surface-2 p-2 text-caption">
              <Quote className="size-3.5 shrink-0 text-faint" />
              <span>
                {it.evidence || it.where}
                {it.evidence && it.where && <span className="block text-faint">{it.where}</span>}
              </span>
            </blockquote>
          )}
        </Card>
      ))}
      {!shown.length && <p className="px-1 text-body text-muted">Không sai câu nào – xuất sắc!</p>}
    </div>
  )
}

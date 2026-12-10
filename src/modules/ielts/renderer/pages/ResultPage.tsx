// Kết quả một phần: band, từng câu có đáp án và giải thích, phản hồi bốn tiêu chí
import { ArrowLeft, ArrowRight, CheckCircle2, Quote, XCircle } from 'lucide-react'
import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { Badge, Button, Card, cx, ErrorState, LoadingBlock, PageHeader, Section, Tabs } from '@/components/ui'
import { useFormat, useL } from '@/i18n'
import { useApi } from '@/lib/api'
import type { CriterionResult, ReviewItem, SectionResult } from '../../contract'
import { fmtBand, parseRunId, SKILL_META } from '../lib'

// Trang kết quả một phần
export default function ResultPage() {
  const { attemptId = '0' } = useParams()
  const id = Number(attemptId)
  const q = useApi('ielts:result', id > 0 ? { attemptId: id } : null, [id])
  if (q.error) return <ErrorState error={q.error} onRetry={q.reload} />
  if (!q.data || q.data.attemptId !== id)
    return (
      <div data-testid="page-ielts-result">
        <LoadingBlock rows={6} />
      </div>
    )
  return <Result r={q.data} />
}

// Nội dung kết quả
function Result({ r }: { r: SectionResult }) {
  const L = useL()
  const fmt = useFormat()
  const navigate = useNavigate()
  const run = parseRunId(r.mockId)
  const M = SKILL_META[r.skill]
  return (
    <div data-testid="page-ielts-result" className="mx-auto max-w-4xl">
      <Button
        variant="ghost"
        size="sm"
        icon={<ArrowLeft className="size-4" />}
        onClick={() => navigate('/ielts')}
        className="mb-2"
      >
        IELTS
      </Button>
      <PageHeader
        title={r.title}
        subtitle={`${L(M.en, M.vi)} · ${fmt.dateTime(r.createdAt)}`}
        icon={<M.icon />}
        actions={
          run && (
            <Button
              variant="primary"
              icon={<ArrowRight className="size-4" />}
              onClick={() => navigate(`/ielts/mock/${run.n}`)}
            >
              {L('Continue the mock test', 'Tiếp tục đề thi thử')}
            </Button>
          )
        }
      />
      <Card className="mb-6 flex flex-wrap items-center gap-6 p-5">
        <div>
          <div className="text-caption text-muted">{L('Band', 'Band')}</div>
          <div data-testid="ielts-band" className="font-display text-5xl font-semibold text-accent">
            {fmtBand(r.band)}
          </div>
        </div>
        {r.raw !== null && (
          <div>
            <div className="text-caption text-muted">{L('Correct', 'Số câu đúng')}</div>
            <div data-testid="ielts-raw" className="font-display text-3xl font-semibold">
              {r.raw}/{r.outOf}
            </div>
          </div>
        )}
        {r.reward && r.reward.xpGained > 0 && <Badge tone="success">+{r.reward.xpGained} XP</Badge>}
        <p className="min-w-60 flex-1 text-body text-muted">{r.note}</p>
      </Card>
      {r.review.length > 0 && <Review items={r.review} />}
      {r.writing?.map((t) => (
        <Section
          key={t.task}
          title={`${t.task === 'task2' ? 'Task 2' : 'Task 1'} · ${L('band', 'band')} ${fmtBand(t.band)} · ${t.words}/${t.minWords} ${L('words', 'từ')}`}
        >
          <Criteria list={t.criteria} />
          <Feedback strengths={t.strengthsVi} improve={t.improveVi} />
          {t.upgrades.length > 0 && (
            <Card className="mt-3 space-y-3 p-4 text-body">
              <div className="font-medium">{L('Sentence upgrades', 'Nâng cấp câu')}</div>
              {t.upgrades.map((u, i) => (
                <div key={i} className="space-y-1 border-t border-line pt-2 first:border-0 first:pt-0">
                  <p className="text-danger line-through decoration-danger/40">{u.original}</p>
                  <p className="text-success">{u.better}</p>
                  <p className="text-caption text-muted">{u.whyVi}</p>
                </div>
              ))}
            </Card>
          )}
        </Section>
      ))}
      {r.speaking && (
        <Section
          title={L(
            `Speaking criteria · ${r.speaking.transcriptWords} words spoken`,
            `Tiêu chí Nói · ${r.speaking.transcriptWords} từ đã nói`,
          )}
        >
          <Criteria list={r.speaking.criteria} />
          <Feedback strengths={r.speaking.strengthsVi} improve={r.speaking.improveVi} />
        </Section>
      )}
    </div>
  )
}

// Điểm bốn tiêu chí
function Criteria({ list }: { list: CriterionResult[] }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2" data-testid="ielts-criteria">
      {list.map((c) => (
        <Card key={c.key} className="space-y-1 p-4">
          <div className="flex items-center justify-between">
            <span className="text-body font-medium">
              {c.name} <span className="text-faint">({c.key})</span>
            </span>
            <Badge tone="accent">{fmtBand(c.band)}</Badge>
          </div>
          <p className="text-body text-muted">{c.commentVi}</p>
        </Card>
      ))}
    </div>
  )
}

// Điểm mạnh và việc cần cải thiện
function Feedback({ strengths, improve }: { strengths: string; improve: string }) {
  const L = useL()
  return (
    <div className="mt-3 grid gap-3 sm:grid-cols-2 text-body">
      <Card className="p-4">
        <div className="mb-1 font-medium text-success">{L('Strengths', 'Điểm mạnh')}</div>
        <p className="whitespace-pre-line">{strengths}</p>
      </Card>
      <Card className="p-4">
        <div className="mb-1 font-medium text-warning">{L('To raise the band', 'Để tăng band')}</div>
        <p className="whitespace-pre-line">{improve}</p>
      </Card>
    </div>
  )
}

// Xem lại từng câu
function Review({ items }: { items: ReviewItem[] }) {
  const L = useL()
  const [filter, setFilter] = useState<'wrong' | 'all'>('wrong')
  const wrong = items.filter((i) => !i.correct)
  const shown = filter === 'wrong' ? wrong : items
  return (
    <Section
      title={L('Answer review', 'Xem lại đáp án')}
      actions={
        <Tabs
          value={filter}
          onChange={setFilter}
          items={[
            { value: 'wrong', label: L('Wrong', 'Sai'), count: wrong.length },
            { value: 'all', label: L('All', 'Tất cả'), count: items.length },
          ]}
        />
      }
    >
      <div className="space-y-2" data-testid="ielts-review">
        {shown.map((it) => (
          <Card key={it.n} className="space-y-2 p-4 text-body">
            <div className="flex flex-wrap items-center gap-2">
              {it.correct ? (
                <CheckCircle2 className="size-4 text-success" />
              ) : (
                <XCircle className="size-4 text-danger" />
              )}
              <span className="font-semibold">{it.n}.</span>
              <span
                className={cx(
                  it.correct ? 'text-success' : 'text-danger line-through',
                  !it.given && 'italic text-faint no-underline',
                )}
              >
                {it.given || L('(blank)', '(bỏ trống)')}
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
                <span>{it.evidence || it.where}</span>
              </blockquote>
            )}
          </Card>
        ))}
        {!shown.length && (
          <p className="text-body text-muted">{L('No wrong answers – excellent!', 'Không sai câu nào – xuất sắc!')}</p>
        )}
      </div>
    </Section>
  )
}

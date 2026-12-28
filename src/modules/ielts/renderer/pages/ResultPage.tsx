// Kết quả một phần: band, từng câu có đáp án và giải thích, phản hồi bốn tiêu chí
import { CheckCircle2, ListChecks, Quote, XCircle } from 'lucide-react'
import { useRef, useState, type RefObject } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { NextStepCard, REVIEW_TEXT, ReviewNavigator, type ReviewState } from '@/components/learning'
import {
  BackLink,
  Badge,
  Button,
  Card,
  ErrorState,
  FilterChips,
  LoadingBlock,
  ScoreRing,
  Section,
  cx,
} from '@/components/ui'
import { useFormat, useL } from '@/i18n'
import { useApi } from '@/lib/api'
import type { CriterionResult, ReviewItem, SectionResult } from '../../contract'
import { bandTone, fmtBand, parseRunId, SKILL_META, SKILLS } from '../lib'
import { ieltsNextStep } from '../resultNext'
import { scrollBehavior } from '@/lib/motion'

// Trang kết quả một phần
export default function ResultPage() {
  const { attemptId = '0' } = useParams()
  const id = Number(attemptId)
  const q = useApi('ielts:result', id > 0 ? { attemptId: id } : null, [id])
  if (q.error) return <ErrorState backTo="/ielts" error={q.error} onRetry={q.reload} />
  if (!q.data || q.data.attemptId !== id)
    return (
      <div data-testid="page-ielts-result">
        <LoadingBlock rows={6} />
      </div>
    )
  return <Result r={q.data} />
}

// Màu số band giữa vòng, cùng tông với vòng
const BAND_TEXT: Record<string, string> = {
  success: 'text-success',
  warning: 'text-warning',
  danger: 'text-danger',
  neutral: 'text-text',
}

// Nội dung kết quả theo mẫu màn kết quả (PLAN 4.6, 5.6): band và một câu nhận xét → band từng phần của đề thi thử →
// một "Việc tiếp theo" → xem lại từng câu có lưới nhảy câu → nhận xét bốn tiêu chí
function Result({ r }: { r: SectionResult }) {
  const L = useL()
  const fmt = useFormat()
  const navigate = useNavigate()
  const overview = useApi('ielts:overview', undefined, [])
  const reviewRef = useRef<HTMLElement>(null)
  const [filter, setFilter] = useState<'wrong' | 'all'>('wrong')
  const run = parseRunId(r.mockId)
  const M = SKILL_META[r.skill]
  const o = overview.data
  const target = o?.target ?? 6.5
  const tone = bandTone(r.band, target)
  const gap = Math.max(0, target - r.band)
  const wrongN = r.review.filter((x) => !x.correct).length
  const next = o ? ieltsNextStep(r, o) : null
  // Band từng phần của lượt thi thử này (phần đã làm), band tổng khi đủ bốn phần
  const mockBands = run && o ? new Map(o.attempts.filter((a) => a.mockId === r.mockId).map((a) => [a.skill, a])) : null
  if (mockBands && !mockBands.has(r.skill))
    mockBands.set(r.skill, {
      id: r.attemptId,
      skill: r.skill,
      testId: r.testId,
      title: r.title,
      band: r.band,
      raw: r.raw,
      outOf: r.outOf,
      mockId: r.mockId,
      createdAt: r.createdAt,
    })
  const overall = run && o ? o.results.find((x) => x.mockId === r.mockId) : undefined

  const reviewWrong = () => {
    setFilter(wrongN ? 'wrong' : 'all')
    reviewRef.current?.scrollIntoView({ block: 'start' })
  }

  return (
    <div className="space-y-6" data-testid="page-ielts-result">
      <BackLink
        to={run ? `/ielts/mock/${run.n}` : '/ielts'}
        label={run ? L(`Mock test ${run.n}`, `Đề thi thử ${run.n}`) : 'IELTS'}
        className="mb-2"
      />

      <Card padding="lg">
        <div className="flex flex-wrap items-center gap-6">
          <ScoreRing pct={(r.band / 9) * 100} size={140} threshold={(target / 9) * 100} tone={tone}>
            <span className="text-caption text-muted">Band</span>
            <span
              className={cx('font-display text-display font-semibold tabular-nums', BAND_TEXT[tone])}
              data-testid="ielts-band"
            >
              {fmtBand(r.band)}
            </span>
          </ScoreRing>
          <div className="min-w-64 flex-1 space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={r.band >= target ? 'success' : 'warning'}>
                {r.band >= target ? L('Target reached', 'Đạt mục tiêu') : L('Below target', 'Chưa đạt mục tiêu')}
              </Badge>
              {r.reward && r.reward.xpGained > 0 && <Badge tone="success">+{r.reward.xpGained} XP</Badge>}
              <span className="text-caption text-muted">
                {L(M.en, M.vi)} · {fmt.dateTime(r.createdAt)}
              </span>
            </div>
            <h1 className="flex items-center gap-2 font-display text-title font-semibold">
              <M.icon className="size-6 shrink-0 text-accent" aria-hidden />
              <span className="min-w-0">{r.title}</span>
            </h1>
            <p className="text-body" data-testid="ielts-result-comment">
              {r.raw !== null && (
                <span data-testid="ielts-raw" className="font-semibold tabular-nums">
                  {L('Correct', 'Đúng')} {r.raw}/{r.outOf}.{' '}
                </span>
              )}
              {r.band >= target
                ? L(`At or above your target band ${fmtBand(target)}.`, `Bằng hoặc trên mục tiêu ${fmtBand(target)}.`)
                : L(
                    `Target ${fmtBand(target)} – ${fmtBand(gap)} band to go.`,
                    `Mục tiêu ${fmtBand(target)} – còn thiếu ${fmtBand(gap)} band.`,
                  )}
            </p>
            <p className="text-caption text-muted">{r.note}</p>
          </div>
        </div>
        {r.review.length > 0 && (
          <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-line pt-4">
            <Button icon={<ListChecks className="size-4" />} onClick={reviewWrong} data-testid="ielts-review-wrong">
              {wrongN ? REVIEW_TEXT.reviewWrong(wrongN) : REVIEW_TEXT.reviewAll}
            </Button>
          </div>
        )}
      </Card>

      {mockBands && (
        <Card padding="sm" className="flex flex-wrap items-center gap-x-6 gap-y-3" data-testid="ielts-mock-bands">
          <span className="text-body font-semibold">{L(`Mock test ${run?.n}`, `Đề thi thử ${run?.n}`)}</span>
          {SKILLS.map((s) => {
            const a = mockBands.get(s)
            const SM = SKILL_META[s]
            return (
              <span key={s} className="flex items-center gap-1.5 text-body">
                <SM.icon className="size-4 text-muted" aria-hidden />
                {L(SM.en, SM.vi)}
                {a ? (
                  <Badge tone={bandTone(a.band, target)}>{fmtBand(a.band)}</Badge>
                ) : (
                  <span className="text-caption text-muted">{L('not yet', 'chưa làm')}</span>
                )}
              </span>
            )
          })}
          {overall && (
            <span className="ml-auto flex items-center gap-2 text-body font-semibold">
              {L('Overall', 'Band tổng')}
              <span className="font-display text-subtitle text-accent tabular-nums">{fmtBand(overall.overall)}</span>
            </span>
          )}
        </Card>
      )}

      {next && (
        <NextStepCard
          kind={next.kind}
          eyebrow={L('Next step', 'Việc tiếp theo')}
          title={L(next.title.en, next.title.vi)}
          why={L(next.why.en, next.why.vi)}
          duration={next.minutes ? L(`${next.minutes} min`, `${next.minutes} phút`) : undefined}
          action={{
            label: L(next.action.en, next.action.vi),
            onClick: () => (next.to === null ? reviewWrong() : navigate(next.to)),
            disabled: !!next.blocked,
            disabledReason: next.blocked ? L(next.blocked.en, next.blocked.vi) : undefined,
            testId: 'ielts-next-action',
          }}
          links={next.links?.map((lk) => ({
            label: L(lk.label.en, lk.label.vi),
            onClick: () => navigate(lk.to),
            testId: lk.testId,
          }))}
          testId="ielts-next"
        />
      )}

      {r.review.length > 0 && <Review items={r.review} filter={filter} setFilter={setFilter} sectionRef={reviewRef} />}
      {r.writing?.map((t) => (
        <Section
          key={t.task}
          title={`${t.task === 'task2' ? 'Task 2' : 'Task 1'} · ${L('band', 'band')} ${fmtBand(t.band)} · ${t.words}/${t.minWords} ${L('words', 'từ')}`}
        >
          <Criteria list={t.criteria} />
          <Feedback strengths={t.strengthsVi} improve={t.improveVi} />
          {t.upgrades.length > 0 && (
            <Card className="mt-3 space-y-3 text-body" padding="sm">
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
        <Card key={c.key} className="space-y-1" padding="sm">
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
      <Card padding="sm">
        <div className="mb-1 font-medium text-success">{L('Strengths', 'Điểm mạnh')}</div>
        <p className="whitespace-pre-line">{strengths}</p>
      </Card>
      <Card padding="sm">
        <div className="mb-1 font-medium text-warning">{L('To raise the band', 'Để tăng band')}</div>
        <p className="whitespace-pre-line">{improve}</p>
      </Card>
    </div>
  )
}

// Xem lại từng câu: lưới nhảy câu (đúng/sai/bỏ trống) và bộ lọc Sai/Tất cả
function Review({
  items,
  filter,
  setFilter,
  sectionRef,
}: {
  items: ReviewItem[]
  filter: 'wrong' | 'all'
  setFilter: (f: 'wrong' | 'all') => void
  sectionRef: RefObject<HTMLElement | null>
}) {
  const L = useL()
  const [current, setCurrent] = useState<number | null>(null)
  const wrong = items.filter((i) => !i.correct)
  const shown = filter === 'wrong' ? wrong : items
  const stateOf = (it: ReviewItem): ReviewState => (it.correct ? 'correct' : it.given ? 'wrong' : 'skipped')
  const goTo = (j: number) => {
    const it = items[j]
    if (!it) return
    if (filter === 'wrong' && it.correct) setFilter('all')
    setCurrent(j)
    requestAnimationFrame(() =>
      document.getElementById(`ielts-review-${it.n}`)?.scrollIntoView({ block: 'start', behavior: scrollBehavior() }),
    )
  }
  return (
    <section ref={sectionRef} className="scroll-mt-4 space-y-3" aria-labelledby="ielts-review-title">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="ielts-review-title" className="text-subtitle font-semibold">
          {L('Answer review', 'Xem lại đáp án')}
        </h2>
        <FilterChips
          value={filter}
          onChange={setFilter}
          items={[
            { value: 'wrong', label: L('Wrong or blank', 'Sai/bỏ trống'), count: wrong.length },
            { value: 'all', label: L('All', 'Tất cả'), count: items.length },
          ]}
        />
      </div>
      <ReviewNavigator
        items={items.map((it) => ({ state: stateOf(it) }))}
        current={current}
        onGo={goTo}
        testIdPrefix="ielts"
      />
      <div className="space-y-2" data-testid="ielts-review">
        {shown.map((it) => (
          <div key={it.n} id={`ielts-review-${it.n}`} className="scroll-mt-4">
            <Card className="space-y-2 text-body" padding="sm">
              <div className="flex flex-wrap items-center gap-2">
                {it.correct ? (
                  <CheckCircle2 className="size-4 text-success" />
                ) : (
                  <XCircle className="size-4 text-danger" />
                )}
                <span className="font-semibold">
                  {L('Question', 'Câu')} {it.n}
                </span>
                <span
                  className={cx(
                    it.correct ? 'text-success' : 'text-danger line-through',
                    !it.given && 'text-muted italic no-underline',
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
                  <Quote className="size-3.5 shrink-0 text-muted" />
                  <span>{it.evidence || it.where}</span>
                </blockquote>
              )}
            </Card>
          </div>
        ))}
        {!shown.length && (
          <p className="text-body text-muted">{L('No wrong answers – excellent!', 'Không sai câu nào – xuất sắc!')}</p>
        )}
      </div>
    </section>
  )
}

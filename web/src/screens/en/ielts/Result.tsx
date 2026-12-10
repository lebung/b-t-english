// Kết quả một phần: band, số câu đúng, xem lại từng câu có đáp án và giải thích, bốn tiêu chí Viết/Nói
import { ArrowRight, CheckCircle2, Quote, XCircle } from 'lucide-react'
import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { usePageTitle } from '../../../components/Page'
import { Button, Card, Chip, cx, NotFoundState, SectionTitle, Segmented } from '../../../components/ui'
import {
  fmtBand,
  parseRunId,
  resultOf,
  type CriterionResult,
  type ReviewItem,
  type SectionResult,
} from '../../../lib/en-produce/ielts'
import { useApp } from '../../../store'
import { SKILL_META } from './shared'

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

function Result({ r }: { r: SectionResult }) {
  const navigate = useNavigate()
  const run = parseRunId(r.mockId)
  const M = SKILL_META[r.skill]
  return (
    <div className="space-y-3">
      <Card className="space-y-3">
        <div className="flex items-start gap-3">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-control bg-accent/15 text-accent">
            <M.icon className="size-5" />
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="font-semibold leading-snug">{r.title}</h2>
            <p className="text-caption text-muted">
              {M.vi} · {new Date(r.createdAt).toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' })}
            </p>
          </div>
        </div>
        <div className="flex items-end gap-6">
          <div>
            <div className="text-caption text-muted">Band</div>
            <div className="font-display text-5xl font-semibold text-accent">{fmtBand(r.band)}</div>
          </div>
          {r.raw !== null && (
            <div>
              <div className="text-caption text-muted">Số câu đúng</div>
              <div className="font-display text-3xl font-semibold">
                {r.raw}/{r.outOf}
              </div>
            </div>
          )}
        </div>
        <p className="text-caption text-muted">{r.note}</p>
      </Card>
      {run && (
        <Button
          variant="primary"
          size="lg"
          className="w-full"
          icon={<ArrowRight className="size-5" />}
          onClick={() => navigate(`/ielts/mock/${run.n}`)}
        >
          Tiếp tục đề thi thử {run.n}
        </Button>
      )}
      {r.review.length > 0 && <Review items={r.review} />}
      {r.writing?.map((t) => (
        <div key={t.task}>
          <SectionTitle>
            {t.task === 'task2' ? 'Task 2' : 'Task 1'} · band {fmtBand(t.band)} · {t.words}/{t.minWords} từ
          </SectionTitle>
          <Criteria list={t.criteria} />
          <Feedback strengths={t.strengthsVi} improve={t.improveVi} />
          {t.upgrades.length > 0 && (
            <Card className="mt-2 space-y-3 text-sm">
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
      <Button className="w-full" variant="secondary" onClick={() => navigate('/ielts')}>
        Về trang IELTS
      </Button>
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
            <span className="text-sm font-medium">
              {c.name} <span className="text-faint">({c.key})</span>
            </span>
            <Chip tone="accent">{fmtBand(c.band)}</Chip>
          </div>
          <p className="text-sm text-muted">{c.commentVi}</p>
        </Card>
      ))}
    </div>
  )
}

// Điểm mạnh và việc cần làm để tăng band
function Feedback({ strengths, improve }: { strengths: string; improve: string }) {
  return (
    <div className="mt-2 space-y-2 text-sm">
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

// Xem lại từng câu
function Review({ items }: { items: ReviewItem[] }) {
  const wrong = items.filter((i) => !i.correct)
  const [filter, setFilter] = useState<'wrong' | 'all'>(wrong.length ? 'wrong' : 'all')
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
        <Card key={it.n} className="space-y-2 text-sm">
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
      {!shown.length && <p className="px-1 text-sm text-muted">Không sai câu nào – xuất sắc!</p>}
    </div>
  )
}

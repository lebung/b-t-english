// Kết quả một bài thi thử Java (làm trên điện thoại hay máy tính): điểm, theo mảng, xem lại từng câu
import { CheckCircle2, CircleDashed, XCircle } from 'lucide-react'
import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { CERT_AREAS, CERT_EXAM } from '@modules/code/shared/cert'
import { Button, Card, Empty, ProgressBar, SectionTitle, Segmented, Stat, cx } from '../../components/ui'
import { BY_ID, sameIdx } from '../../lib/cert'
import { clock } from '../../lib/istqb'
import { CertAiHelp } from './CertAiHelp'
import { CertQuestionView, useCert } from './parts'

export default function CodeResult() {
  const { key = '' } = useParams()
  const { rows } = useCert()
  const [filter, setFilter] = useState<'all' | 'wrong'>('wrong')
  const r = rows.find((x) => x.key === key && x.content_ref.startsWith('mock:'))
  if (!r)
    return (
      <Empty
        action={
          <Link to="/code/history" className="font-semibold text-accent">
            Về lịch sử
          </Link>
        }
      >
        Không tìm thấy bài thi này (có thể chưa đồng bộ xong).
      </Empty>
    )
  const d = r.details as {
    ids?: string[]
    given?: Record<string, number[]>
    percent?: number
    passed?: boolean
    xp?: number
  }
  const review = (d.ids ?? [])
    .map((id) => BY_ID.get(id))
    .filter((q): q is NonNullable<typeof q> => !!q)
    .map((q) => {
      const given = d.given?.[q.id] ?? []
      return { q, given, ok: sameIdx(given, q.answers) }
    })
  const correct = review.filter((x) => x.ok).length
  const percent = d.percent ?? (review.length ? Math.round((correct / review.length) * 100) : 0)
  const passed = d.passed ?? percent >= CERT_EXAM.passPercent
  const byArea = CERT_AREAS.map((a) => {
    const inArea = review.filter((x) => x.q.area === a.id)
    return { ...a, correct: inArea.filter((x) => x.ok).length, total: inArea.length }
  }).filter((a) => a.total > 0)
  const list = review.filter((x) => filter === 'all' || !x.ok)

  return (
    <div className="space-y-3">
      <Card className={passed ? 'border-success/40' : 'border-danger/40'}>
        <div className="flex items-center gap-3">
          {passed ? <CheckCircle2 className="size-10 text-success" /> : <XCircle className="size-10 text-danger" />}
          <div>
            <div className="font-display text-3xl font-semibold">
              {percent}%
              <span className="ml-2 text-lg text-muted">
                {correct}/{review.length}
              </span>
            </div>
            <div className={cx('text-sm font-semibold', passed ? 'text-success' : 'text-danger')}>
              {passed ? 'Đạt' : 'Chưa đạt'} · cần {CERT_EXAM.passPercent}%
            </div>
          </div>
        </div>
        <div className="mt-3 grid grid-cols-3 gap-2">
          <Stat label="Thời gian" value={clock(r.duration_sec)} />
          <Stat label="XP" value={`+${d.xp ?? 0}`} />
          <Stat
            label="Ngày"
            value={new Date(r.created_at).toLocaleDateString('vi-VN', { day: 'numeric', month: 'numeric' })}
          />
        </div>
      </Card>

      <SectionTitle>Theo mảng</SectionTitle>
      <Card className="space-y-3">
        {byArea.map((a) => (
          <div key={a.id}>
            <div className="mb-1 flex justify-between gap-2 text-sm">
              <span className="truncate">{a.title}</span>
              <span className="shrink-0 font-mono text-muted">
                {a.correct}/{a.total}
              </span>
            </div>
            <ProgressBar
              value={a.correct / a.total}
              tone={a.correct / a.total >= CERT_EXAM.passPercent / 100 ? 'success' : 'warning'}
              mark={CERT_EXAM.passPercent / 100}
            />
          </div>
        ))}
      </Card>

      <SectionTitle>Xem lại</SectionTitle>
      <Segmented
        value={filter}
        onChange={setFilter}
        options={[
          { value: 'wrong', label: `Câu sai ${review.length - correct}` },
          { value: 'all', label: `Tất cả ${review.length}` },
        ]}
      />
      <div className="space-y-2">
        {list.map(({ q, given, ok }, n) => (
          <details key={q.id} className="group rounded-card border border-line bg-surface shadow-card">
            <summary className="flex cursor-pointer list-none items-start gap-3 p-3.5 [&::-webkit-details-marker]:hidden">
              {ok ? (
                <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-success" />
              ) : given.length ? (
                <XCircle className="mt-0.5 size-5 shrink-0 text-danger" />
              ) : (
                <CircleDashed className="mt-0.5 size-5 shrink-0 text-warning" />
              )}
              <div className="min-w-0 flex-1">
                <div className="text-caption text-muted">{filter === 'all' ? `Câu ${n + 1}` : q.objective}</div>
                <p className="line-clamp-2 text-sm group-open:hidden">{q.question}</p>
              </div>
            </summary>
            <div className="space-y-3 border-t border-line px-3.5 pb-3.5 pt-3">
              <CertQuestionView q={q} given={given} checked />
              {!ok && <CertAiHelp q={q} given={given} />}
            </div>
          </details>
        ))}
        {list.length === 0 && <Empty>Không có câu sai nào. Tuyệt vời!</Empty>}
      </div>
      <Link to="/code/mock" className="block">
        <Button variant="primary" className="w-full">
          Thi thử lần nữa
        </Button>
      </Link>
    </div>
  )
}

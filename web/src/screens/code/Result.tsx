// Kết quả một bài thi thử Java (làm trên điện thoại hay máy tính). Cùng thứ tự với ISTQB (PLAN UX 2.6, 5.2):
// thẻ điểm "đúng/tổng" + %, "cần 34/50", một câu nhận xét, so với lần trước, thanh Đúng · Sai · Bỏ trống
// → nút chính "Xem lại N câu sai" → xem lại từng câu (lưới, lọc Sai / Tất cả) → Theo mảng → Bước tiếp theo.
import { Repeat, Target } from 'lucide-react'
import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { CERT_AREAS, CERT_EXAM } from '@modules/code/shared/cert'
import { RESULT_TEXT } from '@shared/istqbResult'
import { Button, buttonClass, Card, Chip, cx, NotFoundState, ProgressBar, SectionTitle } from '../../components/ui'
import { BY_ID, mockSummary, passNeed, sameIdx } from '../../lib/cert'
import { clock } from '../../lib/istqb'
import { CertAiHelp } from './CertAiHelp'
import { CertReview, CertScoreCard, useCert, type CertReviewItem } from './parts'

export default function CodeResult() {
  const { key = '' } = useParams()
  const { rows, mocks } = useCert()
  const [jump, setJump] = useState<{ i: number; n: number } | null>(null)
  const r = rows.find((x) => x.key === key && x.content_ref.startsWith('mock:'))
  if (!r)
    return (
      <NotFoundState
        title="Không tìm thấy bài thi"
        message="Có thể bài chưa đồng bộ về máy này. Khi có mạng, bài sẽ tự hiện trong lịch sử."
        backTo="/code/history"
        backLabel="Về lịch sử"
      />
    )
  const d = r.details as {
    ids?: string[]
    given?: Record<string, number[]>
    percent?: number
    passed?: boolean
    xp?: number
  }
  const items: CertReviewItem[] = (d.ids ?? [])
    .map((id) => BY_ID.get(id))
    .filter((q): q is NonNullable<typeof q> => !!q)
    .map((q) => {
      const given = d.given?.[q.id] ?? []
      return { q, given, state: sameIdx(given, q.answers) ? 'correct' : given.length ? 'wrong' : 'skipped' }
    })
  const correct = items.filter((x) => x.state === 'correct').length
  const wrong = items.filter((x) => x.state === 'wrong').length
  const skipped = items.length - correct - wrong
  const notCorrect = wrong + skipped
  const percent = d.percent ?? (items.length ? Math.round((correct / items.length) * 100) : 0)
  const passed = d.passed ?? percent >= CERT_EXAM.passPercent
  const firstWrong = items.findIndex((x) => x.state !== 'correct')
  // So với lần thi thử trước (danh sách mới nhất trước)
  const at = mocks.findIndex((m) => m.key === key)
  const prev = at >= 0 ? mocks[at + 1] : undefined
  const delta = prev ? correct - prev.correct : 0
  const byArea = CERT_AREAS.map((a) => {
    const inArea = items.filter((x) => x.q.area === a.id)
    return { ...a, correct: inArea.filter((x) => x.state === 'correct').length, total: inArea.length }
  }).filter((a) => a.total > 0)
  // Mảng yếu nhất của bài này: "Luyện mảng yếu nhất" ở Bước tiếp theo
  const weakest = [...byArea].sort((a, b) => a.correct / a.total - b.correct / b.total)[0]

  return (
    <div className="space-y-3">
      <CertScoreCard
        correct={correct}
        wrong={wrong}
        skipped={skipped}
        graded={{ passed, need: passNeed(items.length) }}
        summary={mockSummary(correct, items.length, passed)}
        chips={
          <>
            <Chip>{new Date(r.created_at).toLocaleDateString('vi-VN', { day: 'numeric', month: 'numeric' })}</Chip>
            <Chip>{clock(r.duration_sec)}</Chip>
            {(d.xp ?? 0) > 0 && <Chip tone="success">+{d.xp} XP</Chip>}
          </>
        }
      >
        {prev && (
          <p
            className={cx(
              'mt-2 rounded-control px-2.5 py-1.5 text-body font-medium',
              delta > 0
                ? 'bg-success/10 text-success'
                : delta < 0
                  ? 'bg-warning/10 text-warning'
                  : 'bg-surface-2 text-muted',
            )}
            data-testid="code-compare"
          >
            {delta > 0
              ? `Hơn lần trước ${delta} câu (lần trước ${prev.correct}/${prev.total}).`
              : delta < 0
                ? `Kém lần trước ${-delta} câu (lần trước ${prev.correct}/${prev.total}).`
                : `Bằng lần trước (${prev.correct}/${prev.total}).`}
          </p>
        )}
        {notCorrect > 0 && (
          <Button
            variant="primary"
            className="mt-3 w-full"
            onClick={() => setJump({ i: firstWrong, n: Date.now() })}
            data-testid="code-review-wrong"
          >
            {RESULT_TEXT.reviewWrong(notCorrect)}
          </Button>
        )}
      </CertScoreCard>

      <SectionTitle>{RESULT_TEXT.reviewTitle}</SectionTitle>
      <CertReview items={items} jump={jump} aiHelp={(it) => <CertAiHelp q={it.q} given={it.given} />} />

      <SectionTitle>Theo mảng</SectionTitle>
      <Card className="space-y-3">
        {byArea.map((a) => (
          <div key={a.id}>
            <div className="mb-1 flex justify-between gap-2 text-body">
              <span className="min-w-0 break-words">{a.title}</span>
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
        <p className="text-caption text-muted">Vạch dọc là mức đạt {CERT_EXAM.passPercent}%.</p>
      </Card>

      <SectionTitle>{RESULT_TEXT.nextTitle}</SectionTitle>
      <div className="grid grid-cols-2 gap-2" data-testid="code-next-steps">
        {weakest && weakest.correct < weakest.total && (
          <Link to={`/code/practice?area=${weakest.id}`} className={cx(buttonClass('secondary'), 'min-w-0 gap-1.5')}>
            <Target className="size-4" />
            <span className="truncate">Luyện mảng yếu</span>
          </Link>
        )}
        <Link to="/code/mock" className={cx(buttonClass(notCorrect ? 'secondary' : 'primary'), 'min-w-0 gap-1.5')}>
          <Repeat className="size-4" />
          <span className="truncate">Thi thử lần nữa</span>
        </Link>
      </div>
      {weakest && weakest.correct < weakest.total && (
        <p className="text-caption text-muted">Mảng yếu nhất của bài này: {weakest.title}.</p>
      )}
    </div>
  )
}

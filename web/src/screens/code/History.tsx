// Lịch sử luyện thi Java: các bài thi thử (mọi máy) và kết quả luyện theo mảng
import { Timer } from 'lucide-react'
import { Link } from 'react-router-dom'
import { CERT_EXAM } from '@modules/code/shared/cert'
import { buttonClass, Card, Chip, Empty, ListCard, ProgressBar, RowLink, SectionTitle } from '../../components/ui'
import { clock } from '../../lib/istqb'
import { useCert } from './parts'

export default function CodeHistory() {
  const { mocks, areas, rows } = useCert()
  const practiced = rows.filter((r) => r.content_ref.startsWith('q:')).length
  return (
    <div className="space-y-3">
      <SectionTitle>Thi thử</SectionTitle>
      {mocks.length === 0 ? (
        <Empty
          icon={<Timer className="size-8" />}
          primary={
            <Link to="/code/mock" className={buttonClass('primary')}>
              Làm bài thi thử đầu tiên
            </Link>
          }
        >
          Chưa có bài thi thử nào. Bài làm trên mọi thiết bị đều hiện ở đây.
        </Empty>
      ) : (
        <ListCard>
          {mocks.map((m) => (
            <RowLink
              key={m.key}
              to={`/code/result/${encodeURIComponent(m.key)}`}
              right={<Chip tone={m.passed ? 'success' : 'danger'}>{m.percent}%</Chip>}
            >
              <div className="text-sm font-semibold">
                {m.correct}/{m.total} câu · {m.passed ? 'Đạt' : 'Chưa đạt'}
              </div>
              <div className="text-caption text-faint">
                {new Date(m.createdAt).toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' })} ·{' '}
                {clock(m.seconds)}
              </div>
            </RowLink>
          ))}
        </ListCard>
      )}

      <SectionTitle action={<span className="text-caption text-faint">{practiced} lượt trả lời</span>}>
        Luyện theo mảng
      </SectionTitle>
      <Card className="space-y-3">
        {areas.map((a) => (
          <div key={a.id}>
            <div className="mb-1 flex justify-between gap-2 text-sm">
              <span className="truncate">{a.title}</span>
              <span className="shrink-0 font-mono text-caption text-muted">
                {a.correct}/{a.answered} đúng · {a.answered}/{a.questions}
              </span>
            </div>
            <ProgressBar
              value={a.accuracy ?? 0}
              tone={a.accuracy === null ? 'accent' : a.accuracy >= CERT_EXAM.passPercent / 100 ? 'success' : 'warning'}
              mark={CERT_EXAM.passPercent / 100}
            />
          </div>
        ))}
        <p className="text-caption text-faint">
          Tỷ lệ đúng tính theo lần trả lời gần nhất của mỗi câu; vạch dọc là mức đạt 68%.
        </p>
      </Card>
    </div>
  )
}

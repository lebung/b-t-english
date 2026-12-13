// Lịch sử luyện thi Java: các bài thi thử (mọi máy) và kết quả luyện theo mảng
import { Timer } from 'lucide-react'
import { Link } from 'react-router-dom'
import { CERT_EXAM } from '@modules/code/shared/cert'
import { buttonClass, Chip, Empty, ListCard, ProgressBar, RowLink, SectionTitle } from '../../components/ui'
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
              <div className="text-body font-semibold">
                {m.correct}/{m.total} câu · {m.passed ? 'Đạt' : 'Chưa đạt'}
              </div>
              <div className="text-caption text-muted">
                {new Date(m.createdAt).toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' })} ·{' '}
                {clock(m.seconds)}
              </div>
            </RowLink>
          ))}
        </ListCard>
      )}

      <SectionTitle action={<span className="text-caption text-muted">{practiced} lượt trả lời</span>}>
        Luyện theo mảng
      </SectionTitle>
      {/* Cùng một kiểu hàng mảng (PLAN 5.2, p-code-14): thanh là độ phủ (đã làm/tổng), tỷ lệ đúng là con số có màu;
          chạm một mảng thì mở Luyện tập với mảng đó đã chọn */}
      <ListCard>
        {areas.map((a) => (
          <RowLink
            key={a.id}
            to={`/code/practice?area=${a.id}`}
            right={
              a.accuracy === null ? (
                <Chip>Chưa làm</Chip>
              ) : (
                <Chip tone={a.accuracy >= CERT_EXAM.passPercent / 100 ? 'success' : 'warning'}>
                  {Math.round(a.accuracy * 100)}% đúng
                </Chip>
              )
            }
          >
            <div className="break-words text-body font-semibold">{a.title}</div>
            <ProgressBar value={a.answered / Math.max(1, a.questions)} className="mt-1.5" />
            <div className="mt-1 text-caption text-muted">
              {a.answered
                ? `${a.answered}/${a.questions} câu đã làm · đúng ${a.correct}`
                : `${a.questions} câu chưa làm`}
            </div>
          </RowLink>
        ))}
      </ListCard>
      <p className="text-caption text-muted">
        Thanh là số câu đã làm; tỷ lệ đúng tính theo lần trả lời gần nhất của mỗi câu, đạt từ {CERT_EXAM.passPercent}%.
      </p>
    </div>
  )
}

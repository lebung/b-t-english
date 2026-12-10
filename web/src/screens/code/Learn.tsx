// Danh sách bài học luyện thi Java theo mảng (thứ tự học)
import { CheckCircle2, Circle } from 'lucide-react'
import { Card, RowLink } from '../../components/ui'
import { useCert } from './parts'

export default function CodeLearn() {
  const { areas } = useCert()
  return (
    <div className="space-y-3">
      <p className="px-1 text-sm text-muted">
        11 bài theo các mảng của đề 1Z0-830. Đọc xong một bài được 20 XP lập trình, sau đó luyện câu hỏi của mảng đó.
      </p>
      <Card className="divide-y divide-line p-0">
        {areas.map((a, i) => (
          <RowLink
            key={a.id}
            to={`/code/learn/${a.id}`}
            right={
              a.lessonRead ? (
                <CheckCircle2 className="size-5 shrink-0 text-success" aria-label="Đã học" />
              ) : (
                <Circle className="size-5 shrink-0 text-faint" aria-label="Chưa học" />
              )
            }
          >
            <div className="text-caption text-faint">Bài {i + 1}</div>
            <div className="text-body font-semibold">{a.title}</div>
            <div className="truncate text-caption text-muted">
              {a.titleEn} · {a.questions} câu
            </div>
          </RowLink>
        ))}
      </Card>
    </div>
  )
}

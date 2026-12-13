// Danh sách bài học luyện thi Java theo mảng (thứ tự học); bài đọc dở gần nhất trên máy này đứng đầu (PLAN UX 5.4)
import { BookOpenText, CheckCircle2, Circle } from 'lucide-react'
import { useMemo } from 'react'
import { latestResume, parseSpots, readingStoreKey, resumeText } from '@shared/reading'
import { ListCard, RowLink } from '../../components/ui'
import { kv, useApp } from '../../store'
import { CERT_READING_SCOPE, useCert } from './parts'

export default function CodeLearn() {
  const { areas } = useCert()
  const userId = useApp((s) => s.userId)
  const resume = useMemo(() => latestResume(parseSpots(kv.get(readingStoreKey(userId))), CERT_READING_SCOPE), [userId])
  const resumeArea = resume ? areas.find((a) => a.id === resume.id) : undefined
  return (
    <div className="space-y-3">
      {resume && resumeArea && (
        <ListCard>
          <RowLink to={`/code/learn/${resumeArea.id}`}>
            <div className="flex items-start gap-2.5" data-testid="code-learn-resume">
              <BookOpenText className="mt-0.5 size-5 shrink-0 text-accent" />
              <div className="min-w-0 flex-1">
                <div className="text-caption font-semibold text-accent">Đọc tiếp</div>
                <div className="text-body font-semibold">{resumeArea.title}</div>
                <div className="text-caption text-muted">{resumeText(resume.spot)}</div>
              </div>
            </div>
          </RowLink>
        </ListCard>
      )}
      <p className="px-1 text-body text-muted">
        11 bài theo các mảng của đề 1Z0-830. Đọc xong một bài được 20 XP lập trình, sau đó luyện câu hỏi của mảng đó.
      </p>
      <ListCard>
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
      </ListCard>
    </div>
  )
}

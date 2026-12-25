// Câu trả lời của gia sư ISTQB, dùng ở trang gia sư và hội thoại của từng câu hỏi
import { BookA, GraduationCap } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { Card } from '@/components/ui'
import { Markdown } from '../../../code/renderer/components/Markdown'
import type { TutorMessage } from '../../shared/tutor'

// Một câu trả lời của gia sư kèm nguồn
export function TutorAnswer({ m }: { m: TutorMessage }) {
  const navigate = useNavigate()
  return (
    <Card className="space-y-3" data-testid="istqb-tutor-answer">
      <Markdown text={m.text} className="space-y-2 text-body-lg leading-relaxed" />
      {m.followUp && (
        <p className="rounded-control bg-accent/10 p-3 text-body" data-testid="istqb-tutor-followup">
          <b>Tự kiểm tra:</b> {m.followUp.replace(/^Tự kiểm tra:\s*/i, '')}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-1.5 border-t border-line pt-2 text-caption">
        {m.refs.map((lo) => (
          <button
            key={lo}
            type="button"
            onClick={() => navigate(`/istqb/learn/${lo}`)}
            className="inline-flex items-center gap-1 rounded-control border border-line px-2 py-0.5 hover:border-accent"
            title="Mở bài học của LO này"
          >
            <GraduationCap className="size-3" /> {lo}
          </button>
        ))}
        {m.terms.map((t) => (
          <span
            key={t}
            className="inline-flex items-center gap-1 rounded-control border border-line px-2 py-0.5"
            lang="en"
          >
            <BookA className="size-3" /> {t}
          </span>
        ))}
        <span className="ml-auto text-faint">
          {m.source === 'ai'
            ? `AI (${m.provider}/${m.model}) dựa trên syllabus, bài học và Glossary`
            : 'Trả lời từ tài liệu có sẵn (chưa dùng AI – thêm khóa AI trong Cài đặt để hỏi tự do hơn)'}
        </span>
      </div>
    </Card>
  )
}

// Lời người học trong hội thoại
export function LearnerBubble({ text }: { text: string }) {
  return (
    <div className="flex justify-end">
      <p className="max-w-[80%] rounded-card bg-accent px-4 py-2 text-body-lg whitespace-pre-wrap text-accent-ink">
        {text}
      </p>
    </div>
  )
}

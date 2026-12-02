// Vietnamese lessons, one per CTFL v4.0.1 Learning Objective, grouped by chapter with the learner's current mastery
// band, so a weak LO leads straight to its lesson.
import { ArrowLeft, GraduationCap } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Badge, Button, Card, ErrorState, LoadingBlock, PageHeader, Section, Select } from '@/components/ui'
import { useApi } from '@/lib/api'
import type { MasteryBand } from '../../shared/analysis'
import { BandBadge } from '../components/common'

const CHAPTER_VI: Record<number, string> = {
  1: 'Cơ bản về kiểm thử',
  2: 'Kiểm thử trong vòng đời phát triển phần mềm',
  3: 'Kiểm thử tĩnh',
  4: 'Phân tích và thiết kế kiểm thử',
  5: 'Quản lý các hoạt động kiểm thử',
  6: 'Công cụ kiểm thử',
}

export default function IstqbLearnPage() {
  const navigate = useNavigate()
  const { data, error, reload } = useApi('istqb:lessons', undefined, [])
  const [chapter, setChapter] = useState(0)

  if (error) return <ErrorState error={error} onRetry={() => void reload()} />
  if (!data) return <LoadingBlock rows={5} />

  const chapters = [1, 2, 3, 4, 5, 6].filter((c) => !chapter || c === chapter)
  return (
    <div className="mx-auto max-w-5xl" data-testid="page-istqb-learn">
      <Button variant="ghost" size="sm" icon={<ArrowLeft className="size-4" />} onClick={() => navigate('/istqb')}>
        ISTQB
      </Button>
      <PageHeader
        icon={<GraduationCap />}
        title="Bài học theo Learning Objective"
        subtitle="Mỗi LO của CTFL v4.0.1 có một bài tóm tắt tiếng Việt, bẫy thường gặp và thuật ngữ liên quan. Bài học là tài liệu ôn của B&T, không thay thế syllabus chính thức."
        actions={
          <Select
            value={chapter}
            onChange={(e) => setChapter(Number(e.target.value))}
            aria-label="Chương"
            className="w-44"
          >
            <option value={0}>Mọi chương</option>
            {[1, 2, 3, 4, 5, 6].map((c) => (
              <option key={c} value={c}>
                Chương {c}
              </option>
            ))}
          </Select>
        }
      />
      {chapters.map((c) => (
        <Section key={c} title={`Chương ${c} – ${CHAPTER_VI[c]}`}>
          <div className="grid gap-3 md:grid-cols-2">
            {data
              .filter((l) => l.chapter === c)
              .map((l) => (
                <Card
                  key={l.lo}
                  className="p-4"
                  onClick={() => navigate(`/istqb/learn/${l.lo}`)}
                  data-testid={`istqb-lesson-${l.lo}`}
                >
                  <div className="mb-1 flex flex-wrap items-center gap-2">
                    <Badge>{l.lo}</Badge>
                    <Badge tone="info">K{l.k}</Badge>
                    {l.band ? (
                      <BandBadge band={l.band as MasteryBand} />
                    ) : (
                      <span className="text-xs text-faint">chưa làm câu nào</span>
                    )}
                  </div>
                  <p className="font-semibold">{l.titleVi}</p>
                  {l.summaryVi && <p className="mt-1 line-clamp-2 text-sm text-muted">{l.summaryVi}</p>}
                </Card>
              ))}
          </div>
        </Section>
      ))}
    </div>
  )
}

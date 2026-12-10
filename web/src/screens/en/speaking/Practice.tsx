// Một đề nói: chọn màn luyện theo loại (như desktop PracticePage) và liệt kê các lượt gần đây
import { Mic } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { usePageTitle } from '../../../components/Page'
import { Card, Chip, Empty, SectionTitle } from '../../../components/ui'
import { KIND_LABEL, kindOf } from '../../../lib/en-produce/speaking'
import { usePrompts, useSessions } from './actions'
import CueCard from './CueCard'
import Roleplay from './Roleplay'
import Scenario from './Scenario'
import Sentence from './Sentence'

export default function Practice() {
  const { id = '' } = useParams()
  const prompt = usePrompts().find((p) => p.id === id) ?? null
  usePageTitle(prompt?.title ?? 'Luyện nói', { focus: true, back: '/speaking' })
  const recent = useSessions()
    .filter((s) => s.promptId === id)
    .slice(0, 10)

  if (!prompt)
    return (
      <Empty
        icon={<Mic className="size-8" />}
        action={
          <Link to="/speaking" className="text-sm text-accent underline">
            Về Phòng nói
          </Link>
        }
      >
        Không tìm thấy bài luyện này.
      </Empty>
    )

  return (
    <div className="space-y-3 pb-4">
      <header>
        <div className="mb-1 flex flex-wrap items-center gap-1">
          <Chip tone="accent">{prompt.cefr}</Chip>
          <Chip>{KIND_LABEL[kindOf(prompt)]}</Chip>
          {prompt.source === 'cadence' && <Chip>Cadence (MIT)</Chip>}
        </div>
        <p className="text-sm text-muted">{prompt.scenario?.summary ?? prompt.instructionsVi}</p>
      </header>

      {prompt.scenario ? (
        <Scenario key={prompt.id} prompt={prompt} scenario={prompt.scenario} />
      ) : prompt.kind === 'shadowing' || prompt.kind === 'repeat' ? (
        <Sentence key={prompt.id} prompt={prompt} />
      ) : prompt.kind === 'roleplay' || prompt.kind === 'real-world' ? (
        <Roleplay key={prompt.id} prompt={prompt} />
      ) : (
        <CueCard key={prompt.id} prompt={prompt} />
      )}

      {recent.length > 0 && (
        <>
          <SectionTitle
            action={
              <Link to="/speaking/history" className="text-caption text-accent">
                Tất cả
              </Link>
            }
          >
            Các lượt gần đây
          </SectionTitle>
          <Card className="divide-y divide-line p-0">
            {recent.map((s) => (
              <div key={s.key} className="flex items-center gap-3 px-4 py-2.5 text-sm">
                <span className="w-20 shrink-0 text-caption text-muted">
                  {new Date(s.createdAt).toLocaleDateString('vi-VN', { day: 'numeric', month: 'numeric' })}{' '}
                  {new Date(s.createdAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}
                </span>
                <span className="min-w-0 flex-1 truncate">
                  {s.transcript || <span className="text-faint">(chưa có chữ nhận dạng)</span>}
                </span>
                <span className="shrink-0 font-semibold tabular-nums">
                  {s.measured.wordAccuracy !== null
                    ? `${Math.round(s.measured.wordAccuracy * 100)}%`
                    : (s.feedback?.cefrEstimate ?? `${s.measured.speakingSec}s`)}
                </span>
              </div>
            ))}
          </Card>
        </>
      )}
    </div>
  )
}

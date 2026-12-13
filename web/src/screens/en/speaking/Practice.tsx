// Một đề nói: chọn màn luyện theo loại (như desktop PracticePage) và liệt kê các lượt gần đây
import { Link, useParams } from 'react-router-dom'
import { scenarioSummary, speakingTitle } from '@shared/roomText'
import { usePageTitle } from '../../../components/Page'
import { Chip, ListCard, NotFoundState, SectionTitle } from '../../../components/ui'
import { KIND_LABEL, kindOf } from '../../../lib/en-produce/speaking'
import { usePrompts, useSessions } from './actions'
import CueCard from './CueCard'
import Roleplay from './Roleplay'
import Scenario from './Scenario'
import Sentence from './Sentence'

export default function Practice() {
  const { id = '' } = useParams()
  const prompt = usePrompts().find((p) => p.id === id) ?? null
  usePageTitle(prompt ? speakingTitle(prompt.title) : 'Luyện nói', { focus: true, back: '/speaking' })
  const recent = useSessions()
    .filter((s) => s.promptId === id)
    .slice(0, 10)

  if (!prompt) return <NotFoundState backTo="/speaking" backLabel="Về Phòng nói" />

  return (
    <div className="space-y-3 pb-4">
      <header>
        <div className="mb-1 flex flex-wrap items-center gap-1">
          <Chip tone="accent">{prompt.cefr}</Chip>
          <Chip>{KIND_LABEL[kindOf(prompt)]}</Chip>
        </div>
        <p className="text-body text-muted">{prompt.scenario ? scenarioSummary(prompt.id, prompt.scenario.summary) : prompt.instructionsVi}</p>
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
              <Link to="/speaking/history" className="tap-target text-caption text-accent">
                Tất cả
              </Link>
            }
          >
            Các lượt gần đây
          </SectionTitle>
          <ListCard>
            {recent.map((s) => (
              <div key={s.key} className="flex items-center gap-3 px-4 py-2.5 text-body">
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
          </ListCard>
        </>
      )}
      {prompt.source === 'cadence' && (
        <p className="px-1 text-caption text-muted">Kịch bản hội thoại chuyển thể từ Cadence (MIT).</p>
      )}
    </div>
  )
}

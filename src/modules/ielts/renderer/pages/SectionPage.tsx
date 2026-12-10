// Làm một phần thi (riêng hoặc trong mock ?mock=<id>), nộp lên main chấm rồi mở kết quả
import { useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { BackLink, ErrorState, LoadingBlock, OfflineNote } from '@/components/ui'
import { useL } from '@/i18n'
import { api, toApiError, useApi, type ApiError } from '@/lib/api'
import { useApp } from '@/lib/store'
import type { IeltsSkill, SectionResult } from '../../contract'
import { ObjectiveRunner } from '../components/ObjectiveRunner'
import { SpeakingRunner } from '../components/SpeakingRunner'
import { clearWritingDraft, WritingRunner } from '../components/WritingRunner'
import { parseRunId } from '../lib'

const SKILL_SET = new Set<IeltsSkill>(['listening', 'reading', 'writing', 'speaking'])

// Trang làm một phần thi
export default function SectionPage() {
  const { skill: rawSkill = '', id = '' } = useParams()
  const [params] = useSearchParams()
  const L = useL()
  const navigate = useNavigate()
  const pushReward = useApp((s) => s.pushReward)
  const refreshGame = useApp((s) => s.refreshGame)
  const skill = (SKILL_SET.has(rawSkill as IeltsSkill) ? rawSkill : 'reading') as IeltsSkill
  const mockId = params.get('mock')
  const run = parseRunId(mockId)
  const task2 = params.get('task2') ?? undefined
  const view = useApi('ielts:section', { skill, id, task2, format: run?.format ?? 'academic' }, [skill, id, task2])
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<ApiError | null>(null)
  const back = () => navigate(run ? `/ielts/mock/${run.n}` : '/ielts')

  const finish = async (p: Promise<SectionResult>, after?: () => void) => {
    if (submitting) return
    setSubmitting(true)
    setError(null)
    try {
      const res = await p
      after?.()
      if (res.reward && res.reward.xpGained > 0) pushReward(res.reward)
      void refreshGame()
      navigate(`/ielts/result/${res.attemptId}`, { replace: true })
    } catch (e) {
      setError(toApiError(e))
      setSubmitting(false)
    }
  }

  const header = (
    <BackLink
      onClick={back}
      label={run ? L(`Mock test ${run.n}`, `Đề thi thử ${run.n}`) : L('IELTS', 'IELTS')}
      className="mb-2"
    />
  )
  if (view.error)
    return (
      <div data-testid="page-ielts-test">
        {header}
        <ErrorState backTo="/ielts" error={view.error} onRetry={view.reload} />
      </div>
    )
  const v = view.data
  if (!v || v.skill !== skill)
    return (
      <div data-testid="page-ielts-test">
        <LoadingBlock rows={8} />
      </div>
    )
  const mock = mockId && run ? mockId : null
  return (
    <div data-testid="page-ielts-test">
      {header}
      {error && (
        <div className="mb-3">
          <ErrorState error={error} />
        </div>
      )}
      {v.skill === 'writing' && (
        <OfflineNote className="mb-3">
          {L(
            'You can keep writing – your draft is saved on this computer. Banding by AI needs the internet.',
            'Bạn vẫn viết được – bài nháp được lưu trên máy. Chấm band bằng AI cần mạng.',
          )}
        </OfflineNote>
      )}
      {v.skill === 'speaking' && (
        <OfflineNote className="mb-3">
          {L(
            'Transcribing your answers and banding need the internet. Try this part when you are back online.',
            'Chép lời câu trả lời và chấm band cần mạng. Hãy làm phần này khi có mạng.',
          )}
        </OfflineNote>
      )}
      {v.skill === 'listening' || v.skill === 'reading' ? (
        <ObjectiveRunner
          view={v}
          mockId={mock}
          submitting={submitting}
          onSubmit={(answers, seconds) =>
            void finish(
              api('ielts:submitObjective', {
                skill: v.skill,
                id: v.id,
                answers: Object.fromEntries(
                  Object.entries(answers)
                    .filter(([, a]) => a.trim())
                    .map(([n, a]) => [n, a.slice(0, 120)]),
                ),
                seconds,
                mockId: mock,
              }),
            )
          }
        />
      ) : v.skill === 'writing' ? (
        <WritingRunner
          view={v}
          submitting={submitting}
          onSubmit={(texts, seconds) => {
            const t1 = v.tasks.find((t) => t.task !== 'task2')
            const t2 = v.tasks.find((t) => t.task === 'task2')
            if (!t1 || !t2) return
            void finish(
              api('ielts:submitWriting', {
                format: v.format,
                task1: { id: t1.id, text: (texts[t1.id] ?? '').slice(0, 12_000) },
                task2: { id: t2.id, text: (texts[t2.id] ?? '').slice(0, 16_000) },
                seconds,
                mockId: mock,
              }),
              () => clearWritingDraft(v),
            )
          }}
        />
      ) : (
        <SpeakingRunner
          view={v}
          submitting={submitting}
          onSubmit={(answers, seconds) =>
            void finish(api('ielts:submitSpeaking', { id: v.id, answers: answers.slice(0, 30), seconds, mockId: mock }))
          }
        />
      )}
    </div>
  )
}

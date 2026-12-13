// Làm một phần thi (riêng hoặc trong đề thi thử ?mock=<id>) ở chế độ tập trung; chấm trên máy (Nghe/Đọc)
// hoặc bằng AI (Viết/Nói), lưu lesson_attempts + XP như desktop rồi mở trang kết quả
import { useMemo, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { z } from 'zod'
import { usePageTitle } from '../../../components/Page'
import { NeedsNetworkNotice, NotFoundState, Notice } from '../../../components/ui'
import { aiErrorText, askAi } from '../../../lib/ai'
import {
  gradeObjective,
  IeltsError,
  parseRunId,
  saveRows,
  sectionView,
  speakingDraft,
  writingAiInput,
  writingDraft,
  type Draft,
  type IeltsPack,
  type IeltsSkill,
  type SectionView,
  type SpokenAnswer,
} from '../../../lib/en-produce/ielts'
import { clearDraft, draftId as makeDraftId } from '../../../lib/en-produce/ielts-local'
import { client, useApp } from '../../../store'
import { ObjectiveRunner } from './ObjectiveRunner'
import { PackGate, SKILL_META, usePack } from './shared'
import { SpeakingRunner } from './SpeakingRunner'
import { WritingRunner } from './WritingRunner'
import { scrollMainToTop } from '../../../lib/scroll'

const SKILL_SET = new Set<IeltsSkill>(['listening', 'reading', 'writing', 'speaking'])

const Criterion = z.object({ band: z.number(), commentVi: z.string() })
const WritingOut = z.object({
  tasks: z
    .array(
      z.object({
        task: z.enum(['ac1', 'gt1', 'task2']),
        achievement: Criterion,
        coherence: Criterion,
        lexical: Criterion,
        grammar: Criterion,
        strengthsVi: z.string(),
        improveVi: z.string(),
        upgrades: z.array(z.object({ original: z.string(), better: z.string(), whyVi: z.string() })).default([]),
      }),
    )
    .min(1),
})
const SpeakingOut = z.object({
  fluency: Criterion,
  lexical: Criterion,
  grammar: Criterion,
  pronunciation: Criterion,
  strengthsVi: z.string(),
  improveVi: z.string(),
})

// Kết quả khi không nghe được câu trả lời nào
const silentSpeaking = (): z.output<typeof SpeakingOut> => {
  const c = { band: 0, commentVi: 'Không nghe được câu trả lời nào.' }
  return {
    fluency: c,
    lexical: c,
    grammar: c,
    pronunciation: c,
    strengthsVi: 'Chưa có câu trả lời để nhận xét.',
    improveVi: 'Hãy nói to, rõ và trả lời đầy đủ từng câu hỏi.',
  }
}

// Trang làm một phần thi
export default function SectionPage() {
  const { skill: rawSkill = '', id = '' } = useParams()
  const [params] = useSearchParams()
  const skill = (SKILL_SET.has(rawSkill as IeltsSkill) ? rawSkill : 'reading') as IeltsSkill
  const mockId = params.get('mock')
  const run = parseRunId(mockId)
  usePageTitle(run ? `Đề ${run.n} · ${SKILL_META[skill].vi}` : `IELTS ${SKILL_META[skill].en}`, {
    focus: true,
    back: run ? `/ielts/mock/${run.n}` : '/ielts',
  })
  const state = usePack()
  return (
    <PackGate state={state}>
      {(pack) => (
        <Runner
          pack={pack}
          title={run ? `Đề ${run.n} · ${SKILL_META[skill].vi}` : `IELTS ${SKILL_META[skill].en}`}
          exitTo={run ? `/ielts/mock/${run.n}` : '/ielts'}
          skill={skill}
          id={id}
          task2={params.get('task2') ?? undefined}
          mockId={run ? mockId : null}
        />
      )}
    </PackGate>
  )
}

function Runner({
  pack,
  title,
  exitTo,
  skill,
  id,
  task2,
  mockId,
}: {
  pack: IeltsPack
  title: string
  exitTo: string
  skill: IeltsSkill
  id: string
  task2?: string
  mockId: string | null
}) {
  const navigate = useNavigate()
  const user = useApp((s) => s.userId)
  const commit = useApp((s) => s.commit)
  const format = parseRunId(mockId)?.format ?? 'academic'
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const view = useMemo((): SectionView | string => {
    try {
      return sectionView(pack, { skill, id, task2, format })
    } catch (e) {
      return e instanceof IeltsError ? e.message : 'Không mở được phần thi này.'
    }
  }, [pack, skill, id, task2, format])
  const draftId = makeDraftId(skill, typeof view === 'string' ? id : view.id, mockId)

  if (typeof view === 'string')
    return (
      <NotFoundState title="Không mở được phần thi này" message={view} backTo="/ielts" backLabel="Về Thi thử IELTS" />
    )

  // Lưu kết quả và mở trang kết quả
  const save = (draft: Draft, seconds: number, score: number) => {
    const out = saveRows(draft, seconds, score, new Date())
    commit(out.rows)
    clearDraft(user, draftId)
    navigate(`/ielts/result/${encodeURIComponent(out.key)}`, { replace: true })
  }

  const withAi = async (work: () => Promise<void>) => {
    if (submitting) return
    setSubmitting(true)
    setError(null)
    try {
      await work()
    } catch (e) {
      setError(aiErrorText(e))
      setSubmitting(false)
      scrollMainToTop({ smooth: true })
    }
  }

  // Viết và Nói chấm bằng AI: báo trước khi ngoại tuyến, không đợi tới lúc nộp (PLAN 3.7)
  const banner = (
    <>
      <div className="mb-3 empty:hidden">
        <NeedsNetworkNotice>
          Đang ngoại tuyến · AI chấm bài cần mạng. Bài làm được lưu trên máy; khi có mạng hãy bấm nộp để chấm.
        </NeedsNetworkNotice>
      </div>
      {error && (
        <div className="mb-3">
          <Notice tone="danger">{error} Bài làm vẫn được giữ trên máy – bấm nộp lại khi sẵn sàng.</Notice>
        </div>
      )}
    </>
  )

  // key={draftId}: mở đề khác ngay trong màn này (đổi địa chỉ) thì dựng lại bài, không mang đáp án hay tab của đề trước
  if (view.skill === 'listening' || view.skill === 'reading')
    return (
      <ObjectiveRunner
        key={draftId}
        view={view}
        title={title}
        exitTo={exitTo}
        mockId={mockId}
        user={user}
        draftId={draftId}
        submitting={submitting}
        onSubmit={(answers, seconds) => {
          if (submitting) return
          setSubmitting(true)
          const g = gradeObjective(pack, { skill: view.skill, id: view.id, answers, mockId })
          save(g.draft, seconds, g.score)
        }}
      />
    )
  if (view.skill === 'writing')
    return (
      <WritingRunner
        key={draftId}
        view={view}
        title={title}
        exitTo={exitTo}
        banner={banner}
        user={user}
        draftId={draftId}
        submitting={submitting}
        onSubmit={(texts, seconds) => {
          const tasks = view.tasks.map((w) => ({ w, text: texts[w.id] ?? '' }))
          if (tasks.every((t) => !t.text.trim())) {
            setError('Bài viết đang trống.')
            return
          }
          void withAi(async () => {
            const out = await askAi(client, 'ielts.writing', writingAiInput(tasks), WritingOut)
            const r = writingDraft(tasks, out.tasks, mockId)
            save(r.draft, seconds, r.score)
          })
        }}
      />
    )
  return (
    <SpeakingRunner
      key={draftId}
      view={view}
      title={title}
      exitTo={exitTo}
      banner={banner}
      draftId={draftId}
      submitting={submitting}
      onSubmit={(answers: SpokenAnswer[], seconds) =>
        void withAi(async () => {
          const list = answers.slice(0, 30)
          // Không nói được từ nào: band 0 như desktop, không tốn lượt AI
          const out = list.some((a) => a.transcript.trim())
            ? await askAi(client, 'ielts.speaking', { answers: list }, SpeakingOut)
            : silentSpeaking()
          const r = speakingDraft(view.set, list, out, mockId)
          save(r.draft, seconds, r.score)
        })
      }
    />
  )
}

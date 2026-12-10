// Một chủ điểm ngữ pháp (TopicPage của desktop): học (giải thích, cấu trúc, ví dụ, lỗi thường gặp) rồi luyện
import { ArrowRight, Crown, Swords, TriangleAlert, WandSparkles } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { shuffle } from '@modules/vocabulary/renderer/lib/practice'
import { NAMES } from '@shared/names'
import { usePageTitle } from '../../../components/Page'
import { Button, Card, Chip, Empty, ListCard, Notice, ProgressBar, SectionTitle } from '../../../components/ui'
import { aiErrorText } from '../../../lib/ai'
import { grammarExercisesAi } from '../../../lib/en-core/ai'
import { skillLevel } from '../../../lib/en-core/common'
import {
  aiExercises,
  grammarAttempts,
  MASTERY_THRESHOLD,
  mistakeHints,
  nextTopic,
  topicById,
  topicCards,
  type GrammarExercise,
} from '../../../lib/en-core/grammar'
import { client, useApp } from '../../../store'
import { BottomBar, SpeakButton, shortDate } from '../vocab/parts'
import { Drill } from './Drill'

interface DrillState {
  key: number
  exercises: GrammarExercise[]
  ai: boolean
}

export default function GrammarTopic() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const cache = useApp((s) => s.cache)
  const topic = topicById(id)
  const cards = useMemo(() => topicCards(cache), [cache])
  const card = cards.find((c) => c.id === id)
  const attempts = useMemo(
    () =>
      grammarAttempts(cache)
        .filter((a) => a.ref === id)
        .reverse()
        .slice(0, 12),
    [cache, id],
  )
  const level = skillLevel(cache, 'grammar').cefr
  const [drill, setDrill] = useState<DrillState | null>(null)
  const [aiLoading, setAiLoading] = useState(false)
  const [aiError, setAiError] = useState<string | null>(null)
  // Tên bài đầy đủ là tiêu đề trong thẻ đầu trang; header chỉ ghi tên phòng để không lặp, không bị cắt (PLAN UX 3.5)
  usePageTitle(topic && drill ? `Luyện: ${topic.title}` : NAMES.english.grammar.vi, {
    back: '/grammar',
    focus: !!drill,
  })

  if (!topic || !card)
    return (
      <Empty action={<Button onClick={() => navigate('/grammar')}>Về vương quốc</Button>}>
        Không tìm thấy chủ điểm này.
      </Empty>
    )

  const start = (exercises: GrammarExercise[], ai = false) =>
    setDrill({ key: Date.now(), exercises: ai ? exercises : shuffle(exercises), ai })

  const generate = async () => {
    setAiLoading(true)
    setAiError(null)
    try {
      const res = await grammarExercisesAi(client, topic, level, mistakeHints(cache))
      start(aiExercises(topic.id, res.exercises, new Date()), true)
    } catch (e) {
      setAiError(aiErrorText(e))
    } finally {
      setAiLoading(false)
    }
  }

  if (drill)
    return (
      <div>
        {drill.ai && (
          <div className="mb-2 px-1 text-caption text-muted">Bài tập thêm do AI tạo cho trình độ {level}</div>
        )}
        <Drill
          key={drill.key}
          topic={topic}
          exercises={drill.exercises}
          isAi={drill.ai}
          level={level}
          next={nextTopic(cards, topic.id)}
          onRestart={() => start(drill.exercises, drill.ai)}
          onMore={() => void generate()}
          moreLoading={aiLoading}
          onExit={() => setDrill(null)}
        />
        {aiError && (
          <div className="mt-3">
            <Notice tone="danger">{aiError}</Notice>
          </div>
        )}
      </div>
    )

  return (
    <div className="space-y-3">
      <Card>
        <div className="flex flex-wrap items-center gap-1.5">
          <Chip tone="accent">{topic.cefr}</Chip>
          {card.status === 'mastered' && (
            <Chip tone="success">
              <Crown className="size-3" /> Thành thạo
            </Chip>
          )}
          {card.mistakeCount > 0 && <Chip tone="danger">{card.mistakeCount} lỗi lặp lại</Chip>}
        </div>
        <h1 className="mt-2 font-display text-subtitle font-semibold">{topic.title}</h1>
        <p className="mt-1 text-sm text-muted">{topic.summaryEn}</p>
        <div className="mt-3 flex items-center gap-2">
          <ProgressBar value={card.mastery} mark={MASTERY_THRESHOLD} className="flex-1" />
          <span className="text-sm font-semibold">{Math.round(card.mastery * 100)}%</span>
        </div>
      </Card>

      <Card>
        <div className="mb-1 text-caption font-semibold text-muted">Giải thích</div>
        <p className="whitespace-pre-line leading-relaxed">{topic.explanationVi}</p>
      </Card>

      <SectionTitle>Cấu trúc</SectionTitle>
      <div className="space-y-2">
        {topic.patterns.map((p) => (
          <div key={p} className="rounded-card border border-accent/25 bg-accent/10 px-3 py-2 font-mono text-sm">
            {p}
          </div>
        ))}
      </div>

      <SectionTitle>Ví dụ</SectionTitle>
      <ListCard>
        {topic.examples.map((ex) => (
          <div key={ex.en} className="flex items-start gap-1 px-3 py-2">
            <SpeakButton text={ex.en} label="Nghe câu ví dụ" />
            <div className="min-w-0 flex-1 pt-1.5">
              <p className="font-medium">{ex.en}</p>
              <p className="text-sm text-muted">{ex.vi}</p>
            </div>
          </div>
        ))}
      </ListCard>

      <SectionTitle>Lỗi thường gặp</SectionTitle>
      <div className="space-y-2">
        {topic.commonMistakes.map((m) => (
          <Card key={m.wrong} padding="sm">
            <div className="flex items-start gap-2">
              <TriangleAlert className="mt-0.5 size-4 shrink-0 text-danger" />
              <div className="min-w-0 flex-1">
                <div className="text-danger line-through decoration-2">{m.wrong}</div>
                <div className="flex items-center gap-1 font-semibold text-success">
                  <ArrowRight className="size-4 shrink-0" />
                  {m.right}
                </div>
                <p className="mt-1 text-sm text-muted">{m.why}</p>
              </div>
            </div>
          </Card>
        ))}
      </div>

      {attempts.length > 0 && (
        <>
          <SectionTitle>Lịch sử luyện tập</SectionTitle>
          <div className="flex w-full flex-wrap gap-2">
            {attempts.map((a) => (
              <div key={a.createdAt} className="rounded-card border border-line bg-surface px-3 py-2 text-sm">
                <span className="font-semibold">{Math.round((a.score ?? 0) * 100)}%</span>
                <span className="ml-2 text-muted">
                  {a.correct}/{a.total} · {shortDate(a.createdAt)}
                </span>
              </div>
            ))}
          </div>
        </>
      )}

      {aiError && <Notice tone="danger">{aiError}</Notice>}
      <p className="px-1 text-caption text-faint">
        {topic.exercises.length} bài tập · đạt {Math.round(MASTERY_THRESHOLD * 100)}% để thành thạo. Bài tập AI cần
        mạng; bài có sẵn luyện được cả khi ngoại tuyến.
      </p>
      <BottomBar>
        {/* Hai nút luôn một hàng, nút chính bên phải. Khung hẹp hơn 22rem (320, hoặc cỡ chữ lớn) thì
            "6 câu AI" rút thành "AI" (title không hiện trên màn cảm ứng; trình đọc màn hình vẫn đọc nhãn đủ) */}
        <div className="@container w-full">
          <div className="flex gap-2">
            <Button
              size="lg"
              className="shrink-0"
              title="6 câu AI"
              icon={<WandSparkles className="size-4" />}
              loading={aiLoading}
              onClick={() => void generate()}
            >
              <span className="@max-[22rem]:sr-only">6 câu AI</span>
              <span aria-hidden className="hidden @max-[22rem]:inline">
                AI
              </span>
            </Button>
            <Button
              variant="primary"
              size="lg"
              className="min-w-0 flex-1"
              icon={<Swords className="size-4" />}
              onClick={() => start(topic.exercises)}
            >
              Bắt đầu luyện
            </Button>
          </div>
        </div>
      </BottomBar>
    </div>
  )
}

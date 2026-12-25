// Lộ trình phát âm (Cadence): 10 chặng lý thuyết/luyện/kiểm tra và bảng âm (như desktop PronPathPage)
import type { PhonemeEntry } from '@shared/packs'
import { pronLessonTitle, pronModuleText } from '@shared/roomText'
import { BookOpen, CheckCircle2, Dumbbell, GraduationCap, Play } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ContinueCard } from '../../../components/Library'
import { usePageTitle } from '../../../components/Page'
import { Card, Chip, cx, ErrorState, ProgressBar, SectionTitle, Segmented } from '../../../components/ui'
import { pronOverview, pronPack } from '../../../lib/en-produce/speaking'
import type { PronLessonSummary } from '../../../lib/en-produce/speaking-core'
import { useApp } from '../../../store'
import { CadenceAttribution, PhonemeCard, PhonemeSheet } from './pron-parts'

const LESSON_ICON = { theory: BookOpen, practice: Dumbbell, exam: GraduationCap }

export default function PronPath() {
  usePageTitle('Lộ trình phát âm', { back: '/speaking' })
  const navigate = useNavigate()
  const cache = useApp((s) => s.cache)
  const data = useMemo(() => {
    const pack = pronPack()
    return pack ? pronOverview(pack, cache) : null
  }, [cache])
  const [tab, setTab] = useState<'path' | 'phonemes'>('path')
  const [open, setOpen] = useState<PhonemeEntry | null>(null)

  const byCategory = useMemo(() => {
    const map = new Map<string, PhonemeEntry[]>()
    for (const p of data?.phonemes ?? []) map.set(p.category, [...(map.get(p.category) ?? []), p])
    return [...map.entries()]
  }, [data])

  if (!data)
    return (
      <ErrorState
        title="Không mở được lộ trình phát âm"
        message="Gói nội dung phát âm bị lỗi hoặc thiếu. Mở lại ứng dụng để tải bản mới."
        offline={false}
        onRetry={() => window.location.reload()}
        retryLabel="Mở lại"
      />
    )

  const all = data.modules.flatMap((m) => m.lessons)
  const doneCount = all.filter((l) => l.completed).length
  const next = all.find((l) => l.id === data.nextLessonId)
  const nextModule = data.modules.find((m) => m.lessons.some((l) => l.id === data.nextLessonId))

  return (
    <div className="space-y-3 pb-6">
      <p className="text-body text-muted">Học cách tạo từng âm, luyện trong từ, rồi vượt qua bài kiểm tra của chặng.</p>
      <div className="flex items-center gap-3">
        <ProgressBar value={all.length ? doneCount / all.length : 0} className="flex-1" />
        <span className="text-body text-muted tabular-nums">
          {doneCount}/{all.length}
        </span>
      </div>
      {next && (
        <ContinueCard
          label={doneCount ? 'Học tiếp' : 'Bắt đầu lộ trình'}
          title={pronLessonTitle({ ...next, moduleId: nextModule?.id })}
          meta={lessonMeta(next)}
          action={doneCount ? 'Học tiếp' : 'Bắt đầu học'}
          icon={<Play className="size-4" />}
          onAction={() => navigate(`/speaking/pronunciation/${next.id}`)}
          testId="pron-continue"
        />
      )}
      <Segmented
        value={tab}
        onChange={setTab}
        options={[
          { value: 'path', label: 'Lộ trình' },
          { value: 'phonemes', label: `Bảng âm (${data.phonemes.length})` },
        ]}
      />

      {tab === 'path' ? (
        <div className="space-y-3">
          {data.modules.map((m) => {
            const complete = m.completedLessons === m.lessons.length
            const text = pronModuleText(m)
            return (
              <Card key={m.id}>
                <div className="flex items-start gap-2">
                  <span
                    className={cx(
                      'mt-1.5 size-3 shrink-0 rounded-full',
                      complete ? 'bg-success' : m.completedLessons ? 'bg-accent' : 'bg-surface-3',
                    )}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="text-caption font-semibold text-muted">
                      Chặng {m.order} · {m.completedLessons}/{m.lessons.length}
                    </div>
                    <h3 className="font-semibold">{text.title}</h3>
                    <p className="text-body text-muted">{keepIpa(text.description)}</p>
                    <div className="mt-1.5 flex flex-wrap gap-1">
                      {m.focusSymbols.map((s) => (
                        <span
                          key={s}
                          className="rounded-control bg-accent/10 px-1.5 py-0.5 font-mono text-body text-accent"
                        >
                          /{s}/
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
                <div className="mt-3 space-y-1.5">
                  {m.lessons.map((l) => (
                    <LessonTile key={l.id} l={l} moduleId={m.id} highlight={l.id === data.nextLessonId} />
                  ))}
                </div>
              </Card>
            )
          })}
        </div>
      ) : (
        <div>
          {byCategory.map(([cat, list]) => (
            <div key={cat}>
              <SectionTitle>{data.categories[cat] ?? cat.replace(/_/g, ' ')}</SectionTitle>
              <div className="grid grid-cols-2 gap-2">
                {list.map((p) => (
                  <PhonemeCard key={p.symbol} p={p} onOpen={() => setOpen(p)} />
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
      <PhonemeSheet p={open} onClose={() => setOpen(null)} />
      <CadenceAttribution attribution={data.attribution} />
    </div>
  )
}

// Ký hiệu âm "/æ/" không được tách sang hai dòng
const keepIpa = (text: string) =>
  text.split(/(\/[^/\s]+\/)/).map((part, i) =>
    i % 2 ? (
      <span key={i} className="whitespace-nowrap">
        {part}
      </span>
    ) : (
      part
    ),
  )

// Dòng phụ của một bài: tên bài đã nói "Luyện"/"Bài kiểm tra" nên không lặp lại loại bài
const lessonMeta = (l: PronLessonSummary) =>
  l.type === 'theory' ? 'Lý thuyết' : l.type === 'practice' ? `${l.wordCount} từ` : 'Tổng hợp cả chặng'

// Một dòng bài trong chặng
function LessonTile({ l, moduleId, highlight }: { l: PronLessonSummary; moduleId: string; highlight: boolean }) {
  const Icon = LESSON_ICON[l.type]
  return (
    <Link
      to={`/speaking/pronunciation/${l.id}`}
      className={cx(
        'flex min-h-12 items-center gap-3 rounded-card border px-3 py-2',
        highlight ? 'border-accent/60 bg-accent/5' : 'border-line bg-surface-2',
      )}
    >
      <Icon className={cx('size-4 shrink-0', l.completed ? 'text-success' : 'text-muted')} />
      <div className="min-w-0 flex-1">
        <div className="line-clamp-2 text-body font-medium [overflow-wrap:anywhere]">
          {pronLessonTitle({ ...l, moduleId })}
        </div>
        <div className="text-caption text-faint">{lessonMeta(l)}</div>
      </div>
      {l.completed ? (
        <CheckCircle2 className="size-4 shrink-0 text-success" />
      ) : l.bestScore !== null ? (
        <Chip tone="warning">{Math.round(l.bestScore * 100)}%</Chip>
      ) : null}
    </Link>
  )
}

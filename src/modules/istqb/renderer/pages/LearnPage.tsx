// Lộ trình học theo chương và Learning Objective: trạng thái từng LO (đã nắm, đang học, cần ôn, chưa bắt đầu)
import { GraduationCap, Route } from 'lucide-react'
import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Badge, cx, ErrorState, LoadingBlock, PageHeader, Select } from '@/components/ui'
import { useApi } from '@/lib/api'
import type { MasteryBand } from '../../shared/analysis'
import { BAND, CHAPTER_VI } from '../components/common'
import {
  LEARN_ORDER,
  LEARN_STATUS,
  learnStatusOf,
  Panel,
  ScoreRing,
  softTone,
  StackBar,
  StatusPill,
  toneText,
  type LearnStatus,
} from '../components/kit'

// Trang lộ trình học
export default function IstqbLearnPage() {
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const { data, error, reload } = useApi('istqb:lessons', undefined, [])
  const chapterParam = Number(params.get('chapter'))
  const chapter = chapterParam >= 1 && chapterParam <= 6 ? chapterParam : 0
  const setChapter = (c: number) => {
    const next = new URLSearchParams(params)
    if (c) next.set('chapter', String(c))
    else next.delete('chapter')
    setParams(next, { replace: true })
  }
  const [only, setOnly] = useState<LearnStatus | null>(null)

  if (error) return <ErrorState error={error} onRetry={() => void reload()} />
  if (!data) return <LoadingBlock rows={5} />

  const withStatus = data.map((l) => ({ ...l, status: learnStatusOf(l.band) }))
  const count = (s: LearnStatus, list = withStatus) => list.filter((l) => l.status === s).length
  const parts = (list: typeof withStatus) =>
    LEARN_ORDER.map((s) => ({ value: count(s, list), tone: LEARN_STATUS[s].tone, label: LEARN_STATUS[s].vi }))
  const chapters = [1, 2, 3, 4, 5, 6].filter((c) => !chapter || c === chapter)
  const mastered = count('mastered')
  const started = withStatus.length - count('new')

  return (
    <div className="mx-auto max-w-5xl space-y-6" data-testid="page-istqb-learn">
      <PageHeader
        icon={<Route />}
        title="Lộ trình học"
        subtitle="Mỗi Learning Objective của CTFL v4.0.1 có một bài tóm tắt tiếng Việt, bẫy thường gặp và thuật ngữ liên quan. Trạng thái lấy từ kết quả các bài bạn đã làm."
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

      <Panel testId="istqb-learn-overview">
        <div className="flex flex-wrap items-center gap-6">
          <ScoreRing
            pct={withStatus.length ? Math.round((mastered / withStatus.length) * 100) : 0}
            size={96}
            stroke={9}
            threshold={null}
          >
            <span className="font-display text-subtitle font-semibold tabular-nums">
              {mastered}
              <span className="text-body text-faint">/{withStatus.length}</span>
            </span>
            <span className="text-caption text-muted">đã nắm</span>
          </ScoreRing>
          <div className="min-w-[16rem] flex-1 space-y-3">
            <p className="text-body text-muted">
              Đã bắt đầu <b className="text-text">{started}</b>/{withStatus.length} LO.{' '}
              {count('review') > 0
                ? `${count('review')} LO cần ôn lại – nên học lại bài rồi làm câu chẩn đoán.`
                : started === 0
                  ? 'Hãy làm một đề thi thử để lộ trình biết bạn đang ở đâu.'
                  : 'Không có LO nào đang ở mức cần ôn lại.'}
            </p>
            <StackBar parts={parts(withStatus)} className="h-2.5 w-full" />
            <div className="flex flex-wrap gap-2" role="group" aria-label="Lọc theo trạng thái">
              {LEARN_ORDER.map((s) => {
                const st = LEARN_STATUS[s]
                const on = only === s
                return (
                  <button
                    key={s}
                    type="button"
                    aria-pressed={on}
                    onClick={() => setOnly(on ? null : s)}
                    title={st.hint}
                    className={cx(
                      'inline-flex items-center gap-1.5 rounded-control border px-2.5 py-1 text-caption transition-colors',
                      on ? 'border-accent bg-accent/10 text-text' : 'border-line text-muted hover:border-line-strong',
                    )}
                  >
                    <st.icon className={cx('size-3.5', toneText(st.tone))} />
                    {st.vi}
                    <span className="font-semibold text-text tabular-nums">{count(s)}</span>
                  </button>
                )
              })}
            </div>
          </div>
        </div>
      </Panel>

      <ol className="relative space-y-8 before:absolute before:top-4 before:bottom-4 before:left-[19px] before:w-px before:bg-line">
        {chapters.map((c) => {
          const all = withStatus.filter((l) => l.chapter === c)
          const list = only ? all.filter((l) => l.status === only) : all
          const done = count('mastered', all)
          const reviewN = count('review', all)
          if (only && list.length === 0) return null
          return (
            <li key={c} className="relative pl-14">
              <span
                className={cx(
                  'absolute top-0 left-0 flex size-10 items-center justify-center rounded-full border-2 bg-layer font-display font-semibold',
                  done === all.length && all.length > 0
                    ? 'border-success text-success'
                    : reviewN > 0
                      ? 'border-danger text-danger'
                      : all.some((l) => l.status !== 'new')
                        ? 'border-info text-info'
                        : 'border-line-strong text-muted',
                )}
              >
                {c}
              </span>
              <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
                <div>
                  <h2 className="font-display text-lg font-semibold">
                    Chương {c} – {CHAPTER_VI[c]}
                  </h2>
                  <p className="text-caption text-muted tabular-nums">
                    {all.length} LO · đã nắm {done} · cần ôn {reviewN} · chưa bắt đầu {count('new', all)}
                  </p>
                </div>
                <StackBar parts={parts(all)} className="w-40" />
              </div>
              <div className="grid gap-3 md:grid-cols-2">
                {list.map((l) => {
                  const st = LEARN_STATUS[l.status]
                  return (
                    <button
                      key={l.lo}
                      type="button"
                      onClick={() => navigate(`/istqb/learn/${l.lo}`)}
                      data-testid={`istqb-lesson-${l.lo}`}
                      className="group flex gap-3 rounded-card border border-line bg-surface p-4 text-left shadow-card transition-colors hover:border-line-strong"
                    >
                      <span
                        className={cx(
                          'flex size-8 shrink-0 items-center justify-center rounded-control',
                          softTone(st.tone),
                        )}
                      >
                        <st.icon className="size-4" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="mb-1 flex flex-wrap items-center gap-1.5">
                          <Badge>{l.lo}</Badge>
                          <Badge tone="info">K{l.k}</Badge>
                          <StatusPill status={l.status} />
                        </span>
                        <span className="block font-semibold group-hover:text-accent">{l.titleVi}</span>
                        {l.summaryVi && <span className="mt-1 line-clamp-2 text-body text-muted">{l.summaryVi}</span>}
                        {l.band && (
                          <span className="mt-1 block text-caption text-faint">
                            Mức hiểu: {BAND[l.band as MasteryBand]?.vi ?? l.band} · {l.answered} câu đã làm
                          </span>
                        )}
                      </span>
                    </button>
                  )
                })}
              </div>
            </li>
          )
        })}
      </ol>
      {only && chapters.every((c) => withStatus.filter((l) => l.chapter === c && l.status === only).length === 0) && (
        <p className="rounded-card border border-dashed border-line p-6 text-center text-body text-muted">
          <GraduationCap className="mx-auto mb-2 size-6 text-faint" />
          Không có LO nào ở trạng thái “{LEARN_STATUS[only].vi}”{chapter ? ` trong chương ${chapter}` : ''}.
        </p>
      )}
    </div>
  )
}

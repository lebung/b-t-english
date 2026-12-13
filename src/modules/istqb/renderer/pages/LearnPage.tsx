// Bài học (lộ trình) theo chương và Learning Objective: trạng thái từng LO (đã nắm, đang học, cần ôn, chưa bắt đầu).
// PLAN 2.9: tiêu đề "Bài học" trùng nhãn điều hướng; thẻ "Học tiếp" ở đầu (bài đọc dở hoặc bài kế tiếp nên học);
// chương gập được có mũi tên; ô tìm nhanh; thẻ LO có mũi tên mở, chỉ hiện nhãn trạng thái khi khác "Chưa bắt đầu".
import { BookOpen, ChevronDown, ChevronRight, GraduationCap, Route, Search } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { NAMES } from '@shared/names'
import { NextStepCard } from '@/components/learning'
import { Badge, Button, cx, ErrorState, Input, LoadingBlock, PageHeader, Select } from '@/components/ui'
import { useApi } from '@/lib/api'
import type { MasteryBand } from '../../shared/analysis'
import { BAND } from '../components/common'
import { chapterLabel, kLabel } from '../labels'
import { LESSON_TEXT, matchLesson, pickNextLesson } from '../lesson'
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

// Trang Bài học (lộ trình)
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
  const [q, setQ] = useState('')
  // Chương mở/gập do người dùng bấm; chưa bấm thì theo mặc định (chương của bài "Học tiếp" hoặc chương đang lọc)
  const [toggled, setToggled] = useState<Record<number, boolean>>({})
  const next = useMemo(() => (data ? pickNextLesson(data) : null), [data])

  if (error) return <ErrorState error={error} onRetry={() => void reload()} />
  if (!data) return <LoadingBlock rows={5} />

  const withStatus = data.map((l) => ({ ...l, status: learnStatusOf(l.band) }))
  const count = (s: LearnStatus, list = withStatus) => list.filter((l) => l.status === s).length
  const parts = (list: typeof withStatus) =>
    LEARN_ORDER.map((s) => ({ value: count(s, list), tone: LEARN_STATUS[s].tone, label: LEARN_STATUS[s].vi }))
  const chapters = [1, 2, 3, 4, 5, 6].filter((c) => !chapter || c === chapter)
  const mastered = count('mastered')
  const started = withStatus.length - count('new')
  const searching = q.trim().length > 0
  const shown = withStatus.filter(
    (l) => chapters.includes(l.chapter) && (!only || l.status === only) && matchLesson(l, q),
  )
  // Đang lọc hoặc tìm thì mở mọi chương có kết quả; không thì chỉ chương của bài gợi ý (hoặc chương 1)
  const defaultOpen = (c: number) => searching || !!only || !!chapter || c === (next?.lesson.chapter ?? 1)
  const isOpen = (c: number) => toggled[c] ?? defaultOpen(c)

  return (
    <div className="space-y-6" data-testid="page-istqb-learn">
      <PageHeader
        icon={<Route />}
        title={NAMES.istqb.lessons.vi}
        subtitle="Mỗi mục tiêu học (LO) của CTFL v4.0.1 có một bài tóm tắt tiếng Việt, bẫy thường gặp và thuật ngữ liên quan. Trạng thái lấy từ kết quả các bài bạn đã làm."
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
                {chapterLabel(c, 'short')}
              </option>
            ))}
          </Select>
        }
      />

      {next ? (
        <NextStepCard
          kind={next.kind === 'continue' ? 'resume' : 'plan'}
          eyebrow={LESSON_TEXT.eyebrow[next.kind]}
          icon={<BookOpen />}
          title={
            next.kind === 'continue'
              ? LESSON_TEXT.continueTitle(next.lesson.titleVi)
              : LESSON_TEXT.nextTitle(next.lesson.titleVi)
          }
          why={
            <>
              <span className="tabular-nums">{next.lesson.lo}</span> ·{' '}
              {next.kind === 'continue'
                ? LESSON_TEXT.continueWhy(next.pos.title, next.pos.pct)
                : next.kind === 'review'
                  ? LESSON_TEXT.reviewWhy
                  : next.kind === 'learning'
                    ? LESSON_TEXT.learningWhy
                    : LESSON_TEXT.newWhy}
            </>
          }
          action={{
            label: next.kind === 'continue' ? LESSON_TEXT.continueAction : LESSON_TEXT.nextAction,
            onClick: () => navigate(`/istqb/learn/${next.lesson.lo}`),
            testId: 'istqb-learn-next-action',
          }}
          testId="istqb-learn-next"
        />
      ) : (
        <p
          className="rounded-card border border-line bg-surface px-4 py-3 text-body text-muted"
          data-testid="istqb-learn-next"
        >
          {LESSON_TEXT.allDone}
        </p>
      )}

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
                ? `${count('review')} LO cần ôn lại – nên học lại bài rồi làm câu tự kiểm tra.`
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

      {/* Ô tìm nhanh: dính mép trên khi cuộn danh sách dài */}
      <div className="sticky top-0 z-10 -mx-1 flex flex-wrap items-center gap-3 bg-layer px-1 py-2">
        <div className="relative w-80 max-w-full">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-faint" />
          <Input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={LESSON_TEXT.searchPlaceholder}
            aria-label={LESSON_TEXT.searchLabel}
            className="pl-9"
            data-testid="istqb-learn-search"
          />
        </div>
        <span className="ml-auto text-caption text-faint tabular-nums">
          {shown.length}/{withStatus.length} bài
        </span>
      </div>

      <ol className="space-y-3">
        {chapters.map((c) => {
          const all = withStatus.filter((l) => l.chapter === c)
          const list = shown.filter((l) => l.chapter === c)
          const done = count('mastered', all)
          const reviewN = count('review', all)
          if ((only || searching) && list.length === 0) return null
          const open = isOpen(c)
          return (
            <li
              key={c}
              className="rounded-card border border-line bg-surface shadow-card"
              data-testid={`istqb-learn-chapter-${c}`}
            >
              <h2>
                <button
                  type="button"
                  aria-expanded={open}
                  onClick={() => setToggled({ ...toggled, [c]: !open })}
                  className="flex min-h-16 w-full items-center gap-4 px-4 py-3 text-left"
                  data-testid={`istqb-learn-chapter-${c}-toggle`}
                >
                  <span
                    className={cx(
                      'flex size-10 shrink-0 items-center justify-center rounded-full border-2 bg-layer font-display font-semibold',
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
                  <span className="min-w-0 flex-1">
                    <span className="block font-display text-body-lg font-semibold">{chapterLabel(c)}</span>
                    <span className="block text-caption text-muted tabular-nums">
                      Đã nắm {done}/{all.length}
                      {reviewN > 0 && ` · cần ôn ${reviewN}`}
                      {(only || searching) && ` · ${list.length} bài khớp`}
                    </span>
                  </span>
                  <StackBar parts={parts(all)} className="w-32 max-[900px]:hidden" />
                  <ChevronDown
                    className={cx('size-5 shrink-0 text-muted transition-transform', open && 'rotate-180')}
                    aria-hidden
                  />
                </button>
              </h2>
              {open && (
                <div className="grid gap-3 border-t border-line p-4 md:grid-cols-2">
                  {list.map((l) => {
                    const st = LEARN_STATUS[l.status]
                    return (
                      <button
                        key={l.lo}
                        type="button"
                        onClick={() => navigate(`/istqb/learn/${l.lo}`)}
                        data-testid={`istqb-lesson-${l.lo}`}
                        className="group flex items-center gap-3 rounded-card border border-line bg-surface p-4 text-left transition-colors hover:border-line-strong"
                      >
                        <span
                          className={cx(
                            'flex size-8 shrink-0 items-center justify-center self-start rounded-control',
                            softTone(st.tone),
                          )}
                          title={st.vi}
                        >
                          <st.icon className="size-4" aria-label={st.vi} />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="mb-1 flex flex-wrap items-center gap-1.5">
                            <Badge>{l.lo}</Badge>
                            <Badge tone="info">{kLabel(l.k)}</Badge>
                            {l.status !== 'new' && <StatusPill status={l.status} />}
                          </span>
                          <span className="block font-semibold group-hover:text-accent">{l.titleVi}</span>
                          {l.summaryVi && <span className="mt-1 line-clamp-2 text-body text-muted">{l.summaryVi}</span>}
                          {l.band && (
                            <span className="mt-1 block text-caption text-faint">
                              Mức hiểu: {BAND[l.band as MasteryBand]?.vi ?? l.band} · {l.answered} câu đã làm
                            </span>
                          )}
                        </span>
                        <ChevronRight
                          className="size-4 shrink-0 text-faint transition-colors group-hover:text-accent"
                          aria-hidden
                        />
                      </button>
                    )
                  })}
                </div>
              )}
            </li>
          )
        })}
      </ol>
      {shown.length === 0 && (
        <div
          className="rounded-card border border-dashed border-line p-6 text-center text-body text-muted"
          data-testid="istqb-learn-empty"
        >
          <GraduationCap className="mx-auto mb-2 size-6 text-faint" />
          <p>
            {searching
              ? LESSON_TEXT.noMatch(q.trim())
              : `Không có LO nào ở trạng thái “${only ? LEARN_STATUS[only].vi : ''}”${chapter ? ` trong chương ${chapter}` : ''}.`}
          </p>
          <Button
            size="sm"
            variant="secondary"
            className="mt-3"
            onClick={() => {
              setQ('')
              setOnly(null)
            }}
          >
            Bỏ lọc
          </Button>
        </div>
      )}
    </div>
  )
}

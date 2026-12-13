// Lộ trình học ISTQB (desktop LearnPage): vòng "đã nắm", lọc theo trạng thái học và chương, tìm kiếm,
// bài học theo chương và Learning Objective kèm trạng thái và mức nắm vững của từng LO
import {
  BookOpenText,
  CheckCircle2,
  ChevronDown,
  Circle,
  CircleDot,
  GraduationCap,
  RotateCcw,
  Search,
  type LucideIcon,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { chapterLabel, kLabel } from '@shared/istqbLabels'
import { latestResume, parseSpots, readingStoreKey, resumeText, studyTimeText } from '@shared/reading'
import { Card, Chip, Input, ListCard, RowLink, cx } from '../../components/ui'
import { Help, ScoreRing, softTone, StackBar, toneText, type Tone } from '../../lib/istqb-analysis/kit'
import {
  countByStatus,
  LEARN_ORDER,
  LEARN_STATUS_VI,
  learnStatusOf,
  type LearnStatus,
} from '../../lib/istqb-analysis/views'
import { BandChip, LESSONS, SYLLABUS, useIstqb } from './parts'
import { kv, useApp } from '../../store'

const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd')

const STATUS_TONE: Record<LearnStatus, Tone> = {
  review: 'danger',
  learning: 'info',
  mastered: 'success',
  new: 'neutral',
}
const STATUS_ICON: Record<LearnStatus, LucideIcon> = {
  review: RotateCcw,
  learning: CircleDot,
  mastered: CheckCircle2,
  new: Circle,
}
const CHAPTERS = [1, 2, 3, 4, 5, 6]

export default function IstqbLearn() {
  const { mastery } = useIstqb()
  const userId = useApp((s) => s.userId)
  // Bài đọc dở gần nhất trên máy này (ReadingLayout nhớ chỗ đọc, PLAN UX 2.9)
  const resume = useMemo(() => latestResume(parseSpots(kv.get(readingStoreKey(userId))), 'istqb-lesson'), [userId])
  const [params, setParams] = useSearchParams()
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
  const byLo = useMemo(() => new Map(mastery.map((m) => [m.lo, m])), [mastery])
  const rows = useMemo(
    () =>
      SYLLABUS.los.map((lo) => {
        const m = byLo.get(lo.id)
        return {
          lo,
          m: m && m.answered > 0 ? m : null,
          status: learnStatusOf(m && m.answered > 0 ? m.shownBand : null),
        }
      }),
    [byLo],
  )
  const counts = countByStatus(rows.map((r) => r.status))
  const parts = (list: typeof rows) => {
    const c = countByStatus(list.map((r) => r.status))
    return LEARN_ORDER.map((s) => ({ value: c[s], tone: STATUS_TONE[s], label: LEARN_STATUS_VI[s].vi }))
  }
  const total = rows.length
  const started = total - counts.new
  const query = norm(q.trim())
  const match = (lo: (typeof SYLLABUS.los)[number]) => {
    if (!query) return true
    const l = LESSONS[lo.id]
    return norm(`${lo.id} ${lo.text} ${l?.titleVi ?? ''} ${l?.summaryVi ?? ''}`).includes(query)
  }
  const chapters = SYLLABUS.chapters.filter((c) => !chapter || c.n === chapter)
  const shown = chapters.map((c) => {
    const all = rows.filter((r) => r.lo.chapter === c.n)
    return { c, all, list: all.filter((r) => (!only || r.status === only) && match(r.lo)) }
  })
  const nothing = shown.every((s) => s.list.length === 0)

  return (
    <div className="space-y-3" data-testid="page-istqb-learn">
      {resume && LESSONS[resume.id] && (
        <ListCard>
          <RowLink to={`/istqb/learn/${resume.id}`}>
            <div className="flex items-start gap-2.5" data-testid="istqb-learn-resume">
              <BookOpenText className="mt-0.5 size-5 shrink-0 text-accent" />
              <div className="min-w-0 flex-1">
                <div className="text-caption font-semibold text-accent">Đọc tiếp</div>
                <div className="text-body font-semibold">{LESSONS[resume.id]!.titleVi}</div>
                <div className="text-caption text-muted">{resumeText(resume.spot)}</div>
              </div>
            </div>
          </RowLink>
        </ListCard>
      )}
      <Card data-testid="istqb-learn-overview">
        <div className="flex items-center gap-4">
          <ScoreRing
            value={total ? Math.round((counts.mastered / total) * 100) : 0}
            size={88}
            stroke={8}
            threshold={null}
          >
            <span className="font-display text-body-lg font-semibold tabular-nums">
              {counts.mastered}
              <span className="text-caption text-faint">/{total}</span>
            </span>
            <span className="text-caption text-muted">đã nắm</span>
          </ScoreRing>
          <div className="min-w-0 flex-1 space-y-2">
            <p className="text-body text-muted">
              Đã bắt đầu <b className="text-text">{started}</b>/{total} LO.{' '}
              {counts.review > 0
                ? `${counts.review} LO cần ôn lại – nên học lại bài rồi làm câu chẩn đoán.`
                : started === 0
                  ? 'Hãy làm một đề thi thử để lộ trình biết bạn đang ở đâu.'
                  : 'Không có LO nào đang ở mức cần ôn lại.'}
            </p>
            <StackBar parts={parts(rows)} className="h-2.5 w-full" />
          </div>
          <Help title="Trạng thái học nghĩa là gì?">
            {LEARN_ORDER.map((s) => (
              <p key={s}>
                <b>{LEARN_STATUS_VI[s].vi}</b>: {LEARN_STATUS_VI[s].hint}.
              </p>
            ))}
            <p>
              Trạng thái lấy từ mức nắm vững của LO trong các bài bạn đã làm (mọi máy). “Đã nắm” cần đủ bằng chứng:
              nhiều phiên, câu mới, không sai lặp lại.
            </p>
          </Help>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-1.5" role="group" aria-label="Lọc theo trạng thái">
          {LEARN_ORDER.map((s) => {
            const Icon = STATUS_ICON[s]
            const on = only === s
            return (
              <button
                key={s}
                type="button"
                aria-pressed={on}
                onClick={() => setOnly(on ? null : s)}
                className={cx(
                  'flex min-h-11 items-center gap-1.5 rounded-control border px-2.5 py-1 text-body',
                  on ? 'border-accent bg-accent/10 text-text' : 'border-line text-muted',
                )}
              >
                <Icon className={cx('size-4 shrink-0', toneText(STATUS_TONE[s]))} />
                {/* Màn 320: nhãn xuống dòng thay vì cắt còn "Đang …", "Chưa b…" (PLAN UX 6.5) */}
                <span className="min-w-0 flex-1 text-left leading-snug">{LEARN_STATUS_VI[s].vi}</span>
                <span className="font-semibold tabular-nums text-text">{counts[s]}</span>
              </button>
            )
          })}
        </div>
      </Card>

      {/* Ô tìm dính đầu vùng cuộn: đang ở giữa danh sách vẫn tìm được ngay (PLAN UX 2.9) */}
      <div className="sticky top-0 z-[5] -mx-4 bg-bg px-4 py-2" data-testid="istqb-learn-search">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-faint" />
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Tìm LO, chủ đề (vd: boundary, rủi ro)…"
            className="pl-9"
            type="search"
            aria-label="Tìm bài học"
          />
        </div>
      </div>
      <div className="-mx-4 flex gap-1.5 overflow-x-auto px-4 pb-1" role="group" aria-label="Chương">
        {[0, ...CHAPTERS].map((c) => (
          <button
            key={c}
            type="button"
            aria-pressed={chapter === c}
            onClick={() => setChapter(c)}
            className={cx(
              'min-h-11 shrink-0 rounded-full border px-3.5 text-body',
              chapter === c ? 'border-accent bg-accent/15 font-semibold text-accent' : 'border-line text-muted',
            )}
          >
            {c ? `Chương ${c}` : 'Mọi chương'}
          </button>
        ))}
      </div>

      {shown.map(({ c, all, list }) => {
        if (!list.length) return null
        const cc = countByStatus(all.map((r) => r.status))
        return (
          <details key={c.n} open={!!query || !!only || !!chapter || c.n === 1} className="group">
            <summary className="mb-2 flex min-h-11 cursor-pointer list-none items-center gap-2 px-1 [&::-webkit-details-marker]:hidden">
              <span
                className={cx(
                  'inline-flex size-8 shrink-0 items-center justify-center rounded-full border-2 text-body font-semibold',
                  cc.mastered === all.length && all.length > 0
                    ? 'border-success text-success'
                    : cc.review > 0
                      ? 'border-danger text-danger'
                      : cc.new < all.length
                        ? 'border-info text-info'
                        : 'border-line-strong text-muted',
                )}
              >
                {c.n}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-body font-semibold">{chapterLabel(c.n, 'name')}</span>
                <span className="block text-caption tabular-nums text-muted">
                  Đã nắm {cc.mastered}/{all.length}
                  {cc.review > 0 && <span className="text-danger"> · cần ôn {cc.review}</span>}
                  {studyTimeText(c.minutes) && ` · ${studyTimeText(c.minutes)}`}
                </span>
              </span>
              {cc.new < all.length && <StackBar parts={parts(all)} className="w-12 shrink-0" />}
              <ChevronDown
                className="size-5 shrink-0 text-faint transition-transform group-open:rotate-180"
                aria-hidden
              />
            </summary>
            <ListCard className="mb-3">
              {list.map(({ lo, m, status }) => {
                const lesson = LESSONS[lo.id]
                const Icon = STATUS_ICON[status]
                return (
                  <RowLink key={lo.id} to={`/istqb/learn/${lo.id}`}>
                    <div className="flex items-start gap-2.5">
                      <span
                        className={cx(
                          'mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-control',
                          softTone(STATUS_TONE[status]),
                        )}
                        title={LEARN_STATUS_VI[status].vi}
                      >
                        <Icon className="size-4" />
                      </span>
                      <div className="min-w-0 flex-1">
                        {/* Tên tiếng Việt là chính; mã LO và cấp K là phụ (PLAN 2.8) */}
                        <div className="text-body font-semibold">{lesson?.titleVi ?? lo.text}</div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                          <span className="text-caption tabular-nums text-muted">{lo.id}</span>
                          <Chip>{kLabel(lo.k)}</Chip>
                          {/* Chưa bắt đầu: biểu tượng vòng tròn bên trái đã nói, không lặp chip */}
                          {m && <BandChip band={m.shownBand} />}
                        </div>
                        {lesson?.summaryVi && (
                          <div className="line-clamp-2 text-caption text-muted">{lesson.summaryVi}</div>
                        )}
                        {m && (
                          <div className="text-caption text-faint">
                            {LEARN_STATUS_VI[status].vi} · đúng {m.correct}/{m.answered} câu
                          </div>
                        )}
                      </div>
                    </div>
                  </RowLink>
                )
              })}
            </ListCard>
          </details>
        )
      })}
      {nothing && (
        <p className="rounded-card border border-dashed border-line p-6 text-center text-body text-muted">
          <GraduationCap className="mx-auto mb-2 size-6 text-faint" />
          {only
            ? `Không có LO nào ở trạng thái “${LEARN_STATUS_VI[only].vi}”${chapter ? ` trong chương ${chapter}` : ''}${query ? ' khớp từ khóa' : ''}.`
            : 'Không có bài học nào khớp từ khóa.'}
        </p>
      )}
      <p className="px-1 text-caption text-faint">
        Giáo trình: {SYLLABUS.source.name} {SYLLABUS.source.version}. {SYLLABUS.source.copyright}
      </p>
    </div>
  )
}

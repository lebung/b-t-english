// Kết quả bài viết: phản hồi AI hoặc ước lượng offline, và vòng hai tự sửa đặt cạnh danh sách lỗi (PLAN 4.9)
import { motion } from 'framer-motion'
import {
  ArrowRight,
  BookmarkPlus,
  CheckCircle2,
  History,
  ListChecks,
  PenLine,
  RotateCcw,
  Send,
  SquarePen,
  Sparkles,
  Trophy,
} from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import type { WritingFeedback } from '@shared/types'
import { AiBadge, SaveWordButton } from '@/components/learning'
import {
  BackLink,
  Badge,
  Button,
  Card,
  CefrBadge,
  NotFoundState,
  isNotFound,
  ErrorState,
  LoadingBlock,
  PageHeader,
  ProgressBar,
  ProgressRing,
  Section,
  TabList,
  Textarea,
  cx,
} from '@/components/ui'
import { useFormat, useL, useTx } from '@/i18n'
import { api, ApiError, toApiError, useAction, useApi } from '@/lib/api'
import { useApp } from '@/lib/store'
import type { AiFailure, WritingRecheck, WritingSubmissionView } from '../../contract'
import { CATEGORY_LABELS, Checklist, DiffView, MetricsPanel, SCORE_LABELS, taskMeta } from '../components/shared'
import { matchGrammarTopic } from '../lib/studyTopics'
import { scrollBehavior } from '@/lib/motion'

interface NavState {
  aiError?: AiFailure | null
  xp?: number
}

// Nạp bài nộp rồi hiện kết quả
export default function ResultPage() {
  const { id = '' } = useParams()
  const numericId = Number(id)
  const L = useL()
  const location = useLocation()
  const navState = (location.state ?? {}) as NavState
  const q = useApi('writing:get', Number.isInteger(numericId) && numericId > 0 ? { id: numericId } : null, [numericId])

  if (!Number.isInteger(numericId) || numericId <= 0 || q.error)
    return (
      <div data-testid="page-writing" className="max-w-page-reading space-y-4">
        <BackLink to="/writing" label={L('Writing', 'Viết')} />
        {q.error && !isNotFound(q.error) ? (
          <ErrorState error={q.error} onRetry={q.reload} />
        ) : (
          <NotFoundState to="/writing/history" title={L('Submission not found', 'Không tìm thấy bài viết')} />
        )}
      </div>
    )
  if (!q.data)
    return (
      <div data-testid="page-writing">
        <LoadingBlock rows={6} />
      </div>
    )
  return <Result key={numericId} view={q.data} setView={(v) => q.setData(v)} navState={navState} />
}

// Chọn hiện kết quả AI hay offline
function Result({
  view,
  setView,
  navState,
}: {
  view: WritingSubmissionView
  setView: (v: WritingSubmissionView) => void
  navState: NavState
}) {
  const L = useL()
  const tx = useTx()
  const fmt = useFormat()
  const navigate = useNavigate()
  const { submission: s, prompt } = view
  const fb = s.feedback
  const meta = taskMeta(s.taskType)
  const [aiFailure, setAiFailure] = useState<AiFailure | null>(navState.aiError ?? null)
  const analyze = useAction(() => api('writing:analyze', { id: s.id }))
  const runAnalyze = async () => {
    setAiFailure(null)
    const res = await analyze.run()
    if (res) setView(res)
  }
  // Ô sửa của Vòng 2: nút trên thẻ điểm cuộn tới và focus; bấm một lỗi thì bôi đúng chỗ sai trong ô
  const editorRef = useRef<HTMLTextAreaElement>(null)
  // Đã gõ sửa: nút 'Kiểm tra bản sửa' thành nút chính duy nhất, nút mở Vòng 2 lùi về nút phụ
  const [dirty, setDirty] = useState(false)
  const focusEditor = useCallback((snippet?: string) => {
    const el = editorRef.current
    if (!el) return
    el.scrollIntoView({ behavior: scrollBehavior(), block: 'center' })
    el.focus({ preventScroll: true })
    if (!snippet) return
    let at = el.value.indexOf(snippet)
    if (at < 0) at = el.value.toLowerCase().indexOf(snippet.toLowerCase())
    if (at >= 0) el.setSelectionRange(at, at + snippet.length)
  }, [])
  const selfCorrect = <SelfCorrect view={view} setView={setView} editorRef={editorRef} onDirtyChange={setDirty} />

  return (
    <div data-testid="page-writing" className="space-y-6">
      <PageHeader
        back={{ to: '/writing', label: L('Writing', 'Viết') }}
        meta={
          <>
            <Badge tone="accent">
              <meta.icon className="size-3" />
              {tx(meta)}
            </Badge>
            {prompt && <CefrBadge level={prompt.cefr} />}
            <span>
              {fmt.date(s.createdAt, {
                day: 'numeric',
                month: 'short',
                year: 'numeric',
                hour: '2-digit',
                minute: '2-digit',
              })}
            </span>
            {navState.xp ? (
              <Badge tone="warning">
                <Trophy className="size-3" />+{navState.xp} XP
              </Badge>
            ) : null}
          </>
        }
        title={prompt?.title ?? (s.promptText || L('Free writing', 'Viết tự do'))}
        actions={
          <div className="flex gap-2">
            <Button
              variant="secondary"
              icon={<History className="size-4" />}
              onClick={() => navigate('/writing/history')}
            >
              {L('History', 'Lịch sử')}
            </Button>
            <Button
              variant="secondary"
              icon={<PenLine className="size-4" />}
              onClick={() => navigate(prompt ? `/writing?prompt=${encodeURIComponent(prompt.id)}` : '/writing?free=1')}
            >
              {prompt ? L('Write this prompt again', 'Viết lại đề này') : L('New free writing', 'Viết bài tự do mới')}
            </Button>
          </div>
        }
      />

      {aiFailure && !fb && (
        <ErrorState
          error={new ApiError({ code: aiFailure.code, message: aiFailure.message, hint: aiFailure.hint })}
          onRetry={aiFailure.hint === 'ai-settings' ? undefined : () => void runAnalyze()}
        />
      )}

      {fb ? (
        <FeedbackView
          view={view}
          feedback={fb}
          selfCorrect={selfCorrect}
          dirty={dirty}
          onOpenEditor={focusEditor}
          ielts={s.taskType === 'essay'}
        />
      ) : (
        <OfflineView
          view={view}
          onAnalyze={runAnalyze}
          analyzing={analyze.pending}
          error={analyze.error}
          selfCorrect={selfCorrect}
          dirty={dirty}
        />
      )}
    </div>
  )
}

// Kết quả offline
function OfflineView({
  view,
  onAnalyze,
  analyzing,
  error,
  selfCorrect,
  dirty,
}: {
  view: WritingSubmissionView
  onAnalyze: () => void
  analyzing: boolean
  error: ApiError | null
  selfCorrect: ReactNode
  dirty: boolean
}) {
  const L = useL()
  return (
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_320px]" data-testid="writing-offline">
      <div className="space-y-5">
        <Card>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-subtitle font-semibold">{L('Offline check', 'Kiểm tra trên máy')}</h2>
            <Badge>{L('rough estimate', 'ước lượng thô')}</Badge>
          </div>
          <p className="mb-4 text-body text-muted">
            {L(
              'These checks are measured automatically without AI. They cannot find every grammar mistake – use the hints to review your text yourself.',
              'Các mục này được đo tự động, không dùng AI. Chúng không phát hiện hết lỗi ngữ pháp – hãy dùng gợi ý để tự rà soát bài.',
            )}
          </p>
          <Checklist items={view.checklist} />
        </Card>
        {selfCorrect}
      </div>
      <aside className="space-y-4">
        <Card className="space-y-3" padding="sm">
          <p className="flex items-center gap-2 text-body font-medium">
            <Sparkles className="size-4 text-info" /> {L('Want detailed feedback?', 'Muốn nhận xét chi tiết?')}
          </p>
          <Button
            variant={dirty ? 'secondary' : 'primary'}
            className="w-full"
            loading={analyzing}
            onClick={onAnalyze}
            data-testid="writing-analyze"
          >
            {L('Get AI feedback', 'Nhận xét bằng AI')}
          </Button>
          {error && <ErrorState error={error} compact />}
        </Card>
        <Card padding="sm">
          <MetricsPanel metrics={view.submission.metrics} />
        </Card>
      </aside>
    </div>
  )
}

// Phản hồi AI: điểm, diff, lỗi bấm được, từ vựng
function FeedbackView({
  view,
  feedback: fb,
  selfCorrect,
  dirty,
  onOpenEditor,
  ielts,
}: {
  view: WritingSubmissionView
  feedback: WritingFeedback
  selfCorrect: ReactNode
  dirty: boolean
  onOpenEditor: (snippet?: string) => void
  ielts: boolean
}) {
  const L = useL()
  const tx = useTx()
  const toast = useApp((s) => s.toast)
  const refreshGame = useApp((s) => s.refreshGame)
  const [tab, setTab] = useState<'diff' | 'marked' | 'corrected' | 'original'>('diff')
  const [selected, setSelected] = useState<number | null>(null)
  const errorRefs = useRef<(HTMLLIElement | null)[]>([])
  const [savingAll, setSavingAll] = useState(false)
  const [savedAll, setSavedAll] = useState(false)
  const score = view.score ?? 0

  useEffect(() => {
    if (selected !== null) errorRefs.current[selected]?.scrollIntoView({ behavior: scrollBehavior(), block: 'nearest' })
  }, [selected])

  // Lưu từ vựng gợi ý vào sổ từ
  const saveAll = async () => {
    setSavingAll(true)
    let created = 0
    try {
      for (const v of fb.newVocabulary) {
        const res = await api('vocab:save', {
          word: v.word,
          meaningVi: v.meaningVi,
          examples: v.example ? [v.example] : [],
          sourceModule: 'writing',
          sourceRef: `writing:${view.submission.id}`,
        })
        if (res.created) created++
      }
      setSavedAll(true)
      toast({ kind: 'success', title: L(`Saved ${created} new words`, `Đã lưu ${created} từ mới`) })
      void refreshGame()
    } catch (err) {
      toast({ kind: 'error', title: toApiError(err).message })
    } finally {
      setSavingAll(false)
    }
  }

  return (
    <div className="space-y-6" data-testid="writing-feedback">
      <Card className="grid gap-6 md:grid-cols-[auto_1fr]" data-testid="writing-score-card">
        <div className="flex flex-col items-center gap-2">
          <ProgressRing value={score / 10} size={112} stroke={9}>
            <span className="font-display text-title font-normal">{score}</span>
          </ProgressRing>
          <span className="text-caption text-muted">{L('Overall / 10', 'Tổng / 10')}</span>
        </div>
        <div className="space-y-3">
          {/* Một thang chính /10; CEFR (và band IELTS nếu là đề IELTS) chỉ là dòng phụ */}
          <div className="flex flex-wrap items-center gap-2 text-body text-muted" data-testid="writing-equivalent">
            <AiBadge />
            <span className="flex items-center gap-1">
              {L('Equivalent:', 'Tương đương:')} <CefrBadge level={fb.cefrEstimate} />
              {ielts && fb.ieltsBandEstimate !== null && <span>· IELTS ≈ {fb.ieltsBandEstimate.toFixed(1)}</span>}
            </span>
          </div>
          <p className="leading-relaxed">{fb.overallComment}</p>
          <div className="grid gap-x-6 gap-y-2 sm:grid-cols-2" data-testid="writing-scores">
            {(Object.keys(SCORE_LABELS) as (keyof WritingFeedback['scores'])[]).map((k) => (
              <div key={k}>
                <div className="mb-0.5 flex justify-between text-caption">
                  <span className="text-muted">{tx(SCORE_LABELS[k])}</span>
                  <span className="font-semibold tabular-nums">{fb.scores[k]}</span>
                </div>
                <ProgressBar
                  value={fb.scores[k]}
                  max={10}
                  tone={fb.scores[k] >= 7 ? 'success' : fb.scores[k] >= 5 ? 'accent' : 'warning'}
                />
              </div>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-3 border-t border-line pt-3">
            <Button
              variant={dirty ? 'secondary' : 'primary'}
              icon={<SquarePen className="size-4" />}
              onClick={() => onOpenEditor()}
              data-testid="writing-open-selfcorrect"
            >
              {L('Fix it yourself (Round 2)', 'Tự sửa bài (Vòng 2)')}
            </Button>
            <span className="text-body text-muted">
              {fb.errors.length > 0
                ? L(
                    `${fb.errors.length} mistakes to fix – the list stays next to your text`,
                    `${fb.errors.length} lỗi cần sửa – danh sách lỗi nằm ngay cạnh ô sửa`,
                  )
                : L('Polish your text once more', 'Trau chuốt bài thêm một lượt')}
            </span>
          </div>
        </div>
      </Card>

      {/* Vòng 2 ngay dưới thẻ điểm: trái là ô sửa và bài đã chấm, phải là danh sách lỗi dính khi cuộn */}
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_280px] xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-5 self-start">
          {selfCorrect}
          <Card className="min-w-0">
            <TabList
              value={tab}
              onChange={setTab}
              className="mb-4"
              items={[
                { value: 'diff', label: L('Corrections', 'Chỗ sửa') },
                { value: 'marked', label: L('Your mistakes', 'Lỗi của bạn'), count: fb.errors.length },
                { value: 'corrected', label: L('Corrected', 'Bản sửa') },
                { value: 'original', label: L('Original', 'Bản gốc') },
              ]}
            />
            {tab === 'diff' && view.diff && <DiffView ops={view.diff} />}
            {tab === 'marked' && view.marked && (
              <div className="leading-loose whitespace-pre-wrap" data-testid="writing-marked">
                {view.marked.map((seg, i) => {
                  if (seg.errorIndex === null) return <span key={i}>{seg.text}</span>
                  const err = fb.errors[seg.errorIndex]
                  const idx = seg.errorIndex
                  return (
                    <button
                      key={i}
                      onClick={() => setSelected(idx)}
                      title={err ? `${err.correction} – ${err.explanationVi}` : undefined}
                      className={cx(
                        'rounded-control px-0.5 underline decoration-danger decoration-wavy underline-offset-4 transition hover:bg-danger/10',
                        selected === idx && 'bg-danger/15',
                      )}
                    >
                      {seg.text}
                    </button>
                  )
                })}
              </div>
            )}
            {tab === 'corrected' && <p className="leading-loose whitespace-pre-wrap">{fb.correctedText}</p>}
            {tab === 'original' && <p className="leading-loose whitespace-pre-wrap">{view.submission.originalText}</p>}
          </Card>
        </div>

        <aside className="min-w-0">
          <Card padding="sm" className="lg:sticky lg:top-4" data-testid="writing-errors-card">
            <h2 className="mb-1 text-body font-semibold text-muted">
              {L('Mistakes', 'Lỗi sai')} ({fb.errors.length})
            </h2>
            {fb.errors.length === 0 ? (
              <p className="flex items-center gap-2 text-body text-success">
                <CheckCircle2 className="size-4" />{' '}
                {L('No mistakes found – great job!', 'Không phát hiện lỗi – tuyệt vời!')}
              </p>
            ) : (
              <>
                <p className="mb-3 text-caption text-muted">
                  {L('Click a mistake to highlight it in your text.', 'Bấm một lỗi để bôi chỗ đó trong ô sửa.')}
                </p>
                <ul
                  className="max-h-[calc(100vh-14rem)] min-h-40 space-y-2 overflow-y-auto pr-1"
                  data-testid="writing-errors"
                >
                  {fb.errors.map((e, i) => {
                    const cat = CATEGORY_LABELS[e.category]
                    return (
                      <li
                        key={i}
                        ref={(el) => {
                          errorRefs.current[i] = el
                        }}
                      >
                        <button
                          onClick={() => {
                            setSelected(i)
                            setTab('marked')
                            onOpenEditor(e.original)
                          }}
                          className={cx(
                            'w-full rounded-card border p-3 text-left text-body transition',
                            selected === i
                              ? 'border-accent bg-accent/10'
                              : 'border-line bg-surface-2 hover:border-line-strong',
                          )}
                        >
                          <Badge tone={cat.tone}>{tx(cat)}</Badge>
                          <div className="mt-1.5">
                            <span className="text-danger line-through">{e.original}</span> →{' '}
                            <span className="font-medium text-success">{e.correction || '∅'}</span>
                          </div>
                          <p className="mt-1 text-caption text-muted">{e.explanationVi}</p>
                        </button>
                      </li>
                    )
                  })}
                </ul>
              </>
            )}
          </Card>
        </aside>
      </div>

      <div className="grid gap-5 md:grid-cols-2">
        {fb.naturalAlternatives.length > 0 && (
          <Section title={L('Sound more natural', 'Diễn đạt tự nhiên hơn')} className="mb-0">
            <ul className="space-y-2">
              {fb.naturalAlternatives.map((a, i) => (
                <li key={i} className="rounded-card border border-line bg-surface p-3 text-body">
                  <span className="text-muted">{a.original}</span> →{' '}
                  <span className="font-medium text-accent">{a.better}</span>
                  <p className="mt-1 text-caption text-faint">{a.why}</p>
                </li>
              ))}
            </ul>
          </Section>
        )}
        {fb.newVocabulary.length > 0 && (
          <Section
            title={L('New vocabulary', 'Từ vựng mới')}
            className="mb-0"
            actions={
              <Button
                size="sm"
                variant={savedAll ? 'success' : 'secondary'}
                loading={savingAll}
                disabled={savedAll}
                icon={<BookmarkPlus className="size-4" />}
                onClick={saveAll}
                data-testid="writing-save-words"
              >
                {savedAll ? L('Saved', 'Đã lưu') : L('Save all', 'Lưu tất cả')}
              </Button>
            }
          >
            <ul className="space-y-2">
              {fb.newVocabulary.map((v) => (
                <li
                  key={v.word}
                  className="flex items-start justify-between gap-2 rounded-card border border-line bg-surface p-3 text-body"
                >
                  <div>
                    <span className="font-display text-body-lg font-semibold">{v.word}</span>{' '}
                    <span className="text-muted">– {v.meaningVi}</span>
                    {v.example && <p className="mt-0.5 text-caption text-faint italic">{v.example}</p>}
                  </div>
                  <SaveWordButton
                    compact
                    sourceModule="writing"
                    sourceRef={`writing:${view.submission.id}`}
                    seed={{ word: v.word, meaningVi: v.meaningVi, example: v.example }}
                  />
                </li>
              ))}
            </ul>
          </Section>
        )}
      </div>

      {fb.studyTopics.length > 0 && <StudyTopics topics={fb.studyTopics} />}

      {/* Số đo văn bản và danh sách tự kiểm tra là thông tin phụ: gập lại ở cuối trang */}
      <details className="rounded-card border border-line bg-surface p-4">
        <summary className="flex cursor-pointer items-center gap-2 text-body font-semibold text-muted">
          <ListChecks className="size-4" /> {L('Text measures and checklist', 'Số đo bài viết và danh sách tự kiểm tra')}
        </summary>
        <div className="mt-3 grid items-start gap-5 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <Checklist items={view.checklist} />
          <MetricsPanel metrics={view.submission.metrics} hideLevel />
        </div>
      </details>
    </div>
  )
}

// 'Nên ôn tiếp': chủ điểm khớp một bài Ngữ pháp thì thành liên kết mở bài đó
function StudyTopics({ topics }: { topics: string[] }) {
  const L = useL()
  const q = useApi('grammar:overview', undefined, [])
  const grammar = q.data?.castles.flatMap((c) => c.topics) ?? []
  return (
    <Section title={L('Study next', 'Nên ôn tiếp')} className="mb-0">
      <div className="flex flex-wrap gap-2" data-testid="writing-study-topics">
        {topics.map((t) => {
          const hit = matchGrammarTopic(t, grammar)
          const chip = 'inline-flex min-h-8 items-center gap-1.5 rounded-control px-3 py-1 text-body font-medium'
          return hit ? (
            <Link
              key={t}
              to={`/grammar/${hit.id}`}
              title={L(`Open grammar lesson: ${hit.title}`, `Mở bài ngữ pháp: ${hit.title}`)}
              className={cx(chip, 'bg-info/15 text-info transition hover:bg-info/25')}
              data-testid="writing-study-link"
            >
              {t} <ArrowRight className="size-3.5" />
            </Link>
          ) : (
            <span key={t} className={cx(chip, 'bg-surface-3 text-muted')}>
              {t}
            </span>
          )
        })}
      </div>
    </Section>
  )
}

// Vòng 2: tự sửa
function SelfCorrect({
  view,
  setView,
  editorRef,
  onDirtyChange,
}: {
  view: WritingSubmissionView
  setView: (v: WritingSubmissionView) => void
  editorRef: RefObject<HTMLTextAreaElement | null>
  onDirtyChange: (dirty: boolean) => void
}) {
  const L = useL()
  const s = view.submission
  const fb = s.feedback
  const [text, setText] = useState(s.selfCorrectedText ?? s.originalText)
  const [recheck, setRecheck] = useState<WritingRecheck | null>(null)
  const submit = useAction(() => api('writing:selfCorrect', { id: s.id, text, useAi: !!fb }))
  const changed = text.trim() !== (s.selfCorrectedText ?? s.originalText).trim()
  useEffect(() => onDirtyChange(changed), [changed, onDirtyChange])
  const fixes = recheck ? { fixed: recheck.fixed, remaining: recheck.remaining } : view.fixes
  const errors = fb?.errors ?? []
  const pct = fixes && errors.length ? fixes.fixed.length / errors.length : null

  const run = async () => {
    const res = await submit.run()
    if (!res) return
    setRecheck(res.recheck)
    setView(res.view)
  }

  return (
    <Card className="scroll-mt-4 space-y-4" data-testid="writing-selfcorrect">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-display text-subtitle font-semibold">
            {L('Round 2: fix it yourself', 'Vòng 2: tự sửa bài')}
          </h2>
          <p className="text-body text-muted">
            {fb
              ? L(
                  'Correct your mistakes without copying the corrected version – it is the fastest way to stop repeating them.',
                  'Tự sửa lỗi mà không chép bản sửa – đây là cách nhanh nhất để không lặp lại lỗi.',
                )
              : L(
                  'Re-read your text with the checklist and improve it.',
                  'Đọc lại bài theo danh sách kiểm tra và cải thiện bài viết.',
                )}
          </p>
        </div>
      </div>
      <Textarea
        ref={editorRef}
        value={text}
        onChange={(e) => setText(e.target.value)}
        maxLength={12000}
        className="min-h-60 text-body-read"
        data-testid="writing-selfcorrect-text"
        aria-label={L('Your revised text', 'Bài đã sửa')}
      />
      <div className="flex flex-wrap items-center justify-between gap-2">
        {s.selfCorrectedText !== null && !changed ? (
          <span className="text-body text-success">{L('Revision saved', 'Đã lưu bản sửa')}</span>
        ) : (
          <span />
        )}
        <div className="flex gap-2">
          <Button variant="ghost" icon={<RotateCcw className="size-4" />} onClick={() => setText(s.originalText)}>
            {L('Reset', 'Đặt lại')}
          </Button>
          <Button
            variant="primary"
            icon={<Send className="size-4" />}
            loading={submit.pending}
            disabled={!text.trim() || !changed}
            onClick={run}
            data-testid="writing-selfcorrect-submit"
          >
            {L('Check my revision', 'Kiểm tra bản sửa')}
          </Button>
        </div>
      </div>
      {submit.error && <ErrorState error={submit.error} compact />}

      {fixes && errors.length > 0 && pct !== null && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="space-y-3 rounded-card border border-line bg-surface-2 p-4"
          data-testid="writing-recheck"
        >
          <div className="flex items-center justify-between text-body">
            <span>
              {L(
                `Fixed ${fixes.fixed.length} of ${errors.length} mistakes`,
                `Đã sửa ${fixes.fixed.length}/${errors.length} lỗi`,
              )}
              <Badge className="ml-2">{L('rough estimate', 'ước lượng thô')}</Badge>
            </span>
            <span className="font-semibold tabular-nums">{Math.round(pct * 100)}%</span>
          </div>
          <ProgressBar value={pct} tone={pct >= 0.8 ? 'success' : 'accent'} />
          {fixes.remaining.length > 0 && (
            <ul className="space-y-1 text-body">
              {fixes.remaining.map((i) => {
                const e = errors[i]
                return e ? (
                  <li key={i} className="text-muted">
                    • <span className="text-danger">{e.original}</span> – {e.explanationVi}
                  </li>
                ) : null
              })}
            </ul>
          )}
          {recheck?.ai && (
            <div className="space-y-2 border-t border-line pt-3 text-body">
              <div className="flex items-center gap-2">
                <AiBadge /> <span className="font-semibold">{recheck.ai.score}/10</span>
              </div>
              <p>{recheck.ai.comment}</p>
              {recheck.ai.remainingIssues.map((r, i) => (
                <p key={i} className="text-muted">
                  <span className="text-danger line-through">{r.original}</span> →{' '}
                  <span className="text-success">{r.correction}</span> · {r.explanationVi}
                </p>
              ))}
            </div>
          )}
          {recheck?.aiError && (
            <ErrorState
              compact
              error={
                new ApiError({
                  code: recheck.aiError.code,
                  message: recheck.aiError.message,
                  hint: recheck.aiError.hint,
                })
              }
            />
          )}
        </motion.div>
      )}
      {view.revisionDiff && (
        <details className="rounded-card border border-line p-3 text-body">
          <summary className="cursor-pointer text-muted">
            {L('Compare your revision with your first draft', 'So sánh bản sửa với bản đầu')}
          </summary>
          <DiffView ops={view.revisionDiff} className="mt-2" />
        </details>
      )}
    </Card>
  )
}

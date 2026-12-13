// Kết quả bài viết: phản hồi AI (điểm, chỗ sửa, lỗi bấm được, diễn đạt tự nhiên, từ mới) hoặc kiểm tra offline,
// và vòng hai tự sửa (kiểm tra offline + AI kiểm tra lại)
import {
  BookmarkPlus,
  CheckCircle2,
  ChevronRight,
  History,
  ListChecks,
  PenLine,
  RotateCcw,
  Send,
  Sparkles,
  Trophy,
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import type { WritingFeedback } from '@shared/types'
import { useOnline } from '@shared/useOnline'
import { rewriteLabel, writingLevelLine, WRITING_TEXT } from '@shared/writingStudio'
import { usePageTitle } from '../../../components/Page'
import {
  Button,
  Card,
  Chip,
  cx,
  NotFoundState,
  Notice,
  ProgressBar,
  SectionTitle,
  Segmented,
} from '../../../components/ui'
import { aiErrorText } from '../../../lib/ai'
import { matchTopic } from '../../../lib/en-core/grammar'
import { hasWord, saveWordsRows } from '../../../lib/en-media/common'
import { buildView, submissionTitle, type Submission, type SubmissionView } from '../../../lib/en-produce/writing'
import { useApp } from '../../../store'
import { analyzeSubmission, currentSubmission, promptById, selfCorrect } from './data'
import {
  CATEGORY_LABELS,
  CefrChip,
  Checklist,
  DiffView,
  fmtDate,
  MetricsPanel,
  OfflineCheckHelp,
  SCORE_LABELS,
  taskMeta,
  TEXTAREA_CLS,
} from './shared'
import { scrollBehavior } from '../../../lib/motion'

interface NavState {
  xp?: number
  aiError?: string | null
}

export default function ResultScreen() {
  const { key: rawKey = '' } = useParams()
  const key = decodeURIComponent(rawKey)
  const cache = useApp((s) => s.cache)
  const location = useLocation()
  const nav = (location.state ?? {}) as NavState
  usePageTitle('Kết quả bài viết', { back: '/writing' })
  const s = useMemo(() => {
    const r = cache?.rows.writing_submissions?.[key]
    return r && !r.deleted ? currentSubmission(key) : null
  }, [cache, key])
  if (!s)
    return (
      <NotFoundState
        title="Không tìm thấy bài viết"
        message="Có thể bài đã bị xóa hoặc chưa đồng bộ về máy này."
        backTo="/writing/history"
        backLabel="Về lịch sử bài viết"
      />
    )
  return <Result key={key} s={s} nav={nav} />
}

function Result({ s, nav }: { s: Submission; nav: NavState }) {
  const navigate = useNavigate()
  const prompt = promptById(s.promptId)
  const view = useMemo(() => buildView(s, prompt), [s, prompt])
  const fb = s.feedback
  const meta = taskMeta(s.taskType)
  const [aiError, setAiError] = useState<string | null>(nav.aiError ?? null)
  const [analyzing, setAnalyzing] = useState(false)
  // Ô sửa của Vòng 2: nút chính ở thẻ điểm cuộn tới và đặt con trỏ vào đây
  const fixRef = useRef<HTMLTextAreaElement | null>(null)
  const goFix = () => {
    const el = fixRef.current
    if (!el) return
    el.scrollIntoView({ behavior: scrollBehavior(), block: 'center' })
    el.focus({ preventScroll: true })
  }
  const selfCorrect = <SelfCorrect s={s} view={view} fixRef={fixRef} />

  // Xin (lại) phản hồi AI cho bài đã lưu
  const analyze = async () => {
    setAiError(null)
    setAnalyzing(true)
    try {
      await analyzeSubmission(s.key)
    } catch (e) {
      setAiError(aiErrorText(e))
    } finally {
      setAnalyzing(false)
    }
  }

  return (
    <div className="space-y-3 pb-6">
      <header className="px-1">
        <div className="mb-1 flex flex-wrap items-center gap-2 text-caption text-muted">
          <Chip tone="accent">
            <meta.icon className="size-3" />
            {meta.vi}
          </Chip>
          {prompt && <CefrChip level={prompt.cefr} />}
          <span>{fmtDate(s.createdAt, true)}</span>
          {nav.xp ? (
            <Chip tone="warning">
              <Trophy className="size-3" />+{nav.xp} XP
            </Chip>
          ) : null}
        </div>
        <h1 className="text-subtitle font-semibold leading-snug">{submissionTitle(s, prompt)}</h1>
      </header>

      {aiError && !fb && (
        <Notice tone="danger">
          <p>{aiError}</p>
          <p className="mt-1 text-muted">Bài viết của bạn đã được lưu.</p>
          <Button size="sm" className="mt-2" loading={analyzing} onClick={() => void analyze()}>
            Phân tích lại
          </Button>
        </Notice>
      )}

      {/* Vòng 2 nằm ngay sau danh sách lỗi (bản AI) hoặc danh sách tự kiểm tra (bản trong máy) – d-en-productive-03 */}
      {fb ? (
        <FeedbackView s={s} view={view} fb={fb} onFix={goFix} selfCorrect={selfCorrect} />
      ) : (
        <OfflineView s={s} view={view} onAnalyze={analyze} analyzing={analyzing} selfCorrect={selfCorrect} />
      )}

      <div className="grid grid-cols-2 gap-2">
        <Button icon={<History className="size-4" />} onClick={() => navigate('/writing/history')}>
          Lịch sử
        </Button>
        <Button
          icon={<PenLine className="size-4" />}
          onClick={() =>
            navigate(prompt ? `/writing/write?prompt=${encodeURIComponent(prompt.id)}` : '/writing/write?free=1')
          }
        >
          {rewriteLabel(!!prompt)}
        </Button>
      </div>
    </div>
  )
}

// Kết quả offline (chưa có AI)
function OfflineView({
  s,
  view,
  onAnalyze,
  analyzing,
  selfCorrect,
}: {
  s: Submission
  view: SubmissionView
  onAnalyze: () => Promise<void>
  analyzing: boolean
  selfCorrect: ReactNode
}) {
  const online = useOnline()
  return (
    <>
      {/* Việc chính của bài chưa chấm: xin AI nhận xét (ngoại tuyến thì khóa, ghi Cần mạng) */}
      <Card className="space-y-3" data-testid="writing-analyze">
        <p className="flex items-center gap-2 text-body font-medium">
          <Sparkles className="size-4 text-accent" /> Muốn nhận xét chi tiết?
        </p>
        <Button
          variant="primary"
          className="w-full"
          loading={analyzing}
          disabled={!online}
          onClick={() => void onAnalyze()}
        >
          {online ? 'Nhận xét bằng AI' : 'Nhận xét bằng AI · Cần mạng'}
        </Button>
      </Card>
      <Card>
        <div className="mb-2 flex items-center justify-between gap-2">
          <h2 className="font-semibold">Kiểm tra trong máy</h2>
          <span className="flex items-center">
            <Chip>ước lượng thô</Chip>
            <OfflineCheckHelp />
          </span>
        </div>
        <p className="mb-3 text-body text-muted">
          Các mục này được đo tự động, không dùng AI. Chúng không phát hiện hết lỗi ngữ pháp – hãy dùng gợi ý để tự rà
          soát bài.
        </p>
        <Checklist items={view.checklist} />
      </Card>
      {selfCorrect}
      <details className="rounded-card border border-line bg-surface p-4">
        <summary className="cursor-pointer text-body font-semibold text-muted">Bài gốc</summary>
        <p className="mt-3 whitespace-pre-wrap break-words leading-loose">{s.originalText}</p>
      </details>
      <details className="rounded-card border border-line bg-surface p-4">
        <summary className="cursor-pointer text-body font-semibold text-muted">Số đo bài viết</summary>
        <div className="mt-3">
          <MetricsPanel metrics={s.metrics} />
        </div>
      </details>
    </>
  )
}

type Tab = 'diff' | 'marked' | 'corrected' | 'original'

// Phản hồi AI: điểm, diff, lỗi bấm được, từ vựng
function FeedbackView({
  s,
  view,
  fb,
  onFix,
  selfCorrect,
}: {
  s: Submission
  view: SubmissionView
  fb: WritingFeedback
  onFix: () => void
  selfCorrect: ReactNode
}) {
  const cache = useApp((st) => st.cache)
  const [tab, setTab] = useState<Tab>('diff')
  const [selected, setSelected] = useState<number | null>(null)
  const errorRefs = useRef<(HTMLLIElement | null)[]>([])
  const [savedMsg, setSavedMsg] = useState<string | null>(null)
  const score = view.score ?? 0
  const levelLine = writingLevelLine(fb.cefrEstimate, fb.ieltsBandEstimate, s.taskType)
  // Chủ điểm "Nên ôn tiếp" khớp được bài ngữ pháp thì thành liên kết
  const topics = useMemo(() => fb.studyTopics.map((t) => ({ label: t, topic: matchTopic(t) })), [fb.studyTopics])

  useEffect(() => {
    if (selected !== null) errorRefs.current[selected]?.scrollIntoView({ behavior: scrollBehavior(), block: 'nearest' })
  }, [selected])

  const unsaved = fb.newVocabulary.filter((v) => !hasWord(cache, v.word))
  // Lưu từ gợi ý vào kho từ (kèm lịch ôn) như vocab:save của desktop
  const saveWords = (list: WritingFeedback['newVocabulary']) => {
    const st = useApp.getState()
    const res = saveWordsRows(
      st.cache,
      list.map((v) => ({
        word: v.word,
        meaningVi: v.meaningVi,
        examples: v.example ? [v.example] : [],
        sourceModule: 'writing',
        sourceRef: `writing:${s.key}`,
      })),
      new Date(),
      'save',
    )
    st.commit(res.rows)
    setSavedMsg(res.added ? `Đã lưu ${res.added} từ mới vào kho từ.` : 'Các từ này đã có trong kho từ.')
  }

  return (
    <>
      {/* Một thang chính /10; CEFR (và band nếu là đề IELTS) chỉ là dòng phụ "Tương đương" (d-en-productive-03) */}
      <Card data-testid="writing-score">
        <div className="flex items-center gap-4">
          <div className="flex size-20 shrink-0 flex-col items-center justify-center rounded-full border-4 border-accent/60">
            <span className="text-title font-semibold tabular-nums">{score}</span>
            <span className="text-caption text-muted">{WRITING_TEXT.vi.scoreOf}</span>
          </div>
          <div className="min-w-0 space-y-1.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <Chip tone="accent">
                <Sparkles className="size-3" /> AI
              </Chip>
              {levelLine && (
                <span className="text-caption text-muted" data-testid="writing-level">
                  {levelLine}
                </span>
              )}
            </div>
            <p className="text-body leading-relaxed">{fb.overallComment}</p>
          </div>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-x-4 gap-y-2">
          {(Object.keys(SCORE_LABELS) as (keyof WritingFeedback['scores'])[]).map((k) => (
            <div key={k}>
              <div className="mb-0.5 flex justify-between text-caption">
                <span className="text-muted">{SCORE_LABELS[k]}</span>
                <span className="font-semibold tabular-nums">{fb.scores[k]}</span>
              </div>
              <ProgressBar
                value={fb.scores[k] / 10}
                tone={fb.scores[k] >= 7 ? 'success' : fb.scores[k] >= 5 ? 'accent' : 'warning'}
              />
            </div>
          ))}
        </div>
        <Button
          variant="primary"
          className="mt-4 w-full"
          icon={<PenLine className="size-4" />}
          onClick={onFix}
          data-testid="writing-fix"
        >
          {WRITING_TEXT.vi.selfCorrect}
        </Button>
      </Card>

      <Card>
        <Segmented<Tab>
          value={tab}
          onChange={setTab}
          options={[
            { value: 'diff', label: 'Chỗ sửa' },
            { value: 'marked', label: `Lỗi (${fb.errors.length})` },
            { value: 'corrected', label: 'Bản sửa' },
            { value: 'original', label: 'Bản gốc' },
          ]}
        />
        <div className="mt-3">
          {tab === 'diff' && view.diff && <DiffView ops={view.diff} />}
          {tab === 'marked' && view.marked && (
            <div className="whitespace-pre-wrap break-words leading-loose">
              {view.marked.map((seg, i) => {
                if (seg.errorIndex === null) return <span key={i}>{seg.text}</span>
                const idx = seg.errorIndex
                return (
                  <button
                    key={i}
                    type="button"
                    onClick={() => setSelected(idx)}
                    className={cx(
                      'rounded-control px-0.5 underline decoration-danger decoration-wavy underline-offset-4',
                      selected === idx && 'bg-danger/15',
                    )}
                  >
                    {seg.text}
                  </button>
                )
              })}
              <p className="mt-2 text-caption text-faint">Chạm vào chỗ gạch sóng để xem giải thích bên dưới.</p>
            </div>
          )}
          {tab === 'corrected' && <p className="whitespace-pre-wrap break-words leading-loose">{fb.correctedText}</p>}
          {tab === 'original' && <p className="whitespace-pre-wrap break-words leading-loose">{s.originalText}</p>}
        </div>
      </Card>

      <SectionTitle>Lỗi sai ({fb.errors.length})</SectionTitle>
      {fb.errors.length === 0 ? (
        <Card>
          <p className="flex items-center gap-2 text-body text-success">
            <CheckCircle2 className="size-4" /> Không phát hiện lỗi – tuyệt vời!
          </p>
        </Card>
      ) : (
        <ul className="space-y-2">
          {fb.errors.map((e, i) => {
            const cat = CATEGORY_LABELS[e.category] ?? CATEGORY_LABELS.grammar
            return (
              <li
                key={i}
                ref={(el) => {
                  errorRefs.current[i] = el
                }}
              >
                <button
                  type="button"
                  onClick={() => {
                    setSelected(i)
                    setTab('marked')
                  }}
                  className={cx(
                    'w-full rounded-card border p-3 text-left text-body',
                    selected === i ? 'border-accent bg-accent/10' : 'border-line bg-surface',
                  )}
                >
                  <Chip tone={cat.tone}>{cat.vi}</Chip>
                  <div className="mt-1.5 break-words">
                    <span className="text-danger line-through">{e.original}</span> →{' '}
                    <span className="font-medium text-success">{e.correction || '∅'}</span>
                  </div>
                  <p className="mt-1 text-caption text-muted">{e.explanationVi}</p>
                </button>
              </li>
            )
          })}
        </ul>
      )}

      {selfCorrect}

      {fb.naturalAlternatives.length > 0 && (
        <>
          <SectionTitle>Diễn đạt tự nhiên hơn</SectionTitle>
          <ul className="space-y-2">
            {fb.naturalAlternatives.map((a, i) => (
              <li key={i} className="rounded-card border border-line bg-surface p-3 text-body">
                <span className="text-muted">{a.original}</span> →{' '}
                <span className="font-medium text-accent">{a.better}</span>
                <p className="mt-1 text-caption text-faint">{a.why}</p>
              </li>
            ))}
          </ul>
        </>
      )}

      {fb.newVocabulary.length > 0 && (
        <>
          <SectionTitle
            action={
              <Button
                size="sm"
                variant={unsaved.length ? 'secondary' : 'success'}
                disabled={!unsaved.length}
                icon={<BookmarkPlus className="size-4" />}
                onClick={() => saveWords(unsaved)}
              >
                {unsaved.length ? 'Lưu tất cả' : 'Đã lưu'}
              </Button>
            }
          >
            Từ vựng mới
          </SectionTitle>
          {savedMsg && <p className="px-1 pb-2 text-caption text-success">{savedMsg}</p>}
          <ul className="space-y-2">
            {fb.newVocabulary.map((v) => {
              const saved = hasWord(cache, v.word)
              return (
                <li
                  key={v.word}
                  className="flex items-start justify-between gap-2 rounded-card border border-line bg-surface p-3 text-body"
                >
                  <div className="min-w-0">
                    <span className="font-semibold">{v.word}</span> <span className="text-muted">– {v.meaningVi}</span>
                    {v.example && <p className="mt-0.5 text-caption italic text-faint">{v.example}</p>}
                  </div>
                  <Button
                    size="sm"
                    variant={saved ? 'success' : 'ghost'}
                    disabled={saved}
                    aria-label={saved ? 'Đã lưu' : `Lưu từ ${v.word}`}
                    icon={<BookmarkPlus className="size-4" />}
                    onClick={() => saveWords([v])}
                  />
                </li>
              )
            })}
          </ul>
        </>
      )}

      {fb.studyTopics.length > 0 && (
        <>
          <SectionTitle>{WRITING_TEXT.vi.studyNext}</SectionTitle>
          <div className="flex flex-wrap gap-2 px-1" data-testid="writing-study">
            {topics.map(({ label, topic }) =>
              topic ? (
                <Link
                  key={label}
                  to={`/grammar/topic/${topic.id}`}
                  className="inline-flex min-h-11 items-center gap-1 rounded-control border border-line bg-surface px-3 text-footnote font-medium text-accent active:bg-surface-2"
                >
                  {label}
                  <ChevronRight className="size-4" />
                </Link>
              ) : (
                <Chip key={label} tone="neutral" className="px-2.5 py-1 text-caption">
                  {label}
                </Chip>
              ),
            )}
          </div>
        </>
      )}

      <details className="mt-3 rounded-card border border-line bg-surface p-4">
        <summary className="flex cursor-pointer items-center gap-2 text-body font-semibold text-muted">
          <ListChecks className="size-4" /> Danh sách tự kiểm tra trong máy
        </summary>
        <div className="mt-3">
          <Checklist items={view.checklist} />
        </div>
      </details>
      <details className="rounded-card border border-line bg-surface p-4">
        <summary className="cursor-pointer text-body font-semibold text-muted">Số đo bài viết</summary>
        <div className="mt-3">
          <MetricsPanel metrics={s.metrics} />
        </div>
      </details>
    </>
  )
}

interface RecheckState {
  fixed: number[]
  remaining: number[]
  ai: {
    comment: string
    score: number
    remainingIssues: { original: string; correction: string; explanationVi: string }[]
  } | null
  aiError: string | null
}

// Vòng 2: tự sửa bài
function SelfCorrect({
  s,
  view,
  fixRef,
}: {
  s: Submission
  view: SubmissionView
  fixRef: RefObject<HTMLTextAreaElement | null>
}) {
  const fb = s.feedback
  const base = s.selfCorrectedText ?? s.originalText
  const [text, setText] = useState(base)
  const [recheck, setRecheck] = useState<RecheckState | null>(null)
  const [pending, setPending] = useState(false)
  const changed = text.trim() !== base.trim()
  const fixes = recheck ?? view.fixes
  const errors = fb?.errors ?? []
  const pct = fixes && errors.length ? fixes.fixed.length / errors.length : null

  const run = async () => {
    setPending(true)
    try {
      const res = await selfCorrect(s.key, text, !!fb)
      setRecheck({ ...res, aiError: res.aiError ? aiErrorText(res.aiError) : null })
    } finally {
      setPending(false)
    }
  }

  return (
    <Card className="space-y-3" data-testid="writing-self-correct">
      <div>
        <h2 className="font-semibold">{WRITING_TEXT.vi.selfCorrectTitle}</h2>
        <p className="text-body text-muted">
          {fb
            ? 'Tự sửa lỗi mà không chép bản sửa – đây là cách nhanh nhất để không lặp lại lỗi.'
            : 'Đọc lại bài theo danh sách kiểm tra và cải thiện bài viết.'}
        </p>
      </div>
      <textarea
        ref={fixRef}
        value={text}
        onChange={(e) => setText(e.target.value)}
        maxLength={12000}
        aria-label="Bài đã sửa"
        className={cx(TEXTAREA_CLS, 'min-h-48')}
      />
      <div className="flex items-center justify-between gap-2">
        {s.selfCorrectedText !== null && !changed ? (
          <span className="text-body text-success">Đã lưu bản sửa</span>
        ) : !changed ? (
          // Duyệt GĐ4: nút bị khóa có lý do
          <span className="text-footnote text-muted">Sửa ít nhất một chỗ để kiểm tra</span>
        ) : (
          <span />
        )}
        <div className="flex gap-2">
          <Button variant="ghost" icon={<RotateCcw className="size-4" />} onClick={() => setText(s.originalText)}>
            Đặt lại
          </Button>
          {/* Thành nút chính khi đã có chỗ sửa; trước đó nút chính là "Tự sửa bài" ở thẻ điểm */}
          <Button
            variant={changed ? 'primary' : 'secondary'}
            icon={<Send className="size-4" />}
            loading={pending}
            disabled={!text.trim() || !changed}
            onClick={() => void run()}
          >
            Kiểm tra bản sửa
          </Button>
        </div>
      </div>

      {fixes && errors.length > 0 && pct !== null && (
        <div className="space-y-3 rounded-card border border-line bg-surface-2 p-3">
          <div className="flex items-center justify-between gap-2 text-body">
            <span>
              Đã sửa {fixes.fixed.length}/{errors.length} lỗi <Chip>ước lượng thô</Chip>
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
                <Chip tone="accent">
                  <Sparkles className="size-3" /> AI
                </Chip>
                <span className="font-semibold">{recheck.ai.score}/10</span>
              </div>
              <p>{recheck.ai.comment}</p>
              {recheck.ai.remainingIssues.map((r, i) => (
                <p key={i} className="break-words text-muted">
                  <span className="text-danger line-through">{r.original}</span> →{' '}
                  <span className="text-success">{r.correction}</span> · {r.explanationVi}
                </p>
              ))}
            </div>
          )}
          {recheck?.aiError && <Notice tone="warning">AI chưa kiểm tra được bản sửa: {recheck.aiError}</Notice>}
        </div>
      )}
      {view.revisionDiff && (
        <details className="rounded-card border border-line p-3 text-body">
          <summary className="cursor-pointer text-muted">So sánh bản sửa với bản đầu</summary>
          <DiffView ops={view.revisionDiff} className="mt-2" />
        </details>
      )}
    </Card>
  )
}

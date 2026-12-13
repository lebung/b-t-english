// Ngân hàng câu hỏi ISTQB trên điện thoại (như desktop BankPage): duyệt/gắn cờ/loại, sửa đáp án thành phiên bản mới,
// kiểm tra lại bằng AI, tạo câu cho một LO, nhập câu từ ảnh chụp hoặc văn bản, hỏi gia sư và phản biện đáp án từng câu
import {
  Camera,
  Check,
  ChevronDown,
  ClipboardCheck,
  EyeOff,
  FileText,
  Flag,
  ImagePlus,
  MessageCircleQuestion,
  RefreshCw,
  Scale,
  Search,
  Smartphone,
  Sparkles,
  X,
} from 'lucide-react'
import { useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { DIFFICULTY_VI, QUALITY_STAGE_VI, type QuestionStatus } from '@modules/istqb/shared/types'
import { ISTQB_TERMS, kLabel } from '@shared/istqbLabels'
import { Markdown } from '../../components/Markdown'
import { usePageTitle } from '../../components/Page'
import { Button, Card, Chip, Empty, Input, Notice, Segmented, Sheet, SubTabs, cx } from '../../components/ui'
import { aiErrorText } from '../../lib/ai'
import {
  aiOnlyOf,
  answerByOf,
  bankOrder,
  difficultyOf,
  humanReviewedOf,
  isPrivateQuestion,
  reviewedOfBank,
  runDispute,
  runGenerate,
  runImport,
  runReviewQuestion,
  setStatusWrites,
  SOURCE_VI,
  STATUS_VI,
  VERDICT_VI,
  type AddResult,
  type Versioned,
} from '../../lib/istqb-practice/bank'
import { prepareImage } from '../../lib/istqb-practice/image'
import { applyWrites } from '../../lib/istqb-practice/local'
import { askTutor, questionThread, threadMessages } from '../../lib/istqb-practice/tutor'
import { PracticeError } from '../../lib/istqb-practice/types'
import { useApp } from '../../store'
import {
  ask,
  ChatMessages,
  fmtDate,
  newRowKey,
  now,
  loName,
  OptionButton,
  SYLLABUS,
  useIstqb,
  usePracticeData,
  useRunning,
  uuid,
} from './parts'
import { NAMES } from '@shared/names'
import { needsNetwork, useOnline } from '@shared/useOnline'
import { StatStrip } from '../../components/NextStep'
import { homeOverview } from '../../lib/istqb-analysis/views'
import { firstTabWithData } from '@shared/istqbProgress'
import { PASS_PCT } from '../../lib/istqb-analysis/kit'

const STATUSES: QuestionStatus[] = ['needs_review', 'flagged', 'approved', 'rejected']

// Số liệu duyệt câu (PLAN UX 2.3: chuyển từ trang chủ sang đây): một hàng 4 con số và lời nhắc ghép đề chuẩn
function BankStats() {
  const { done, questions } = useIstqb()
  const ov = useMemo(() => homeOverview(done, questions), [done, questions])
  return (
    <div data-testid="istqb-bank-stats">
      <StatStrip
        items={[
          { label: 'Câu luyện đã duyệt', value: ov.bank.practice },
          { label: 'Câu đề mẫu', value: ov.bank.official },
          { label: 'Chờ duyệt', value: ov.bank.pendingReview },
          { label: 'Gắn cờ', value: ov.bank.flagged, tone: ov.bank.flagged > 0 ? 'warning' : undefined },
        ]}
      />
      {ov.standardMissing > 0 && (
        <p className="mt-2 px-1 text-caption text-warning">Ngân hàng câu hỏi chưa đủ để ghép đề chuẩn 40 câu.</p>
      )}
      <p className="mt-2 px-1 text-caption text-muted">
        Câu đề mẫu chính thức nhập trên máy tính, đồng bộ qua tài khoản của bạn. Câu luyện tập do B&T biên soạn, không
        phải câu hỏi chính thức của ISTQB. Ngưỡng đạt {PASS_PCT}%.
      </p>
    </div>
  )
}
const STATUS_TONE = { needs_review: 'warning', flagged: 'danger', approved: 'success', rejected: 'neutral' } as const
const PAGE = 20

// Lỗi thao tác → lời nhắn (lỗi AI dùng lời nhắn thân thiện)
const errText = (e: unknown) => (e instanceof PracticeError ? e.message : aiErrorText(e))
const sorted = (keys: string[]) => keys.slice().sort().join(', ')

// Hội thoại riêng của một câu: hỏi gia sư, hoặc phản biện đáp án bằng phương án bạn chọn
function DiscussionSheet({ q, open, onClose }: { q: Versioned; open: boolean; onClose: () => void }) {
  const { messages } = usePracticeData()
  const running = useRunning()
  const thread = useMemo(() => questionThread(q.id), [q.id])
  const view = threadMessages(messages, thread)
  const [text, setText] = useState('')
  const [pick, setPick] = useState<string[]>([])
  const [busy, setBusy] = useState<'ask' | 'dispute' | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [outcome, setOutcome] = useState<string | null>(null)
  const differs = pick.length === q.select && sorted(pick) !== sorted(q.answer)
  const canDispute = q.answer.length > 0 && differs && text.trim().length >= 5
  const priv = isPrivateQuestion(q)

  const send = async (kind: 'ask' | 'dispute') => {
    setBusy(kind)
    setErr(null)
    setOutcome(null)
    try {
      if (kind === 'ask') {
        const r = await askTutor(
          ask,
          {
            text: text.trim().slice(0, 1000),
            questionId: q.id,
            reviewed: reviewedOfBank(q),
            context: { questionId: q.id, version: q.version },
            private: priv,
            messages,
          },
          now,
          newRowKey,
          uuid,
        )
        applyWrites(r)
        if (r.aiError)
          setOutcome(`AI chưa trả lời được (${aiErrorText(r.aiError)}) – câu trả lời ghép từ tài liệu có sẵn.`)
      } else {
        const r = await runDispute(ask, { q, answer: pick, reason: text, hidden: !!running }, now, newRowKey)
        applyWrites(r.writes)
        setOutcome(
          [
            VERDICT_VI[r.verdict],
            r.changed ? `Đáp án đã đổi thành ${r.correctAnswer.join(', ')} (phiên bản mới, bản cũ vẫn giữ).` : '',
            r.flagged ? 'Đáp án in trong nguồn không tự đổi – câu đã được gắn cờ để bạn đối chiếu tài liệu gốc.' : '',
          ]
            .filter(Boolean)
            .join(' '),
        )
        setPick([])
      }
      setText('')
    } catch (e) {
      setErr(errText(e))
    } finally {
      setBusy(null)
    }
  }

  return (
    <Sheet open={open} onClose={onClose} title="Hỏi thêm hoặc phản biện đáp án">
      <div className="space-y-3">
        <p className="line-clamp-3 text-caption text-muted">{q.stem.replace(/[|#*`]+/g, ' ')}</p>
        {view.length > 0 ? (
          <ChatMessages messages={view} />
        ) : (
          <p className="text-body text-muted">Chưa có trao đổi nào về câu này.</p>
        )}
        <textarea
          rows={3}
          value={text}
          maxLength={1000}
          onChange={(e) => setText(e.target.value)}
          placeholder={
            q.answer.length
              ? 'Hỏi về câu này, hoặc chọn phương án bạn cho là đúng bên dưới rồi viết lý do để phản biện'
              : 'Hỏi về câu này'
          }
          aria-label="Câu hỏi hoặc lý do phản biện"
          className="w-full resize-none rounded-control border border-line bg-surface-2 px-3 py-2 text-body-lg outline-none placeholder:text-faint focus:border-b-2 focus:border-b-accent"
          data-testid="istqb-bank-discuss-input"
        />
        {q.answer.length > 0 && (
          <div>
            <div className="mb-1.5 text-caption text-muted">
              Đáp án hiện tại: <b className="uppercase text-text">{sorted(q.answer)}</b> · chọn {q.select} phương án bạn
              cho là đúng để phản biện:
            </div>
            <div className="flex flex-wrap gap-2">
              {q.options.map((o) => (
                <button
                  key={o.key}
                  type="button"
                  aria-pressed={pick.includes(o.key)}
                  onClick={() =>
                    setPick((cur) =>
                      q.select > 1
                        ? cur.includes(o.key)
                          ? cur.filter((x) => x !== o.key)
                          : [...cur, o.key].slice(-q.select)
                        : [o.key],
                    )
                  }
                  className={cx(
                    'size-11 rounded-control border text-body font-semibold uppercase',
                    pick.includes(o.key) ? 'border-accent bg-accent/15 text-accent' : 'border-line',
                  )}
                >
                  {o.key}
                </button>
              ))}
            </div>
          </div>
        )}
        <div className="grid grid-cols-2 gap-2">
          <Button
            icon={<MessageCircleQuestion className="size-4" />}
            loading={busy === 'ask'}
            disabled={!text.trim() || !!busy}
            onClick={() => void send('ask')}
            data-testid="istqb-bank-ask"
          >
            Hỏi gia sư
          </Button>
          {q.answer.length > 0 && (
            <Button
              variant="primary"
              icon={<Scale className="size-4" />}
              loading={busy === 'dispute'}
              disabled={!canDispute || !!busy}
              onClick={() => void send('dispute')}
              data-testid="istqb-bank-dispute"
            >
              {differs ? `Phản biện: ${sorted(pick)}` : 'Phản biện'}
            </Button>
          )}
        </div>
        {q.answer.length > 0 && !differs && (
          <p className="text-caption text-muted">
            Để phản biện: chọn phương án bạn cho là đúng, viết lý do (ít nhất 5 ký tự) rồi bấm "Phản biện". AI xét trung
            lập theo syllabus. Đáp án do AI giải hoặc bạn chọn sẽ được đổi nếu AI đồng ý; đáp án in trong nguồn không tự
            đổi mà chỉ gắn cờ để bạn đối chiếu.
          </p>
        )}
        {outcome && (
          <p className="text-body text-accent" data-testid="istqb-bank-dispute-outcome">
            {outcome}
          </p>
        )}
        {err && <Notice tone="danger">{err}</Notice>}
        {priv && <p className="text-caption text-faint">Trao đổi về câu nhập riêng chỉ lưu trên máy này.</p>}
      </div>
    </Sheet>
  )
}

// Thẻ một câu hỏi: gọn khi đóng, mở ra để duyệt và sửa đáp án
function QuestionCard({ q, hidden, onTouched }: { q: Versioned; hidden: boolean; onTouched: (id: string) => void }) {
  const lang = useApp((s) => s.lang)
  const { versions } = usePracticeData()
  const [open, setOpen] = useState(false)
  const [key, setKey] = useState<string[]>(q.answer)
  const [note, setNote] = useState('')
  // Phiên bản mới (đổi đáp án, phản biện) thì chọn lại theo đáp án mới
  const [version, setVersion] = useState(q.version)
  if (version !== q.version) {
    setVersion(q.version)
    setKey(q.answer)
    setNote('')
  }
  const [busy, setBusy] = useState<string | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [discuss, setDiscuss] = useState(false)
  const keyChanged = key.length > 0 && sorted(key) !== sorted(q.answer)
  const keyIncomplete = keyChanged && key.length !== q.select
  const editable = q.source !== 'bundled' && !hidden
  const aiOnly = aiOnlyOf(q)
  const human = humanReviewedOf(q)
  const keyBy = answerByOf(q)
  const priv = isPrivateQuestion(q)
  const failed = q.review?.stages.filter((s) => !s.ok) ?? []

  const act = async (name: string, fn: () => Promise<void> | void) => {
    setBusy(name)
    setErr(null)
    try {
      await fn()
    } catch (e) {
      setErr(errText(e))
    } finally {
      setBusy(null)
    }
  }
  const setStatus = (status: QuestionStatus) =>
    act(status, () =>
      applyWrites(
        setStatusWrites(
          q,
          { status, note: note.trim(), ...(keyChanged && q.source !== 'bundled' ? { answer: key } : {}) },
          now(),
          newRowKey,
        ),
      ),
    )

  return (
    <div className="rounded-card border border-line bg-surface shadow-card" data-testid={`istqb-bank-${q.id}`}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex w-full items-start gap-2 p-3.5 text-left"
      >
        <div className="min-w-0 flex-1">
          <div className="mb-1.5 flex flex-wrap items-center gap-1.5">
            <Chip tone={STATUS_TONE[q.status]}>{STATUS_VI[q.status]}</Chip>
            {aiOnly && !hidden && <Chip tone="warning">AI duyệt – chưa có người kiểm</Chip>}
            <Chip tone="accent">
              {q.lo} · {kLabel(q.k)}
            </Chip>
            {priv && (
              <Chip>
                <Smartphone className="size-3" /> Chỉ trên máy này
              </Chip>
            )}
          </div>
          <p className={cx('text-body', !open && 'line-clamp-2')}>{q.stem.replace(/[|#*`]+/g, ' ')}</p>
        </div>
        <ChevronDown className={cx('mt-1 size-4 shrink-0 text-faint transition-transform', open && 'rotate-180')} />
      </button>
      {open && (
        <div className="space-y-3 border-t border-line px-3.5 pb-3.5 pt-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {human && q.status === 'approved' && !hidden && <Chip tone="success">Bạn đã kiểm</Chip>}
            <Chip>{SOURCE_VI[q.source] ?? q.source}</Chip>
            {!hidden && keyBy === 'ai' && <Chip tone="warning">Đáp án do AI giải</Chip>}
            {!hidden && keyBy === 'learner' && <Chip>Đáp án bạn chọn</Chip>}
            <Chip>Độ khó: {DIFFICULTY_VI[difficultyOf(q)]}</Chip>
          </div>
          <p className="text-caption text-faint">
            {q.id} v{q.version} · {fmtDate(q.createdAt, lang)} · {q.originLabel}
          </p>
          <Markdown text={q.stem} className="space-y-2 text-body leading-relaxed" />
          <div className="space-y-2">
            {q.options.map((o) => {
              const shown = q.status === 'approved' && !keyChanged && !hidden
              return (
                <OptionButton
                  key={o.key}
                  k={o.key}
                  text={o.text}
                  multi={q.select > 1}
                  selected={!hidden && key.includes(o.key)}
                  state={shown && q.answer.includes(o.key) ? 'correct' : null}
                  disabled={!editable}
                  onClick={
                    editable
                      ? () =>
                          setKey((cur) =>
                            q.select > 1
                              ? cur.includes(o.key)
                                ? cur.filter((x) => x !== o.key)
                                : [...cur, o.key].slice(-q.select)
                              : [o.key],
                          )
                      : undefined
                  }
                />
              )
            })}
          </div>
          {editable && (
            <p className="text-caption text-muted">
              Chạm phương án để chọn đáp án đúng
              {q.select > 1 ? ` (câu này cần chọn đúng ${q.select} phương án)` : ''}. Đổi đáp án sẽ tạo phiên bản mới,
              phiên bản cũ vẫn được giữ.
            </p>
          )}
          {keyIncomplete && (
            <p className="text-caption text-warning">
              Đã chọn {key.length}/{q.select} phương án.
            </p>
          )}
          {hidden ? (
            <p className="text-caption text-muted">
              Đáp án, giải thích và kết quả kiểm tra tạm ẩn cho tới khi bạn nộp bài thi đang làm.
            </p>
          ) : (
            <>
              {q.note && <p className="text-body text-warning">{q.note}</p>}
              {q.review && (
                <details className="rounded-control bg-surface-2 px-3 py-2 text-caption text-muted">
                  <summary className="cursor-pointer py-1 font-semibold">
                    Kiểm tra chất lượng: {q.review.stages.length - failed.length}/{q.review.stages.length} bước đạt
                    {q.review.independentAnswer && ` · AI tự giải: ${q.review.independentAnswer.join(', ')}`}
                  </summary>
                  <p className="mt-1 text-faint">
                    {q.review.provider}/{q.review.model}
                  </p>
                  <ul className="mt-1 list-disc space-y-0.5 pl-5">
                    {q.review.stages.map((s) => (
                      <li key={s.stage} className={s.ok ? '' : 'text-danger'}>
                        {QUALITY_STAGE_VI[s.stage] ?? s.stage}: {s.ok ? (s.note ? `đạt – ${s.note}` : 'đạt') : s.note}
                      </li>
                    ))}
                  </ul>
                  <p className="mt-1">
                    {aiOnly
                      ? 'Câu này chỉ được AI duyệt. Một lần AI kiểm tra không phải bằng chứng đáp án đúng – hãy tự kiểm rồi bấm "Xác nhận đã kiểm" hoặc gắn cờ.'
                      : human
                        ? 'Bạn đã xác nhận câu này.'
                        : ''}
                  </p>
                </details>
              )}
              {q.explanation && (
                <details className="rounded-control bg-surface-2 px-3 py-2 text-caption text-muted">
                  <summary className="cursor-pointer py-1 font-semibold">
                    Giải thích{q.explanation.writtenBy ? ` – ${q.explanation.writtenBy}` : ''}
                  </summary>
                  <div className="mt-1 space-y-1 text-body">
                    <p>{q.explanation.conceptVi}</p>
                    <p>{q.explanation.explanationVi}</p>
                    <ul className="list-disc pl-5">
                      {q.options.map((o) => (
                        <li key={o.key}>
                          <b className="uppercase">{o.key}.</b> {q.explanation!.optionsVi[o.key] ?? ''}
                        </li>
                      ))}
                    </ul>
                    {q.explanation.exampleVi && <p>Ví dụ: {q.explanation.exampleVi}</p>}
                  </div>
                </details>
              )}
              <Input
                placeholder="Ghi chú (không bắt buộc)"
                value={note}
                maxLength={500}
                onChange={(e) => setNote(e.target.value)}
                aria-label="Ghi chú"
              />
              <div className="grid grid-cols-3 gap-2">
                <Button
                  variant="success"
                  icon={<Check className="size-4" />}
                  loading={busy === 'approved'}
                  disabled={keyIncomplete || !!busy}
                  onClick={() => void setStatus('approved')}
                  className="px-2"
                  data-testid="istqb-bank-approve"
                >
                  {keyChanged ? 'Duyệt đáp án mới' : aiOnly ? 'Đã kiểm' : 'Duyệt'}
                </Button>
                <Button
                  icon={<Flag className="size-4" />}
                  loading={busy === 'flagged'}
                  disabled={!!busy}
                  onClick={() => void setStatus('flagged')}
                  className="px-2"
                >
                  Gắn cờ
                </Button>
                <Button
                  variant="danger"
                  icon={<X className="size-4" />}
                  loading={busy === 'rejected'}
                  disabled={!!busy}
                  onClick={() => void setStatus('rejected')}
                  className="px-2"
                >
                  Loại
                </Button>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <Button
                  variant="ghost"
                  icon={<RefreshCw className="size-4" />}
                  loading={busy === 'review'}
                  disabled={!!busy}
                  onClick={() =>
                    void act('review', async () =>
                      applyWrites(await runReviewQuestion(ask, { q, versions, hidden }, now, newRowKey)),
                    )
                  }
                >
                  Kiểm tra lại (AI)
                </Button>
                <Button
                  variant="ghost"
                  icon={<MessageCircleQuestion className="size-4" />}
                  onClick={() => setDiscuss(true)}
                  data-testid="istqb-bank-discuss"
                >
                  Hỏi / phản biện
                </Button>
              </div>
            </>
          )}
          {err && <Notice tone="danger">{err}</Notice>}
        </div>
      )}
      {discuss && (
        <DiscussionSheet
          q={q}
          open={discuss}
          onClose={() => {
            setDiscuss(false)
            onTouched(q.id)
          }}
        />
      )}
    </div>
  )
}

// Nhập câu từ ảnh chụp (camera hoặc thư viện ảnh) hoặc văn bản dán
function ImportSheet({
  open,
  onClose,
  onDone,
}: {
  open: boolean
  onClose: () => void
  onDone: (r: AddResult) => void
}) {
  const { versions } = usePracticeData()
  const [files, setFiles] = useState<File[]>([])
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [progress, setProgress] = useState<string | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const textFile = useRef<HTMLInputElement>(null)

  const addFiles = (list: FileList | null) => {
    const imgs = [...(list ?? [])].filter((f) => f.type.startsWith('image/') || /\.(heic|heif)$/i.test(f.name))
    setFiles((cur) => [...cur, ...imgs.filter((f) => !cur.some((c) => c.name === f.name && c.size === f.size))])
  }
  const loadText = async (f: File | undefined) => {
    if (!f) return
    if (f.size > 1024 * 1024) return setErr('File văn bản tối đa 1 MB.')
    const t = await f.text()
    setText((cur) => (cur.trim() ? `${cur.trim()}\n\n${t}` : t).slice(0, 20_000))
  }

  // Nhập văn bản, hoặc từng ảnh lần lượt (văn bản đi kèm ảnh đầu)
  const run = async () => {
    setBusy(true)
    setErr(null)
    const all: AddResult = {
      writes: { rows: [], localQuestions: [], localEvents: [], localTutor: [] },
      added: [],
      skipped: [],
    }
    const errors: string[] = []
    let current = versions
    const jobs: { label: string; file: File | null; text: string }[] = files.length
      ? files.map((f, n) => ({ label: f.name || `Ảnh ${n + 1}`, file: f, text: n === 0 ? text : '' }))
      : [{ label: 'Văn bản', file: null, text }]
    for (const [n, job] of jobs.entries()) {
      try {
        setProgress(`${job.label} (${n + 1}/${jobs.length}): ${job.file ? 'AI đang đọc ảnh…' : 'AI đang đọc…'}`)
        const image = job.file ? await prepareImage(job.file) : null
        const r = await runImport(
          ask,
          {
            text: job.text,
            image,
            versions: current,
            onProgress: (done, total) =>
              total &&
              setProgress(
                `${job.label} (${n + 1}/${jobs.length}): kiểm tra câu ${Math.min(done + 1, total)}/${total}…`,
              ),
          },
          now,
          newRowKey,
          uuid,
        )
        applyWrites(r.writes)
        current = [...current, ...r.writes.localQuestions.map((q) => ({ ...q, note: '', humanReviewed: false }))]
        all.added.push(...r.added)
        all.skipped.push(...r.skipped.map((s) => (jobs.length > 1 ? `${job.label}: ${s}` : s)))
      } catch (e) {
        errors.push(`${job.label}: ${errText(e)}`)
      }
    }
    setBusy(false)
    setProgress(null)
    if (errors.length) setErr(errors.join(' '))
    if (all.added.length || all.skipped.length) {
      setFiles([])
      setText('')
      onDone(all)
      if (!errors.length) onClose()
    }
  }

  return (
    <Sheet open={open} onClose={() => !busy && onClose()} title="Nhập câu hỏi">
      <div className="space-y-3">
        <Notice>
          Câu nhập trên điện thoại chỉ lưu trên máy này (không đồng bộ lên tài khoản, máy tính không thấy) – giống câu
          nhập trên máy tính. Bài thi có câu này vẫn đồng bộ điểm, nhưng nội dung câu được che.
        </Notice>
        <div className="grid grid-cols-2 gap-2">
          <label className="flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-control border border-line bg-surface-2 text-body font-medium active:bg-surface-3">
            <Camera className="size-5" /> Chụp ảnh
            <input
              type="file"
              accept="image/*"
              capture="environment"
              className="sr-only"
              onChange={(e) => {
                addFiles(e.target.files)
                e.target.value = ''
              }}
              data-testid="istqb-import-camera"
            />
          </label>
          <label className="flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-control border border-line bg-surface-2 text-body font-medium active:bg-surface-3">
            <ImagePlus className="size-5" /> Chọn ảnh
            <input
              type="file"
              accept="image/*"
              multiple
              className="sr-only"
              onChange={(e) => {
                addFiles(e.target.files)
                e.target.value = ''
              }}
              data-testid="istqb-import-file"
            />
          </label>
        </div>
        {files.length > 0 && (
          <ul className="divide-y divide-line rounded-card border border-line text-body">
            {files.map((f, n) => (
              <li key={`${f.name}-${n}`} className="flex items-center gap-2 px-3 py-1.5">
                <span className="min-w-0 flex-1 truncate">{f.name || `Ảnh ${n + 1}`}</span>
                <span className="text-caption text-faint">{Math.round(f.size / 1024)} KB</span>
                <button
                  type="button"
                  aria-label={`Bỏ ${f.name}`}
                  disabled={busy}
                  onClick={() => setFiles((cur) => cur.filter((_, j) => j !== n))}
                  className="inline-flex size-10 items-center justify-center rounded-control text-muted active:bg-surface-2"
                >
                  <X className="size-4" />
                </button>
              </li>
            ))}
          </ul>
        )}
        <textarea
          rows={4}
          value={text}
          onChange={(e) => setText(e.target.value.slice(0, 20_000))}
          placeholder="Hoặc dán nội dung câu hỏi (kèm đáp án nếu có)…"
          aria-label="Nội dung câu hỏi dán vào"
          className="w-full resize-none rounded-control border border-line bg-surface-2 px-3 py-2 text-body-lg outline-none placeholder:text-faint focus:border-b-2 focus:border-b-accent"
          data-testid="istqb-import-text"
        />
        <Button
          variant="ghost"
          size="sm"
          icon={<FileText className="size-4" />}
          onClick={() => textFile.current?.click()}
        >
          Mở file văn bản (.txt, .md)
        </Button>
        <input
          ref={textFile}
          type="file"
          accept=".txt,.md,text/plain,text/markdown"
          className="sr-only"
          tabIndex={-1}
          aria-label="Chọn file văn bản"
          onChange={(e) => {
            void loadText(e.target.files?.[0])
            e.target.value = ''
          }}
        />
        <details className="text-caption text-faint">
          <summary className="cursor-pointer py-1">Cách AI xử lý câu nhập</summary>
          <p className="mt-1">
            Ảnh có đáp án (trang đáp án, phương án được đánh dấu): dùng đúng đáp án đó và AI viết giải thích. Không có
            đáp án: AI tự giải, một lượt AI khác giải lại độc lập để đối chiếu, đáp án được gắn nhãn "Đáp án do AI
            giải". Mỗi câu có mục hỏi thêm và phản biện đáp án. Mỗi câu dùng 1–2 lượt AI. Đề mẫu chính thức ISTQB (chế
            độ "Đề mẫu") nhập và làm trên máy tính.
          </p>
        </details>
        {progress && <p className="text-body text-accent">{progress}</p>}
        {err && <Notice tone="danger">{err}</Notice>}
        <Button
          variant="primary"
          className="w-full"
          loading={busy}
          disabled={!files.length && !text.trim()}
          onClick={() => void run()}
          data-testid="istqb-import"
        >
          {files.length > 1 ? `Nhập ${files.length} ảnh` : 'Nhập câu hỏi'}
        </Button>
      </div>
    </Sheet>
  )
}

// Tạo câu luyện tập bằng AI cho một LO
function GenerateSheet({
  open,
  onClose,
  onDone,
}: {
  open: boolean
  onClose: () => void
  onDone: (r: AddResult) => void
}) {
  const { versions } = usePracticeData()
  const [lo, setLo] = useState(SYLLABUS.los[0]?.id ?? 'FL-1.1.1')
  const [count, setCount] = useState('3')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const run = async () => {
    setBusy(true)
    setErr(null)
    try {
      const r = await runGenerate(ask, { lo, count: Number(count), versions }, now, newRowKey, uuid)
      applyWrites(r.writes)
      onDone(r)
      onClose()
    } catch (e) {
      setErr(errText(e))
    } finally {
      setBusy(false)
    }
  }
  return (
    <Sheet open={open} onClose={() => !busy && onClose()} title="Tạo câu luyện tập bằng AI">
      <div className="space-y-3">
        <label className="block">
          <span className="mb-1.5 block text-footnote text-muted">{ISTQB_TERMS.loTitle}</span>
          <select
            value={lo}
            onChange={(e) => setLo(e.target.value)}
            className="h-11 w-full rounded-control border border-line bg-surface-2 px-2 text-body-lg text-text"
          >
            {SYLLABUS.los.map((l) => (
              <option key={l.id} value={l.id}>
                {l.id} · {loName(l.id).title.slice(0, 60)}
              </option>
            ))}
          </select>
        </label>
        <div>
          <div className="mb-1.5 text-footnote text-muted">Số câu</div>
          <Segmented
            value={count}
            options={['1', '2', '3', '4', '5'].map((n) => ({ value: n, label: n }))}
            onChange={setCount}
          />
        </div>
        <p className="text-caption text-faint">
          Câu do AI tạo luôn mang nhãn "không phải câu hỏi chính thức" và được đồng bộ sang máy tính. Câu chỉ được dùng
          khi AI kiểm tra độc lập ra cùng đáp án và đạt mọi bước kiểm tra; nếu không, câu nằm trong hàng chờ duyệt. Câu
          chỉ được AI duyệt mang nhãn "AI duyệt – chưa có người kiểm" cho tới khi bạn xác nhận. Dùng 1 lượt AI.
        </p>
        {err && <Notice tone="danger">{err}</Notice>}
        <Button
          variant="primary"
          className="w-full"
          icon={<Sparkles className="size-4" />}
          loading={busy}
          onClick={() => void run()}
          data-testid="istqb-generate"
        >
          Tạo câu hỏi
        </Button>
      </div>
    </Sheet>
  )
}

export default function IstqbBank() {
  usePageTitle(NAMES.istqb.bank.vi, { back: '/istqb/practice' })
  const { latest } = usePracticeData()
  const running = useRunning()
  const hidden = !!running
  // Chưa chọn tab thì mở tab đầu tiên có câu (Chờ duyệt 0 → Đã duyệt), PLAN UX 2.7
  const [picked, setStatus] = useState<QuestionStatus | null>(null)
  const [chapter, setChapter] = useState(0)
  const [query, setQuery] = useState('')
  const [limit, setLimit] = useState(PAGE)
  const [sheet, setSheet] = useState<'import' | 'generate' | null>(null)
  // Tạo câu bằng AI cần mạng: ngoại tuyến thì khóa nút và ghi lý do (PLAN 3.7)
  const net = needsNetwork(useOnline())
  const [last, setLast] = useState<AddResult | null>(null)
  // Câu vừa thao tác vẫn hiện tại chỗ (để đọc kết quả) cho tới khi đổi tab
  const [touched, setTouched] = useState<Set<string>>(new Set())

  const counts = useMemo(() => {
    const c: Record<QuestionStatus, number> = { needs_review: 0, flagged: 0, approved: 0, rejected: 0 }
    for (const q of latest) c[q.status]++
    return c
  }, [latest])
  const status = picked ?? firstTabWithData(STATUSES, counts)
  const shown = useMemo(() => {
    const term = query.trim().toLowerCase()
    return latest
      .filter(
        (q) =>
          (q.status === status || touched.has(q.id)) &&
          (!chapter || q.chapter === chapter) &&
          (!term || `${q.lo} ${q.id} ${q.stem}`.toLowerCase().includes(term)),
      )
      .sort(bankOrder)
  }, [latest, status, touched, chapter, query])
  // Tab khác có câu, để trạng thái trống có lối đi tiếp
  const other = STATUSES.find((s) => s !== status && counts[s] > 0)
  const pickTab = (s: QuestionStatus) => {
    setStatus(s)
    setLimit(PAGE)
    setTouched(new Set())
  }
  const onDone = (r: AddResult) => {
    setLast(r)
    setTouched(new Set())
  }

  return (
    <div className="space-y-3" data-testid="istqb-bank">
      {hidden && (
        <Card tone="warning">
          <div className="flex items-start gap-3">
            <EyeOff className="mt-0.5 size-5 shrink-0 text-warning" />
            <div className="min-w-0 flex-1 text-body">
              <p className="font-semibold">Đang có bài thi dở – đáp án tạm ẩn</p>
              <p className="mt-0.5 text-muted">
                Đáp án, giải thích và kết quả kiểm tra của mọi câu được ẩn cho tới khi bạn nộp hoặc hủy bài, để bài thi
                và bằng chứng "câu chưa gặp" luôn trung thực.
              </p>
            </div>
          </div>
          <Link to="/istqb/exam" className="mt-3 block">
            <Button variant="primary" className="w-full">
              Quay lại bài thi
            </Button>
          </Link>
        </Card>
      )}

      <BankStats />

      <div className="grid grid-cols-2 gap-2">
        <Button icon={<ImagePlus className="size-4" />} onClick={() => setSheet('import')} className="min-h-12">
          Nhập câu hỏi
        </Button>
        <Button
          icon={<Sparkles className="size-4" />}
          onClick={() => setSheet('generate')}
          className="min-h-12"
          disabled={net.disabled}
          title={net.title}
        >
          Tạo bằng AI
        </Button>
      </div>
      {net.note && <p className="-mt-1 px-1 text-right text-caption text-muted">{net.note}</p>}

      {last && (
        <Card tone={last.added.some((q) => q.status !== 'approved') ? 'warning' : 'success'}>
          <div className="flex items-start gap-2">
            <ClipboardCheck className="mt-0.5 size-5 shrink-0 text-accent" />
            <div className="min-w-0 flex-1 space-y-1 text-body" data-testid="istqb-import-result">
              <p>
                Đã thêm {last.added.length} câu ({last.added.filter((q) => q.status === 'approved').length} được AI
                duyệt – chưa có người kiểm, {last.added.filter((q) => q.status === 'flagged').length} bị gắn cờ,{' '}
                {last.added.filter((q) => q.status === 'needs_review').length} chờ duyệt).
              </p>
              {last.skipped.length > 0 && (
                <ul className="list-disc pl-5 text-warning">
                  {last.skipped.map((s, i) => (
                    <li key={i}>{s}</li>
                  ))}
                </ul>
              )}
            </div>
            <button
              type="button"
              aria-label="Đóng"
              onClick={() => setLast(null)}
              className="inline-flex size-10 shrink-0 items-center justify-center rounded-control text-muted active:bg-surface-2"
            >
              <X className="size-4" />
            </button>
          </div>
          {last.added.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-2">
              {(['needs_review', 'flagged', 'approved'] as const)
                .filter((s) => last.added.some((q) => q.status === s))
                .map((s) => (
                  <Button key={s} size="sm" onClick={() => pickTab(s)}>
                    Xem câu {STATUS_VI[s].toLowerCase()} ({last.added.filter((q) => q.status === s).length})
                  </Button>
                ))}
            </div>
          )}
        </Card>
      )}

      {/* Tên trạng thái đầy đủ (PLAN 2.8): "Loại" cụt đọc như "loại câu"; hàng tab chật thì cuộn ngang */}
      <SubTabs<QuestionStatus>
        value={status}
        onChange={pickTab}
        label="Trạng thái câu hỏi"
        options={STATUSES.map((s) => ({ value: s, label: ISTQB_TERMS.bankStatus[s], count: counts[s] }))}
      />
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-faint" />
        <Input
          value={query}
          onChange={(e) => {
            setQuery(e.target.value)
            setLimit(PAGE)
          }}
          placeholder="Tìm theo LO, mã câu hoặc nội dung"
          aria-label="Tìm câu hỏi"
          className="pl-9"
        />
      </div>
      <div className="-mx-4 flex gap-1.5 overflow-x-auto px-4 pb-1">
        {[0, ...SYLLABUS.chapters.map((c) => c.n)].map((c) => (
          <button
            key={c}
            type="button"
            aria-pressed={chapter === c}
            onClick={() => {
              setChapter(c)
              setLimit(PAGE)
            }}
            className={cx(
              'min-h-11 shrink-0 rounded-full border px-3 text-body',
              chapter === c ? 'border-accent bg-accent/15 font-semibold text-accent' : 'border-line text-muted',
            )}
          >
            {c ? `Chương ${c}` : 'Mọi chương'}
          </button>
        ))}
      </div>
      <p className="px-1 text-caption text-faint">
        {shown.length} câu · {STATUS_VI[status].toLowerCase()}
      </p>

      {shown.length === 0 ? (
        <Empty
          action={
            query.trim() || chapter ? (
              <Button
                onClick={() => {
                  setQuery('')
                  setChapter(0)
                }}
              >
                Bỏ lọc
              </Button>
            ) : other ? (
              <Button onClick={() => pickTab(other)}>
                Xem {counts[other]} câu {STATUS_VI[other].toLowerCase()}
              </Button>
            ) : (
              <Button icon={<ImagePlus className="size-4" />} onClick={() => setSheet('import')}>
                Nhập câu hỏi
              </Button>
            )
          }
        >
          {query.trim() || chapter
            ? 'Không có câu khớp bộ lọc.'
            : status === 'needs_review'
              ? 'Không còn câu chờ duyệt. Câu nhập hoặc tạo mới sẽ hiện ở đây.'
              : 'Chưa có câu nào ở mục này.'}
        </Empty>
      ) : (
        <div className="space-y-2">
          {shown.slice(0, limit).map((q) => (
            <QuestionCard
              key={`${q.id}${hidden ? ':hidden' : ''}`}
              q={q}
              hidden={hidden}
              onTouched={(id) => setTouched((cur) => new Set(cur).add(id))}
            />
          ))}
          {shown.length > limit && (
            <Button variant="ghost" className="w-full" onClick={() => setLimit((n) => n + PAGE)}>
              Xem thêm ({shown.length - limit} câu)
            </Button>
          )}
        </div>
      )}

      <ImportSheet open={sheet === 'import'} onClose={() => setSheet(null)} onDone={onDone} />
      <GenerateSheet open={sheet === 'generate'} onClose={() => setSheet(null)} onDone={onDone} />
    </div>
  )
}

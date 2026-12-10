// Ngân hàng câu hỏi: nhập từ ảnh/văn bản, sinh câu bằng AI, duyệt, sửa đáp án
import {
  Check,
  CheckCircle2,
  ClipboardCheck,
  Database,
  EyeOff,
  FileText,
  Flag,
  Image as ImageIcon,
  ImagePlus,
  Inbox,
  ListChecks,
  Loader2,
  MessageCircleQuestion,
  RefreshCw,
  Scale,
  Search,
  Sparkles,
  Upload,
  X,
  XCircle,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  Field,
  FilterChips,
  IconButton,
  Input,
  LoadingBlock,
  PageHeader,
  Select,
  Textarea,
  cx,
} from '@/components/ui'
import { StatStrip } from '@/components/learning'
import { api, toApiError, useApi } from '@/lib/api'
import syllabus from '../../content/ctfl-syllabus.json'
import { DIFFICULTY_VI, QUALITY_STAGE_VI, type QuestionStatus } from '../../shared/types'
import type { TutorMessage } from '../../shared/tutor'
import type { BankQuestionView, DisputeResult, ImportResult } from '../../shared/views'
import { dateVi, QuestionBody } from '../components/common'
import { kLabel } from '../labels'
import { Callout, Panel } from '../components/kit'
import { LearnerBubble, TutorAnswer } from '../components/TutorAnswer'

const STATUS_VI: Record<QuestionStatus, string> = {
  needs_review: 'Chờ duyệt',
  flagged: 'Gắn cờ',
  approved: 'Đã duyệt',
  rejected: 'Đã loại',
}
const STATUS_TONE = { needs_review: 'warning', flagged: 'danger', approved: 'success', rejected: 'neutral' } as const
const SOURCE_VI: Record<string, string> = {
  bundled: 'Câu B&T',
  'ai-generated': 'AI tạo',
  'image-import': 'Nhập từ ảnh/văn bản',
  'sample-import': 'Đề mẫu chính thức',
  manual: 'Tự nhập',
}
const LOS = (syllabus as { los: { id: string; k: number; text: string }[] }).los

// Đọc file thành chuỗi base64
const toBase64 = (file: File) =>
  new Promise<string>((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => resolve(String(r.result).split(',')[1] ?? '')
    r.onerror = () => reject(new Error('Không đọc được file.'))
    r.readAsDataURL(file)
  })

const VERDICT_VI: Record<DisputeResult['verdict'], string> = {
  keep: 'AI giữ đáp án hiện tại.',
  change: 'AI đồng ý với bạn.',
  unclear: 'AI cho rằng câu này mơ hồ – cả hai cách hiểu đều có lý.',
}

// Hội thoại riêng của một câu: hỏi gia sư, hoặc phản biện đáp án bằng phương án đang chọn
function QuestionDiscussion({
  q,
  selected,
  onQuestion,
}: {
  q: BankQuestionView
  selected: string[]
  onQuestion: (q: BankQuestionView) => void
}) {
  const [messages, setMessages] = useState<TutorMessage[] | null>(null)
  const [text, setText] = useState('')
  const [busy, setBusy] = useState<'ask' | 'dispute' | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [outcome, setOutcome] = useState<string | null>(null)
  // Tải hội thoại cũ khi mở lần đầu
  const load = async () => {
    if (messages) return
    try {
      setMessages((await api('istqb:tutorThread', { thread: q.thread })).messages)
    } catch {
      setMessages([])
    }
  }
  const differs = selected.length === q.select && selected.slice().sort().join() !== q.answer.slice().sort().join()
  const canDispute = q.answer.length > 0 && differs && text.trim().length >= 5
  // Gửi câu hỏi hoặc phản biện rồi cập nhật hội thoại
  const send = async (kind: 'ask' | 'dispute') => {
    setBusy(kind)
    setErr(null)
    setOutcome(null)
    try {
      if (kind === 'ask') {
        const r = await api('istqb:tutorAsk', { text: text.trim(), questionId: q.id, version: q.version })
        setMessages(r.messages)
      } else {
        const r = await api('istqb:dispute', { id: q.id, version: q.version, answer: selected, reason: text.trim() })
        setMessages(r.discussion.messages)
        setOutcome(
          [
            VERDICT_VI[r.verdict],
            r.changed ? `Đáp án đã đổi thành ${r.correctAnswer.join(', ')} (phiên bản mới, bản cũ vẫn giữ).` : '',
            r.flagged ? 'Đáp án in trong nguồn không tự đổi – câu đã được gắn cờ để bạn đối chiếu tài liệu gốc.' : '',
          ]
            .filter(Boolean)
            .join(' '),
        )
        onQuestion(r.question)
      }
      setText('')
    } catch (e) {
      setErr(toApiError(e).message)
    } finally {
      setBusy(null)
    }
  }
  return (
    <details className="rounded-control border border-line p-3" onToggle={(e) => e.currentTarget.open && void load()}>
      <summary className="cursor-pointer text-body font-medium" data-testid="istqb-bank-discuss">
        Hỏi thêm hoặc phản biện đáp án
      </summary>
      <div className="mt-3 space-y-3">
        {messages?.map((m) =>
          m.role === 'user' ? <LearnerBubble key={m.id} text={m.text} /> : <TutorAnswer key={m.id} m={m} />,
        )}
        <Textarea
          rows={3}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={
            q.answer.length
              ? 'Hỏi về câu này, hoặc chọn phương án bạn cho là đúng ở trên rồi viết lý do để phản biện'
              : 'Hỏi về câu này'
          }
          aria-label="Câu hỏi hoặc lý do phản biện"
          data-testid="istqb-bank-discuss-input"
        />
        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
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
              size="sm"
              icon={<Scale className="size-4" />}
              loading={busy === 'dispute'}
              disabled={!canDispute || !!busy}
              onClick={() => void send('dispute')}
              data-testid="istqb-bank-dispute"
            >
              {differs ? `Phản biện: đáp án đúng là ${selected.slice().sort().join(', ')}` : 'Phản biện đáp án'}
            </Button>
          )}
        </div>
        {q.answer.length > 0 && !differs && (
          <p className="text-caption text-muted">
            Để phản biện: bấm chọn phương án bạn cho là đúng ở phần câu hỏi, viết lý do rồi bấm "Phản biện". AI xét
            trung lập theo syllabus. Đáp án do AI giải hoặc bạn chọn sẽ được đổi nếu AI đồng ý; đáp án in trong nguồn
            không tự đổi mà chỉ gắn cờ để bạn đối chiếu.
          </p>
        )}
        {outcome && (
          <p className="text-body text-accent" data-testid="istqb-bank-dispute-outcome">
            {outcome}
          </p>
        )}
        {err && <p className="text-body text-danger">{err}</p>}
      </div>
    </details>
  )
}

// Thẻ một câu hỏi trong ngân hàng kèm các thao tác duyệt
function QuestionCard({
  q,
  onChange,
  onReplace,
}: {
  q: BankQuestionView
  onChange: (q: BankQuestionView) => void
  onReplace: (q: BankQuestionView) => void
}) {
  const [key, setKey] = useState<string[]>(q.answer)
  const [note, setNote] = useState('')
  // Phiên bản mới (đổi đáp án, phản biện) thì chọn lại theo đáp án mới mà không dựng lại thẻ, để hội thoại còn mở
  const [version, setVersion] = useState(q.version)
  if (version !== q.version) {
    setVersion(q.version)
    setKey(q.answer)
    setNote('')
  }
  const [busy, setBusy] = useState<string | null>(null)
  const [err, setErr] = useState<string | null>(null)
  // Chạy một thao tác rồi cập nhật thẻ
  const act = async (name: string, fn: () => Promise<BankQuestionView>) => {
    setBusy(name)
    setErr(null)
    try {
      onChange(await fn())
    } catch (e) {
      setErr(toApiError(e).message)
    } finally {
      setBusy(null)
    }
  }
  const keyChanged = key.length > 0 && key.slice().sort().join() !== q.answer.slice().sort().join()
  // "Select TWO": đáp án mới cần đúng select lựa chọn mới duyệt được
  const keyIncomplete = keyChanged && key.length !== q.select
  const editable = q.source !== 'bundled' && !q.keysHidden
  const setStatus = (status: QuestionStatus) =>
    act(status, () =>
      api('istqb:setStatus', {
        id: q.id,
        version: q.version,
        status,
        ...(note.trim() ? { note: note.trim() } : {}),
        ...(keyChanged && q.source !== 'bundled' ? { answer: key } : {}),
      }),
    )
  const failed = q.review?.stages.filter((s) => !s.ok) ?? []
  return (
    <Card className="space-y-3" data-testid={`istqb-bank-${q.id}`}>
      <div className="flex flex-wrap items-center gap-2 text-caption">
        <Badge tone={STATUS_TONE[q.status]}>{STATUS_VI[q.status]}</Badge>
        {q.aiOnly && (
          <Badge tone="warning" className="font-semibold">
            AI duyệt – chưa có người kiểm
          </Badge>
        )}
        {q.humanReviewed && q.status === 'approved' && <Badge tone="success">Bạn đã kiểm</Badge>}
        <Badge>{SOURCE_VI[q.source] ?? q.source}</Badge>
        {q.answerBy === 'ai' && (
          <span data-testid="istqb-bank-ai-key">
            <Badge tone="warning">Đáp án do AI giải</Badge>
          </span>
        )}
        {q.answerBy === 'learner' && <Badge>Đáp án bạn chọn</Badge>}
        <Badge>
          {q.lo} · {kLabel(q.k)}
        </Badge>
        <Badge>Độ khó: {DIFFICULTY_VI[q.difficulty]}</Badge>
        <span className="text-muted">
          {q.id} v{q.version} · {dateVi(q.createdAt)}
        </span>
      </div>
      <p className="text-caption text-faint">{q.originLabel}</p>
      <QuestionBody
        stem={q.stem}
        options={q.options}
        select={q.select}
        selected={key}
        correct={q.status === 'approved' && !keyChanged && !q.keysHidden ? q.answer : undefined}
        onToggle={
          editable
            ? (k) =>
                setKey((cur) =>
                  q.select > 1 ? (cur.includes(k) ? cur.filter((x) => x !== k) : [...cur, k].slice(-q.select)) : [k],
                )
            : undefined
        }
      />
      {editable && (
        <p className="text-caption text-muted">
          Bấm vào phương án để chọn đáp án đúng
          {q.select > 1 ? ` (câu này cần chọn đúng ${q.select} phương án)` : ''}. Đổi đáp án sẽ tạo phiên bản mới, phiên
          bản cũ vẫn được giữ.
        </p>
      )}
      {keyIncomplete && (
        <p className="text-caption text-warning">
          Đã chọn {key.length}/{q.select} phương án.
        </p>
      )}
      {q.note && <p className="text-body text-warning">{q.note}</p>}
      {q.review && (
        <details className="text-caption text-muted">
          <summary>
            Kiểm tra chất lượng ({q.review.provider}/{q.review.model}): {q.review.stages.length - failed.length}/
            {q.review.stages.length} bước đạt
            {q.review.independentAnswer && ` · AI tự giải: ${q.review.independentAnswer.join(', ')}`}
          </summary>
          <ul className="mt-1 list-disc pl-5">
            {q.review.stages.map((s) => (
              <li key={s.stage} className={s.ok ? '' : 'text-danger'}>
                {QUALITY_STAGE_VI[s.stage] ?? s.stage}: {s.ok ? (s.note ? `đạt – ${s.note}` : 'đạt') : s.note}
              </li>
            ))}
          </ul>
          <p className="mt-1">
            {q.aiOnly
              ? 'Câu này chỉ được AI duyệt. Một lần AI kiểm tra không phải bằng chứng đáp án đúng – hãy tự kiểm rồi bấm "Xác nhận đã kiểm" hoặc gắn cờ.'
              : q.humanReviewed
                ? 'Bạn đã xác nhận câu này.'
                : ''}
          </p>
        </details>
      )}
      {q.explanation && (
        <details className="text-caption text-muted">
          <summary>Giải thích{q.explanation.writtenBy ? ` – ${q.explanation.writtenBy}` : ''}</summary>
          <div className="mt-1 space-y-1">
            <p>{q.explanation.conceptVi}</p>
            <p>{q.explanation.explanationVi}</p>
            <ul className="list-disc pl-5">
              {q.options.map((o) => (
                <li key={o.key}>
                  {o.key}) {q.explanation!.optionsVi[o.key] ?? ''}
                </li>
              ))}
            </ul>
          </div>
        </details>
      )}
      {!q.keysHidden && <QuestionDiscussion q={q} selected={key} onQuestion={onReplace} />}
      {q.keysHidden ? (
        <p className="text-caption text-muted">
          Đáp án, giải thích và kết quả kiểm tra tạm ẩn cho tới khi bạn nộp bài thi.
        </p>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          <Input
            className="h-8 max-w-xs text-caption"
            placeholder="Ghi chú (tùy chọn)"
            aria-label="Ghi chú duyệt câu (tùy chọn)"
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
          <Button
            size="sm"
            variant="success"
            icon={<Check className="size-4" />}
            loading={busy === 'approved'}
            disabled={keyIncomplete}
            onClick={() => void setStatus('approved')}
            data-testid="istqb-bank-approve"
          >
            {keyChanged ? 'Duyệt với đáp án đã chọn' : q.aiOnly ? 'Xác nhận đã kiểm' : 'Duyệt'}
          </Button>
          <Button
            size="sm"
            icon={<Flag className="size-4" />}
            loading={busy === 'flagged'}
            onClick={() => void setStatus('flagged')}
          >
            Gắn cờ
          </Button>
          <Button
            size="sm"
            variant="danger"
            icon={<X className="size-4" />}
            loading={busy === 'rejected'}
            onClick={() => void setStatus('rejected')}
          >
            Loại
          </Button>
          <Button
            size="sm"
            variant="ghost"
            icon={<RefreshCw className="size-4" />}
            loading={busy === 'review'}
            onClick={() => void act('review', () => api('istqb:reviewQuestion', { id: q.id, version: q.version }))}
          >
            Kiểm tra lại (AI)
          </Button>
        </div>
      )}
      {err && <p className="text-body text-danger">{err}</p>}
    </Card>
  )
}

// Một ảnh trong hàng chờ nhập: chờ, đang nhận diện, xong hoặc lỗi
interface QueueItem {
  name: string
  status: 'waiting' | 'running' | 'done' | 'error'
  added?: number
  check?: number
  msg?: string
}
const MAX_IMAGE = 8 * 1024 * 1024
const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp']

// Các bước của quy trình nhập, bước đang chạy được tô. Bốn cột một hàng (d-istqb-20): không còn bước lẻ rơi xuống
// hàng hai; chữ dài xuống dòng trong cột của nó
function ImportSteps({ at }: { at: number }) {
  const steps = ['Tải ảnh, dán văn bản', 'AI Vision đọc, tách câu', 'Kiểm tra, sửa đáp án', 'Duyệt, dùng trong đề']
  return (
    <ol className="grid grid-cols-4 gap-1.5 text-caption" aria-label="Quy trình nhập câu hỏi">
      {steps.map((s, i) => (
        <li
          key={s}
          className={cx(
            'flex min-w-0 items-start gap-1.5 rounded-control border px-1.5 py-1.5',
            i === at ? 'border-accent/50 bg-accent/10 text-text' : 'border-line text-muted',
          )}
          aria-current={i === at ? 'step' : undefined}
        >
          <span
            className={cx(
              'flex size-5 shrink-0 items-center justify-center rounded-full text-caption font-bold',
              i < at ? 'bg-success text-accent-ink' : i === at ? 'bg-accent text-accent-ink' : 'bg-surface-3',
            )}
          >
            {i < at ? <Check className="size-3.5" /> : i + 1}
          </span>
          <span className="min-w-0 pt-px">{s}</span>
        </li>
      ))}
    </ol>
  )
}

// Các tab trạng thái của danh sách câu hỏi, theo thứ tự hiện
const BANK_STATUSES = ['needs_review', 'flagged', 'approved', 'rejected'] as const

// Tab mở sẵn: tab đầu tiên có câu; ngân hàng trống thì Chờ duyệt (nơi câu nhập mới hiện ra)
function firstBankTab(bank: { pendingReview: number; flagged: number; approved: number }): QuestionStatus {
  return bank.pendingReview > 0
    ? 'needs_review'
    : bank.flagged > 0
      ? 'flagged'
      : bank.approved > 0
        ? 'approved'
        : 'needs_review'
}

// Trang ngân hàng câu hỏi
export default function IstqbBankPage() {
  const navigate = useNavigate()
  // Khi đang thi, main ẩn mọi đáp án trong ngân hàng tới lúc nộp
  const { data: overview, error: overviewError, reload: reloadOverview } = useApi('istqb:overview', undefined, [])
  // Mở tab đầu tiên có câu (PLAN 2.7, d-istqb-20): Chờ duyệt → Bị gắn cờ → Đã duyệt. Chọn một lần khi số liệu về;
  // sau đó số liệu đổi (nhập câu mới) không tự nhảy tab. Chờ số liệu rồi mới tải danh sách
  const [picked, setStatus] = useState<QuestionStatus | null>(null)
  useEffect(() => {
    if (picked === null && overview) setStatus(firstBankTab(overview.bank))
  }, [overview, picked])
  const status: QuestionStatus | null = picked ?? (overviewError ? 'needs_review' : null)
  const { data, error, reload, setData } = useApi('istqb:bank', status ? { status } : null, [status])
  const running = overview?.inProgress ?? null
  const hidden = !!running || !!data?.some((q) => q.keysHidden)
  const [limit, setLimit] = useState(30)
  const [text, setText] = useState('')
  const [files, setFiles] = useState<File[]>([])
  const [queue, setQueue] = useState<QueueItem[]>([])
  const [drag, setDrag] = useState(false)
  const [isSample, setIsSample] = useState(false)
  const [set, setSet] = useState('A')
  const [first, setFirst] = useState(1)
  const [lo, setLo] = useState(LOS[0]?.id ?? 'FL-1.1.1')
  const [count, setCount] = useState(3)
  const [busy, setBusy] = useState<string | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [last, setLast] = useState<ImportResult | null>(null)
  const [chapter, setChapter] = useState(0)
  const [query, setQuery] = useState('')
  // ?status=…&q=… (kết quả Ctrl+K, PLAN 3.3): mở đúng tab trạng thái và lọc theo mã câu; chạy lại khi đổi câu
  const [params] = useSearchParams()
  const statusParam = params.get('status')
  const queryParam = params.get('q')
  useEffect(() => {
    if (statusParam && (BANK_STATUSES as readonly string[]).includes(statusParam))
      setStatus(statusParam as QuestionStatus)
    if (queryParam) {
      setQuery(queryParam)
      setChapter(0)
    }
  }, [statusParam, queryParam])
  const textFile = useRef<HTMLInputElement>(null)

  // Thêm ảnh vào danh sách chờ nhập (bỏ file không phải ảnh, không trùng tên)
  const addFiles = (list: FileList | File[] | null) => {
    const imgs = [...(list ?? [])].filter((f) => IMAGE_TYPES.includes(f.type))
    setFiles((cur) => [...cur, ...imgs.filter((f) => !cur.some((c) => c.name === f.name && c.size === f.size))])
    setQueue([])
  }
  // Đọc file văn bản (.txt, .md) vào ô dán
  const loadText = async (f: File | undefined) => {
    if (!f) return
    if (f.size > 1024 * 1024) return setErr('File văn bản tối đa 1 MB.')
    const t = await f.text()
    setText((cur) => (cur.trim() ? `${cur.trim()}\n\n${t}` : t).slice(0, 20_000))
  }
  const counts = (r: ImportResult) => ({
    added: r.added.length,
    check: r.added.filter((q) => q.status !== 'approved' || q.aiOnly).length,
  })

  // Chạy một thao tác sinh câu và hiện kết quả
  const run = async (name: string, fn: () => Promise<ImportResult>) => {
    setBusy(name)
    setErr(null)
    try {
      const r = await fn()
      setLast(r)
      void reload()
      void reloadOverview()
    } catch (e) {
      setErr(toApiError(e).message)
    } finally {
      setBusy(null)
    }
  }
  // Nhập văn bản, hoặc từng ảnh lần lượt (văn bản đi kèm ảnh đầu); đề mẫu thì đánh số tiếp theo số câu đã thêm
  const doImport = async () => {
    if (!files.length) {
      return run('import', async () => {
        const res = await api('istqb:import', {
          text: text.trim(),
          ...(isSample ? { sample: { set, firstNumber: first } } : {}),
        })
        setText('')
        return res
      })
    }
    setBusy('import')
    setErr(null)
    const imgs = files
    const all: ImportResult = { added: [], skipped: [] }
    const q: QueueItem[] = imgs.map((f) => ({ name: f.name, status: 'waiting' }))
    setQueue([...q])
    let num = first
    for (const [n, f] of imgs.entries()) {
      q[n] = { ...q[n]!, status: 'running' }
      setQueue([...q])
      try {
        if (f.size > MAX_IMAGE) throw new Error('Ảnh tối đa 8 MB.')
        const res = await api('istqb:import', {
          ...(n === 0 && text.trim() ? { text: text.trim() } : {}),
          image: { base64: await toBase64(f), mimeType: f.type as 'image/png' | 'image/jpeg' | 'image/webp' },
          ...(isSample ? { sample: { set, firstNumber: Math.min(40, num) } } : {}),
        })
        num += res.added.length
        all.added.push(...res.added)
        all.skipped.push(...res.skipped.map((s) => `${f.name}: ${s}`))
        q[n] = { ...q[n]!, status: 'done', ...counts(res) }
      } catch (e) {
        q[n] = { ...q[n]!, status: 'error', msg: toApiError(e).message }
      }
      setQueue([...q])
    }
    setLast(all)
    setText('')
    setFiles([])
    if (isSample) setFirst(Math.min(40, num))
    setBusy(null)
    void reload()
    void reloadOverview()
  }
  const step = busy === 'import' ? 1 : last ? 2 : files.length || text.trim() ? 0 : -1
  const shown = (data ?? []).filter(
    (q) =>
      (!chapter || q.chapter === chapter) &&
      (!query.trim() || `${q.lo} ${q.id} ${q.stem}`.toLowerCase().includes(query.trim().toLowerCase())),
  )
  const tabCount: Partial<Record<QuestionStatus, number>> = overview
    ? { needs_review: overview.bank.pendingReview, flagged: overview.bank.flagged, approved: overview.bank.approved }
    : {}
  // Tab đang trống: trạng thái trống dẫn sang tab có câu
  const otherTab = (['needs_review', 'flagged', 'approved'] as const).find(
    (s) => s !== status && (tabCount[s] ?? 0) > 0,
  )

  return (
    <div className="space-y-6" data-testid="page-istqb-bank">
      <PageHeader
        icon={<Database />}
        title="Ngân hàng câu hỏi"
        subtitle="Nhập câu từ ảnh chụp hoặc văn bản, tạo câu mới bằng AI và duyệt câu trước khi dùng trong đề."
      />
      {hidden && (
        <Callout tone="warning" icon={EyeOff} title="Đang có bài thi dở – đáp án tạm ẩn" testId="istqb-bank-hidden">
          <p className="text-muted">
            Đáp án, giải thích và kết quả kiểm tra của mọi câu được ẩn cho tới khi bạn nộp hoặc hủy bài, để bài thi và
            bằng chứng "câu chưa gặp" luôn trung thực.
          </p>
          {running && (
            <Button variant="primary" size="sm" onClick={() => navigate(`/istqb/exam/${running.attemptId}`)}>
              Quay lại bài thi
            </Button>
          )}
        </Callout>
      )}

      {/* Số liệu duyệt câu chuyển từ trang chủ ISTQB sang đây (PLAN 2.3) */}
      {overview && (
        <StatStrip
          label="Số liệu ngân hàng câu hỏi"
          testId="istqb-bank-stats"
          items={[
            { label: 'Câu luyện tập đã duyệt', value: overview.bank.approved - overview.bank.official },
            { label: 'Câu đề mẫu đã nhập', value: overview.bank.official },
            {
              label: 'Chờ duyệt',
              value: overview.bank.pendingReview,
              tone: overview.bank.pendingReview > 0 ? 'warning' : undefined,
            },
            {
              label: 'Bị gắn cờ',
              value: overview.bank.flagged,
              tone: overview.bank.flagged > 0 ? 'warning' : undefined,
            },
          ]}
        />
      )}

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <Panel
          title="Nhập đề thi"
          icon={ImagePlus}
          subtitle="Ảnh chụp (nhiều ảnh một lần), văn bản dán hoặc file .txt/.md"
        >
          <div className="space-y-3">
            <ImportSteps at={step} />
            <label
              onDragOver={(e) => {
                e.preventDefault()
                setDrag(true)
              }}
              onDragLeave={() => setDrag(false)}
              onDrop={(e) => {
                e.preventDefault()
                setDrag(false)
                addFiles(e.dataTransfer.files)
              }}
              className={cx(
                'flex cursor-pointer flex-col items-center justify-center gap-1 rounded-card border-2 border-dashed px-4 py-5 text-center text-body transition-colors',
                drag ? 'border-accent bg-accent/10' : 'border-line hover:border-line-strong hover:bg-surface-2/50',
              )}
            >
              <Upload className="size-6 text-muted" />
              <span className="font-medium">Kéo thả ảnh vào đây hoặc bấm để chọn</span>
              <span className="text-caption text-faint">
                PNG, JPEG, WebP · tối đa 8 MB mỗi ảnh · chọn được nhiều ảnh
              </span>
              <input
                type="file"
                multiple
                accept="image/png,image/jpeg,image/webp"
                onChange={(e) => {
                  addFiles(e.target.files)
                  e.target.value = ''
                }}
                className="sr-only"
                aria-label="Chọn ảnh câu hỏi"
                data-testid="istqb-import-file"
              />
            </label>
            {(files.length > 0 || queue.length > 0) && (
              <ul
                className="divide-y divide-line rounded-card border border-line text-body"
                data-testid="istqb-import-queue"
              >
                {(queue.length ? queue : files.map((f) => ({ name: f.name, status: 'waiting' as const }))).map(
                  (it, n) => (
                    <li key={`${it.name}-${n}`} className="flex items-center gap-2.5 px-3 py-2">
                      {it.status === 'running' ? (
                        <Loader2 className="size-4 shrink-0 animate-spin text-accent" />
                      ) : it.status === 'done' ? (
                        <CheckCircle2 className="size-4 shrink-0 text-success" />
                      ) : it.status === 'error' ? (
                        <XCircle className="size-4 shrink-0 text-danger" />
                      ) : (
                        <ImageIcon className="size-4 shrink-0 text-muted" />
                      )}
                      <span className="min-w-0 flex-1 truncate">{it.name}</span>
                      <span className="shrink-0 text-caption text-muted">
                        {it.status === 'running' ? (
                          'AI Vision đang đọc…'
                        ) : it.status === 'done' ? (
                          `${it.added} câu${it.check ? ` · ${it.check} cần kiểm tra` : ''}`
                        ) : it.status === 'error' ? (
                          <span className="text-danger">{it.msg}</span>
                        ) : queue.length ? (
                          'Đang chờ'
                        ) : (
                          `${Math.round((files[n]?.size ?? 0) / 1024)} KB`
                        )}
                      </span>
                      {!queue.length && (
                        <IconButton
                          label={`Bỏ ${it.name}`}
                          className="size-7"
                          onClick={() => setFiles((cur) => cur.filter((_, j) => j !== n))}
                        >
                          <X className="size-4" />
                        </IconButton>
                      )}
                    </li>
                  ),
                )}
              </ul>
            )}
            <Textarea
              rows={4}
              placeholder="Hoặc dán nội dung câu hỏi (kèm đáp án nếu có)…"
              value={text}
              onChange={(e) => setText(e.target.value)}
              aria-label="Nội dung câu hỏi dán vào"
              id="istqb-import-text"
              data-testid="istqb-import-text"
            />
            <div className="flex flex-wrap items-center gap-2">
              <Button
                size="sm"
                variant="ghost"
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
                aria-label="Chọn file văn bản"
                tabIndex={-1}
                onChange={(e) => {
                  void loadText(e.target.files?.[0])
                  e.target.value = ''
                }}
              />
              <span className="text-caption text-faint">
                PDF hay Word: chụp ảnh trang hoặc sao chép nội dung rồi dán vào ô trên.
              </span>
            </div>
            <label className="flex items-center gap-2 text-body">
              <input
                type="checkbox"
                className="size-4"
                checked={isSample}
                onChange={(e) => setIsSample(e.target.checked)}
              />
              Đây là câu trong đề mẫu chính thức ISTQB
            </label>
            {isSample && (
              <div className="flex flex-wrap items-end gap-2">
                <Field label="Đề">
                  <Select value={set} onChange={(e) => setSet(e.target.value)} className="w-24">
                    {['A', 'B', 'C', 'D'].map((s) => (
                      <option key={s}>{s}</option>
                    ))}
                  </Select>
                </Field>
                <Field label="Số câu đầu tiên">
                  <Input
                    type="number"
                    min={1}
                    max={40}
                    className="w-28"
                    value={first}
                    onChange={(e) => setFirst(Math.max(1, Math.min(40, Number(e.target.value) || 1)))}
                  />
                </Field>
                {files.length > 1 && (
                  <span className="pb-2 text-caption text-faint">
                    Ảnh sau đánh số tiếp theo số câu đã nhận ở ảnh trước.
                  </span>
                )}
              </div>
            )}
            <details className="text-caption text-faint">
              <summary className="cursor-pointer">Cách AI xử lý câu nhập</summary>
              <p className="mt-1">
                Câu nhập vào được đồng bộ lên tài khoản của bạn (chỉ bạn xem được). Ảnh có đáp án (ví dụ trang đáp án,
                phương án được đánh dấu): dùng đúng đáp án đó và AI viết giải thích. Không có đáp án: AI tự giải, một
                lượt AI khác giải lại độc lập để đối chiếu, đáp án được gắn nhãn "Đáp án do AI giải". Mỗi câu có mục hỏi
                thêm và phản biện đáp án. Câu đề mẫu được gắn nhãn chính thức và chỉ dùng trong chế độ "Đề mẫu".
              </p>
            </details>
            <Button
              variant="primary"
              loading={busy === 'import'}
              disabled={!files.length && !text.trim()}
              onClick={() => void doImport()}
              data-testid="istqb-import"
            >
              {files.length > 1 ? `Nhập ${files.length} ảnh` : 'Nhập câu hỏi'}
            </Button>
          </div>
        </Panel>
        <Panel title="Tạo câu luyện tập bằng AI" icon={Sparkles} tone="info">
          <div className="space-y-3">
            <Field label="Mục tiêu học (LO)">
              <Select value={lo} onChange={(e) => setLo(e.target.value)}>
                {LOS.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.id} · {kLabel(l.k)} · {l.text.slice(0, 70)}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Số câu">
              <Select value={count} onChange={(e) => setCount(Number(e.target.value))}>
                {[1, 2, 3, 4, 5].map((n) => (
                  <option key={n}>{n}</option>
                ))}
              </Select>
            </Field>
            <p className="text-caption text-faint">
              Câu do AI tạo luôn mang nhãn "không phải câu hỏi chính thức". Câu chỉ được dùng khi AI kiểm tra độc lập ra
              cùng đáp án và đạt mọi bước kiểm tra; nếu không, câu nằm trong hàng chờ duyệt. Câu chỉ được AI duyệt mang
              nhãn "AI duyệt – chưa có người kiểm" cho tới khi bạn xác nhận.
            </p>
            <Button
              variant="primary"
              loading={busy === 'gen'}
              onClick={() => void run('gen', () => api('istqb:generate', { lo, count }))}
              data-testid="istqb-generate"
            >
              Tạo câu hỏi
            </Button>
          </div>
        </Panel>
      </div>
      {err && <p className="text-body text-danger">{err}</p>}
      {last && (
        <Callout
          tone={last.added.some((q) => q.status !== 'approved') ? 'warning' : 'success'}
          icon={ClipboardCheck}
          title="Kết quả nhận diện"
          testId="istqb-import-result"
        >
          <p>
            Đã thêm {last.added.length} câu ({last.added.filter((q) => q.status === 'approved').length} được AI duyệt –
            chưa có người kiểm, {last.added.filter((q) => q.status === 'flagged').length} bị gắn cờ,{' '}
            {last.added.filter((q) => q.status === 'needs_review').length} chờ duyệt).
          </p>
          {last.skipped.length > 0 && (
            <ul className="list-disc pl-5 text-warning">
              {last.skipped.map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ul>
          )}
          {last.added.length > 0 && (
            <div className="flex flex-wrap gap-2 pt-1">
              {(['needs_review', 'flagged', 'approved'] as const)
                .filter((s) => last.added.some((q) => q.status === s))
                .map((s) => (
                  <Button key={s} size="sm" onClick={() => setStatus(s)}>
                    Kiểm tra câu {STATUS_VI[s].toLowerCase()} ({last.added.filter((q) => q.status === s).length})
                  </Button>
                ))}
            </div>
          )}
        </Callout>
      )}

      <Panel
        title="Danh sách câu hỏi"
        icon={ListChecks}
        tone="neutral"
        actions={
          <FilterChips
            value={status ?? 'needs_review'}
            onChange={(v) => {
              setStatus(v)
              setLimit(30)
            }}
            items={BANK_STATUSES.map((s) => ({
              value: s,
              label: STATUS_VI[s],
              ...(tabCount[s] !== undefined ? { count: tabCount[s] } : {}),
            }))}
          />
        }
      >
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <div className="relative min-w-[14rem] flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-faint" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Tìm theo LO, mã câu hoặc nội dung"
              aria-label="Tìm câu hỏi"
              className="h-10 pl-9"
            />
          </div>
          <Select
            value={chapter}
            onChange={(e) => setChapter(Number(e.target.value))}
            aria-label="Lọc theo chương"
            className="w-40"
          >
            <option value={0}>Mọi chương</option>
            {[1, 2, 3, 4, 5, 6].map((c) => (
              <option key={c} value={c}>
                Chương {c}
              </option>
            ))}
          </Select>
          {data && (
            <span className="text-caption text-faint">
              {shown.length}/{data.length} câu
            </span>
          )}
        </div>
        {error && <ErrorState error={error} onRetry={() => void reload()} />}
        {!data ? (
          !error && <LoadingBlock />
        ) : shown.length === 0 ? (
          <EmptyState
            icon={<Inbox />}
            title="Không có câu nào"
            body={
              data.length
                ? 'Không có câu khớp bộ lọc.'
                : status === 'needs_review'
                  ? 'Không còn câu chờ duyệt. Câu nhập mới sẽ hiện ở đây.'
                  : undefined
            }
            action={
              data.length ? (
                <Button
                  onClick={() => {
                    setQuery('')
                    setChapter(0)
                  }}
                >
                  Bỏ lọc
                </Button>
              ) : otherTab ? (
                <Button onClick={() => setStatus(otherTab)}>
                  Xem {tabCount[otherTab]} câu {STATUS_VI[otherTab].toLowerCase()}
                </Button>
              ) : (
                <Button
                  onClick={() => {
                    const el = document.getElementById('istqb-import-text')
                    el?.scrollIntoView({ block: 'center' })
                    el?.focus()
                  }}
                >
                  Nhập câu hỏi
                </Button>
              )
            }
          />
        ) : (
          <div className="space-y-3">
            {shown.slice(0, limit).map((q) => (
              <QuestionCard
                key={`${q.id}${q.keysHidden ? ':hidden' : ''}`}
                q={q}
                onChange={(next) =>
                  setData((cur) =>
                    (cur ?? []).map((x) => (x.id === q.id ? next : x)).filter((x) => x.status === status),
                  )
                }
                // Phản biện có thể gắn cờ câu: giữ thẻ tại chỗ để người học đọc được trả lời của AI
                onReplace={(next) => setData((cur) => (cur ?? []).map((x) => (x.id === q.id ? next : x)))}
              />
            ))}
            {shown.length > limit && (
              <Button variant="ghost" onClick={() => setLimit((n) => n + 30)}>
                Xem thêm ({shown.length - limit} câu)
              </Button>
            )}
          </div>
        )}
      </Panel>
    </div>
  )
}

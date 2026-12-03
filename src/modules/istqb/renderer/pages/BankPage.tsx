// Ngân hàng câu hỏi: nhập từ ảnh/văn bản, sinh câu bằng AI, duyệt, sửa đáp án
import {
  ArrowLeft,
  Check,
  EyeOff,
  Flag,
  ImagePlus,
  MessageCircleQuestion,
  RefreshCw,
  Scale,
  Sparkles,
  X,
} from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  Field,
  Input,
  LoadingBlock,
  PageHeader,
  Section,
  Select,
  Tabs,
  Textarea,
} from '@/components/ui'
import { api, toApiError, useApi } from '@/lib/api'
import syllabus from '../../content/ctfl-syllabus.json'
import { DIFFICULTY_VI, QUALITY_STAGE_VI, type QuestionStatus } from '../../shared/types'
import type { TutorMessage } from '../../shared/tutor'
import type { BankQuestionView, DisputeResult, ImportResult } from '../../shared/views'
import { dateVi, QuestionBody } from '../components/common'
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
    <details className="rounded-lg border border-line p-3" onToggle={(e) => e.currentTarget.open && void load()}>
      <summary className="cursor-pointer text-sm font-medium" data-testid="istqb-bank-discuss">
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
          <p className="text-xs text-muted">
            Để phản biện: bấm chọn phương án bạn cho là đúng ở phần câu hỏi, viết lý do rồi bấm "Phản biện". AI xét
            trung lập theo syllabus. Đáp án do AI giải hoặc bạn chọn sẽ được đổi nếu AI đồng ý; đáp án in trong nguồn
            không tự đổi mà chỉ gắn cờ để bạn đối chiếu.
          </p>
        )}
        {outcome && (
          <p className="text-sm text-accent" data-testid="istqb-bank-dispute-outcome">
            {outcome}
          </p>
        )}
        {err && <p className="text-sm text-danger">{err}</p>}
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
      <div className="flex flex-wrap items-center gap-2 text-xs">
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
          {q.lo} · K{q.k}
        </Badge>
        <Badge>Độ khó: {DIFFICULTY_VI[q.difficulty]}</Badge>
        <span className="text-muted">
          {q.id} v{q.version} · {dateVi(q.createdAt)}
        </span>
      </div>
      <p className="text-xs text-faint">{q.originLabel}</p>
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
        <p className="text-xs text-muted">
          Bấm vào phương án để chọn đáp án đúng
          {q.select > 1 ? ` (câu này cần chọn đúng ${q.select} phương án)` : ''}. Đổi đáp án sẽ tạo phiên bản mới, phiên
          bản cũ vẫn được giữ.
        </p>
      )}
      {keyIncomplete && (
        <p className="text-xs text-warning">
          Đã chọn {key.length}/{q.select} phương án.
        </p>
      )}
      {q.note && <p className="text-sm text-warning">{q.note}</p>}
      {q.review && (
        <details className="text-xs text-muted">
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
        <details className="text-xs text-muted">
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
        <p className="text-xs text-muted">Đáp án, giải thích và kết quả kiểm tra tạm ẩn cho tới khi bạn nộp bài thi.</p>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          <Input
            className="h-8 max-w-xs text-xs"
            placeholder="Ghi chú (tùy chọn)"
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
      {err && <p className="text-sm text-danger">{err}</p>}
    </Card>
  )
}

// Trang ngân hàng câu hỏi
export default function IstqbBankPage() {
  const navigate = useNavigate()
  const [status, setStatus] = useState<QuestionStatus>('needs_review')
  const { data, error, reload, setData } = useApi('istqb:bank', { status }, [status])
  // Khi đang thi, main ẩn mọi đáp án trong ngân hàng tới lúc nộp
  const { data: overview } = useApi('istqb:overview', undefined, [])
  const running = overview?.inProgress ?? null
  const hidden = !!running || !!data?.some((q) => q.keysHidden)
  const [limit, setLimit] = useState(30)
  const [text, setText] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [isSample, setIsSample] = useState(false)
  const [set, setSet] = useState('A')
  const [first, setFirst] = useState(1)
  const [lo, setLo] = useState(LOS[0]?.id ?? 'FL-1.1.1')
  const [count, setCount] = useState(3)
  const [busy, setBusy] = useState<string | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [last, setLast] = useState<ImportResult | null>(null)

  // Chạy một thao tác nhập/sinh câu và hiện kết quả
  const run = async (name: string, fn: () => Promise<ImportResult>) => {
    setBusy(name)
    setErr(null)
    try {
      const r = await fn()
      setLast(r)
      void reload()
    } catch (e) {
      setErr(toApiError(e).message)
    } finally {
      setBusy(null)
    }
  }
  const doImport = () =>
    run('import', async () => {
      if (file && file.size > 8 * 1024 * 1024) throw new Error('Ảnh tối đa 8 MB.')
      const image = file
        ? { base64: await toBase64(file), mimeType: file.type as 'image/png' | 'image/jpeg' | 'image/webp' }
        : undefined
      const res = await api('istqb:import', {
        ...(text.trim() ? { text: text.trim() } : {}),
        ...(image ? { image } : {}),
        ...(isSample ? { sample: { set, firstNumber: first } } : {}),
      })
      setText('')
      setFile(null)
      return res
    })

  return (
    <div className="mx-auto max-w-5xl" data-testid="page-istqb-bank">
      <Button variant="ghost" size="sm" icon={<ArrowLeft className="size-4" />} onClick={() => navigate('/istqb')}>
        ISTQB
      </Button>
      <PageHeader
        title="Ngân hàng câu hỏi"
        subtitle="Nhập câu từ ảnh chụp, tạo câu mới bằng AI và duyệt câu trước khi dùng trong đề."
      />
      {hidden && (
        <Card className="mb-6 flex flex-wrap items-center gap-3 border-warning/60" data-testid="istqb-bank-hidden">
          <EyeOff className="size-5 text-warning" />
          <div className="flex-1 text-sm">
            <p className="font-semibold">Đang có bài thi dở – đáp án tạm ẩn</p>
            <p className="text-muted">
              Đáp án, giải thích và kết quả kiểm tra của mọi câu được ẩn cho tới khi bạn nộp hoặc hủy bài, để bài thi và
              bằng chứng "câu chưa gặp" luôn trung thực.
            </p>
          </div>
          {running && (
            <Button variant="primary" size="sm" onClick={() => navigate(`/istqb/exam/${running.attemptId}`)}>
              Quay lại bài thi
            </Button>
          )}
        </Card>
      )}

      <div className="mb-6 grid gap-4 md:grid-cols-2">
        <Card className="space-y-3">
          <div className="flex items-center gap-2 font-semibold">
            <ImagePlus className="size-4" /> Nhập từ ảnh hoặc văn bản
          </div>
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            className="block w-full text-sm"
            data-testid="istqb-import-file"
          />
          <Textarea
            rows={4}
            placeholder="Hoặc dán nội dung câu hỏi (kèm đáp án nếu có)…"
            value={text}
            onChange={(e) => setText(e.target.value)}
            data-testid="istqb-import-text"
          />
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              className="size-4"
              checked={isSample}
              onChange={(e) => setIsSample(e.target.checked)}
            />
            Đây là câu trong đề mẫu chính thức ISTQB
          </label>
          {isSample && (
            <div className="flex gap-2">
              <Field label="Đề">
                <Select value={set} onChange={(e) => setSet(e.target.value)}>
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
                  value={first}
                  onChange={(e) => setFirst(Math.max(1, Math.min(40, Number(e.target.value) || 1)))}
                />
              </Field>
            </div>
          )}
          <p className="text-xs text-faint">
            Câu nhập vào chỉ lưu trên máy này. Ảnh có đáp án (ví dụ trang đáp án, phương án được đánh dấu): dùng đúng
            đáp án đó và AI viết giải thích. Không có đáp án: AI tự giải, một lượt AI khác giải lại độc lập để đối
            chiếu, đáp án được gắn nhãn "Đáp án do AI giải". Mỗi câu có mục hỏi thêm và phản biện đáp án. Câu đề mẫu
            được gắn nhãn chính thức và chỉ dùng trong chế độ "Đề mẫu".
          </p>
          <Button
            variant="primary"
            loading={busy === 'import'}
            disabled={!file && !text.trim()}
            onClick={() => void doImport()}
            data-testid="istqb-import"
          >
            Nhập câu hỏi
          </Button>
        </Card>
        <Card className="space-y-3">
          <div className="flex items-center gap-2 font-semibold">
            <Sparkles className="size-4" /> Tạo câu luyện tập bằng AI
          </div>
          <Field label="Learning Objective">
            <Select value={lo} onChange={(e) => setLo(e.target.value)}>
              {LOS.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.id} (K{l.k}) {l.text.slice(0, 70)}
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
          <p className="text-xs text-faint">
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
        </Card>
      </div>
      {err && <p className="mb-4 text-sm text-danger">{err}</p>}
      {last && (
        <Card className="mb-6 text-sm" data-testid="istqb-import-result">
          Đã thêm {last.added.length} câu ({last.added.filter((q) => q.status === 'approved').length} được AI duyệt –
          chưa có người kiểm, {last.added.filter((q) => q.status === 'flagged').length} bị gắn cờ,{' '}
          {last.added.filter((q) => q.status === 'needs_review').length} chờ duyệt).
          {last.skipped.length > 0 && (
            <ul className="mt-1 list-disc pl-5 text-warning">
              {last.skipped.map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ul>
          )}
        </Card>
      )}

      <Section
        title="Danh sách"
        actions={
          <Tabs
            value={status}
            onChange={(v) => {
              setStatus(v)
              setLimit(30)
            }}
            items={(['needs_review', 'flagged', 'approved', 'rejected'] as const).map((s) => ({
              value: s,
              label: STATUS_VI[s],
            }))}
          />
        }
      >
        {error && <ErrorState error={error} onRetry={() => void reload()} />}
        {!data ? (
          !error && <LoadingBlock />
        ) : data.length === 0 ? (
          <EmptyState title="Không có câu nào" />
        ) : (
          <div className="space-y-3">
            {data.slice(0, limit).map((q) => (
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
            {data.length > limit && (
              <Button variant="ghost" onClick={() => setLimit((n) => n + 30)}>
                Xem thêm ({data.length - limit} câu)
              </Button>
            )}
          </div>
        )}
      </Section>
    </div>
  )
}

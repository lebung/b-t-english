// The question bank: import questions from a screenshot or pasted text (the learner's own material or an official
// sample exam kept on this PC), generate new practice questions for an LO with AI, and the review queue. Every new
// question passes a 10-stage AI review in which the reviewer answers without seeing the key; a disagreement flags
// the question and the key is never changed without the learner's decision (which creates a new version).
import { ArrowLeft, Check, Flag, ImagePlus, RefreshCw, Sparkles, X } from 'lucide-react'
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
import type { QuestionStatus } from '../../shared/types'
import type { BankQuestionView, ImportResult } from '../../shared/views'
import { dateVi, QuestionBody } from '../components/common'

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

const toBase64 = (file: File) =>
  new Promise<string>((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => resolve(String(r.result).split(',')[1] ?? '')
    r.onerror = () => reject(new Error('Không đọc được file.'))
    r.readAsDataURL(file)
  })

function QuestionCard({ q, onChange }: { q: BankQuestionView; onChange: (q: BankQuestionView) => void }) {
  const [key, setKey] = useState<string[]>(q.answer)
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState<string | null>(null)
  const [err, setErr] = useState<string | null>(null)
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
        <Badge>{SOURCE_VI[q.source] ?? q.source}</Badge>
        <Badge>
          {q.lo} · K{q.k}
        </Badge>
        <span className="text-muted">
          {q.id} v{q.version} · {dateVi(q.createdAt)}
        </span>
      </div>
      <p className="text-xs text-faint">{q.originLabel}</p>
      <QuestionBody
        stem={q.stem}
        options={q.options}
        select={q.answer.length || 1}
        selected={key}
        correct={q.status === 'approved' && !keyChanged ? q.answer : undefined}
        onToggle={
          q.source === 'bundled'
            ? undefined
            : (k) =>
                setKey((cur) =>
                  q.answer.length > 1 ? (cur.includes(k) ? cur.filter((x) => x !== k) : [...cur, k].slice(-2)) : [k],
                )
        }
      />
      {q.source !== 'bundled' && (
        <p className="text-xs text-muted">
          Bấm vào phương án để chọn đáp án đúng. Đổi đáp án sẽ tạo phiên bản mới, phiên bản cũ vẫn được giữ.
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
                {s.stage}: {s.ok ? 'đạt' : s.note}
              </li>
            ))}
          </ul>
        </details>
      )}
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
          onClick={() => void setStatus('approved')}
        >
          {keyChanged ? 'Duyệt với đáp án đã chọn' : 'Duyệt'}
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
      {err && <p className="text-sm text-danger">{err}</p>}
    </Card>
  )
}

export default function IstqbBankPage() {
  const navigate = useNavigate()
  const [status, setStatus] = useState<QuestionStatus>('needs_review')
  const { data, error, reload, setData } = useApi('istqb:bank', { status }, [status])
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
            Câu nhập vào chỉ lưu trên máy này. Đáp án chỉ lấy từ chính nguồn (ví dụ trang đáp án); AI không tự điền đáp
            án còn thiếu. Câu đề mẫu được gắn nhãn chính thức và chỉ dùng trong chế độ "Đề mẫu".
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
            cùng đáp án và đạt cả 10 bước kiểm tra; nếu không, câu nằm trong hàng chờ duyệt.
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
          Đã thêm {last.added.length} câu ({last.added.filter((q) => q.status === 'approved').length} được duyệt tự
          động, {last.added.filter((q) => q.status === 'flagged').length} bị gắn cờ,{' '}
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
                key={`${q.id}@${q.version}`}
                q={q}
                onChange={(next) =>
                  setData((cur) =>
                    (cur ?? []).map((x) => (x.id === q.id ? next : x)).filter((x) => x.status === status),
                  )
                }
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

// Thuật ngữ ISTQB: từ khóa CTFL v4.0.1 với định nghĩa tiếng Anh chính thức (CC BY 4.0) và giải thích tiếng Việt.
// PLAN 2.9: tiêu đề "Thuật ngữ" trùng nhãn điều hướng; thẻ có mũi tên mở và nút "Giải thích tiếng Việt" rõ ràng
// (ngôn ngữ đề là tiếng Việt thì hiện sẵn hai dòng đầu); hàng tìm và lọc dính mép trên; số liệu luyện một dòng
// (StatStrip), chỉ hiện khi đã luyện.
import { BookA, Check, ChevronDown, Dumbbell, ExternalLink, Search, X } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { NAMES } from '@shared/names'
import { StatStrip } from '@/components/learning'
import {
  Badge,
  Button,
  Card,
  cx,
  EmptyState,
  ErrorState,
  Input,
  LoadingBlock,
  PageHeader,
  Section,
  Select,
  Toggle,
} from '@/components/ui'
import { api, toApiError, useApi } from '@/lib/api'
import type { GlossaryEntry } from '../../shared/types'
import type { GlossaryView, TermAnswerResult, TermQuizQuestion } from '../../shared/views'
import { CONFIDENCE, openTbok, pct } from '../components/common'
import { chapterLabel } from '../labels'
import { getExamLang } from '../lang'

const CHAPTERS = [1, 2, 3, 4, 5, 6]

// Thẻ một thuật ngữ kèm ví dụ và từ dễ nhầm
function TermCard({
  t,
  byslug,
  open,
  onToggle,
  preview,
}: {
  t: GlossaryView['terms'][number]
  byslug: Map<string, GlossaryEntry>
  open: boolean
  onToggle: () => void
  /** Hiện sẵn hai dòng đầu phần giải thích tiếng Việt khi thẻ đóng */
  preview: boolean
}) {
  const s = t.stat
  return (
    <Card padding="sm" data-testid={`istqb-term-${t.slug}`}>
      <button
        type="button"
        className="flex w-full flex-wrap items-center gap-2 text-left"
        onClick={onToggle}
        aria-expanded={open}
        aria-controls={`istqb-term-${t.slug}-vi`}
      >
        <span className="font-semibold">{t.name}</span>
        {t.abbreviation && <span className="text-caption text-muted">({t.abbreviation})</span>}
        <span className="text-body text-muted">· {t.termVi}</span>
        <span className="ml-auto flex gap-1">
          {t.chapters.map((c) => (
            <span key={c} title={chapterLabel(c)}>
              <Badge>{chapterLabel(c, 'short')}</Badge>
            </span>
          ))}
          {s.answered > 0 && (
            <Badge tone={s.lastWrong ? 'danger' : 'success'}>
              {s.correct}/{s.answered}
            </Badge>
          )}
          <ChevronDown
            className={cx('size-4 shrink-0 self-center text-muted transition-transform', open && 'rotate-180')}
            aria-hidden
          />
        </span>
      </button>
      <p className="mt-2 text-body leading-relaxed" lang="en">
        {t.definition}
      </p>
      {!open && (
        <div className="mt-2">
          {preview && t.explainVi && <p className="line-clamp-2 text-body text-muted">{t.explainVi}</p>}
          <Button
            size="sm"
            variant="ghost"
            className="-ml-2"
            icon={<ChevronDown className="size-3.5" />}
            onClick={onToggle}
            aria-expanded={false}
            data-testid="istqb-term-explain"
          >
            {preview ? 'Xem đủ giải thích và ví dụ' : 'Giải thích tiếng Việt'}
          </Button>
        </div>
      )}
      {open && (
        <div id={`istqb-term-${t.slug}-vi`} className="mt-3 space-y-2 border-t border-line pt-3 text-body">
          <p>{t.explainVi}</p>
          <p className="text-muted">
            <span className="font-semibold text-ink">Ví dụ: </span>
            {t.exampleVi}
          </p>
          {t.confusedWith.length > 0 && (
            <div>
              <p className="text-caption font-semibold text-warning">Dễ nhầm với</p>
              <ul className="mt-1 space-y-1">
                {t.confusedWith.map((c) => (
                  <li key={c.slug}>
                    <span className="font-medium">{byslug.get(c.slug)?.name ?? c.slug}</span>: {c.noteVi}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {(t.synonyms.length > 0 || t.references.length > 0) && (
            <p className="text-caption text-faint">
              {t.synonyms.length > 0 && <>Đồng nghĩa: {t.synonyms.join(', ')}. </>}
              {t.references.length > 0 && <>Nguồn định nghĩa: {t.references.join('; ')}.</>}
            </p>
          )}
          <Button
            size="sm"
            variant="ghost"
            icon={<ExternalLink className="size-3.5" />}
            onClick={() => openTbok(t.name)}
            title="Xem thuật ngữ này trong các syllabus ISTQB qua TBoK (trang web chính thức)"
          >
            Tra trong TBoK
          </Button>
        </div>
      )}
    </Card>
  )
}

// Bài luyện thuật ngữ theo chương
function Drill({ chapter, onDone }: { chapter: number; onDone: () => void }) {
  const [qs, setQs] = useState<TermQuizQuestion[] | null>(null)
  const [i, setI] = useState(0)
  const [res, setRes] = useState<(TermAnswerResult & { chosen: string }) | null>(null)
  const [score, setScore] = useState(0)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  // Bắt đầu một lượt luyện
  const start = async () => {
    setBusy(true)
    setErr(null)
    try {
      setQs(await api('istqb:termQuiz', { count: 10, ...(chapter ? { chapter } : {}) }))
      setI(0)
      setRes(null)
      setScore(0)
    } catch (e) {
      setErr(toApiError(e).message)
    } finally {
      setBusy(false)
    }
  }
  // Chọn đáp án và xem kết quả
  const choose = async (optionId: string) => {
    if (!qs || res) return
    setBusy(true)
    try {
      const r = await api('istqb:termAnswer', { qid: qs[i]!.qid, optionId })
      setRes({ ...r, chosen: optionId })
      if (r.correct) setScore((s) => s + 1)
    } catch (e) {
      setErr(toApiError(e).message)
    } finally {
      setBusy(false)
    }
  }

  if (!qs)
    return (
      <Card className="mb-6 flex flex-wrap items-center gap-3">
        <Dumbbell className="size-5 text-accent" />
        <p className="flex-1 text-body">
          10 câu: đọc định nghĩa chọn thuật ngữ, hoặc ngược lại. Thuật ngữ bạn hay sai và chưa luyện được hỏi trước.
        </p>
        <Button variant="primary" loading={busy} onClick={() => void start()} data-testid="istqb-term-drill-start">
          Bắt đầu luyện
        </Button>
        {err && (
          <div className="w-full">
            <ErrorState compact error={err} />
          </div>
        )}
      </Card>
    )

  const q = qs[i]
  if (!q)
    return (
      <Card className="mb-6" data-testid="istqb-term-drill-done">
        <p className="font-semibold">
          Xong lượt luyện: đúng {score}/{qs.length}.
        </p>
        <div className="mt-3 flex gap-2">
          <Button variant="primary" onClick={() => void start()}>
            Luyện tiếp
          </Button>
          <Button variant="ghost" onClick={onDone}>
            Đóng
          </Button>
        </div>
      </Card>
    )

  return (
    <Card className="mb-6" data-testid="istqb-term-drill">
      <div className="mb-2 flex items-center justify-between text-caption text-muted">
        <span>
          Câu {i + 1}/{qs.length} ·{' '}
          {q.direction === 'def2term' ? 'Định nghĩa này là thuật ngữ nào?' : 'Định nghĩa nào đúng với thuật ngữ này?'}
        </span>
        <span>Đúng {score}</span>
      </div>
      <p
        className={cx(
          'mb-3',
          q.direction === 'term2def' ? 'font-display text-subtitle font-semibold' : 'text-body-lg leading-relaxed',
        )}
        lang="en"
      >
        {q.prompt}
      </p>
      <div className="space-y-2">
        {q.options.map((o) => {
          const isKey = res?.correctOptionId === o.id
          const isChosen = res?.chosen === o.id
          return (
            <button
              key={o.id}
              type="button"
              disabled={!!res || busy}
              onClick={() => void choose(o.id)}
              lang="en"
              data-testid="istqb-term-option"
              className={cx(
                'flex w-full items-start gap-2 rounded-card border px-3 py-2.5 text-left text-body',
                res
                  ? isKey
                    ? 'border-success/60 bg-success/10'
                    : isChosen
                      ? 'border-danger/60 bg-danger/10'
                      : 'border-line'
                  : 'border-line hover:border-line-strong',
              )}
            >
              {res && isKey && <Check className="mt-0.5 size-4 shrink-0 text-success" />}
              {res && isChosen && !isKey && <X className="mt-0.5 size-4 shrink-0 text-danger" />}
              <span>{o.text}</span>
            </button>
          )
        })}
      </div>
      {res && (
        <div className="mt-3 space-y-2 rounded-card bg-surface-2 p-3 text-body" data-testid="istqb-term-feedback">
          <p className={res.correct ? 'font-semibold text-success' : 'font-semibold text-danger'}>
            {res.correct ? 'Đúng' : 'Chưa đúng'} – {res.term.name} ({res.term.termVi})
          </p>
          <p>{res.term.explainVi}</p>
          <Button size="sm" variant="primary" onClick={() => (setRes(null), setI(i + 1))} data-testid="istqb-term-next">
            {i + 1 < qs.length ? 'Câu tiếp' : 'Xem kết quả'}
          </Button>
        </div>
      )}
      {err && (
        <div className="mt-2">
          <ErrorState compact error={err} />
        </div>
      )}
    </Card>
  )
}

// Trang thuật ngữ ISTQB
export default function IstqbGlossaryPage() {
  const { data, error, reload } = useApi('istqb:glossary', undefined, [])
  const [q, setQ] = useState('')
  const [chapter, setChapter] = useState(0)
  const [onlyWeak, setOnlyWeak] = useState(false)
  const [open, setOpen] = useState<string | null>(null)
  const [drill, setDrill] = useState(false)
  const byslug = useMemo(() => new Map((data?.terms ?? []).map((t) => [t.slug, t])), [data])
  // ?term=<slug> (kết quả Ctrl+K, PLAN 3.3): lọc theo tên thuật ngữ và mở sẵn thẻ đó; chạy lại khi đổi thuật ngữ
  const [params] = useSearchParams()
  const termParam = params.get('term')
  useEffect(() => {
    const t = termParam ? byslug.get(termParam) : undefined
    if (!t) return
    setQ(t.name)
    setChapter(0)
    setOnlyWeak(false)
    setOpen(t.slug)
  }, [termParam, byslug])
  const preview = useMemo(() => getExamLang() === 'vi', [])

  if (error) return <ErrorState error={error} onRetry={() => void reload()} />
  if (!data) return <LoadingBlock rows={5} />

  const needle = q.trim().toLowerCase()
  const terms = data.terms.filter(
    (t) =>
      (!chapter || t.chapters.includes(chapter)) &&
      (!onlyWeak || t.stat.lastWrong) &&
      (!needle ||
        [t.name, t.abbreviation, t.termVi, t.definition, ...t.synonyms].some((x) => x?.toLowerCase().includes(needle))),
  )
  const a = data.accuracy
  const weakCount = data.terms.filter((t) => t.stat.lastWrong).length

  return (
    <div data-testid="page-istqb-glossary">
      <PageHeader
        icon={<BookA />}
        title={NAMES.istqb.glossary.vi}
        subtitle="Định nghĩa tiếng Anh là bản chính thức của ISTQB Glossary – đề thi dùng đúng các định nghĩa này. Phần tiếng Việt là giải thích của B&T."
        actions={
          !drill && (
            <Button variant="primary" icon={<Dumbbell className="size-4" />} onClick={() => setDrill(true)}>
              Luyện thuật ngữ
            </Button>
          )
        }
      />

      {/* Số liệu luyện một dòng, chỉ khi đã luyện (chưa luyện thì bốn ô toàn 0 và "–" không nói gì) */}
      {a.answered > 0 && (
        <StatStrip
          className="mb-6"
          label="Kết quả luyện thuật ngữ"
          testId="istqb-terminology"
          items={[
            { label: 'Độ chính xác', value: pct(a.pct), sub: CONFIDENCE[a.confidence] },
            { label: 'Câu đã luyện', value: a.answered, sub: `đúng ${a.correct}` },
            { label: 'Thuật ngữ đã luyện', value: `${a.termsPractised}/${data.terms.length}` },
            {
              label: 'Đang sai',
              value: weakCount,
              tone: weakCount ? 'danger' : undefined,
              sub: 'sai ở lần gần nhất',
            },
          ]}
        />
      )}

      {drill && (
        <Drill
          chapter={chapter}
          onDone={() => {
            setDrill(false)
            void reload()
          }}
        />
      )}

      {a.weakest.length > 0 && (
        <Section title="Thuật ngữ hay sai">
          <div className="flex flex-wrap gap-2">
            {a.weakest.map((w) => (
              <button
                key={w.slug}
                type="button"
                onClick={() => (setQ(w.name), setOpen(w.slug))}
                className="rounded-control border border-line px-2 py-1 text-body hover:border-line-strong"
              >
                {w.name}{' '}
                <span className="text-danger">
                  {w.wrong}/{w.answered} sai
                </span>
              </button>
            ))}
          </div>
        </Section>
      )}

      {/* Hàng tìm và lọc dính mép trên: cuộn giữa 97 thuật ngữ vẫn tra được từ khác */}
      <div
        className="sticky top-0 z-10 -mx-1 mb-4 flex flex-wrap items-center gap-x-4 gap-y-2 bg-layer px-1 py-2"
        data-testid="istqb-glossary-toolbar"
      >
        <div className="relative w-64">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-faint" />
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Tìm thuật ngữ (Anh hoặc Việt)"
            aria-label="Tìm thuật ngữ"
            className="pl-9"
          />
        </div>
        <Select
          value={chapter}
          onChange={(e) => setChapter(Number(e.target.value))}
          aria-label="Chương"
          className="w-44"
        >
          <option value={0}>Mọi chương</option>
          {CHAPTERS.map((c) => (
            <option key={c} value={c}>
              {chapterLabel(c, 'short')}
            </option>
          ))}
        </Select>
        <label className="flex items-center gap-2 text-body text-muted">
          <Toggle checked={onlyWeak} onChange={setOnlyWeak} label="Chỉ thuật ngữ đang sai" />
          Chỉ thuật ngữ đang sai
        </label>
        <span className="ml-auto text-caption text-faint">{terms.length} thuật ngữ</span>
      </div>

      {terms.length === 0 ? (
        <EmptyState
          title="Không có thuật ngữ nào khớp"
          action={
            <Button
              onClick={() => {
                setQ('')
                setChapter(0)
                setOnlyWeak(false)
              }}
            >
              Xóa bộ lọc
            </Button>
          }
        />
      ) : (
        <div className="space-y-3">
          {terms.map((t) => (
            <TermCard
              key={t.slug}
              t={t}
              byslug={byslug}
              open={open === t.slug}
              onToggle={() => setOpen(open === t.slug ? null : t.slug)}
              preview={preview}
            />
          ))}
        </div>
      )}

      <p className="mt-8 text-caption text-faint" data-testid="istqb-glossary-attribution">
        Định nghĩa tiếng Anh: ISTQB® Glossary v{data.glossaryVersion} ({data.source}), © ISTQB, cấp phép {data.licence}{' '}
        ({data.licenceUrl}); lấy ngày {data.retrieved}, không chỉnh sửa. Giải thích, ví dụ và ghi chú tiếng Việt do B&T
        English soạn, không phải nội dung của ISTQB.
      </p>
    </div>
  )
}

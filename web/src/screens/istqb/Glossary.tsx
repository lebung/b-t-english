// Thuật ngữ ISTQB (desktop GlossaryPage): số liệu thuật ngữ (kể cả đang sai), tra cứu có lọc "chỉ thuật ngữ đang sai",
// định nghĩa gốc tiếng Anh kèm nguồn và liên kết TBoK, giải thích tiếng Việt, và luyện thuật ngữ
import { ArrowUp, BookA, CheckCircle2, ChevronDown, ExternalLink, RotateCcw, Search, XCircle } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { CONFIDENCE_VI } from '@modules/istqb/shared/analysis'
import type { GlossaryEntry } from '@modules/istqb/shared/types'
import { chapterLabel } from '@shared/istqbLabels'
import {
  Button,
  Card,
  Chip,
  Empty,
  Input,
  ListCard,
  ProgressBar,
  SectionTitle,
  Segmented,
  Stat,
  cx,
} from '../../components/ui'
import {
  buildTermQuiz,
  GLOSSARY,
  TERM_BY_SLUG,
  termAnswerRow,
  terminologyAccuracy,
  termStats,
  type TermQuestion,
} from '../../lib/glossary'
import { scrollMainToTop } from '../../lib/scroll'
import { useApp } from '../../store'

const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd')

const CHAPTERS = [1, 2, 3, 4, 5, 6]

// ISTQB Testing Body of Knowledge: tìm thuật ngữ trong các giáo trình chính thức (trang web của ISTQB)
export const tbokUrl = (q: string) => `https://tbok.istqb.org/search?q=${encodeURIComponent(q).replace(/%20/g, '+')}`

// Nội dung đầy đủ của một thuật ngữ
function TermBody({ t, onOpen }: { t: GlossaryEntry; onOpen: (slug: string) => void }) {
  return (
    <div className="space-y-2.5 text-body leading-relaxed">
      <blockquote className="border-l-4 border-accent/50 pl-3 italic">{t.definition}</blockquote>
      {t.explainVi && (
        <div>
          <div className="text-caption font-semibold text-muted">Giải thích tiếng Việt</div>
          <p>{t.explainVi}</p>
        </div>
      )}
      {t.exampleVi && (
        <p className="rounded-control bg-surface-2 px-3 py-2 text-muted">
          <span className="font-semibold text-text">Ví dụ: </span>
          {t.exampleVi}
        </p>
      )}
      {t.confusedWith.length > 0 && (
        <div className="space-y-1.5">
          <div className="text-caption font-semibold text-muted">Dễ nhầm với</div>
          {t.confusedWith.map((c) => (
            <button
              key={c.slug}
              onClick={() => onOpen(c.slug)}
              className="block w-full rounded-control border border-line px-3 py-2 text-left active:bg-surface-2"
            >
              <span className="font-semibold text-accent">{TERM_BY_SLUG.get(c.slug)?.name ?? c.slug}</span>
              <span className="block text-muted">{c.noteVi}</span>
            </button>
          ))}
        </div>
      )}
      {(t.synonyms.length > 0 || t.seeAlso.length > 0) && (
        <p className="text-caption text-faint">
          {t.synonyms.length > 0 && `Đồng nghĩa: ${t.synonyms.join(', ')}. `}
          {t.seeAlso.length > 0 && `Xem thêm: ${t.seeAlso.map((s) => TERM_BY_SLUG.get(s)?.name ?? s).join(', ')}.`}
        </p>
      )}
      {t.references.length > 0 && (
        <p className="text-caption text-faint" data-testid="istqb-term-references">
          Nguồn định nghĩa: {t.references.join('; ')}.
        </p>
      )}
      <a
        href={tbokUrl(t.name)}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex min-h-11 items-center gap-1.5 rounded-control px-1 text-body font-semibold text-accent active:bg-surface-2"
        data-testid="istqb-term-tbok"
      >
        <ExternalLink className="size-4" /> Tra trong TBoK (trang ISTQB)
      </a>
      <p className="text-caption text-faint">
        Chương {t.chapters.join(', ')} · ISTQB Glossary v{t.version}
      </p>
    </div>
  )
}

function Lookup() {
  const cache = useApp((s) => s.cache)
  const stats = useMemo(() => termStats(cache), [cache])
  const weakest = useMemo(() => terminologyAccuracy(stats).weakest, [stats])
  const [q, setQ] = useState('')
  const [chapter, setChapter] = useState<number | null>(null)
  const [onlyWrong, setOnlyWrong] = useState(false)
  // Mở từ Tìm kiếm: ?term=<slug> bung sẵn thuật ngữ đó và cuộn tới
  const [params] = useSearchParams()
  const [initial] = useState(() => {
    const slug = params.get('term')
    return slug && TERM_BY_SLUG.has(slug) ? slug : null
  })
  const [open, setOpen] = useState<string | null>(initial)
  useEffect(() => {
    if (!initial) return
    const id = requestAnimationFrame(() =>
      document.getElementById(`term-${initial}`)?.scrollIntoView({ block: 'start' }),
    )
    return () => cancelAnimationFrame(id)
  }, [initial])
  const query = norm(q.trim())
  const list = GLOSSARY.terms
    .filter((t) => !chapter || t.chapters.includes(chapter))
    .filter((t) => !onlyWrong || !!stats.get(t.slug)?.lastWrong)
    .filter(
      (t) =>
        !query ||
        norm(`${t.name} ${t.abbreviation} ${t.termVi} ${t.synonyms.join(' ')}`).includes(query) ||
        (query.length > 3 && norm(t.explainVi).includes(query)),
    )
    .sort((a, b) => a.name.localeCompare(b.name))
  const openTerm = (slug: string) => {
    setQ('')
    setChapter(null)
    setOnlyWrong(false)
    setOpen(slug)
    requestAnimationFrame(() => document.getElementById(`term-${slug}`)?.scrollIntoView({ block: 'start' }))
  }
  return (
    <div className="space-y-3">
      {/* Ô tìm dính đầu vùng cuộn: giữa danh sách 97 thuật ngữ vẫn tra từ khác ngay (PLAN UX 2.9) */}
      <div className="sticky top-0 z-[5] -mx-4 bg-bg px-4 py-2" data-testid="istqb-glossary-search">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-faint" />
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Tìm thuật ngữ Anh hoặc Việt"
            className="pl-9"
            type="search"
            aria-label="Tìm thuật ngữ"
          />
        </div>
      </div>
      <div className="-mx-4 flex gap-1.5 overflow-x-auto px-4 pb-1">
        {[null, ...CHAPTERS].map((c) => (
          <button
            key={c ?? 0}
            onClick={() => setChapter(c)}
            className={cx(
              'min-h-11 shrink-0 rounded-full border px-3.5 text-body',
              chapter === c ? 'border-accent bg-accent/15 font-semibold text-accent' : 'border-line text-muted',
            )}
          >
            {c ? `Chương ${c}` : 'Tất cả'}
          </button>
        ))}
      </div>
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          role="switch"
          aria-checked={onlyWrong}
          onClick={() => setOnlyWrong((v) => !v)}
          className={cx(
            'inline-flex min-h-11 items-center gap-2 rounded-full border px-3.5 text-body',
            onlyWrong ? 'border-danger/60 bg-danger/10 font-semibold text-danger' : 'border-line text-muted',
          )}
          data-testid="istqb-only-wrong"
        >
          <XCircle className="size-4" /> Chỉ thuật ngữ đang sai
        </button>
        <span className="text-caption text-faint">{list.length} thuật ngữ</span>
      </div>
      {weakest.length > 0 && !onlyWrong && !query && (
        <div>
          <div className="mb-1.5 px-1 text-caption font-semibold text-muted">Thuật ngữ hay sai</div>
          <div className="-mx-4 flex gap-1.5 overflow-x-auto px-4 pb-1">
            {weakest.map((w) => (
              <button
                key={w.slug}
                type="button"
                onClick={() => openTerm(w.slug)}
                className="min-h-11 shrink-0 rounded-control border border-line px-3 text-body active:bg-surface-2"
              >
                {w.name}{' '}
                <span className="text-danger">
                  {w.wrong}/{w.answered} sai
                </span>
              </button>
            ))}
          </div>
        </div>
      )}
      {list.length === 0 ? (
        <Empty>
          {onlyWrong
            ? 'Không có thuật ngữ nào đang sai (sai ở lần luyện gần nhất). Luyện thêm để kiểm tra lại nhé.'
            : 'Không có thuật ngữ nào khớp.'}
        </Empty>
      ) : (
        <ListCard>
          {list.map((t) => {
            const s = stats.get(t.slug)
            const isOpen = open === t.slug
            return (
              <div key={t.slug} id={`term-${t.slug}`} className="scroll-mt-16">
                <button
                  onClick={() => setOpen(isOpen ? null : t.slug)}
                  className="flex min-h-12 w-full items-center gap-3 px-4 py-2.5 text-left active:bg-surface-2"
                  aria-expanded={isOpen}
                >
                  <div className="min-w-0 flex-1">
                    <div className="text-body font-semibold">
                      {t.name}
                      {t.abbreviation && (
                        <span className="ml-1.5 text-caption font-normal text-faint">({t.abbreviation})</span>
                      )}
                    </div>
                    <div className="truncate text-body text-muted">{t.termVi}</div>
                  </div>
                  {s && (
                    <Chip tone={s.lastWrong ? 'danger' : 'success'}>
                      {s.correct}/{s.answered}
                    </Chip>
                  )}
                  {/* Dấu mở rộng: bấm dòng để xem định nghĩa và giải thích tiếng Việt */}
                  <ChevronDown
                    className={cx('size-5 shrink-0 text-faint transition-transform', isOpen && 'rotate-180')}
                    aria-hidden
                  />
                </button>
                {isOpen && (
                  <div className="px-4 pb-4">
                    <TermBody t={t} onOpen={openTerm} />
                  </div>
                )}
              </div>
            )
          })}
        </ListCard>
      )}
      {list.length > 12 && (
        <Button
          className="w-full"
          icon={<ArrowUp className="size-4" />}
          onClick={() => scrollMainToTop({ smooth: true })}
          data-testid="istqb-glossary-top"
        >
          Lên đầu
        </Button>
      )}
      <p className="px-1 text-caption text-faint" data-testid="istqb-glossary-attribution">
        Định nghĩa tiếng Anh: ISTQB® Glossary v{GLOSSARY.glossaryVersion} ({GLOSSARY.source}), © ISTQB, cấp phép{' '}
        {GLOSSARY.licence} ({GLOSSARY.licenceUrl}); lấy ngày {GLOSSARY.retrieved}, không chỉnh sửa. Giải thích, ví dụ và
        ghi chú tiếng Việt do B&T English soạn, không phải nội dung của ISTQB.
      </p>
    </div>
  )
}

function Quiz() {
  const cache = useApp((s) => s.cache)
  const commit = useApp((s) => s.commit)
  const stats = useMemo(() => termStats(cache), [cache])
  const acc = useMemo(() => terminologyAccuracy(stats), [stats])
  const [chapter, setChapter] = useState<string>('0')
  const [qs, setQs] = useState<TermQuestion[] | null>(null)
  const [i, setI] = useState(0)
  const [chosen, setChosen] = useState<string | null>(null)
  const [score, setScore] = useState(0)

  const start = () => {
    setQs(buildTermQuiz(stats, { count: 10, chapter: Number(chapter) || null }))
    setI(0)
    setChosen(null)
    setScore(0)
  }

  if (!qs)
    return (
      <div className="space-y-3">
        <Card>
          <h3 className="font-semibold">Luyện 10 thuật ngữ</h3>
          <p className="mt-0.5 text-body text-muted">
            Định nghĩa → thuật ngữ hoặc ngược lại. Ưu tiên thuật ngữ sai lần trước và chưa luyện. Phương án nhiễu lấy từ
            thuật ngữ dễ nhầm.
          </p>
          <div className="mt-3 space-y-2">
            <Segmented
              value={chapter}
              onChange={setChapter}
              options={[
                { value: '0', label: 'Tất cả' },
                ...CHAPTERS.map((c) => ({ value: String(c), label: chapterLabel(c, 'short') })),
              ]}
            />
            <Button variant="primary" className="w-full" onClick={start}>
              Bắt đầu
            </Button>
          </div>
        </Card>
        {acc.weakest.length > 0 && (
          <>
            <SectionTitle>Hay sai nhất</SectionTitle>
            <ListCard>
              {acc.weakest.map((w) => (
                <div key={w.slug} className="flex items-center gap-3 px-4 py-2.5 text-body">
                  <span className="min-w-0 flex-1 truncate">{w.name}</span>
                  <span className="font-mono text-danger">
                    sai {w.wrong}/{w.answered}
                  </span>
                </div>
              ))}
            </ListCard>
          </>
        )}
      </div>
    )

  if (i >= qs.length)
    return (
      <Card padding="lg" className="flex flex-col items-center gap-3 text-center">
        <BookA className="size-10 text-accent" />
        <div className="font-display text-display font-semibold">
          {score}/{qs.length}
        </div>
        <p className="text-body text-muted">Kết quả đã lưu và đồng bộ vào thống kê thuật ngữ.</p>
        <div className="grid w-full grid-cols-2 gap-2">
          <Button onClick={() => setQs(null)}>Xong</Button>
          <Button variant="primary" icon={<RotateCcw className="size-4" />} onClick={start}>
            Lượt mới
          </Button>
        </div>
      </Card>
    )

  const q = qs[i]!
  const term = TERM_BY_SLUG.get(q.slug)!
  const answer = (slug: string) => {
    if (chosen) return
    setChosen(slug)
    if (slug === q.slug) setScore((s) => s + 1)
    commit([termAnswerRow(q, slug, new Date(), () => crypto.randomUUID())])
  }
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2 text-body">
        <span className="font-semibold">
          {i + 1}/{qs.length}
        </span>
        <ProgressBar value={i / qs.length} className="flex-1" />
        <span className="font-mono text-muted">{score} đúng</span>
      </div>
      <Card>
        <div className="mb-1 text-caption font-semibold text-muted">
          {q.direction === 'def2term'
            ? 'Định nghĩa này là của thuật ngữ nào?'
            : 'Định nghĩa nào đúng với thuật ngữ này?'}
        </div>
        <p
          className={cx(
            'leading-relaxed',
            q.direction === 'term2def' ? 'font-display text-subtitle font-semibold' : 'italic',
          )}
        >
          {q.prompt}
        </p>
      </Card>
      <div className="space-y-2">
        {q.options.map((o) => {
          const right = o.slug === q.slug
          const picked = chosen === o.slug
          return (
            <button
              key={o.slug}
              onClick={() => answer(o.slug)}
              disabled={!!chosen}
              className={cx(
                'flex w-full items-start gap-2 rounded-card border px-3 py-3 text-left text-body leading-snug',
                chosen && right
                  ? 'border-success/60 bg-success/10'
                  : picked
                    ? 'border-danger/60 bg-danger/10'
                    : 'border-line bg-surface active:bg-surface-2',
              )}
            >
              <span className="min-w-0 flex-1">{o.text}</span>
              {chosen && right && <CheckCircle2 className="size-5 shrink-0 text-success" />}
              {picked && !right && <XCircle className="size-5 shrink-0 text-danger" />}
            </button>
          )
        })}
      </div>
      {chosen && (
        <>
          <Card>
            <div className="mb-2 font-semibold">
              {term.name} <span className="font-normal text-muted">– {term.termVi}</span>
            </div>
            <TermBody t={term} onOpen={() => undefined} />
          </Card>
          <Button
            variant="primary"
            className="w-full"
            onClick={() => {
              setI(i + 1)
              setChosen(null)
            }}
          >
            {i + 1 < qs.length ? 'Câu tiếp' : 'Xem kết quả'}
          </Button>
        </>
      )}
    </div>
  )
}

// Số liệu thuật ngữ: độ chính xác, số câu đã luyện, số thuật ngữ đã luyện, số thuật ngữ đang sai
function Numbers() {
  const cache = useApp((s) => s.cache)
  const stats = useMemo(() => termStats(cache), [cache])
  const acc = useMemo(() => terminologyAccuracy(stats), [stats])
  const wrongNow = [...stats.values()].filter((s) => s.lastWrong).length
  // Chưa luyện thuật ngữ nào: không bày 4 ô số 0 và gạch ngang trên đầu trang
  if (acc.answered === 0) return null
  return (
    <div className="grid grid-cols-2 gap-2" data-testid="istqb-terminology">
      <Stat label="Độ chính xác" value={acc.pct === null ? '–' : `${acc.pct}%`} hint={CONFIDENCE_VI[acc.confidence]} />
      <Stat label="Câu đã luyện" value={acc.answered} hint={`đúng ${acc.correct}`} />
      <Stat label="Thuật ngữ đã luyện" value={`${acc.termsPractised}/${GLOSSARY.terms.length}`} />
      <Stat
        label="Đang sai"
        value={<span className={cx(wrongNow > 0 && 'text-danger')}>{wrongNow}</span>}
        hint="sai ở lần gần nhất"
      />
    </div>
  )
}

export default function IstqbGlossary() {
  const [tab, setTab] = useState<'lookup' | 'quiz'>('lookup')
  return (
    <div className="space-y-3">
      <Numbers />
      <Segmented
        value={tab}
        onChange={setTab}
        options={[
          { value: 'lookup', label: `Tra cứu (${GLOSSARY.terms.length})` },
          { value: 'quiz', label: 'Luyện thuật ngữ' },
        ]}
      />
      {tab === 'lookup' ? <Lookup /> : <Quiz />}
    </div>
  )
}

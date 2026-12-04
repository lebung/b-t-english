// Thuật ngữ ISTQB: tra cứu (định nghĩa gốc tiếng Anh + giải thích tiếng Việt) và luyện thuật ngữ như desktop
import { BookA, CheckCircle2, RotateCcw, Search, XCircle } from 'lucide-react'
import { useMemo, useState } from 'react'
import { CONFIDENCE_VI } from '@modules/istqb/shared/analysis'
import type { GlossaryEntry } from '@modules/istqb/shared/types'
import { Button, Card, Chip, Empty, Input, ProgressBar, SectionTitle, Segmented, Stat, cx } from '../../components/ui'
import {
  buildTermQuiz,
  GLOSSARY,
  TERM_BY_SLUG,
  termAnswerRow,
  terminologyAccuracy,
  termStats,
  type TermQuestion,
} from '../../lib/glossary'
import { useApp } from '../../store'

const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd')

const CHAPTERS = [1, 2, 3, 4, 5, 6]

// Nội dung đầy đủ của một thuật ngữ
function TermBody({ t, onOpen }: { t: GlossaryEntry; onOpen: (slug: string) => void }) {
  return (
    <div className="space-y-2.5 text-sm leading-relaxed">
      <blockquote className="border-l-4 border-accent/50 pl-3 italic">{t.definition}</blockquote>
      {t.explainVi && <p>{t.explainVi}</p>}
      {t.exampleVi && (
        <p className="rounded-lg bg-surface-2 px-3 py-2 text-muted">
          <span className="font-semibold text-text">Ví dụ: </span>
          {t.exampleVi}
        </p>
      )}
      {t.confusedWith.length > 0 && (
        <div className="space-y-1.5">
          <div className="text-xs font-semibold text-muted">Dễ nhầm với</div>
          {t.confusedWith.map((c) => (
            <button
              key={c.slug}
              onClick={() => onOpen(c.slug)}
              className="block w-full rounded-lg border border-line px-3 py-2 text-left active:bg-surface-2"
            >
              <span className="font-semibold text-accent">{TERM_BY_SLUG.get(c.slug)?.name ?? c.slug}</span>
              <span className="block text-muted">{c.noteVi}</span>
            </button>
          ))}
        </div>
      )}
      {(t.synonyms.length > 0 || t.seeAlso.length > 0) && (
        <p className="text-xs text-faint">
          {t.synonyms.length > 0 && `Đồng nghĩa: ${t.synonyms.join(', ')}. `}
          {t.seeAlso.length > 0 && `Xem thêm: ${t.seeAlso.map((s) => TERM_BY_SLUG.get(s)?.name ?? s).join(', ')}.`}
        </p>
      )}
      <p className="text-[0.6875rem] text-faint">
        Chương {t.chapters.join(', ')} · ISTQB Glossary v{t.version}
      </p>
    </div>
  )
}

function Lookup() {
  const cache = useApp((s) => s.cache)
  const stats = useMemo(() => termStats(cache), [cache])
  const [q, setQ] = useState('')
  const [chapter, setChapter] = useState<number | null>(null)
  const [open, setOpen] = useState<string | null>(null)
  const query = norm(q.trim())
  const list = GLOSSARY.terms
    .filter((t) => !chapter || t.chapters.includes(chapter))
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
    setOpen(slug)
    requestAnimationFrame(() => document.getElementById(`term-${slug}`)?.scrollIntoView({ block: 'start' }))
  }
  return (
    <div className="space-y-3">
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-faint" />
        <Input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Tìm thuật ngữ (Anh hoặc Việt)…"
          className="pl-9"
          type="search"
          aria-label="Tìm thuật ngữ"
        />
      </div>
      <div className="-mx-4 flex gap-1.5 overflow-x-auto px-4 pb-1">
        {[null, ...CHAPTERS].map((c) => (
          <button
            key={c ?? 0}
            onClick={() => setChapter(c)}
            className={cx(
              'h-9 shrink-0 rounded-full border px-3.5 text-sm',
              chapter === c ? 'border-accent bg-accent/15 font-semibold text-accent' : 'border-line text-muted',
            )}
          >
            {c ? `Chương ${c}` : 'Tất cả'}
          </button>
        ))}
      </div>
      {list.length === 0 ? (
        <Empty>Không có thuật ngữ nào khớp.</Empty>
      ) : (
        <Card className="divide-y divide-line p-0">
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
                    <div className="text-[0.9375rem] font-semibold">
                      {t.name}
                      {t.abbreviation && (
                        <span className="ml-1.5 text-xs font-normal text-faint">({t.abbreviation})</span>
                      )}
                    </div>
                    <div className="truncate text-sm text-muted">{t.termVi}</div>
                  </div>
                  {s && (
                    <Chip tone={s.lastWrong ? 'danger' : 'success'}>
                      {s.correct}/{s.answered}
                    </Chip>
                  )}
                </button>
                {isOpen && (
                  <div className="px-4 pb-4">
                    <TermBody t={t} onOpen={openTerm} />
                  </div>
                )}
              </div>
            )
          })}
        </Card>
      )}
      <p className="px-1 text-[0.6875rem] text-faint">
        Định nghĩa tiếng Anh giữ nguyên từ {GLOSSARY.source} (v{GLOSSARY.glossaryVersion}, {GLOSSARY.licence}). Phần
        tiếng Việt, ví dụ và cặp dễ nhầm do B&T biên soạn.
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
          <div className="grid grid-cols-3 gap-2">
            <Stat label="Đã trả lời" value={acc.answered} />
            <Stat label="Chính xác" value={acc.pct === null ? '–' : `${acc.pct}%`} />
            <Stat label="Thuật ngữ" value={`${acc.termsPractised}/${GLOSSARY.terms.length}`} />
          </div>
          <p className="mt-2 text-xs text-muted">Độ tin cậy: {CONFIDENCE_VI[acc.confidence]}</p>
        </Card>
        <Card>
          <h3 className="font-semibold">Luyện 10 thuật ngữ</h3>
          <p className="mt-0.5 text-sm text-muted">
            Định nghĩa → thuật ngữ hoặc ngược lại. Ưu tiên thuật ngữ sai lần trước và chưa luyện. Phương án nhiễu lấy từ
            thuật ngữ dễ nhầm.
          </p>
          <div className="mt-3 space-y-2">
            <Segmented
              value={chapter}
              onChange={setChapter}
              options={[
                { value: '0', label: 'Tất cả' },
                ...CHAPTERS.map((c) => ({ value: String(c), label: `C${c}` })),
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
            <Card className="divide-y divide-line p-0">
              {acc.weakest.map((w) => (
                <div key={w.slug} className="flex items-center gap-3 px-4 py-2.5 text-sm">
                  <span className="min-w-0 flex-1 truncate">{w.name}</span>
                  <span className="font-mono text-danger">
                    sai {w.wrong}/{w.answered}
                  </span>
                </div>
              ))}
            </Card>
          </>
        )}
      </div>
    )

  if (i >= qs.length)
    return (
      <Card className="flex flex-col items-center gap-3 py-8 text-center">
        <BookA className="size-10 text-accent" />
        <div className="font-display text-3xl font-semibold">
          {score}/{qs.length}
        </div>
        <p className="text-sm text-muted">Kết quả đã lưu và đồng bộ vào thống kê thuật ngữ.</p>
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
      <div className="flex items-center gap-2 text-sm">
        <span className="font-semibold">
          {i + 1}/{qs.length}
        </span>
        <ProgressBar value={i / qs.length} className="flex-1" />
        <span className="font-mono text-muted">{score} đúng</span>
      </div>
      <Card>
        <div className="mb-1 text-xs font-semibold text-muted">
          {q.direction === 'def2term'
            ? 'Định nghĩa này là của thuật ngữ nào?'
            : 'Định nghĩa nào đúng với thuật ngữ này?'}
        </div>
        <p
          className={cx(
            'leading-relaxed',
            q.direction === 'term2def' ? 'font-display text-xl font-semibold' : 'italic',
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
                'flex w-full items-start gap-2 rounded-xl border px-3 py-3 text-left text-sm leading-snug',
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

export default function IstqbGlossary() {
  const [tab, setTab] = useState<'lookup' | 'quiz'>('lookup')
  return (
    <div className="space-y-3">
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

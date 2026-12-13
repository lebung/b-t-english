// Phần đọc dùng chung cho bài đọc và chương sách: chữ chạm được, highlight, cài đặt chữ, đọc theo, giải thích câu
// Desktop chọn chữ bằng chuột; điện thoại: chạm một từ để tra, bật "Tô sáng" rồi chạm câu để tô/ghi chú/giải thích
import { Bookmark, Minus, Pause, Play, Plus, Sparkles, Trash2, Type } from 'lucide-react'
import { Fragment, useCallback, useEffect, useMemo, useRef, useState, type MouseEvent } from 'react'
import type { Cefr } from '@shared/content'
import { Button, cx, Notice, Segmented, Sheet, Toggle } from '../../../components/ui'
import { aiErrorText } from '../../../lib/ai'
import { explainSentenceAi, type SentenceExplanation } from '../../../lib/en-core/ai'
import {
  addHighlightRow,
  deleteHighlightRow,
  HIGHLIGHT_COLORS,
  segmentByHighlights,
  updateHighlightRow,
  type Highlight,
  type HighlightColor,
} from '../../../lib/en-core/reading'
import { canSpeak, speak, stopSpeaking } from '../../../lib/media'
import { client, kv, useApp } from '../../../store'

// ---------- cài đặt chữ (theo máy, như ReaderSettings của desktop) ----------

export interface ReaderPrefs {
  fontSize: number
  lineHeight: number
  serif: boolean
  theme: 'app' | 'warm'
  showSummary: boolean
}

const PREFS_KEY = 'lq.reading.prefs'
const DEFAULTS: ReaderPrefs = { fontSize: 18, lineHeight: 1.8, serif: true, theme: 'app', showSummary: false }

function loadPrefs(): ReaderPrefs {
  try {
    const v = JSON.parse(kv.get(PREFS_KEY) ?? 'null') as Partial<ReaderPrefs> | null
    if (!v || typeof v !== 'object') return DEFAULTS
    return {
      fontSize: typeof v.fontSize === 'number' ? Math.min(28, Math.max(14, v.fontSize)) : DEFAULTS.fontSize,
      lineHeight: typeof v.lineHeight === 'number' ? Math.min(2.4, Math.max(1.4, v.lineHeight)) : DEFAULTS.lineHeight,
      serif: typeof v.serif === 'boolean' ? v.serif : DEFAULTS.serif,
      theme: v.theme === 'warm' ? 'warm' : 'app',
      showSummary: typeof v.showSummary === 'boolean' ? v.showSummary : DEFAULTS.showSummary,
    }
  } catch {
    return DEFAULTS
  }
}

export function useReaderPrefs() {
  const [prefs, setPrefs] = useState<ReaderPrefs>(loadPrefs)
  const update = useCallback((p: Partial<ReaderPrefs>) => {
    setPrefs((cur) => {
      const next = { ...cur, ...p }
      kv.set(PREFS_KEY, JSON.stringify(next))
      return next
    })
  }, [])
  return { prefs, update }
}

export function ReaderSettingsButton({
  prefs,
  update,
  withSummary,
}: {
  prefs: ReaderPrefs
  update: (p: Partial<ReaderPrefs>) => void
  withSummary?: boolean
}) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button
        type="button"
        aria-label="Cỡ chữ và giao diện đọc"
        onClick={() => setOpen(true)}
        className="inline-flex size-11 shrink-0 items-center justify-center rounded-control text-muted active:bg-surface-2"
      >
        <Type className="size-5" />
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title="Chữ và giao diện đọc">
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <span className="flex-1 text-body">Cỡ chữ</span>
            <Button
              aria-label="Chữ nhỏ hơn"
              icon={<Minus className="size-4" />}
              onClick={() => update({ fontSize: Math.max(14, prefs.fontSize - 1) })}
            />
            <span className="w-8 text-center text-body">{prefs.fontSize}</span>
            <Button
              aria-label="Chữ to hơn"
              icon={<Plus className="size-4" />}
              onClick={() => update({ fontSize: Math.min(28, prefs.fontSize + 1) })}
            />
          </div>
          <div>
            <div className="mb-1 text-body">Giãn dòng</div>
            <Segmented
              value={String(prefs.lineHeight)}
              options={['1.5', '1.8', '2.1'].map((v) => ({ value: v, label: v }))}
              onChange={(v) => update({ lineHeight: Number(v) })}
            />
          </div>
          <div>
            <div className="mb-1 text-body">Nền</div>
            <Segmented
              value={prefs.theme}
              options={[
                { value: 'app', label: 'Theo app' },
                { value: 'warm', label: 'Ấm (dịu mắt)' },
              ]}
              onChange={(v) => update({ theme: v })}
            />
          </div>
          <Toggle checked={prefs.serif} onChange={(v) => update({ serif: v })} label="Phông có chân" />
          {withSummary && (
            <Toggle
              checked={prefs.showSummary}
              onChange={(v) => update({ showSummary: v })}
              label="Hiện tóm tắt tiếng Việt trước khi đọc"
            />
          )}
          <p className="text-caption text-faint">Giao diện đọc theo chế độ sáng/tối của app.</p>
        </div>
      </Sheet>
    </>
  )
}

export const readerStyle = (p: ReaderPrefs) => ({
  fontSize: `${p.fontSize / 16}rem`,
  lineHeight: p.lineHeight,
  ...(p.theme === 'warm' ? { background: 'color-mix(in srgb, var(--warning) 7%, var(--surface))' } : {}),
})

// ---------- chữ chạm được ----------

export const HIGHLIGHT_CLASS: Record<HighlightColor, string> = {
  amber: 'bg-warning/30',
  green: 'bg-success/25',
  blue: 'bg-info/25',
  pink: 'bg-danger/20',
}
const DOT: Record<HighlightColor, string> = {
  amber: 'bg-warning',
  green: 'bg-success',
  blue: 'bg-info',
  pink: 'bg-danger',
}
const COLOR_LABEL: Record<HighlightColor, string> = {
  amber: 'Vàng',
  green: 'Xanh lá',
  blue: 'Xanh dương',
  pink: 'Hồng',
}

// Câu chứa vị trí `at` trong đoạn
export function sentenceAt(text: string, at: number): string {
  const re = /[^.!?…]+(?:[.!?…]+["”’)\]]*|$)\s*/g
  for (const m of text.matchAll(re)) {
    const start = m.index ?? 0
    if (at >= start && at < start + m[0].length) return m[0].trim()
  }
  return text.trim()
}

export type Tap =
  | { kind: 'word'; word: string; sentence: string; para: number }
  | { kind: 'sentence'; sentence: string; para: number }
  | { kind: 'highlight'; highlight: Highlight; para: number }

const WORD = /^[A-Za-z][A-Za-z'’-]*$/

// Một đoạn: chia theo highlight rồi theo từ; mỗi từ là một span có vị trí ký tự
function Paragraph({
  text,
  index,
  highlights,
  active,
}: {
  text: string
  index: number
  highlights: Highlight[]
  active: boolean
}) {
  const segments = useMemo(() => segmentByHighlights(text, highlights), [text, highlights])
  let offset = 0
  return (
    <p data-p={index} className={cx('mb-[0.9em] break-words', active && 'rounded-control bg-accent/10')}>
      {segments.map((seg, si) => {
        const start = offset
        offset += seg.text.length
        let local = 0
        const tokens = seg.text.split(/(\s+|[^A-Za-z'’-]+)/).filter(Boolean)
        const body = tokens.map((t, ti) => {
          const at = start + local
          local += t.length
          return WORD.test(t) ? (
            <span key={ti} data-o={at}>
              {t}
            </span>
          ) : (
            <Fragment key={ti}>{t}</Fragment>
          )
        })
        return seg.highlight ? (
          <mark
            key={si}
            data-h={seg.highlight.key}
            className={cx(
              'rounded-control text-inherit',
              HIGHLIGHT_CLASS[seg.highlight.color],
              seg.highlight.note && 'underline decoration-dotted',
            )}
          >
            {body}
          </mark>
        ) : (
          <Fragment key={si}>{body}</Fragment>
        )
      })}
    </p>
  )
}

export function ReaderText({
  paragraphs,
  highlights,
  highlightMode,
  prefs,
  activePara,
  onTap,
}: {
  paragraphs: string[]
  highlights: Highlight[]
  highlightMode: boolean
  prefs: ReaderPrefs
  activePara?: number | null
  onTap: (t: Tap) => void
}) {
  const click = (e: MouseEvent<HTMLDivElement>) => {
    const el = e.target as HTMLElement
    const p = el.closest('[data-p]') as HTMLElement | null
    if (!p) return
    const para = Number(p.dataset.p)
    const text = paragraphs[para] ?? ''
    const mark = el.closest('[data-h]') as HTMLElement | null
    if (mark) {
      const h = highlights.find((x) => x.key === mark.dataset.h)
      if (h) return onTap({ kind: 'highlight', highlight: h, para })
    }
    const span = el.closest('[data-o]') as HTMLElement | null
    const at = span ? Number(span.dataset.o) : 0
    const sentence = sentenceAt(text, at)
    if (highlightMode) return onTap({ kind: 'sentence', sentence, para })
    if (span) onTap({ kind: 'word', word: span.textContent ?? '', sentence, para })
  }
  return (
    <div
      onClick={click}
      className={cx('rounded-card px-1 py-2', prefs.serif ? 'font-serif' : 'font-sans', highlightMode && 'cursor-text')}
      style={readerStyle(prefs)}
    >
      {paragraphs.map((p, i) => (
        <Paragraph
          key={i}
          text={p}
          index={i}
          highlights={highlights.filter((h) => p.toLowerCase().includes(h.text.trim().toLowerCase()))}
          active={activePara === i}
        />
      ))}
    </div>
  )
}

// ---------- đọc theo (đọc to từng đoạn, tô đoạn đang đọc) ----------

export function useReadAlong(paragraphs: string[]) {
  const [current, setCurrent] = useState<number | null>(null)
  const [playing, setPlaying] = useState(false)
  const [rate, setRate] = useState(0.9)
  const stopRef = useRef<() => void>(() => undefined)
  const token = useRef(0)

  const stop = useCallback(() => {
    token.current++
    stopRef.current()
    stopSpeaking()
    setPlaying(false)
  }, [])

  const play = useCallback(
    (from: number) => {
      stop()
      const my = ++token.current
      setPlaying(true)
      const step = (i: number) => {
        if (token.current !== my) return
        if (i >= paragraphs.length) {
          setPlaying(false)
          setCurrent(null)
          return
        }
        setCurrent(i)
        stopRef.current = speak(paragraphs[i] ?? '', { rate, onEnd: () => step(i + 1) })
      }
      step(from)
    },
    [paragraphs, rate, stop],
  )

  useEffect(() => () => stop(), [stop])
  return { current, playing, rate, setRate, play, stop, available: canSpeak() }
}

// Nút Tạm dừng / Đọc tiếp trong thanh dưới khi đang đọc to (PLAN UX 4.6, p-en-a-20): cuộn xuống vẫn dừng được.
// Chỉ hiện khi đã bắt đầu đọc to; đọc hết bài thì ẩn.
export function ReadAlongDockButton({ ra }: { ra: ReturnType<typeof useReadAlong> }) {
  if (!ra.available || ra.current === null) return null
  return (
    <Button
      size="lg"
      className="w-12 shrink-0 px-0"
      icon={ra.playing ? <Pause className="size-5" /> : <Play className="size-5" />}
      onClick={() => (ra.playing ? ra.stop() : ra.play(ra.current ?? 0))}
      aria-label={ra.playing ? 'Tạm dừng đọc to' : 'Đọc to tiếp'}
      data-testid="read-along-dock"
    />
  )
}

export function ReadAlongBar({ ra, from }: { ra: ReturnType<typeof useReadAlong>; from: number }) {
  if (!ra.available) return null
  return (
    <div className="flex items-center gap-2">
      <Button
        icon={ra.playing ? <Pause className="size-4" /> : <Play className="size-4" />}
        onClick={() => (ra.playing ? ra.stop() : ra.play(ra.current ?? from))}
      >
        {ra.playing ? 'Tạm dừng' : 'Đọc to'}
      </Button>
      <select
        aria-label="Tốc độ đọc"
        value={ra.rate}
        onChange={(e) => {
          ra.setRate(Number(e.target.value))
          ra.stop()
        }}
        className="h-11 rounded-control border border-line bg-surface-2 px-2 text-body-lg"
      >
        {[0.75, 0.9, 1, 1.15].map((r) => (
          <option key={r} value={r}>
            {r}×
          </option>
        ))}
      </select>
    </div>
  )
}

// ---------- đồng hồ đọc (chỉ đếm khi màn đang hiện) ----------

export function useReadingTimer(running: boolean) {
  const [seconds, setSeconds] = useState(0)
  useEffect(() => {
    if (!running) return
    const id = window.setInterval(() => {
      if (document.visibilityState === 'visible') setSeconds((s) => s + 1)
    }, 1000)
    return () => window.clearInterval(id)
  }, [running])
  return seconds
}

// ---------- bảng câu: tô sáng, ghi chú, giải thích, đánh dấu ----------

export function SentenceSheet({
  tap,
  passageId,
  context,
  level,
  onClose,
  onBookmark,
}: {
  tap: Extract<Tap, { kind: 'sentence' | 'highlight' }> | null
  passageId: string
  context: string
  level: Cefr
  onClose: () => void
  onBookmark?: (para: number) => void
}) {
  const cache = useApp((s) => s.cache)
  const existing = tap?.kind === 'highlight' ? tap.highlight : null
  const text = existing ? existing.text : tap?.kind === 'sentence' ? tap.sentence : ''
  const [note, setNote] = useState('')
  const [explain, setExplain] = useState<SentenceExplanation | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState<string | null>(null)

  useEffect(() => {
    setNote(existing?.note ?? '')
    setExplain(null)
    setError(null)
    setSaved(null)
  }, [tap, existing])

  const commit = useApp.getState().commit
  const highlight = (color: HighlightColor) => {
    const now = new Date()
    if (existing) commit([updateHighlightRow(cache, existing.key, { color, note }, now)])
    else commit([addHighlightRow({ passageId, text, note, color }, now)])
    setSaved('Đã lưu đoạn tô sáng.')
  }
  const saveNote = () => {
    const now = new Date()
    if (existing) commit([updateHighlightRow(cache, existing.key, { note }, now)])
    else commit([addHighlightRow({ passageId, text, note, color: 'amber' }, now)])
    setSaved('Đã lưu ghi chú.')
  }
  const remove = () => {
    if (!existing) return
    commit([deleteHighlightRow(cache, existing.key, new Date())])
    onClose()
  }
  const ask = async () => {
    setLoading(true)
    setError(null)
    try {
      setExplain(await explainSentenceAi(client, text, context, level))
    } catch (e) {
      setError(aiErrorText(e))
    } finally {
      setLoading(false)
    }
  }

  return (
    <Sheet open={!!tap} onClose={onClose} title={existing ? 'Đoạn đã tô sáng' : 'Câu đã chọn'}>
      <p className="rounded-control border-l-2 border-accent bg-surface-2 px-3 py-2 text-body-lg">{text}</p>
      <div className="mt-3 text-body text-muted">Tô sáng</div>
      <div className="mt-1 flex gap-2">
        {HIGHLIGHT_COLORS.map((c) => (
          <button
            key={c}
            type="button"
            aria-label={`Tô màu ${COLOR_LABEL[c]}`}
            aria-pressed={existing?.color === c}
            onClick={() => highlight(c)}
            className={cx(
              'inline-flex size-11 items-center justify-center rounded-full border-2',
              existing?.color === c ? 'border-text' : 'border-transparent',
            )}
          >
            <span className={cx('size-7 rounded-full', DOT[c])} />
          </button>
        ))}
        {canSpeak() && (
          <Button variant="ghost" className="ml-auto" onClick={() => speak(text)}>
            Nghe
          </Button>
        )}
      </div>
      <label className="mt-3 block">
        <span className="mb-1 block text-body text-muted">Ghi chú</span>
        <textarea
          rows={2}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          maxLength={2000}
          className="w-full rounded-control border border-line bg-surface-2 px-3 py-2 text-body-lg outline-none focus:border-accent"
          placeholder="Ý của bạn về câu này"
        />
      </label>
      <div className="mt-2 grid grid-cols-2 gap-2">
        <Button onClick={saveNote} disabled={!note.trim() && !existing}>
          Lưu ghi chú
        </Button>
        <Button icon={<Sparkles className="size-4" />} loading={loading} onClick={() => void ask()}>
          AI giải thích
        </Button>
        {tap && onBookmark && (
          <Button
            icon={<Bookmark className="size-4" />}
            onClick={() => {
              onBookmark(tap.para)
              setSaved('Đã đánh dấu đoạn này để đọc tiếp.')
            }}
          >
            Đánh dấu đoạn
          </Button>
        )}
        {existing && (
          <Button variant="danger" icon={<Trash2 className="size-4" />} onClick={remove}>
            Bỏ tô sáng
          </Button>
        )}
      </div>
      {saved && (
        <div className="mt-3">
          <Notice tone="info">{saved}</Notice>
        </div>
      )}
      {error && (
        <div className="mt-3">
          <Notice tone="danger">{error}</Notice>
        </div>
      )}
      {explain && (
        <div className="mt-3 space-y-2 text-body">
          <p>
            <b>Dịch:</b> {explain.translationVi}
          </p>
          {explain.simplified && (
            <p className="text-muted">
              <b>Nói đơn giản:</b> {explain.simplified}
            </p>
          )}
          {explain.grammarPoints.length > 0 && (
            <div>
              <b>Ngữ pháp</b>
              <ul className="mt-1 list-disc space-y-1 pl-5">
                {explain.grammarPoints.map((g) => (
                  <li key={g.point}>
                    <span className="font-medium">{g.point}</span>: {g.explanationVi}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {explain.keyPhrases.length > 0 && (
            <div>
              <b>Cụm từ</b>
              <ul className="mt-1 space-y-1">
                {explain.keyPhrases.map((k) => (
                  <li key={k.phrase}>
                    <span className="font-medium">{k.phrase}</span> – {k.meaningVi}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </Sheet>
  )
}

// Đoạn đang ở đầu màn (để lưu vị trí đọc / đánh dấu): đoạn đầu tiên có đáy dưới mép trên vùng cuộn
export function topParagraph(root: HTMLElement | null): number {
  if (!root) return 0
  const main = root.closest('main')
  const top = main ? main.getBoundingClientRect().top : 0
  const ps = root.querySelectorAll<HTMLElement>('[data-p]')
  for (const p of ps) if (p.getBoundingClientRect().bottom > top + 8) return Number(p.dataset.p)
  return 0
}

// Cuộn tới một đoạn
export function scrollToParagraph(root: HTMLElement | null, para: number) {
  root?.querySelector<HTMLElement>(`[data-p="${para}"]`)?.scrollIntoView({ block: 'start' })
}

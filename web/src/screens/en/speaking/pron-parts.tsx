// Widget phát âm: lý thuyết an toàn (không HTML thô), căn âm vị, thẻ âm, bảng chi tiết âm, ghi công Cadence
import { Check, ExternalLink, Lightbulb } from 'lucide-react'
import { useState } from 'react'
import type { PhonemeAlignment } from '@core/phonemes'
import type { PhonemeEntry } from '@shared/packs'
import { Chip, Sheet, cx } from '../../../components/ui'
import type { PackAttribution } from '../../../lib/en-produce/speaking-core'
import type { InlineRun, TheoryBlock } from '../../../lib/en-produce/speaking-theory'
import { SpeakButton } from './parts'

// Các đoạn chữ đậm/nghiêng
function Runs({ runs }: { runs: InlineRun[] }) {
  return (
    <>
      {runs.map((r, i) => {
        if (r.strong && r.em)
          return (
            <strong key={i}>
              <em>{r.text}</em>
            </strong>
          )
        if (r.strong)
          return (
            <strong key={i} className="font-semibold text-text">
              {r.text}
            </strong>
          )
        if (r.em) return <em key={i}>{r.text}</em>
        return <span key={i}>{r.text}</span>
      })}
    </>
  )
}

// Dựng khối lý thuyết thành chữ React, không bao giờ là HTML
export function TheoryView({ blocks }: { blocks: TheoryBlock[] }) {
  return (
    <div className="space-y-3 leading-relaxed text-muted">
      {blocks.map((b, i) =>
        b.type === 'heading' ? (
          <h3 key={i} className="font-display text-body-lg font-semibold text-text">
            <Runs runs={b.runs} />
          </h3>
        ) : b.type === 'paragraph' ? (
          <p key={i}>
            <Runs runs={b.runs} />
          </p>
        ) : (
          <ul key={i} className="space-y-1.5 pl-1">
            {b.items.map((it, j) => (
              <li key={j} className="flex gap-2">
                <span className="text-accent">•</span>
                <span>
                  <Runs runs={it} />
                </span>
              </li>
            ))}
          </ul>
        ),
      )}
    </div>
  )
}

// So từng âm vị giữa âm mẫu và âm AI ước lượng
export function AlignmentView({ alignment }: { alignment: PhonemeAlignment }) {
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-1.5">
        {alignment.ops.map((o, i) => (
          <div
            key={i}
            className={cx(
              'flex min-w-10 flex-col items-center rounded-control border px-2 py-1 font-mono',
              o.op === 'match' && 'border-success/40 bg-success/10 text-success',
              o.op === 'substitute' && 'border-warning/40 bg-warning/10 text-warning',
              o.op === 'delete' && 'border-danger/40 bg-danger/10 text-danger',
              o.op === 'insert' && 'border-line bg-surface-3 text-faint',
            )}
            aria-label={
              o.op === 'match'
                ? `/${o.expected}/ đúng`
                : o.op === 'substitute'
                  ? `Cần /${o.expected}/, nghe như /${o.actual}/`
                  : o.op === 'delete'
                    ? `Thiếu /${o.expected}/`
                    : `Thừa /${o.actual}/`
            }
          >
            <span className={cx('text-body-lg', o.op === 'delete' && 'line-through')}>{o.expected ?? '+'}</span>
            <span className="text-caption opacity-80">
              {o.op === 'match' ? <Check className="mx-auto size-3" /> : o.op === 'delete' ? '–' : o.actual}
            </span>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap gap-3 text-caption text-faint">
        <span className="text-success">■ đúng</span>
        <span className="text-warning">■ bị thay</span>
        <span className="text-danger">■ thiếu</span>
        <span>■ thừa</span>
      </div>
    </div>
  )
}

// Thẻ một âm vị
export function PhonemeCard({ p, onOpen }: { p: PhonemeEntry; onOpen: () => void }) {
  return (
    <button
      onClick={onOpen}
      className="flex min-h-11 flex-col items-start rounded-card border border-line bg-surface p-3 text-left active:bg-surface-2"
    >
      <span className="font-mono text-title text-accent font-normal">/{p.symbol}/</span>
      <span className="mt-0.5 text-body font-semibold">{p.label}</span>
      <span className="line-clamp-1 text-caption text-muted">{p.exampleWords.slice(0, 3).join(' · ')}</span>
    </button>
  )
}

// Bảng trượt chi tiết một âm vị
export function PhonemeSheet({ p, onClose }: { p: PhonemeEntry | null; onClose: () => void }) {
  return (
    <Sheet open={!!p} onClose={onClose} title={p ? `/${p.symbol}/ · ${p.label}` : ''}>
      {p && (
        <div className="space-y-4 text-body">
          <div className="flex flex-wrap gap-1">
            {p.difficulty && (
              <Chip
                tone={p.difficulty === 'advanced' ? 'danger' : p.difficulty === 'intermediate' ? 'warning' : 'success'}
              >
                {p.difficulty === 'advanced' ? 'khó' : p.difficulty === 'intermediate' ? 'trung bình' : 'dễ'}
              </Chip>
            )}
            <Chip>{p.category.replace(/_/g, ' ')}</Chip>
            {p.spellingPatterns.length > 0 && <Chip tone="accent">Cách viết: {p.spellingPatterns.join(', ')}</Chip>}
          </div>
          {p.viNote && (
            <div className="rounded-card border border-accent/30 bg-accent/5 p-3">
              <div className="mb-1 flex items-center gap-1.5 font-semibold text-accent">
                <Lightbulb className="size-4" /> Mẹo cho người Việt
              </div>
              <p>{p.viNote}</p>
            </div>
          )}
          {p.articulation && (
            <div>
              <div className="font-semibold">Cách phát âm</div>
              <p className="text-muted">{p.articulation}</p>
            </div>
          )}
          {p.learnerTip && <p className="text-muted italic">{p.learnerTip}</p>}
          <div>
            <div className="mb-1.5 font-semibold">Từ ví dụ</div>
            <div className="flex flex-wrap gap-1.5">
              {p.exampleWords.map((w) => (
                <span key={w} className="inline-flex items-center rounded-control border border-line pl-2.5">
                  {w}
                  <SpeakButton text={w} />
                </span>
              ))}
            </div>
          </div>
          {p.minimalPairs.length > 0 && (
            <div>
              <div className="mb-1.5 font-semibold">Cặp từ tối thiểu</div>
              <div className="flex flex-wrap gap-2">
                {p.minimalPairs.map(([a = '', b = '']) => (
                  <span key={`${a}-${b}`} className="inline-flex items-center rounded-control border border-line pl-2">
                    {a} <SpeakButton text={a} /> / {b} <SpeakButton text={b} />
                  </span>
                ))}
              </div>
            </div>
          )}
          {p.commonErrors.length > 0 && (
            <div>
              <div className="mb-1 font-semibold">Lỗi thường gặp</div>
              <ul className="space-y-1 text-muted">
                {p.commonErrors.map((e) => (
                  <li key={e}>• {e}</li>
                ))}
              </ul>
            </div>
          )}
          {p.dialectNote && <p className="text-caption text-faint">{p.dialectNote}</p>}
        </div>
      )}
    </Sheet>
  )
}

// Ghi công bộ phát âm Cadence (MIT)
export function CadenceAttribution({ attribution }: { attribution: PackAttribution }) {
  const [open, setOpen] = useState(false)
  return (
    <div className="mt-6 rounded-card border border-line bg-surface-2 px-3 py-2 text-caption text-faint">
      <span>Nội dung phát âm chuyển thể từ Cadence (MIT).</span>{' '}
      <button className="min-h-11 min-w-11 underline" onClick={() => setOpen((v) => !v)}>
        {open ? 'Ẩn chi tiết' : 'Chi tiết'}
      </button>
      {open && (
        <div className="mt-1 space-y-1">
          <p>{attribution.attribution}</p>
          <p>{attribution.copyright}</p>
          <a
            href={attribution.source}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 break-all underline"
          >
            {attribution.source} <ExternalLink className="size-3 shrink-0" />
          </a>
        </div>
      )}
    </div>
  )
}

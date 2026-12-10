// Phần dùng chung cho các màn từ vựng, ngữ pháp, đọc (nhóm en-core)
import { HelpCircle, Star, Volume2 } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Chip, cx, Sheet } from '../../../components/ui'
import { canSpeak, speak } from '../../../lib/media'
import { STATE_LABEL, type VocabItem } from '../../../lib/en-core/vocab'

// Nút "?" mở bảng giải thích thuật ngữ
export function HelpButton({ title, children }: { title: string; children: ReactNode }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={`Giải thích: ${title}`}
        className="inline-flex size-11 shrink-0 items-center justify-center rounded-control text-muted active:bg-surface-2"
      >
        <HelpCircle className="size-5" />
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title={title}>
        <div className="space-y-2 text-sm leading-relaxed text-muted">{children}</div>
      </Sheet>
    </>
  )
}

// Chip lọc bấm được, vùng chạm 44px
export function FilterChip({
  active,
  onClick,
  children,
}: {
  active: boolean
  onClick: () => void
  children: ReactNode
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cx(
        'inline-flex h-11 shrink-0 items-center gap-1 rounded-full border px-3.5 text-sm',
        active ? 'border-accent bg-accent/15 font-semibold text-accent' : 'border-line bg-surface-2 text-muted',
      )}
    >
      {children}
    </button>
  )
}

// Hàng chip cuộn ngang
export function ChipRow({ children }: { children: ReactNode }) {
  return <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none]">{children}</div>
}

// Đọc to (giọng en-US); ẩn khi máy không có giọng đọc
export function SpeakButton({ text, label = 'Nghe phát âm', rate }: { text: string; label?: string; rate?: number }) {
  if (!canSpeak() || !text.trim()) return null
  return (
    <button
      type="button"
      aria-label={label}
      onClick={() => speak(text, rate ? { rate } : {})}
      className="inline-flex size-11 shrink-0 items-center justify-center rounded-control text-accent active:bg-surface-2"
    >
      <Volume2 className="size-5" />
    </button>
  )
}

// Thanh hành động dính đáy màn (chế độ tập trung)
export function BottomBar({ children }: { children: ReactNode }) {
  return (
    <div className="sticky bottom-0 z-10 -mx-4 mt-4 border-t border-line bg-layer px-4 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-2">
      {children}
    </div>
  )
}

const STATE_TONE = { new: 'accent', learning: 'warning', relearning: 'danger', review: 'success' } as const

// Một dòng từ trong danh sách
export function WordRow({ item, now }: { item: VocabItem; now: Date }) {
  const due = item.review.dueAt <= now.toISOString()
  return (
    <Link
      to={`/vocab/word/${encodeURIComponent(item.key)}`}
      className="flex min-h-14 items-center gap-3 px-4 py-2.5 active:bg-surface-2"
    >
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <span className="truncate font-semibold">{item.word}</span>
          {item.isFavorite && <Star className="size-3.5 shrink-0 fill-warning text-warning" />}
          {item.ipa && <span className="truncate text-caption text-faint">{item.ipa}</span>}
        </div>
        <div className="truncate text-sm text-muted">{item.meaningVi || item.meaningEn || '—'}</div>
      </div>
      <div className="flex shrink-0 flex-col items-end gap-1">
        <Chip tone={STATE_TONE[item.review.state]}>{STATE_LABEL[item.review.state]}</Chip>
        {due && <span className="text-caption font-semibold text-danger">Đến hạn</span>}
      </div>
    </Link>
  )
}

// Ngày giờ ngắn kiểu Việt Nam
export const shortDate = (iso: string | null | undefined) => {
  if (!iso) return '—'
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' })
}

// "còn x ngày" / "đến hạn"
export function dueText(iso: string, now: Date): string {
  const ms = new Date(iso).getTime() - now.getTime()
  if (!Number.isFinite(ms) || ms <= 0) return 'Đến hạn ôn'
  const h = Math.round(ms / 3_600_000)
  if (h < 24) return `Ôn sau ${Math.max(1, h)} giờ`
  return `Ôn sau ${Math.round(h / 24)} ngày`
}

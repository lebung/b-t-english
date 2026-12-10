// Dải đếm khi viết (PLAN UX GĐ4 việc 4.9, p-en-b-06): "x/150 từ · còn mm:ss · Đã lưu" dính ở đầu vùng cuộn, ngay dưới
// header, nên vẫn thấy khi bàn phím iPhone mở (trang tự cuộn theo con trỏ, thanh đáy thì bị bàn phím che).
// Xưởng viết dùng bây giờ; IELTS Viết dùng lại ở GĐ5.
import { Hourglass, Save, Timer } from 'lucide-react'
import { writingCountParts, WRITING_TEXT, type WritingCountInput, type WritingTone } from '@shared/writingStudio'
import { cx, ProgressBar } from './ui'

const TONE_TEXT: Record<WritingTone, string> = {
  normal: 'text-muted',
  success: 'text-success',
  warning: 'text-warning',
  danger: 'text-danger',
}

export function WritingStrip(props: WritingCountInput & { className?: string }) {
  const p = writingCountParts(props)
  const barTone = p.wordsTone === 'normal' ? 'accent' : p.wordsTone
  return (
    <div
      className={cx('sticky -top-3 z-[5] -mx-4 -mt-3 border-b border-line bg-bg px-4 pb-2 pt-2.5', props.className)}
      data-testid="writing-strip"
      role="status"
      aria-label={WRITING_TEXT.vi.stripLabel}
    >
      <div className="flex items-center gap-2 text-footnote tabular-nums">
        <span className={cx('font-semibold', TONE_TEXT[p.wordsTone])} data-testid="writing-strip-words">
          {p.words}
        </span>
        <span className="text-faint" aria-hidden>
          ·
        </span>
        <span
          className={cx('inline-flex items-center gap-1 font-medium', TONE_TEXT[p.timeTone])}
          data-testid="writing-strip-time"
        >
          {props.remainingSec !== null ? <Hourglass className="size-3.5" /> : <Timer className="size-3.5" />}
          {p.time}
        </span>
        <span className="flex-1" />
        <span className="inline-flex min-w-0 items-center gap-1 truncate text-muted" data-testid="writing-strip-save">
          <Save className="size-3.5 shrink-0" />
          {p.save}
        </span>
      </div>
      <ProgressBar className="mt-1.5" value={p.progress} tone={barTone} mark={p.mark < 1 ? p.mark : undefined} />
      {p.hint && <p className="mt-1 text-caption text-warning">{p.hint}</p>}
    </div>
  )
}

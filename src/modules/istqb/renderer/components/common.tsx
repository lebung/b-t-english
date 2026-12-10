// Thành phần dùng chung của các trang ISTQB: nhãn mức nắm vững, mức sẵn sàng, thân câu hỏi
import { Languages } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Badge, cx } from '@/components/ui'
import { api } from '@/lib/api'
import { Markdown } from '../../../code/renderer/components/Markdown'
import type { Confidence, MasteryBand } from '../../shared/analysis'
import { localize, QUESTION_LANGS } from '../../shared/lang'
import { selectInstruction } from '../../shared/style'
import type { QuestionOption } from '../../shared/types'
import { useQuestionLang } from '../lang'
import { chapterLabel, loLabel } from '../labels'
import { useLoTitles } from '../loTitles'

// Nhãn và màu cho từng mức nắm vững
export const BAND: Record<MasteryBand, { vi: string; tone: 'danger' | 'warning' | 'info' | 'accent' | 'success' }> = {
  critical: { vi: 'Lỗ hổng nghiêm trọng', tone: 'danger' },
  weak: { vi: 'Yếu', tone: 'danger' },
  basic: { vi: 'Cơ bản, chưa ổn định', tone: 'warning' },
  good: { vi: 'Khá – cần kiểm chứng', tone: 'info' },
  strong: { vi: 'Vững', tone: 'accent' },
  potential: { vi: 'Có thể thành thạo – cần kiểm chứng lặp lại', tone: 'success' },
}

export const CONFIDENCE: Record<Confidence, string> = {
  insufficient: 'Chưa đủ dữ liệu',
  low: 'Độ tin cậy thấp',
  moderate: 'Độ tin cậy trung bình',
  high: 'Độ tin cậy cao',
}

// Mức sẵn sàng và tên chương: một nguồn ở labels.ts (PLAN 2.8)
export { CHAPTER_VI, READINESS } from '../labels'

// Tên tiếng Việt của các chế độ thi
export const MODE_VI: Record<string, string> = {
  standard: 'Đề chuẩn 40 câu',
  adaptive: 'Luyện thích ứng',
  diagnostic: 'Chẩn đoán',
  sample: 'Đề mẫu chính thức',
}
// Tên loại bài, tách đề thi tiếng Việt khỏi đề chuẩn
export const modeLabel = (a: { mode: string; examLang?: string }) =>
  a.mode === 'standard' && a.examLang === 'vi' ? 'Đề tiếng Việt' : (MODE_VI[a.mode] ?? a.mode)

// Tên tiếng Việt của các mẫu lỗi
export const PATTERN_VI: Record<string, string> = {
  definition_confusion: 'Nhầm định nghĩa',
  concept_confusion: 'Nhầm hai khái niệm gần nhau',
  wording_misread: 'Đọc sai câu chữ',
  negative_keyword_missed: 'Bỏ sót từ phủ định (NOT)',
  scenario_misread: 'Hiểu sai tình huống',
  technique_misapplied: 'Áp dụng sai kỹ thuật',
  calculation_error: 'Tính toán sai',
  logic_error: 'Suy luận sai',
  guessing: 'Đoán nhanh (trả lời sai dưới 20 giây)',
  time_management: 'Phân bổ thời gian',
}

export const STRENGTH_VI = {
  confirmed: 'đã xác nhận',
  probable: 'có khả năng',
  hypothesis: 'giả thuyết (mới gặp 1 lần)',
}

// ISTQB Testing Body of Knowledge: tìm kiếm ngữ nghĩa trên web trong các giáo trình chính thức
export const tbokUrl = (q: string) => `https://tbok.istqb.org/search?q=${encodeURIComponent(q).replace(/%20/g, '+')}`
// Mở tìm kiếm trên ISTQB TBOK bằng trình duyệt ngoài
export const openTbok = (q: string) => void api('app:openExternal', { url: tbokUrl(q) }).catch(() => undefined)

export const pct = (n: number | null | undefined) => (n === null || n === undefined ? '–' : `${n}%`)
export const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`
export const dateVi = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' }) : '–'

// Huy hiệu mức nắm vững
export function BandBadge({ band }: { band: MasteryBand }) {
  return <Badge tone={BAND[band].tone}>{BAND[band].vi}</Badge>
}

// Thân câu hỏi: đề dạng Markdown và các lựa chọn
export function QuestionBody({
  stem,
  options,
  select,
  selected,
  onToggle,
  correct,
  disabled,
  size = 'md',
  translatable,
  fixedLang,
}: {
  // Trong bài thi: ngôn ngữ đã chọn trước khi làm, không đổi, không xem bản dịch hay bản gốc
  fixedLang?: 'vi' | 'en'
  // Hiện theo ngôn ngữ đề người học chọn (đề thi, xem lại); trang quản lý ngân hàng câu luôn hiện bản gốc
  translatable?: boolean
  stem: string
  options: QuestionOption[]
  select: number
  selected: string[]
  onToggle?: (key: string) => void
  // Hiện sau khi nộp: đánh dấu đáp án và các lựa chọn sai
  correct?: string[]
  disabled?: boolean
  // lg: màn hình làm bài, chữ to hơn cho dễ đọc
  size?: 'md' | 'lg'
}) {
  const lg = size === 'lg'
  const [prefLang, setLang] = useQuestionLang()
  const lang = fixedLang ?? prefLang
  const [openOriginal, setOriginal] = useState(false)
  const original = !fixedLang && openOriginal
  const loc = useMemo(
    () => localize({ stem, options }, translatable && !original ? lang : 'en'),
    [stem, options, translatable, original, lang],
  )
  const shown = translatable ? loc.options : options
  return (
    <div className={lg ? 'space-y-5' : 'space-y-3'}>
      {translatable && !fixedLang && (
        <div className="flex flex-wrap items-center gap-2 text-caption">
          <div className="inline-flex rounded-control border border-line p-0.5" role="tablist" aria-label="Ngôn ngữ đề">
            {QUESTION_LANGS.map((l) => (
              <button
                key={l.value}
                type="button"
                role="tab"
                aria-selected={lang === l.value}
                title={l.hint}
                onClick={() => {
                  setOriginal(false)
                  setLang(l.value)
                }}
                className={cx(
                  'rounded-control px-2 py-1',
                  lang === l.value ? 'bg-surface-2 font-semibold text-text' : 'text-muted hover:text-text',
                )}
              >
                {l.label}
              </button>
            ))}
          </div>
          {lang !== 'en' && (loc.translated || original) && (
            <button
              type="button"
              onClick={() => setOriginal((v) => !v)}
              className="inline-flex items-center gap-1 font-semibold text-accent hover:underline"
            >
              <Languages className="size-3.5" />
              {original ? 'Xem bản tiếng Việt' : 'Xem bản gốc tiếng Anh'}
            </button>
          )}
          {lang !== 'en' && loc.missing && !original && (
            <span className="text-muted">Câu này chưa có bản dịch, đang hiện bản gốc tiếng Anh.</span>
          )}
        </div>
      )}
      <Markdown
        text={translatable ? loc.stem : stem}
        className={lg ? 'text-body-read' : 'text-body-lg leading-relaxed'}
      />
      {(() => {
        // Dòng hướng dẫn như đề thật: "Chọn MỘT đáp án." / "Select ONE option."
        const hint = selectInstruction(
          translatable ? loc.stem : stem,
          select,
          Boolean(translatable && loc.translated && !original),
        )
        return hint ? <p className="text-body font-semibold text-muted">{hint}</p> : null
      })()}
      {translatable && !fixedLang && lang === 'bi' && loc.translated && !original && (
        <details className="rounded-control border border-line px-3 py-2 text-body text-muted">
          <summary className="cursor-pointer text-caption font-semibold">Đối chiếu song ngữ</summary>
          <div lang="en" className="mt-2 space-y-2">
            <Markdown text={stem} className="text-body" />
            <ul className="space-y-1">
              {options.map((o) => (
                <li key={o.key}>
                  <b className="uppercase">{o.key}.</b> {o.text}
                </li>
              ))}
            </ul>
          </div>
        </details>
      )}
      {select > 1 && (
        <p className="inline-flex items-center gap-2 rounded-control bg-warning/15 px-2 py-1 text-caption font-semibold text-warning">
          Chọn {select} phương án
          {onToggle && !correct && (
            <span className="font-normal tabular-nums">
              · đã chọn {selected.length}/{select}
            </span>
          )}
        </p>
      )}
      <div className={lg ? 'space-y-2.5' : 'space-y-2'} role={select > 1 ? 'group' : 'radiogroup'}>
        {shown.map((o) => {
          const on = selected.includes(o.key)
          const isKey = correct?.includes(o.key)
          const state = correct ? (isKey ? 'key' : on ? 'wrong' : 'idle') : on ? 'on' : 'idle'
          return (
            <button
              key={o.key}
              type="button"
              disabled={disabled || !onToggle}
              onClick={() => onToggle?.(o.key)}
              aria-pressed={on}
              data-testid={`istqb-option-${o.key}`}
              className={cx(
                'flex w-full items-start gap-3 rounded-card border text-left transition-colors',
                lg ? 'px-4 py-3 text-body-lg leading-6' : 'px-3 py-2.5 text-body',
                state === 'key'
                  ? 'border-success/60 bg-success/10'
                  : state === 'wrong'
                    ? 'border-danger/60 bg-danger/10'
                    : state === 'on'
                      ? 'border-accent bg-accent/10'
                      : cx('border-line', onToggle && !disabled && 'hover:border-line-strong hover:bg-surface-2'),
              )}
            >
              <span
                className={cx(
                  'flex size-6 shrink-0 items-center justify-center border text-caption font-bold uppercase',
                  select > 1 ? 'rounded-control' : 'rounded-full',
                  state === 'key'
                    ? 'border-success bg-success text-accent-ink'
                    : state === 'wrong'
                      ? 'border-danger bg-danger text-accent-ink'
                      : on
                        ? 'border-accent bg-accent text-accent-ink'
                        : 'border-line-strong text-muted',
                )}
              >
                {o.key}
              </span>
              <span className="min-w-0 flex-1 pt-px">{o.text}</span>
              {state === 'key' && (
                <span className="shrink-0 text-caption font-semibold text-success">
                  {on ? 'Bạn chọn đúng' : 'Đáp án đúng'}
                </span>
              )}
              {state === 'wrong' && <span className="shrink-0 text-caption font-semibold text-danger">Bạn chọn</span>}
            </button>
          )
        })}
      </div>
    </div>
  )
}

// Tên một LO: tên tiếng Việt, mã LO là phụ (chữ nhỏ, xám); chưa có tên thì chỉ mã
export function LoName({ lo, className, codeFirst = false }: { lo: string; className?: string; codeFirst?: boolean }) {
  const titles = useLoTitles()
  const t = titles.get(lo)
  const code = <span className="shrink-0 text-caption text-muted tabular-nums">{lo}</span>
  if (!t) return <span className={cx('tabular-nums', className)}>{lo}</span>
  return (
    <span className={cx('inline-flex min-w-0 items-baseline gap-2', className)} title={loLabel(lo, t)}>
      {codeFirst && code}
      <span className="min-w-0 truncate">{t}</span>
      {!codeFirst && code}
    </span>
  )
}

// Nhãn chương trong Meter và bảng: "Chương 4" xám, tên tiếng Việt sau
export function ChapterName({ n }: { n: number | string }) {
  return (
    <>
      <span className="text-muted">{chapterLabel(n, 'short')}</span> {chapterLabel(n, 'name')}
    </>
  )
}

// Mức sẵn sàng thi trên trang chủ (PLAN UX 2.3): mục "Sẵn sàng: …" của hàng trạng thái, Sheet chi tiết,
// và các mục "Nên làm tiếp" thành nút (dùng cả ở thẻ Mức sẵn sàng của trang Phân tích).
import { AlertTriangle, BookOpen, ChevronRight, CircleHelp, ClipboardList, FlaskConical, Target } from 'lucide-react'
import type { ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { CONFIDENCE_VI, type ReadinessResult } from '@modules/istqb/shared/analysis'
import { readinessAction, READINESS_ACTIONS_TITLE, type ReadinessActionKind } from '@shared/istqbHome'
import { ISTQB_TERMS, READINESS_ORDER, READINESS_SCALE, readinessStatus } from '@shared/istqbLabels'
import { Chip, cx } from '../../components/ui'
import { diagnoseHref } from '../../lib/istqb-analysis/views'

/** Màu chữ của từng mức (chưa đủ dữ liệu thì xám, không đỏ – PLAN 2.8). */
export const READINESS_TEXT = {
  not_ready: 'text-danger',
  borderline: 'text-warning',
  approaching: 'text-accent',
  likely_ready: 'text-success',
} as const

const READINESS_BAR = {
  not_ready: 'bg-danger',
  borderline: 'bg-warning',
  approaching: 'bg-accent',
  likely_ready: 'bg-success',
} as const

/** Mục "Sẵn sàng: Sát ngưỡng [?]" của hàng trạng thái; bấm mở Sheet chi tiết. */
export function ReadinessItem({ r, onOpen }: { r: ReadinessResult; onOpen: () => void }) {
  const status = readinessStatus(r)
  // Mức ngắn (Sát ngưỡng, Sẵn sàng…) đi liền một khối; mức dài chỉ giữ chữ cuối liền dấu ?
  const cut = status.label.split(' ').length > 2 ? status.label.lastIndexOf(' ') : -1
  const head = cut > 0 ? status.label.slice(0, cut) : ''
  const last = cut > 0 ? status.label.slice(cut + 1) : status.label
  return (
    <button
      type="button"
      onClick={onOpen}
      className="-mx-1 inline-flex min-h-11 max-w-full items-center gap-1 rounded-control px-1 text-left text-body active:bg-surface-2"
      aria-label={`Sẵn sàng: ${status.label}. Xem chi tiết mức sẵn sàng`}
      data-testid="istqb-readiness-open"
    >
      {/* Khổ hẹp (320): mức dài ("Chưa đủ dữ liệu – cần 1 đề chuẩn") được xuống dòng; chữ cuối của mức và dấu ?
          luôn đi liền nhau, không tràn khỏi thẻ */}
      <span className="min-w-0">
        <span className="whitespace-nowrap">Sẵn sàng: </span>
        <span
          className={cx('font-semibold', status.insufficient ? 'text-muted' : READINESS_TEXT[r.level])}
          data-testid="istqb-readiness"
        >
          {head && `${head} `}
          <span className="whitespace-nowrap">
            {last}
            <CircleHelp className="ml-1 inline size-4 shrink-0 align-[-0.125em] text-muted" />
          </span>
        </span>
      </span>
    </button>
  )
}

const ACTION_ICON: Record<ReadinessActionKind, typeof Target> = {
  lesson: BookOpen,
  diagnose: FlaskConical,
  standard: ClipboardList,
  adaptive: Target,
}

/** Các mục "Nên làm tiếp" thành nút: học lại LO, chẩn đoán, đề chuẩn, luyện thích ứng (đường dẫn ở đây). */
export function ReadinessActions({ r, onGo }: { r: ReadinessResult; onGo?: () => void }) {
  const navigate = useNavigate()
  if (!r.actions.length) return null
  const go = (a: ReturnType<typeof readinessAction>) => {
    onGo?.()
    if (a.kind === 'lesson' && a.lo) navigate(`/istqb/learn/${a.lo}`)
    else if (a.kind === 'diagnose' && a.los?.length) navigate(diagnoseHref(a.los))
    else navigate('/istqb/practice')
  }
  return (
    <div>
      <p className="text-caption font-semibold text-muted">{READINESS_ACTIONS_TITLE}</p>
      <ul
        className="mt-1 divide-y divide-line overflow-hidden rounded-card border border-line"
        data-testid="istqb-readiness-actions"
      >
        {r.actions.map((text) => {
          const a = readinessAction(text, r.criticalLos)
          const Icon = ACTION_ICON[a.kind]
          return (
            <li key={text}>
              <button
                type="button"
                onClick={() => go(a)}
                className="flex min-h-12 w-full items-center gap-3 px-3 py-2.5 text-left text-body active:bg-surface-2"
                data-kind={a.kind}
              >
                <Icon className="size-4 shrink-0 text-accent" />
                <span className="min-w-0 flex-1">{text}</span>
                <ChevronRight className="size-4 shrink-0 text-faint" />
              </button>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

/** Nội dung Sheet "Mức sẵn sàng thi CTFL" của trang chủ: thang 4 mức, độ tin cậy, việc nên làm, rủi ro, bằng chứng. */
export function ReadinessDetail({
  r,
  passScore,
  passPercent,
  onGo,
  children,
}: {
  r: ReadinessResult
  passScore: number
  passPercent: number
  onGo?: () => void
  /** Khối số đề chuẩn (StatStrip) đặt dưới thang. */
  children?: ReactNode
}) {
  const status = readinessStatus(r)
  const at = status.insufficient ? -1 : READINESS_ORDER.indexOf(r.level)
  return (
    <div className="space-y-3 text-body" data-testid="istqb-readiness-detail">
      <div>
        <div className="flex gap-1" aria-hidden>
          {READINESS_ORDER.map((s, i) => (
            <span
              key={s}
              className={cx('h-1.5 flex-1 rounded-full', i <= at ? READINESS_BAR[r.level] : 'bg-surface-3')}
            />
          ))}
        </div>
        <div className="mt-1 grid grid-cols-4 text-caption text-muted">
          {READINESS_ORDER.map((s, i) => (
            <span
              key={s}
              className={cx(i === at && 'font-semibold text-text', i > 0 && 'text-center', i === 3 && 'text-right')}
            >
              {READINESS_SCALE[s]}
            </span>
          ))}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        <span className={cx('font-semibold', status.insufficient ? 'text-muted' : READINESS_TEXT[r.level])}>
          {status.label}
        </span>
        {!status.insufficient && <Chip>{CONFIDENCE_VI[r.confidence]}</Chip>}
      </div>
      {children}
      <ReadinessActions r={r} onGo={onGo} />
      {!status.insufficient && r.risks.length > 0 && (
        <div>
          <p className="flex items-center gap-1.5 text-caption font-semibold text-muted">
            <AlertTriangle className="size-4 text-warning" /> Rủi ro còn lại ({r.risks.length})
          </p>
          <ul className="mt-1 space-y-1">
            {r.risks.map((e) => (
              <li key={e}>• {e}</li>
            ))}
          </ul>
        </div>
      )}
      {!status.insufficient && r.evidence.length > 0 && (
        <div>
          <p className="text-caption font-semibold text-muted">Bằng chứng</p>
          <ul className="mt-1 space-y-1 text-muted">
            {r.evidence.map((e) => (
              <li key={e}>• {e}</li>
            ))}
          </ul>
        </div>
      )}
      <details className="rounded-control border border-line px-3">
        <summary className="flex min-h-11 cursor-pointer items-center text-caption font-semibold text-muted">
          Các chỉ số nghĩa là gì?
        </summary>
        <div className="space-y-2 pb-3">
          <p>
            <b>Mức sẵn sàng</b> ({READINESS_ORDER.map((s) => READINESS_SCALE[s]).join(' · ')}) ước lượng từ các đề chuẩn
            40 câu gần nhất: bạn cần đạt từ {passScore}/40 ({passPercent}%) để đỗ. Bài luyện thích ứng không tính vì câu
            được chọn lệch về điểm yếu.
          </p>
          <p>
            <b>Độ tin cậy</b> cho biết ước lượng chắc tới đâu: càng nhiều đề chuẩn, càng phủ nhiều LO thì càng tin cậy.
          </p>
          <p>
            <b>{ISTQB_TERMS.loTitle}</b> là một mục tiêu trong giáo trình, ví dụ FL-4.2.1. Đề thi thật rải câu theo LO.
          </p>
          <p>
            <b>{ISTQB_TERMS.kLevel}</b>: K1 · Nhớ là nhớ định nghĩa, K2 · Hiểu là hiểu và giải thích, K3 · Áp dụng là áp
            dụng vào tình huống.
          </p>
        </div>
      </details>
      <p className="text-caption text-muted">
        Ước lượng từ các đề chuẩn gần nhất, không phải lời hứa đỗ. Câu luyện của B&T không phải câu chính thức của
        ISTQB.
      </p>
    </div>
  )
}

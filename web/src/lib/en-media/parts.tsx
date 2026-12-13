// Thành phần dùng chung của VOA, truyện và phòng nghe: câu hỏi trắc nghiệm, nút đọc to, lưu từ, yêu thích
import { BookmarkCheck, BookmarkPlus, CheckCircle2, Heart, Volume2, XCircle } from 'lucide-react'
import { useMemo, useState, type ReactNode } from 'react'
import { optionOrder } from '@core/shuffle'
import type { Question } from '@shared/content'
import { cx } from '../../components/ui'
import { useApp } from '../../store'
import { canSpeak, speak } from '../media'
import { hasWord, isFavorite, saveWordsRows, toggleFavoriteRows, type WordSeed } from './common'

// Nút tròn chỉ có icon: 44px; lg 48px (dock trình phát, PLAN UX 4.6)
export function IconBtn({
  label,
  onClick,
  children,
  active,
  className,
  disabled,
  size = 'md',
  pressed,
}: {
  label: string
  onClick: () => void
  children: ReactNode
  active?: boolean
  className?: string
  disabled?: boolean
  size?: 'md' | 'lg'
  /** Nút bật/tắt (aria-pressed). */
  pressed?: boolean
}) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={pressed}
      title={label}
      disabled={disabled}
      onClick={(e) => {
        e.stopPropagation()
        onClick()
      }}
      className={cx(
        'inline-flex shrink-0 items-center justify-center rounded-full transition-colors active:bg-surface-2 disabled:opacity-40',
        size === 'lg' ? 'size-12' : 'size-11',
        active ? 'text-accent' : 'text-muted',
        className,
      )}
    >
      {children}
    </button>
  )
}

// Nút đọc to một câu/từ bằng giọng máy
export function SpeakButton({ text, lang, className }: { text: string; lang?: string; className?: string }) {
  if (!canSpeak()) return null
  return (
    <IconBtn label="Nghe" onClick={() => speak(text, { lang })} className={className}>
      <Volume2 className="size-[1.125rem]" />
    </IconBtn>
  )
}

// Nút lưu một từ/cụm từ vào kho (word_saved +2 XP như desktop khi là từ mới)
export function SaveWordButton({ seed, className }: { seed: WordSeed; className?: string }) {
  const cache = useApp((s) => s.cache)
  const saved = hasWord(cache, seed.word)
  return (
    <IconBtn
      label={saved ? 'Đã có trong kho từ' : 'Lưu vào kho từ'}
      active={saved}
      className={className}
      onClick={() => {
        const st = useApp.getState()
        const res = saveWordsRows(st.cache, [seed], new Date(), 'save')
        if (res.rows.length) st.commit(res.rows)
      }}
    >
      {saved ? <BookmarkCheck className="size-5" /> : <BookmarkPlus className="size-5" />}
    </IconBtn>
  )
}

// Nút yêu thích (bảng favorites, khóa kind:ref)
export function FavoriteButton({ kind, refId, title }: { kind: string; refId: string; title: string }) {
  const cache = useApp((s) => s.cache)
  const fav = isFavorite(cache, kind, refId)
  return (
    <IconBtn
      label={fav ? 'Bỏ yêu thích' : 'Yêu thích'}
      active={fav}
      onClick={() => {
        const st = useApp.getState()
        st.commit(toggleFavoriteRows(st.cache, kind, refId, title, new Date()).rows)
      }}
    >
      <Heart className={cx('size-5', fav && 'fill-current')} />
    </IconBtn>
  )
}

// Câu hỏi trắc nghiệm: chọn một lần, hiện đúng/sai và giải thích; lựa chọn được xáo (trừ True/False/Not given)
export function QuizQuestion({
  q,
  index,
  answered,
  onAnswer,
}: {
  q: Question
  index: number
  answered: number | null | undefined
  onAnswer: (choice: number) => void
}) {
  const order = useMemo(() => optionOrder(q.options), [q])
  const done = answered !== null && answered !== undefined
  return (
    <div className="rounded-card border border-line bg-surface p-3">
      <p className="mb-2 font-medium">
        <span className="mr-1 text-muted">{index + 1}.</span>
        {q.prompt}
      </p>
      <div className="space-y-1.5">
        {order.map((oi) => {
          const right = oi === q.answerIndex
          const picked = answered === oi
          return (
            <button
              key={oi}
              type="button"
              disabled={done}
              onClick={() => onAnswer(oi)}
              className={cx(
                'flex min-h-11 w-full items-center gap-2 rounded-control border px-3 py-2 text-left text-body',
                !done && 'border-line active:bg-surface-2',
                done && right && 'border-success/50 bg-success/10',
                done && picked && !right && 'border-danger/50 bg-danger/10',
                done && !right && !picked && 'border-line opacity-60',
              )}
            >
              <span className="min-w-0 flex-1">{q.options[oi]}</span>
              {done && right && <CheckCircle2 className="size-4 shrink-0 text-success" />}
              {done && picked && !right && <XCircle className="size-4 shrink-0 text-danger" />}
            </button>
          )
        })}
      </div>
      {done && <p className="mt-2 text-body text-muted">{q.explanation}</p>}
    </div>
  )
}

// Dòng thông báo nhỏ tự ẩn (thay toast)
export function useFlash(): [string | null, (msg: string) => void] {
  const [msg, setMsg] = useState<string | null>(null)
  const flash = (m: string) => {
    setMsg(m)
    window.setTimeout(() => setMsg((cur) => (cur === m ? null : cur)), 2500)
  }
  return [msg, flash]
}

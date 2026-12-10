// Việc cần AI khi mất mạng (PLAN UX 3.7, p-en-b-15, p-istqb-11): báo trước, không đợi bấm rồi mới lỗi.
// Mất mạng là trạng thái bình thường, không phải lỗi: hộp nhắc trung tính, nút AI bị khóa và ghi "Cần mạng".
// Cùng mô hình với điện thoại (`needsNetwork()` trong src/shared/useOnline.ts).
import { WifiOff } from 'lucide-react'
import type { ReactNode } from 'react'
import { NAMES } from '@shared/names'
import { needsNetwork, useOnline } from '@shared/useOnline'
import { useLang } from '../../lib/store'
import { Callout } from './blocks'

/** Trạng thái nút cần mạng theo ngôn ngữ giao diện: `disabled` và `title` gắn thẳng vào Button. */
export function useNet(): { online: boolean; disabled: boolean; title?: string } {
  const online = useOnline()
  const lang = useLang()
  const n = needsNetwork(online, lang)
  return { online, disabled: n.disabled, title: n.title }
}

/** Nhãn nút cần mạng: mất mạng thì thêm "· Cần mạng" ngay trên nút (nút bị khóa, title ghi lý do). */
export function NetLabel({ online, children }: { online: boolean; children: ReactNode }) {
  const lang = useLang()
  if (online) return <>{children}</>
  return (
    <>
      {children}
      <span className="text-caption font-normal">· {NAMES.common.needsNetwork[lang]}</span>
    </>
  )
}

/**
 * Hộp nhắc đầu màn việc cần AI khi mất mạng: một câu nói việc gì cần mạng và việc gì vẫn làm được.
 * Có mạng thì không hiện gì.
 */
export function OfflineNote({ children, className }: { children: ReactNode; className?: string }) {
  const online = useOnline()
  const lang = useLang()
  if (online) return null
  return (
    <Callout
      tone="neutral"
      icon={WifiOff}
      title={NAMES.common.offline[lang]}
      className={className}
      testId="offline-note"
    >
      <p className="text-muted">{children}</p>
    </Callout>
  )
}

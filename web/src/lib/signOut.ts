// Hộp xác nhận Đăng xuất (PLAN UX 3.8, p-shell-core-06): nói trước những gì giữ, những gì mất,
// và việc cần mạng để đăng nhập lại. Chỉ đọc dữ liệu có sẵn; không đổi cách lưu.
import type { Lang } from '../i18n'

/** Bài thi đang làm dở trên máy (signOut trong store.ts xóa các khóa này). */
export function unfinishedExams(
  get: (key: string) => string | null,
  userId: string | null,
  lang: Lang = 'vi',
): string[] {
  if (!userId) return []
  const read = (key: string): unknown => {
    try {
      return JSON.parse(get(key) ?? 'null')
    } catch {
      return null
    }
  }
  const out: string[] = []
  const istqb = read(`lq.istqb.run.${userId}`) as { status?: unknown; items?: unknown } | null
  if (istqb && istqb.status === 'in_progress' && Array.isArray(istqb.items))
    out.push(lang === 'vi' ? 'Bài thi ISTQB' : 'ISTQB exam')
  const cert = read(`lq.cert.run.${userId}`) as { ids?: unknown } | null
  if (cert && Array.isArray(cert.ids) && cert.ids.length) out.push(lang === 'vi' ? 'Bài thi thử OCP' : 'OCP mock exam')
  return out
}

export interface SignOutFacts {
  pending: number
  online: boolean
  exams: string[]
}

/** Các câu của hộp xác nhận, theo thứ tự: việc chưa gửi, bài thi dở, đăng nhập lại cần mạng. */
export function signOutLines({ pending, online, exams }: SignOutFacts, lang: Lang = 'vi'): string[] {
  const vi = lang === 'vi'
  const lines: string[] = []
  lines.push(
    pending > 0
      ? vi
        ? `${pending} việc chưa gửi vẫn được giữ trên máy, sẽ gửi khi bạn đăng nhập lại cùng tài khoản.`
        : `${pending} unsent ${pending === 1 ? 'change stays' : 'changes stay'} on this phone and will be sent when you sign in again with the same account.`
      : vi
        ? 'Mọi việc đã gửi lên máy chủ, không mất gì.'
        : 'Everything has been sent to the server; nothing is lost.',
  )
  if (exams.length)
    lines.push(
      vi
        ? `Bài thi đang làm dở sẽ bị xóa: ${exams.join(', ')}.`
        : `Unfinished exams will be deleted: ${exams.join(', ')}.`,
    )
  lines.push(
    online
      ? vi
        ? 'Đăng nhập lại cần có mạng và mã gửi qua email.'
        : 'Signing in again needs a connection and a code sent by email.'
      : vi
        ? 'Bạn đang ngoại tuyến: sẽ cần có mạng và mã gửi qua email để đăng nhập lại.'
        : "You're offline: you'll need a connection and an email code to sign in again.",
  )
  return lines
}

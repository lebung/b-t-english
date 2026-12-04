// Nhắc học hằng ngày: trong app iOS dùng thông báo cục bộ (Capacitor LocalNotifications), lên lịch lặp mỗi ngày.
// Trình duyệt không lên lịch được khi đóng trang, nên chỉ nhắc bằng dải báo trong app.
const REMINDER_ID = 4201

interface LocalNotificationsPlugin {
  requestPermissions(): Promise<{ display: string }>
  schedule(o: { notifications: unknown[] }): Promise<unknown>
  cancel(o: { notifications: { id: number }[] }): Promise<void>
}

export function notificationPlugin(w: unknown = globalThis): LocalNotificationsPlugin | null {
  const cap = (w as { Capacitor?: { Plugins?: { LocalNotifications?: LocalNotificationsPlugin } } }).Capacitor
  return cap?.Plugins?.LocalNotifications ?? null
}

export const parseTime = (t: string): { hour: number; minute: number } | null => {
  const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(t)
  return m ? { hour: Number(m[1]), minute: Number(m[2]) } : null
}

export type ReminderResult = 'scheduled' | 'cancelled' | 'denied' | 'unsupported'

export async function applyReminder(
  time: string | null,
  plugin: LocalNotificationsPlugin | null = notificationPlugin(),
): Promise<ReminderResult> {
  if (!plugin) return time ? 'unsupported' : 'cancelled'
  await plugin.cancel({ notifications: [{ id: REMINDER_ID }] }).catch(() => undefined)
  const at = time ? parseTime(time) : null
  if (!at) return 'cancelled'
  const perm = await plugin.requestPermissions()
  if (perm.display !== 'granted') return 'denied'
  await plugin.schedule({
    notifications: [
      {
        id: REMINDER_ID,
        title: 'Đến giờ học rồi',
        body: 'Vài câu mỗi ngày giữ chuỗi ngày học của bạn. Mở B&T để làm mục tiêu hôm nay.',
        schedule: { on: { hour: at.hour, minute: at.minute }, allowWhileIdle: true },
      },
    ],
  })
  return 'scheduled'
}

// Dải nhắc trong app: đã quá giờ nhắc mà hôm nay chưa học
export function reminderDue(time: string | null, studiedToday: boolean, now: Date): boolean {
  const at = time ? parseTime(time) : null
  if (!at || studiedToday) return false
  return now.getHours() * 60 + now.getMinutes() >= at.hour * 60 + at.minute
}

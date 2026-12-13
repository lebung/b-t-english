// Lịch nhắc của Huấn luyện AI (ScheduleTab của desktop), chỉ xem trên điện thoại.
// Trạng thái mỗi lịch là chữ trung tính, không phải chip trông như công tắc; kênh Telegram chưa kết nối
// thì ghi rõ "chưa kết nối", không hiện như đang bật (PLAN UX 3.8, p-en-b-20)
// Lịch do máy tính đẩy lên máy chủ (notification_schedules); bot Telegram gửi theo lịch này
import { AlertTriangle, Bell, Info, Send } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { SCHEDULE_META, WEEKDAYS_SUN_FIRST } from '@modules/coach/renderer/meta'
import { usePageTitle } from '../../../components/Page'
import { Card, Chip, LoadingState, Notice } from '../../../components/ui'
import {
  defaultSchedules,
  nextRuns,
  parsePushedSchedules,
  SCHEDULE_KINDS,
  type ScheduleMap,
} from '../../../lib/en-path/coach'
import { client, useApp } from '../../../store'
import { CoachTabs } from './parts'
import { NAMES } from '@shared/names'

interface State {
  schedules: ScheduleMap
  pushed: boolean
  telegram: boolean
  updatedAt: string | null
}

const fmt = (iso: string) =>
  new Date(iso).toLocaleString('vi-VN', {
    weekday: 'short',
    day: 'numeric',
    month: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })

export default function Schedule() {
  usePageTitle(NAMES.english.coachSchedule.vi, { back: '/coach' })
  const online = useApp((s) => s.online)
  const [st, setSt] = useState<State | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let alive = true
    void (async () => {
      try {
        const [rows, links] = await Promise.all([
          client.json<{ data: unknown; updated_at: string | null }[]>(
            '/rest/v1/notification_schedules?select=data,updated_at&limit=1',
          ),
          client.json<{ user_id: string }[]>('/rest/v1/telegram_links?select=user_id&limit=1').catch(() => []),
        ])
        if (!alive) return
        const row = rows?.[0]
        setSt({
          schedules: row ? parsePushedSchedules(row.data) : defaultSchedules(),
          pushed: !!row,
          telegram: (links?.length ?? 0) > 0,
          updatedAt: row?.updated_at ?? null,
        })
      } catch {
        if (!alive) return
        setFailed(true)
        setSt({ schedules: defaultSchedules(), pushed: false, telegram: false, updatedAt: null })
      }
    })()
    return () => {
      alive = false
    }
  }, [online])

  return (
    <div>
      <CoachTabs />
      <Notice>
        <span className="flex items-start gap-2">
          <Info className="mt-0.5 size-4 shrink-0 text-accent" />
          <span>
            Chỉ xem: lịch đặt trên máy tính hoặc bot Telegram. Nhắc học trên điện thoại:{' '}
            <Link to="/settings" className="font-semibold text-accent">
              Cài đặt → Thông báo
            </Link>
            .
          </span>
        </span>
      </Notice>
      {!st ? (
        <LoadingState />
      ) : (
        <>
          <Card className="mt-3">
            <div className="flex items-center gap-3 text-body">
              <Send className="size-5 shrink-0 text-accent" />
              <span>
                {st.telegram
                  ? 'Bot Telegram đã kết nối – tin nhắn gửi tới chat đã liên kết.'
                  : 'Chưa kết nối Telegram. Kết nối trong Cài đặt → Telegram trên máy tính.'}
              </span>
            </div>
            {failed && (
              <div className="mt-2">
                <Notice tone={online ? 'warning' : 'info'}>
                  Không đọc được lịch từ máy chủ{online ? '' : ' (đang ngoại tuyến)'} – đang hiện lịch mặc định.
                </Notice>
              </div>
            )}
            {!failed && !st.pushed && (
              <p className="mt-2 text-caption text-faint">
                Máy tính chưa đẩy lịch lên máy chủ (cần bật chế độ bot máy chủ) – đây là lịch mặc định.
              </p>
            )}
            {st.updatedAt && <p className="mt-2 text-caption text-faint">Cập nhật lần cuối: {fmt(st.updatedAt)}</p>}
          </Card>
          <div className="mt-3 space-y-2">
            {SCHEDULE_KINDS.map((kind) => {
              const cfg = st.schedules[kind]
              const meta = SCHEDULE_META[kind]
              const next = nextRuns(new Date(), st.schedules).find((r) => r.kind === kind)
              const when =
                kind === 'weeklyReport'
                  ? `${WEEKDAYS_SUN_FIRST[cfg.weekday ?? 0]?.vi ?? ''} · ${cfg.time}`
                  : kind === 'monthlyReport'
                    ? `Ngày ${cfg.dayOfMonth ?? 1} · ${cfg.time}`
                    : `Hằng ngày · ${cfg.time}`
              return (
                <Card key={kind} padding="sm">
                  <div className="flex items-center gap-2">
                    <Bell className="size-4 shrink-0 text-faint" />
                    <span className="flex-1 font-semibold">{meta.title.vi}</span>
                  </div>
                  <p className="mt-1 text-body text-muted">{meta.body.vi}</p>
                  <p className="mt-2 text-caption text-muted" data-testid="schedule-state">
                    <span className={cfg.enabled ? 'font-semibold text-text' : undefined}>
                      {cfg.enabled ? 'Đang bật' : 'Đang tắt'}
                    </span>{' '}
                    · {when}
                  </p>
                  {(cfg.channels.telegram || cfg.channels.app) && (
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-caption">
                      {cfg.channels.telegram &&
                        (st.telegram ? (
                          <Chip>Telegram</Chip>
                        ) : (
                          <Chip className="border border-dashed border-line-strong bg-transparent font-normal">
                            <AlertTriangle className="size-3" /> Telegram chưa kết nối
                          </Chip>
                        ))}
                      {cfg.channels.app && <Chip>Thông báo máy tính</Chip>}
                    </div>
                  )}
                  {cfg.enabled && next && <p className="mt-1.5 text-caption text-faint">Lần tới: {fmt(next.at)}</p>}
                </Card>
              )
            })}
          </div>
        </>
      )}
    </div>
  )
}

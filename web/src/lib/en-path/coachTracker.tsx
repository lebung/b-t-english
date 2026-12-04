// Theo dõi thói quen trên điện thoại như HabitTrackerMount của desktop: đếm giây dùng app theo buổi và theo màn
// Ghi coach_sessions/coach_views vào hàng đợi sync mỗi 5 phút và khi app bị ẩn (không ghi mỗi nhịp)
import { useEffect, useRef } from 'react'
import { useLocation } from 'react-router-dom'
import { HabitTracker } from '@modules/coach/shared/tracker'
import { useApp } from '../../store'
import { trackRows } from './coach'

const INPUT_EVENTS = ['pointerdown', 'keydown', 'touchstart', 'scroll', 'wheel'] as const
const FLUSH_EVERY_MS = 5 * 60_000

/** Gắn một lần trong HashRouter (App.tsx). Không hiện gì. */
export function CoachHabitTracker() {
  const location = useLocation()
  const tracker = useRef<HabitTracker | null>(null)
  if (!tracker.current) tracker.current = new HabitTracker(Date.now())

  useEffect(() => {
    tracker.current?.navigate(`${location.pathname}${location.search}`, Date.now())
  }, [location.pathname, location.search])

  useEffect(() => {
    const t = tracker.current
    if (!t) return
    let lastSample = 0
    const flush = () => {
      const st = useApp.getState()
      // Chưa đăng nhập: giữ số liệu trong bộ đếm, lần sau mới ghi
      if (st.phase !== 'ready' || !st.cache) return
      const now = new Date()
      const payload = t.flush(now.getTime())
      if (!payload) return
      const rows = trackRows(payload, now)
      if (rows.length) st.commit(rows)
    }
    const onInput = (e: Event) => {
      const now = Date.now()
      // Cuộn rất dày nên lấy mẫu
      if ((e.type === 'scroll' || e.type === 'wheel') && now - lastSample < 5000) return
      lastSample = now
      t.input(now)
    }
    const onVisibility = () => {
      const visible = document.visibilityState === 'visible'
      t.setVisible(visible, Date.now())
      if (!visible) flush()
    }
    const onFocus = () => t.setFocused(true, Date.now())
    const onBlur = () => t.setFocused(false, Date.now())
    for (const ev of INPUT_EVENTS) window.addEventListener(ev, onInput, { passive: true, capture: true })
    document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('focus', onFocus)
    window.addEventListener('blur', onBlur)
    window.addEventListener('pagehide', flush)
    t.setVisible(document.visibilityState === 'visible', Date.now())
    t.setFocused(document.hasFocus(), Date.now())
    const tick = window.setInterval(() => t.tick(Date.now()), 15_000)
    const flusher = window.setInterval(flush, FLUSH_EVERY_MS)
    return () => {
      for (const ev of INPUT_EVENTS) window.removeEventListener(ev, onInput, { capture: true })
      document.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener('focus', onFocus)
      window.removeEventListener('blur', onBlur)
      window.removeEventListener('pagehide', flush)
      window.clearInterval(tick)
      window.clearInterval(flusher)
      flush()
    }
  }, [])

  return null
}

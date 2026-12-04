// Kho riêng trên máy (theo tài khoản) cho câu nhập từ ảnh/văn bản: câu, sự kiện duyệt, hội thoại gia sư và bản đầy đủ
// của bài thi có câu đó. Giống desktop: câu nhập riêng không lên tài khoản (bài thi đồng bộ bản đã che nội dung).
import { useEffect } from 'react'
import { create } from 'zustand'
import type { AttemptRecord, Question } from '@modules/istqb/shared/types'
import { kv, useApp } from '../../store'
import type { PushRow } from '../sync'
import type { EventRow, Writes } from './types'

export interface PrivateData {
  questions: Question[]
  events: EventRow[]
  tutor: PushRow[]
  attempts: AttemptRecord[]
}

const EMPTY: PrivateData = { questions: [], events: [], tutor: [], attempts: [] }
const keyOf = (userId: string) => `lq.istqb.private.${userId}`

function load(userId: string): PrivateData {
  try {
    const p = JSON.parse(kv.get(keyOf(userId)) ?? 'null') as Partial<PrivateData> | null
    if (!p) return EMPTY
    return {
      questions: Array.isArray(p.questions) ? p.questions : [],
      events: Array.isArray(p.events) ? p.events : [],
      tutor: Array.isArray(p.tutor) ? p.tutor : [],
      attempts: Array.isArray(p.attempts) ? p.attempts : [],
    }
  } catch {
    return EMPTY
  }
}

const usePrivateStore = create<{ userId: string | null; data: PrivateData }>(() => ({ userId: null, data: EMPTY }))

// Dữ liệu riêng của người đang đăng nhập (nạp lại khi đổi tài khoản)
export function usePrivateData(): PrivateData {
  const userId = useApp((s) => s.userId)
  const st = usePrivateStore()
  useEffect(() => {
    if (userId && usePrivateStore.getState().userId !== userId) usePrivateStore.setState({ userId, data: load(userId) })
  }, [userId])
  if (!userId) return EMPTY
  return st.userId === userId ? st.data : EMPTY
}

// Đọc ngay (ngoài React)
export function privateData(): PrivateData {
  const userId = useApp.getState().userId
  if (!userId) return EMPTY
  const st = usePrivateStore.getState()
  return st.userId === userId ? st.data : load(userId)
}

function save(userId: string, data: PrivateData) {
  usePrivateStore.setState({ userId, data })
  try {
    kv.set(keyOf(userId), JSON.stringify(data))
  } catch {
    // Bộ nhớ trình duyệt đầy: dữ liệu vẫn dùng được tới khi đóng app
  }
}

// Ghi kết quả một thao tác: dòng đồng bộ qua commit, phần riêng vào kho trên máy
export function applyWrites(w: Writes) {
  const { userId, commit } = useApp.getState()
  if (w.rows.length) commit(w.rows)
  if (!userId || (!w.localQuestions.length && !w.localEvents.length && !w.localTutor.length)) return
  const cur = privateData()
  save(userId, {
    ...cur,
    questions: [...cur.questions, ...w.localQuestions],
    events: [...cur.events, ...w.localEvents],
    tutor: [...cur.tutor, ...w.localTutor],
  })
}

// Bản đầy đủ của bài thi có câu nhập riêng (bản đồng bộ đã che nội dung các câu đó)
export function savePrivateAttempt(a: AttemptRecord) {
  const userId = useApp.getState().userId
  if (!userId) return
  const cur = privateData()
  save(userId, { ...cur, attempts: [...cur.attempts.filter((x) => x.id !== a.id), a].slice(-100) })
}

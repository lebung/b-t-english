// Kế hoạch ôn ISTQB trên máy tính: ngày thi và mục tiêu câu mỗi ngày, nhớ trên máy (một người dùng).
// Giữ nguyên hai khóa cũ của dải "Hôm nay" (lq.istqb.examDate dạng YYYY-MM-DD, lq.istqb.dailyGoal là số).
// Mọi màn đang mở cập nhật cùng lúc qua sự kiện cửa sổ (dải Hôm nay, khối Việc tiếp theo).
import { useEffect, useState } from 'react'

export const EXAM_DATE_KEY = 'lq.istqb.examDate'
export const DAILY_GOAL_KEY = 'lq.istqb.dailyGoal'
export const DAILY_GOALS = [5, 10, 20, 40] as const
export const DEFAULT_DAILY_GOAL = 10
const EVENT = 'lq-istqb-plan'

export interface IstqbPlan {
  /** Ngày thi YYYY-MM-DD, '' khi chưa đặt */
  examDate: string
  dailyGoal: number
}

// Đọc giá trị đã lưu: ngày sai dạng coi như chưa đặt; mục tiêu ngoài danh sách thì về mặc định 10
export function readPlan(date: string | null, goal: string | null): IstqbPlan {
  const n = Number(goal)
  return {
    examDate: date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : '',
    dailyGoal: (DAILY_GOALS as readonly number[]).includes(n) ? n : DEFAULT_DAILY_GOAL,
  }
}

const read = (k: string): string | null => {
  try {
    return localStorage.getItem(k)
  } catch {
    return null
  }
}
const write = (k: string, v: string | null) => {
  try {
    if (v) localStorage.setItem(k, v)
    else localStorage.removeItem(k)
  } catch {
    // Không lưu được thì chỉ dùng trong phiên này
  }
}

export function getPlan(): IstqbPlan {
  return readPlan(read(EXAM_DATE_KEY), read(DAILY_GOAL_KEY))
}

// Lưu một phần kế hoạch; ngày rỗng thì xóa khóa
export function setPlan(patch: Partial<IstqbPlan>) {
  if (patch.examDate !== undefined) write(EXAM_DATE_KEY, patch.examDate || null)
  if (patch.dailyGoal !== undefined) write(DAILY_GOAL_KEY, String(patch.dailyGoal))
  window.dispatchEvent(new CustomEvent(EVENT, { detail: { ...getPlan(), ...patch } }))
}

export function useIstqbPlan(): [IstqbPlan, (patch: Partial<IstqbPlan>) => void] {
  const [plan, setState] = useState(getPlan)
  useEffect(() => {
    const on = (e: Event) => setState((e as CustomEvent<IstqbPlan>).detail)
    window.addEventListener(EVENT, on)
    return () => window.removeEventListener(EVENT, on)
  }, [])
  return [plan, setPlan]
}

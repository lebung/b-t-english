// Small renderer helpers of the IELTS module: countdown timer, full-mock run ids and skill labels.
import { Headphones, BookOpen, PenLine, Mic, type LucideIcon } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { IeltsFormat, IeltsSkill } from '../contract'

export const SKILLS: IeltsSkill[] = ['listening', 'reading', 'writing', 'speaking']

export const SKILL_META: Record<IeltsSkill, { icon: LucideIcon; en: string; vi: string; minutes: number }> = {
  listening: { icon: Headphones, en: 'Listening', vi: 'Nghe', minutes: 30 },
  reading: { icon: BookOpen, en: 'Reading', vi: 'Đọc', minutes: 60 },
  writing: { icon: PenLine, en: 'Writing', vi: 'Viết', minutes: 60 },
  speaking: { icon: Mic, en: 'Speaking', vi: 'Nói', minutes: 14 },
}

export function formatClock(sec: number): string {
  const s = Math.max(0, Math.round(sec))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const pad = (v: number) => String(v).padStart(2, '0')
  return h ? `${h}:${pad(m)}:${pad(s % 60)}` : `${m}:${pad(s % 60)}`
}

/** Seconds elapsed since mount and seconds left of `minutes`; calls `onTimeUp` once when it reaches zero. */
export function useExamClock(minutes: number, onTimeUp?: () => void) {
  const start = useRef(Date.now())
  const [now, setNow] = useState(Date.now())
  const fired = useRef(false)
  const cb = useRef(onTimeUp)
  cb.current = onTimeUp
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(t)
  }, [])
  const elapsed = Math.floor((now - start.current) / 1000)
  const left = minutes * 60 - elapsed
  useEffect(() => {
    if (left <= 0 && !fired.current) {
      fired.current = true
      cb.current?.()
    }
  }, [left])
  return { elapsed, left }
}

// ---------- full mock runs ----------
// A run id looks like "ma3-k2x9q1zt" (academic mock 3) – the main side groups the four section results by it.

const runKey = (format: IeltsFormat, n: number) => `ielts.mock.${format}.${n}`

export function newRunId(format: IeltsFormat, n: number): string {
  const rand = Math.random().toString(36).slice(2, 10).padEnd(8, '0')
  const id = `m${format === 'general' ? 'g' : 'a'}${n}-${rand}`
  try {
    localStorage.setItem(runKey(format, n), id)
  } catch {
    // storage unavailable – the id still works for this visit
  }
  return id
}

export function currentRunId(format: IeltsFormat, n: number): string | null {
  try {
    const v = localStorage.getItem(runKey(format, n))
    return v && /^m[ag]\d+-[a-z0-9]{4,}$/.test(v) ? v : null
  } catch {
    return null
  }
}

export function parseRunId(id: string | null | undefined): { format: IeltsFormat; n: number } | null {
  const m = id ? /^m(a|g)(\d+)-/.exec(id) : null
  return m ? { format: m[1] === 'g' ? 'general' : 'academic', n: Number(m[2]) } : null
}

export const bandTone = (band: number | null, target: number | null): 'success' | 'warning' | 'danger' | 'neutral' =>
  band === null ? 'neutral' : band >= (target ?? 6.5) ? 'success' : band >= (target ?? 6.5) - 1 ? 'warning' : 'danger'

export const fmtBand = (b: number | null | undefined) => (b === null || b === undefined ? '–' : b.toFixed(1))

// Đọc theo: đọc to từng đoạn và tô đoạn đang đọc; tạm dừng giữ vị trí
import { useCallback, useEffect, useRef, useState } from 'react'
import { onSpeakingChange, speakSequence } from '@/lib/audio'
import { scrollBehavior } from '@/lib/motion'

export const READ_ALONG_RATES = [0.75, 0.9, 1, 1.15] as const
const RATE_KEY = 'lq.reading.readAlongRate'

// Tốc độ đọc đã lưu
function loadRate(): number {
  try {
    const r = Number(localStorage.getItem(RATE_KEY))
    return (READ_ALONG_RATES as readonly number[]).includes(r) ? r : 0.9
  } catch {
    return 0.9
  }
}

// Đọc to cả chương từng đoạn; tạm dừng giữ vị trí
export function useReadAlong(paragraphs: string[]) {
  const [playing, setPlaying] = useState(false)
  const [current, setCurrent] = useState<number | null>(null)
  const [rate, setRateState] = useState(loadRate)
  const cancel = useRef<(() => void) | null>(null)
  const active = useRef(false)

  useEffect(
    () =>
      onSpeakingChange((speaking) => {
        if (!speaking && active.current) {
          active.current = false
          setPlaying(false)
        }
      }),
    [],
  )
  useEffect(() => () => cancel.current?.(), [])

  const play = useCallback(
    (from: number, atRate = rate) => {
      const start = Math.min(Math.max(0, from), paragraphs.length - 1)
      if (start < 0) return
      active.current = false
      setPlaying(true)
      setCurrent(start)
      cancel.current = speakSequence(
        paragraphs.slice(start).map((text) => ({ text, pauseAfterMs: 350 })),
        {
          rate: atRate,
          onLine: (i) => {
            setCurrent(start + i)
            document.getElementById(`para-${start + i}`)?.scrollIntoView({ behavior: scrollBehavior(), block: 'center' })
          },
          onEnd: () => {
            active.current = false
            setPlaying(false)
            setCurrent(null)
          },
        },
      )
      active.current = true
    },
    [paragraphs, rate],
  )

  const pause = useCallback(() => {
    active.current = false
    cancel.current?.()
    cancel.current = null
    setPlaying(false)
  }, [])

  const setRate = useCallback(
    (r: number) => {
      setRateState(r)
      try {
        localStorage.setItem(RATE_KEY, String(r))
      } catch {
        // bỏ qua
      }
      if (active.current && current !== null) play(current, r)
    },
    [current, play],
  )

  return { playing, current, rate, setRate, play, pause }
}

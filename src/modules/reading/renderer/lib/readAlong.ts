// Read-along: the chapter is spoken paragraph after paragraph while the reader follows the highlighted paragraph.
// Pausing keeps the position, so "continue" goes on from the paragraph being read. Any other speech (a word
// lookup, a single paragraph) stops the read-along, which can then be resumed.
import { useCallback, useEffect, useRef, useState } from 'react'
import { onSpeakingChange, speakSequence } from '@/lib/audio'

export const READ_ALONG_RATES = [0.75, 0.9, 1, 1.15] as const
const RATE_KEY = 'lq.reading.readAlongRate'

function loadRate(): number {
  try {
    const r = Number(localStorage.getItem(RATE_KEY))
    return (READ_ALONG_RATES as readonly number[]).includes(r) ? r : 0.9
  } catch {
    return 0.9
  }
}

export function useReadAlong(paragraphs: string[]) {
  const [playing, setPlaying] = useState(false)
  const [current, setCurrent] = useState<number | null>(null)
  const [rate, setRateState] = useState(loadRate)
  const cancel = useRef<(() => void) | null>(null)
  const active = useRef(false)

  // another speech (or the end) stopped ours: keep the position, show "continue"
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
      // speakSequence first stops whatever is playing (which reports "not speaking"), so ours is marked active after
      active.current = false
      setPlaying(true)
      setCurrent(start)
      cancel.current = speakSequence(
        paragraphs.slice(start).map((text) => ({ text, pauseAfterMs: 350 })),
        {
          rate: atRate,
          onLine: (i) => {
            setCurrent(start + i)
            document.getElementById(`para-${start + i}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' })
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
        // per-viewer convenience only
      }
      if (active.current && current !== null) play(current, r)
    },
    [current, play],
  )

  return { playing, current, rate, setRate, play, pause }
}

// Trình phát track trên TTS dùng chung; mỗi hành động mới huỷ hành động trước
import { useCallback, useEffect, useRef, useState } from 'react'
import type { ListeningTrack } from '@shared/content'
import { speak, speakSequence, stopSpeaking } from '@/lib/audio'

export const SPEED_MIN = 0.6
export const SPEED_MAX = 1.25

// Giao diện trình phát track
export interface TrackPlayer {
  speed: number
  setSpeed: (v: number) => void
  loop: boolean
  setLoop: (v: boolean) => void
  // Dòng đang đọc (hoặc vừa đọc), null khi chờ ở đầu
  current: number | null
  playing: boolean
  playLine: (index: number) => Promise<void>
  playAll: (from?: number) => void
  stop: () => void
  // Số lần bắt đầu phát, dùng làm số lần nghe gần đúng
  plays: number
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

// Hook trình phát track
export function useTrackPlayer(track: ListeningTrack | undefined): TrackPlayer {
  const [speed, setSpeedState] = useState(1)
  const [loop, setLoopState] = useState(false)
  const [current, setCurrent] = useState<number | null>(null)
  const [playing, setPlaying] = useState(false)
  const [plays, setPlays] = useState(0)
  const token = useRef(0)
  const cancelSeq = useRef<(() => void) | null>(null)
  const speedRef = useRef(speed)
  const loopRef = useRef(loop)
  speedRef.current = speed
  loopRef.current = loop

  const genderOf = useCallback((speakerId: string) => track?.speakers.find((s) => s.id === speakerId)?.gender, [track])

  const stop = useCallback(() => {
    token.current++
    cancelSeq.current?.()
    cancelSeq.current = null
    stopSpeaking()
    setPlaying(false)
  }, [])

  const playLine = useCallback(
    async (index: number) => {
      if (!track) return
      const line = track.lines[index]
      if (!line) return
      cancelSeq.current?.()
      cancelSeq.current = null
      const my = ++token.current
      setCurrent(index)
      setPlaying(true)
      setPlays((n) => n + 1)
      do {
        await speak(line.text, { accent: track.accent, rate: speedRef.current, gender: genderOf(line.speaker) })
        if (token.current !== my) return
        if (loopRef.current) await sleep(700)
      } while (loopRef.current && token.current === my)
      if (token.current === my) setPlaying(false)
    },
    [track, genderOf],
  )

  const playAll = useCallback(
    (from = 0) => {
      if (!track) return
      stop()
      const my = ++token.current
      const lines = track.lines.slice(from).map((l) => ({ text: l.text, gender: genderOf(l.speaker) }))
      setPlaying(true)
      setPlays((n) => n + 1)
      cancelSeq.current = speakSequence(lines, {
        accent: track.accent,
        rate: speedRef.current,
        onLine: (i) => token.current === my && setCurrent(from + i),
        onEnd: () => {
          if (token.current === my) {
            setPlaying(false)
            cancelSeq.current = null
          }
        },
      })
    },
    [track, genderOf, stop],
  )

  useEffect(() => stop, [stop])

  const setSpeed = useCallback(
    (v: number) => setSpeedState(Math.min(SPEED_MAX, Math.max(SPEED_MIN, Math.round(v * 100) / 100))),
    [],
  )
  const setLoop = useCallback((v: boolean) => setLoopState(v), [])

  return { speed, setSpeed, loop, setLoop, current, playing, playLine, playAll, stop, plays }
}

// Đồng hồ bấm giờ cho một stage (giây từ lúc mount hoặc reset)
export function useStopwatch() {
  const started = useRef(Date.now())
  return {
    // Giới hạn theo contract (2 giờ) để stage mở cả buổi vẫn lưu được
    seconds: () => Math.min(7200, Math.round((Date.now() - started.current) / 1000)),
    reset: () => {
      started.current = Date.now()
    },
  }
}

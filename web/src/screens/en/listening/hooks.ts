// Trình phát bài nghe bằng giọng máy (đọc từng câu, cả bài, lặp câu, tốc độ), đồng hồ chặng, bài AI trên máy
import { useCallback, useEffect, useRef, useState } from 'react'
import type { ListeningTrack } from '@shared/content'
import { loadAiTracks, type StoredTrack } from '../../../lib/en-media/listening'
import { speak, speakLines, stopSpeaking } from '../../../lib/media'
import { kv, useApp } from '../../../store'

export const SPEED_MIN = 0.6
export const SPEED_MAX = 1.25

export interface TrackPlayer {
  speed: number
  setSpeed: (v: number) => void
  loop: boolean
  setLoop: (v: boolean) => void
  /** Câu đang đọc (hoặc vừa đọc), null khi chưa phát. */
  current: number | null
  playing: boolean
  playLine: (index: number) => Promise<void>
  playAll: (from?: number) => void
  stop: () => void
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

// Mỗi lần phát mới huỷ lần trước (token)
export function useTrackPlayer(track: ListeningTrack): TrackPlayer {
  const [speed, setSpeedState] = useState(1)
  const [loop, setLoopState] = useState(false)
  const [current, setCurrent] = useState<number | null>(null)
  const [playing, setPlaying] = useState(false)
  const token = useRef(0)
  const cancelSeq = useRef<(() => void) | null>(null)
  const speedRef = useRef(speed)
  const loopRef = useRef(loop)
  speedRef.current = speed
  loopRef.current = loop

  const stop = useCallback(() => {
    token.current++
    cancelSeq.current?.()
    cancelSeq.current = null
    stopSpeaking()
    setPlaying(false)
  }, [])

  const playLine = useCallback(
    async (index: number) => {
      const line = track.lines[index]
      if (!line) return
      cancelSeq.current?.()
      cancelSeq.current = null
      const my = ++token.current
      setCurrent(index)
      setPlaying(true)
      do {
        await new Promise<void>((resolve) => {
          speak(line.text, { lang: track.accent, rate: speedRef.current, onEnd: resolve })
        })
        if (token.current !== my) return
        if (loopRef.current) await sleep(700)
      } while (loopRef.current && token.current === my)
      if (token.current === my) setPlaying(false)
    },
    [track],
  )

  const playAll = useCallback(
    (from = 0) => {
      stop()
      const my = ++token.current
      setPlaying(true)
      cancelSeq.current = speakLines(
        track.lines.slice(from).map((l) => l.text),
        {
          lang: track.accent,
          rate: speedRef.current,
          onLine: (i) => token.current === my && setCurrent(from + i),
          onEnd: () => {
            if (token.current === my) {
              setPlaying(false)
              cancelSeq.current = null
            }
          },
        },
      )
    },
    [track, stop],
  )

  useEffect(() => stop, [stop])

  const setSpeed = useCallback(
    (v: number) => setSpeedState(Math.min(SPEED_MAX, Math.max(SPEED_MIN, Math.round(v * 100) / 100))),
    [],
  )
  return { speed, setSpeed, loop, setLoop: setLoopState, current, playing, playLine, playAll, stop }
}

// Đồng hồ một chặng (giây từ lúc mở hoặc đặt lại)
export function useStopwatch() {
  const started = useRef(Date.now())
  return {
    seconds: () => Math.min(7200, Math.round((Date.now() - started.current) / 1000)),
    reset: () => {
      started.current = Date.now()
    },
  }
}

// Bài nghe AI lưu trên máy của tài khoản đang đăng nhập
export function useAiTracks(): [StoredTrack[], (next: StoredTrack[]) => void] {
  const userId = useApp((s) => s.userId)
  const [tracks, setTracks] = useState<StoredTrack[]>(() => (userId ? loadAiTracks(kv, userId) : []))
  useEffect(() => {
    setTracks(userId ? loadAiTracks(kv, userId) : [])
  }, [userId])
  return [tracks, setTracks]
}

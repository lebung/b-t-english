// Âm thanh trên điện thoại: đọc to bằng giọng máy (speechSynthesis) và ghi âm (MediaRecorder)
// iOS ghi được audio/mp4, Chrome/Android ghi audio/webm: chọn định dạng máy hỗ trợ
import { useCallback, useEffect, useRef, useState } from 'react'

// Có giọng đọc của trình duyệt không
export const canSpeak = () => typeof window !== 'undefined' && 'speechSynthesis' in window

// Chọn giọng tiếng Anh tốt nhất có sẵn (ưu tiên en-US)
function englishVoice(lang: string): SpeechSynthesisVoice | undefined {
  const voices = window.speechSynthesis.getVoices()
  return (
    voices.find((v) => v.lang === lang && /enhanced|premium|natural/i.test(v.name)) ??
    voices.find((v) => v.lang === lang) ??
    voices.find((v) => v.lang.startsWith(lang.slice(0, 2)))
  )
}

export interface SpeakOptions {
  rate?: number
  lang?: string
  onEnd?: () => void
}

// Đọc to một đoạn; trả hàm dừng
export function speak(text: string, opts: SpeakOptions = {}): () => void {
  if (!canSpeak() || !text.trim()) {
    opts.onEnd?.()
    return () => undefined
  }
  const synth = window.speechSynthesis
  synth.cancel()
  const u = new SpeechSynthesisUtterance(text)
  u.lang = opts.lang ?? 'en-US'
  u.rate = opts.rate ?? 0.95
  const voice = englishVoice(u.lang)
  if (voice) u.voice = voice
  let done = false
  const finish = () => {
    if (done) return
    done = true
    opts.onEnd?.()
  }
  u.onend = finish
  u.onerror = finish
  synth.speak(u)
  return () => {
    synth.cancel()
    finish()
  }
}

// Dừng mọi giọng đọc đang phát
export function stopSpeaking() {
  if (canSpeak()) window.speechSynthesis.cancel()
}

// Đọc lần lượt nhiều câu (ví dụ bài nghe); onLine báo câu đang đọc, trả hàm dừng
export function speakLines(
  lines: string[],
  opts: SpeakOptions & { onLine?: (index: number) => void; gapMs?: number } = {},
): () => void {
  let stopped = false
  let stopCurrent: () => void = () => undefined
  let timer: number | undefined
  const play = (i: number) => {
    if (stopped) return
    if (i >= lines.length) {
      opts.onEnd?.()
      return
    }
    opts.onLine?.(i)
    stopCurrent = speak(lines[i]!, {
      rate: opts.rate,
      lang: opts.lang,
      onEnd: () => {
        if (!stopped) timer = window.setTimeout(() => play(i + 1), opts.gapMs ?? 250)
      },
    })
  }
  play(0)
  return () => {
    stopped = true
    window.clearTimeout(timer)
    stopCurrent()
  }
}

// Hook dừng giọng đọc khi rời màn hình
export function useStopSpeechOnLeave() {
  useEffect(() => () => stopSpeaking(), [])
}

// Định dạng ghi âm máy hỗ trợ
export function recordingMime(): string {
  if (typeof MediaRecorder === 'undefined') return ''
  for (const m of ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm', 'audio/ogg'])
    if (MediaRecorder.isTypeSupported?.(m)) return m
  return ''
}

// Có ghi âm được không (cần micro và MediaRecorder)
export const canRecord = () =>
  typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== 'undefined'

export interface Recording {
  blob: Blob
  durationMs: number
  url: string
}

export type RecorderState = 'idle' | 'recording' | 'denied' | 'unsupported'

// Hook ghi âm: start() xin micro rồi ghi, stop() trả bản ghi; tự tắt micro khi rời màn hình
export function useRecorder(maxMs = 120_000) {
  const [state, setState] = useState<RecorderState>(canRecord() ? 'idle' : 'unsupported')
  const [elapsed, setElapsed] = useState(0)
  const rec = useRef<MediaRecorder | null>(null)
  const stream = useRef<MediaStream | null>(null)
  const chunks = useRef<Blob[]>([])
  const started = useRef(0)
  const tick = useRef<number | undefined>(undefined)
  const resolver = useRef<((r: Recording | null) => void) | null>(null)

  const cleanup = useCallback(() => {
    window.clearInterval(tick.current)
    stream.current?.getTracks().forEach((t) => t.stop())
    stream.current = null
    rec.current = null
  }, [])

  useEffect(
    () => () => {
      if (rec.current && rec.current.state !== 'inactive') rec.current.stop()
      cleanup()
    },
    [cleanup],
  )

  const stop = useCallback(
    (): Promise<Recording | null> =>
      new Promise((resolve) => {
        const r = rec.current
        if (!r || r.state === 'inactive') {
          resolve(null)
          return
        }
        resolver.current = resolve
        r.stop()
      }),
    [],
  )

  const start = useCallback(async (): Promise<boolean> => {
    if (!canRecord()) {
      setState('unsupported')
      return false
    }
    try {
      stream.current = await navigator.mediaDevices.getUserMedia({ audio: true })
    } catch {
      setState('denied')
      return false
    }
    const mime = recordingMime()
    const r = new MediaRecorder(stream.current, mime ? { mimeType: mime } : undefined)
    chunks.current = []
    r.ondataavailable = (e) => {
      if (e.data.size > 0) chunks.current.push(e.data)
    }
    r.onstop = () => {
      const durationMs = Date.now() - started.current
      const blob = new Blob(chunks.current, { type: (r.mimeType || mime || 'audio/mp4').split(';')[0] })
      cleanup()
      setState('idle')
      setElapsed(0)
      const out = blob.size > 0 ? { blob, durationMs, url: URL.createObjectURL(blob) } : null
      resolver.current?.(out)
      resolver.current = null
    }
    rec.current = r
    started.current = Date.now()
    r.start()
    setState('recording')
    setElapsed(0)
    tick.current = window.setInterval(() => {
      const ms = Date.now() - started.current
      setElapsed(ms)
      if (ms >= maxMs && rec.current?.state === 'recording') rec.current.stop()
    }, 200)
    return true
  }, [cleanup, maxMs])

  return { state, elapsed, start, stop, recording: state === 'recording' }
}

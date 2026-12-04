// Đọc bài nghe IELTS bằng giọng máy như desktop (speakSequence): mỗi người nói một giọng theo giọng vùng
// (en-GB/en-US/en-AU) và giới tính, nghỉ đúng pauseMs giữa các câu
import { canSpeak, stopSpeaking } from '../media'

export interface SpokenLine {
  text: string
  accent?: string
  gender?: 'female' | 'male'
  pauseAfterMs?: number
}

// Tên giọng phổ biến trên iOS/Android/Chrome theo giới tính
const MALE = /\b(daniel|arthur|oliver|lee|aaron|alex|fred|tom|james|rishi|gordon|ryan|guy|male|man)\b/i
const FEMALE = /\b(samantha|karen|kate|serena|moira|tessa|nicky|catherine|martha|stephanie|susan|zira|female|woman)\b/i

// Chọn giọng theo vùng rồi theo giới tính
export function pickVoice(
  voices: Pick<SpeechSynthesisVoice, 'lang' | 'name'>[],
  lang: string,
  gender?: 'female' | 'male',
): number {
  const norm = (l: string) => l.replace('_', '-').toLowerCase()
  const want = norm(lang)
  const same = voices.map((v, i) => ({ v, i })).filter(({ v }) => norm(v.lang) === want)
  const pool = same.length ? same : voices.map((v, i) => ({ v, i })).filter(({ v }) => norm(v.lang).startsWith('en'))
  if (!pool.length) return -1
  const re = gender === 'male' ? MALE : gender === 'female' ? FEMALE : null
  const g = re ? pool.find(({ v }) => re.test(v.name)) : undefined
  const nice = pool.find(({ v }) => /enhanced|premium|natural/i.test(v.name))
  return (g ?? nice ?? pool[0]!).i
}

// Đọc lần lượt các câu; onLine báo câu đang đọc; trả hàm dừng
export function speakSequence(
  lines: SpokenLine[],
  opts: { onLine?: (i: number) => void; onEnd?: () => void; rate?: number } = {},
): () => void {
  let stopped = false
  let timer: number | undefined
  if (!canSpeak()) {
    opts.onEnd?.()
    return () => undefined
  }
  const synth = window.speechSynthesis
  synth.cancel()
  const play = (i: number) => {
    if (stopped) return
    const line = lines[i]
    if (!line) {
      opts.onEnd?.()
      return
    }
    opts.onLine?.(i)
    const u = new SpeechSynthesisUtterance(line.text)
    u.lang = line.accent ?? 'en-GB'
    u.rate = opts.rate ?? 0.95
    const voices = synth.getVoices()
    const vi = pickVoice(voices, u.lang, line.gender)
    if (vi >= 0) u.voice = voices[vi]!
    let done = false
    const next = () => {
      if (done || stopped) return
      done = true
      timer = window.setTimeout(() => play(i + 1), Math.max(150, Math.min(5000, line.pauseAfterMs ?? 400)))
    }
    u.onend = next
    u.onerror = next
    synth.speak(u)
  }
  play(0)
  return () => {
    stopped = true
    window.clearTimeout(timer)
    stopSpeaking()
  }
}

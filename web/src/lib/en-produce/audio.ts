// Phân tích bản ghi như desktop (src/renderer/src/lib/audio.ts): giải mã blob bằng Web Audio,
// đổi về 16 kHz mono rồi đo quãng nghỉ bằng VAD năng lượng; kèm chuyển giọng nói thành chữ an toàn
import { aiErrorText, transcribe, type Invoker } from '../ai'
import type { Recording } from '../media'

export interface RecordingAnalysis {
  durationSec: number
  speakingSec: number
  pauseCount: number
  longestPauseSec: number
}

const round1 = (v: number) => Math.round(v * 10) / 10

// VAD theo năng lượng trên khung 30 ms; nghỉ là im lặng từ 0.4 s trong lời nói
export function analysePauses(samples: Float32Array, sampleRate: number): RecordingAnalysis {
  const frame = Math.max(1, Math.round(sampleRate * 0.03))
  const energies: number[] = []
  for (let i = 0; i < samples.length; i += frame) {
    let sum = 0
    const end = Math.min(samples.length, i + frame)
    for (let j = i; j < end; j++) sum += (samples[j] as number) ** 2
    energies.push(Math.sqrt(sum / Math.max(1, end - i)))
  }
  const sorted = [...energies].sort((a, b) => a - b)
  const noise = sorted[Math.floor(sorted.length * 0.1)] ?? 0
  const peak = sorted[Math.floor(sorted.length * 0.95)] ?? 0
  const threshold = Math.max(0.01, noise + (peak - noise) * 0.18)
  const voiced = energies.map((e) => e > threshold)
  const first = voiced.indexOf(true)
  const last = voiced.lastIndexOf(true)
  const frameSec = frame / sampleRate
  let speaking = 0
  let pauses = 0
  let longest = 0
  let run = 0
  if (first >= 0) {
    for (let i = first; i <= last; i++) {
      if (voiced[i]) {
        speaking++
        if (run * frameSec >= 0.4) {
          pauses++
          longest = Math.max(longest, run * frameSec)
        }
        run = 0
      } else run++
    }
  }
  return {
    durationSec: round1(samples.length / sampleRate),
    speakingSec: round1(speaking * frameSec),
    pauseCount: pauses,
    longestPauseSec: round1(longest),
  }
}

// Khi không giải mã được (trình duyệt cũ): chỉ biết độ dài, chưa đo được thời gian có tiếng
export const fallbackAnalysis = (durationMs: number): RecordingAnalysis => ({
  durationSec: round1(durationMs / 1000),
  speakingSec: 0,
  pauseCount: 0,
  longestPauseSec: 0,
})

type AudioCtor = typeof AudioContext

// Giải mã bản ghi và đo quãng nghỉ; lỗi thì trả bản thô theo thời lượng
export async function analyseRecording(rec: Pick<Recording, 'blob' | 'durationMs'>): Promise<RecordingAnalysis> {
  const w = window as unknown as { AudioContext?: AudioCtor; webkitAudioContext?: AudioCtor }
  const Ctx = w.AudioContext ?? w.webkitAudioContext
  if (!Ctx || typeof OfflineAudioContext === 'undefined') return fallbackAnalysis(rec.durationMs)
  const ctx = new Ctx()
  try {
    const decoded = await ctx.decodeAudioData(await rec.blob.arrayBuffer())
    const rate = 16000
    const offline = new OfflineAudioContext(1, Math.max(1, Math.ceil(decoded.duration * rate)), rate)
    const src = offline.createBufferSource()
    src.buffer = decoded
    src.connect(offline.destination)
    src.start()
    const rendered = await offline.startRendering()
    return analysePauses(rendered.getChannelData(0), rate)
  } catch {
    return fallbackAnalysis(rec.durationMs)
  } finally {
    void ctx.close().catch(() => undefined)
  }
}

// Cộng nhiều bản ghi, chặn theo giới hạn như desktop để phiên dài vẫn lưu được
export function sumAnalyses(list: RecordingAnalysis[]): RecordingAnalysis {
  const r1 = (v: number) => Math.min(3600, round1(v))
  return {
    durationSec: r1(list.reduce((s, a) => s + a.durationSec, 0)),
    speakingSec: r1(list.reduce((s, a) => s + a.speakingSec, 0)),
    pauseCount: Math.min(
      5000,
      list.reduce((s, a) => s + a.pauseCount, 0),
    ),
    longestPauseSec: r1(list.reduce((m, a) => Math.max(m, a.longestPauseSec), 0)),
  }
}

// Chuyển giọng nói thành chữ; không ném lỗi mà trả lời nhắn để hiển thị
export async function transcribeSafe(
  client: Invoker,
  blob: Blob,
  expected?: string,
): Promise<{ text: string | null; error: string | null }> {
  try {
    const text = await transcribe(client, blob, { expected })
    return { text: text || null, error: null }
  } catch (e) {
    return { text: null, error: aiErrorText(e) }
  }
}

// Ghi xong: đo quãng nghỉ và chuyển thành chữ song song
export async function processRecording(
  client: Invoker,
  rec: Recording,
  expected?: string,
): Promise<{ analysis: RecordingAnalysis; text: string | null; error: string | null }> {
  const [analysis, t] = await Promise.all([analyseRecording(rec), transcribeSafe(client, rec.blob, expected)])
  return { analysis, ...t }
}

// Định dạng giây thành m:ss
export function formatClock(sec: number): string {
  const s = Math.max(0, Math.round(sec))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

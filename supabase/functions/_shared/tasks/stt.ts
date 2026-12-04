// Chuyển giọng nói thành chữ cho điện thoại (WKWebView không có nhận dạng giọng nói ổn định)
import { generateJson, InvalidOutput, isObj, str } from '../gemini.ts'
import { BadInput, inObj, inStr, task, type AiTask } from './types.ts'

/** Âm thanh tối đa ~6 MB sau giải mã (khoảng 3 phút giọng nói). */
export const MAX_AUDIO_BYTES = 6 * 1024 * 1024
const AUDIO_TYPES = ['audio/mp4', 'audio/m4a', 'audio/aac', 'audio/webm', 'audio/ogg', 'audio/mpeg', 'audio/wav']

// Giải base64 thành byte, không cần Buffer
export function fromBase64(b64: string): Uint8Array {
  const bin = atob(b64)
  const out = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
  return out
}

export interface SttInput {
  audio: Uint8Array
  mimeType: string
  /** Câu người học định nói (nếu có) để nhận ra từ đúng chính tả hơn; không được "sửa" theo nó. */
  expected: string
  lang: 'en' | 'vi'
}

// Kiểm tra và giải mã âm thanh gửi lên
export function parseSttInput(raw: unknown): SttInput {
  const b = inObj(raw)
  const data = inStr(b.audio, 'âm thanh', Math.ceil((MAX_AUDIO_BYTES * 4) / 3) + 8)
  const mimeType = String(b.mimeType ?? '')
    .split(';')[0]!
    .trim()
    .toLowerCase()
  if (!AUDIO_TYPES.includes(mimeType)) throw new BadInput('Định dạng âm thanh không hỗ trợ.')
  let audio: Uint8Array
  try {
    audio = fromBase64(data)
  } catch {
    throw new BadInput('Âm thanh không hợp lệ.')
  }
  if (audio.length < 200) throw new BadInput('Bản ghi quá ngắn.')
  return {
    audio,
    mimeType: mimeType === 'audio/m4a' ? 'audio/mp4' : mimeType,
    expected: inStr(b.expected, 'câu mẫu', 2000, true),
    lang: b.lang === 'vi' ? 'vi' : 'en',
  }
}

export const sttTask: AiTask = task<SttInput, { text: string }>({
  parse: parseSttInput,
  run: ({ ai }, input) =>
    generateJson(
      ai,
      {
        system: [
          `You transcribe a language learner's speech (${input.lang === 'vi' ? 'Vietnamese' : 'English'}) verbatim.`,
          'Write exactly what was said, keeping grammar mistakes, repetitions and false starts. Do not correct or translate.',
          input.expected
            ? 'The learner was trying to say the reference sentence below. Use it only to spell words you clearly hear; never add words they did not say.'
            : '',
          'If nothing intelligible is said, return an empty string.',
          'Reply with JSON: {"text": string}.',
        ]
          .filter(Boolean)
          .join('\n'),
        messages: [
          {
            role: 'user',
            content: input.expected
              ? `Reference sentence: ${input.expected}\nTranscribe the audio.`
              : 'Transcribe the audio.',
          },
        ],
        audio: { data: input.audio, mimeType: input.mimeType },
        temperature: 0,
        maxOutputTokens: 2048,
      },
      (raw) => {
        if (!isObj(raw)) throw new InvalidOutput('Expected an object {"text": string}.')
        return { text: str(raw.text, 6000) }
      },
    ),
})

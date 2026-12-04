// Gia sư máy chủ: JSON bị cắt thì hỏi lại ngắn hơn; đối tượng bọc trong mảng vẫn nhận
import { describe, expect, it } from 'vitest'
import { AiError, generateJson, parseJsonText, type AiModel } from '../../supabase/functions/_shared/gemini'

describe('server generateJson recovery', () => {
  it('unwraps a one-object array', () => {
    expect(parseJsonText('[{"reply":"hi"}]')).toEqual({ reply: 'hi' })
    expect(parseJsonText('[1,2]')).toEqual([1, 2])
  })

  it('retries once with a shorter-answer hint after MAX_TOKENS', async () => {
    const systems: string[] = []
    const ai: AiModel = {
      async generate(input) {
        systems.push(input.system)
        if (systems.length === 1) throw new AiError('bad_response', 'answer cut off (MAX_TOKENS)')
        return '{"reply":"ok"}'
      },
    }
    const out = await generateJson(ai, { system: 'S', messages: [{ role: 'user', content: 'x' }] }, (r) => r)
    expect(out).toEqual({ reply: 'ok' })
    expect(systems[1]).toMatch(/short/)
  })

  it('still fails cleanly when the retry is bad too', async () => {
    const ai: AiModel = {
      async generate() {
        throw new AiError('bad_response', 'answer cut off (MAX_TOKENS)')
      },
    }
    await expect(generateJson(ai, { system: 'S', messages: [] }, (r) => r)).rejects.toBeInstanceOf(AiError)
  })
})

// Edge Function ai (điện thoại): xác thực, loại việc, kiểm tra đầu vào, hạn mức, chuyển giọng nói
import { describe, expect, it } from 'vitest'
import { handleAi } from '../../supabase/functions/_shared/ai'
import { readEnv } from '../../supabase/functions/_shared/handlers'
import { AI_TASKS } from '../../supabase/functions/_shared/tasks/index'
import { parseSttInput } from '../../supabase/functions/_shared/tasks/stt'
import { BadInput, inObj, inStr, task } from '../../supabase/functions/_shared/tasks/types'
import { FakeAi, FakePostgrest, SERVICE_KEY, SUPABASE_URL, TZ, USER } from '../helpers/fakeEdge'

const env = readEnv(
  (k) => ({ SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY: SERVICE_KEY, SUPABASE_ANON_KEY: 'anon', AI_DAILY_LIMIT: '2' })[k],
)

const echo = task<{ text: string }, { upper: string }>({
  parse: (raw) => ({ text: inStr(inObj(raw).text, 'chữ', 50) }),
  run: async ({ ai }, input) => {
    const out = await ai.generate({ system: 's', messages: [{ role: 'user', content: input.text }] })
    return { upper: `${input.text.toUpperCase()}:${out}` }
  },
})

function setup() {
  const sb = new FakePostgrest()
  sb.users.set('user-jwt', { id: USER, email: 'lan@example.com' })
  sb.seed('profiles', [{ user_id: USER, timezone: TZ }])
  const ai = new FakeAi()
  const call = (body: unknown, headers: Record<string, string> = { authorization: 'Bearer user-jwt' }) =>
    handleAi(new Request('https://x/functions/v1/ai', { method: 'POST', headers, body: JSON.stringify(body) }), env, {
      fetchImpl: sb.fetch,
      services: { ai },
      tasks: { echo },
      now: () => new Date('2026-12-04T03:00:00.000Z'),
    })
  return { ai, call }
}

describe('ai function', () => {
  it('needs a signed-in user and a known kind', async () => {
    const { call } = setup()
    expect((await call({ kind: 'echo', input: { text: 'hi' } }, {})).status).toBe(401)
    const unknown = await call({ kind: 'constructor', input: {} })
    expect(unknown.status).toBe(404)
    expect(((await unknown.json()) as { error: string }).error).toBe('unknown_kind')
  })

  it('rejects bad input without spending quota, runs the task, then enforces the daily limit', async () => {
    const { ai, call } = setup()
    const bad = await call({ kind: 'echo', input: { text: '' } })
    expect(bad.status).toBe(400)
    ai.push('a', 'b')
    const ok = await call({ kind: 'echo', input: { text: 'hi' } })
    expect(ok.status).toBe(200)
    expect(await ok.json()).toEqual({ result: { upper: 'HI:a' }, usage: { used: 1, limit: 2 } })
    expect((await call({ kind: 'echo', input: { text: 'x' } })).status).toBe(200)
    const over = await call({ kind: 'echo', input: { text: 'y' } })
    expect(over.status).toBe(429)
    expect(ai.inputs).toHaveLength(2)
  })

  it('registers speech-to-text and validates the audio', () => {
    expect(AI_TASKS.stt).toBeDefined()
    expect(() => parseSttInput({ audio: btoa('x'.repeat(500)), mimeType: 'video/mp4' })).toThrow(BadInput)
    expect(() => parseSttInput({ audio: btoa('x'), mimeType: 'audio/mp4' })).toThrow(BadInput)
    const p = parseSttInput({ audio: btoa('x'.repeat(500)), mimeType: 'audio/webm;codecs=opus', expected: 'Hello' })
    expect(p).toMatchObject({ mimeType: 'audio/webm', expected: 'Hello', lang: 'en' })
    expect(p.audio).toHaveLength(500)
  })

  it('transcribes with the audio attached', async () => {
    const ai = new FakeAi().push({ text: ' I goed home ' })
    const out = await AI_TASKS.stt!.run(
      { ai, now: new Date() },
      AI_TASKS.stt!.parse({ audio: btoa('x'.repeat(500)), mimeType: 'audio/mp4' }),
    )
    expect(out).toEqual({ text: 'I goed home' })
    expect(ai.inputs[0]!.audio?.mimeType).toBe('audio/mp4')
  })
})

// Edge Function account: chỉ người đã đăng nhập tự xoá được tài khoản của mình; xoá dữ liệu trước, tài khoản sau
import { describe, expect, it } from 'vitest'
import { handleAccount } from '../../supabase/functions/_shared/account'
import { readEnv } from '../../supabase/functions/_shared/handlers'

const env = readEnv(
  (k) => ({ SUPABASE_URL: 'https://x.supabase.co', SUPABASE_SERVICE_ROLE_KEY: 'svc', SUPABASE_ANON_KEY: 'anon' })[k],
)

function setup(opts: { rpcStatus?: number; deleteStatus?: number } = {}) {
  const calls: { url: string; method: string; auth: string | null }[] = []
  const fetchImpl = async (input: string | URL | Request, init: RequestInit = {}) => {
    const url = String(input)
    const auth = new Headers(init.headers).get('authorization')
    calls.push({ url, method: init.method ?? 'GET', auth })
    if (url.endsWith('/auth/v1/user'))
      return auth === 'Bearer user-jwt'
        ? new Response(JSON.stringify({ id: 'u-1', email: 'a@b.c' }))
        : new Response('{}', { status: 401 })
    if (url.includes('/rpc/delete_my_data'))
      return new Response(opts.rpcStatus ? 'x' : null, { status: opts.rpcStatus ?? 204 })
    if (url.includes('/auth/v1/admin/users/')) return new Response('{}', { status: opts.deleteStatus ?? 200 })
    return new Response('not found', { status: 404 })
  }
  const call = (body: unknown, jwt = 'user-jwt') =>
    handleAccount(
      new Request('https://x/functions/v1/account', {
        method: 'POST',
        headers: { authorization: `Bearer ${jwt}` },
        body: JSON.stringify(body),
      }),
      env,
      { fetchImpl },
    )
  return { calls, call }
}

describe('account function', () => {
  it('rejects anonymous callers and unknown actions without deleting anything', async () => {
    const s = setup()
    expect((await s.call({ action: 'delete' }, 'bad')).status).toBe(401)
    expect((await s.call({ action: 'wipe' })).status).toBe(400)
    expect(s.calls.some((c) => c.method === 'DELETE' || c.url.includes('delete_my_data'))).toBe(false)
  })

  it("deletes the user's data as the user, then the login with the service key", async () => {
    const s = setup()
    const res = await s.call({ action: 'delete' })
    expect(res.status).toBe(200)
    const rpc = s.calls.findIndex((c) => c.url.includes('/rpc/delete_my_data'))
    const del = s.calls.findIndex((c) => c.url.endsWith('/auth/v1/admin/users/u-1'))
    expect(rpc).toBeGreaterThan(-1)
    expect(del).toBeGreaterThan(rpc)
    expect(s.calls[rpc]!.auth).toBe('Bearer user-jwt')
    expect(s.calls[del]).toMatchObject({ method: 'DELETE', auth: 'Bearer svc' })
  })

  it('keeps the login when deleting the data failed', async () => {
    const s = setup({ rpcStatus: 500 })
    expect((await s.call({ action: 'delete' })).status).toBe(500)
    expect(s.calls.some((c) => c.url.includes('/admin/users/'))).toBe(false)
  })
})

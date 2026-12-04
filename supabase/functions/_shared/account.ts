// Function "account": người dùng tự xoá tài khoản (POST {action: 'delete'} kèm JWT)
// Xoá dữ liệu bằng rpc delete_my_data (theo danh tính người dùng), rồi xoá tài khoản đăng nhập bằng service role
import { CORS_HEADERS, type HandlerOptions, type ServerEnv } from './handlers.ts'
import { SupabaseRest } from './rest.ts'

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', ...CORS_HEADERS },
  })

export async function handleAccount(req: Request, env: ServerEnv, opts: HandlerOptions = {}): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS_HEADERS })
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405)
  if (!env.supabaseUrl || !env.serviceRoleKey || !env.anonKey) return json({ error: 'not_configured' }, 500)
  const f = opts.fetchImpl ?? fetch
  const jwt = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '')
  const user = await new SupabaseRest(env.supabaseUrl, env.serviceRoleKey, f).authUser(jwt, env.anonKey)
  if (!user) return json({ error: 'unauthorized', message: 'Bạn cần đăng nhập lại.' }, 401)
  const body = (await req.json().catch(() => null)) as { action?: unknown } | null
  if (body?.action !== 'delete') return json({ error: 'bad_request', message: 'Yêu cầu không hợp lệ.' }, 400)

  // 1. Dữ liệu: sync_rows, thiết bị, bot, Telegram, hạn mức AI, bản sao lưu…
  const data = await f(`${env.supabaseUrl}/rest/v1/rpc/delete_my_data`, {
    method: 'POST',
    headers: { apikey: env.anonKey, authorization: `Bearer ${jwt}`, 'content-type': 'application/json' },
    body: '{}',
  })
  if (!data.ok) {
    opts.log?.(`delete_my_data ${data.status}`)
    return json({ error: 'internal', message: 'Không xoá được dữ liệu, bạn thử lại sau nhé.' }, 500)
  }
  // 2. Tài khoản đăng nhập
  const del = await f(`${env.supabaseUrl}/auth/v1/admin/users/${encodeURIComponent(user.id)}`, {
    method: 'DELETE',
    headers: { apikey: env.serviceRoleKey, authorization: `Bearer ${env.serviceRoleKey}` },
  })
  if (!del.ok && del.status !== 404) {
    opts.log?.(`delete user ${del.status}`)
    return json({ error: 'internal', message: 'Đã xoá dữ liệu nhưng chưa xoá được tài khoản, bạn thử lại nhé.' }, 500)
  }
  opts.log?.('account deleted')
  return json({ deleted: true })
}
